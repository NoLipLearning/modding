using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using PaidLeave.Core;
using UnityEngine;
using UnityEngine.Rendering;

namespace PaidLeave
{
    /// Shows what today's own drawing code wants shown (bridge/stage.ts): people, faces, hands, tools, wounds, blood,
    /// the dog. It hands over shapes and paints when they change, and every picture a list of what goes where.
    public sealed partial class Stage : IDisposable
    {
        sealed class Form { public Mesh mesh; public int kind; public bool skinned; public Vector3[] dots; public Color[] colors; public int stamp = -1; public bool again; public int[] index; public float[] uv; public Vector3[] moved; }
        sealed class Look { public Material mat; public int map, shines, art; public Texture2D table; public float size; public bool see, simple; }

        static int Id(string s) => Shader.PropertyToID(s);
        static readonly int Bent = Id("_Bent"), Boned = Id("_Boned"), HoleN = Id("_HoleN"), HoleKind = Id("_HoleKind"), BendA = Id("_BendA"), BendB = Id("_BendB"), BendC = Id("_BendC"),
            ToHead = Id("_ToHead"), FromHead = Id("_FromHead"), Bones = Id("_Bones"), Holes = Id("_Holes"), HoleSize = Id("_HoleSize"), Tint = Id("_BaseColor"), Map = Id("_BaseMap");

        readonly V8ScriptEngine engine;
        ScriptObject js;
        readonly Shader paint;
        readonly Dictionary<int, Form> forms = new();
        readonly Dictionary<int, Look> looks = new();
        readonly Dictionary<int, Sheet> sheets = new();
        public (double shapes, double pictures, double paints) Kept =>
            scene?.Held is { } held && engine == null ? (held.shapes, held.pictures, held.paints) : (forms.Count, sheets.Count, looks.Count);
        readonly List<Light> lamps = new();
        readonly Vector4[] soft = new Vector4[2];
        int softs;
        readonly MaterialPropertyBlock block = new();
        readonly Matrix4x4[] bones = new Matrix4x4[64];
        readonly Vector4[] holes = new Vector4[24];
        readonly Lips lips;
        /// The list that is being read, and the one that comes from the script engine.
        float[] nums, told = new float[1 << 17];
        int lamp;
        int stamp;
        float sensor;
        public int drawn;
        /// Milliseconds spent in the game's own drawing code, all together.
        public double made;
        readonly Vector4[] marks = new Vector4[8], ages = new Vector4[8];
        public Light moon;
        Material sky;
        Color? plain;
        /// In the order bridge/stage.ts hands them over (`glass`).
        static readonly int[] Glass = new[] { "_PdDamage", "_PdBlock", "_PdRoll", "_PdFlash", "_PdRecon", "_PdFade", "_PdDistort", "_PdTrip", "_PdWetK", "_PdGrainK", "_PdSat", "_PdBloomCut" }.Select(Id).ToArray();
        static readonly int Muck = Id("_PdMuck"), Dust = Id("_PdDust"), Drops = Id("_PdDrops"), SmokeCol = Id("_PdSmokeCol");
        readonly Vector4[] drops = new Vector4[6];
        static readonly int MarkN = Id("_MarkN"), MarkKind = Id("_MarkKind"), MarkDown = Id("_MarkDown"), MarkSize = Id("_MarkSize"), Marks = Id("_Marks"), MarkAges = Id("_MarkAges");
        static readonly int FurRow = Id("_FurRow");
        static readonly Bounds Anywhere = new(Vector3.zero, Vector3.one * 2000);

        public Stage(V8ScriptEngine engine, Shader paint)
        {
            (this.engine, this.paint) = (engine, paint);
            Sheet.Font(Resources.Load<TextAsset>("letters").bytes);
            Sheet.Lean = engine == null;
            Three.Pen.Wide = (font, words) => Letters.Read(font).Shape(words, out _);
            // What only people have is nothing for everything else.
            foreach (var none in new[] { Bent, Boned, HoleN, HoleKind, MarkN }) Shader.SetGlobalFloat(none, 0);
            // Without a script engine everything is drawn from C# (`Show` in Core/StageUnity.cs).
            if (engine == null) return;
            engine.AddHostObject("host", this);
            foreach (var f in Directory.Exists(Models) ? Directory.GetFiles(Models) : Array.Empty<string>()) models[Path.GetFileName(f)] = f;
            lips = new Lips();
        }

        /// Once the game itself is in the engine.
        public void Begin()
        {
            js = (ScriptObject)engine.Global.GetProperty("stage");
            js.InvokeMethod("begin");
        }

        // ---- What the drawing code calls (host, in bridge/page.ts and bridge/stage.ts) ----

        static string Models => Path.Combine(Rules.Files, "models");
        readonly Dictionary<string, string> models = new();
        byte[] file;
        public object Bytes(string name)
        {
            file = models.TryGetValue(Path.GetFileName(name), out var at) ? File.ReadAllBytes(at) : null;
            if (file == null) Debug.LogWarning("no file: " + name);
            return file != null ? new Size { length = file.Length } : null;
        }
        public sealed class Size { public int length { get; set; } }
        public void Fill(string name, ITypedArray<byte> to) { var b = file; to.Write(b, 0, (ulong)b.Length, 0); }
        public void Log(string s) { if (!s.Contains("assets:import")) Debug.Log("stage: " + s); }
        public void Lips(int id, string job, object pcm, double hz) => lips.Ask(id, job, (pcm as ITypedArray<float>)?.ToArray(), hz);

        static float[] Floats(object a) => (a as ITypedArray<float>)?.ToArray();
        static Vector3[] Triples(float[] f)
        {
            if (f == null) return null;
            var v = new Vector3[f.Length / 3];
            for (var i = 0; i < v.Length; i++) v[i] = new(-f[i * 3], f[i * 3 + 1], f[i * 3 + 2]);
            return v;
        }

        public void Shape(int id, int kind, object at, object n, object uv, object c, int cSize, object index, object bone, object weight, object rest) =>
            Make(id, kind, Floats(at), Floats(n), Floats(uv), Floats(c), cSize, index is ITypedArray<uint> it ? Array.ConvertAll(it.ToArray(), x => (int)x) : null, Floats(bone), Floats(weight), Floats(rest));

        void Make(int id, int kind, float[] at, float[] n, float[] uv, float[] c, int cSize, int[] index, float[] bone, float[] weight, float[] rest)
        {
            if (!forms.TryGetValue(id, out var f)) forms[id] = f = new Form { mesh = new Mesh { name = "stage " + id, indexFormat = IndexFormat.UInt32 }, kind = kind };
            if (Moved(f, kind, at, n, uv, c, index, bone, rest)) return;
            var v = Triples(at);
            Color[] colors = null;
            if (c is { } q)
            {
                colors = new Color[v.Length];
                for (var i = 0; i < v.Length; i++) colors[i] = new(q[i * cSize], q[i * cSize + 1], q[i * cSize + 2], cSize > 3 ? q[i * cSize + 3] : 1);
            }
            f.stamp = -1;
            if (!f.mesh.isReadable) Anew(f);
            if (kind == 1) { (f.dots, f.colors) = (v, colors); f.mesh.MarkDynamic(); return; }
            if (Sheet.Lean && !f.again) fresh.Add(f);
            var m = f.mesh;
            m.Clear();
            m.vertices = v;
            // Loose ends must be filled in, or a graphics card may read anything at all.
            m.colors = colors ?? Filled(v.Length, Color.white);
            m.normals = Triples(n) ?? Filled(v.Length, Vector3.up);
            if (uv != null)
            {
                var to = new Vector2[v.Length];
                for (var i = 0; i < to.Length; i++) to[i] = new(uv[i * 2], uv[i * 2 + 1]);
                m.uv = to;
            }
            if (bone != null)
            {
                m.SetUVs(1, Fours(bone));
                m.SetUVs(2, Fours(weight));
                f.skinned = true;
            }
            if (rest != null)
            {
                var to = new Vector3[v.Length];
                for (var i = 0; i < to.Length; i++) to[i] = new(rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
                m.SetUVs(3, to);
            }
            var ix = index != null ? (int[])index.Clone() : Enumerable.Range(0, v.Length).ToArray();
            if (kind is 2 or 3) m.SetIndices(ix, kind == 2 ? MeshTopology.LineStrip : MeshTopology.Lines, 0);
            else
            {
                for (var i = 0; i + 2 < ix.Length; i += 3) (ix[i + 1], ix[i + 2]) = (ix[i + 2], ix[i + 1]);
                m.SetTriangles(ix, 0);
            }
        }

        /// The same shape with its corners elsewhere (a net, water), as it comes in every picture: only those are given, and nothing new is made.
        static bool Moved(Form f, int kind, float[] at, float[] n, float[] uv, float[] c, int[] index, float[] bone, float[] rest)
        {
            var same = f.mesh.isReadable && kind == 0 && index != null && f.index == index && f.uv == uv && n != null && c == null && bone == null && rest == null && f.mesh.vertexCount == at.Length / 3;
            (f.index, f.uv) = (index, uv);
            if (!same) return false;
            if (f.moved?.Length != at.Length / 3) { f.moved = new Vector3[at.Length / 3]; f.mesh.MarkDynamic(); }
            void Turn(float[] q) { var to = f.moved; for (int i = 0, o = 0; i < to.Length; i++, o += 3) to[i] = new(-q[o], q[o + 1], q[o + 2]); }
            f.stamp = -1;
            Turn(at);
            f.mesh.SetVertices(f.moved);
            Turn(n);
            f.mesh.SetNormals(f.moved);
            f.mesh.RecalculateBounds();
            return true;
        }

        static T[] Filled<T>(int n, T with) { var a = new T[n]; Array.Fill(a, with); return a; }
        static Vector4[] Fours(float[] q)
        {
            var to = new Vector4[q.Length / 4];
            for (var i = 0; i < to.Length; i++) to[i] = new(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]);
            return to;
        }

        /// What clothes and hair edges need to know at every corner (Person.hlsl).
        public void Dress(int id, object edge, object cloth, object paint, object mask) => Clothe(id, Floats(edge), Floats(cloth), Floats(paint), Floats(mask));
        void Clothe(int id, float[] edge, float[] cloth, float[] paint, float[] mask)
        {
            var m = forms[id].mesh;
            var n = m.vertexCount;
            void Give(int at, float[] a) => m.SetUVs(at, a != null ? Fours(a) : new Vector4[n]);
            Give(4, edge);
            Give(5, cloth);
            Give(6, paint);
            var much = new Vector4[n];
            if (mask != null) for (var i = 0; i < n; i++) much[i].x = mask[i];
            m.SetUVs(7, much);
        }

        /// Where every bone of every raccoon of a flock is now.
        public void Fur(int id, string json, ITypedArray<float> table, int wide, int high) =>
            Coat(id, JObject.Parse(json).Properties().ToDictionary(p => p.Name, p => p.Value is JArray a ? a.Select(x => (double)x).ToArray() : new[] { (double)p.Value }), table.ToArray(), wide, high);
        void Coat(int id, IReadOnlyDictionary<string, double[]> coat, float[] table, int wide, int high)
        {
            if (!looks.TryGetValue(id, out var l)) return;
            if (!l.table)
            {
                l.table = new Texture2D(wide, high, TextureFormat.RGBAFloat, false, true) { filterMode = FilterMode.Point };
                l.mat.SetTexture("_FurBones", l.table);
                l.mat.EnableKeyword("_FUR");
                foreach (var (k, a) in coat)
                    if (a.Length > 1) l.mat.SetVector(k, new((float)a[0], (float)a[1], (float)a[2], a.Length > 3 ? (float)a[3] : 0));
                    else l.mat.SetFloat(k, (float)a[0]);
            }
            l.table.SetPixelData(table, 0);
            l.table.Apply(false);
        }

        /// A face to make unreadable, in page points from the top left, and how large its squares are.
        public void Face(double x, double y, double wide, double high, double square)
        {
            Shader.SetGlobalVector("_PdFace", new((float)x, (float)y, (float)wide, (float)high));
            Shader.SetGlobalFloat("_PdSquare", (float)square);
        }

        public void Sky(string json)
        {
            if (!sky) RenderSettings.skybox = sky = new Material(RenderSettings.skybox);
            var all = JObject.Parse(json);
            plain = all["plain"] is JArray c ? new Color((float)c[0], (float)c[1], (float)c[2]).gamma : null;
            if (plain != null) return;
            foreach (var (k, v) in all)
                if (v is JArray a && k == "uMoonDir") sky.SetVector(k, new((float)a[0], (float)a[1], (float)a[2], 1));
                else if (v is JArray b) sky.SetColor(k, new Color((float)b[0], (float)b[1], (float)b[2]).gamma);
                else sky.SetFloat(k, (float)v);
        }

        /// The parts of a shape that each have a paint of their own.
        public void Parts(int id, string json)
        {
            Cut(id, JArray.Parse(json).Select(q => ((int)q[0], q[1].Type == JTokenType.Null ? int.MaxValue : (int)Math.Min((double)q[1], int.MaxValue))).ToArray());
        }
        void Cut(int id, (int start, int count)[] parts)
        {
            if (parts.Length < 2) return;
            var m = forms[id].mesh;
            var all = m.GetIndices(0);
            m.subMeshCount = parts.Length;
            for (var i = 0; i < parts.Length; i++)
            {
                var from = Mathf.Min(parts[i].start, all.Length);
                m.SetTriangles(all, from, Mathf.Clamp(parts[i].count, 0, all.Length - from), i, false);
            }
            m.RecalculateBounds();
        }

        public void Paint(int id, string json) => Wear(id, JsonConvert.DeserializeObject<PaintLook>(json));
        void Wear(int id, PaintLook p)
        {
            if (!looks.TryGetValue(id, out var l)) looks[id] = l = new Look { mat = new Material(paint) { name = "stage " + id } };
            var m = l.mat;
            static Vector4 V(double[] a, int from = 0, float w = 0) => new((float)a[from], (float)a[from + 1], (float)a[from + 2], w);
            void On(string k, bool yes) => m.SetFloat(k, yes ? 1 : 0);
            // Unity takes a tint for a screen colour and turns it into light itself: hand it one, or dark things go black.
            m.SetColor(Tint, new Color((float)p.c[0], (float)p.c[1], (float)p.c[2], (float)p.c[3]).gamma);
            m.SetVector("_Glow", V(p.glow, 0, 1));
            m.SetVector("_Self", V(p.self, 0, (float)p.self[3]));
            m.SetFloat("_GlowAt", (float)p.self[4]);
            m.SetVector("_LaidU", V(p.laid));
            m.SetVector("_LaidV", V(p.laid, 3));
            l.shines = p.shines;
            On("_Shines", l.shines != 0);
            m.SetTexture("_ShineMap", l.shines != 0 && sheets.TryGetValue(l.shines, out var lit) ? lit.picture : null);
            On("_Lit", p.lit);
            On("_Flat", p.flat);
            On("_Body", p.body);
            On("_Clothed", p.cloth != 0);
            m.SetVector("_Weave", p.weave == null ? Vector4.zero : V(p.weave, 0, (float)p.weave[3]));
            if (p.cloth != 0 && sheets.TryGetValue(p.cloth, out var wear)) m.SetTexture("_Cloth", wear.picture);
            if (p.person) m.EnableKeyword("_PERSON"); else m.DisableKeyword("_PERSON");
            On("_Fogged", p.fog);
            On("_Add", p.add);
            m.SetFloat("_Cutoff", (float)p.cut);
            // Mirrored left to right and turned round with it, so front stays front.
            m.SetFloat("_Cull", p.side switch { 0 => 2, 1 => 1, _ => 0 });
            m.SetFloat("_Src", p.shade ? 0 : p.see ? 5 : 1);
            m.SetFloat("_Dst", p.shade ? 6 : p.add ? 1 : p.see ? 10 : 0);
            m.SetFloat("_Art", l.art = p.art);
            m.SetVector("_ArtDark", V(p.dark));
            m.SetVector("_ArtLight", V(p.light));
            On("_SrcA", !p.see);
            On("_DstA", p.see);
            On("_ZWrite", p.deep);
            m.SetFloat("_ZTest", p.top ? 8 : 4);
            m.SetFloat("_NearF", (float)p.near[0]);
            m.SetFloat("_NearU", (float)p.near[1]);
            On("_Round", l.art == 0 && p.size > 0 && p.map == 0);
            m.SetVector("_Eyes", p.eyes != null ? new((float)p.eyes[0], (float)p.eyes[1], 1, 0) : new(0, 1, 0, 0));
            m.renderQueue = p.see ? 3000 : p.cut > 0 ? 2450 : 2000;
            m.SetOverrideTag("RenderType", p.see ? "Transparent" : "Opaque");
            (l.map, l.size, l.see) = (p.map, (float)p.size, p.see);
            l.simple = !p.see && !p.person && p.weave == null && p.self[0] == 0 && p.self[1] == 0 && p.self[2] == 0 && p.self[4] == 0;
            m.SetTexture(Map, l.map != 0 && sheets.TryGetValue(l.map, out var s) ? s.picture : null);
        }

        public void Picture(int id, int w, int h, ITypedArray<double> orders, string json)
        {
            var p = JObject.Parse(json);
            Hang(id, w, h, orders.ToArray(), new PictureLook { canvas = (int)p["canvas"], srgb = (bool)p["srgb"], flip = (bool)p["flip"], wrap = (bool)p["wrap"], sharp = (bool)p["sharp"] });
        }
        Sheet Hang(int id, int w, int h, double[] orders, PictureLook how)
        {
            if (!sheets.TryGetValue(id, out var s))
            {
                sheets[id] = s = new Sheet(how.canvas, w, h, how.srgb, how.flip);
                if (how.wrap) s.picture.wrapMode = TextureWrapMode.Repeat;
                if (how.sharp) s.picture.filterMode = FilterMode.Point;
            }
            s.Draw(orders);
            return s;
        }

        public void Pixels(int id, object data)
        {
            if (id == -1) Sheet.Words = Sheet.Words.Concat(JArray.Parse((string)data).Select(x => (string)x)).ToArray();
            else if (id < -1) Sheet.Images[-2 - id] = ((ITypedArray<byte>)data).ToArray();
            else sheets[id].Fill(((ITypedArray<byte>)data).ToArray());
        }

        // ---- One picture ----

        /// Turns a matrix of theirs into one of ours.
        Matrix4x4 Turned(int i)
        {
            var f = nums;
            return new Matrix4x4(new(f[i], -f[i + 4], -f[i + 8], 0), new(-f[i + 1], f[i + 5], f[i + 9], 0), new(-f[i + 2], f[i + 6], f[i + 10], 0), new(-f[i + 3], f[i + 7], f[i + 11], 1));
        }
        Matrix4x4 Plain(int i)
        {
            var f = nums;
            return new Matrix4x4(new(f[i], f[i + 4], f[i + 8], 0), new(f[i + 1], f[i + 5], f[i + 9], 0), new(f[i + 2], f[i + 6], f[i + 10], 0), new(f[i + 3], f[i + 7], f[i + 11], 1));
        }
        Vector4 Four(int i) => new(nums[i], nums[i + 1], nums[i + 2], nums[i + 3]);

        /// Everything as it is `k` of the way between the last two ticks; the camera goes where the bodycam is.
        public Func<bool> Late;
        public void Draw(double now, double dt, Camera eye, bool waitForPictures)
        {
            while (lips.Done(out var id, out var track)) js.InvokeMethod("lips", id, track);
            var from = System.Diagnostics.Stopwatch.GetTimestamp();
            var n = Convert.ToInt32(js.InvokeMethod("draw", now, dt));
            // A clip is drawn between the pictures of the game: is there one of it?
            if (Late?.Invoke() == true && Convert.ToInt32(js.InvokeMethod("late")) is > 0 and var m) n = m;
            made += (System.Diagnostics.Stopwatch.GetTimestamp() - from) * 1000d / System.Diagnostics.Stopwatch.Frequency;
            if (told.Length < n) told = new float[n * 2];
            var all = (ITypedArray<float>)js.InvokeMethod("out");
            all.Read(0, (ulong)n, told, 0);
            nums = told;
            foreach (var s in sheets.Values) s.Turn(waitForPictures);

            Vector3 Column(int c) => new(-nums[c], nums[c + 4], nums[c + 8]);
            eye.transform.SetPositionAndRotation(Column(3), Quaternion.LookRotation(-Column(2), Column(1)));
            eye.fieldOfView = nums[12];
            eye.clearFlags = plain != null ? CameraClearFlags.SolidColor : CameraClearFlags.Skybox;
            if (plain is { } flat) eye.backgroundColor = flat;
            stamp++;
            drawn = 0;
            Shader.SetGlobalFloat("_PdSting", 0);
            LampsFrom();
            var tan = Mathf.Tan(nums[12] * Mathf.Deg2Rad / 2);
            Listed(13, now, eye, tan);
            Ours(now, eye, tan);
            LampsTo();
            foreach (var k in kept.Values)
            {
                drawn += k.shown.Count;
                foreach (var (how, form, part, at) in k.drawn) Put(how, form, part, at);
            }
        }

        /// Around the lists of a picture, here and in `Show`: no lamp yet, and then the ones left over go out.
        void LampsFrom()
        {
            lamp = softs = 0;
            Array.Clear(soft, 0, soft.Length);
        }
        void LampsTo()
        {
            for (; lamp < lamps.Count; lamp++) lamps[lamp].enabled = false;
            Shader.SetGlobalVectorArray("_SoftAt", soft);
        }

        /// Draws one list, from its number `i` on.
        void Listed(int i, double now, Camera eye, float tan)
        {
            while (true)
            {
                var what = (int)nums[i++];
                if (what == 0) break;
                if (what == 8)
                {
                    float N() => nums[i++];
                    foreach (var name in Glass) Shader.SetGlobalFloat(name, N());
                    Shader.SetGlobalVector(Muck, Four(i));
                    Shader.SetGlobalFloat(Dust, nums[i + 4]);
                    i += 5;
                    for (var d = 0; d < 6; d++, i += 4) drops[d] = Four(i);
                    Shader.SetGlobalVectorArray(Drops, drops);
                    if (N() is var times && times != sensor) (sensor, LensFeature.Fresh) = (times, true);
                    Shader.SetGlobalVector(SmokeCol, Vector4.zero);
                    Shader.SetGlobalFloat("_PdTime", (float)(now % 1000));
                    continue;
                }
                if (what == 9)
                {
                    Shader.SetGlobalVector(SmokeCol, new(nums[i], nums[i + 1], nums[i + 2], 1));
                    Shader.SetGlobalVector("_PdSmokeLens", new(nums[i + 3], nums[i + 4], 0, 0));
                    i += 5;
                    Shader.SetGlobalMatrix("_PdSmokeEye", Plain(i));
                    i += 12;
                    void Row(string name, int many) { var v = new Vector4[many]; for (var d = 0; d < many; d++, i += 4) v[d] = Four(i); Shader.SetGlobalVectorArray(name, v); }
                    Row("_PdSmokeBanks", 4); Row("_PdCutFrom", 12); Row("_PdCutTo", 12);
                    continue;
                }
                if (what == 11)
                {
                    // Raccoons: one shape, one coat, and a row of the table of bones for each.
                    var (skin, fur, herd) = (forms[(int)nums[i]], looks[(int)nums[i + 1]], (int)nums[i + 3]);
                    var many = new RenderParams(fur.mat) { shadowCastingMode = nums[i + 2] > 0 ? ShadowCastingMode.On : ShadowCastingMode.Off, receiveShadows = true, matProps = block, worldBounds = Anywhere };
                    i += 4;
                    block.Clear();
                    for (var r = 0; r < herd; r++) { block.SetFloat(FurRow, nums[i + r]); Put(many, skin, 0, Matrix4x4.identity); }
                    i += herd;
                    continue;
                }
                if (what == 10) { Shader.SetGlobalFloat("_PdSting", nums[i++]); continue; }
                if (what == 7) { Shader.SetGlobalFloat("_BodyLight", nums[i++]); continue; }
                if (what == 6) { Shader.SetGlobalVector("_Haze", Four(i)); i += 4; continue; }
                if (what == 3)
                {
                    Shader.SetGlobalVector("_HemiSky", new(nums[i], nums[i + 1], nums[i + 2], 0));
                    Shader.SetGlobalVector("_HemiGround", new(nums[i + 3], nums[i + 4], nums[i + 5], 0));
                    i += 6;
                    continue;
                }
                if (what == 5)
                {
                    moon.transform.rotation = Quaternion.LookRotation(new(-nums[i], nums[i + 1], nums[i + 2]));
                    moon.color = new Color(nums[i + 3], nums[i + 4], nums[i + 5]).gamma;
                    moon.intensity = nums[i + 6];
                    // Only the sun throws shadows.
                    moon.shadows = nums[i + 7] > 0 ? LightShadows.Soft : LightShadows.None;
                    i += 8;
                    continue;
                }
                if (what is 2 or 4)
                {
                    if (lamp == lamps.Count)
                    {
                        var o = new GameObject("Flash").AddComponent<Light>();
                        o.type = LightType.Point;
                        o.shadows = LightShadows.None;
                        o.renderMode = LightRenderMode.ForcePixel;
                        lamps.Add(o);
                    }
                    var l = lamps[lamp++];
                    l.enabled = true;
                    l.transform.position = new(-nums[i], nums[i + 1], nums[i + 2]);
                    l.type = what == 2 ? LightType.Point : LightType.Spot;
                    var c = what == 2 ? i + 3 : i + 6;
                    l.color = new Color(nums[c], nums[c + 1], nums[c + 2]).gamma;
                    l.intensity = nums[c + 3];
                    // Less than nothing: a soft one (`PointLight.soft`).
                    l.range = nums[c + 4] != 0 ? Mathf.Abs(nums[c + 4]) : 20;
                    if (nums[c + 4] < 0 && softs < soft.Length) soft[softs++] = new(-nums[i], nums[i + 1], nums[i + 2], 1);
                    l.shadows = LightShadows.None;
                    if (what == 4)
                    {
                        l.transform.rotation = Quaternion.LookRotation(new(-nums[i + 3], nums[i + 4], nums[i + 5]));
                        l.spotAngle = nums[i + 11] * 2 * Mathf.Rad2Deg;
                        l.innerSpotAngle = l.spotAngle * (1 - nums[i + 12]);
                        if (nums[i + 13] > 0) (l.shadows, l.shadowNearPlane) = (LightShadows.Soft, 0.2f);
                        // The flashlight dies away slower than a real lamp.
                        if (nums[i + 14] < 1.9f) Shader.SetGlobalVector("_TorchAt", new(-nums[i], nums[i + 1], nums[i + 2], 2 - nums[i + 14]));
                        i += 15;
                    }
                    else i += 8;
                    continue;
                }
                if (what == 13) { Forget((int)nums[i++]); continue; }
                if (what == 12)
                {
                    // It stands still: from now on it is Unity's, until 13 takes it away.
                    var n12 = (int)nums[i];
                    i = Keep(n12, i + 2);
                    continue;
                }
                var form = forms.GetValueOrDefault((int)nums[i]);
                var look = looks[(int)nums[i + 1]];
                var part = (int)nums[i + 2];
                var kind = (int)nums[i + 3];
                var flags = (int)nums[i + 4];
                var order = (int)nums[i + 5];
                i += 6;
                var at = Turned(i);
                i += 12;
                block.Clear();
                var mine = false;
                var reach = Anywhere;
                if ((flags & 2) != 0)
                {
                    block.SetFloat(Bent, 1);
                    block.SetVector(BendA, Four(i)); block.SetVector(BendB, Four(i + 4)); block.SetVector(BendC, Four(i + 8));
                    block.SetMatrix(ToHead, Plain(i + 12)); block.SetMatrix(FromHead, Plain(i + 24));
                    i += 36;
                    mine = true;
                }
                if ((flags & 4) != 0)
                {
                    var many = (int)nums[i++];
                    for (var b = 0; b < many; b++, i += 12) if (b < bones.Length) bones[b] = Plain(i);
                    if (form != null) reach = Reach(at, Mathf.Min(many, bones.Length), form.mesh.bounds);
                    block.SetFloat(Boned, 1);
                    block.SetMatrixArray(Bones, bones);
                    mine = true;
                }
                if ((flags & 8) != 0)
                {
                    var many = (int)nums[i];
                    block.SetFloat(HoleKind, nums[i + 1]);
                    block.SetVector(HoleSize, new(nums[i + 2], nums[i + 3], nums[i + 4], form != null && form.mesh.HasVertexAttribute(VertexAttribute.TexCoord3) ? 1 : 0));
                    i += 5;
                    for (var h = 0; h < many; h++, i += 4) if (h < holes.Length) holes[h] = Four(i);
                    block.SetFloat(HoleN, Mathf.Min(many, holes.Length));
                    block.SetVectorArray(Holes, holes);
                    mine = true;
                }
                if ((flags & 64) != 0)
                {
                    var many = (int)nums[i];
                    block.SetFloat(MarkN, Mathf.Min(many, 8));
                    block.SetFloat(MarkKind, nums[i + 1]);
                    block.SetVector(MarkDown, Four(i + 2));
                    block.SetVector(MarkSize, Four(i + 5));
                    i += 8;
                    for (var h = 0; h < many; h++, i += 5) if (h < 8) (marks[h], ages[h]) = (Four(i), new(nums[i + 4], 0, 0, 0));
                    block.SetVectorArray(Marks, marks);
                    block.SetVectorArray(MarkAges, ages);
                    mine = true;
                }
                if (look.map != 0 && !look.mat.GetTexture(Map) && sheets.TryGetValue(look.map, out var sheet)) look.mat.SetTexture(Map, sheet.picture);
                var how = new RenderParams(look.mat)
                {
                    shadowCastingMode = (flags & 1) != 0 ? ShadowCastingMode.On : ShadowCastingMode.Off,
                    receiveShadows = true,
                    rendererPriority = order,
                    matProps = mine ? block : null,
                };
                // It goes where its bones go: what nobody sees, and what throws no shadow into the picture, is left out like everything else.
                if ((flags & 4) != 0) how.worldBounds = reach;
                if ((flags & 16) != 0)
                {
                    var many = (int)nums[i++];
                    var tinted = (flags & 32) != 0;
                    for (var c = 0; c < many; c++)
                    {
                        var one = Turned(i);
                        i += 12;
                        if (tinted)
                        {
                            block.SetVector(Tint, Vector4.Scale(look.mat.GetColor(Tint).linear, new(nums[i], nums[i + 1], nums[i + 2], 1)));
                            how.matProps = block;
                            i += 3;
                        }
                        if (form == null || one.m00 == 0 && one.m11 == 0 && one.m22 == 0 && one.m01 == 0) continue;
                        Put(how, form, part, one);
                    }
                    continue;
                }
                if (form == null) continue;
                if (kind == 1) { if (Dots(form, at, look, eye, tan)) Put(how, form, 0, Matrix4x4.identity); continue; }
                if (kind == 4)
                {
                    // It faces you, the right way round.
                    var wide = new Vector3(at.m00, at.m10, at.m20).magnitude;
                    var high = new Vector3(at.m01, at.m11, at.m21).magnitude;
                    at = Matrix4x4.TRS(at.GetColumn(3), eye.transform.rotation, new(-wide, high, 1));
                }
                Put(how, form, part, at);
            }
        }

        // ---- What stands still ----

        sealed class Stand { public Mesh made; public readonly List<MeshRenderer> shown = new(); public readonly List<(RenderParams, Form, int, Matrix4x4)> drawn = new(); }
        readonly Dictionary<int, Stand> kept = new();
        readonly Stack<MeshRenderer> spare = new();
        readonly MaterialPropertyBlock tinted = new();
        Transform town;

        /// Reads one thing of the list (as for 1, but always a plain one) and leaves it standing. Returns where the list goes on.
        int Keep(int n, int i)
        {
            Forget(n);
            var k = kept[n] = new Stand();
            var form = forms[(int)nums[i]];
            var look = looks[(int)nums[i + 1]];
            var (part, flags, order) = ((int)nums[i + 2], (int)nums[i + 4], (int)nums[i + 5]);
            i += 6;
            var at = Turned(i);
            i += 12;
            if ((flags & 16) == 0) { Stood(k, form, look, part, flags, order, at, null); return i; }
            var many = (int)nums[i++];
            if (Together(k, form, look, flags, order, many, i)) return i + many * ((flags & 32) != 0 ? 15 : 12);
            for (var c = 0; c < many; c++)
            {
                var one = Turned(i);
                i += 12;
                Vector4? tint = null;
                if ((flags & 32) != 0)
                {
                    tint = Vector4.Scale(look.mat.GetColor(Tint).linear, new(nums[i], nums[i + 1], nums[i + 2], 1));
                    i += 3;
                }
                if (one.m00 == 0 && one.m11 == 0 && one.m22 == 0 && one.m01 == 0) continue;
                Stood(k, form, look, part, flags, order, one, tint);
            }
            return i;
        }

        const int Small = 600;
        /// Thousands of blades of grass are one thing to draw, not thousands: small solid ones that stand still become one shape, each where it
        /// stands and in its own colour. See-through ones stay apart, as they have to be drawn from far to near.
        bool Together(Stand k, Form form, Look look, int flags, int order, int many, int i)
        {
            var from = form.mesh;
            if (many < 8 || form.kind != 0 || form.skinned || !look.simple || !from.isReadable || from.subMeshCount != 1 || from.vertexCount > Small
                || from.HasVertexAttribute(VertexAttribute.TexCoord3) || from.HasVertexAttribute(VertexAttribute.TexCoord4)) return false;
            var (at, up, uv, color, ix) = (from.vertices, from.normals, from.uv, from.colors, from.triangles);
            var n = at.Length;
            if (n == 0 || up.Length != n || color.Length != n || uv.Length != 0 && uv.Length != n || (long)n * many > 400000) return false;
            var tinted = (flags & 32) != 0;
            var (ats, ups, colors) = (new List<Vector3>(n * many), new List<Vector3>(n * many), new List<Color>(n * many));
            var uvs = uv.Length == 0 ? null : new List<Vector2>(n * many);
            var all = new List<int>(ix.Length * many);
            for (var c = 0; c < many; c++)
            {
                var m = Turned(i);
                i += 12;
                var (r, g, b) = (1f, 1f, 1f);
                if (tinted) { (r, g, b) = (nums[i], nums[i + 1], nums[i + 2]); i += 3; }
                if (m.m00 == 0 && m.m11 == 0 && m.m22 == 0 && m.m01 == 0) continue;
                // Upright on a thing that is squeezed: turned by the other way round of the squeeze, as the graphics card does it.
                var (x, y, z) = ((Vector3)m.GetColumn(0), (Vector3)m.GetColumn(1), (Vector3)m.GetColumn(2));
                var (nx, ny, nz) = (Vector3.Cross(y, z), Vector3.Cross(z, x), Vector3.Cross(x, y));
                // Mirrored: its front would be its back.
                var turned = Vector3.Dot(x, nx) < 0;
                var side = turned ? -1 : 1;
                var first = ats.Count;
                for (var v = 0; v < n; v++)
                {
                    ats.Add(m.MultiplyPoint3x4(at[v]));
                    var e = (nx * up[v].x + ny * up[v].y + nz * up[v].z) * side;
                    // `normalized` makes nothing of a very short one.
                    var far = e.magnitude;
                    ups.Add(far > 0 ? e / far : Vector3.up);
                    colors.Add(new Color(color[v].r * r, color[v].g * g, color[v].b * b, color[v].a));
                    uvs?.Add(uv[v]);
                }
                for (var t = 0; t + 2 < ix.Length; t += 3)
                {
                    all.Add(first + ix[t]);
                    all.Add(first + ix[turned ? t + 2 : t + 1]);
                    all.Add(first + ix[turned ? t + 1 : t + 2]);
                }
            }
            if (ats.Count == 0) return true;
            var made = k.made = new Mesh { name = from.name + " x " + many, indexFormat = IndexFormat.UInt32 };
            made.SetVertices(ats);
            made.SetNormals(ups);
            made.SetColors(colors);
            if (uvs != null) made.SetUVs(0, uvs);
            made.SetTriangles(all, 0);
            made.UploadMeshData(true);
            Stood(k, new Form { mesh = made }, look, -1, flags, order, Matrix4x4.identity, null);
            return true;
        }

        void Stood(Stand k, Form form, Look look, int part, int flags, int order, Matrix4x4 at, Vector4? tint)
        {
            var shadow = (flags & 1) != 0 ? ShadowCastingMode.On : ShadowCastingMode.Off;
            var (where, turn, size) = ((Vector3)at.GetColumn(3), at.rotation, at.lossyScale);
            // One part of several, or squeezed askew: a thing in the scene can't say that.
            if (part >= 0 && form.mesh.subMeshCount > 1 || !Alike(Matrix4x4.TRS(where, turn, size), at))
            {
                var how = new RenderParams(look.mat) { shadowCastingMode = shadow, receiveShadows = true, rendererPriority = order };
                if (tint is { } t) { how.matProps = new MaterialPropertyBlock(); how.matProps.SetVector(Tint, t); }
                k.drawn.Add((how, form, part, at));
                return;
            }
            if (!town) town = new GameObject("Town").transform;
            if (!spare.TryPop(out var r))
            {
                var o = new GameObject("Thing");
                o.transform.SetParent(town, false);
                o.AddComponent<MeshFilter>();
                r = o.AddComponent<MeshRenderer>();
                (r.lightProbeUsage, r.reflectionProbeUsage, r.motionVectorGenerationMode) = (LightProbeUsage.Off, ReflectionProbeUsage.Off, MotionVectorGenerationMode.Camera);
            }
            r.GetComponent<MeshFilter>().sharedMesh = form.mesh;
            if (form.mesh.subMeshCount == 1) r.sharedMaterial = look.mat;
            else r.sharedMaterials = Filled(form.mesh.subMeshCount, look.mat);
            r.transform.SetPositionAndRotation(where, turn);
            r.transform.localScale = size;
            (r.shadowCastingMode, r.receiveShadows, r.rendererPriority) = (shadow, true, order);
            if (tint is { } c) { tinted.SetVector(Tint, c); r.SetPropertyBlock(tinted); } else r.SetPropertyBlock(null);
            r.enabled = true;
            k.shown.Add(r);
        }

        static bool Alike(in Matrix4x4 a, in Matrix4x4 b)
        {
            for (var i = 0; i < 12; i++) if (!(Mathf.Abs(a[i] - b[i]) < 1e-4f * (1 + Mathf.Abs(b[i])))) return false;
            return true;
        }

        void Forget(int n)
        {
            if (!kept.Remove(n, out var k)) return;
            foreach (var r in k.shown) { r.enabled = false; if (r.sharedMaterials.Length > 1) r.sharedMaterials = new Material[1]; spare.Push(r); }
            if (k.made) UnityEngine.Object.Destroy(k.made);
        }

        /// Where a shape can be that hangs from these bones: every corner of it lies between the places the bones would take it to.
        Bounds Reach(Matrix4x4 at, int many, Bounds still)
        {
            Vector3 low = Vector3.positiveInfinity, high = Vector3.negativeInfinity, c = still.center, e = still.extents;
            for (var b = 0; b < many; b++)
            {
                // (The bones are still the right way round, the shape and its place are mirrored.)
                var m = bones[b];
                (m.m01, m.m02, m.m03, m.m10, m.m20) = (-m.m01, -m.m02, -m.m03, -m.m10, -m.m20);
                m = at * m;
                Vector3 mid = m.MultiplyPoint3x4(c), to = new(Mathf.Abs(m.m00) * e.x + Mathf.Abs(m.m01) * e.y + Mathf.Abs(m.m02) * e.z,
                    Mathf.Abs(m.m10) * e.x + Mathf.Abs(m.m11) * e.y + Mathf.Abs(m.m12) * e.z, Mathf.Abs(m.m20) * e.x + Mathf.Abs(m.m21) * e.y + Mathf.Abs(m.m22) * e.z);
                (low, high) = (Vector3.Min(low, mid - to), Vector3.Max(high, mid + to));
            }
            if (many == 0 || float.IsNaN(low.x + high.x + low.y + high.y + low.z + high.z)) return Anywhere;
            var all = new Bounds();
            all.SetMinMax(low, high);
            // (A little room for what bends besides.)
            all.Expand(0.1f);
            return all;
        }
        void Put(in RenderParams how, Form f, int part, Matrix4x4 at)
        {
            // Drawn in one paint, but cut in parts for somebody who uses more.
            if (part < 0) for (var k = f.mesh.subMeshCount - 1; k > 0; k--) Graphics.RenderMesh(how, f.mesh, k, at);
            if (part >= f.mesh.subMeshCount) return;
            drawn++;
            Graphics.RenderMesh(how, f.mesh, Mathf.Max(0, part), at);
        }

        /// Drops in the air: a small round picture for each, facing you.
        bool Dots(Form f, Matrix4x4 at, Look look, Camera eye, float tan)
        {
            if (f.stamp == stamp) return true;
            f.stamp = stamp;
            var v = new List<Vector3>();
            var uv = new List<Vector2>();
            var c = new List<Color>();
            var ix = new List<int>();
            var (right, up) = (eye.transform.right, eye.transform.up);
            for (var i = 0; i < f.dots.Length; i++)
            {
                if (f.dots[i].y < -50) continue;
                var p = at.MultiplyPoint3x4(f.dots[i]);
                var far = Vector3.Dot(p - eye.transform.position, eye.transform.forward);
                // A puff of smoke has its own size; one right on the lens clears as it gets there.
                var puff = look.art == 2;
                var half = puff ? (far > 0.1f ? f.colors[i].r : 0) : Mathf.Min(look.size, 0.07f * far) * tan / 2;
                if (half <= 0) continue;
                var s = v.Count;
                v.Add(p - right * half - up * half); v.Add(p - right * half + up * half); v.Add(p + right * half + up * half); v.Add(p + right * half - up * half);
                uv.Add(new(0, 0)); uv.Add(new(0, 1)); uv.Add(new(1, 1)); uv.Add(new(1, 0));
                var tint = f.colors != null ? f.colors[i] : Color.white;
                if (puff) tint = new(tint.b, 0, 0, tint.g * Mathf.SmoothStep(0, 1, (far - 0.3f) / 1));
                for (var k = 0; k < 4; k++) c.Add(tint);
                ix.AddRange(new[] { s, s + 1, s + 2, s, s + 2, s + 3 });
            }
            if (v.Count == 0) return false;
            f.mesh.Clear();
            f.mesh.SetVertices(v);
            f.mesh.SetUVs(0, uv);
            f.mesh.SetColors(c);
            f.mesh.SetNormals(Filled(v.Count, Vector3.up));
            f.mesh.SetTriangles(ix, 0);
            return true;
        }

        public string Names() => (string)js.InvokeMethod("names");

        public void Dispose()
        {
            lips?.Dispose();
            if (town) UnityEngine.Object.Destroy(town.gameObject);
            foreach (var k in kept.Values) if (k.made) UnityEngine.Object.Destroy(k.made);
            foreach (var f in forms.Values) UnityEngine.Object.Destroy(f.mesh);
            foreach (var l in looks.Values) Drop(l);
            foreach (var s in sheets.Values) s.Dispose();
        }
    }

    /// Matches recordings to mouths beside the game, in an engine of its own, so a new line never holds up a picture.
    sealed class Lips : IDisposable
    {
        readonly BlockingCollection<(int id, string job, float[] pcm, double hz)> jobs = new();
        readonly ConcurrentQueue<(int, string)> done = new();
        readonly Thread thread;

        public Lips()
        {
            var code = Rules.Text("lips.js");
            thread = new Thread(() =>
            {
                try
                {
                    using var js = new V8ScriptEngine();
                    js.Execute("lips.js", code);
                    var lips = (ScriptObject)js.Global.GetProperty("lips");
                    foreach (var (id, job, pcm, hz) in jobs.GetConsumingEnumerable())
                    {
                        ITypedArray<float> heard = null;
                        if (pcm != null)
                        {
                            heard = (ITypedArray<float>)lips.InvokeMethod("room", pcm.Length);
                            heard.Write(pcm, 0, (ulong)pcm.Length, 0);
                        }
                        done.Enqueue((id, (string)lips.InvokeMethod("track", job, heard, hz)));
                    }
                }
                catch (Exception e) { Debug.LogError("lips: " + e); }
            }) { IsBackground = true, Name = "Lips" };
            thread.Start();
        }

        public void Ask(int id, string job, float[] pcm, double hz) => jobs.Add((id, job, pcm, hz));
        public bool Done(out int id, out string track) { var ok = done.TryDequeue(out var d); (id, track) = d; return ok; }
        public void Dispose() { jobs.CompleteAdding(); thread.Join(2000); }
    }
}
