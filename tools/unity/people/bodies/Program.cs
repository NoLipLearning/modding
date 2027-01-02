using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json.Linq;
using PaidLeave.People;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using Maker = PaidLeave.Sculpting.Shapes;
using Mesh = PaidLeave.Three.Mesh;

/// See compare.mjs. One of Unity's JavaScript engines plays the browser's bodies; the C# does what was written down, and every list of numbers is compared.
public static class Program
{
    // ---- what came out -----------------------------------------------------------------------------------
    static readonly List<(string name, double[] data)> found = new List<(string, double[])>();
    static void Keep(string name, params double[] a) => found.Add((name, a));
    static void Keep(string name, float[] a) => found.Add((name, a == null ? new double[0] : Array.ConvertAll(a, x => (double)x)));
    static void Keep(string name, byte[] a) => found.Add((name, a == null ? new double[0] : Array.ConvertAll(a, x => (double)x)));
    static void Keep(string name, int[] a) => found.Add((name, a == null ? new double[0] : Array.ConvertAll(a, x => (double)x)));
    static double[] Spot(Vector3 v) => v == null ? new[] { 0.0 } : new[] { 1, v.x, v.y, v.z };
    static double Is(bool on) => on ? 1 : 0;
    static double[] List(Vector3 v) => new[] { v.x, v.y, v.z };
    static IEnumerable<double> Fours(IEnumerable<Vector4> l) => l.SelectMany(v => new[] { v.x, v.y, v.z, v.w });

    /// Faults only the C# can have: a list whose numbers changed without anybody being told.
    static readonly List<string> silent = new List<string>();
    static readonly Dictionary<object, (int version, long sum)> told = new Dictionary<object, (int, long)>(ReferenceEqualityComparer.Instance);
    static void Told(object what, string name, int version, Array numbers)
    {
        long sum = 17;
        if (numbers is float[] f) foreach (var x in f) sum = sum * 31 + BitConverter.SingleToInt32Bits(x);
        else foreach (var x in (byte[])numbers) sum = sum * 31 + x;
        if (told.TryGetValue(what, out var was) && was.version == version && was.sum != sum) silent.Add(name);
        told[what] = (version, sum);
    }

    static readonly Dictionary<object, int> paints = new Dictionary<object, int>(ReferenceEqualityComparer.Instance);
    static int IdOf(object o)
    {
        if (!paints.TryGetValue(o, out var i)) paints[o] = i = paints.Count;
        return i;
    }
    static void Paint(Material m)
    {
        var p = m as PersonPaint;
        // (In the order the page meets them.)
        double id = IdOf(m), ramp = m.gradientMap != null ? IdOf(m.gradientMap) : -1, cloth = p?.cloth != null ? IdOf(p.cloth) : -1;
        Keep("paint", id, m.color.r, m.color.g, m.color.b, (int)m.side, Is(m.flatShading), Is(m.vertexColors), Is(m.transparent), m.opacity, Is(m.visible), Is(p?.body ?? false), Is(p?.person ?? false), ramp, cloth);
        if (p?.body ?? false) Keep("body light", PersonPaint.BodyLight);
        if (m.userData.TryGetValue("uKind", out var kind)) Keep("weave", Fours(new[] { (Vector4)kind }).ToArray());
        if (p?.marks is { } k)
        {
            if (k.kind == 1) Keep("soaking blood", new[] { k.count, k.down.x, k.down.y, k.down.z, k.width }.Concat(Fours(k.at)).Concat(k.more).ToArray());
            else Keep("dots", new[] { k.count, k.down.x, k.down.y, k.down.z, k.scale.x, k.scale.y, k.scale.z }.Concat(Fours(k.at)).Concat(k.more).ToArray());
        }
        if (p?.holes is { } h) Keep("holes in cloth", new[] { h.count, h.size.x, h.size.y, h.size.z }.Concat(Fours(h.at)).ToArray());
    }
    static readonly string[] lists = { "position", "normal", "color", "pdCloth4", "pdPaint", "pdEdge", "pdMask", "skinIndex", "skinWeight" };
    static void Shape(BufferGeometry g)
    {
        foreach (var name in lists)
        {
            var a = g.GetAttribute(name);
            Keep(name, a?.array);
            if (a != null) Told(a, name, a.version, a.array);
        }
        Keep("corners", g.index?.array);
        if (g.boundingSphere is { } b) Keep("ball", b.center.x, b.center.y, b.center.z, b.radius);
    }

    // ---- bodies ------------------------------------------------------------------------------------------
    sealed class Person { public SculptBody it; public Bones joints; public List<Joint> has; public List<BufferGeometry> whole; public int pictures = -1; }
    static readonly List<Person> people = new List<Person>();
    static double ms;

    static void Born(Look look, string[] only)
    {
        var p = new Person { joints = new Bones() };
        p.has = Segment.All.Select(s => Bones.Named(s.name)).Where(j => only == null || only.Contains(Bones.Names[(int)j])).ToList();
        p.it = only == null ? new SculptBody(look, p.joints) : new SculptBody(look, j => p.has.Contains(j) ? p.joints[j] : null);
        p.whole = p.it.meshes.Select(m => m.geometry).ToList();
        people.Add(p);
    }
    static void Show(Person p, bool whole)
    {
        var b = p.it;
        for (var i = 0; i < b.meshes.Count; i++)
        {
            var m = b.meshes[i];
            // As whoever draws it does.
            m.onBeforeRender?.Invoke();
            var here = p.has[i];
            Keep("mesh", (int)here, Is(m.parent == p.joints[here]), Is(m.visible), Is(m.castShadow), Is(m.receiveShadow), Is(m.frustumCulled), m.renderOrder, m.scale.x, m.scale.y, m.scale.z,
                m.position.x, m.position.y, m.position.z, m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w, Is(m is SkinnedMesh), m.geometry.index.count);
            Paint(m.material);
            var wounded = m.geometry != p.whole[i];
            Keep("wounded", Is(wounded));
            if (whole || wounded) Shape(m.geometry);
            if (whole) Shape(p.whole[i]);
            if (!(m is LegMesh s)) continue;
            Keep("leg ball", s.boundingSphere.center.x, s.boundingSphere.center.y, s.boundingSphere.center.z, s.boundingSphere.radius);
            Keep("bones", s.skeleton.bones.SelectMany(o => o.matrixWorld.elements).ToArray());
            Keep("bind", s.skeleton.boneInverses.SelectMany(o => o.elements).Concat(s.bindMatrix.elements).Concat(s.bindMatrixInverse.elements).ToArray());
        }
        Keep("counts", b.meshes.Count, b.Carved(), b.Triangles(), b.head != null ? b.meshes.IndexOf(b.head) : -1);
        if (b.head != null)
        {
            var f = b.FaceHead();
            var at = b.meshes.IndexOf(f.mesh);
            Keep("face head", at, Is(f.whole == p.whole[at]));
            Keep("face slots", f.slots);
            if (whole) Keep("whole face slots", f.wholeSlots);
        }
        var t = b.meshes.Select(m => (m.material as PersonPaint)?.cloth).FirstOrDefault(c => c != null);
        if (t == null || t.source.version == p.pictures) return;
        p.pictures = t.source.version;
        Told(t, "picture", t.source.version, t.source.data);
        Keep("picture", t.source.version, t.source.width, t.source.height, Is(t.srgb), t.anisotropy, Is(t.generateMipmaps), Is(t.flipY), (int)t.magFilter, (int)t.minFilter);
        Keep("picture dots", t.source.data);
    }

    // ---- loose things ------------------------------------------------------------------------------------
    static readonly List<Mesh> sheets = new List<Mesh>();
    static readonly List<Object3D> above = new List<Object3D>();
    static Dots dots;
    static Vector3 dotScale;
    static double[] Numbers(JToken t) => t.Type == JTokenType.Null ? null : t.Select(x => (double)x).ToArray();
    static float[] Floats(JToken t) => t.Type == JTokenType.Null ? null : t.Select(x => (float)(double)x).ToArray();

    static void Sheet(JArray o)
    {
        var kind = (JObject)o[1];
        bool On(string k) => (bool)kind[k];
        var g = new BufferGeometry();
        g.SetAttribute("position", new BufferAttribute(Floats(o[2]), 3));
        if (o[3].Type != JTokenType.Null) g.SetIndex(o[3].Select(x => (int)x).ToList());
        if (o[4].Type != JTokenType.Null) g.SetAttribute("rest", new BufferAttribute(Floats(o[4]), 3));
        if (On("box")) g.ComputeBoundingBox();
        if (On("ball")) g.boundingSphere = new Sphere(new Vector3(0, 0, 0.1), 0.3);
        if ((int)kind["part"] is var part && part != 0) g.SetDrawRange(0, part);
        var paint = new MeshToonMaterial { color = 0x884422, gradientMap = BodyPaints.Gradient, flatShading = On("flat") };
        var m = new Mesh(g, On("flat") ? paint : BodyLight.Lit((Material)paint));
        var (w, a) = (Numbers(o[5]), Numbers(o[6]));
        m.position.Set(w[0], w[1], w[2]);
        m.scale.Set(w[3], w[4], w[5]);
        m.quaternion.Set(w[6], w[7], w[8], w[9]);
        var up = new Group();
        up.position.Set(a[0], a[1], a[2]);
        up.scale.SetScalar(a[3]);
        up.quaternion.Set(a[4], a[5], a[6], a[7]);
        up.Add(m);
        sheets.Add(m);
        above.Add(up);
    }

    // ---- beside the game ---------------------------------------------------------------------------------
    sealed class Fake : IShapeWorker
    {
        public static readonly List<Fake> hired = new List<Fake>();
        public static Fake working;
        public static string wrong = "";
        public Action<ShapeAnswer> OnMessage { get; set; }
        public Action OnError { get; set; }
        public readonly Queue<ShapeAnswer> queue = new Queue<ShapeAnswer>();
        readonly bool quiet = wrong == "quiet";
        public Fake()
        {
            if (wrong == "hire") throw new Exception("no worker");
            hired.Add(this);
            working = this;
            Keep("hired", hired.Count);
        }
        public void Post(ShapeJob job)
        {
            if (wrong == "post") throw new Exception("no post");
            Keep("job", new[] { Is(job.low) }.Concat(job.clothes.Select(l => (double)l.Seed)).Append(-1).Concat(job.looks.Select(l => (double)l.Seed)).ToArray());
            if (quiet) return;
            foreach (var a in ShapeThread.Make(job)) queue.Enqueue(a);
        }
        public void Terminate()
        {
            Keep("fired", hired.IndexOf(this));
            if (working == this) working = null;
        }
        public void Deliver(int most) { for (; most > 0 && working == this && queue.Count > 0; most--) OnMessage?.Invoke(queue.Dequeue()); }
    }

    static void Has(Look c, bool low) => Keep("has", Is(BodyShapes.HasShapes(c)), Is(BodyShapes.HasClothes(c)), Is(BodyShapes.HasClothes(c, low)));
    static void Stats()
    {
        var s = BodyShapes.Stats;
        Keep("stats", s.cached, s.carves, s.lastMs, s.maxMs, s.avgMs);
    }
    static readonly Look plain = new Look { skin = 0x8a5a3c, top = 0xb02a2a, bottom = 0x2b3552, hair = 0x553311, outfitName = "tee", outfit = Outfit.tee, build = "heavy" };

    static void Others()
    {
        foreach (var k in new[] { BigKind.brick, BigKind.pear, BigKind.egg, BigKind.moon, BigKind.spade, BigKind.horse })
        {
            foreach (var s in Segment.All)
            {
                var (a, b) = (BodyShapes.ChunkOf(s.kind, k), BodyShapes.ChunkOf(s.kind, BigKind.none));
                Keep("big scale", BigHeads.Scale(k, s.kind), a.wide, a.high, b.wide, b.high);
                var c = BodyShapes.Chunk(s.kind);
                Keep("chunk", c.wide, c.high);
            }
            for (var y = -0.2; y < 0.8; y += 0.013) Keep("big point", Spot(BigHeads.Point(k, new Vector3(0.1 + y, y, 0.07 - y * 0.2))));
        }
        foreach (var b in new[] { "slim", "average", "heavy", "stocky" }) Keep("width", BodyShapes.BuildWidth(b));
        for (double x = -1; x < 6; x += 0.07) Keep("roll off", BodyLight.RollOff(x));
        foreach (var lamps in new[] { 0, 0.6, 1, 1 })
            foreach (var on in new[] { true, false })
            {
                BodyLight.LitLevel = () => lamps;
                BodyLight.Set(on);
                Paint(BodyLight.OwnLit(new MeshToonMaterial { color = 0x336699, side = Side.Double }));
            }
        BodyLight.Set();
        BodyLight.Exposure = 2;
        Keep("ramp", BodyPaints.Gradient.source.data);
        foreach (var k in new[] { "wool", "cotton", "twill" }) Paint(BodyPaints.Hanging(new MeshToonMaterial { color = 0x336699 }, k));
        var flat = new MeshToonMaterial { color = 0x112233, transparent = true, opacity = 0.5, vertexColors = true, gradientMap = BodyPaints.Gradient, flatShading = true };
        Paint(BodyLight.OwnLit(flat));
        // (The page's copy loses its flat look on the way, as every copy of three.js does.)
        var copy = BodyPaints.Copy(flat);
        copy.flatShading = false;
        Paint(BodyPaints.Clothed(BodyLight.Lit(copy), null));
        var stump = Stumps.Make(0.17);
        Keep("stump", stump.scale.x, stump.scale.y, stump.scale.z, Is(stump.castShadow), Is(stump.name == "stump"), Is(Stumps.Make(1).geometry == stump.geometry));
        Paint(stump.material);
        Shape(stump.geometry);
        var t = GoreStyles.Tune;
        Keep("style", Array.IndexOf(new[] { "now", "wet", "comic", "max" }, GoreStyles.Style), Array.IndexOf(new[] { "now", "tunnel", "crater", "chunk", "pro" }, GoreStyles.Hole), t.entry, t.ring, t.stain, Is(t.comic), Is(t.flat));
    }

    static Quaternion Turn(JArray o, int at) => new Quaternion((double)o[at], (double)o[at + 1], (double)o[at + 2], (double)o[at + 3]);
    static Vector3 V(JArray o, int at) => new Vector3((double)o[at], (double)o[at + 1], (double)o[at + 2]);
    static void Do(JArray o)
    {
        Person Who() => people[(int)o[1]];
        Joint On() => Bones.Named((string)o[2]);
        double N(int i) => (double)o[i];
        switch ((string)o[0])
        {
            case "wait": ms += N(1); break;
            case "quality": BodyShapes.Low = (bool)o[1]; Keep("quality", Is(BodyShapes.Low)); break;
            case "body": Born(Look.Read((JObject)o[1]), o[2].Type == JTokenType.Null ? null : o[2].Select(x => (string)x).ToArray()); break;
            case "turn": Who().joints[On()].quaternion.Copy(Turn(o, 3)); break;
            case "stretch": Who().it.meshes[Who().has.IndexOf(On())].scale.MultiplyScalar(N(3)); break;
            case "carve": Who().it.Carve(On(), V(o, 3), N(6), N(7), (bool)o[8]); break;
            case "update": Who().it.Update(N(2)); break;
            case "heal": Who().it.Heal(); break;
            case "look": Who().it.SetLook(Look.Read((JObject)o[2])); break;
            case "pants": Who().it.SetPants((bool)o[2]); break;
            case "ankle": Who().it.SetAnkle((bool)o[2], Turn(o, 3)); break;
            case "ask":
                {
                    var (b, j, at) = (Who().it, On(), V(o, 3));
                    var c = b.ColorAt(j, at);
                    Keep("colour at", c != null ? new[] { 1, c.r, c.g, c.b } : new[] { 0.0 });
                    Keep("depth", b.Depth(j, at));
                    Keep("straight", Spot(b.Straight(j, at)));
                    var p = b.Probe(j, at, V(o, 6), N(9));
                    Keep("probe", Spot(p.enter).Concat(Spot(p.exit)).ToArray());
                    var s = b.ScaleOf(j);
                    Keep("scale", s.wide, s.high);
                    break;
                }
            case "show": Show(Who(), (bool)o[2]); break;
            case "stats": Stats(); break;
            case "dispose": Who().it.Dispose(); break;
            case "others": Others(); break;
            case "dots": dots = new Dots(new PersonPaint(), dotScale = new Vector3(1.5, 0.5, 1.5)); break;
            case "dots add": dots.Add(V(o, 1), N(4), N(5)); break;
            case "dots scale": dotScale.MultiplyScalar(N(1)); break;
            case "dots update": dots.Update(N(1), V(o, 2)); break;
            case "dots show": dots.Follow(); Keep("dot count", dots.Count); Paint(dots.material); break;
            case "shapes":
                {
                    var c = Look.Read((JObject)o[1]);
                    Has(c, !BodyShapes.Low);
                    var n = 0;
                    while (BodyShapes.Prebuild(c)) if (++n % 5 == 0) Has(c, !BodyShapes.Low);
                    Keep("prebuilt", n);
                    Has(c, !BodyShapes.Low);
                    break;
                }
            case "adopt":
                {
                    var c = Look.Read((JObject)o[1]);
                    var all = BodyShapes.ShapesOf(c, true).ToList();
                    Keep("answers", all.Select(a => (double)a.built.position.count).ToArray());
                    foreach (var a in all)
                    {
                        Keep("position", a.built.position.array);
                        Keep("tile", a.tile);
                        BodyShapes.Adopt(a);
                    }
                    var some = BodyShapes.ClothesOf(new[] { c, plain, c }, true).ToList();
                    Keep("answers", some.Select(a => (double)a.built.position.count).ToArray());
                    foreach (var a in some) Keep("tile", a.tile);
                    Keep("has", Is(BodyShapes.HasShapes(c)), Is(BodyShapes.HasClothes(c)));
                    break;
                }
            case "sheet": Sheet(o); break;
            case "as cloth": LooseCloth.AsCloth(sheets[(int)o[1]], o[2].Select(t => sheets[(int)t]).ToArray()); break;
            case "mend": LooseCloth.Mend(sheets[(int)o[1]]); break;
            case "copy holes": LooseCloth.CopyHoles(sheets[(int)o[1]], sheets[(int)o[2]]); break;
            case "sheet size": sheets[(int)o[1]].scale.MultiplyScalar(N(2)); break;
            case "pierce":
                above[(int)o[1]].UpdateMatrixWorld(true);
                LooseCloth.Pierce(sheets[(int)o[1]], V(o, 2), V(o, 5), N(8), N(9));
                break;
            case "sheet show":
                {
                    var m = sheets[(int)o[1]];
                    m.onBeforeRender?.Invoke();
                    Keep("cloth", LooseCloth.HolesIn(m), Is(LooseCloth.IsCloth(m)), Is(m.userData.ContainsKey("trim")), Is(m.userData.ContainsKey("holes")));
                    Paint(m.material);
                    Keep("ball", m.geometry.boundingSphere is { } b ? new[] { b.center.x, b.center.y, b.center.z, b.radius } : new double[0]);
                    break;
                }
            case "side": SculptAhead.Hire = (bool)o[1] ? (Func<IShapeWorker>)null : () => new Fake(); break;
            case "side wrong": Fake.wrong = (string)o[1]; break;
            case "side error": Fake.working?.OnError?.Invoke(); break;
            case "side state":
                {
                    var c = Look.Read((JObject)o[1]);
                    Keep("side state", Fake.working != null ? Fake.working.queue.Count : -1, Is(BodyShapes.HasShapes(c)), Is(BodyShapes.HasClothes(c)));
                    break;
                }
            case "expect": SculptAhead.Expect(o[1].Select(l => Look.Read((JObject)l)).ToList()); break;
            // (One at a time: what a part starts may be done by somebody else than who made it.)
            case "deliver": for (var i = 0; i < N(1); i++) SculptAhead.Deliver(); break;
            default: throw new Exception("what is " + o[0]);
        }
    }

    static void Fresh()
    {
        SculptAhead.Hire = null;
        SculptAhead.Reset();
        BodyShapes.Reset();
        Fake.hired.Clear();
        (Fake.working, Fake.wrong) = (null, "");
        BodyShapes.Now = () => ms += 0.25;
        BodyLight.LitLevel = () => 1;
        PersonPaint.BodyLight = 0;
        ms = 1000;
        found.Clear();
        people.Clear();
        sheets.Clear();
        above.Clear();
        paints.Clear();
        told.Clear();
    }

    /// Bodies whose shapes a real thread made, against bodies made on the spot.
    static int Threaded()
    {
        var looks = new[]
        {
            plain, new Look { skin = 0xf0c8a8, top = 0x3a6a4a, bottom = 0x3a3a3a, hair = 0xc8a050, woman = true, outfitName = "hoodie", outfit = Outfit.hoodie, big = true },
            new Look { skin = 0x4a2c1c, top = 0x2d3138, bottom = 0x2b3552, hair = 0x14110f, vest = true, build = "slim" },
        };
        var bad = 0;
        // (Nobody made the third one's head and hands beside the game, and they have no clothes to wait for.)
        bool Ready(Look l) => l == looks[2] ? BodyShapes.HasClothes(l) : BodyShapes.HasShapes(l);
        List<(string name, double[] data)> Bodies(bool ahead)
        {
            Fresh();
            BodyShapes.Maker = new Maker();
            BodyShapes.Low = true;
            if (ahead)
            {
                SculptAhead.Hire = () => new ShapeThread();
                SculptAhead.Expect(new[] { looks[0], looks[1] });
            }
            // The third walks in unexpected: the clothes come while the game goes on.
            Born(looks[2], null);
            var w = Stopwatch.StartNew();
            for (var t = 0; w.ElapsedMilliseconds < 60000; t++)
            {
                SculptAhead.Deliver();
                people[0].it.Update(t * 0.016);
                if (looks.All(Ready)) break;
                if (!ahead) foreach (var l in looks) BodyShapes.Prebuild(l);
                Thread.Sleep(1);
            }
            foreach (var l in looks) if (!Ready(l)) { Console.WriteLine("   DIFFERENT: a shape never came"); bad++; }
            var made = BodyShapes.Stats.cached;
            people[0].it.Update(1000);
            Born(looks[0], null);
            Born(looks[1], null);
            if (BodyShapes.Stats.cached != made) { Console.WriteLine("   DIFFERENT: shapes were made again"); bad++; }
            found.Clear();
            foreach (var p in people)
            {
                p.pictures = -1;
                Show(p, true);
            }
            return new List<(string, double[])>(found);
        }
        var (a, b) = (Bodies(false), Bodies(true));
        long n = 0;
        for (var i = 0; i < Math.Max(a.Count, b.Count); i++)
        {
            // (How often the picture was put together depends on how fast the thread is.)
            if (i < a.Count && a[i].name == "picture") continue;
            if (i >= a.Count || i >= b.Count || a[i].name != b[i].name || !a[i].data.SequenceEqual(b[i].data)) { Console.WriteLine($"   DIFFERENT: {(i < a.Count ? a[i].name : "a list too many")}"); bad++; }
            else n += a[i].data.Length;
        }
        Console.WriteLine($"made by a real thread against made on the spot (both C#): {a.Count} lists, {n} numbers, {(bad == 0 ? "exactly the same" : bad + " different")}");
        return bad;
    }

    sealed class Tally { public double far; public string where = ""; public long n, over; }
    public static int Main(string[] a)
    {
        // The old game's officers have thinner arms.
        PaidLeave.Sculpting.Anatomy.OfficerArms = PaidLeave.Sculpting.Anatomy.OwnArms = 1;
        var (page, side, only) = (File.ReadAllText(a[0]), File.ReadAllText(a[1]), a.Length > 2 ? a[2] : "");
        var tally = new Dictionary<string, Tally>();
        var bad = 0;
        V8ScriptEngine Start(string gore, string hole)
        {
            var js = new V8ScriptEngine();
            js.AddHostObject("say", new Action<object>(s => Console.WriteLine("   says: " + s)));
            js.Execute("globalThis.console = { log: say, warn: say, error: say, info: say }; globalThis.URL = class { constructor(a, b) { this.href = b + a; } };" +
                "globalThis.URLSearchParams = class { constructor(s) { this.all = Object.fromEntries(s.replace('?', '').split('&').filter(Boolean).map((x) => x.split('='))); } get(k) { return this.all[k] ?? null; } };");
            if (gore != null || hole != null) js.Execute($"globalThis.location = {{ search: '?{(gore != null ? "gore=" + gore + "&" : "")}{(hole != null ? "hole=" + hole : "")}' }}");
            js.Execute("side.js", "globalThis.sideCode = function (globalThis) {" + side + "\n}");
            js.Execute("page.js", page);
            return js;
        }
        var todo = new List<(string play, int seed, string gore, string hole)>();
        using (var js = Start(null, null)) foreach (var p in ((string)js.Script.plays()).Split('|')) todo.Add((p, 7, null, null));
        foreach (var hole in new[] { "now", "tunnel", "crater", "chunk", "pro", "promeaty", "probleed", "propaint", "procomic", "nonsense" })
            foreach (var p in new[] { "others", "life: any 1", "cloth" }) todo.Add((p, 50 + hole.Length, hole == "chunk" ? "nonsense" : null, hole));
        foreach (var gore in new[] { "wet", "comic", "max" }) foreach (var p in new[] { "others", "life: any 2" }) todo.Add((p, 90, gore, null));
        foreach (var seed in new[] { 11, 12, 13 }) foreach (var p in new[] { "cloth", "dots", "shapes", "beside: fine", "life: any 3", "life: any 5" }) todo.Add((p, seed, null, null));

        foreach (var (play, seed, gore, hole) in todo)
        {
            var name = play + (seed == 7 ? "" : $" (dice {seed})") + (gore != null ? $" ?gore={gore}" : "") + (hole != null ? $" ?hole={hole}" : "");
            if (!name.Contains(only)) continue;
            using var js = Start(gore, hole);
            var w = Stopwatch.StartNew();
            var ops = JArray.Parse((string)js.Script.play(play, seed));
            var old = w.ElapsedMilliseconds;
            w.Restart();
            Fresh();
            GoreStyles.Choose(gore, hole);
            foreach (JArray o in ops) Do(o);
            var now = w.ElapsedMilliseconds;
            var names = ((string)js.Script.names()).Split('|');
            var wrong = 0;
            void Wrong(string s) { if (++wrong <= 6) Console.WriteLine("   DIFFERENT: " + s); }
            for (var i = 0; i < Math.Max(names.Length, found.Count); i++)
            {
                if (i >= names.Length || i >= found.Count || names[i] != found[i].name)
                {
                    Wrong($"list {i} is '{(i < names.Length ? names[i] : "none")}', in C# '{(i < found.Count ? found[i].name : "none")}'");
                    break;
                }
                var (p, q) = (((ITypedArray<double>)js.Script.list(i)).ToArray(), found[i].data);
                if (p.Length != q.Length) { Wrong($"{names[i]} (list {i}): {p.Length} numbers, {q.Length} in C#"); continue; }
                if (!tally.TryGetValue(names[i], out var t)) tally[names[i]] = t = new Tally();
                t.n += p.Length;
                var first = -1;
                double far = 0;
                for (var k = 0; k < p.Length; k++)
                {
                    var d = p[k] == q[k] || (double.IsNaN(p[k]) && double.IsNaN(q[k])) ? 0 : Math.Abs(p[k] - q[k]);
                    if (double.IsNaN(d)) d = double.PositiveInfinity;
                    if (d > 1e-6) { t.over++; if (first < 0) first = k; }
                    far = Math.Max(far, d);
                }
                if (far > t.far) (t.far, t.where) = (far, name);
                if (first >= 0) Wrong($"{names[i]} (list {i}): {far:0.0e+0}, first at {first} of {p.Length}: {p[first]:R} and {q[first]:R}");
            }
            foreach (var s in silent.Distinct()) Wrong($"{s} changed in C# without a new version");
            silent.Clear();
            bad += wrong;
            Console.WriteLine($"{(wrong == 0 ? "same" : $"{wrong} DIFFERENT")}: {name}: {ops.Count} doings, {found.Count} lists; {old} ms in TypeScript, {now} in C#");
        }
        GoreStyles.Choose(null, null);
        if (only == "" || only == "thread") bad += Threaded();
        Console.WriteLine("The furthest apart:");
        foreach (var (name, t) in tally) Console.WriteLine($"   {name}: {t.far:0.0e+0}{(t.far > 0 ? $" ({t.where})" : "")}, {t.n} numbers{(t.over > 0 ? $", {t.over} OVER 1e-6" : "")}");
        Console.WriteLine(bad == 0 ? "ALL THE SAME" : $"{bad} DIFFERENT");
        return bad == 0 ? 0 : 1;
    }
}
