// How deep people who lie or fly about are in walls, furniture, cars, each other and the floor, in every tick: the bodies as the picture has them
// (`Ragdolls.Limp`), against what Unity's physics was told. For tools/unity/playcs (`chaos`), and for a film of a staged scene in Unity itself,
// which writes it down beside the pictures: on a picture nobody can tell touching from going through.
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.People;
using PaidLeave.Sim;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;

namespace PaidLeave.Core
{
    /// Unity's side, and what it was told: for `Sunk`.
    public sealed class Measured : ILimpPhysics
    {
        readonly ILimpPhysics own;
        public readonly List<(V at, V half)> room = new();
        public readonly List<float[]> things = new();
        public readonly Dictionary<int, (float[] line, double low, double high)> shapes = new();
        public readonly HashSet<int> thrown = new();
        public readonly HashSet<int> here = new();
        public readonly List<int> kicked = new();
        public readonly HashSet<int> led = new();
        public float[] cars = Array.Empty<float>();
        public int woken, heavy;
        public Measured(ILimpPhysics own) => this.own = own;
        public void Room(float[] b, double ground)
        {
            room.Clear(); things.Clear();
            for (var i = 0; i + 5 < b.Length; i += 6) room.Add((new(b[i], b[i + 1], b[i + 2]), new(b[i + 3], b[i + 4], b[i + 5])));
            own.Room(b, ground);
        }
        public void Thing(int id, float[] about, bool stays) { things.Add(about); if (about[7] > 2) heavy++; own.Thing(id, about, stays); }
        public void Again() => own.Again();
        public void Shut(float[] b) => own.Shut(b);
        public void Fall(int who, float[] now, float[] was, double dt, int part, double x, double z) { here.Add(who); own.Fall(who, now, was, dt, part, x, z); }
        public void Throw(int who, float[] now, float[] was, double dt) { here.Add(who); thrown.Add(who); own.Throw(who, now, was, dt); }
        public void Shape(int id, float[] line, double low, double high) { shapes[id] = (line, low, high); own.Shape(id, line, low, high); }
        public void Wake(double x, double z) { woken++; own.Wake(x, z); }
        public void Kick(int id, double x, double y, double z) { kicked.Add(id); own.Kick(id, x, y, z); }
        public bool Clear(int who) => own.Clear(who);
        public void Stand(float[] at) => own.Stand(at);
        public void Cars(float[] at) => own.Cars(cars = at);
        public void Gun(int who, float[] from, float[] to, double turn) => own.Gun(who, from, to, turn);
        public void Hit(int who, double x, double y, double z, double dx, double dy, double dz) => own.Hit(who, x, y, z, dx, dy, dz);
        public void Want(int who, float[] at, double hold) => own.Want(who, at, hold);
        public void Follow(int who) { led.Add(who); own.Follow(who); }
        public void Free(int who) { here.Remove(who); led.Remove(who); own.Free(who); }
        public void Step() => own.Step();
        public void Put(int id, double x, double y, double z, double qx, double qy, double qz, double qw) => own.Put(id, x, y, z, qx, qy, qz, qw);
        public void Body(int who, float[] to) => own.Body(who, to);
        public void Things(float[] to) => own.Things(to);
    }

    public sealed class Sunk
    {
        /// Metres; past this a player sees it.
        public const double MOST = 0.06;
        const float SIZE = 1.78f / 1.96f;
        /// From point to point and how thick, as the rules and Limp.cs have it; the fingers reach past the hand. (Not the shoes:
        /// the drawn foot bends out of everything, `OffFloor.BendClear`.)
        static readonly (int a, int b, float r)[] RODS =
        {
            (0, 0, .27f), (0, 1, .165f), (1, 2, .165f), (2, 9, .13f), (2, 12, .13f), (3, 4, .08f), (4, 5, .08f), (6, 7, .08f), (7, 8, .08f),
            (9, 10, .115f), (10, 11, .075f), (12, 13, .115f), (13, 14, .075f),
        };
        readonly Measured real;
        float[] at = Array.Empty<float>();
        /// By what they were in: the worst of it, and in how many ticks it was more than `MOST`.
        public readonly SortedDictionary<string, (double deep, double t, string who, int ticks)> worst = new();
        public readonly Dictionary<string, double> far = new();
        public int ticks, bodies;
        /// Ticks each of them stood on his head, near enough still: funny once, and odd when everybody does it.
        public readonly Dictionary<string, int> heads = new();
        readonly Dictionary<string, (double t, V hips)> were = new();
        public Sunk(Measured real) => this.real = real;

        /// Where its words go.
        public static Action<string> Say = Console.WriteLine;
        /// Every tick of it: `all`, or only what they are in (things, walls, people...).
        public static string List = Environment.GetEnvironmentVariable("LIST");

        static double Box(V p, V half)
        {
            var d = V.Abs(p) - half;
            return V.Max(d, V.Zero).Length() + Math.Min(0, Math.Max(d.X, Math.Max(d.Y, d.Z)));
        }

        static List<(V p, float r, string part)> Balls(double[] b)
        {
            V At(int i) => new((float)b[i * 3], (float)b[i * 3 + 1], (float)b[i * 3 + 2]);
            var all = new List<(V, float, string)>();
            foreach (var (i, j, r) in RODS)
                for (var k = 0; k <= (i == j ? 0 : 4); k++) all.Add((V.Lerp(At(i), At(j), k / 4f), (j is 11 or 14 && k == 4 ? .05f : r) * SIZE, i == 0 && j == 0 ? "head" : j is 1 or 2 || i == 2 ? "trunk" : i < 9 ? "arm" : "leg"));
            return all;
        }

        readonly Dictionary<string, (double last, int n)> runs = new();
        (int n, string who) longest;
        int inThings; // the longest that somebody was in a chair or a table
        int firm; // the longest that somebody was more than 7 cm in a wall or a car
        int skulls, skull; // ticks that a head was in a chair or a table, and the longest of them in a row
        bool drawn, now;

        void Note(string what, double deep, double t, string who)
        {
            if (deep < 0.005) return;
            if (deep > MOST && List is { } list && (list == what || list == "all") && drawn != (Environment.GetEnvironmentVariable("OWN") != null)) Say($"    OVER {t:0.00} {what} {deep * 100:0} cm {who}{(now ? " (led)" : "")}");
            worst.TryGetValue(what, out var w);
            // Lying on each other soft flesh gives a little.
            if (deep > (what == "people" ? 0.09 : MOST))
            {
                // The same two, arms and legs taken together, one tick after the other.
                var pair = what + " " + System.Text.RegularExpressions.Regex.Replace(who, " (head|trunk|arm|leg)", "");
                runs.TryGetValue(pair, out var run);
                runs[pair] = run = (t, t - run.last < 0.05 ? run.n + 1 : 1);
                // Through his face is what everybody sees.
                if (what == "things" && who.Contains(" head in ")) { skulls++; if (!runs.TryGetValue("skull " + who, out var r)) r = (t, 0); runs["skull " + who] = r = (t, t - r.last < 0.05 ? r.n + 1 : 1); skull = Math.Max(skull, r.n); }
                if (what == "things") inThings = Math.Max(inThings, run.n);
                if (run.n > longest.n) longest = (run.n, $"{pair} at {t:0.0}");
            }
            if (deep > 0.07 && what is ("walls" or "cars"))
            {
                runs.TryGetValue("firm " + who, out var run);
                runs["firm " + who] = run = (t, t - run.last < 0.05 ? run.n + 1 : 1);
                firm = Math.Max(firm, run.n);
            }
            worst[what] = (Math.Max(w.deep, deep), deep > w.deep ? t : w.t, deep > w.deep ? who : w.who, w.ticks + (deep > MOST ? 1 : 0));
        }

        /// One tick: everybody the rules have limp, as drawn.
        public void Look(World w, Ragdolls falls)
        {
            var f = w.frames[^1];
            drawn = falls != null;
            var all = new List<(string who, double[] b)>();
            void Add(string who, IReadOnlyList<double> body) { if (body != null) all.Add((who, falls?.Limp(who, f, body) ?? body.ToArray())); }
            for (var i = 0; i < (f.walkers?.Count ?? 0); i++) Add("walker:" + i, f.walkers[i].body);
            for (var i = 0; i <= w.extras.Count; i++) Add("suspect:" + i, (i == 0 ? f.driver : f.extras[i - 1])?.ragdoll);
            foreach (var c in w.civilians) Add(c.id, Ragdolls.LimpOf(w.civilians, f, c.id));
            if (all.Count == 0) return;
            ticks++;
            bodies += all.Count;
            if (at.Length != 7 + real.things.Count * 7) at = new float[7 + real.things.Count * 7];
            real.Things(at);
            var balls = all.ConvertAll(x => Balls(x.b));
            if (Environment.GetEnvironmentVariable("WHO") is { } one && falls != null) foreach (var x in all) if (x.who == one) Say($"    WHO {f.t:0.00} {x.b[6]:0.00},{x.b[7]:0.00},{x.b[8]:0.00} rules {Ragdolls.LimpOf(w.civilians, f, x.who)[6]:0.00},{Ragdolls.LimpOf(w.civilians, f, x.who)[8]:0.00} unity {falls.Limp(x.who, f, Ragdolls.LimpOf(w.civilians, f, x.who)) != null}");
            if (Environment.GetEnvironmentVariable("TRACE") is { } trace && falls != null && w.frames.Count % 8 == 0)
            {
                Say($"    {f.t:0.00} " + string.Join(" | ", all.Select(x => $"{x.who} {x.b[6]:0.00},{x.b[7]:0.00},{x.b[8]:0.00} head {x.b[0]:0.00},{x.b[1]:0.00},{x.b[2]:0.00} rules {Ragdolls.LimpOf(w.civilians, f, x.who)?[6]:0.00},{Ragdolls.LimpOf(w.civilians, f, x.who)?[8]:0.00}")));
                foreach (var i in trace.Split(',').Select(int.Parse)) Say($"      thing {i}: {at[7 + i * 7]:0.00},{at[8 + i * 7]:0.00},{at[9 + i * 7]:0.00}");
            }
            for (var n = 0; n < all.Count; n++)
            {
                var who = all[n].who;
                var hips = new V((float)all[n].b[6], (float)all[n].b[7], (float)all[n].b[8]);
                var skull = new V((float)all[n].b[0], (float)all[n].b[1], (float)all[n].b[2]);
                var (head, feet) = (all[n].b[1], Math.Min(all[n].b[11 * 3 + 1], all[n].b[14 * 3 + 1]));
                if (were.TryGetValue(who, out var old) && f.t - old.t < 0.05 && (hips - old.hips).Length() < 0.05 && hips.Y > head + 0.3 && hips.Y - head > MathF.Sqrt((hips.X - skull.X) * (hips.X - skull.X) + (hips.Z - skull.Z) * (hips.Z - skull.Z)) && feet > hips.Y) heads[who] = heads.GetValueOrDefault(who) + 1;
                were[who] = (f.t, hips);
                // Outside Unity (on a hill, or there long before) the rules are all there is.
                double wall = 0, floor = 0, thing = 0, car = 0, body = 0;
                string ww = who, tw = who, cw = who, bw = who, fw = who;
                void More(ref double most, ref string name, double d, string why) { if (d > most) (most, name) = (d, $"{who} {why}"); }
                foreach (var (p, r, part) in balls[n]) More(ref floor, ref fw, r - p.Y + (float)Math.Min(0, SharedTerrain.HeightAt(w.level, p.X, p.Z)), part);
                // (Window panes and shut doors whether or not Unity was told of them: somebody hung through a shop window.)
                foreach (var (c, half) in real.room.Concat(LimpCars.Panes(w.level).Concat(LimpCars.ShutDoors(w)).Select(g => (new V((float)g.center.x, (float)g.center.y, (float)g.center.z), new V((float)g.half.x, (float)g.half.y, (float)g.half.z)))))
                {
                    if (Box(hips - c, half) > 1.7) continue;
                    foreach (var (p, r, part) in balls[n]) More(ref wall, ref ww, r - Box(p - c, half), $"{part} in {c.X:0.0},{c.Z:0.0} ({half.X * 2:0.0}x{half.Y * 2:0.0}x{half.Z * 2:0.0})");
                }
                for (var i = 0; i < real.things.Count; i++)
                {
                    var a = real.things[i];
                    if (a[7] < 2.5) continue;
                    var c = new V(at[7 + i * 7], at[8 + i * 7], at[9 + i * 7]);
                    if ((c - hips).Length() > 2.6) continue;
                    var q = Q.Inverse(new Q(at[10 + i * 7], at[11 + i * 7], at[12 + i * 7], at[13 + i * 7]));
                    var half = new V(a[3], a[4], a[5]);
                    foreach (var (p, r, part) in balls[n])
                    {
                        var l = V.Transform(p - c, q);
                        double d;
                        if (a[7] < 7)
                        {
                            var seat = Math.Min(.495f, half.Y * 2);
                            d = Math.Min(Box(l - new V(0, seat / 2 - half.Y, 0), new(half.X, seat / 2, half.Z)), Box(l - new V(0, seat / 2, .03f - half.Z), new(half.X, half.Y - seat / 2, .03f)));
                        }
                        else d = Box(l, half);
                        More(ref thing, ref tw, r - d, $"{part} in thing {i} ({a[7]:0} kg{(real.kicked.Contains(i) ? ", loose" : "")})");
                    }
                }
                for (var i = 0; i + 4 < real.cars.Length; i += 5)
                {
                    if (!real.shapes.TryGetValue((int)real.cars[i], out var s)) continue;
                    var c = new V(real.cars[i + 1], real.cars[i + 2], real.cars[i + 3]);
                    if ((c - hips).Length() > 5) continue;
                    var (sin, cos) = (MathF.Sin(real.cars[i + 4]), MathF.Cos(real.cars[i + 4]));
                    var line = new List<List<double>>();
                    for (var k = 0; k + 1 < s.line.Length; k += 2) line.Add(new() { s.line[k], s.line[k + 1] });
                    foreach (var (p, r, part) in balls[n])
                    {
                        var d = p - c;
                        var (side, ahead) = (d.X * cos - d.Z * sin, d.X * sin + d.Z * cos);
                        More(ref car, ref cw, r - Outline(line, ahead, d.Y, Math.Abs(side) - (d.Y > 1.25 ? s.high : s.low)), $"{part} in car {(int)real.cars[i]}");
                    }
                }
                for (var m = 0; m < n; m++)
                {
                    if (Math.Abs(all[m].b[6] - hips.X) + Math.Abs(all[m].b[8] - hips.Z) > 3.4) continue;
                    foreach (var (p, r, part) in balls[n])
                        foreach (var (o, r2, part2) in balls[m]) More(ref body, ref bw, r + r2 - (p - o).Length(), $"{part} in {all[m].who} {part2}");
                }
                if (falls == null && Environment.GetEnvironmentVariable("SPOT") is { } spot && spot == who && (thing > MOST && w.frames.Count % 10 == 0 || f.t > 9.95))
                {
                    Say($"    SPOT {f.t:0.00} {tw}: " + string.Join(" ", Enumerable.Range(0, 15).Select(k => $"{k}:{all[n].b[k * 3]:0.00},{all[n].b[k * 3 + 1]:0.00},{all[n].b[k * 3 + 2]:0.00}")));
                    foreach (var c in SharedInterior.LevelGeometry(w.level).colliders) if (Math.Abs(c.center.x - hips.X) < 1.8 && Math.Abs(c.center.z - hips.Z) < 1.8) Say($"      {c.tag} {c.center.x - c.half.x:0.00}..{c.center.x + c.half.x:0.00} {c.center.y - c.half.y:0.00}..{c.center.y + c.half.y:0.00} {c.center.z - c.half.z:0.00}..{c.center.z + c.half.z:0.00} {(w.knocked?.Contains(SharedInterior.LevelGeometry(w.level).colliders.IndexOf(c)) == true ? "gone" : "")}");
                }
                now = falls != null && real.led.Contains(falls.NumberOf(who));
                Note("floor", floor, f.t, fw); Note("walls", wall, f.t, ww); Note("things", thing, f.t, tw); Note("cars", car, f.t, cw); Note("people", body, f.t, bw);
            }
        }

        /// How far a spot is from the car: below 0 inside.
        static double Outline(List<List<double>> l, double z, double y, double side)
        {
            var best = 1e9;
            var inside = false;
            for (int i = 0, j = l.Count - 1; i < l.Count; j = i++)
            {
                var (az, ay, bz, by) = (l[j][0], l[j][1], l[i][0], l[i][1]);
                if (ay > y != by > y && z < (bz - az) * (y - ay) / (by - ay) + az) inside = !inside;
                var k = Math.Clamp(((z - az) * (bz - az) + (y - ay) * (by - ay)) / Math.Max(1e-9, (bz - az) * (bz - az) + (by - ay) * (by - ay)), 0, 1);
                best = Math.Min(best, V8.Hypot(z - az - (bz - az) * k, y - ay - (by - ay) * k));
            }
            var flat = inside ? -best : best;
            return V8.Hypot(Math.Max(0, flat), Math.Max(0, side)) + Math.Min(0, Math.Max(flat, side));
        }

        /// Who is drawn somewhere else than the rules have him by more than a hand, and how far (m).
        public List<string> Apart(World w, Ragdolls falls)
        {
            var f = w.frames[^1];
            var all = new List<string>();
            for (var i = 0; i < (f.walkers?.Count ?? 0); i++)
            {
                var b = f.walkers[i].body;
                if (b == null || falls.Limp("walker:" + i, f, b) is not { } own) continue;
                double off = 0;
                for (var k = 0; k < 45; k += 3) off = Math.Max(off, V8.Hypot(own[k] - b[k], own[k + 1] - b[k + 1], own[k + 2] - b[k + 2]));
                if (off > 0.1) all.Add($"walker:{i} {off:0.00}");
            }
            return all;
        }

        public string Said() => string.Join("; ", worst.Select(x => $"{x.Key} {x.Value.deep * 100:0} cm at {x.Value.t:0.0} ({x.Value.who}), {x.Value.ticks} over")) + $"; longest {longest.n} ticks {longest.who}; heads in things {skulls} ticks, longest {skull}; on their heads {heads.Count(x => x.Value > 9)} of {were.Count}, longest {(heads.Count == 0 ? 0 : heads.Values.Max() / 30.0):0.0} s";
        /// Two that meet at 50 km/h are in each other for a picture or three. Longer than that somebody sees it.
        /// `heap`: two thrown on top of each other, or on a flower pot, still overlap now and then while one gets up (`tumbles`); with a wall or a car never by more than 7 cm, and a chair he lands on is out of him within half a second.
        /// In the filmed scenes no chair goes through a head at all.
        public bool Bad(bool heap) => longest.n > (heap ? 40 : 4) || firm > 4 || inThings > 13 || !heap && skull > 2;
    }
}
