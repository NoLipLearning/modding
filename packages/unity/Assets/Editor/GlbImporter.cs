using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Newtonsoft.Json.Linq;
using UnityEditor.AssetImporters;
using UnityEngine;

namespace PaidLeave
{
    /// Opens the 3D files that came out of the browser game and paints them with our own shader.
    [ScriptedImporter(2, "glb")]
    public sealed class GlbImporter : ScriptedImporter
    {
        JObject j;
        byte[] bin;

        public override void OnImportAsset(AssetImportContext ctx)
        {
            ctx.DependsOnSourceAsset("Assets/Shaders/Paint.shader");
            var all = File.ReadAllBytes(ctx.assetPath);
            var n = BitConverter.ToInt32(all, 12);
            j = JObject.Parse(Encoding.UTF8.GetString(all, 20, n));
            bin = all[(28 + n)..];
            var pictures = (j["images"] ?? new JArray()).Select((im, i) =>
            {
                var v = j["bufferViews"][(int)im["bufferView"]];
                var t = new Texture2D(2, 2, TextureFormat.RGBA32, true, false) { name = $"picture{i}", anisoLevel = 8, wrapMode = TextureWrapMode.Repeat };
                t.LoadImage(bin.AsSpan((int?)v["byteOffset"] ?? 0, (int)v["byteLength"]).ToArray());
                t.Apply(true, true);
                ctx.AddObjectToAsset(t.name, t);
                return t;
            }).ToArray();
            var shader = UnityEditor.AssetDatabase.LoadAssetAtPath<Shader>("Assets/Shaders/Paint.shader");
            var paints = (j["materials"] ?? new JArray()).Select((m, i) =>
            {
                var p = Paint(m, shader, pictures);
                p.name = $"{m["name"]}{i}";
                ctx.AddObjectToAsset($"paint{i}", p);
                return p;
            }).ToArray();
            var meshes = j["meshes"].Select((m, i) =>
            {
                var mesh = Shape(m);
                mesh.name = $"mesh{i}";
                ctx.AddObjectToAsset(mesh.name, mesh);
                return mesh;
            }).ToArray();

            var root = new GameObject(Path.GetFileNameWithoutExtension(ctx.assetPath));
            void Add(int at, Transform on)
            {
                var d = j["nodes"][at];
                var o = new GameObject((string)d["name"] ?? $"part{at}");
                o.transform.SetParent(on, false);
                if (d["matrix"] is { } mx)
                {
                    float M(int r, int c) => (float)mx[c * 4 + r];
                    o.transform.localPosition = new(-M(0, 3), M(1, 3), M(2, 3));
                    o.transform.localRotation = Quaternion.LookRotation(new(-M(0, 2), M(1, 2), M(2, 2)), new(-M(0, 1), M(1, 1), M(2, 1)));
                    float Long(int c) => new Vector3(M(0, c), M(1, c), M(2, c)).magnitude;
                    o.transform.localScale = new(Long(0), Long(1), Long(2));
                }
                if (d["translation"] is { } t) o.transform.localPosition = new(-(float)t[0], (float)t[1], (float)t[2]);
                if (d["rotation"] is { } q) o.transform.localRotation = new((float)q[0], -(float)q[1], -(float)q[2], (float)q[3]);
                if (d["scale"] is { } s) o.transform.localScale = new((float)s[0], (float)s[1], (float)s[2]);
                if (d["mesh"] is { } m)
                {
                    o.AddComponent<MeshFilter>().sharedMesh = meshes[(int)m];
                    var r = o.AddComponent<MeshRenderer>();
                    r.sharedMaterials = j["meshes"][(int)m]["primitives"].Select(p => paints[(int)p["material"]]).ToArray();
                    if (r.sharedMaterials.Any(x => x.renderQueue > 2500)) r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                }
                foreach (var c in d["children"] ?? new JArray()) Add((int)c, o.transform);
            }
            foreach (var at in j["scenes"][(int?)j["scene"] ?? 0]["nodes"]) Add((int)at, root.transform);
            ctx.AddObjectToAsset("root", root);
            ctx.SetMainObject(root);
        }

        static Material Paint(JToken m, Shader shader, Texture2D[] pictures)
        {
            var p = new Material(shader);
            var name = (string)m["name"] ?? "lit";
            var pbr = m["pbrMetallicRoughness"];
            // The file holds plain light values; Unity wants the colours as seen on screen.
            static Color Seen(JToken c, float a = 1) => new Color((float)c[0], (float)c[1], (float)c[2]).gamma is var g ? new(g.r, g.g, g.b, a) : default;
            if (pbr?["baseColorFactor"] is { } c) p.SetColor("_BaseColor", Seen(c, (float)c[3]));
            if (pbr?["baseColorTexture"] is { } t) p.SetTexture("_BaseMap", pictures[(int)Texture(m, t)]);
            if (m["emissiveFactor"] is { } e)
            {
                var by = (float?)m["extensions"]?["KHR_materials_emissive_strength"]?["emissiveStrength"] ?? 1;
                // An HDR colour is taken as it is, without converting.
                p.SetColor("_Glow", new((float)e[0] * by, (float)e[1] * by, (float)e[2] * by));
            }
            p.SetFloat("_Lit", name.StartsWith("raw") ? 0 : 1);
            p.SetFloat("_Cull", (bool?)m["doubleSided"] == true ? 0 : 2);
            if ((string)m["alphaMode"] == "MASK") p.SetFloat("_Cutoff", (float?)m["alphaCutoff"] ?? 0.5f);
            var add = name.Contains("_add");
            if (add || name.Contains("_alpha"))
            {
                p.SetFloat("_Add", add ? 1 : 0);
                p.SetFloat("_Src", (float)UnityEngine.Rendering.BlendMode.SrcAlpha);
                p.SetFloat("_Dst", (float)(add ? UnityEngine.Rendering.BlendMode.One : UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha));
                p.SetFloat("_ZWrite", 0);
                p.SetOverrideTag("RenderType", "Transparent");
                p.SetShaderPassEnabled("DepthOnly", false);
                p.SetShaderPassEnabled("ShadowCaster", false);
                p.renderQueue = 3000;
            }
            return p;
        }

        static int Texture(JToken m, JToken t) => (int)m.Root["textures"][(int)t["index"]]["source"];

        float[] Floats(int at, out int wide)
        {
            var a = j["accessors"][at];
            wide = (string)a["type"] switch { "SCALAR" => 1, "VEC2" => 2, "VEC3" => 3, _ => 4 };
            if ((int)a["componentType"] != 5126) throw new NotSupportedException("only plain numbers");
            var v = j["bufferViews"][(int)a["bufferView"]];
            var from = ((int?)v["byteOffset"] ?? 0) + ((int?)a["byteOffset"] ?? 0);
            var step = (int?)v["byteStride"] ?? wide * 4;
            var n = (int)a["count"];
            var o = new float[n * wide];
            for (var i = 0; i < n; i++) Buffer.BlockCopy(bin, from + i * step, o, i * wide * 4, wide * 4);
            return o;
        }

        int[] Corners(int at)
        {
            var a = j["accessors"][at];
            var v = j["bufferViews"][(int)a["bufferView"]];
            var from = ((int?)v["byteOffset"] ?? 0) + ((int?)a["byteOffset"] ?? 0);
            var o = new int[(int)a["count"]];
            var kind = (int)a["componentType"];
            for (var i = 0; i < o.Length; i++)
                o[i] = kind == 5125 ? BitConverter.ToInt32(bin, from + i * 4) : kind == 5123 ? BitConverter.ToUInt16(bin, from + i * 2) : bin[from + i];
            return o;
        }

        Mesh Shape(JToken m)
        {
            var at = new List<Vector3>(); var up = new List<Vector3>(); var uv = new List<Vector2>(); var tint = new List<Color>();
            var parts = new List<int[]>();
            foreach (var p in m["primitives"])
            {
                var a = p["attributes"];
                var first = at.Count;
                var x = Floats((int)a["POSITION"], out _);
                for (var i = 0; i < x.Length; i += 3) at.Add(new(-x[i], x[i + 1], x[i + 2]));
                x = Floats((int)a["NORMAL"], out _);
                for (var i = 0; i < x.Length; i += 3) up.Add(new(-x[i], x[i + 1], x[i + 2]));
                x = Floats((int)a["TEXCOORD_0"], out _);
                for (var i = 0; i < x.Length; i += 2) uv.Add(new(x[i], 1 - x[i + 1]));
                x = Floats((int)a["COLOR_0"], out var w);
                for (var i = 0; i < x.Length; i += w) tint.Add(new(x[i], x[i + 1], x[i + 2]));
                var c = p["indices"] is { } ix ? Corners((int)ix) : Enumerable.Range(0, at.Count - first).ToArray();
                // Mirrored, so every triangle turns the other way round.
                for (var i = 0; i + 2 < c.Length; i += 3) (c[i], c[i + 1], c[i + 2]) = (c[i] + first, c[i + 2] + first, c[i + 1] + first);
                parts.Add(c);
            }
            var o = new Mesh { indexFormat = at.Count > 65000 ? UnityEngine.Rendering.IndexFormat.UInt32 : UnityEngine.Rendering.IndexFormat.UInt16 };
            o.SetVertices(at);
            o.SetNormals(up);
            o.SetUVs(0, uv);
            o.SetColors(tint);
            o.subMeshCount = parts.Count;
            for (var i = 0; i < parts.Count; i++) o.SetTriangles(parts[i], i);
            o.RecalculateBounds();
            return o;
        }
    }
}
