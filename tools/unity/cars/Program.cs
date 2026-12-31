using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using PaidLeave;
using V3 = PaidLeave.Cars.V3;

/// The C# springs and what comes off a car (packages/unity/Assets/Scripts/Cars) without Unity: does a car behave like a car?
/// dotnet run --project tools/unity/cars [say]     `say` writes every tick down
/// dotnet run --project tools/unity/cars replay FILE     plays recorded calls again and says what came of it
/// dotnet run --project tools/unity/cars serve 8123     lends the C# to a browser, to film it there (film.js beside this)
public static class Program
{
    const float Tick = 1f / 30;
    static int bad;
    static void Must(bool ok, string what) { Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {what}"); if (!ok) bad++; }

    /// One tick as it came out: heave, pitch, roll, bumpers.
    sealed class Film : List<float[]>
    {
        public float Most(int i, int from = 0) => this.Skip(from).Max(f => f[i]);
        public float Least(int i, int from = 0) => this.Skip(from).Min(f => f[i]);
    }
    static Cars Fresh(params float[] walls)
    {
        var c = new Cars();
        c.Room(walls);
        c.Come(0, 0.78, 1.45, -1.45, 0.55, 0.11, 0.95, 2.4, 7);
        return c;
    }
    static readonly float[] first = { 0 };
    /// Drives: `at` says where the car is at a tick (x, z, yaw).
    static Film Drive(Cars c, int ticks, Func<int, (float x, float z, float yaw)> at, Action<int> before = null, Func<float, float, float> ground = null)
    {
        var film = new Film();
        for (var i = 0; i < ticks; i++)
        {
            before?.Invoke(i);
            var (x, z, yaw) = at(i);
            float y = 0, nose = 0, ahead = 0, behind = 0;
            if (ground != null)
            {
                var (f, b) = (ground(x, z + 1.45f), ground(x, z - 1.45f));
                (y, nose) = ((f + b) / 2, MathF.Atan2(f - b, 2.9f));
                (ahead, behind) = (ground(x, z + Cars.Ahead), ground(x, z - Cars.Ahead));
            }
            if (ground != null)
            {
                var l = new List<float>();
                c.Loose(l);
                c.Under(Enumerable.Range(0, l.Count / 2).SelectMany(k => new[] { ground(l[k * 2], l[k * 2 + 1]), 0, (ground(l[k * 2], l[k * 2 + 1] + 0.1f) - ground(l[k * 2], l[k * 2 + 1] - 0.1f)) * 5 }).ToArray());
            }
            c.Next(first, new[] { x, y, z, yaw, nose, 0, ahead, behind });
            var o = new float[Cars.Size];
            c.Sits(0, 1, o);
            film.Add(o);
        }
        return film;
    }
    static Func<int, (float, float, float)> Straight(Func<float, float> speed)
    {
        var z = new List<float> { 0 };
        return i => { while (z.Count <= i) z.Add(z[^1] + speed(z.Count * Tick) * Tick); return (0, z[i], 0); };
    }
    static float Deg(float r) => r * 57.3f;
    static Cars.Turn Lies(float[] f, int n) => new() { x = f[n + 4], y = f[n + 5], z = f[n + 6], w = f[n + 7] };
    /// The lowest corner of a bumper.
    static float Low(float[] f, int n)
    {
        var low = 9f;
        for (var i = 0; i < 8; i++) low = Math.Min(low, f[n + 2] + Lies(f, n).Of(new((i & 1) == 0 ? -0.9f : 0.9f, (i & 2) == 0 ? -0.11f : 0.11f, (i & 4) == 0 ? -0.13f : 0.13f)).y);
        return low;
    }

    /// bend.mjs: the cars crumpled in Unity's JavaScript engine, by dents.ts and by Crumple.cs, corner for corner the same?
    static int Crumpled(string page)
    {
        using var js = new Microsoft.ClearScript.V8.V8ScriptEngine();
        js.AddHostObject("host", new Quiet());
        js.Execute("globalThis.hosts ??= {}");
        var c = new Crumple();
        ((Microsoft.ClearScript.ScriptObject)js.Global.GetProperty("hosts")).SetProperty("crumple", c);
        var w = System.Diagnostics.Stopwatch.StartNew();
        js.AddHostObject("now", new Func<double>(() => w.Elapsed.TotalMilliseconds));
        js.AddHostObject("rest", new Action<int>(System.Threading.Thread.Sleep));
        js.Execute("page.js", System.IO.File.ReadAllText(page));
        var said = (string)js.Script.look();
        Console.WriteLine(said + c.Told);
        return said.Contains("DIFFERENT") ? 1 : 0;
    }
    /// coop.mjs: three copies of the same call. What came off, and where it lies, has to end up the same for all of them.
    static int Together(string page)
    {
        foreach (var all in new[] { true, false })
        {
            var post = new List<(int due, string to, string json)>();
            var tick = 0;
            var copies = new Dictionary<string, Microsoft.ClearScript.V8.V8ScriptEngine>();
            void Enter(string id)
            {
                var js = new Microsoft.ClearScript.V8.V8ScriptEngine();
                js.AddHostObject("host", new Quiet());
                js.Execute("globalThis.hosts ??= {}");
                ((Microsoft.ClearScript.ScriptObject)js.Global.GetProperty("hosts")).SetProperty("cars", new Cars());
                // A tenth of a second on its way.
                js.AddHostObject("post", new Action<string, string, string>((_, to, json) => post.Add((tick + 3, to, json))));
                js.Execute("page.js", page);
                js.Script.enter(id, all, tick);
                copies[id] = js;
                var i = 0;
                var room = "[" + string.Join(",", copies.Keys.Select(k => $"{{\"id\":\"{k}\",\"seat\":{i++}}}")) + "]";
                foreach (var c in copies.Values) c.Script.room(room);
            }
            Enter("ann");
            Enter("bob");
            // Between these ticks a copy draws nothing and hears nothing.
            bool Stands(string id) => id == "bob" ? tick is > 24 and < 52 or > 170 and < 230 : id == "cat" && tick is > 400 and < 436;
            var last = 0;
            float[] Parts(string id) => ((string)copies[id].Script.parts()).Trim('[', ']').Split(',').Select(float.Parse).ToArray();
            for (tick = 1; tick <= 660; tick++)
            {
                if (tick == 260) Enter("cat");
                foreach (var (id, js) in copies)
                {
                    js.Script.tick(tick);
                    if (Stands(id)) continue;
                    foreach (var m in post.Where(m => m.to == id && m.due <= tick)) js.Script.hear(m.json);
                    post.RemoveAll(m => m.to == id && m.due <= tick);
                    js.Script.draw();
                }
                if (copies.Keys.Any(Stands) || copies.Count < 3) continue;
                var ann = Parts("ann");
                if (copies.Keys.Any(k => Parts(k).Where((v, i) => i % 4 == 0 && v != ann[i]).Any())) last = tick;
            }
            var right = Parts("ann");
            var kind = all ? "a call" : "patrol";
            string States(float[] p) => string.Join(" ", Enumerable.Range(0, 2).Select(c => string.Concat(Enumerable.Range(0, 8).Select(e => p[(c * 8 + e) * 4]))));
            Must(!right.Where((_, i) => i % 4 == 0).Contains(3), $"{kind}: for the first player parts hang, lie and stay on: {States(right)}");
            Must(new[] { 1f, 2f }.All(s => right.Where((_, i) => i % 4 == 0).Contains(s)) && right[2 * 4] + right[3 * 4] == 2, "   among them a hubcap");
            foreach (var id in new[] { "bob", "cat" })
            {
                var p = Parts(id);
                var far = p.Select((v, i) => i % 4 == 0 ? 0 : Math.Abs(v - right[i])).Max();
                Must(States(p) == States(right) && far < 0.02f, $"   {id} ends up with the same ({States(p)}), {far * 100:0.0} cm apart");
            }
            float[] Ran(string id) => ((string)copies[id].Script.ran()).Split(',').Select(float.Parse).ToArray();
            var worn = Ran("ann");
            Must(worn[0] > Cars.Bare && worn[2] > Cars.Bare && worn[1] + worn[3] == 0, $"   a car on two flat tyres wore them down to the rim ({worn[0]:0.0} m)");
            foreach (var id in new[] { "bob", "cat" })
            {
                var r = Ran(id);
                Must(r.Zip(worn, (x, y) => Math.Abs(x - y)).Max() < 2, $"   {id} sees them as worn ({r[0]:0.0} and {r[2]:0.0} m)");
            }
            string Lamps(string id) => (string)copies[id].Script.lamps();
            Must(Lamps("ann").StartsWith("1 0.") && Lamps("bob") == Lamps("ann") && Lamps("cat") == Lamps("ann"), $"   all three see the same broken lamps, cracks and brake lights ({Lamps("ann")})");
            Must(last < 436 + 170, $"   and nothing differs any more from {last * Tick:0.0} s on (the last stutter ended at {436 * Tick:0.0} s)");
        }
        return bad == 0 ? 0 : 1;
    }
    public sealed class Quiet
    {
        public void Log(string s) { }
        public object Bytes(string name) => null;
    }

    public static int Main(string[] a)
    {
        if (a.Contains("bend")) return Crumpled(a[^1]);
        if (a.Contains("coop")) return Together(File.ReadAllText(a[^1]));
        if (a.Contains("town"))
        {
            var boxes = File.ReadAllText(a[^1]).Trim('[', ']', '\n').Split(',').Select(float.Parse).ToArray();
            // The first time includes getting the code ready to run, the second does not.
            Town(boxes);
            return Town(boxes);
        }
        if (a.Contains("replay")) return Replay(File.ReadLines(a[^1]));
        if (a.Contains("serve")) return Serve(int.Parse(a[^1]));
        var say = a.Contains("say");
        void Say(Film f, int n = 0) { if (say) for (var i = 0; i < f.Count; i++) Console.WriteLine($"   {i,3} heave {f[i][0] * 100,5:0.0} cm pitch {Deg(f[i][1]),5:0.0} roll {Deg(f[i][2]),5:0.0}" + (n > 0 && f[i][n] > 0 ? $"  bumper {f[i][n]} at {f[i][n + 1]:0.00} {f[i][n + 2]:0.00} {f[i][n + 3]:0.00} low {Low(f[i], n):0.00}" : "")); }

        // 20 m/s, brakes at 14 m/s² (what the rules' cars can), stands.
        var f = Drive(Fresh(), 150, Straight(t => t < 1 ? 20 : Math.Max(0, 20 - 14 * (t - 1))));
        Say(f);
        Must(Deg(f.Most(1)) is > 2.5f and < 6, $"braking dips the nose ({Deg(f.Most(1)):0.0} degrees)");
        Must(Deg(f.Least(1, 72)) < -0.8f, $"when it stands it rocks back ({Deg(f.Least(1, 72)):0.0})");
        Must(Math.Abs(Deg(f[^1][1])) < 0.1f, "and comes to rest level");
        f = Drive(Fresh(), 60, Straight(t => 9 * t));
        Must(Deg(f.Least(1)) is < -1.5f and > -5, $"flooring it squats the tail ({Deg(f.Least(1)):0.0})");

        // A bend to the left at 14 m/s: left side up.
        (float, float, float) Bend(int i) { var w = 0.8f * i * Tick; return (14 / 0.8f * (1 - MathF.Cos(w)), 14 / 0.8f * MathF.Sin(w), w); }
        f = Drive(Fresh(), 60, Bend);
        Must(Deg(f.Most(2)) is > 2 and < 7.5f, $"a hard bend to the left leans it right ({Deg(f.Most(2)):0.0})");
        // Any faster and it still does not fall over.
        f = Drive(Fresh(), 90, i => { var w = 2.4f * i * Tick; return (22 / 2.4f * (1 - MathF.Cos(w)), 22 / 2.4f * MathF.Sin(w), w); });
        Must(Deg(f.Most(2)) < 11, $"spinning round at 80 km/h it stays on its wheels ({Deg(f.Most(2)):0.0})");

        // Over a hump 40 cm high and 9 m long at 15 m/s.
        f = Drive(Fresh(), 90, Straight(_ => 15), null, (x, z) => z is > 15 and < 24 ? 0.2f * (1 - MathF.Cos((z - 15) / 9 * MathF.PI * 2)) : 0);
        Say(f);
        Must(f.Most(0) > 0.05f && f.Least(0) < -0.02f, $"a hump throws it up {f.Most(0) * 100:0} cm and lands it {-f.Least(0) * 100:0} cm down");

        // Into a wall head on, on the right of its nose, at 8, 12 and 18 m/s; back off at 3 m/s.
        foreach (var fast in new[] { 6f, 12, 16, 22 })
        {
            var hit = 30;
            var z0 = fast * hit * Tick;
            var c = Fresh(0, 1.5f, z0 + 2.45f + 0.5f, 6, 1.5f, 0.5f);
            var deep = Math.Min(1, (fast - 4) / 16);
            f = Drive(c, 260, i => (0, i <= hit ? fast * i * Tick : z0 - Math.Max(0, i - hit - 60) * 3 * Tick, 0), i => { if (i == hit + 1) c.Hurt(0, -0.6, 2.4, deep, false); });
            Say(f, 3);
            var tail = f.Max(o => o[0] + o[1] * 1.45f);
            Must(Deg(f.Most(1)) < 17 && Deg(f.Most(1)) > (fast > 10 ? 4 : 1.5f), $"{fast} m/s into a wall: nose down {Deg(f.Most(1)):0.0} degrees, tail up {tail * 100:0} cm, bumper {f[^1][3]} (dent {deep:0.00})");
            Must(f.Min(o => o[0] - o[1] * 1.45f) > -0.12f, $"   its nose goes no deeper than {-f.Min(o => o[0] - o[1] * 1.45f) * 100:0} cm onto the wheels");
            Must(f[^1][3] == (deep < 0.35f ? 0 : deep < 0.85f ? 1 : 2), "   the bumper stays, hangs or flies off as hard as it was hit");
            if (deep < 0.35f) continue;
            var on = f.Skip(hit + 2).ToList();
            Must(on.Min(o => Low(o, 3)) > -0.04f, $"   it does not sink into the road ({on.Min(o => Low(o, 3)) * 100:0.0} cm)");
            Must(on.Max(o => o[6]) < z0 + 2.5f, $"   nor go through the wall ({on.Max(o => o[6]) - z0 - 2.45f:0.00} m past it)");
            Must(Low(on[^1], 3) < 0.05f, $"   it drags on the road ({Low(on[^1], 3) * 100:0.0} cm)");
        }

        // Should the rules stop a car right at the wall, which takes two ticks: no higher a tail than when they stop it a tick before.
        {
            float Tail(float last, float back)
            {
                var c = Fresh();
                var f = Drive(c, 90, i => (0, i <= 20 ? i * 16 * Tick : 20 * 16 * Tick + last - (i - 21) * back * Tick, 0), i => { if (i == 21) c.Hurt(0, 0, 2.4, 0.75, false); });
                return f.Max(o => o[0] + o[1] * 1.45f) - 0.11f;
            }
            var (then, most) = (Tail(0, 2.4f), 0f);
            for (var k = 0; k <= 10; k++) most = Math.Max(most, Tail(k * 1.6f * Tick, 0.8f));
            Must(then > 0.2f && most < then * 1.08f, $"stopping right at the wall its tail goes {most * 100:0} cm up, {then * 100:0} when it stopped short");
        }

        // The rear one: hit from behind while standing, then drives on.
        {
            var c = Fresh();
            var at = Straight(t => t < 2 ? 0 : 10);
            f = Drive(c, 330, at, i => { if (i == 20) c.Hurt(0, 0.6, -2.4, 0.5, false); });
            Say(f, 11);
            Must(Deg(f.Skip(20).Take(20).Max(o => Math.Abs(o[2]))) > 1, "hit while it stands, it rocks");
            var gap = 0f;
            for (var i = 21; i < f.Count; i++) if (f[i][11] == 1) gap = Math.Max(gap, Math.Abs(f[i][14] - (at(i).Item2 - 2.3f)));
            Must(gap < 1.7f, $"the rear bumper stays with the car while it hangs ({gap:0.00} m)");
            var off = f.FindIndex(o => o[11] == 2);
            Must(off > 100 && off < 260, $"dragged for {(at(off).Item2):0} m it falls off");
            Must((f[^1][12] - f[^2][12], f[^1][14] - f[^2][14]) is var (dx, dz) && Math.Abs(dx) + Math.Abs(dz) < 0.002f, "and lies still");
        }

        // Into a wall and away from it again backwards: what hangs comes along, and does not reach out to the wall.
        {
            var c = Fresh(0, 1.5f, 2.5f, 6, 1.5f, 0.1f);
            Func<int, (float, float, float)> at = i => (0, i <= 20 ? (i - 20) * 0.5f : i < 60 ? 0 : (60 - i) * 5 * Tick, 0);
            f = Drive(c, 240, at, i => { if (i == 21) c.Hurt(0, 0, 2.4, 0.45, false); });
            var far = 0f;
            for (var i = 22; i < f.Count; i++)
                for (var k = 0; k < 4; k++)
                    far = Math.Max(far, f[i][6] + Lies(f[i], 3).Of(new((k & 1) == 0 ? -0.9f : 0.9f, 0, (k & 2) == 0 ? -0.13f : 0.13f)).z - at(i).Item2);
            Must(f[^1][3] == 1 && far < 3.3f, $"backing off, the hanging bumper reaches {far - 2.4f:0.00} m ahead of where the car ended");
            Must(f.Skip(22).Min(o => Low(o, 3)) > -0.04f, $"   and stays out of the road ({f.Skip(22).Min(o => Low(o, 3)) * 100:0.0} cm)");
        }

        // Hubcaps: the front right one pops off at a post, rolls on on its edge, wobbles and lies down flat.
        {
            const int Cap = 3 + 3 * 8;
            V3 Axis(float[] o) => Lies(o, Cap).Of(new(1, 0, 0));
            foreach (var hill in new[] { 0, 0.06f })
            {
                float Under(float x, float z) => -hill * Math.Max(0, z - 8);
                var c = Fresh();
                f = Drive(c, 600, i => (0, Math.Min(i, 25) * 0.4f, 0), i => { if (i == 26) c.Hurt(0, -0.6, 2.4, 0.33, false); }, Under);
                if (say) for (var i = 24; i < f.Count; i += 6) Console.WriteLine($"   {i} {f[i][Cap]} at {f[i][Cap + 1]:0.00} {f[i][Cap + 2] - Under(0, f[i][Cap + 3]):0.00} {f[i][Cap + 3]:0.00} looks {Axis(f[i]).x:0.00} {Axis(f[i]).y:0.00} {Axis(f[i]).z:0.00}");
                Must(f[^1][Cap] == 2 && f[^1][Cap - 8] == 0 && f[^1][3] == 0, "a corner hit at 45 km/h takes that one hubcap and leaves the bumper");
                var up = f.Skip(40).Count(o => Math.Abs(Axis(o).y) < 0.5f && o[Cap + 2] - Under(0, o[Cap + 3]) < 0.3f) * Tick;
                var far = f[^1][Cap + 3] - f[26][Cap + 3];
                Must(up > (hill > 0 ? 0.1f : 0.7f) && far is > 5 and < 45, $"   it rolls on its edge for {up:0.0} s and {far:0} m");
                Must(Math.Abs(Axis(f[^1]).y) > 0.95f, $"   and ends flat on the ground ({Axis(f[^1]).y:0.00}, {(f[^1][Cap + 2] - Under(0, f[^1][Cap + 3])) * 100:0} cm up)");
                Must(f[^1][Cap + 1] == f[^20][Cap + 1] && f[^1][Cap + 3] == f[^20][Cap + 3], "   and stays there");
                Must(f.Skip(27).Min(o => o[Cap + 2] - Under(0, o[Cap + 3])) > -0.03f, "   never under the road");
            }
        }

        // A door whose latch is broken: open, shut when the car pulls away, wide open when it brakes.
        {
            const int Door = 3 + 6 * 8;
            var c = Fresh();
            var at = Straight(t => t < 2 ? 0 : t < 5 ? 5 * (t - 2) : t < 8 ? 15 : Math.Max(0, 15 - 9 * (t - 8)));
            f = Drive(c, 400, at, i => { if (i == 20) c.Hurt(0, 0.95, 0.4, 0.45, false); });
            if (say) for (var i = 18; i < f.Count; i += 4) Console.WriteLine($"   {i} door {f[i][Door]} open {Deg(f[i][Door + 1]):0}");
            Must(Deg(f.Skip(20).Take(30).Max(o => o[Door + 1])) > 35, $"a hit in the side throws the door open ({Deg(f.Skip(20).Take(30).Max(o => o[Door + 1])):0} degrees)");
            Must(Deg(f[145][Door + 1]) < 10, $"   pulling away shuts it ({Deg(f[145][Door + 1]):0})");
            Must(Deg(f.Skip(240).Take(60).Max(o => o[Door + 1])) > 30, $"   and braking opens it ({Deg(f.Skip(240).Take(60).Max(o => o[Door + 1])):0})");
            Must(f.Min(o => o[Door + 1]) >= 0 && f.Max(o => o[Door + 1]) < 1.2f && f[^1][Door] == 1 && f[^1][Door + 8] == 0, "   never through the car, and the other one stays shut");
            // Hit again just there: it is off, and lies flat.
            c = Fresh();
            f = Drive(c, 260, _ => (0, 0, 0), i => { if (i is 20 or 60) c.Hurt(0, 0.95, 0.4, 0.45, false); });
            var flat = Lies(f[^1], Door).Of(new(1, 0, 0)).y;
            Must(f[^1][Door] == 2 && Math.Abs(flat) > 0.95f && f[^1][Door + 2] is > 0 and < 0.15f && f[^1][Door + 1] > 1.2f, $"hit there again it comes off and lies beside the car ({f[^1][Door + 1]:0.0} m out, {f[^1][Door + 2] * 100:0} cm up)");
            // Driving past a post with it open.
            c = Fresh(1.45f, 1, 20, 0.1f, 1, 0.1f);
            f = Drive(c, 200, i => (0, i * 0.2f, 0), i => { if (i == 88) c.Hurt(0, 0.95, 0.4, 0.5, false); });
            Must(f[^1][Door] == 2, "a post takes an open door off");
        }

        // The big ones (sizes as in bridge/carPieces.ts): front and rear bumper torn, a hubcap off, the ambulance's cab door open.
        foreach (var (name, come, sizes) in new (string, Action<Cars>, float[])[] {
            ("the SUV", c => c.Come(0, 0.86, 1.45, -1.45, 0.68, 0.11, 0.95, 2.4, 7), new[] { 0.36f, 0.985f, 0.2f, 1.45f, -1.45f, 0, 0.67f, 2.46f, 0.4f, 0.25f, 0.04f, 0, 0.45f, -2.36f, 0.75f, 0.08f, 0.04f, 0.93f, 0.62f, 0.85f, -0.005f, 0.45f, -0.575f, 0.05f, 0.71f, 0.58f, 0.24f, 0.2f, 0.2f, 0.84f, 0.84f }),
            ("the ambulance", c => c.Come(0, 0.9, 1.9, -1.9, 0.95, 0.1, 1.06, 2.95, 7), new[] { 0.4f, 1.045f, 0.25f, 2, -1.72f, 0, 0.52f, 2.89f, 1, 0.12f, 0.07f, 0, 0.37f, -2.87f, 1, 0.04f, 0.1f, 0.98f, 1.34f, 1.47f, -0.03f, 0, -0.385f, 0.05f, 0.7f, 0.385f, 0.27f, 0.24f, 0.34f, 0.9f, 0.85f }),
            ("the fire engine", c => c.Come(0, 1, 2.3, -2.3, 1.15, 0.09, 1.15, 3.6, 3), new[] { 0.5f, 1.125f, 0.31f, 2.2f, -1.95f, 0, 0.62f, 3.5f, 1.12f, 0.15f, 0.13f, 0, 0.45f, -3.44f, 1.1f, 0.06f, 0.17f, 0.98f, 1.34f, 1.47f, -0.03f, 0, -0.385f, 0.05f, 0.7f, 0.385f, 0.34f, 0.3f, 0.48f, 0.95f, 0.86f }) })
        {
            var (lng, wide) = (name == "the SUV" ? 2.4 : name == "the ambulance" ? 2.95 : 3.6, name == "the SUV" ? 0.95 : name == "the ambulance" ? 1.06 : 1.15);
            float LowOf(float[] o, int e)
            {
                var (n, b) = (3 + e * 8, e == 0 ? 8 : 14);
                return Enumerable.Range(0, 8).Min(i => o[n + 2] + Lies(o, n).Of(new((i & 1) == 0 ? -sizes[b] : sizes[b], (i & 2) == 0 ? -sizes[b + 1] : sizes[b + 1], (i & 4) == 0 ? -sizes[b + 2] : sizes[b + 2])).y);
            }
            for (var e = 0; e < 2; e++)
            {
                var c = new Cars();
                come(c);
                c.Shape(0, sizes);
                var (way, n) = (e == 0 ? 1 : -1, 3 + e * 8);
                // It stands when it is hit, then drives off the other way.
                Func<int, float> z = i => -way * Math.Max(0, i - 60) * 6 * Tick;
                f = Drive(c, 500, i => (0, z(i), 0), i => { if (i == 20) c.Hurt(0, 0.6, way * lng, 0.5, false); });
                if (say) for (var i = 20; i < f.Count; i += 10) Console.WriteLine($"   {i} {f[i][n]} at {f[i][n + 1]:0.00} {f[i][n + 2]:0.00} {f[i][n + 3] - z(i):0.00} low {LowOf(f[i], e):0.00}");
                var hang = Enumerable.Range(21, 479).Where(i => f[i][n] == 1).ToList();
                Must(f[40][n] == 1 && f[^1][n] == 2, $"{name}: the {(e == 0 ? "front" : "rear")} bumper hangs, is dragged for {-way * z(hang[^1]):0} m and falls off");
                Must(f.Skip(21).Min(o => LowOf(o, e)) > -0.05f && Math.Abs(LowOf(f[^1], e)) < 0.05f, $"   never in the road ({f.Skip(21).Min(o => LowOf(o, e)) * 100:0.0} cm), and lies on it ({LowOf(f[^1], e) * 100:0.0})");
                var far = hang.Max(i => Math.Abs(f[i][n + 3] - z(i) - way * (float)lng));
                Must(far < 1.2f, $"   its middle stays within {far:0.00} m of its place");
                var cap = 3 + 8 * (e == 0 ? 2 : 4);
                Must(f[^1][cap] == 2 && Math.Abs(Lies(f[^1], cap).Of(new(1, 0, 0)).y) > 0.95f && f[^1][cap + 2] is > -0.01f and < 0.06f, $"   the hubcap next to it lies flat, {Math.Abs(f[^1][cap + 3]):0.0} m on");
            }
            {
                var c = new Cars();
                come(c);
                c.Shape(0, sizes);
                f = Drive(c, 260, _ => (0, 0, 0), i => { if (i is 20 or 80) c.Hurt(0, wide, sizes[19] - 0.4, 0.45, false); });
                const int Door = 3 + 6 * 8;
                if (name == "the fire engine") { Must(f[^1][Door] == 0, "   its painted doors stay on"); continue; }
                Must(f[70][Door] == 1 && Deg(f.Skip(20).Take(50).Max(o => o[Door + 1])) > 35, $"   its front door flies open ({Deg(f.Skip(20).Take(50).Max(o => o[Door + 1])):0} degrees)");
                Must(f[^1][Door] == 2 && f[^1][Door + 2] is > 0 and < 0.15f && f[^1][Door + 1] > wide, $"   and comes off at the next hit ({f[^1][Door + 1]:0.0} m out, {f[^1][Door + 2] * 100:0} cm up)");
            }
        }

        // Kerbs, flat tyres and skid marks.
        {
            const int W = 3 + Cars.Parts * 8;
            // Across a kerb at 1.5, 5 and 14 m/s, square on.
            foreach (var v in new[] { 1.5f, 5, 14 })
            {
                var c = Fresh();
                c.Kerbs(new[] { -20f, 20, 9.9f, 10.1f });
                f = Drive(c, 400, i => (0, i * v * Tick, 0));
                var up = f.Max(o => o[W]);
                Must(up is > 0.045f and < 0.12f && f[^1][W] == 0 && f[^1][W + 8] == 0, $"a kerb at {v} m/s lifts a wheel {up * 100:0.0} cm, and it comes down again");
                Must(f.Max(o => Math.Abs(o[0])) is > 0.004f and < 0.13f, $"   the car goes up and down {f.Max(o => Math.Abs(o[0])) * 100:0.0} cm, tips {Deg(f.Max(o => Math.Abs(o[1]))):0.0} degrees");
            }
            {
                var c = Fresh();
                c.Kerbs(new[] { 1f, 1.2f, -20, 20 });
                f = Drive(c, 60, _ => (0, 0, 0));
                Must(f.All(o => o[W] == 0), "a car parked along a kerb stands level");
                c = Fresh();
                c.Kerbs(new[] { -20f, 20, 1.35f, 1.55f });
                f = Drive(c, 60, _ => (0, 0, 0));
                Must(f.All(o => Math.Abs(o[W] - 0.05f) < 0.001f), "one that stands on a kerb stands on it, from the first picture on");
            }
            // The front left one goes flat at 1 s, at 6 m/s.
            {
                var c = Fresh();
                f = Drive(c, 300, i => (0, i * 6 * Tick, 0), i => { if (i == 30) c.Tyres(0, 1, 0); if (i == 270) c.Tyres(0, 0, 0); });
                Must(f[29][W + 2] == 0 && f[40][W + 2] > 1 && f.Take(270).All(o => o[W + 4 + 2] == 0), "one flat tyre, and only that one");
                Must(Math.Abs(f[50][W + 1] + 0.1f) < 0.015f && Math.Abs(f[260][W + 1] + 0.12f) < 0.002f, $"   it goes down {-f[50][W + 1] * 100:0.0} cm, on the bare rim {-f[260][W + 1] * 100:0.0}");
                Must(f[260][2] < -0.015f && f[260][1] > 0.01f && f[260][0] < -0.01f, $"   and the car hangs over that corner: roll {Deg(f[260][2]):0.0}, nose down {Deg(f[260][1]):0.0} degrees, {f[260][0] * 100:0.0} cm");
                Must(Math.Abs(f[^1][2]) < 0.004f && f[^1][W + 1] == 0, "   mended, it stands straight again");
                var late = Fresh();
                late.Tyres(0, 1, 0);
                var o = Drive(late, 1, _ => (0, 0, 0))[0];
                Must(Math.Abs(o[W + 1] + 0.1f) < 0.001f, "   who comes later sees it down at once");
            }
            // Braking hard leaves four marks, the front ones darker; driving on, turning gently and stopping gently none.
            {
                var c = Fresh();
                Drive(c, 90, Straight(_ => 15));
                Must(c.Marks().Count == 0, "driving leaves nothing on the road");
                c = Fresh();
                Drive(c, 150, Straight(t => Math.Max(0, 15 - 5 * t)));
                Must(c.Marks().Count == 0, "nor does an ordinary stop");
                c = Fresh();
                var (m, dark) = (new List<float>(), new float[2]);
                var way = Straight(t => t < 1 ? 18 : Math.Max(0, 18 - 14 * (t - 1)));
                Drive(c, 120, way, i =>
                {
                    var now = c.Marks();
                    for (var n = 0; n < now.Count; n += 6) dark[now[n + 1] > way(i).Item2 ? 0 : 1] += now[n + 4];
                    m.AddRange(now);
                });
                Must(m.Count >= 6 * 40 && dark[0] > dark[1] * 1.5f, $"a hard one does: {m.Count / 6} strips, front {dark[0]:0.0} dark, rear {dark[1]:0.0}");
                Must(Enumerable.Range(0, m.Count / 6).All(i => Math.Abs(m[i * 6 + 1] - m[i * 6 + 3]) is > 0 and < 0.7f), "   each a tick long");
                c = Fresh();
                Drive(c, 60, Straight(_ => 10), i => { if (i == 30) c.Tyres(0, 0, 1); });
                m = c.Marks();
                Must(m.Count > 0 && Enumerable.Range(0, m.Count / 6).All(i => Math.Min(m[i * 6 + 1], m[i * 6 + 3]) < 0.4f * 60 && m[i * 6 + 5] == 0.2f), "sliding rear tyres leave theirs");
                c = Fresh();
                Drive(c, 60, Straight(_ => 6), i => { if (i == 0) c.Tyres(0, 0, 2); });
                m = c.Marks();
                Must(m.Count > 0 && Enumerable.Range(0, m.Count / 6).All(i => m[i * 6 + 4] == -1), "and on a lawn they are ruts");
            }
        }

        // Somebody who joins later: the old dents say what is off, a friend's computer says where it is.
        {
            var (c, late) = (Fresh(), Fresh());
            f = Drive(c, 700, i => (0, Math.Min(i, 25) * 0.4f, 0), i => { if (i == 26) { c.Hurt(0, 0.6, 2.4, 0.5, false); c.Hurt(0, 0.95, 0.4, 0.8, false); } });
            late.Hurt(0, 0.6, 2.4, 0.5, true);
            late.Hurt(0, 0.95, 0.4, 0.8, true);
            var o = Drive(late, 1, _ => (0, 10, 0))[0];
            Must(Enumerable.Range(0, Cars.Parts).All(i => o[3 + i * 8] == (f[^1][3 + i * 8] > 0 ? 3 : 0)), "who joins late first sees everything that came off gone");
            var kept = new float[Cars.All];
            c.Keep(0, kept);
            late.Put(0, kept);
            var there = Drive(late, 60, _ => (0, 10, 0))[^1];
            var stays = Drive(c, 60, _ => (0, 10, 0))[^1];
            var off = Enumerable.Range(3, Cars.Parts * 8).Max(i => Math.Abs(there[i] - stays[i]));
            Must(off < 0.03f, $"   and then where it lies and hangs ({off * 100:0.0} cm)");
            late.Put(0, new float[Cars.All].Select(_ => 2f).ToArray());
            Drive(late, 30, _ => (0, 10, 0));
            Must(true, "   nonsense from there does no harm");
        }

        // Lamps, the windscreen and the brake lights.
        {
            float[] Hit(float x, float z, float deep) { var c = Fresh(); return Drive(c, 5, _ => (0, 0, 0), i => { if (i == 2) c.Hurt(0, x, z, deep, false); })[^1]; }
            int Broken(float x, float z, float deep) => (int)Hit(x, z, deep)[Cars.LampsAt];
            float Crack(float x, float z, float deep) => Hit(x, z, deep)[Cars.LampsAt + 1];
            Must(Broken(0.6f, 2.4f, 0.2f) == 1 && Broken(-0.6f, 2.4f, 0.2f) == 2, "a hit on a front corner breaks the lamp there and only that");
            Must(Broken(0.6f, -2.4f, 0.2f) == 4 && Broken(0, -2.4f, 0.5f) == 12, "   behind too, and a square hit takes both");
            Must(Broken(0.6f, 2.4f, 0.1f) == 0 && Broken(0.95f, 0, 0.6f) == 0 && Broken(0.95f, 2.2f, 0.4f) == 1, "   not a tap, not a hit in the door, but one round the corner");
            Must(Crack(0, 2.4f, 0.25f) == 0 && Crack(0, -2.4f, 0.9f) == 0 && Crack(0, 2.4f, 0.4f) is >= 0.2f and < 0.4f && Crack(0, 2.4f, 0.9f) > 0.8f, "the windscreen cracks from a hard hit in front, the harder the more");
            var stops = Drive(Fresh(), 330, Straight(t => t < 2 ? 12 : Math.Max(0, 12 - (t - 2) * 6))).Select(x => x[Cars.LampsAt + 3] > 0).ToArray();
            Must(!stops[55] && stops[65] && stops[130] && !stops[329], "brake lights: off when driving, on when braking and at the lights, off again when it is parked");
            var on = Drive(Fresh(), 90, Straight(t => t < 1 ? 12 : t < 1.5 ? 12 - (t - 1) * 8 : 8)).Select(x => x[Cars.LampsAt + 3] > 0).ToArray();
            Must(on[40] && !on[60], "   and off when it drives on");
            Must(Drive(Fresh(), 60, Straight(t => 12 - t * 0.6f)).All(x => x[Cars.LampsAt + 3] == 0), "   and not when it only rolls out");
        }

        // The same drive twice is the same to the last digit, and what is asked for a picture changes nothing.
        {
            string Run(int looks)
            {
                var c = Fresh(0, 1.5f, 15, 6, 1.5f, 0.5f);
                var o = new float[Cars.Size];
                f = Drive(c, 200, i => (0, Math.Min(12, i * 0.5f) - Math.Max(0, i - 60) * 0.1f, 0), i => { if (i == 25) { c.Hurt(0, 0.5, 2.4, 0.9, false); c.Hurt(0, 0.95, 0.4, 0.5, false); } for (var n = 0; n < looks; n++) c.Sits(0, n / 9f, o); });
                return string.Join(",", f.SelectMany(x => x).Select(x => BitConverter.SingleToInt32Bits(x)));
            }
            Must(Run(0) == Run(5), "two players with different computers see the same");
        }

        // What lies on the dash: still on a straight road, over to the right in a left bend, off the dash in a crash.
        {
            const int D = Cars.DashAt;
            float[] Xs(float[] o) => Enumerable.Range(0, 4).Select(i => o[D + i * 4]).ToArray();
            var straight = Drive(Fresh(), 150, i => (0, i * 0.3f, 0));
            Must(Xs(straight[^1]).SequenceEqual(Xs(straight[0])), "on a straight road nothing on the dash moves");
            // 12 m/s round a bend of 14 m, to the left.
            var bend = Drive(Fresh(), 150, i => { var a = Math.Max(0, i - 20) * 0.4f / 14; return (14 * (1 - MathF.Cos(a)), Math.Min(i, 20) * 0.4f + 14 * MathF.Sin(a), a); });
            var ends = Xs(bend[^1]);
            Must(ends[0] < -0.6f && ends[3] < -0.2f, $"in a left bend it all slides to the right ({string.Join(" ", ends.Select(x => $"{x:0.00}"))})");
            Must(bend.All(o => { var x = Xs(o); return x.Zip(x.Skip(1), (p, q) => q - p).Min() > 0.08f && x.Max(Math.Abs) < 0.7f; }), "   nothing through its neighbour or off the end");
            var wall = Drive(Fresh(), 90, i => (0, Math.Min(i, 40) * 0.4f, 0));
            Must(wall.Max(o => o[D + 5]) > 0.01f && wall[^1][D + 5] == 0, $"in a crash the coffee hops {wall.Max(o => o[D + 5]) * 100:0} cm and lands again");
        }

        // Ten cars, three of them with a bumper that drags: what it costs.
        {
            var c = Fresh(Enumerable.Range(0, 400).SelectMany(i => new float[] { i % 20 * 9, 1, i / 20 * 9, 1, 1, 1 }).ToArray());
            for (var i = 1; i < 10; i++) c.Come(i, 0.78, 1.45, -1.45, 0.55, 0.11, 0.95, 2.4, 7);
            var ids = Enumerable.Range(0, 10).Select(i => (float)i).ToArray();
            for (var i = 0; i < 3; i++) c.Hurt(i, 0.5, -2.4, 0.5, false);
            var at = new float[80];
            var w = new Stopwatch();
            for (var t = 0; t < 3000; t++)
            {
                for (var i = 0; i < 10; i++) (at[i * 8], at[i * 8 + 2]) = (i * 6, MathF.Sin(t * 0.004f) * 40);
                if (t == 300) w.Start();
                c.Next(ids, at);
            }
            var ms = w.Elapsed.TotalMilliseconds / 2700;
            Must(ms < 0.5, $"ten cars, three bumpers: {ms:0.000} ms a tick");
            Console.WriteLine("     " + c.Told);
        }
        Console.WriteLine(bad == 0 ? "All as it should be." : $"{bad} WRONG");
        return bad == 0 ? 0 : 1;
    }

    /// What a crash costs in the town: `town <file with the boxes of its walls>`, ten cars, one of them with its bumper hanging.
    static int Town(float[] walls)
    {
        var c = Fresh(walls);
        for (var i = 1; i < 10; i++) c.Come(i, 0.78, 1.45, -1.45, 0.55, 0.11, 0.95, 2.4, 7);
        var ids = Enumerable.Range(0, 10).Select(i => (float)i).ToArray();
        var at = new float[80];
        for (var t = 0; t < 185; t++)
        {
            for (var i = 0; i < 10; i++) (at[i * 8], at[i * 8 + 2]) = (-76.7f + i * 12, t < 35 ? 60 - t * 0.4f : 46.5f + Math.Max(0, t - 100) * 0.16f);
            if (t == 35) c.Hurt(0, 0, -2.4, 0.45, false);
            c.Next(ids, at);
        }
        Console.WriteLine(c.Told);
        return 0;
    }

    /// `replay <file>`: what bridge/cars.ts said to `hosts.cars`, one call a line as `serve` gets them, all over again.
    static int Replay(IEnumerable<string> lines)
    {
        var cars = new Cars();
        foreach (var l in lines) Do(cars, l);
        Console.WriteLine(cars.Told);
        return 0;
    }

    /// Every call of bridge/cars.ts to `hosts.cars`, one a request: its name, then its numbers. Only for this computer.
    static int Serve(int port)
    {
        var cars = new Cars();
        var http = new HttpListener();
        http.Prefixes.Add($"http://127.0.0.1:{port}/");
        http.Start();
        Console.WriteLine("serving");
        while (true)
        {
            var c = http.GetContext();
            var back = Do(cars, new StreamReader(c.Request.InputStream).ReadToEnd());
            c.Response.AddHeader("Access-Control-Allow-Origin", "*");
            var b = Encoding.UTF8.GetBytes(back);
            c.Response.OutputStream.Write(b);
            c.Response.Close();
        }
    }

    static string Do(Cars cars, string line)
    {
        var told = line.Split(' ');
        float[][] lists = told.Skip(1).Select(x => x.Split(',', StringSplitOptions.RemoveEmptyEntries).Select(n => float.Parse(n)).ToArray()).ToArray();
        float N(int i) => lists[i][0];
        var back = "";
        switch (told[0])
        {
            case "Room": cars.Room(lists.Length > 0 ? lists[0] : new float[0]); break;
            case "Come": cars.Come((int)N(0), N(1), N(2), N(3), N(4), N(5), N(6), N(7), (int)N(8)); break;
            case "Shape": cars.Shape((int)N(0), lists[1]); break;
            case "Go": cars.Go((int)N(0)); break;
            case "Hurt": cars.Hurt((int)N(0), N(1), N(2), N(3), N(4) > 0); break;
            case "Next": back = cars.Next(lists.Length > 0 ? lists[0] : new float[0], lists.Length > 1 ? lists[1] : new float[0]) ? "1" : ""; break;
            case "Picture": back = string.Join(",", cars.Look(N(0)).Select(x => x.ToString("R"))); break;
            case "Sits": var o = new float[Cars.Size]; cars.Sits((int)N(0), N(1), o); back = string.Join(",", o.Select(x => x.ToString("R"))); break;
            case "Seat": back = cars.Seat((int)N(0), (int)N(1)).ToString("R"); break;
            case "Loose": var l = new List<float>(); cars.Loose(l); back = string.Join(",", l.Select(x => x.ToString("R"))); break;
            case "Under": cars.Under(lists[0]); break;
            case "Keep": var kept = new float[Cars.All]; cars.Keep((int)N(0), kept); back = string.Join(",", kept.Select(x => x.ToString("R"))); break;
            case "Put": cars.Put((int)N(0), lists[1]); break;
            case "Kerbs": cars.Kerbs(lists.Length > 0 ? lists[0] : new float[0]); break;
            case "Tyres": cars.Tyres((int)N(0), (int)N(1), (int)N(2)); break;
            case "Marks": back = string.Join(",", cars.Marks().Select(x => x.ToString("R"))); break;
            case "Told": back = cars.Told; break;
        }
        return back;
    }
}
