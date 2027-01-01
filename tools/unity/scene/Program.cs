// Builds the scenes that page.ts wrote down from PaidLeave.Three, lets SceneList.cs hand them over, and compares. See check.mjs.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.Json;
using PaidLeave.Core;
using PaidLeave.Three;

/// What the list asks for besides, written down as check.mjs wrote down the old one.
sealed class Told : ISceneHost
{
    public readonly List<object[]> all = new();
    static int Sum(float[] a) { if (a == null) return 0; var s = a.Length; foreach (var x in a) s = unchecked(s * 31 + (int)Math.Floor((double)x * 1000 + 0.5)); return s; }
    static int Sum(int[] a) { if (a == null) return 0; var s = a.Length; foreach (var x in a) s = unchecked(s * 31 + x * 1000); return s; }
    public void Shape(int id, int kind, float[] at, float[] n, float[] uv, float[] c, int cSize, int[] index, float[] bone, float[] weight, float[] rest) => all.Add(new object[] { "Shape", id, kind, Sum(at), Sum(n), Sum(uv), Sum(c), cSize, Sum(index), Sum(bone), Sum(weight), Sum(rest) });
    public void Dress(int id, float[] edge, float[] cloth, float[] paint, float[] mask) => all.Add(new object[] { "Dress", id, Sum(edge), Sum(cloth), Sum(paint), Sum(mask) });
    public void Parts(int id, (int start, int count)[] parts) => all.Add(new object[] { "Parts", id, parts });
    public void Paint(int id, PaintLook p) => all.Add(new object[] { "Paint", id, p });
    public void Picture(int id, int w, int h, double[] orders, IReadOnlyList<string> words, PictureLook how) => all.Add(new object[] { "Picture", id, w, h });
    public void Dots(int id, byte[] data) { }
    public void Image(int id, byte[] data) { }
    public void Let(Left what, int id) { }
    public void Fur(int id, IReadOnlyDictionary<string, double[]> coat, float[] table, int wide, int high) => all.Add(new object[] { "Fur", id });
    public void Sky(IReadOnlyDictionary<string, object> numbers) { }
    public void Sky(Color plain) { }
}

static class Program
{
    static float[] bulk;
    static readonly Dictionary<int, Object3D> nodes = new();
    static readonly Dictionary<int, BufferGeometry> geos = new();
    static readonly Dictionary<int, Material> mats = new();
    static readonly Dictionary<int, Texture> pics = new();
    static readonly Dictionary<int, Source> sources = new();
    static readonly Dictionary<int, BufferAttribute> lists = new();
    static readonly Dictionary<int, (int v, PaidLeave.Three.Index i)> indexes = new();

    static double[] D(JsonElement e) => e.EnumerateArray().Select(x => x.GetDouble()).ToArray();
    static bool Null(JsonElement e) => e.ValueKind == JsonValueKind.Null;
    static Color Rgb(JsonElement e) { if (Null(e)) return null; var d = D(e); return new Color(d[0], d[1], d[2]); }
    static float[] Bulk(JsonElement at) { var (from, many) = (at[0].GetInt32(), at[1].GetInt32()); return bulk.AsSpan(from, many).ToArray(); }
    static Vector4[] Fours(double[] d) { var to = new Vector4[d.Length / 4]; for (var i = 0; i < to.Length; i++) to[i] = new Vector4(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]); return to; }

    static BufferAttribute List(JsonElement e)
    {
        if (Null(e)) return null;
        var (u, v) = (e.GetProperty("u").GetInt32(), e.GetProperty("v").GetInt32());
        if (lists.TryGetValue(u, out var a) && a.version == v) return a;
        if (a == null) lists[u] = a = new BufferAttribute(Bulk(e.GetProperty("at")), e.GetProperty("size").GetInt32());
        else a.array = Bulk(e.GetProperty("at"));
        a.version = v;
        return a;
    }

    static void Picture(JsonElement e)
    {
        var u = e.GetProperty("u").GetInt32();
        if (!pics.TryGetValue(u, out var t)) pics[u] = t = new Texture();
        var from = e.GetProperty("from").GetInt32();
        if (!sources.TryGetValue(from, out var s)) sources[from] = s = new Source();
        t.source = s;
        (s.version, s.width, s.height) = (e.GetProperty("v").GetInt32(), (int)e.GetProperty("w").GetDouble(), (int)e.GetProperty("h").GetDouble());
        if (e.GetProperty("canvas").GetBoolean()) { s.canvas ??= new Page(); if (s.canvas.width != s.width) s.canvas.width = s.width; if (s.canvas.height != s.height) s.canvas.height = s.height; }
        else if (!e.GetProperty("none").GetBoolean()) s.data = Array.Empty<byte>();
        t.matrixAutoUpdate = e.GetProperty("auto").GetBoolean();
        D(e.GetProperty("m")).CopyTo(t.matrix.elements, 0);
        var uv = D(e.GetProperty("uv"));
        t.offset.Set(uv[0], uv[1]); t.repeat.Set(uv[2], uv[3]); t.rotation = uv[4]; t.center.Set(uv[5], uv[6]);
    }

    static void Paint(JsonElement e)
    {
        var u = e.GetProperty("u").GetInt32();
        var art = e.GetProperty("art").GetInt32();
        if (!mats.TryGetValue(u, out var m)) mats[u] = m = art == 0 ? new PersonPaint() : art < 0 ? new ShaderMaterial() : new ArtMaterial(art);
        double F(string k) => e.GetProperty(k).GetDouble();
        bool B(string k) => e.GetProperty(k).GetBoolean();
        Texture T(string k) => e.GetProperty(k).GetInt32() is > 0 and var n ? pics[n] : null;
        (m.color, m.emissive, m.emissiveIntensity) = (Rgb(e.GetProperty("c")), Rgb(e.GetProperty("glow")), F("much"));
        (m.opacity, m.transparent, m.map, m.emissiveMap) = (F("o"), B("see"), T("map"), T("shines"));
        (m.vertexColors, m.flatShading, m.side, m.blending, m.shade) = (B("corners"), B("flat"), (Side)(int)F("side"), (Blending)(int)F("blend"), B("shade"));
        (m.alphaTest, m.depthWrite, m.depthTest, m.fog, m.size, m.visible) = (F("cut"), B("deep"), B("test"), B("fog"), F("size"), B("shown"));
        var off = D(e.GetProperty("off"));
        (m.polygonOffset, m.polygonOffsetFactor, m.polygonOffsetUnits) = (off[0] > 0, off[1], off[2]);
        m.self = Null(e.GetProperty("self")) ? null : D(e.GetProperty("self"));
        if (m is ArtMaterial a) (a.dark, a.light, a.sting) = (Rgb(e.GetProperty("dark")) ?? new Color(0), Rgb(e.GetProperty("light")) ?? new Color(0), F("sting"));
        if (!(m is PersonPaint p)) return;
        (p.body, p.person, p.cloth) = (B("body"), B("person"), T("cloth"));
        var eyes = e.GetProperty("eyes");
        p.eyes = Null(eyes) ? null : new Vector2(eyes[0].GetDouble(), eyes[1].GetDouble());
        var bend = e.GetProperty("bend");
        p.bend = null;
        if (!Null(bend))
        {
            var d = D(bend);
            p.bend = new PersonPaint.Bend();
            var f = Fours(d[..12]);
            p.bend.a.Copy(f[0]); p.bend.b.Copy(f[1]); p.bend.c.Copy(f[2]);
            p.bend.toHead.FromArray(d, 12); p.bend.fromHead.FromArray(d, 28);
        }
        var holes = e.GetProperty("holes");
        p.holes = null;
        if (!Null(holes))
        {
            p.holes = new PersonPaint.Holes { kind = holes.GetProperty("kind").GetInt32(), count = holes.GetProperty("n").GetInt32(), at = Fours(D(holes.GetProperty("at"))) };
            var d = D(holes.GetProperty("size"));
            p.holes.size.Set(d[0], d[1], d[2]);
        }
        var marks = e.GetProperty("marks");
        p.marks = null;
        if (!Null(marks))
        {
            p.marks = new PersonPaint.Marks { kind = marks.GetProperty("kind").GetInt32(), count = marks.GetProperty("n").GetInt32(), width = marks.GetProperty("width").GetDouble(), at = Fours(D(marks.GetProperty("at"))), more = D(marks.GetProperty("more")) };
            var (d, k) = (D(marks.GetProperty("down")), D(marks.GetProperty("scale")));
            p.marks.down.Set(d[0], d[1], d[2]);
            p.marks.scale.Set(k[0], k[1], k[2]);
        }
    }

    static void Shape(JsonElement e)
    {
        var u = e.GetProperty("u").GetInt32();
        if (!geos.TryGetValue(u, out var g)) geos[u] = g = new BufferGeometry();
        g.attributes.Clear();
        foreach (var a in e.GetProperty("a").EnumerateObject()) g.SetAttribute(a.Name, List(a.Value));
        var ix = e.GetProperty("index");
        g.index = null;
        if (!Null(ix))
        {
            var (id, v) = (ix.GetProperty("u").GetInt32(), ix.GetProperty("v").GetInt32());
            if (!indexes.TryGetValue(id, out var had) || had.v != v) indexes[id] = had = (v, new PaidLeave.Three.Index(Array.ConvertAll(Bulk(ix.GetProperty("at")), x => (int)x)));
            g.index = had.i;
        }
        g.drawCount = e.GetProperty("drawn").GetDouble();
        g.ClearGroups();
        foreach (var q in e.GetProperty("groups").EnumerateArray()) g.AddGroup(q[0].GetDouble(), q[1].GetDouble(), q[2].GetDouble());
    }

    static Object3D Blank(string s) => s switch
    {
        "lod" => new LOD(), "skin" => new SkinnedMesh(), "mesh" => new Mesh(), "flock" => new Flock(), "dots" => new Points(), "loose" => new LineSegments(), "line" => new Line(), "sprite" => new Sprite(),
        "PointLight" => new PointLight(), "SpotLight" => new SpotLight(), "HemisphereLight" => new HemisphereLight(), "DirectionalLight" => new DirectionalLight(), "AmbientLight" => new AmbientLight(),
        _ => new Object3D(),
    };
    static Object3D Node(JsonElement e)
    {
        var u = e.GetProperty("u").GetInt32();
        if (nodes.TryGetValue(u, out var o)) return o;
        var what = e.GetProperty("is").GetString();
        return nodes[u] = what == "many" ? new InstancedMesh(null, null, List(e.GetProperty("i")).count) : Blank(what);
    }

    static void Thing(JsonElement e)
    {
        var o = Node(e);
        o.name = e.GetProperty("name").GetString();
        (o.visible, o.castShadow, o.renderOrder, o.matrixWorldAutoUpdate) = (e.GetProperty("show").GetBoolean(), e.GetProperty("cast").GetBoolean(), e.GetProperty("order").GetDouble(), e.GetProperty("world").GetBoolean());
        o.matrixAutoUpdate = e.TryGetProperty("at", out var at);
        if (o.matrixAutoUpdate) { var d = D(at); o.position.Set(d[0], d[1], d[2]); o.quaternion.Set(d[3], d[4], d[5], d[6]); o.scale.Set(d[7], d[8], d[9]); }
        else o.matrix.FromArray(D(e.GetProperty("m")));
        o.children.Clear();
        foreach (var k in e.GetProperty("kids").EnumerateArray()) { var c = nodes[k.GetInt32()]; c.parent = o; o.children.Add(c); }
        if (o is Mesh x)
        {
            x.geometry = geos[e.GetProperty("geo").GetInt32()];
            var all = e.GetProperty("mats").EnumerateArray().Select(m => mats[m.GetInt32()]).ToList();
            if (e.GetProperty("parts").GetBoolean()) x.materials = all; else x.material = all[0];
        }
        if (o is InstancedMesh i)
        {
            i.count = e.GetProperty("n").GetInt32();
            var m = List(e.GetProperty("i"));
            (i.instanceMatrix.array, i.instanceMatrix.version) = (m.array, m.version);
            i.instanceColor = List(e.GetProperty("c"));
        }
        if (o is LOD l) { l.levels.Clear(); foreach (var q in e.GetProperty("levels").EnumerateArray()) l.levels.Add(new LOD.Level { @object = nodes[q[0].GetInt32()], distance = q[1].GetDouble(), hysteresis = q[2].GetDouble() }); }
        if (o is Flock f) { f.count = e.GetProperty("n").GetInt32(); f.version = e.GetProperty("v").GetInt32(); f.rows = D(e.GetProperty("rows")).Select(r => (float)r).ToArray(); }
        if (o is SkinnedMesh s)
        {
            // Any of them may be a bone: it only has to know where it is.
            var back = D(e.GetProperty("back"));
            var bones = e.GetProperty("bones").EnumerateArray().Select(b => (Bone)nodes[b.GetInt32()]).ToList();
            s.skeleton = new Skeleton(bones, bones.Select((_, k) => new Matrix4().FromArray(back, k * 16)).ToList());
            s.bindMatrix.FromArray(D(e.GetProperty("bind")));
            foreach (var b in e.GetProperty("free").EnumerateArray()) nodes[b[0].GetInt32()].matrixWorld.FromArray(D(b), 1);
            s.detached = e.GetProperty("loose").GetBoolean();
        }
        if (o is Light y)
        {
            var q = e.GetProperty("light");
            double F(string k) => q.GetProperty(k).GetDouble();
            (y.color, y.intensity) = (Rgb(q.GetProperty("c")), F("k"));
            if (y is PointLight p) (p.distance, p.decay) = (F("d"), F("decay"));
            if (y is SpotLight t) (t.distance, t.angle, t.penumbra, t.decay, t.target) = (F("d"), F("angle"), F("soft"), F("decay"), nodes[q.GetProperty("to").GetInt32()]);
            if (y is DirectionalLight d) d.target = nodes[q.GetProperty("to").GetInt32()];
            if (y is HemisphereLight h) h.groundColor = Rgb(q.GetProperty("ground"));
        }
    }

    static bool Near(double a, double b) => Math.Abs(a - b) <= 2e-5 * (1 + Math.Abs(b)) || double.IsNaN(a) && double.IsNaN(b);
    static bool Near(double[] a, JsonElement b) => b.GetArrayLength() == a.Length && a.Zip(D(b), Near).All(x => x);

    static string Differ(PaintLook p, JsonElement e)
    {
        foreach (var f in typeof(PaintLook).GetFields())
        {
            if (!e.TryGetProperty(f.Name, out var b))
            {
                // Only the C# knows it (the weave of hanging cloth): fine as long as nothing asks for it here.
                if (f.GetValue(p) == null) continue;
                return "no " + f.Name;
            }
            var ok = f.GetValue(p) switch
            {
                bool x => x == b.GetBoolean(),
                int x => x == b.GetInt32(),
                double x => Near(x, b.GetDouble()),
                double[] x => Near(x, b),
                _ => Null(b),
            };
            if (!ok) return $"{f.Name}: {b} was wanted, {JsonSerializer.Serialize(f.GetValue(p))} came";
        }
        return null;
    }
    static string Doors(List<object[]> ours, JsonElement theirs)
    {
        var all = theirs.EnumerateArray().ToList();
        for (var i = 0; i < Math.Max(all.Count, ours.Count); i++)
        {
            if (i >= all.Count) return $"{ours.Count - all.Count} too many, first {ours[i][0]} {ours[i][1]}";
            if (i >= ours.Count) return $"{all.Count - ours.Count} missing, first {all[i].ToString()[..Math.Min(200, all[i].ToString().Length)]}";
            var (a, b) = (ours[i], all[i]);
            if ((string)a[0] != b[0].GetString() || (int)a[1] != b[1].GetInt32()) return $"{a[0]} {a[1]} in place of {b[0]} {b[1]}";
            if (a[2 % a.Length] is PaintLook p) { if (Differ(p, JsonDocument.Parse(b[2].GetString()).RootElement) is { } d) return $"paint {a[1]}, {d}"; }
            else if ((string)a[0] == "Parts")
            {
                var want = JsonDocument.Parse(b[2].GetString()).RootElement.EnumerateArray().Select(q => (q[0].GetInt32(), Null(q[1]) ? 1000000000 : (int)Math.Min(1e9, q[1].GetDouble())));
                if (!want.SequenceEqual(((int, int)[])a[2])) return "parts of " + a[1];
            }
            else for (var k = 2; k < a.Length; k++) if (Math.Abs((double)(int)a[k] - b[k].GetDouble()) > 0) return $"{a[0]} {a[1]}, number {k}: {a[k]} for {b[k]}";
        }
        return null;
    }

    static int Main(string[] args)
    {
        var bad = Quiet.Check() ? 0 : 1;
        foreach (var call in args[1..])
        {
            nodes.Clear(); geos.Clear(); mats.Clear(); pics.Clear(); sources.Clear(); lists.Clear(); indexes.Clear();
            bulk = MemoryMarshal.Cast<byte, float>(File.ReadAllBytes($"{args[0]}/{call}.bin")).ToArray();
            var told = new Told();
            var list = new SceneList(told, 0) { leads = true };
            var eye = new PerspectiveCamera();
            var took = new List<double>();
            var (n, fault, most, things) = (0, 0, 0d, 0);
            foreach (var line in File.ReadLines($"{args[0]}/{call}.json"))
            {
                using var doc = JsonDocument.Parse(line);
                var e = doc.RootElement;
                foreach (var x in e.GetProperty("pics").EnumerateArray()) Picture(x);
                foreach (var x in e.GetProperty("mats").EnumerateArray()) Paint(x);
                foreach (var x in e.GetProperty("geos").EnumerateArray()) Shape(x);
                // They name each other, so all are there first; and three.js has bones that are no `Bone` of ours.
                foreach (var x in e.GetProperty("nodes").EnumerateArray()) if (x.TryGetProperty("bones", out var b)) foreach (var u in b.EnumerateArray()) nodes.TryAdd(u.GetInt32(), new Bone());
                foreach (var x in e.GetProperty("nodes").EnumerateArray()) Node(x);
                foreach (var x in e.GetProperty("nodes").EnumerateArray()) Thing(x);
                list.roots.Clear();
                list.roots.Add(nodes[e.GetProperty("root").GetInt32()]);
                list.fog = Null(e.GetProperty("fog")) ? null : new FogExp2(new Color(e.GetProperty("fog")[0].GetDouble(), e.GetProperty("fog")[1].GetDouble(), e.GetProperty("fog")[2].GetDouble()), e.GetProperty("fog")[3].GetDouble());
                eye.matrixWorld.FromArray(D(e.GetProperty("eye")));
                var want = Bulk(e.GetProperty("out"));
                PersonPaint.BodyLight = want[^2];
                told.all.Clear();
                var from = Stopwatch.GetTimestamp();
                var many = list.Collect(eye);
                took.Add((Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency);
                n++;
                string wrong = null;
                for (var i = 0; i < Math.Max(many, want.Length - 13) && wrong == null; i++)
                {
                    if (i >= many || i + 13 >= want.Length) wrong = $"the list has {many} numbers for {want.Length - 13}";
                    else if (!Near(list.numbers[i], want[i + 13])) wrong = $"number {i}: {list.numbers[i]} for {want[i + 13]}, after {string.Join(" ", want.Skip(Math.Max(0, i + 13 - 24)).Take(24))}, and ours {string.Join(" ", list.numbers.Skip(Math.Max(0, i - 24)).Take(24))}";
                    else most = Math.Max(most, Math.Abs(list.numbers[i] - want[i + 13]));
                }
                things = list.Standing;
                wrong = Doors(told.all, e.GetProperty("doors")) is { } d ? "doors: " + d + (wrong == null ? "" : "; " + wrong) : wrong;
                if (wrong == null) continue;
                if (fault++ == 0) Console.WriteLine($"{call}, picture {n}: {wrong}");
                break;
            }
            bad += fault;
            took.Sort();
            Console.WriteLine($"{call}: {(fault == 0 ? "the same" : "DIFFERENT")}, {n} pictures, furthest apart {most:0.0e0}, {things} things standing, {took[took.Count / 2]:0.00} ms in C#");
        }
        return bad > 0 ? 1 : 0;
    }
}
