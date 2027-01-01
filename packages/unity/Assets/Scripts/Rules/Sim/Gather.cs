// Written for the C# game: the old one has no crowds like these.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public sealed partial class WorldOpts
    {
        /// <summary>Calls where people would stop and look have a crowd (Gather.cs). `mobs` is filled in from it as the call is made.</summary>
        public bool? crowds;
    }

    public sealed partial class ShiftOpts
    {
        /// <summary>More people in the streets, and crowds at the calls (Gather.cs).</summary>
        public bool? crowds;
    }

    /// <summary>
    /// Who comes to look at which call, and where they stand: in the open, at a distance, never on the road, in a doorway or on
    /// the officer's way to the suspect. The same call with the same seed has the same crowd on every computer.
    /// </summary>
    public static class Gather
    {
        /// <summary>The game's own switch (`--crowds`). Only who starts a call or a shift reads it; from there it goes by the options.</summary>
        public static bool On;

        /// <summary>So many more people walk about town during a shift, two to four of them together.</summary>
        public const int STREETS = 64;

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
                        pos = at, yaw = V8.Atan2(b.x - a.x, b.z - a.z), walk = w.id, next = (i + 1) % w.points.Count,
                        speed = speed, phase = rng.Range(0, 6.28), brain = BrainTraits.MakeBrain(world.seed, $"stroller{n}"),
                    });
                }
                if (first < 0.01) n++;
            }
        }

        /// <summary>A group stands this far from what there is to see (m), this tight, and at most so many of them together.</summary>
        static readonly double[] FAR = { 8, 10.5, 13 };
        const double ROUND = 4.2;
        const int TOGETHER = 16;
        /// <summary>Kept free: the officer's way to the suspect, and the lanes cars drive in (m to each side).</summary>
        const double WAY = 1.7, LANE = 3.4;

        /// <summary>`officer` and `suspect`: where they are as it starts. Null: nobody comes to this one.</summary>
        public static List<MobPlan> Plans(Level level, IIncident incident, IWorldOpts opts, XZ officer, XZ suspect)
        {
            if (opts.patrol == true || opts.horde == true || opts.act != null || opts.driverMode == "asHappened" || incident.real != null || incident.tutorial != null) return null;
            if (!CALLS.TryGetValue(incident.id, out var who)) return null;
            var clear = Way(level, officer, suspect);
            var all = new List<MobPlan>();
            var room = SharedInterior.RoomAt(level, suspect.x, suspect.z);
            // Nothing to be seen through a wall: they gather round where the officers come, and look at the building.
            var middle = room == null && incident.id != "end-of-the-pier" ? suspect : officer;
            var left = who.n;
            var spots = Spots(level, middle, officer, clear);
            for (var k = 0; k < spots.Count && left > 0; k++)
            {
                var n = Math.Min(left, k == spots.Count - 1 ? TOGETHER : Math.Max(5, Math.Min(TOGETHER, who.n * 2 / 3)));
                left -= n;
                all.Add(new MobPlan { id = "look" + k, name = who.name, n = n, at = spots[k], r = ROUND, mood = "gawk", room = "", clear = clear, look = new XZ { x = suspect.x, z = suspect.z } });
            }
            return all.Count > 0 ? all : null;
        }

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
        static List<XZ> Spots(Level level, XZ middle, XZ officer, List<MobClear> clear)
        {
            var found = new List<(XZ at, double room)>();
            foreach (var far in FAR)
                for (var k = 0; k < 16; k++)
                {
                    var a = k * Math.PI / 8;
                    var at = new XZ { x = middle.x + V8.Sin(a) * far, z = middle.z + V8.Cos(a) * far };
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
            if (!Nav.Walkable(level, at, at) || SharedInterior.RoomAt(level, at.x, at.z) != null || OnRoad(level, at) || InWater(level, at)) return false;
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

        /// <summary>In the duck pond.</summary>
        public static bool InWater(Level level, XZ at) =>
            level.landmarks?.Exists(l => l.kind == "pond" && l.to != null && at.x > Math.Min(l.at.x, l.to.x) - 0.7 && at.x < Math.Max(l.at.x, l.to.x) + 0.7
                && at.z > Math.Min(l.at.z, l.to.z) - 0.7 && at.z < Math.Max(l.at.z, l.to.z) + 0.7) == true;

        public static bool OnRoad(Level level, XZ at)
        {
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
