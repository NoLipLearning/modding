using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public sealed partial class World
    {
        /// <summary>With `Mayhem.On`: the street things a car has been through (their numbers in `Mayhem.Street`).</summary>
        public List<double> toppled;
        /// <summary>
        /// With `Mayhem.On`: everything that was knocked out of its place, by its number among the boxes of the level
        /// (`LevelGeometry.colliders`). From then on it is in nobody's way: see `Mayhem.Left`. It only grows.
        /// </summary>
        public List<double> knocked;
    }

    public sealed partial class Rest2
    {
        public List<double> toppled;
        public List<double> knocked;
    }

    /// <summary>Something by the road that gives way to a car.</summary>
    public sealed class Giving
    {
        public string kind;
        public double x;
        public double z;
        /// <summary>Half its width (m), and its weight (kg).</summary>
        public double r;
        public double kg;
    }

    /// <summary>
    /// Wilder falls and crashes, written in C# only, and off unless the game is started with `--chaos`: Eric sees a clip first.
    ///
    ///  - a body that flies takes along whoever it flies into, and that one the next;
    ///  - a car throws more people clear, and higher;
    ///  - bins, mailboxes and flower pots give way to a car instead of stopping it dead, and tables and chairs to a limp body.
    ///    Where those end up is Unity's (`People/Poses/Ragdolls.cs`).
    /// </summary>
    public static class Mayhem
    {
        /// <summary>Everybody in a co-op call needs the same answer. Set before the first level is built.</summary>
        public static bool On;

        /// <summary>How often a car throws somebody clear, and how fast they can go up at most (m/s).</summary>
        internal static double Launch => On ? 0.7 : CarHit.CAR_HIT.launch;
        internal static double Up => On ? 7.5 : 5.4;

        /// <summary>Now and then a car sends somebody up like a rocket: that much faster (m/s).</summary>
        internal static double High(Rng rng) => On && rng.Next() < 0.35 ? 2.6 : 0;

        /// <summary>A body this fast (m/s) bowls people over, this near (m), and this many within `SECS`.</summary>
        internal const double FAST = 3.2;
        internal const double REACH = 0.55;
        internal const double MOST = 14;
        internal const double SECS = 4;

        /// <summary>What the one who is hit gets of the speed, and what the one who hits keeps.</summary>
        internal const double PASSED = 0.7;
        internal const double KEPT = 0.7;

        /// <summary>
        /// Whoever was just hit takes nobody along yet (s): one knocks over the next, and a crowd does not go up all at once.
        /// </summary>
        internal const double FIRST = 0.12;

        /// <summary>How a body flies that was thrown: it comes down harder, bounces, and its arms and legs go round all the way.</summary>
        internal static RagdollStyle Thrown(RagdollStyle s) =>
            On ? new RagdollStyle(s) { maxSpeed = 26, gravity = s.gravity * GRAVITY, bounce = 0.42, damping = 0.997 } : new RagdollStyle(s) { maxSpeed = 26 };

        /// <summary>People look about 1.5 m tall: at the usual pull they seem to hang in the air. Unity's side has the same (`Limp.cs`).</summary>
        public const double GRAVITY = 1.3;

        internal static bool Flies(Ragdoll rd) => On && rd.style.maxSpeed > 20;

        internal static readonly double H = RagdollBody.TICK / RagdollBody.SUBSTEPS;

        /// <summary>One tick, after every body has moved. Not in a horde round: there it would be a cheat (see `Tumble.cs`).</summary>
        public static void Bodies(World world)
        {
            if (!On) return;
            Things(world);
            if (world.horde != null) return;
            List<OnFoot> up = null;
            void Flies(string id, Ragdoll rd)
            {
                if (rd == null || rd.sleeping || rd.brace != null && world.t - rd.brace.Value < FIRST) return;
                foreach (var part in new[] { RagdollBody.P.neck, RagdollBody.P.pelvis })
                {
                    var o = (int)part * 3;
                    double x = rd.pos[o], y = rd.pos[o + 1], z = rd.pos[o + 2];
                    double vx = (x - rd.prev[o]) / H, vz = (z - rd.prev[o + 2]) / H;
                    var v = V8.Hypot(vx, vz);
                    if (v < FAST) continue;
                    var high = y - SharedTerrain.HeightAt(world.level, x, z);
                    // Sliding along the ground it takes their feet away as well; right over their heads it does not.
                    if (high > 1.75) continue;
                    up ??= CarHit.OnFoot(world);
                    for (var k = 0; k < up.Count; k++)
                    {
                        var p = up[k];
                        double dx = p.pos.x - x, dz = p.pos.z - z, far = V8.Hypot(dx, dz);
                        if (p.id == id || far > REACH || dx * vx + dz * vz < 0) continue;
                        var run = world.domino != null && world.t < world.domino.until
                            ? world.domino
                            : new WorldDomino { n = 1, until = world.t + SECS };
                        if (run.n >= MOST) return;
                        world.domino = new WorldDomino(run) { n = run.n + 1 };
                        // Off to the side it was hit on, like a skittle.
                        double wx = vx / v + dx * 0.5, wz = vz / v + dz * 0.5, l = V8.Hypot(wx, wz);
                        CarHit.BowlOver(world, p, new XZ { x = wx / l, z = wz / l }, v * PASSED, "body");
                        up.RemoveAt(k--);
                        for (var i = 0; i < rd.pos.Length; i++)
                            if (i % 3 != 1) rd.prev[i] = rd.pos[i] - (rd.pos[i] - rd.prev[i]) * KEPT;
                        return;
                    }
                }
            }
            // Whoever goes over now flies on from the next tick.
            foreach (var (id, b) in (world.bodies ?? new Table<Fallen>()).Entries()) Flies(id, b.rd);
            Flies("suspect:0", world.driver.ragdoll);
            for (var i = 0; i < world.extras.Count; i++) Flies($"suspect:{i + 1}", world.extras[i].ragdoll);
        }

        // ---- What gets knocked out of its place ----

        /// <summary>This fast (m/s) a part of a limp body takes a chair along; and a table or something by the road.</summary>
        internal const double CHAIR = 2.2;
        internal const double TABLE = 3.2;

        /// <summary>That near to it (m).</summary>
        internal const double TOUCH = 0.12;

        static readonly WeakMap<LevelGeometry, List<double>> loose = new WeakMap<LevelGeometry, List<double>>();

        /// <summary>The numbers of all that can be knocked away, out of the level's boxes.</summary>
        static List<double> LooseOnes(Level level, LevelGeometry g)
        {
            var all = loose.Get(g);
            if (all != null) return all;
            all = new List<double>();
            for (var i = 0; i < g.colliders.Count; i++) if (Light(level, g.colliders[i])) all.Add(i);
            loose.Set(g, all);
            return all;
        }

        /// <summary>
        /// A limp body that goes into a chair, a table or a bin sends it off. That it is gone is the rules' to say, and everybody in a
        /// co-op call says the same; where it ends up is Unity's, and the first player's copy has the last word (`Ragdolls.Tell`).
        /// </summary>
        static void Things(World world)
        {
            var g = SharedInterior.LevelGeometry(world.level);
            var all = LooseOnes(world.level, g);
            if (all.Count == 0) return;
            void Into(Ragdoll rd)
            {
                if (rd == null || rd.sleeping) return;
                var hips = (int)RagdollBody.P.pelvis * 3;
                foreach (var i in all)
                {
                    var b = g.colliders[(int)i];
                    if (Math.Abs(b.center.x - rd.pos[hips]) > 2.2 || Math.Abs(b.center.z - rd.pos[hips + 2]) > 2.2 || world.knocked?.Contains(i) == true) continue;
                    var least = b.tag == "furniture:chair" ? CHAIR : TABLE;
                    for (var o = 0; o + 2 < rd.pos.Length; o += 3)
                    {
                        if (Math.Abs(rd.pos[o] - b.center.x) > b.half.x + TOUCH || Math.Abs(rd.pos[o + 2] - b.center.z) > b.half.z + TOUCH
                            || Math.Abs(rd.pos[o + 1] - b.center.y) > b.half.y + TOUCH) continue;
                        double vx = (rd.pos[o] - rd.prev[o]) / H, vy = (rd.pos[o + 1] - rd.prev[o + 1]) / H, vz = (rd.pos[o + 2] - rd.prev[o + 2]) / H;
                        if (vx * vx + vy * vy + vz * vz < least * least) continue;
                        // The hips say where he is going; a hand may be on its way back.
                        Knock(world, i, b, new Vec3 { x = (rd.pos[hips] - rd.prev[hips]) / H, y = 0, z = (rd.pos[hips + 2] - rd.prev[hips + 2]) / H }, "body");
                        break;
                    }
                }
            }
            foreach (var (_, b) in (world.bodies ?? new Table<Fallen>()).Entries()) Into(b.rd);
            Into(world.driver.ragdoll);
            foreach (var x in world.extras) Into(x.ragdoll);
        }

        static void Knock(World world, double i, Box b, Vec3 v, string by)
        {
            (world.knocked ??= new List<double>()).Add(i);
            world.events.Add(
                new SimEvent { t = world.t, type = "coneHit", kind = by, dir = v, pos = new Vec3 { x = b.center.x, y = b.center.y, z = b.center.z } }
            );
        }

        sealed class Gone { public List<double> knocked; public LevelGeometry left; }
        static readonly WeakMap<LevelGeometry, Gone> gone = new WeakMap<LevelGeometry, Gone>();

        /// <summary>
        /// The level's boxes without what was knocked away. The lists keep their length and order (see `Jump.SolidTops`):
        /// what is gone is put down outside the level.
        /// </summary>
        public static LevelGeometry Left(World world, LevelGeometry g)
        {
            var now = world?.knocked;
            if (!On || now == null || now.Count == 0) return g;
            var had = gone.Get(g);
            if (had != null && had.knocked.Count == now.Count)
            {
                var same = true;
                for (var k = now.Count - 1; same && k >= 0; k--) same = had.knocked[k] == now[k];
                if (same) return had.left;
            }
            double x = world.level.bounds.minX - 20, z = world.level.bounds.minZ - 20;
            var left = new LevelGeometry(g) { solids = new List<IAabb>(g.solids), colliders = new List<Box>(g.colliders) };
            foreach (var i in now)
            {
                if (!(i >= 0 && i < g.colliders.Count)) continue;
                var b = g.colliders[(int)i];
                left.colliders[(int)i] = new Box(b) { center = new Vec3 { x = x, y = b.center.y, z = z } };
                for (var k = 0; k < g.solids.Count; k++)
                {
                    var s = g.solids[k];
                    double w = (s.maxX - s.minX) / 2, d = (s.maxZ - s.minZ) / 2;
                    if (Math.Abs(s.minX + w - b.center.x) < 0.01 && Math.Abs(s.minZ + d - b.center.z) < 0.01 && Math.Abs(w - b.half.x) < 0.05 && Math.Abs(d - b.half.z) < 0.05)
                        left.solids[k] = new Aabb { minX = x - w, maxX = x + w, minZ = z - d, maxZ = z + d };
                }
            }
            gone.Set(g, new Gone { knocked = new List<double>(now), left = left });
            return left;
        }

        /// <summary>The level's own boxes as they stand now, for whoever does not ask for the stopped car's (`StopCar.GeometryNow`).</summary>
        public static LevelGeometry Left(World world) => Left(world, SharedInterior.LevelGeometry(world.level));

        // ---- Things by the road ----

        static readonly WeakMap<Level, List<Giving>> streets = new WeakMap<Level, List<Giving>>();
        static readonly WeakMap<LevelGeometry, HashSet<IAabb>> soft = new WeakMap<LevelGeometry, HashSet<IAabb>>();
        static readonly WeakMap<LevelGeometry, HashSet<Box>> light = new WeakMap<LevelGeometry, HashSet<Box>>();

        public static bool Gives(string kind) => On && (kind == "bin" || kind == "mailbox" || kind == "planter");

        /// <summary>Furniture that a limp body sends flying.</summary>
        public static bool Loose(string furniture) =>
            furniture == "table" || furniture == "coffeeTable" || On && furniture == "chair";

        /// <summary>All of them in a level, always in the same order.</summary>
        public static List<Giving> Street(Level level)
        {
            var list = streets.Get(level);
            if (list != null) return list;
            list = new List<Giving>();
            foreach (var p in level.props)
            {
                var kind = p.kind == "decor" ? p.@params?["type"] as string : null;
                // The ground Unity knows is flat.
                if (kind == null || !Gives(kind) || Math.Abs(SharedTerrain.HeightAt(level, p.pos.x, p.pos.z)) > 0.05) continue;
                list.Add(new Giving { kind = kind, x = p.pos.x, z = p.pos.z, r = kind == "bin" ? 0.33 : 0.2, kg = kind == "bin" ? 11 : 8 });
            }
            if (On) streets.Set(level, list);
            return list;
        }

        /// <summary>Whether this box on the map is one of them: a car goes through, and Unity has the thing itself.</summary>
        internal static bool Soft(World world, IAabb s)
        {
            if (!On) return false;
            var g = SharedInterior.LevelGeometry(world.level);
            var all = soft.Get(g);
            if (all == null)
            {
                all = new HashSet<IAabb>();
                var street = Street(world.level).FindAll(x => x.kind != "planter");
                foreach (var b in g.solids)
                    if (b.maxX - b.minX < 0.8 && b.maxZ - b.minZ < 0.8
                        && street.Exists(x => Math.Abs((b.minX + b.maxX) / 2 - x.x) < 0.01 && Math.Abs((b.minZ + b.maxZ) / 2 - x.z) < 0.01))
                        all.Add(b);
                soft.Set(g, all);
            }
            return all.Contains(s);
        }

        /// <summary>Whether a limp body can lie on or against this box. Not on what it knocks away: nobody ends up lying in the air.</summary>
        internal static bool Firm(World world, Box c)
        {
            if (!On || c.tag == null) return true;
            var g = SharedInterior.LevelGeometry(world.level);
            var all = light.Get(g);
            if (all == null)
            {
                all = new HashSet<Box>();
                foreach (var b in g.colliders) if (Light(world.level, b)) all.Add(b);
                light.Set(g, all);
            }
            return !all.Contains(c);
        }

        /// <summary>Whether this box of the map is something that gets knocked away.</summary>
        public static bool Light(Level level, Box c)
        {
            if (c.tag == null) return false;
            if (c.tag.StartsWith("furniture:", StringComparison.Ordinal)) return Loose(c.tag.Substring(10));
            return Gives(c.tag) && Street(level).Exists(x => Math.Abs(x.x - c.center.x) < 0.01 && Math.Abs(x.z - c.center.z) < 0.01);
        }

        /// <summary>One tick, once every car has moved.</summary>
        internal static void Cars(World world)
        {
            if (!On) return;
            var street = Street(world.level);
            if (street.Count == 0) return;
            foreach (var car in world.cars.Each())
            {
                if (Math.Abs(car.speed) < 1) continue;
                for (var i = 0; i < street.Count; i++)
                {
                    var it = street[i];
                    if (Math.Abs(it.x - car.pos.x) + Math.Abs(it.z - car.pos.z) > 8 || world.toppled?.Contains(i) == true) continue;
                    if (MessRules.Gap(car, new XZ { x = it.x, z = it.z }) > it.r) continue;
                    (world.toppled ??= new List<double>()).Add(i);
                    if (car.rail == null) car.speed *= 0.97;
                    var g = SharedInterior.LevelGeometry(world.level);
                    var box = LooseOnes(world.level, g).FindIndex(k => Math.Abs(g.colliders[(int)k].center.x - it.x) < 0.01 && Math.Abs(g.colliders[(int)k].center.z - it.z) < 0.01);
                    if (box >= 0)
                    {
                        var k = LooseOnes(world.level, g)[box];
                        // Somebody flew into it before the car came.
                        if (world.knocked?.Contains(k) != true)
                            Knock(world, k, g.colliders[(int)k], new Vec3 { x = V8.Sin(car.yaw) * car.speed, y = 0, z = V8.Cos(car.yaw) * car.speed }, "car");
                        continue;
                    }
                    world.events.Add(
                        new SimEvent { t = world.t, type = "coneHit", pos = new Vec3 { x = it.x, y = 0.5, z = it.z } }
                    );
                }
            }
        }
    }
}
