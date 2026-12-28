using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.Rendering;

namespace PaidLeave
{
    /// Shows what today's own drawing code wants shown (bridge/stage.ts): people, faces, hands, tools, wounds, blood,
    /// the dog. It hands over shapes and paints when they change, and every picture a list of what goes where.
    public sealed class Stage : IDisposable
    {
        sealed class Form { public Mesh mesh; public int kind; public bool skinned; public Vector3[] dots; public Color[] colors; public int stamp = -1; }
        sealed class Look { public Material mat; public int map, shines, art; public Texture2D table; public float size; public bool see; }

        static int Id(string s) => Shader.PropertyToID(s);
        static readonly int Bent = Id("_Bent"), Boned = Id("_Boned"), HoleN = Id("_HoleN"), HoleKind = Id("_HoleKind"), BendA = Id("_BendA"), BendB = Id("_BendB"), BendC = Id("_BendC"),
            ToHead = Id("_ToHead"), FromHead = Id("_FromHead"), Bones = Id("_Bones"), Holes = Id("_Holes"), HoleSize = Id("_HoleSize"), Tint = Id("_BaseColor"), Map = Id("_BaseMap");

        readonly V8ScriptEngine engine;
        ScriptObject js;
        readonly Shader paint;
        readonly Dictionary<int, Form> forms = new();
        readonly Dictionary<int, Look> looks = new();
        readonly Dictionary<int, Sheet> sheets = new();
        readonly List<Light> lamps = new();
        readonly MaterialPropertyBlock block = new();
        readonly Matrix4x4[] bones = new Matrix4x4[64];
        readonly Vector4[] holes = new Vector4[24];
        readonly Lips lips;
        float[] nums = new float[1 << 17];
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

        static Vector3[] Triples(object a)
        {
            if (a is not ITypedArray<float> t) return null;
            var f = t.ToArray();
            var v = new Vector3[f.Length / 3];
            for (var i = 0; i < v.Length; i++) v[i] = new(-f[i * 3], f[i * 3 + 1], f[i * 3 + 2]);
            return v;
        }

        public void Shape(int id, int kind, object at, object n, object uv, object c, int cSize, object index, object bone, object weight, object rest)
        {
            if (!forms.TryGetValue(id, out var f)) forms[id] = f = new Form { mesh = new Mesh { name = "stage " + id, indexFormat = IndexFormat.UInt32 }, kind = kind };
            var v = Triples(at);
            Color[] colors = null;
            if (c is ITypedArray<float> ct)
            {
                var q = ct.ToArray();
                colors = new Color[v.Length];
                for (var i = 0; i < v.Length; i++) colors[i] = new(q[i * cSize], q[i * cSize + 1], q[i * cSize + 2], cSize > 3 ? q[i * cSize + 3] : 1);
            }
            f.stamp = -1;
            if (kind == 1) { (f.dots, f.colors) = (v, colors); f.mesh.MarkDynamic(); return; }
            var m = f.mesh;
            m.Clear();
            m.vertices = v;
            // Loose ends must be filled in, or a graphics card may read anything at all.
            m.colors = colors ?? Filled(v.Length, Color.white);
            m.normals = Triples(n) ?? Filled(v.Length, Vector3.up);
            if (uv is ITypedArray<float> ut)
            {
                var q = ut.ToArray();
                var to = new Vector2[v.Length];
                for (var i = 0; i < to.Length; i++) to[i] = new(q[i * 2], q[i * 2 + 1]);
                m.uv = to;
            }
            if (bone is ITypedArray<float> bt)
            {
                m.SetUVs(1, Fours(bt));
                m.SetUVs(2, Fours((ITypedArray<float>)weight));
                f.skinned = true;
            }
            if (rest is ITypedArray<float> rt)
            {
                var q = rt.ToArray();
                var to = new Vector3[v.Length];
                for (var i = 0; i < to.Length; i++) to[i] = new(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]);
                m.SetUVs(3, to);
            }
            var ix = index is ITypedArray<uint> it ? Array.ConvertAll(it.ToArray(), x => (int)x) : Enumerable.Range(0, v.Length).ToArray();
            if (kind is 2 or 3) m.SetIndices(ix, kind == 2 ? MeshTopology.LineStrip : MeshTopology.Lines, 0);
            else
            {
                for (var i = 0; i + 2 < ix.Length; i += 3) (ix[i + 1], ix[i + 2]) = (ix[i + 2], ix[i + 1]);
                m.SetTriangles(ix, 0);
            }
        }

        static T[] Filled<T>(int n, T with) { var a = new T[n]; Array.Fill(a, with); return a; }
        static Vector4[] Fours(ITypedArray<float> t)
        {
            var q = t.ToArray();
            var to = new Vector4[q.Length / 4];
            for (var i = 0; i < to.Length; i++) to[i] = new(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]);
            return to;
        }

        /// What clothes and hair edges need to know at every corner (Person.hlsl).
        public void Dress(int id, object edge, object cloth, object paint, object mask)
        {
            var m = forms[id].mesh;
            var n = m.vertexCount;
            void Give(int at, object a) => m.SetUVs(at, a is ITypedArray<float> t ? Fours(t) : new Vector4[n]);
            Give(4, edge);
            Give(5, cloth);
            Give(6, paint);
            var much = new Vector4[n];
            if (mask is ITypedArray<float> q) { var f = q.ToArray(); for (var i = 0; i < n; i++) much[i].x = f[i]; }
            m.SetUVs(7, much);
        }

        /// Where every bone of every raccoon of a flock is now.
        public void Fur(int id, string json, ITypedArray<float> table, int wide, int high)
        {
            if (!looks.TryGetValue(id, out var l)) return;
            if (!l.table)
            {
                l.table = new Texture2D(wide, high, TextureFormat.RGBAFloat, false, true) { filterMode = FilterMode.Point };
                l.mat.SetTexture("_FurBones", l.table);
                l.mat.EnableKeyword("_FUR");
                foreach (var (k, v) in JObject.Parse(json))
                    if (v is JArray a) l.mat.SetVector(k, new((float)a[0], (float)a[1], (float)a[2], a.Count > 3 ? (float)a[3] : 0));
                    else l.mat.SetFloat(k, (float)v);
            }
            l.table.SetPixelData(table.ToArray(), 0);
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
            var parts = JArray.Parse(json);
            if (parts.Count < 2) return;
            var m = forms[id].mesh;
            var all = m.GetIndices(0);
            m.subMeshCount = parts.Count;
            for (var i = 0; i < parts.Count; i++)
            {
                var from = Mathf.Min((int)parts[i][0], all.Length);
                m.SetTriangles(all, from, Mathf.Clamp(parts[i][1].Type == JTokenType.Null ? int.MaxValue : (int)Math.Min((double)parts[i][1], int.MaxValue), 0, all.Length - from), i, false);
            }
            m.RecalculateBounds();
        }

        public void Paint(int id, string json)
        {
            var p = JObject.Parse(json);
            if (!looks.TryGetValue(id, out var l)) looks[id] = l = new Look { mat = new Material(paint) { name = "stage " + id } };
            var m = l.mat;
            float F(string k) => (float)p[k];
            bool B(string k) => (bool)p[k];
            float N(string k, int i) => (float)p[k][i];
            var c = p["c"];
            var see = B("see");
            // Unity takes a tint for a screen colour and turns it into light itself: hand it one, or dark things go black.
            m.SetColor(Tint, new Color((float)c[0], (float)c[1], (float)c[2], (float)c[3]).gamma);
            m.SetVector("_Glow", new((float)p["glow"][0], (float)p["glow"][1], (float)p["glow"][2], 1));
            m.SetVector("_Self", new(N("self", 0), N("self", 1), N("self", 2), N("self", 3)));
            m.SetFloat("_GlowAt", N("self", 4));
            m.SetVector("_LaidU", new(N("laid", 0), N("laid", 1), N("laid", 2), 0));
            m.SetVector("_LaidV", new(N("laid", 3), N("laid", 4), N("laid", 5), 0));
            l.shines = (int)p["shines"];
            m.SetFloat("_Shines", l.shines != 0 ? 1 : 0);
            m.SetTexture("_ShineMap", l.shines != 0 && sheets.TryGetValue(l.shines, out var lit) ? lit.picture : null);
            m.SetFloat("_Lit", B("lit") ? 1 : 0);
            m.SetFloat("_Flat", B("flat") ? 1 : 0);
            m.SetFloat("_Body", B("body") ? 1 : 0);
            m.SetFloat("_Clothed", (int)p["cloth"] != 0 ? 1 : 0);
            if ((int)p["cloth"] != 0 && sheets.TryGetValue((int)p["cloth"], out var wear)) m.SetTexture("_Cloth", wear.picture);
            if (B("person")) m.EnableKeyword("_PERSON"); else m.DisableKeyword("_PERSON");
            m.SetFloat("_Fogged", B("fog") ? 1 : 0);
            m.SetFloat("_Add", B("add") ? 1 : 0);
            m.SetFloat("_Cutoff", F("cut"));
            // Mirrored left to right and turned round with it, so front stays front.
            m.SetFloat("_Cull", (int)p["side"] switch { 0 => 2, 1 => 1, _ => 0 });
            m.SetFloat("_Src", B("shade") ? 0 : see ? 5 : 1);
            m.SetFloat("_Dst", B("shade") ? 6 : B("add") ? 1 : see ? 10 : 0);
            m.SetFloat("_Art", l.art = (int)p["art"]);
            m.SetVector("_ArtDark", new(N("dark", 0), N("dark", 1), N("dark", 2), 0));
            m.SetVector("_ArtLight", new(N("light", 0), N("light", 1), N("light", 2), 0));
            m.SetFloat("_SrcA", see ? 0 : 1);
            m.SetFloat("_DstA", see ? 1 : 0);
            m.SetFloat("_ZWrite", B("deep") ? 1 : 0);
            m.SetFloat("_ZTest", B("top") ? 8 : 4);
            m.SetFloat("_NearF", (float)p["near"][0]);
            m.SetFloat("_NearU", (float)p["near"][1]);
            m.SetFloat("_Round", l.art == 0 && F("size") > 0 && (int)p["map"] == 0 ? 1 : 0);
            m.SetVector("_Eyes", p["eyes"] is JArray e ? new((float)e[0], (float)e[1], 1, 0) : new(0, 1, 0, 0));
            m.renderQueue = see ? 3000 : F("cut") > 0 ? 2450 : 2000;
            m.SetOverrideTag("RenderType", see ? "Transparent" : "Opaque");
            (l.map, l.size, l.see) = ((int)p["map"], F("size"), see);
            m.SetTexture(Map, l.map != 0 && sheets.TryGetValue(l.map, out var s) ? s.picture : null);
        }

        public void Picture(int id, int w, int h, ITypedArray<double> orders, string json)
        {
            var p = JObject.Parse(json);
            if (!sheets.TryGetValue(id, out var s))
            {
                sheets[id] = s = new Sheet((int)p["canvas"], w, h, (bool)p["srgb"], (bool)p["flip"]);
                if ((bool)p["wrap"]) s.picture.wrapMode = TextureWrapMode.Repeat;
                if ((bool)p["sharp"]) s.picture.filterMode = FilterMode.Point;
            }
            s.Draw(orders.ToArray());
        }

        public void Pixels(int id, object data)
        {
            if (id == -1) Sheet.Words = Sheet.Words.Concat(JArray.Parse((string)data).Select(x => (string)x)).ToArray();
            else if (id < -1) Sheet.Images[-2 - id] = ((ITypedArray<byte>)data).ToArray();
            else { var t = sheets[id].picture; t.SetPixelData(((ITypedArray<byte>)data).ToArray(), 0); t.Apply(true); }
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
            if (nums.Length < n) nums = new float[n * 2];
            var all = (ITypedArray<float>)js.InvokeMethod("out");
            all.Read(0, (ulong)n, nums, 0);
            foreach (var s in sheets.Values) s.Turn(waitForPictures);

            Vector3 Column(int c) => new(-nums[c], nums[c + 4], nums[c + 8]);
            eye.transform.SetPositionAndRotation(Column(3), Quaternion.LookRotation(-Column(2), Column(1)));
            eye.fieldOfView = nums[12];
            eye.clearFlags = plain != null ? CameraClearFlags.SolidColor : CameraClearFlags.Skybox;
            if (plain is { } flat) eye.backgroundColor = flat;
            stamp++;
            drawn = 0;
            Shader.SetGlobalFloat("_PdSting", 0);
            var i = 13;
            var lamp = 0;
            var tan = Mathf.Tan(nums[12] * Mathf.Deg2Rad / 2);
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
                    l.range = nums[c + 4] > 0 ? nums[c + 4] : 20;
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
                // The bones may take it anywhere.
                if ((flags & 4) != 0) how.worldBounds = Anywhere;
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
            for (; lamp < lamps.Count; lamp++) lamps[lamp].enabled = false;
            foreach (var k in kept.Values)
            {
                drawn += k.shown.Count + k.drawn.Count;
                foreach (var (how, form, part, at) in k.drawn) { drawn--; Put(how, form, part, at); }
            }
        }

        // ---- What stands still ----

        sealed class Stand { public readonly List<MeshRenderer> shown = new(); public readonly List<(RenderParams, Form, int, Matrix4x4)> drawn = new(); }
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
            lips.Dispose();
            if (town) UnityEngine.Object.Destroy(town.gameObject);
            foreach (var f in forms.Values) UnityEngine.Object.Destroy(f.mesh);
            foreach (var l in looks.Values) { UnityEngine.Object.Destroy(l.mat); if (l.table) UnityEngine.Object.Destroy(l.table); }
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
