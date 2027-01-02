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
    /// Wilder falls and crashes, written in C# only, and on unless the game is started with `--old-falls` (Eric said yes to the clip, Jan 2).
    ///
    ///  - a body that flies takes along whoever it flies into, and that one the next;
    ///  - a car throws more people clear, and higher;
    ///  - bins, mailboxes and flower pots give way to a car instead of stopping it dead, and tables and chairs to a limp body;
    ///  - nobody goes into a wall, or through it
    ///    Where those end up is Unity's (`People/Poses/Ragdolls.cs`).
    /// </summary>
    public static class Mayhem
    {
        /// <summary>Everybody in a co-op call needs the same answer. Set before the first level is built.</summary>
        public static bool On;

        /// <summary>Limp bodies keep out of each other, also with the normal falls: a hard crash (`Smash.On`) throws several people at once.</summary>
        public static bool Apart => On || Smash.On;

        /// <summary>How often a car throws somebody clear, and how fast they can go up at most (m/s).</summary>
        internal static double Launch => On ? 0.6 : CarHit.CAR_HIT.launch;
        internal static double Up => On ? 6 : 5.4;

        /// <summary>Now and then a car sends somebody up like a rocket: that much faster (m/s).</summary>
        internal static double High(Rng rng) => On && rng.Next() < 0.35 ? 1.3 : 0;

        /// <summary>Thrown clear they go about as fast as what hit them, as in a real crash: twice that looked like a cartoon (Eric, Jan 1).</summary>
        internal static double Clear(Rng rng, double hard) => hard * (On ? rng.Range(0.85, 1.1) : rng.Range(1.5, 1.75));

        /// <summary>How fast somebody thrown clear goes over and round (radians a second). Not sideways: two of those land in each other.</summary>
        internal static void Turn(Rng rng, ref double over, ref double twist) =>
            (over, twist) = (rng.Range(5.5, 12), (twist < 0 ? -1 : 1) * rng.Range(1, 6));

        /// <summary>
        /// Nobody stays on his head: against a door or a wall he could stand there for seconds, straight up. Whichever way his feet lean they
        /// go on, and he falls over. Somebody lying with his legs up on a bench is left alone.
        /// </summary>
        internal static void Topple(Ragdoll rd)
        {
            if (!Flies(rd) || rd.sleeping) return;
            int head = (int)RagdollBody.P.head * 3, hips = (int)RagdollBody.P.pelvis * 3, l = (int)RagdollBody.P.footL * 3, r = (int)RagdollBody.P.footR * 3;
            var p = rd.pos;
            if (p[hips + 1] - p[head + 1] < Math.Max(0.25, V8.Hypot(p[hips] - p[head], p[hips + 2] - p[head + 2])) || Math.Min(p[l + 1], p[r + 1]) < p[hips + 1] - 0.1) return;
            if (V8.Hypot(p[hips] - rd.prev[hips], p[hips + 1] - rd.prev[hips + 1], p[hips + 2] - rd.prev[hips + 2]) / H > 1.5) return;
            double x = (p[l] + p[r]) / 2 - p[head], z = (p[l + 2] + p[r + 2]) / 2 - p[head + 2], far = V8.Hypot(x, z);
            // Dead straight: to the side his shoulders are on.
            if (far < 0.05) (x, z) = (p[(int)RagdollBody.P.shoulderR * 3] - p[(int)RagdollBody.P.shoulderL * 3], p[(int)RagdollBody.P.shoulderR * 3 + 2] - p[(int)RagdollBody.P.shoulderL * 3 + 2]);
            far = Math.Max(1e-6, V8.Hypot(x, z));
            foreach (var (o, k) in new[] { (hips, 0.6), (l, 1.0), (r, 1.0) })
            {
                rd.prev[o] -= x / far * TOPPLE * k / 30 * H;
                rd.prev[o + 2] -= z / far * TOPPLE * k / 30 * H;
            }
        }
        const double TOPPLE = 14;

        /// <summary>A body this fast (m/s) bowls people over, this near (m), and this many within `SECS`.</summary>
        internal const double FAST = 3.2;
        internal const double REACH = 0.68;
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
            On ? new RagdollStyle(s) { maxSpeed = 26, gravity = s.gravity * GRAVITY, bounce = 0.25, damping = 0.997 } : new RagdollStyle(s) { maxSpeed = 26 };

        /// <summary>People look about 1.5 m tall: at the usual pull they seem to hang in the air. Unity's side has the same (`Limp.cs`).</summary>
        public const double GRAVITY = 1.3;

        internal static bool Flies(Ragdoll rd) => On && rd.style.maxSpeed > 20;

        /// <summary>The most a part of a flying body is moved out of a wall in one substep (m).</summary>
        internal const double PUSH = 0.12;

        /// <summary>
        /// Out of a wall on the side his hips are on. A wall is 10 cm thick and a head 50: by the nearest way out a head came through it
        /// on the other side and stayed there (Eric, Jan 1: nobody goes through things). `out`: how far it is to each side, -x +x -y +y -z +z.
        /// </summary>
        internal static void OneSide(List<Box> boxes, Box b, double[] pos, double x, double z, double[] @out)
        {
            var no = NotBy(boxes, b, pos, x, z, 0.15);
            if (no >= 0) @out[no] = double.PositiveInfinity;
        }

        /// <summary>The way out of this wall that would bring that spot of him out on the other side of it from his hips, or -1. `near`: so near its end (m) it may go round.</summary>
        static int NotBy(List<Box> boxes, Box b, double[] pos, double x, double z, double near)
        {
            // Over a low one somebody can hang with his legs on the other side; not with his hips well below the top of it.
            if (pos == null || b.half.y < 0.8 && (b.half.y < 0.3 || b.center.y + b.half.y - pos[(int)RagdollBody.P.pelvis * 3 + 1] < 0.3)) return -1;
            var along = b.half.x > b.half.z;
            if (Math.Min(b.half.x, b.half.z) > 0.3) return -1;
            int h = (int)RagdollBody.P.pelvis * 3;
            // Round the end of it he can be on both sides.
            double End(double at, double mid, double half)
            {
                var left = half - Math.Abs(at - mid);
                if (left > 0.4) return left;
                // A shut door and the wall it is in are one: no end where they meet.
                if (b.tag == "door") return 1;
                var end = mid + (at > mid ? half : -half);
                foreach (var d in boxes)
                    if (d.tag == "door" && Math.Abs(along ? d.center.z - b.center.z : d.center.x - b.center.x) < 0.1
                        && Math.Abs(Math.Abs(end - (along ? d.center.x : d.center.z)) - (along ? d.half.x : d.half.z)) < 0.12) return 1;
                return left;
            }
            if (along ? End(x, b.center.x, b.half.x) < near || End(pos[h], b.center.x, b.half.x) < 0.1 : End(z, b.center.z, b.half.z) < near || End(pos[h + 2], b.center.z, b.half.z) < 0.1) return -1;
            var above = along ? pos[h + 2] > b.center.z : pos[h] > b.center.x;
            return (along ? 4 : 0) + (above ? 0 : 1);
        }

        /// <summary>The same for the whole bone from `a` to `b`, also where it goes round the end.</summary>
        static int NotBy(List<Box> boxes, Box box, double[] pos, int a, int b) => NotBy(boxes, box, pos, (pos[a] + pos[b]) / 2, (pos[a + 2] + pos[b + 2]) / 2, double.NegativeInfinity);

        /// <summary>What was pushed out of something does not go on into it. `o`: which number of `pos`, `way`: which way it was pushed.</summary>
        internal static void Stopped(Ragdoll rd, int o, double way, double how)
        {
            var v = rd.pos[o] - rd.prev[o];
            if (v * way < 0) rd.prev[o] += v * how;
        }

        /// <summary>From joint to joint, and how far (m) a corner may press into the flesh there.</summary>
        static readonly (int a, int b, double r)[] BONES =
        {
            ((int)RagdollBody.P.neck, (int)RagdollBody.P.head, 0.13), ((int)RagdollBody.P.pelvis, (int)RagdollBody.P.neck, 0.11),
            ((int)RagdollBody.P.shoulderL, (int)RagdollBody.P.elbowL, 0.05), ((int)RagdollBody.P.elbowL, (int)RagdollBody.P.handL, 0.05),
            ((int)RagdollBody.P.shoulderR, (int)RagdollBody.P.elbowR, 0.05), ((int)RagdollBody.P.elbowR, (int)RagdollBody.P.handR, 0.05),
            ((int)RagdollBody.P.hipL, (int)RagdollBody.P.kneeL, 0.08), ((int)RagdollBody.P.kneeL, (int)RagdollBody.P.footL, 0.05),
            ((int)RagdollBody.P.hipR, (int)RagdollBody.P.kneeR, 0.08), ((int)RagdollBody.P.kneeR, (int)RagdollBody.P.footR, 0.05),
        };

        /// <summary>
        /// No bone goes through a table, a seat or a corner. The joints are kept out of every box, each by its own nearest way: an elbow
        /// over the table and a hand under its edge were both fine, and the arm between them went right through. The whole bone is moved
        /// out by the nearest way for all of it.
        /// </summary>
        internal static void BonesOut(Ragdoll rd, List<Box> boxes, double[] budget, byte[] contact)
        {
            foreach (var (a, b, r) in BONES)
                foreach (var box in boxes)
                {
                    if (box.tag == "car") continue;
                    var left = Math.Min(budget[a], budget[b]);
                    if (left <= 0) break;
                    if (!Through(rd.pos, a * 3, b * 3, r, box, NotBy(boxes, box, rd.pos, a * 3, b * 3), out var axis, out var way, out var deep, out var at)) continue;
                    var by = Math.Min(deep, left);
                    double wa = 1 - at, wb = at, all = wa * wa + wb * wb;
                    foreach (var (j, w) in new[] { (a, wa), (b, wb) })
                    {
                        budget[j] -= by * w / all;
                        rd.pos[j * 3 + axis] += way * by * w / all;
                        rd.prev[j * 3 + axis] += way * by * w / all;
                        Stopped(rd, j * 3 + axis, way, w);
                        contact[j] = (byte)(contact[j] | 2);
                    }
                }
        }

        /// <summary>
        /// Whether the bone from `a` to `b`, `r` thick, goes through this box. The nearest way out for all of it: along `axis`, to the side
        /// `way`, `deep` metres, and how far down the bone (0 to 1) its deepest spot is.
        /// </summary>
        static bool Through(double[] pos, int a, int b, double r, Box box, int not, out int axis, out double way, out double deep, out double at)
        {
            (axis, way, deep, at) = (-1, 0, double.PositiveInfinity, 0);
            // (Asked for every bone and every box round it, twenty times a step: most are nowhere near.)
            double x = box.center.x, z = box.center.z, wide = box.half.x + r, long_ = box.half.z + r;
            if (pos[a] <= x - wide && pos[b] <= x - wide || pos[a] >= x + wide && pos[b] >= x + wide) return false;
            if (pos[a + 2] <= z - long_ && pos[b + 2] <= z - long_ || pos[a + 2] >= z + long_ && pos[b + 2] >= z + long_) return false;
            (double c, double h) Side(int k) => k == 0 ? (box.center.x, box.half.x) : k == 1 ? (box.center.y, box.half.y) : (box.center.z, box.half.z);
            // The stretch of it that is inside the box.
            double from = 0, to = 1;
            for (var k = 0; k < 3; k++)
            {
                var (c, h) = Side(k);
                double p = pos[a + k] - c, d = pos[b + k] - pos[a + k];
                h += r;
                if (Math.Abs(d) < 1e-9)
                {
                    if (Math.Abs(p) >= h) return false;
                    continue;
                }
                double s = (-h - p) / d, e = (h - p) / d;
                from = Math.Max(from, Math.Min(s, e));
                to = Math.Min(to, Math.Max(s, e));
                if (to - from < 1e-3) return false;
            }
            for (var k = 0; k < 3; k++)
            {
                var (c, h) = Side(k);
                double s = pos[a + k] + (pos[b + k] - pos[a + k]) * from - c, e = pos[a + k] + (pos[b + k] - pos[a + k]) * to - c;
                double up = h + r - Math.Min(s, e), down = h + r + Math.Max(s, e);
                if (up < deep && not != k * 2 + 1) (deep, axis, way, at) = (up, k, 1, s < e ? from : to);
                // Nothing goes down into the ground.
                if (down < deep && not != k * 2 && !(k == 1 && c - h < 0.3)) (deep, axis, way, at) = (down, k, -1, s > e ? from : to);
            }
            return deep > 0;
        }

        /// <summary>From the hips outwards.</summary>
        static readonly (int a, int b)[] LONG =
        {
            ((int)RagdollBody.P.neck, (int)RagdollBody.P.head),
            ((int)RagdollBody.P.shoulderL, (int)RagdollBody.P.elbowL), ((int)RagdollBody.P.elbowL, (int)RagdollBody.P.handL),
            ((int)RagdollBody.P.shoulderR, (int)RagdollBody.P.elbowR), ((int)RagdollBody.P.elbowR, (int)RagdollBody.P.handR),
            ((int)RagdollBody.P.hipL, (int)RagdollBody.P.kneeL), ((int)RagdollBody.P.kneeL, (int)RagdollBody.P.footL),
            ((int)RagdollBody.P.hipR, (int)RagdollBody.P.kneeR), ((int)RagdollBody.P.kneeR, (int)RagdollBody.P.footR),
        };

        /// <summary>How far (m) he has to be lifted halfway from `from` to `to` (two bodies) to get over the low wall or the counter between them. 0: nothing there.</summary>
        public static double Over(World world, IReadOnlyList<float> from, IReadOnlyList<double> to)
        {
            double lift = 0;
            foreach (var b in Left(world).colliders)
            {
                var top = b.center.y + b.half.y;
                if (b.tag == "car" || top > 1.3 || top < 0.3 || b.center.y - b.half.y > 0.5 || Math.Abs(b.center.x - from[6]) > b.half.x + 2.5 || Math.Abs(b.center.z - from[8]) > b.half.z + 2.5) continue;
                // His hips, his neck or his head.
                foreach (var part in new[] { RagdollBody.P.pelvis, RagdollBody.P.neck, RagdollBody.P.head })
                    for (var k = 1; k < 20; k++)
                    {
                        var h = (int)part * 3;
                        double x = from[h] + (to[h] - from[h]) * k / 20, y = from[h + 1] + (to[h + 1] - from[h + 1]) * k / 20, z = from[h + 2] + (to[h + 2] - from[h + 2]) * k / 20;
                        if (Math.Abs(x - b.center.x) < b.half.x && Math.Abs(z - b.center.z) < b.half.z && y < top + 0.1) lift = Math.Max(lift, top + 0.25 - y);
                    }
            }
            return lift;
        }

        /// <summary>
        /// The same for a body in the picture, on its way from where Unity has it to where the rules have it: round what stands between, and
        /// not through it. Everything that is not knocked away is solid, as it is in the rules.
        /// </summary>
        public static void Round(World world, float[] body, IReadOnlyList<double> whole)
        {
            var pos = new double[body.Length];
            for (var i = 0; i < pos.Length; i++) pos[i] = body[i];
            // Halfway from one way of lying to another an arm is too short; drawn as long as it is, it stuck out into the wall.
            void Long()
            {
                foreach (var (a, b) in LONG)
                {
                    double x = pos[b * 3] - pos[a * 3], y = pos[b * 3 + 1] - pos[a * 3 + 1], z = pos[b * 3 + 2] - pos[a * 3 + 2], now = V8.Hypot(x, y, z);
                    if (now < 1e-3) continue;
                    var k = V8.Hypot(whole[b * 3] - whole[a * 3], whole[b * 3 + 1] - whole[a * 3 + 1], whole[b * 3 + 2] - whole[a * 3 + 2]) / now;
                    (pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]) = (pos[a * 3] + x * k, pos[a * 3 + 1] + y * k, pos[a * 3 + 2] + z * k);
                }
            }
            var boxes = new List<Box>();
            foreach (var b in Left(world).colliders)
                if (b.tag != "car" && Math.Abs(b.center.x - pos[6]) < b.half.x + 1.2 && Math.Abs(b.center.z - pos[8]) < b.half.z + 1.2
                    && b.center.y + b.half.y > 0.1 && b.center.y - b.half.y < pos[7] + 1.2) boxes.Add(b);
            if (boxes.Count == 0) return;
            boxes = Chairs(boxes);
            for (var pass = 0; pass < 12; pass++)
            {
                var moved = false;
                Long();
                foreach (var (a, b, r) in BONES)
                    foreach (var box in boxes)
                    {
                        if (!Through(pos, a * 3, b * 3, r, box, NotBy(boxes, box, pos, a * 3, b * 3), out var axis, out var way, out var deep, out var at)) continue;
                        double wa = 1 - at, wb = at, all = wa * wa + wb * wb;
                        pos[a * 3 + axis] += way * deep * wa / all;
                        pos[b * 3 + axis] += way * deep * wb / all;
                        moved |= deep > 0.005;
                    }
                // And the joints, as thick as they are: a head is more than the bone in it.
                for (var i = 0; i < RagdollBody.PARTICLE_RADIUS.Count; i++)
                    foreach (var box in boxes)
                    {
                        var m = RagdollSolver.WayOut(boxes, box, RagdollBody.PARTICLE_RADIUS[i], pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], pos);
                        if (m < 0) continue;
                        pos[i * 3 + (m >> 1)] += m % 2 == 0 ? -RagdollSolver.depth : RagdollSolver.depth;
                        moved |= RagdollSolver.depth > 0.005;
                    }
                if (!moved) break;
            }
            for (var i = 0; i < pos.Length; i++) body[i] = (float)pos[i];
        }

        internal static readonly double H = RagdollBody.TICK / RagdollBody.SUBSTEPS;

        /// <summary>One tick, after every body has moved. Not in a horde round: there it would be a cheat (see `Tumble.cs`).</summary>
        public static void Bodies(World world)
        {
            if (!On) return;
            Things(world);
            foreach (var (_, b) in (world.bodies ?? new Table<Fallen>()).Entries()) if (b.rd != null) Topple(b.rd);
            if (world.driver.ragdoll != null) Topple(world.driver.ragdoll);
            foreach (var x in world.extras) if (x.ragdoll != null) Topple(x.ragdoll);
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

        // ---- Getting up ----

        /// <summary>Whoever lies against somebody who is on his way up lets him go first.</summary>
        internal static bool Waits(World world, string id, Fallen b)
        {
            if (world.t < b.upAt.Value || world.t > b.upAt.Value + 0.05) return false;
            var near = LimpCars.LimpBeside(world, b.rd);
            var first = true;
            foreach (var (other, o) in world.bodies.Entries())
            {
                if (other == id) first = false;
                // Both at the same time: whoever went down first.
                else if (o.upAt != null && world.t > o.upAt.Value - (first ? 0.3 : -0.05) && near.Contains(o.rd)) return true;
            }
            return false;
        }

        /// <summary>He gets up a little away from whoever lies there, not in him.</summary>
        internal static void Aside(World world, Ragdoll rd, ref double x, ref double z)
        {
            double wx = 0, wz = 0;
            foreach (var o in LimpCars.LimpBeside(world, rd))
                for (var k = 0; k + 2 < o.pos.Length; k += 3)
                {
                    double dx = x - o.pos[k], dz = z - o.pos[k + 2], far = V8.Hypot(dx, dz);
                    if (far > 1 || far < 1e-6) continue;
                    wx += dx / far * (1 - far);
                    wz += dz / far * (1 - far);
                }
            var l = V8.Hypot(wx, wz);
            if (l < 1e-6) return;
            x += wx / l * 0.35;
            z += wz / l * 0.35;
        }

        // ---- What gets knocked out of its place ----

        /// <summary>This fast (m/s) a part of a limp body takes a chair along; and a table or something by the road.</summary>
        internal const double CHAIR = 2.2;
        internal const double TABLE = 3.2;

        /// <summary>That near to it (m), besides how thick he is there. Until it is out of the way he lies on it or against it.</summary>
        internal const double TOUCH = 0.04;

        /// <summary>Looked that far ahead (s).</summary>
        internal const double AHEAD = 1.5 / 30;

        /// <summary>A chair is a seat (this high, m) with a back, for whoever comes down on it. As one block, as high as its back, it had people lie in the air over the seat. Unity's side has the same (`Limp.Thing`).</summary>
        const double SEAT = 0.495;
        static readonly WeakMap<Box, Box[]> parts = new WeakMap<Box, Box[]>();

        /// <summary>The boxes a limp body can touch, with every chair in two.</summary>
        internal static List<Box> Chairs(List<Box> near)
        {
            if (!On || !near.Exists(b => b.tag == "furniture:chair" && parts.Get(b) != null)) return near;
            var all = new List<Box>(near.Count + 4);
            foreach (var b in near)
                if (b.tag == "furniture:chair" && parts.Get(b) is { } two) all.AddRange(two);
                else all.Add(b);
            return all;
        }

        static readonly WeakMap<LevelGeometry, List<double>> loose = new WeakMap<LevelGeometry, List<double>>();

        /// <summary>The numbers of all that can be knocked away, out of the level's boxes.</summary>
        static List<double> LooseOnes(Level level, LevelGeometry g)
        {
            var all = loose.Get(g);
            if (all != null) return all;
            all = new List<double>();
            for (var i = 0; i < g.colliders.Count; i++)
            {
                var b = g.colliders[i];
                if (!Light(level, b)) continue;
                all.Add(i);
                if (b.tag != "furniture:chair" || b.half.y * 2 < SEAT + 0.1) continue;
                // Its back is on the side away from where it is turned to.
                var turn = (g.pieces.Find(p => p.center.x == b.center.x && p.center.z == b.center.z).turns ?? 0) * (Math.PI / 2);
                double x = -Js.Round(V8.Sin(turn)), z = -Js.Round(V8.Cos(turn)), low = b.center.y - b.half.y, back = b.half.y - SEAT / 2;
                parts.Set(b, new[]
                {
                    new Box(b) { center = new Vec3 { x = b.center.x, y = low + SEAT / 2, z = b.center.z }, half = new Vec3 { x = b.half.x, y = SEAT / 2, z = b.half.z } },
                    new Box(b)
                    {
                        center = new Vec3 { x = b.center.x + x * (b.half.x - 0.03), y = low + SEAT + back, z = b.center.z + z * (b.half.z - 0.03) },
                        half = new Vec3 { x = x == 0 ? b.half.x : 0.03, y = back, z = z == 0 ? b.half.z : 0.03 },
                    },
                });
            }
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
                    // Whoever comes down on a table from above lies on it. It only goes when he runs into it.
                    if (b.tag != "furniture:chair" && rd.pos[hips + 1] > b.center.y + b.half.y) continue;
                    for (var o = 0; o + 2 < rd.pos.Length; o += 3)
                    {
                        double vx = (rd.pos[o] - rd.prev[o]) / H, vy = (rd.pos[o + 1] - rd.prev[o + 1]) / H, vz = (rd.pos[o + 2] - rd.prev[o + 2]) / H;
                        if (vx * vx + vy * vy + vz * vz < least * least) continue;
                        // Just before he touches it: in the next tick he goes on through where it stood.
                        var reach = RagdollBody.PARTICLE_RADIUS[o / 3] + TOUCH;
                        var meets = false;
                        for (var k = 0; k <= 4 && !meets; k++)
                        {
                            var s = k * 0.25 * AHEAD;
                            meets = Math.Abs(rd.pos[o] + vx * s - b.center.x) < b.half.x + reach && Math.Abs(rd.pos[o + 2] + vz * s - b.center.z) < b.half.z + reach
                                && Math.Abs(rd.pos[o + 1] + vy * s - b.center.y) < b.half.y + reach;
                        }
                        if (!meets) continue;
                        // The hips say where he is going; a hand may be on its way back.
                        var go = new Vec3 { x = (rd.pos[hips] - rd.prev[hips]) / H, y = 0, z = (rd.pos[hips + 2] - rd.prev[hips + 2]) / H };
                        var row = new List<double>();
                        if (!Room(world, g, (int)i, least, rd, ref go, all, row)) break;
                        Knock(world, i, b, go, "body");
                        foreach (var n in row) Knock(world, n, g.colliders[(int)n], go, "body");
                        break;
                    }
                }
            }
            foreach (var (_, b) in (world.bodies ?? new Table<Fallen>()).Entries()) Into(b.rd);
            Into(world.driver.ragdoll);
            foreach (var x in world.extras) Into(x.ragdoll);
        }

        /// <summary>So far (m) it must be able to go to be out from under him.</summary>
        internal const double ROOM = 1.1;

        /// <summary>
        /// Whether it can go where he sends it. With a wall behind it it stays where it is, and he lies on it or against it:
        /// there is no place for both. At a slant it goes along the wall, and takes the chairs next to it along (`row`). Somebody who just drops onto it does not send it anywhere.
        /// </summary>
        static bool Room(World world, LevelGeometry g, int i, double least, Ragdoll him, ref Vec3 go, List<double> all, List<double> row)
        {
            var v = V8.Hypot(go.x, go.z);
            var first = i;
            if (v < least) return false;
            bool Free(double x, double z)
            {
                row.Clear();
                if (Goes(g.colliders[i], i, x, z)) return true;
                row.Clear();
                return false;
            }
            bool Goes(Box b, double i, double x, double z)
            {
                var next = new List<double>();
                // From where it stands to where it goes, a little thinner: it may stand close to the next one.
                double ax = b.center.x + x * ROOM / 2, az = b.center.z + z * ROOM / 2, w = b.half.x - 0.05 + Math.Abs(x) * ROOM / 2, d = b.half.z - 0.05 + Math.Abs(z) * ROOM / 2;
                for (var k = 0; k < g.colliders.Count; k++)
                {
                    var o = g.colliders[k];
                    if (k == i || k == first || world.knocked?.Contains(k) == true) continue;
                    if (o.center.y + o.half.y < b.center.y - b.half.y + 0.1 || o.center.y - o.half.y > b.center.y + b.half.y) continue;
                    if (!(Math.Abs(o.center.x - ax) < o.half.x + w && Math.Abs(o.center.z - az) < o.half.z + d) || row.Contains(k)) continue;
                    if (!all.Contains(k) || row.Count + next.Count > 5) return false;
                    next.Add(k);
                }
                // Nor where somebody lies already.
                bool Lies(Ragdoll rd)
                {
                    if (rd == null || rd == him) return false;
                    for (var k = 0; k + 2 < rd.pos.Length; k += 3)
                        if (Math.Abs(rd.pos[k] - ax) < w + 0.1 && Math.Abs(rd.pos[k + 2] - az) < d + 0.1) return true;
                    return false;
                }
                foreach (var (_, o) in (world.bodies ?? new Table<Fallen>()).Entries()) if (Lies(o.rd)) return false;
                if (Lies(world.driver.ragdoll) || world.extras.Exists(o => Lies(o.ragdoll))) return false;
                row.AddRange(next);
                return next.TrueForAll(n => Goes(g.colliders[(int)n], n, x, z));
            }
            if (Free(go.x / v, go.z / v)) return true;
            var along = Math.Abs(go.x) > Math.Abs(go.z);
            for (var k = 0; k < 2; k++, along = !along)
            {
                var part = along ? go.x : go.z;
                if (Math.Abs(part) < least * 0.6 || !Free(along ? Math.Sign(part) : 0, along ? 0 : Math.Sign(part))) continue;
                go = new Vec3 { x = along ? part : 0, y = 0, z = along ? 0 : part };
                return true;
            }
            return false;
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
                list.Add(new Giving { kind = kind, x = p.pos.x, z = p.pos.z, r = kind == "bin" ? 0.33 : 0.2, kg = kind == "bin" ? 16 : kind == "mailbox" ? 25 : 12 });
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

        /// <summary>Whether this box of the map is something that gets knocked away.</summary>
        public static bool Light(Level level, Box c)
        {
            if (c.tag == null) return false;
            if (c.tag.StartsWith("furniture:", StringComparison.Ordinal))
                // A few in yards and on porches are drawn as one with the house: those stand firm.
                return Loose(c.tag.Substring(10)) && SharedInterior.LevelGeometry(level).pieces.Exists(p => p.center.x == c.center.x && p.center.z == c.center.z);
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
