using System;
using System.Collections.Generic;
using System.Text;
using Newtonsoft.Json.Linq;
using PaidLeave.Three;
using static PaidLeave.Town.StreetBuilt;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    /// Paid Leave PD's own street props out of Blender (tools/blender/street-props.py), read from their .glb files.
    /// The browser can also stand city-kit buildings about (`model`), if somebody has that kit on their own disk; it is not
    /// part of the game, so here they are always left out, as they are for everybody who plays it in the browser.
    public static class StreetModels
    {
        /// Reads `bench.glb` and the like: the game looks in its models folder, a test in the browser's. Null if it is not there.
        public static Func<string, byte[]> file = name => null;
        static readonly Dictionary<string, Group> ready = new Dictionary<string, Group>();

        /// A copy of one street prop; lamp and screen materials glow so they read at night.
        public static Group LoadStreetProp(string name, double maxAniso)
        {
            var built = BUILT[name];
            if (built != null) return built();
            if (!ready.TryGetValue(name, out var model))
            {
                var raw = file($"{name}.glb");
                ready[name] = model = raw == null ? null : Prepared(name, Read(raw));
            }
            return (Group)model?.Clone();
        }

        static Group Prepared(string name, Group model)
        {
            ToonifyTree(model);
            var extra = EXTRAS[name];
            if (extra != null) model.Add(extra());
            model.Traverse(o =>
            {
                if (!(o is Mesh mesh)) return;
                mesh.castShadow = mesh.receiveShadow = true;
                foreach (var m in mesh.All())
                {
                    if (m.name.StartsWith("lamp_") || m.name.StartsWith("screen"))
                    {
                        m.emissive.Copy(m.color);
                        m.emissiveIntensity = 1.2;
                    }
                    if (m.name == "glass")
                    {
                        m.transparent = true;
                        m.opacity = 0.35;
                        m.depthWrite = false;
                    }
                }
            });
            return model;
        }

        /// The things in a .glb file: no pictures and no bones, our props have neither.
        public static Group Read(byte[] all)
        {
            var words = BitConverter.ToInt32(all, 12);
            var j = JObject.Parse(Encoding.UTF8.GetString(all, 20, words));
            var bin = 28 + words;

            (JToken about, int at) Where(JToken i)
            {
                var a = j["accessors"][(int)i];
                var view = j["bufferViews"][(int)a["bufferView"]];
                return (a, bin + ((int?)view["byteOffset"] ?? 0) + ((int?)a["byteOffset"] ?? 0));
            }
            BufferAttribute Floats(JToken i, int each)
            {
                var (a, at) = Where(i);
                var list = new float[(int)a["count"] * each];
                Buffer.BlockCopy(all, at, list, 0, list.Length * 4);
                return new BufferAttribute(list, each);
            }
            List<int> Whole(JToken i)
            {
                var (a, at) = Where(i);
                var wide = (int)a["componentType"] == 5125;
                var list = new List<int>();
                for (var k = 0; k < (int)a["count"]; k++) list.Add(wide ? BitConverter.ToInt32(all, at + k * 4) : BitConverter.ToUInt16(all, at + k * 2));
                return list;
            }

            var paints = new List<Material>();
            foreach (var m in j["materials"])
            {
                var c = m["pbrMetallicRoughness"]["baseColorFactor"];
                paints.Add(new MeshStandardMaterial { name = (string)m["name"], color = new Color((double)c[0], (double)c[1], (double)c[2]), side = (bool?)m["doubleSided"] == true ? Side.Double : Side.Front });
            }
            var root = new Group();
            foreach (var node in j["nodes"])
            {
                var parts = new List<Mesh>();
                foreach (var part in j["meshes"][(int)node["mesh"]]["primitives"])
                {
                    var g = new BufferGeometry();
                    g.SetAttribute("position", Floats(part["attributes"]["POSITION"], 3));
                    g.SetAttribute("normal", Floats(part["attributes"]["NORMAL"], 3));
                    g.SetAttribute("uv", Floats(part["attributes"]["TEXCOORD_0"], 2));
                    g.SetIndex(Whole(part["indices"]));
                    parts.Add(new Mesh(g, paints[(int)part["material"]]));
                }
                Object3D thing = parts[0];
                if (parts.Count > 1)
                {
                    thing = new Group();
                    foreach (var p in parts) thing.Add(p);
                }
                thing.name = (string)node["name"];
                if (node["translation"] is { } t) thing.position.Set((double)t[0], (double)t[1], (double)t[2]);
                if (node["rotation"] is { } q) thing.quaternion.Set((double)q[0], (double)q[1], (double)q[2], (double)q[3]);
                root.Add(thing);
            }
            return root;
        }
    }
}
