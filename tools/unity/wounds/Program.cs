using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json.Linq;
using PaidLeave;
using PaidLeave.Items;
using PaidLeave.People;
using PaidLeave.Sculpting;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using Gore = PaidLeave.People.Gore;
using Hit = PaidLeave.Sim.Hit;
using Path = System.IO.Path;
using Joint = PaidLeave.People.Joint;
using Look = PaidLeave.Sculpting.Look;
using Json = PaidLeave.Sim.Json;
using IPerson = PaidLeave.People.IPerson;
using Js = PaidLeave.Town.Js;
using Mesh = PaidLeave.Three.Mesh;
using Line = PaidLeave.Three.Line;
using N3 = System.Numerics.Vector3;
using Vector3 = PaidLeave.Three.Vector3;

/// What FlecksUnity.cs and BillowsUnity.cs do for the browser's code, without drawing.
public sealed class FleckDoor
{
    public readonly Flecks flecks = new();
    public GobDoor Billows { get; }
    public FleckDoor() => Billows = new GobDoor(flecks);
    public static float[] Read(object a) => (a as ITypedArray<float>)?.ToArray();
    static N3 At(float[] f, int i) => new(f[i], f[i + 1], f[i + 2]);
    public void Place(object boxes) => flecks.Place(Read(boxes));
    public void Hit(double seed, object about, int what, object colours, object pane, object floor) { var f = Read(about); flecks.Hit((uint)seed, At(f, 0), At(f, 3), (int)f[6], f[7], f[8], f[9] > 0, what, Read(colours), Read(pane), Read(floor)); }
    public void Dust(double seed, object about) { var f = Read(about); flecks.Dust((uint)seed, At(f, 0), At(f, 3), (int)f[6], At(f, 7)); }
    public void Blood(double seed, object about, object floor) { var f = Read(about); flecks.Blood((uint)seed, At(f, 0), At(f, 3), (int)f[6], f[7], At(f, 8), Read(floor)); }
    public int Landed(object into) { var from = flecks.Landed(); var to = (ITypedArray<float>)into; var n = Math.Min(from.Length, (int)to.Length); if (n > 0) to.Write(from, 0, (ulong)n, 0); return n; }
    public void Reset() => flecks.Reset();
    public int Count() => flecks.Count;
    public void Step(double dt) => flecks.Step((float)dt);
}
public sealed class GobDoor
{
    public readonly Gobs gobs;
    ITypedArray<float> given, back;
    readonly float[] fresh = new float[16384], down = new float[4096];
    public GobDoor(Flecks place) => gobs = new Gobs(place);
    public bool Muzzles => false;
    public void Share(object given, object back, object shown) => (this.given, this.back) = ((ITypedArray<float>)given, (ITypedArray<float>)back);
    public void Gobs(int max) => gobs.Room(max);
    public void ClearGobs() => gobs.Clear();
    public void Gob(object floor) { given.Read(0, PaidLeave.Gobs.Numbers, fresh, 0); gobs.Throw(fresh.AsSpan(0, PaidLeave.Gobs.Numbers), FleckDoor.Read(floor)); }
    public int StepGobs(double dt, int one) { gobs.Step((float)dt, down, one); back.Write(down, 0, (ulong)(1 + (int)down[0] * PaidLeave.Gobs.Asks), 0); return gobs.Moving; }
    public void AnswerGob(int i, bool sticks, double x, double z) => gobs.Answer(i, sticks, (float)x, (float)z);
}

/// Somebody with bones and nothing on them, who writes down what is done to them.
sealed class Stand : IPerson
{
    public readonly string name;
    readonly List<string> told;
    public Stand(string name, Look look, List<string> told) { (this.name, Look, this.told) = (name, look, told); Dressed = new Dressed(Bones, look, false, (_, _) => 0); }
    static string N(params double[] a) => string.Join(" ", a.Select(x => (Js.Round(x * 1e4) / 1e4 + 0).ToString("0.0000")).Select(s => s == "-0.0000" ? "0.0000" : s));
    void Say(params object[] a) => told.Add(name + " " + string.Join(" ", a.Select(x => x is bool b ? b ? "true" : "false" : x.ToString())));
    public Bones Bones { get; } = new Bones();
    public Look Look { get; }
    public Dressed Dressed { get; }
    public void SetClock(double t) => Say("clock", N(t));
    public void Carve(Joint j, Vector3 at, double r, uint seed, bool later = false) => Say("carve", Bones.Names[(int)j], N(at.x, at.y, at.z, r), seed, later);
    public (Vector3 enter, Vector3 exit) Probe(Joint j, Vector3 from, Vector3 d, double far) => j == Joint.HipL ? (null, null) : (from.Clone().AddScaledVector(d, 0.1), from.Clone().AddScaledVector(d, 0.4));
    public void Heal() => Say("heal");
    public bool ShotHand(char s, Vector3 at, Vector3 d) { Say("hand", s, N(at.x, at.y, at.z, d.x, d.y, d.z)); return false; }
    public Joint PartHit(Joint j, Vector3 at, Vector3 d) => j == Joint.ElbowR ? Joint.HandR : j;
    public int? ColorAt(Joint j, Vector3 at) => j == Joint.Neck ? 0x123456 : (int?)null;
    public Vector3 Bent(Joint j, Vector3 at) => at.Clone();
    // ---- Not asked by the wounds ----
    public void SetLook(Look look) { }
    public void SetFace(in FaceInput f) { }
    public bool LivingFace => false;
    public void SetBare(bool on) { }
    public void SetBareHead(bool on) { }
    public void SetPants(bool down) { }
    public void SetBig(bool on) { }
    public void SetNet(string hands) { }
    public bool Clench { get; set; }
    public double HandSize => 1;
    public BodyFit FitOf(string part) => null;
    public void SetLost(IReadOnlyList<LostLimb> lost) { }
    public void ApplyPose(IReadOnlyList<double> pose) { }
    public void ApplyLivePose(IReadOnlyList<double> pose, in LifeInput f) { }
    public void ApplySkeleton(PaidLeave.Sim.Skeleton s, double t) { }
    public void MarkFree() { }
    public void Update(double t) { }
    public void FitRoof(double t, bool inCar) { }
    public void Jolt(double t, double k, double dx, double dz, double up = 1, double side = 0) { }
    public void Dispose() { }
}

static class Program
{
    static readonly List<string> wrong = new();
    static string now;
    static double most;
    static long numbers;
    static int pictures;
    static readonly System.Diagnostics.Stopwatch clock = System.Diagnostics.Stopwatch.StartNew();
    static void Tell(string s) { if (!wrong.Contains($"{now}: {s}")) wrong.Add($"{now}: {s}"); }
    static void Near(string what, IReadOnlyList<double> a, IReadOnlyList<double> b, double by = 1e-4)
    {
        if (a.Count != b.Count) { Tell($"{what}: {b.Count} numbers, not {a.Count}"); return; }
        numbers += a.Count;
        for (var i = 0; i < a.Count; i++)
        {
            var d = Math.Abs(a[i] - b[i]);
            if (!(d <= by)) { Tell($"{what}: number {i} is {b[i]}, not {a[i]}"); return; }
            most = Math.Max(most, d);
        }
    }
    static double[] L(JToken t) => t.Type == JTokenType.Null ? Array.Empty<double>() : t.Select(x => (double)x).ToArray();
    static double[] D(IEnumerable<float> f) => f.Select(x => (double)x).ToArray();

    /// An event as the rules' own class, from its words.
    static object Made(Type to, JToken t)
    {
        to = Nullable.GetUnderlyingType(to) ?? to;
        if (t is JArray a)
        {
            var one = to.GetGenericArguments()[0];
            var l = (System.Collections.IList)Activator.CreateInstance(typeof(List<>).MakeGenericType(one).IsAssignableTo(to) ? typeof(List<>).MakeGenericType(one) : to);
            foreach (var x in a) l.Add(Made(one, x));
            return l;
        }
        if (!(t is JObject o)) return to == typeof(object) ? ((JValue)t).Value is long n ? (double)n : ((JValue)t).Value : t.ToObject(to);
        if (o["kind"] != null) to = typeof(Hit);
        else if (to.IsInterface || to == typeof(object) || to == typeof(XZ)) to = typeof(Vec3);
        var made = Activator.CreateInstance(to);
        foreach (var p in o.Properties())
        {
            if (to.GetField(p.Name) is { } f) f.SetValue(made, Made(f.FieldType, p.Value));
            else if (to.GetProperty(p.Name) is { } q) q.SetValue(made, Made(q.PropertyType, p.Value));
            else throw new Exception($"{to.Name} has no {p.Name}");
        }
        return made;
    }

    static readonly string[] Orders = (string[])typeof(Page).GetField("Orders", BindingFlags.NonPublic | BindingFlags.Static).GetValue(null);
    static readonly HashSet<string> Wordy = new() { "fillStyle", "strokeStyle", "lineCap", "lineJoin" };
    /// (A half in the third place goes up in the browser and down here: one part in a thousand of how clear a line is.)
    static bool Alike(string a, string b)
    {
        if (a == b) return true;
        var (x, y) = (a.TrimEnd(')').Split(','), b.TrimEnd(')').Split(','));
        return x.Length == 4 && y.Length == 4 && x.Take(3).SequenceEqual(y.Take(3)) && Math.Abs(double.Parse(x[3]) - double.Parse(y[3])) < 0.00101;
    }
    static void Drawn(JArray a, List<double> o)
    {
        var b = new List<object>();
        for (var i = 0; i < o.Count;)
        {
            var name = Orders[(int)o[i]];
            var n = (int)o[i + 1];
            var l = o.Skip(i + 2).Take(n).Select(x => (object)x).ToArray();
            if (Wordy.Contains(name) && n > 0)
            {
                if ((double)l[0] >= 0) l[0] = Page.Words[(int)(double)l[0]];
                else for (var k = 2 - (int)(double)l[0]; k < n; k += 2) l[k] = Page.Words[(int)(double)l[k]];
            }
            b.Add(name);
            b.AddRange(l);
            i += 2 + n;
        }
        if (a.Count != b.Count) { Tell($"picture: {b.Count} words of orders, not {a.Count}"); return; }
        for (var i = 0; i < b.Count; i++)
            if (a[i].Type == JTokenType.String ? !(b[i] is string word && Alike((string)a[i], word)) : !(b[i] is double d && Math.Abs(d - (double)a[i]) < 1e-9)) { Tell($"picture: word {i} is {b[i]}, not {a[i]}"); return; }
    }

    sealed class Thing { public double[] at, all, colors, shape, mat; public int many; public Page map; }
    static List<Thing> Seen(Object3D scene, Object3D lumps)
    {
        scene.UpdateMatrixWorld(true);
        var to = new List<Thing>();
        void Walk(Object3D o)
        {
            if (o == lumps || !o.visible) return;
            if (o is Mesh x && x.geometry != null)
            {
                var m = x.material;
                var many = o as InstancedMesh;
                var n = many == null ? -1 : Math.Min(many.count, many.instanceMatrix.count);
                double B(bool b) => b ? 1 : 0;
                to.Add(new Thing
                {
                    many = n,
                    at = o.matrixWorld.elements.ToArray(),
                    all = many == null ? new double[0] : D(many.instanceMatrix.array.Take(n * 16)),
                    colors = many?.instanceColor == null ? new double[0] : D(many.instanceColor.array.Take(n * 3)),
                    shape = D(x.geometry.attributes.position.array),
                    mat = new[] { m.color.r, m.color.g, m.color.b, m.emissive?.r ?? 0, m.emissiveIntensity, m.opacity, B(m.transparent), B(m.depthWrite), B(m.polygonOffset), m.polygonOffsetFactor, m.polygonOffsetUnits, (int)m.side, B(m.fog), o.renderOrder, B(o.castShadow), B(o.receiveShadow) },
                    map = m.map?.source.canvas,
                });
            }
            foreach (var c in o.children) Walk(c);
        }
        foreach (var c in scene.children) Walk(c);
        return to;
    }

    // ---- The place ----

    static JArray Box(double x, double y, double z, double hx, double hy, double hz)
    {
        // Twelve triangles, each side facing out.
        var a = new List<double>();
        for (var k = 0; k < 3; k++)
            foreach (var s in new[] { 1, -1 })
            {
                double[] P(double u, double v) { var p = new double[3]; (p[k], p[(k + 1) % 3], p[(k + 2) % 3]) = (s, u * s, v); return new[] { x + p[0] * hx, y + p[1] * hy, z + p[2] * hz }; }
                foreach (var c in new[] { P(-1, -1), P(1, -1), P(1, 1), P(-1, -1), P(1, 1), P(-1, 1) }) a.AddRange(c);
            }
        return new JArray(a);
    }

    static JObject Place(JToken hills)
    {
        var wall = Box(0, 1.5, 3, 4, 1.5, 0.1);
        var room = Box(-5, 1.5, 0, 0.1, 1.5, 3);
        var corners = new JArray(Enumerable.Range(0, 36 * 3).Select(i => 0.3 + i * 7 % 10 * 0.05));
        JObject Solid(double x, double y, double z, double hx, double hy, double hz) => JObject.FromObject(new { center = new { x, y, z }, half = new { x = hx, y = hy, z = hz } });
        // Two panes: each two triangles.
        var glass = new JArray(new[] { -.5, 1, 1.01, .5, 1, 1.01, .5, 1.5, 1.01, -.5, 1, 1.01, .5, 1.5, 1.01, -.5, 1.5, 1.01, .6, 1, 1.01, 1.2, 1, 1.01, 1.2, 1.5, 1.01, .6, 1, 1.01, 1.2, 1.5, 1.01, .6, 1.5, 1.01 });
        return new JObject
        {
            ["level"] = hills,
            ["meshes"] = new JArray(
                new JObject { ["name"] = "wall", ["at"] = wall, ["color"] = 0x99775a },
                new JObject { ["name"] = "room", ["at"] = room, ["color"] = 0xffffff, ["corners"] = corners },
                new JObject { ["name"] = "poles", ["at"] = Box(0, 1, 0, 0.1, 1, 0.1), ["color"] = 0xddccbb, ["copies"] = JArray.Parse("[{x:-2,y:0,z:-3,color:8947848},{x:2,y:0,z:-3,color:4473924}]") },
                new JObject { ["name"] = "film", ["at"] = Box(0, 1.5, 2.7, 4, 1.5, 0.01), ["color"] = 0xffffff, ["see"] = true },
                new JObject { ["name"] = "body", ["at"] = Box(0, 0.6, 0, 1.6, 0.4, 1), ["color"] = 0xffffff, ["part"] = "paint", ["car"] = 0x2244aa },
                new JObject { ["name"] = "glass", ["at"] = glass, ["color"] = 0x88aacc, ["part"] = "glass", ["car"] = 0x2244aa, ["see"] = true },
                new JObject { ["name"] = "tyre", ["at"] = Box(-1, 0.1, 1.05, 0.3, 0.1, 0.05), ["color"] = 0x111111, ["part"] = "rubber", ["car"] = 0x2244aa },
                new JObject { ["name"] = "trim", ["at"] = Box(1.3, 0.1, 1.05, 0.2, 0.1, 0.05), ["color"] = 0xcccccc, ["part"] = "chrome", ["car"] = 0x2244aa }),
            ["boxes"] = new JArray(Solid(0, 1.5, 3, 4, 1.5, 0.1), Solid(-5, 1.5, 0, 0.1, 1.5, 3), Solid(-2, 1, -3, 0.12, 1, 0.12), Solid(2, 1, -3, 0.12, 1, 0.12), Solid(4, 0.5, 0, 1.9, 0.5, 1.2)),
        };
    }

    static Object3D Level(JObject s)
    {
        var level = new Group();
        foreach (var m in s["meshes"])
        {
            var geo = new BufferGeometry();
            geo.SetAttribute("position", new BufferAttribute(L(m["at"]).Select(x => (float)x).ToArray(), 3));
            if (m["corners"] != null) geo.SetAttribute("color", new BufferAttribute(L(m["corners"]).Select(x => (float)x).ToArray(), 3));
            var mat = new MeshToonMaterial { color = new Color((double)m["color"]), vertexColors = m["corners"] != null, transparent = m["see"] != null };
            var copies = m["copies"] as JArray;
            var mesh = copies != null ? new InstancedMesh(geo, mat, copies.Count) : new Mesh(geo, mat);
            for (var i = 0; i < copies?.Count; i++)
            {
                ((InstancedMesh)mesh).SetMatrixAt(i, new Matrix4().MakeTranslation((double)copies[i]["x"], (double)copies[i]["y"], (double)copies[i]["z"]));
                ((InstancedMesh)mesh).SetColorAt(i, new Color((double)copies[i]["color"]));
            }
            mesh.name = (string)m["name"];
            if (m["part"] != null) mesh.userData["part"] = (string)m["part"];
            if (m["car"] != null)
            {
                var car = new Group();
                car.userData["car"] = new Dictionary<string, object> { ["paint"] = (double)m["car"] };
                car.position.Set(4, 0, 0);
                car.rotation.y = 0.4;
                car.Add(mesh);
                level.Add(car);
            }
            else level.Add(mesh);
        }
        return level;
    }

    static int Main(string[] args)
    {
        Run(args[0], "flat", new JObject());
        Run(args[0], "hills", JToken.Parse(File.ReadAllText(Path.Combine(args.Length > 1 ? args[1] : "content/levels", "hillside.json"))));
        foreach (var g in wrong.GroupBy(w => string.Join(" ", w.Split(": ").Last().Split(' ').Where(x => !x.Any(char.IsDigit)))).OrderBy(g => -g.Count())) Console.WriteLine($"{g.Count()} times: {g.Key}");
        foreach (var w in wrong.Where(w => !w.Contains("lump:")).Take(40)) Console.WriteLine(w);
        Console.WriteLine($"{pictures} pictures, {numbers} numbers, the most any is off: {most}. {(wrong.Count == 0 ? "All the same." : wrong.Count + " wrong")}");
        return wrong.Count == 0 ? 0 : 1;
    }

    static void Run(string script, string place, JToken hills)
    {
        using var js = new V8ScriptEngine();
        js.Execute("globalThis.hosts = {}; globalThis.host = { Log() {}, Bytes() { return null; } };");
        var hosts = (ScriptObject)js.Global.GetProperty("hosts");
        var door = new FleckDoor();
        hosts.SetProperty("flecks", door);
        hosts.SetProperty("ground", new GroundEffects());
        js.Execute(File.ReadAllText(script));

        var s = Place(hills);
        var told = new List<string>();
        var scene = new Scene();
        var level = Level(s);
        // The hills only matter for how high the ground is.
        Terrain.SetTerrain(Json.Read<PaidLeave.Sim.Level>(hills.ToString()));
        var looks = new[] { "{\"skin\":13215590,\"top\":3368618,\"bottom\":2236962,\"hair\":2759178}", "{\"skin\":9127187,\"top\":11141120,\"bottom\":4473924,\"hair\":0}" };
        var people = new Dictionary<string, Stand>();
        var all = new JArray();
        for (var i = 0; i < 2; i++)
        {
            var p = new Stand("person" + i, Look.Read(looks[i]), told);
            var b = p.Bones;
            b.root.position.Set(i * 1.5 - 0.5, i == 0 ? 0 : 0.2, 1 - i);
            b.root.rotation.y = 0.5 + i;
            if (i == 1) b.root.rotation.x = -1.4;
            b.spine.rotation.x = 0.3; b.neck.rotation.y = 0.4; b.R.sh.rotation.x = -1; b.R.el.rotation.x = -0.5; b.LL.hip.rotation.x = -0.7;
            scene.Add(b.root);
            var joints = new JArray();
            for (var j = 0; j < Bones.Count; j++)
            {
                var o = b[(Joint)j];
                joints.Add(JObject.FromObject(new { name = Bones.Names[j], parent = Bones.Parent[j] is { } up ? Bones.Names[(int)up] : null, at = new[] { o.position.x, o.position.y, o.position.z }, turn = new[] { o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w }, scale = new[] { o.scale.x, o.scale.y, o.scale.z } }));
            }
            all.Add(new JObject { ["name"] = p.name, ["look"] = JObject.Parse(looks[i]), ["joints"] = joints });
            people[p.name] = p;
        }
        s["people"] = all;
        js.Invoke("start", s.ToString());

        scene.Add(level);
        scene.UpdateMatrixWorld(true);
        var solids = s["boxes"].Select(b => (Box)Made(typeof(Box), b)).ToList();
        var much = 1.0;
        Vector3 eye = null;
        var flecks = new Flecks();
        var gore = new Gore(scene, () => much, () => level, () => eye, () => solids, flecks);
        var lumps = (InstancedMesh)typeof(Lumps).GetField("mesh", BindingFlags.NonPublic | BindingFlags.Instance).GetValue(typeof(Gore).GetField("lumps", BindingFlags.NonPublic | BindingFlags.Instance).GetValue(gore));

        var still = false;
        void Check(string what)
        {
            if (still) return;
            now = $"{place}, {what}";
            pictures++;
            if (Environment.GetEnvironmentVariable("SLOW") != null) Console.WriteLine($"{clock.ElapsedMilliseconds} ms {now}");
            var t = JObject.Parse((string)js.Invoke("picture"));
            var a = (JArray)t["things"];
            var b = Seen(scene, lumps);
            if (a.Count != b.Count) Tell($"{b.Count} things, not {a.Count}");
            // Which way round they were hung in the scene doesn't show: each is laid beside the nearest of its kind.
            var left = b.ToList();
            foreach (var x in a)
            {
                double[] at = L(x["at"]), all = L(x["all"]), shape = L(x["shape"]), mat = L(x["mat"]);
                double Off(Thing y)
                {
                    if (y.many != (int)x["many"] || y.shape.Length != shape.Length || y.all.Length != all.Length) return 1e9 + Math.Abs(y.shape.Length - shape.Length);
                    double d = 0;
                    for (var i = 0; i < 16; i++) d += Math.Abs(y.at[i] - at[i]);
                    for (var i = 0; i < mat.Length; i++) d += 1000 * Math.Abs(y.mat[i] - mat[i]);
                    for (var i = 0; i < shape.Length; i++) d += 100 * Math.Abs(y.shape[i] - shape[i]);
                    if ((x["map"].Type == JTokenType.Null) != (y.map == null)) d += 1e6;
                    return d;
                }
                if (left.Count == 0) break;
                var y = left.OrderBy(Off).First();
                left.Remove(y);
                var name = $"thing of {shape.Length / 3} corners, {x["many"]} copies";
                if ((int)x["many"] != y.many) { Tell($"{name}: {y.many} copies of {y.shape.Length / 3} corners"); continue; }
                // (A bare hole in the clothes is turned any way round by the dice, and three.js throws them for each new mesh's name as well.)
                var any = (int)x["many"] < 0 && shape.Length == 48;
                Near(name + " place", any ? at.Skip(8).ToArray() : at, any ? y.at.Skip(8).ToArray() : y.at);
                Near(name + " copies", all, y.all);
                Near(name + " colours", L(x["colors"]), y.colors, 1e-3);
                Near(name + " shape", shape, y.shape);
                Near(name + " paint", mat, y.mat);
                if (x["map"] is JArray map && y.map != null) Drawn(map, y.map.orders);
            }
            var said = t["told"].Select(x => (string)x).Where(x => !x.Contains(" pierce ")).ToList();
            for (var i = 0; i < Math.Max(said.Count, told.Count); i++)
            {
                string one = i < said.Count ? said[i] : "nothing", two = i < told.Count ? told[i] : "nothing";
                if (one != two && !Close(one, two)) { Tell($"to the body: {two}, not {one}"); break; }
            }
            told.Clear();
            Near("lens", L(t["lens"]), D(gore.Lens));
            if ((int)t["count"] != gore.Count()) Tell($"counts {gore.Count()}, not {t["count"]}");
            if ((bool)t["aiding"] != gore.Aiding()) Tell($"first aid {gore.Aiding()}");
            // What flies: both lots of it are C#'s, so what differs is what was asked of it.
            Near("what flies", new double[] { door.flecks.Count, door.flecks.Moving, door.flecks.InAir }, new double[] { flecks.Count, flecks.Moving, flecks.InAir });
            var (n, m) = (door.flecks.DrawPieces(), flecks.DrawPieces());
            Near("pieces", D(door.flecks.PieceMesh.Take(n * Flecks.PieceNumbers)), D(flecks.PieceMesh.Take(m * Flecks.PieceNumbers)), 2e-3);
            (n, m) = (door.flecks.DrawAir(new N3(0, 1, -4), N3.UnitX, N3.UnitY), flecks.DrawAir(new N3(0, 1, -4), N3.UnitX, N3.UnitY));
            Near("in the air", D(door.flecks.AirMesh.Take(n * Flecks.AirNumbers)), D(flecks.AirMesh.Take(m * Flecks.AirNumbers)), 2e-3);
            for (var i = 0; i < lumps.count; i++)
            {
                door.Billows.gobs.Lies(i, out var o, out var x, out var y, out var z, out var c);
                var e = lumps.instanceMatrix.array;
                Near("lump", new double[] { x.X, x.Y, x.Z, y.X, y.Y, y.Z, z.X, z.Y, z.Z, o.X, o.Y, o.Z, c.X, c.Y, c.Z }, new double[] { e[i * 16], e[i * 16 + 1], e[i * 16 + 2], e[i * 16 + 4], e[i * 16 + 5], e[i * 16 + 6], e[i * 16 + 8], e[i * 16 + 9], e[i * 16 + 10], e[i * 16 + 12], e[i * 16 + 13], e[i * 16 + 14], lumps.instanceColor.GetX(i), lumps.instanceColor.GetY(i), lumps.instanceColor.GetZ(i) }, 2e-3);
            }
        }
        static bool Close(string a, string b)
        {
            var (x, y) = (a.Split(' '), b.Split(' '));
            return x.Length == y.Length && x.Zip(y, (p, q) => p == q || p.Contains('.') && double.TryParse(p, out var u) && double.TryParse(q, out var v) && Math.Abs(u - v) < 3e-4).All(ok => ok);
        }

        uint dice = 5;
        var t = 1.0;
        void Do(string what, string who, bool particles = true, int steps = 12)
        {
            var o = JObject.Parse(what);
            o["t"] = t;
            Js.Seed(++dice);
            js.Invoke("seed", (double)dice);
            js.Invoke("event", o.ToString(), who, particles);
            gore.ApplyEvent((SimEvent)Made(typeof(SimEvent), o), who == null ? null : people[who], particles);
            var name = (string)o["type"] + " " + ((string)o["hit"]?["tag"] ?? (string)o["hit"]?["part"]) + " " + o["gun"];
            Check($"{t:0.0} s: {name}");
            for (var i = 0; i < steps; i++)
            {
                js.Invoke("update", 1 / 30.0);
                gore.Update(1 / 30.0);
                if (i == steps - 1) Check($"{t:0.0} s: {name}, {i + 1} later");
            }
            t += steps / 30.0;
        }
        void Set(double amount, double x, double y, double z) { much = amount; eye = new Vector3(x, y, z); js.Invoke("set", amount, x, y, z); }
        // Hit on part `part` of somebody, `side` across from the middle of it, from the front or the back.
        void Shoot(string who, int part, double side = 0, string gun = null, double dz = -1, bool particles = true, string kind = "driver")
        {
            var spec = SkeletonRules.HIT_PARTS[part];
            var bone = people[who].Bones[Bones.Named(spec.pivot)];
            bone.UpdateWorldMatrix(true, false);
            var d = new Vector3(0.2, -0.1, dz).Normalize();
            var back = bone.GetWorldQuaternion(new Quaternion()).Invert();
            var local = d.Clone().ApplyQuaternion(back).MultiplyScalar(-spec.r).Add(new Vector3((spec.a.x + spec.b.x) / 2 + side, (spec.a.y + spec.b.y) / 2, (spec.a.z + spec.b.z) / 2));
            var p = bone.LocalToWorld(local.Clone());
            local.MultiplyScalar(SkeletonRules.BODY_SCALE);
            object V(Vector3 v) => new { v.x, v.y, v.z };
            var e = JObject.FromObject(new { type = "shot", from = V(p.Clone().AddScaledVector(d, -3)), dir = V(d), by = "officer", hit = new { kind, part, zone = spec.zone, local = V(local), p = V(p), n = V(d.Clone().Negate()) } });
            if (gun != null) e["gun"] = gun;
            if (gun == "shotgun") e["pellets"] = JArray.Parse("[{dir:{x:0.1,y:0,z:-1},hit:null},{dir:{x:-0.1,y:0.05,z:-1},hit:{kind:'world',p:{x:-0.5,y:1,z:-5},n:{x:0,y:0,z:1},tag:'fence'}}]");
            Do(e.ToString(), who, particles, 8);
        }
        void Wall(string tag, double x, double y, double z, double dx, double dy, double dz, bool particles = true)
        {
            var d = new Vector3(dx, dy, dz).Normalize();
            object V(Vector3 v) => new { v.x, v.y, v.z };
            var p = new Vector3(x, y, z);
            var n = Math.Abs(dy) > 0.5 ? new Vector3(0, 1, 0) : Math.Abs(dx) > Math.Abs(dz) ? new Vector3(-Math.Sign(dx), 0, 0) : new Vector3(0, 0, -Math.Sign(dz));
            Do(JObject.FromObject(new { type = "shot", from = V(p.Clone().AddScaledVector(d, -4)), dir = V(d), by = "officer", hit = new { kind = "world", tag, p = V(p), n = V(n) } }).ToString(), null, particles, 4);
        }

        Set(1, 0, 1.4, -2);
        Check("nothing yet");
        for (var part = 0; part < 11; part++) Shoot("person0", part, 0, null, part % 2 == 0 ? -1 : 1);
        Do("{type:'fall',pos:{x:-0.5,y:0,z:1},ragdoll:true}", "person0");
        Do("{type:'down',pos:{x:-0.5,y:0,z:1},ragdoll:true,dead:true,bleed:2}", "person0");
        Do("{type:'settled',pos:{x:-0.4,y:0,z:1.1}}", "person0", true, 40);
        // Again in the same place, and at the eyes.
        for (var k = 0; k < 4; k++) Shoot("person1", 1, 0.01 * k);
        Shoot("person1", 0, 0.05); Shoot("person1", 0, -0.05, null, 1);
        Shoot("person1", 1, 0.1, "rifle"); Shoot("person1", 7, 0, "shotgun"); Shoot("person1", 6, 0, "shotgun"); Shoot("person1", 6, 0, "rifle");
        Shoot("person1", 2, 0, null, 1, true, "civilian");
        Do("{type:'aid'}", "person1", true, 160);
        Do("{type:'down',pos:{x:1,y:0,z:0},dead:false,bleed:0.7}", "person1", true, 30);
        // Without its place on the body, as in old recordings.
        Do("{type:'shot',from:{x:0,y:1,z:-3},dir:{x:0,y:0,z:1},by:'officer',hit:{kind:'civilian',zone:'torso',p:{x:0,y:1,z:0},n:{x:0,y:0,z:-1}}}", "person0");
        foreach (var tag in new[] { "wall", "door:1", "bin", "tree", "hedge", "", "critter:2", "k9" }) Wall(tag, 0.5, 1.2, 2.9, 0.1, 0, 1);
        Wall("wall", -4.9, 1.1, 0.4, -1, 0.05, 0.1); Wall("wall", -4.9, 1.1, 0.4, -1, 0, 0, false);
        Wall("pole", 2, 1, -2.88, 0, 0, -1); Wall("pole", -2, 1, -2.88, 0, 0, -1);
        Wall("ground", 1, 0, 1.5, 0, -1, 0.3); Wall("wall", 20, 1, 20, 0, 0, 1);
        // The car stands at an angle: its side, a tyre, the chrome and both windows until they go.
        Vector3 Car(double x, double y, double z) => new Vector3(x, y, z).ApplyAxisAngle(new Vector3(0, 1, 0), 0.4).Add(new Vector3(4, 0, 0));
        var into = new Vector3(0, 0, -1).ApplyAxisAngle(new Vector3(0, 1, 0), 0.4);
        void OnCar(double x, double y, double z, bool particles = true) { var p = Car(x, y, z); Wall("car", p.x, p.y, p.z, into.x, into.y, into.z, particles); }
        OnCar(0.2, 0.6, 1); OnCar(-1, 0.1, 1.1); OnCar(1.3, 0.1, 1.1);
        for (var k = 0; k < 4; k++) OnCar(-0.1 + 0.1 * k, 1.2, 1.01);
        OnCar(0.9, 1.3, 1.01);
        for (var k = 0; k < 3; k++) OnCar(0.9, 1.2, 1.01, false);
        Do("{type:'carGlass',p:{x:4,y:1.1,z:1},n:{x:0,y:0,z:1}}", null);
        Do("{type:'spray',a:{x:0,y:1.4,z:-2},b:{x:0,y:1.3,z:0.5}}", null);
        Do("{type:'carThump',at:{x:2,y:1,z:1},speed:9}", null, true, 30);
        Do("{type:'carThump',at:{x:2,y:1,z:1},speed:3}", null);
        Do("{type:'critterHit',p:{x:-1,y:0.2,z:-1},dir:{x:0.6,y:0,z:0.8},by:'shot',burst:true,dead:true,n:3}", null, true, 40);
        Do("{type:'critterHit',p:{x:-1,y:0.2,z:-1},dir:{x:0.6,y:0,z:0.8},by:'beanbag',dead:false,n:1}", null);
        Do("{type:'critterHit',p:{x:-1,y:0.2,z:-1},dir:{x:0.6,y:0,z:0.8},by:'beanbag',dead:true,n:1}", null);
        Do("{type:'k9Hit',p:{x:-2,y:0.5,z:1},dir:{x:-0.6,y:0,z:0.8},by:'shot'}", null, true, 30);
        for (var k = 0; k < 8; k++) Do($"{{type:'drip',pos:{{x:{k * 0.3},y:0,z:-1}},size:0.05,n:{k}}}", null, true, 0);
        Do("{type:'taser',a:{x:0,y:1.4,z:-2},b:{x:0,y:1.1,z:0.8}}", null, true, 100);
        // Right by the lens, less of it, and none.
        Set(1, -0.4, 1.2, 0.2); Shoot("person0", 1);
        Set(0.4, -0.4, 1.2, 0.2); Shoot("person0", 4); Do("{type:'drip',pos:{x:2,y:0,z:-1},size:0.05,n:9}", null); Do("{type:'fall',pos:{x:0,y:0,z:0}}", "person0");
        Set(0, 0, 1.4, -2); Shoot("person0", 1); Shoot("person0", 0); Do("{type:'carThump',at:{x:2,y:1,z:1},speed:9}", null);
        // A replay that jumps ahead.
        Set(1, 0, 1.4, -2);
        Shoot("person0", 3, 0, null, -1, false); Shoot("person0", 8, 0, "rifle", -1, false); Do("{type:'aid'}", "person0", false);
        js.Invoke("mend", "person0"); gore.Mend(people["person0"]); Check("mended");
        js.Invoke("reset"); gore.Reset(); Check("clean again");
        Shoot("person0", 1); Wall("wall", 0.5, 1.2, 2.9, 0.1, 0, 1);
        for (var k = 0; k < 3; k++) OnCar(0, 1.2, 1.01);
        // A long night: more of everything than there is room for.
        for (var k = 0; k < 30; k++) { still = k % 10 != 9; Shoot("person" + k % 2, k % 11, 0, k % 3 == 0 ? "shotgun" : null); Do($"{{type:'down',pos:{{x:{k % 7},y:0,z:{k % 5}}},bleed:1}}", "person" + k % 2, true, 2); }
    }
}
