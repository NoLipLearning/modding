using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using PaidLeave.CarPaint;
using PaidLeave.Sim;
using PaidLeave.Three;

/// Drives one of every vehicle round a bend, into a wall and on on flat tyres, on the C# springs and without them: nothing may break on the
/// way, no number may be lost, and what comes off must come off. Is it the same as the browser's? That is not asked here.
static class Drive
{
    static FrameCars[] Cars() => new[]
    {
        new FrameCars { police = true }, new FrameCars { police = true, suv = true }, new FrameCars { color = 0x883322 },
        new FrameCars { ambulance = true }, new FrameCars { ambulance = true, engine = true }, new FrameCars { hirail = true },
    };
    static List<FrameCars> At(double t)
    {
        var all = Cars();
        for (var i = 0; i < all.Length; i++)
        {
            var c = all[i];
            var turn = Math.Max(0, Math.Min(1.2, t - 1));
            var gone = t < 4 ? t * 12 : 48 + Math.Min(t - 4, 6) * 5;
            (c.yaw, c.speed) = (turn, t < 4 ? 12 : t < 10 ? 5 : 0);
            c.pos = new Vec3 { x = i * 9 + Math.Sin(turn) * gone * 0.4, y = 0, z = gone };
            c.lights = t > 0.5;
            c.blink = t < 2 ? 1 : 0;
            c.drift = t > 1 && t < 2 ? 0.3 : 0;
            c.dents = new List<VehicleDents>();
            if (t >= 4) c.dents.Add(new VehicleDents { x = 0.2, z = c.engine == true ? 3.6 : c.ambulance == true ? 2.95 : 2.4, deep = 1 });
            if (t >= 5) c.dents.Add(new VehicleDents { x = 0.95, z = 0.4, deep = 1 });
            if (t >= 5.5) c.dents.Add(new VehicleDents { x = 0.95, z = 0.4, deep = 1 });
            if (t >= 4) c.flats = 5;
            if (t >= 6) (c.glass, c.trunkAt, c.strips) = (1, 6, 2);
            if (c.ambulance == true && c.engine != true) c.leaves = new List<double> { 0.5, 0.5, 0, 0.3 };
        }
        return all.ToList(0);
    }

    static readonly JsonSerializerSettings Plain = new JsonSerializerSettings { NullValueHandling = NullValueHandling.Ignore };
    static double[] Sum(float[] a, int many)
    {
        double one = 0, two = 0;
        for (var i = 0; i < many; i++) (one, two) = (one + a[i], two + a[i] * (i % 7 + 1));
        return new[] { many, one, two };
    }
    /// The browser's cars and these on the same way (comparePage.ts, `drive` and `picture`): every thing, every picture.
    public static int Compare(V8ScriptEngine js, List<float[]> lists, bool sprung)
    {
        js.Invoke("drive", sprung);
        var root = new Group();
        var thrown = new List<string>();
        string F(double v) => (Math.Abs(v) < 0.0005 ? 0 : v).ToString("0.000", CultureInfo.InvariantCulture);
        CarBits.Throw = (a, b, n, seed, colors, outside, speed, size, flat, what) => thrown.Add($"{n} {seed} {string.Join(" ", colors)} {(outside ? "true" : "false")} {what} {F(a.x)} {F(a.y)} {F(a.z)} {F(b.x)} {F(b.y)} {F(b.z)}");
        var cars = new MovingCars(root, sprung ? new SprungCars(() => null) : null);
        int bad = 0, things = 0, pictures = 0;
        double most = 0;
        var when = new HashSet<string>();
        for (var n = 0; n < 30 * 12; n++)
        {
            var t = n / 30.0;
            thrown.Clear();
            var at = At(t);
            cars.Apply(at, t, (0, 0));
            root.UpdateMatrixWorld(true);
            lists.Clear();
            var theirs = JObject.Parse((string)js.Invoke("picture", JsonConvert.SerializeObject(at, Plain), t));
            var numbers = lists[0];
            var names = theirs["names"].Select(x => (string)x).ToList(0);
            int i = 0, k = 0;
            void Tell(string s) { when.Add($"{t:0.00}"); if (bad++ < 40) Console.WriteLine($"{t:0.00} s: {s}"); }
            void Walk(Object3D o, string path)
            {
                var l = new List<double>();
                if (!(o is Mesh) || o.visible)
                {
                    l.AddRange(o.matrixWorld.elements);
                    if (o is PaidLeave.Three.Light light) l.Add(light.intensity);
                    if (o is InstancedMesh many) { l.Add(many.count); l.AddRange(Sum(many.instanceMatrix.array, many.count * 16)); }
                    else if (o is Mesh m) { var a = m.geometry.GetAttribute("position").array; l.AddRange(Sum(a, a.Length)); l.Add(m.material.emissiveIntensity); }
                }
                var name = $"{path} {(o.visible ? "true" : "false")} {l.Count}";
                things++;
                if (i >= names.Count || names[i] != name) throw new Exception($"{name} is here, {(i < names.Count ? names[i] : "nothing")} there");
                i++;
                for (var e = 0; e < l.Count; e++, k++)
                {
                    // (Sums of thousands of corners, in halves of the numbers' last place.)
                    var off = Math.Abs(l[e] - numbers[k]) / (e < 16 ? 1 : 100 + Math.Abs(numbers[k]));
                    most = Math.Max(most, off);
                    if (!(off < 1e-3)) { Tell($"{name}, number {e}: {numbers[k]} there, {l[e]:0.####} here"); k += l.Count - e; break; }
                }
                if (o.visible) for (var c = 0; c < o.children.Count; c++) Walk(o.children[c], $"{path}/{c}{o.children[c].name}");
            }
            try
            {
                foreach (var o in root.children[0].children) Walk(o, o is InstancedMesh ? "marks" : o.name);
                if (i != names.Count) Tell($"{names[i]} is missing here");
            }
            catch (Exception e) { Tell(e.Message); break; }
            var told = theirs["thrown"].Select(x => ((string)x).Replace("-0.000", "0.000")).ToList(0);
            if (!told.SequenceEqual(thrown)) Tell($"bits: {string.Join("; ", told.Take(3))} there, {string.Join("; ", thrown.Take(3))} here");
            pictures++;
        }
        Console.WriteLine($"drive {(sprung ? "on springs" : "without springs")}: {pictures} pictures, {things} things, {bad} wrong{(bad > 0 ? $" at {string.Join(" ", when)} s" : "")}, furthest off {most:0.0e0}");
        return bad;
    }
    /// Two players of one call. The second comes in at 7 s, long after the crash, and only has the last few ticks: what came off must lie in
    /// the same places for both in the end.
    sealed class Player : ICarRoom
    {
        public string id;
        public Player other;
        public bool here;
        public MovingCars cars;
        public SprungCars springs;
        public Group root = new Group();
        public World world = new World { level = new Level { id = "none", colliders = new List<Box>(), solids = new List<IAabb>() }, incident = new Incident { id = "x" }, seed = 1, frames = new List<TypesFrame>() };
        public int Me { get; set; }
        public IReadOnlyList<(string id, int seat)> All => here && other.here ? new[] { ("a", 0), ("b", 1) } : new[] { (id, Me) };
        /// (A tick later: a message takes its time.)
        public readonly List<CarsTold> post = new List<CarsTold>();
        public int told;
        public void Tell(string to, CarsTold what) { told++; other.post.Add(JsonConvert.DeserializeObject<CarsTold>(JsonConvert.SerializeObject(what))); }
        public Player() { springs = new SprungCars(() => world) { room = () => this }; cars = new MovingCars(root, springs); }
        public void Step(double t)
        {
            foreach (var p in post) springs.Heard(p);
            post.Clear();
            world.t = t;
            world.frames.Add(new TypesFrame { t = t, cars = At(t) });
            if (world.frames.Count > 8) world.frames.RemoveAt(0);
            cars.Apply(At(t), t);
        }
        public string Loose()
        {
            var l = new List<string>();
            foreach (var o in root.children[0].children)
                if (o.visible && o.name != null && o.name.StartsWith("loose ") && Math.Abs(o.position.y) < 0.6) l.Add($"{o.name} {o.position.x:0.0} {o.position.z:0.0}");
            l.Sort(StringComparer.Ordinal);
            return string.Join("; ", l);
        }
    }
    public static int Coop()
    {
        CarBits.Throw = null;
        Player a = new Player { id = "a", Me = 0, here = true }, b = new Player { id = "b", Me = 1 };
        (a.other, b.other) = (b, a);
        for (var n = 0; n < 30 * 20; n++)
        {
            a.Step(n / 30.0);
            if (n < 210) continue;
            b.here = true;
            b.Step(n / 30.0);
            if (n == 210) Console.WriteLine($"as the second comes in: {b.Loose()}");
        }
        var same = a.Loose() == b.Loose() && a.Loose() != "";
        Console.WriteLine($"co-op: {(same ? "the same" : "DIFFERENT")}, {a.told} and {b.told} messages\n  {a.Loose()}{(same ? "" : "\n  " + b.Loose())}");
        return same ? 0 : 1;
    }

    static List<T> ToList<T>(this IEnumerable<T> a, int _) => new List<T>(a);

    public static int Run()
    {
        var bad = 0;
        foreach (var sprung in new[] { false, true })
        {
            var root = new Group();
            int bits = 0, smoke = 0;
            CarBits.Throw = (a, b, n, seed, colors, outside, speed, size, flat, what) => bits++;
            var cars = new MovingCars(root, sprung ? new SprungCars(() => null) : null) { smokes = (c, t) => smoke++ };
            var clock = Stopwatch.StartNew();
            double worst = 0;
            var names = new SortedDictionary<string, int>();
            for (var n = 0; n < 60 * 14; n++)
            {
                var t = n / 60.0;
                var at = clock.Elapsed.TotalMilliseconds;
                cars.Apply(At(t), t, (0, 0));
                if (n > 60) worst = Math.Max(worst, clock.Elapsed.TotalMilliseconds - at);
                root.UpdateMatrixWorld(true);
                if (n % 30 != 0) continue;
                root.Traverse(o =>
                {
                    if (o.matrixWorld.elements.Any(v => double.IsNaN(v) || Math.Abs(v) > 500)) { bad++; Console.WriteLine($"{t:0.0} s: {o.name} is nowhere"); }
                    if (o is Mesh m && m.geometry?.GetAttribute("position") is { } p && p.array.Any(float.IsNaN)) { bad++; Console.WriteLine($"{t:0.0} s: {o.name} has no shape"); }
                });
            }
            root.Traverse(o => { if (o.name is "loose bumper" or "loose hubcap" or "loose door" or "flat tyre" or "broken lamp" or "cracks") names[o.name] = names.TryGetValue(o.name, out var k) ? k + 1 : 1; });
            var marks = 0;
            root.Traverse(o => { if (o.name == "skidMarks") marks = ((InstancedMesh)o).count; });
            Console.WriteLine($"{(sprung ? "springs" : "no springs")}: {clock.Elapsed.TotalMilliseconds / 840:0.00} ms a picture, worst {worst:0.0}; {marks} skid marks, {smoke} smoke, {bits} bits; {string.Join(", ", names.Select(k => $"{k.Value} {k.Key}"))}");
            if (sprung && (marks == 0 || !names.ContainsKey("loose bumper") || !names.ContainsKey("flat tyre") || !names.ContainsKey("broken lamp"))) { bad++; Console.WriteLine("something that should have come off or been left behind was not"); }
            cars.Clear();
            cars.Apply(new List<FrameCars>(), 20);
        }
        return bad;
    }
}
