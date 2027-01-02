// Written for the C# game: the old one has no crowds like these.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public sealed partial class WorldOpts
    {
        /// <summary>Calls where people would stop and look have a crowd (Gather.cs). `mobs` is filled in from it as the call is made.</summary>
        public bool? crowds;
        /// <summary>How much of the crowd comes, by what the host's computer can hold (Core/CrowdRoom.cs): 0.25 to 1. Null: everybody.</summary>
        public double? crowd;
    }

    public sealed partial class ShiftOpts
    {
        /// <summary>More people in the streets, and crowds at the calls (Gather.cs).</summary>
        public bool? crowds;
        /// <summary>As in <see cref="WorldOpts"/>.</summary>
        public double? crowd;
    }

    public sealed partial class Walker
    {
        /// <summary>Out with friends: which group of them (Gather.Strollers).</summary>
        public double? band;
    }

    /// <summary>
    /// Who comes to look at which call, and where they stand: in the open, at a distance, never on the road, in a doorway or on
    /// the officer's way to the suspect. The same call with the same seed has the same crowd on every computer.
    /// </summary>
    public static class Gather
    {
        /// <summary>The game's own switch (on with `--crowds`). Only who starts a call or a shift reads it; from there it goes by the options.</summary>
        public static bool On;
        /// <summary>What goes into the options as `crowd`. Fixed for the whole call or shift, so both players in co-op and a replay have the same people.</summary>
        public static double? Share;
        /// <summary>The share that comes to this world: 0 without crowds.</summary>
        public static double Of(World world) => world.opts is WorldOpts { crowds: true } o ? Math.Max(0, Math.Min(1, o.crowd ?? 1)) : 0;

        /// <summary>So many more people walk about town during a shift, two to four of them together.</summary>
        public const int STREETS = 48;

        /// <summary>Who they are, and how many.</summary>
        static readonly Dictionary<string, (string name, int n)> CALLS = new Dictionary<string, (string, int)>
        {
            ["bar-fight"] = ("Regular", 22),
            ["case-karaoke-night"] = ("Singer", 18),
            ["drunk-disorderly"] = ("Regular", 14),
            ["bank-heist"] = ("Onlooker", 26),
            ["donut-heist"] = ("Customer", 14),
            ["free-refill"] = ("Customer", 12),
            ["case-last-cruller"] = ("Customer", 14),
            ["gas-station-armed"] = ("Onlooker", 18),
            ["robbery-in-progress"] = ("Onlooker", 16),
            ["pump-dispute"] = ("Customer", 12),
            ["case-pump-three"] = ("Customer", 12),
            ["case-influencer-hostage"] = ("Fan", 30),
            ["shoplifter"] = ("Shopper", 14),
            ["birch-produce"] = ("Shopper", 14),
            ["spin-cycle"] = ("Neighbor", 10),
            ["bake-sale"] = ("Parishioner", 18),
            ["case-bake-sale-cartel"] = ("Parishioner", 18),
            ["park-streaker"] = ("Park visitor", 30),
            ["case-duck-pond-accords"] = ("Park visitor", 18),
            ["end-of-the-pier"] = ("Tourist", 18),
            ["grill-incident"] = ("Neighbor", 16),
            ["flamingo-violation"] = ("Neighbor", 14),
            ["hedge-feud"] = ("Neighbor", 12),
            ["barricaded-man"] = ("Neighbor", 18),
            ["case-hoa-standoff"] = ("HOA member", 20),
            ["checkout-time"] = ("Motel guest", 10),
            ["motel-noise"] = ("Motel guest", 12),
            ["test-drive"] = ("Onlooker", 10),
            ["slumped-driver"] = ("Onlooker", 14),
            ["stuck-at-crossing"] = ("Onlooker", 16),
            ["aftermath-drive-through"] = ("Onlooker", 20),
            ["aftermath-flip-flops"] = ("Onlooker", 18),
            ["aftermath-gnomes"] = ("Neighbor", 18),
            ["aftermath-receipt"] = ("Onlooker", 18),
        };
        public static IEnumerable<string> Calls => CALLS.Keys;

        static readonly HashSet<string> MAIN = new HashSet<string> { "main-east", "main-west", "shop-row", "station-donut" };

        /// <summary>Friends out together on the sidewalks: two to four behind each other, each with their own stride. Their dice are their own.</summary>
        public static void Strollers(World world, int people)
        {
            var walks = BrainLife.WalksOf(world.level).FindAll(w => Traffic.RunsNow(world, w.when));
            if (walks.Count == 0) return;
            // Three in four where the officers come by most.
            var main = walks.FindAll(w => MAIN.Contains(w.id));
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x51ce7), 0));
            for (int n = 0, group = 0; n < people; group++)
            {
                var w = group % 4 != 0 && main.Count > 0 ? main[group % main.Count] : walks[group / 4 % walks.Count];
                var i = (int)Math.Floor(rng.Next() * w.points.Count);
                XZ a = w.points[i], b = w.points[(i + 1) % w.points.Count];
                var far = Math.Max(0.1, V8.Hypot(b.x - a.x, b.z - a.z));
                var first = rng.Next() * far;
                var speed = rng.Range(1.0, 1.4);
                var many = 2 + (int)Math.Floor(rng.Next() * 3);
                for (var k = 0; k < many && n < people && first - k * 0.95 > 0; k++, n++)
                {
                    var along = (first - k * 0.95) / far;
                    var at = new Vec3 { x = a.x + (b.x - a.x) * along, y = 0, z = a.z + (b.z - a.z) * along };
                    if (!Nav.Walkable(world.level, at, at)) continue;
                    world.walkers.Add(new Walker {
                        pos = at, yaw = V8.Atan2(b.x - a.x, b.z - a.z), walk = w.id, next = (i + 1) % w.points.Count, band = group,
                        speed = speed, phase = rng.Range(0, 6.28), brain = BrainTraits.MakeBrain(world.seed, $"stroller{n}"),
                    });
                }
                if (first < 0.01) n++;
            }
        }

        /// <summary>So many people within this distance of an officer (m) are enough; those further off than the other have gone out of their life.</summary>
        const int ENOUGH = 14;
        /// <summary>Fewer than this close by (m), and a few more may come as long as they walk right past the officer.</summary>
        const int CLOSE = 4, MOST = 18;
        const double CLOSE_BY = 20;
        const double NEAR_BY = 60, FAR_OFF = 85;
        /// <summary>A place on somebody's walk, and the corner they walk to from there.</summary>
        sealed class Step { public Walk walk; public int next; public double x, z, dx, dz, along; }
        static readonly System.Runtime.CompilerServices.ConditionalWeakTable<Level, List<Step>> steps = new System.Runtime.CompilerServices.ConditionalWeakTable<Level, List<Step>>();
        static List<Step> StepsOf(Level level) => steps.GetValue(level, l =>
        {
            var all = new List<Step>();
            foreach (var w in BrainLife.WalksOf(l))
                for (var i = 0; i < w.points.Count; i++)
                {
                    XZ a = w.points[i], b = w.points[(i + 1) % w.points.Count];
                    double far = V8.Hypot(b.x - a.x, b.z - a.z);
                    for (var on = 3.0; on < far; on += 4) all.Add(new Step { walk = w, next = (i + 1) % w.points.Count, x = a.x + (b.x - a.x) * on / far, z = a.z + (b.z - a.z) * on / far, dx = (b.x - a.x) / far, dz = (b.z - a.z) / far, along = on });
                }
            return all;
        });

        /// <summary>
        /// The town is big and the same few dozen are out in it: a group far from every officer, which nobody can see, goes on round a corner near one
        /// of them, where nobody can see it either. Not at once: one group a second at most. The dice come from the seed and the time alone.
        /// </summary>
        public static void Follow(World world)
        {
            if (world.opts.patrol != true || world.tick % 30 != 0) return;
            var eyes = new List<Vec3>();
            foreach (var o in world.officers) if (o.away != true) eyes.Add(Player.EyeOf(o));
            if (eyes.Count == 0) return;
            var me = eyes[(int)(world.tick / 30 % eyes.Count)];
            double To(Vec3 e, double x, double z) => Math.Sqrt((e.x - x) * (e.x - x) + (e.z - z) * (e.z - z));
            int near = 0, close = 0;
            foreach (var w in world.walkers)
            {
                if (w.down == true || w.post != null || To(me, w.pos.x, w.pos.z) is var off && off >= NEAR_BY) continue;
                near++;
                if (off < CLOSE_BY) close++;
            }
            if (near >= (close < CLOSE ? MOST : ENOUGH)) return;
            // The group that is furthest off, with nobody in it who has something else on.
            var bands = new SortedDictionary<double, (double far, List<Walker> who)>();
            foreach (var w in world.walkers)
            {
                if (w.band is not { } band) continue;
                if (!bands.TryGetValue(band, out var b)) b = (1e9, new List<Walker>());
                foreach (var e in eyes) b.far = Math.Min(b.far, To(e, w.pos.x, w.pos.z));
                if (!Strolls(w) || w.react != null || w.ride != null) b.far = -1;
                b.who.Add(w);
                bands[band] = b;
            }
            List<Walker> go = null;
            var most = FAR_OFF;
            foreach (var b in bands.Values) if (b.far > most && !b.who.Exists(w => Seen(world.level, eyes, w.pos.x, w.pos.z))) (most, go) = (b.far, b.who);
            if (go == null) return;
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, world.tick * 7919 + 0x2f6d), 0));
            // Best of all those who walk right past the officer from there; they also come who only pass through the street.
            List<Step> past = new List<Step>(), others = new List<Step>();
            foreach (var s in StepsOf(world.level))
            {
                if (To(me, s.x, s.z) is var d && (d < 26 || d > NEAR_BY) || !Traffic.RunsNow(world, s.walk.when)) continue;
                (Passes(s, me) ? past : others).Add(s);
            }
            for (var k = 0; k < 24; k++)
            {
                var all = past.Count > 0 && (k < 16 || near >= ENOUGH) ? past : others;
                if (all.Count == 0 || near >= ENOUGH && all == others) return;
                var s = all[(int)Math.Floor(rng.Next() * all.Count)];
                var fits = true;
                for (var i = 0; fits && i < go.Count; i++)
                {
                    double x = s.x - s.dx * i * 0.95, z = s.z - s.dz * i * 0.95;
                    var at = new XZ { x = x, z = z };
                    fits = s.along - i * 0.95 > 0 && eyes.TrueForAll(e => To(e, x, z) >= 26) && Nav.Walkable(world.level, at, at) && !Seen(world.level, eyes, x, z)
                        && !world.walkers.Exists(w => !go.Contains(w) && Math.Abs(w.pos.x - x) < 3 && Math.Abs(w.pos.z - z) < 3)
                        && !world.cars.Exists(c => Math.Abs(c.pos.x - x) < 4 && Math.Abs(c.pos.z - z) < 4);
                }
                if (!fits) continue;
                for (var i = 0; i < go.Count; i++)
                {
                    var w = go[i];
                    w.pos = new Vec3 { x = s.x - s.dx * i * 0.95, y = 0, z = s.z - s.dz * i * 0.95 };
                    (w.yaw, w.walk, w.next, w.life, w.waitT, w.pose) = (V8.Atan2(s.dx, s.dz), s.walk.id, s.next, null, null, null);
                }
                return;
            }
        }

        /// <summary>Whoever walks on from there comes within a few steps of this spot, before or after the next corner.</summary>
        static bool Passes(Step s, Vec3 me)
        {
            double x = s.x, z = s.z, left = 75;
            var points = s.walk.points;
            for (int i = s.next, k = 0; k < points.Count && left > 0; k++, i = (i + 1) % points.Count)
            {
                double dx = points[i].x - x, dz = points[i].z - z, l = Math.Sqrt(dx * dx + dz * dz);
                if (l < 0.01) continue;
                var on = Math.Max(0, Math.Min(Math.Min(l, left), ((me.x - x) * dx + (me.z - z) * dz) / l));
                double ox = me.x - x - dx / l * on, oz = me.z - z - dz / l * on;
                if (ox * ox + oz * oz < 36) return true;
                (x, z, left) = (points[i].x, points[i].z, left - l);
            }
            return false;
        }

        /// <summary>One of them could see some of somebody who stands there, whichever way they look. Cars and trees hide nobody.</summary>
        public static bool Seen(Level level, List<Vec3> eyes, double x, double z)
        {
            var solid = SharedInterior.LevelGeometry(level).colliders;
            var y = SharedTerrain.HeightAt(level, x, z);
            foreach (var e in eyes)
            {
                double ex = e.x - x, ez = e.z - z, l = Math.Max(0.1, Math.Sqrt(ex * ex + ez * ez));
                // From shoulder to shoulder (with a step to spare), over the head and at the knee.
                for (var k = 0; k < 8; k++)
                {
                    var side = k % 4 * 0.6 - 0.9;
                    var to = new Vec3 { x = x + ez / l * side, y = y + (k < 4 ? 1.7 : 0.5), z = z - ex / l * side };
                    var d = SharedMath.Sub(to, e);
                    var far = V8.Hypot(d.x, d.y, d.z);
                    var way = SharedMath.Normalize(d);
                    if (!ColliderGrid.AnyBoxNearRay(solid, e, way, far, i => Raycast.RayBoxDist(e, way, solid[(int)i].center, solid[(int)i].half) is var t && t >= 0 && t < far - 0.05)) return true;
                }
            }
            return false;
        }

        /// <summary>A group stands this far from what there is to see (m), this tight, and at most so many of them together.</summary>
        static readonly double[] FAR = { 8, 10.5, 13, 16.5 };
        const double ROUND = 4.2;
        const int TOGETHER = 16;
        /// <summary>Kept free: the officer's way to the suspect, and the lanes cars drive in (m to each side).</summary>
        const double WAY = 1.7, LANE = 3.4;

        /// <summary>`officer` and `suspect`: where they are as it starts. Null: nobody comes to this one.</summary>
        public static List<MobPlan> Plans(Level level, IIncident incident, IWorldOpts opts, XZ officer, XZ suspect)
        {
            if (opts.patrol == true || opts.horde == true || opts.act != null || incident.real != null || incident.tutorial != null) return null;
            if (!CALLS.TryGetValue(incident.id, out var who)) return null;
            var clear = Way(level, officer, suspect);
            var all = new List<MobPlan>();
            var room = SharedInterior.RoomAt(level, suspect.x, suspect.z);
            // Nothing to be seen through a wall: they gather round where the officers come, and look at the building.
            var middle = room == null && incident.id != "end-of-the-pier" ? suspect : officer;
            var come = Come(who.n, (opts as WorldOpts)?.crowd);
            var left = come;
            // Trouble inside: nobody in their right mind waits at the door.
            var spots = Spots(level, middle, officer, clear, room != null ? 7 : 0);
            if (spots.Count < 2 && room != null) spots = Spots(level, middle, officer, clear, 0);
            for (var k = 0; k < spots.Count && left > 0; k++)
            {
                var n = Math.Min(left, k == spots.Count - 1 ? TOGETHER : Math.Max(5, Math.Min(TOGETHER, come * 2 / 3)));
                left -= n;
                all.Add(new MobPlan { id = "look" + k, name = who.name, n = n, at = spots[k], r = ROUND, mood = "gawk", room = "", clear = clear, look = new XZ { x = suspect.x, z = suspect.z } });
            }
            return all.Count > 0 ? all : null;
        }

        static int Come(int n, double? share) => Math.Max(Math.Min(6, n), (int)Math.Round(n * Math.Max(0, Math.Min(1, share ?? 1))));

        /// <summary>
        /// The call with as many onlookers as will come if there is room for all: how they look goes by their number alone, so their bodies can be made
        /// before anybody knows where they stand.
        /// </summary>
        public static IIncident Expected(IIncident incident, double? share) =>
            incident.real == null && incident.tutorial == null && CALLS.TryGetValue(incident.id, out var who)
                ? Mobs.Incident(incident, new List<MobPlan> { new MobPlan { n = Come(who.n, share), name = who.name, mood = "gawk" } })
                : incident;

        static List<MobClear> Way(Level level, XZ from, XZ to)
        {
            Vec3 a = new Vec3 { x = from.x, y = 0, z = from.z }, b = new Vec3 { x = to.x, y = 0, z = to.z };
            var all = new List<MobClear>();
            XZ was = a;
            foreach (var p in Nav.FindPath(level, a, b) ?? new List<Vec3> { b })
            {
                var steps = (int)Math.Ceiling(V8.Hypot(p.x - was.x, p.z - was.z) / 1.5);
                for (var k = 1; k <= steps; k++) all.Add(new MobClear { x = was.x + (p.x - was.x) * k / steps, z = was.z + (p.z - was.z) * k / steps, r = WAY });
                was = p;
            }
            return all;
        }

        /// <summary>In the open, off the road: the two or three best places round it, away from each other.</summary>
        static List<XZ> Spots(Level level, XZ middle, XZ officer, List<MobClear> clear, double doors)
        {
            var found = new List<(XZ at, double room)>();
            foreach (var far in FAR)
                for (var k = 0; k < 16; k++)
                {
                    var a = k * Math.PI / 8;
                    var at = new XZ { x = middle.x + V8.Sin(a) * far, z = middle.z + V8.Cos(a) * far };
                    if (doors > 0 && level.doors?.Exists(d => V8.Hypot(d.hinge.x - at.x, d.hinge.z - at.z) < doors) == true) continue;
                    double free = 0;
                    for (var i = -3; i <= 3; i++)
                        for (var j = -3; j <= 3; j++)
                            if (i * i + j * j <= 10 && Open(level, new XZ { x = at.x + i * 1.2, z = at.z + j * 1.2 }, clear)) free++;
                    // Nearer is better where there is as much room.
                    if (free >= 12) found.Add((at, free - far * 0.6));
                }
            found.Sort((p, q) => p.room != q.room ? q.room.CompareTo(p.room) : p.at.x != q.at.x ? p.at.x.CompareTo(q.at.x) : p.at.z.CompareTo(q.at.z));
            var all = new List<XZ>();
            foreach (var f in found)
                if (all.Count < 3 && !all.Exists(o => V8.Hypot(o.x - f.at.x, o.z - f.at.z) < ROUND * 1.8) && Reached(level, officer, f.at)) all.Add(f.at);
            return all;
        }

        /// <summary>Somebody can stand here, under the sky, and no car comes by.</summary>
        static bool Open(Level level, XZ at, List<MobClear> clear)
        {
            if (!Nav.Walkable(level, at, at) || Tight(level, at) || SharedInterior.RoomAt(level, at.x, at.z) != null || OnRoad(level, at) || InWater(level, at)) return false;
            foreach (var c in clear) if ((c.x - at.x) * (c.x - at.x) + (c.z - at.z) * (c.z - at.z) < c.r * c.r) return false;
            return true;
        }

        /// <summary>Not behind a fence or out on the water: the officers could walk there without a long way round.</summary>
        static bool Reached(Level level, XZ from, XZ to)
        {
            var way = Nav.FindPath(level, new Vec3 { x = from.x, y = 0, z = from.z }, new Vec3 { x = to.x, y = 0, z = to.z });
            if (way == null) return false;
            var (was, far) = (from, 0.0);
            foreach (var p in way) { far += V8.Hypot(p.x - was.x, p.z - was.z); was = p; }
            return V8.Hypot(was.x - to.x, was.z - to.z) < 1.5 && far < V8.Hypot(to.x - from.x, to.z - from.z) * 1.6 + 6;
        }

        /// <summary>Round things to keep out of (middle, and how far from it the middle of somebody has to stay), in squares of four metres.</summary>
        sealed class Clutter
        {
            const double SIDE = 4;
            static readonly List<(double x, double z, double r)> NONE = new List<(double, double, double)>();
            readonly Dictionary<(int, int), List<(double x, double z, double r)>> at = new Dictionary<(int, int), List<(double, double, double)>>();
            static int Of(double v) => (int)Math.Floor(v / SIDE);
            public void Add(double x, double z, double r)
            {
                // Half a metre more, for whoever asks with some room to spare.
                for (var i = Of(x - r - 0.5); i <= Of(x + r + 0.5); i++)
                    for (var j = Of(z - r - 0.5); j <= Of(z + r + 0.5); j++)
                    {
                        if (!at.TryGetValue((i, j), out var l)) at[(i, j)] = l = new List<(double, double, double)>();
                        l.Add((x, z, r));
                    }
            }
            /// Given as it stands by itself, turned with `ry`.
            public void Add(XZ o, double ry, double x, double z, double r)
            {
                double s = V8.Sin(ry), c = V8.Cos(ry);
                Add(o.x + x * c + z * s, o.z + z * c - x * s, r);
            }
            public List<(double x, double z, double r)> Near(double x, double z) => at.TryGetValue((Of(x), Of(z)), out var l) ? l : NONE;
        }
        static readonly System.Runtime.CompilerServices.ConditionalWeakTable<Level, Clutter> clutter = new System.Runtime.CompilerServices.ConditionalWeakTable<Level, Clutter>();
        /// <summary>What the rules know nothing of, or only the trunk of: branches at the height of a head, signs, carts, the playground.</summary>
        static Clutter ClutterOf(Level level) => clutter.GetValue(level, l =>
        {
            var c = new Clutter();
            foreach (var p in l.props)
            {
                double Num(string k) => p.@params?[k] is double v ? v : 0;
                if (p.kind == "tree") c.Add(p.pos.x, p.pos.z, Num("h") > 0 ? Math.Min(2.4, 0.9 + Num("h") * 0.12) : 1.55 * (Num("s") > 0 ? Num("s") : 1));
                else if (p.kind == "prop" && !(p.@params?["model"] is string m && FLAT.Contains(m))) c.Add(p.pos.x, p.pos.z, p.@params?["model"] is string n && WIDE.TryGetValue(n, out var w) ? w : 0.45);
                else if (p.kind == "decor" && p.@params?["type"] is string t)
                {
                    if (t == "hedge") for (var z = -Num("len") / 2 + 0.3; z < Num("len") / 2; z += 0.5) c.Add(p.pos, p.rotY ?? 0, 0, z, 0.6);
                    else if (t == "sign") c.Add(p.pos.x, p.pos.z, 0.35);
                }
            }
            if (l.landmarks != null)
                foreach (var m in l.landmarks)
                    if (m.at != null && m.to == null && LANDMARKS.TryGetValue(m.kind, out var parts))
                        foreach (var (x, z, r) in parts) c.Add(m.at, m.rotY ?? 0, x, z, r);
            return c;
        });
        static readonly HashSet<string> FLAT = new HashSet<string> { "manhole", "storm_drain", "speed_bump" };
        /// <summary>Wider than a sign: how far to stay from the middle (m).</summary>
        static readonly Dictionary<string, double> WIDE = new Dictionary<string, double>
        {
            ["shopping_cart"] = 0.75, ["sandwich_board"] = 0.6, ["fruit_stand"] = 1.2, ["bike_rack"] = 1, ["porta_potty"] = 0.9, ["pallets"] = 0.95, ["sunk_boat"] = 1.8, ["laundry_pile"] = 0.8, ["donut_tower"] = 0.9,
        };
        /// <summary>What stands in the town as it is drawn (Town/ParkKit.cs, YardKit.cs), and is nothing to the rules: round shapes along it, from its own middle.</summary>
        static readonly Dictionary<string, (double x, double z, double r)[]> LANDMARKS = new Dictionary<string, (double, double, double)[]>
        {
            // The slide with its ladder, the swings, the horse.
            ["playground"] = new[] { (-0.8, 0.0, 0.65), (-0.2, 0, 0.75), (0.5, 0, 0.7), (1.1, 0, 0.7), (1.7, 0, 0.7), (2.3, 0, 0.7), (2.8, 0, 0.6),
                (-1.2, 2.9, 0.4), (1.2, 2.9, 0.4), (-1.2, 5.1, 0.4), (1.2, 5.1, 0.4), (-1.2, 3.6, 0.4), (1.2, 3.6, 0.4), (-1.2, 4.4, 0.4), (1.2, 4.4, 0.4), (-0.5, 4, 0.7), (0.5, 4, 0.7), (1.8, -2.2, 0.6), (2.4, -2.2, 0.55) },
            ["busshelter"] = new[] { (-0.6, -1.5, 0.5), (-0.6, -0.9, 0.55), (-0.6, -0.3, 0.55), (-0.6, 0.3, 0.55), (-0.6, 0.9, 0.55), (-0.6, 1.5, 0.5), (0, 1.75, 0.55), (0.7, -1.6, 0.35), (0.7, 1.6, 0.35) },
            ["gazebo"] = new[] { (0.0, 0.0, 3.0) },
            ["transformer"] = new[] { (0.0, 0.0, 1.5) }, ["insulator"] = new[] { (0.0, 0.0, 0.8) }, ["crates"] = new[] { (0.4, 0.3, 1.1) }, ["pallets"] = new[] { (0.0, 0.0, 1.0) }, ["tyres"] = new[] { (0.0, 0.0, 0.8) },
            ["sofa"] = new[] { (0.0, -0.6, 0.8), (0, 0, 0.8), (0, 0.6, 0.8) }, ["kiddiepool"] = new[] { (0.0, 0.0, 1.3) }, ["chair"] = new[] { (0.0, 0.0, 0.7) }, ["lawnchair"] = new[] { (0.0, 0.0, 0.7) },
            ["grill"] = new[] { (0.0, 0.0, 0.7) }, ["postbox"] = new[] { (0.0, 0.0, 0.5) }, ["flamingo"] = new[] { (0.0, 0.0, 0.45) }, ["cooler"] = new[] { (0.0, 0.0, 0.6) }, ["lamp"] = new[] { (0.0, 0.0, 0.4) },
            ["sign"] = new[] { (0.0, 0.0, 0.5) }, ["cones"] = new[] { (0.0, 0.0, 0.8) }, ["laundryDisplay"] = new[] { (0.0, 0.0, 1.0) }, ["marketClock"] = new[] { (0.0, 0.0, 0.7) }, ["marketTank"] = new[] { (0.0, 0.0, 1.4) },
        };

        /// <summary>No room to stand without an arm in something.</summary>
        public static bool Tight(Level level, XZ at)
        {
            foreach (var (x, z, r) in ClutterOf(level).Near(at.x, at.z)) if ((at.x - x) * (at.x - x) + (at.z - z) * (at.z - z) < (r + 0.3) * (r + 0.3)) return true;
            var p = new Vec3 { x = at.x, y = 0, z = at.z };
            Player.Collide(p, 0.5, SharedInterior.LevelGeometry(level).solids, level.bounds);
            return p.x != at.x || p.z != at.z;
        }
        /// <summary>Out of the branches and round the signs.</summary>
        public static void RoundThings(Level level, Vec3 p)
        {
            foreach (var (tx, tz, r) in ClutterOf(level).Near(p.x, p.z))
            {
                double x = p.x - tx, z = p.z - tz, d = x * x + z * z;
                if (d >= r * r || d < 1e-8) continue;
                // A little each tick, so that nobody jumps; out of anything small as fast as somebody runs.
                d = Math.Sqrt(d);
                var k = Math.Min(r - d, r < 1 ? 0.16 : 0.07) / d;
                (p.x, p.z) = (p.x + x * k, p.z + z * k);
            }
        }

        /// <summary>
        /// Passers-by keep out of each other. Whoever comes the other way is passed on the right, in good time; nobody gets nearer than a pair of shoulders.
        /// They still walk to the same corners, so each finds back to the line by themselves.
        /// </summary>
        public static void Apart(World world)
        {
            const double NEAR = 0.68, AHEAD = 3.2;
            var all = world.walkers;
            for (var i = 0; i < all.Count; i++)
            {
                var a = all[i];
                if (!Strolls(a)) continue;
                double px = 0, pz = 0, fx = V8.Sin(a.yaw), fz = V8.Cos(a.yaw);
                for (var j = 0; j < all.Count; j++)
                {
                    var b = all[j];
                    if (j == i || b.down == true) continue;
                    double x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z;
                    if (x > AHEAD || x < -AHEAD || z > AHEAD || z < -AHEAD) continue;
                    var d = Math.Sqrt(x * x + z * z);
                    if (d < NEAR)
                    {
                        // Half of it each; all of it where the other one stays put.
                        var k = (NEAR - d) * (Strolls(b) ? 0.5 : 1);
                        if (d < 0.01) { px += i < j ? k : -k; continue; }
                        px -= x / d * k;
                        pz -= z / d * k;
                    }
                    double on = x * fx + z * fz, side = x * fz - z * fx;
                    // Coming towards them (or standing there), and in the way: over to the right.
                    if (on > 0 && on < AHEAD && Math.Abs(side) < 0.8 && V8.Cos(a.yaw - b.yaw) < 0.2)
                    {
                        var k = (1 - on / AHEAD) * 0.03 + 0.006;
                        px -= fz * k;
                        pz += fx * k;
                    }
                }
                var l = Math.Sqrt(px * px + pz * pz);
                if (l < 1e-4) continue;
                var most = Math.Min(1, 0.06 / l);
                a.pos.x += px * most;
                a.pos.z += pz * most;
                VehicleRules.CollideCars(world, a.pos, Traffic.WALKER_R);
                Player.Collide(a.pos, Traffic.WALKER_R, ColliderGrid.SolidsNearPoint(SharedInterior.LevelGeometry(world.level).solids, a.pos.x, a.pos.z, 1), world.level.bounds);
            }
        }
        static bool Strolls(Walker w) => w.down != true && w.stop == null && w.post == null && w.job == null && w.ride == null && w.life?.leans == null;

        /// <summary>In the duck pond.</summary>
        public static bool InWater(Level level, XZ at) =>
            level.landmarks?.Exists(l => l.kind == "pond" && l.to != null && at.x > Math.Min(l.at.x, l.to.x) - 0.7 && at.x < Math.Max(l.at.x, l.to.x) + 0.7
                && at.z > Math.Min(l.at.z, l.to.z) - 0.7 && at.z < Math.Max(l.at.z, l.to.z) + 0.7) == true;

        public static bool OnRoad(Level level, XZ at)
        {
            // The asphalt itself, closed off or not (people stood about in the road before the bank).
            if (level.surfaces != null)
                foreach (var s in level.surfaces)
                    if (s.kind == "road" && at.x > s.area.minX - 0.3 && at.x < s.area.maxX + 0.3 && at.z > s.area.minZ - 0.3 && at.z < s.area.maxZ + 0.3) return true;
            if (level.routes == null) return false;
            foreach (var r in level.routes)
                for (var i = 0; i < r.points.Count; i++)
                {
                    XZ a = r.points[i], b = r.points[(i + 1) % r.points.Count];
                    double x = b.x - a.x, z = b.z - a.z, l = x * x + z * z;
                    var t = l > 0 ? Math.Max(0, Math.Min(1, ((at.x - a.x) * x + (at.z - a.z) * z) / l)) : 0;
                    double dx = a.x + x * t - at.x, dz = a.z + z * t - at.z;
                    if (dx * dx + dz * dz < LANE * LANE) return true;
                }
            return false;
        }
    }
}
