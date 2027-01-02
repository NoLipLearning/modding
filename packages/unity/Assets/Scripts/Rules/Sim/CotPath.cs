// From packages/sim/src/cotPath.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The way for a medic with the stretcher in front of them: two and a half metres of it to get round every
    /// corner. The ordinary way on foot (`wayTo`) only fits the medic, and the rest went through the side of the
    /// ambulance, the doorposts, the sink and the patient's legs (Eric, Dec 24: nothing passes through anything).
    /// So this looks for a way for all of it, turning on the spot, backing up and stepping sideways included.
    /// </summary>
    public sealed partial class CotSpot
    {
        public double yaw;
    }

    public sealed partial class StandUpWas
    {
        public Vec3 pos;
        public double yaw;
    }

    public sealed partial class AlongResult
    {
        public Vec3 at;
        public bool part;
    }

    public sealed partial class CotWayResult
    {
        public List<CotSpot> way;
        public bool part;
    }

    public sealed partial class Near
    {
        public double k;
        public double d;
    }

    public static class CotPath
    {
        internal const double CELL = 0.25;

        internal const double TURNS = 16;

        internal static readonly double TURN = Math.PI * 2 / TURNS;

        /// <summary>How many places it looks at before it gives up (the old way does then).</summary>
        internal const double MOST = 3500;

        /// <summary>A long way is found a piece at a time (m).</summary>
        internal const double PIECE = 7;

        /// <summary>Touching by this much is touching nothing (m).</summary>
        internal const double TOUCH = 0.02;

        /// <summary>What a metre deep in something costs, in metres of walking: only when there is no other way at all.</summary>
        internal const double DEEP = 20;

        /// <summary>The room a medic takes up beside a car.</summary>
        internal const double BODY = 0.25;

        internal const double PUSH = 2.6;

        internal const double SWING = 1.4;

        /// <summary>Points along whoever is lying about, for the wheels to miss: a head end, the hips, the feet.</summary>
        public static List<XZ> LyingAbout(World world)
        {
            var e = world.ems;
            var ids = new List<string> {
                Js.Spread(new List<Driver> {
                    world.driver,
                    Js.Spread(world.extras),
                }.Map((_, i) => Js.Truthy(i) ? $"extra{Js.Str(i)}" : "driver")),
                Js.Spread(world.civilians.FlatMap(
                    c => c.state == "down" ? new List<string> { c.id } : new List<string>()
                )),
                Js.Spread(world.walkers.FlatMap(
                    (w, i) => w.down == true ? new List<string> { $"walker:{Js.Str(i)}" } : new List<string>()
                )),
                Js.Spread(world.officers.FlatMap(
                    (o, i) => o.down != null ? new List<string> { $"officer:{Js.Str(i)}" } : new List<string>()
                )),
            };
            return ids.FlatMap(
                id =>
                {
                    if (!EmsPatient.Lying(world, id)
                        || e?.taken.Contains(id) == true
                        || e?.held == true
                        && e.patient == id)
                        return new List<XZ>();
                    var p = EmsPatient.PatientPos(world, id);
                    var yaw = EmsPatient.HeadDir(world, id);
                    var rd = world.driver.ragdoll != null
                    && id == "driver"
                        ? world.driver.ragdoll
                        : world.bodies?[id]?.rd;
                    if (rd != null)
                        return Js.Range<XZ>(
                            15,
                            (_, i) => new XZ { x = rd.pos[(int)(i * 3)], z = rd.pos[(int)(i * 3 + 2)] }
                        );
                    return new List<double> { -0.75, -0.4, 0, 0.3, 0.55 }.ConvertAll(
                        d => new XZ { x = p.x + V8.Sin(yaw) * d, z = p.z + V8.Cos(yaw) * d }
                    );
                }
            );
        }

        /// <summary>How far the stretcher would be over somebody (m).</summary>
        public static double OverThem(List<XZ> bodies, Vec3 g, double yaw, double tilt = 0)
        {
            var s = V8.Sin(yaw);
            var c = V8.Cos(yaw);
            double deep = 0;
            foreach (var b in bodies.Each())
            {
                var dx = b.x - g.x;
                var dz = b.z - g.z;
                if (Math.Abs(dx) > 1.3 || Math.Abs(dz) > 1.3) continue;
                var across = EmsCrew.GURNEY_HALF.x + 0.1 - Math.Abs(dx * c - dz * s);
                var along = EmsCrew.CotHalf(tilt) + 0.1 - Math.Abs(dx * s + dz * c);
                deep = Math.Max(deep, Math.Min(across, along));
            }
            return deep;
        }

        /// <summary>From the medic's hands to its far end there is a wall or a rail across it: a thin one is easily missed.</summary>
        public static bool CotAcross(World world, Vec3 g, double yaw, double tilt = 0)
        {
            var s = V8.Sin(yaw);
            var c = V8.Cos(yaw);
            var reach = EmsCrew.CotReach(tilt);
            var all = EmsCrew.CotReach(tilt) + EmsCrew.CotHalf(tilt);
            var bx = g.x - s * reach;
            var bz = g.z - c * reach;
            var dx = s * all;
            var dz = c * all;
            // Between lo and hi on one axis, as the part t0 to t1 of the way.
            bool Cut(double p, double d, double lo, double hi, ref double t0, ref double t1)
            {
                if (Math.Abs(d) < 1e-9) return !(p <= lo || p >= hi);
                var u = (lo - p) / d;
                var v = (hi - p) / d;
                t0 = Math.Max(t0, Math.Min(u, v));
                t1 = Math.Min(t1, Math.Max(u, v));
                return true;
            }
            var near = ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, g.x, g.z, 2);
            for (int i = 0; i < near.Count; i++)
            {
                var b = near[i];
                var t0 = 0d;
                var t1 = 1d;
                if (Cut(bx, dx, b.minX, b.maxX, ref t0, ref t1)
                    && Cut(bz, dz, b.minZ, b.maxZ, ref t0, ref t1)
                    && t0 < t1 - 0.01)
                    return true;
            }
            return false;
        }

        /// <summary>What that costs: as good as half a metre deep.</summary>
        internal const double ACROSS = 0.5;

        /// <summary>What it costs to be there, on top of the way: 0 with room all round, Infinity where nobody can stand.</summary>
        internal static double CostOf(World world, List<XZ> bodies, Vec3 start, CotSpot at)
        {
            var p = new Vec3 { x = at.x, y = 0, z = at.z };
            var off = !EmsCrew.Standable(world, p) || world.cars.Exists(c => EmsCrew.Clearance(c, p) < BODY);
            // Up against something already: any way out of it will do.
            if (off && V8.Hypot(at.x - start.x, at.z - start.z) > 0.6) return double.PositiveInfinity;
            var flat = CotStuck(world, bodies, at);
            if (flat <= TOUCH) return off ? 0.5 : 0;
            var up = CotStuck(world, bodies, at, EmsCrew.UPRIGHT);
            return (off ? 0.5 : 0) + STANDING + (up > TOUCH ? up * DEEP : 0);
        }

        /// <summary>How far the stretcher is in something with its medic at `at` (m).</summary>
        internal static double CotStuck(World world, List<XZ> bodies, CotSpot at, double tilt = 0)
        {
            var g = EmsCrew.Ahead(new Vec3 { x = at.x, y = 0, z = at.z }, at.yaw, EmsCrew.CotReach(tilt));
            return Math.Max(
                Math.Max(EmsCrew.CotIn(world, g, at.yaw, tilt), OverThem(bodies, g, at.yaw, tilt)),
                CotAcross(world, g, at.yaw, tilt) ? ACROSS : 0
            );
        }

        /// <summary>What a metre with it stood on end costs, on top of the metre: a longer way round is better, if there is one.</summary>
        internal const double STANDING = 2.5;

        /// <summary>How long it takes to stand it up (s), how far ahead they see that it has to be (m), and how long it stays up after.</summary>
        internal const double TILT_S = 0.8;

        internal const double SEE = 0.9;

        internal const double STAY_S = 0.5;

        /// <summary>
        /// Stands the stretcher up in time for a corner it won't get round flat, and lets it down after. `was`: where its
        /// medic stood before this tick; they wait there while it isn't up yet.
        /// </summary>
        /// <summary>Once a visit, with somebody strapped to it.</summary>
        public const string STAND_UP_LINE = "Stand 'em up. We'll go round.";

        public static void StandUp(World world, Medic m, IStandUpWas was)
        {
            var g = world.ems.gurney;
            var here = new CotSpot { x = m.pos.x, z = m.pos.z, yaw = m.yaw };
            var phase = world.ems.phase;
            // Flat for the lift, and for the ambulance.
            var no = g.up > 0 || phase == "load" || phase == "board" || !Js.Truthy(g.tilt) && !world.ems.grip;
            double Flat(CotSpot at) => CotStuck(world, new List<XZ>(), at);
            // Let go of, it stays where it is, however far off its medic gets.
            var now = no ? 0 : world.ems.grip ? Flat(here) : EmsCrew.CotIn(world, g.pos, g.yaw);
            var want = now > TOUCH;
            if (!no && !want && world.ems.grip)
            {
                var left = SEE;
                var a = here;
                foreach (var b in m.cot?.way != null && m.cot.goal == m.goal ? m.cot.way : new List<CotSpot>())
                {
                    var d = Math.Max(
                        V8.Hypot(b.x - a.x, b.z - a.z),
                        Math.Abs(SharedMath.WrapAngle(b.yaw - a.yaw)) * 0.5
                    );
                    for (double k = 0.2; k < d + 0.2
                    && !want
                    && left > 0; k += 0.2, left -= 0.2)
                        want = Flat(Between(a, b, Math.Min(1, k / Math.Max(d, 0.001)))) > TOUCH;
                    if (want || left <= 0) break;
                    a = b;
                }
            }
            if (want) g.stay = world.t + STAY_S;
            var up = want || !no && world.t < (g.stay ?? 0);
            var tilt = Math.Max(
                0,
                Math.Min(EmsCrew.UPRIGHT, (g.tilt ?? 0) + (up ? 1 : -1) * EmsCrew.UPRIGHT * Types.DT / TILT_S)
            );
            if (Js.Truthy(tilt)) g.tilt = tilt;
            else g.tilt = null;
            if (now > TOUCH
                && tilt < EmsCrew.UPRIGHT * 0.9
                && now > Flat(new CotSpot { x = was.pos.x, z = was.pos.z, yaw = was.yaw }) + 0.002)
            {
                m.pos.Assign(was.pos);
                m.yaw = was.yaw;
            }
        }

        /// <summary>The spot `far` metres along the way on foot, or the end of it.</summary>
        internal static AlongResult Along(List<Vec3> way, double far)
        {
            var left = far;
            for (int i = 0; i + 1 < way.Count; i++)
            {
                var a = way[i];
                var b = way[i + 1];
                var d = V8.Hypot(b.x - a.x, b.z - a.z);
                if (d > left && d > 0)
                    return new AlongResult {
                        at = new Vec3 { x = a.x + (b.x - a.x) * left / d, y = 0, z = a.z + (b.z - a.z) * left / d },
                        part = true,
                    };
                left -= d;
            }
            return new AlongResult { at = way.FromEnd(1), part = false };
        }

        /// <summary>
        /// How far it is on foot to `to` from everywhere up to `most` metres from it, by square (see `cotWay`). In plain rows of numbers, every
        /// square looked at once, and only as far out as somebody asks: all of it at once stopped the game for 20 ms.
        /// </summary>
        internal sealed class Distances
        {
            private readonly World world;

            private readonly double x0, z0, most;

            /// <summary>The corner of the rows, and how many squares a side.</summary>
            private readonly int i0, j0, side;

            private readonly double[] far;

            /// <summary>1: free to stand on, 2: not, 4: nothing nearer will come.</summary>
            private readonly byte[] kind;

            private readonly Heap open = new Heap();

            private readonly List<(Vehicle car, double s, double c, XZ half)> cars = new List<(Vehicle car, double s, double c, XZ half)>();

            private bool done;

            public Distances(World world, Vec3 to, double x0, double z0, double i, double j, double most)
            {
                (this.world, this.x0, this.z0, this.most) = (world, x0, z0, most);
                var reach = (int)Math.Ceiling(most / CELL) + 3;
                (i0, j0, side) = ((int)i - reach, (int)j - reach, reach * 2 + 1);
                far = new double[side * side];
                Array.Fill(far, double.PositiveInfinity);
                kind = new byte[side * side];
                foreach (var c in world.cars)
                    if (V8.Hypot(c.pos.x - to.x, c.pos.z - to.z) < most + 6)
                        cars.Add((c, V8.Sin(c.yaw), V8.Cos(c.yaw), c.half ?? VehicleRules.CAR_HALF));
                var first = reach * side + reach;
                far[first] = 0;
                open.Push(first, 0);
            }

            /// <summary>Null: not within reach.</summary>
            public double? At(double i, double j)
            {
                var (a, b) = (i - i0, j - j0);
                if (a < 0 || b < 0 || a >= side || b >= side) return null;
                var k = (int)a * side + (int)b;
                while (!done && (kind[k] & 4) == 0)
                {
                    // (Where nobody can stand it never comes, but for the goal itself.)
                    if (far[k] == double.PositiveInfinity && !Free(k)) return null;
                    Further();
                }
                return far[k] == double.PositiveInfinity ? (double?)null : far[k];
            }

            private bool Free(int k)
            {
                if ((kind[k] & 3) != 0) return (kind[k] & 1) != 0;
                var p = new Vec3 { x = x0 + (k / side + i0) * CELL, y = 0, z = z0 + (k % side + j0) * CELL };
                var free = EmsCrew.Standable(world, p);
                for (int n = 0; free && n < cars.Count; n++)
                {
                    var (car, s, c, half) = cars[n];
                    var dx = p.x - car.pos.x;
                    var dz = p.z - car.pos.z;
                    free = !(Math.Max(Math.Abs(dx * c - dz * s) - half.x, Math.Abs(dx * s + dz * c) - half.z) < BODY);
                }
                kind[k] |= (byte)(free ? 1 : 2);
                return free;
            }

            /// <summary>One more square that is as near as it gets.</summary>
            private void Further()
            {
                while (open.size > 0)
                {
                    var k = (int)open.Pop();
                    if ((kind[k] & 4) != 0) continue;
                    kind[k] |= 4;
                    var d = far[k];
                    if (d > most) break;
                    for (int di = -1; di <= 1; di++)
                    {
                        for (int dj = -1; dj <= 1; dj++)
                        {
                            var q = k + di * side + dj;
                            var n = d + V8.Hypot(di, dj) * CELL;
                            if ((kind[q] & 4) != 0 || n >= far[q] || !Free(q)) continue;
                            far[q] = n;
                            open.Push(q, n);
                        }
                    }
                    return;
                }
                done = true;
            }
        }

        /// <summary>
        /// The way from here to `end` (facing `endFace` there, if that matters), or the first `part` of a long one.
        /// As near as it gets on the way to a patient, and otherwise null, when it can't find one. `onFoot`: the way there for the medic alone.
        /// </summary>
        public static CotWayResult CotWay(World world, CotSpot from, List<Vec3> onFoot, Vec3 end, double? endFace)
        {
            // Not even on foot.
            if (Nav.FindPath(world.level, new Vec3 { x = from.x, y = 0, z = from.z }, end) == null) return null;
            var bodies = LyingAbout(world);
            var start = new Vec3 { x = from.x, y = 0, z = from.z };
            // On the same squares as the way on foot, and square to the walls: a doorway leaves a hand's width.
            var minX = world.level.bounds.minX;
            var minZ = world.level.bounds.minZ;
            double Line(double v, double min) => min + (Math.Floor((v - min) / CELL) + 0.5) * CELL;
            var x0 = Line(from.x, minX);
            var z0 = Line(from.z, minZ);
            var h0 = (Js.Round(from.yaw / TURN) + TURNS) % TURNS;
            CotSpot Spot(double i, double j, double h) =>
                new CotSpot { x = x0 + i * CELL, z = z0 + j * CELL, yaw = SharedMath.WrapAngle(h * TURN) };
            double W = 1024;
            var foot = new List<Vec3> { start, Js.Spread(onFoot), end };
            // Nearly there already: all of it.
            var part = Along(foot, PIECE * 1.5).part;
            var to = part ? Along(foot, PIECE).at : end;
            var face = part ? (double?)null : endFace;
            var goal = new List<double> {
                Js.Round((Line(to.x, minX) - x0) / CELL),
                Js.Round((Line(to.z, minZ) - z0) / CELL),
            };
            var far = new Distances(world, to, x0, z0, goal[0], goal[1], PIECE * 1.5 + 5);
            double Left(double i, double j) => far.At(i, j) ?? PIECE * 3;
            double Key(double i, double j, double h) => ((i + W / 2) * W + (j + W / 2)) * TURNS + h;
            var cost = new JsMap<double, double?>();
            double At(double k, CotSpot s)
            {
                var c = cost.Get(k);
                if (c == null) cost.Set(k, c = CostOf(world, bodies, start, s));
                return c.Value;
            }
            var g = new JsMap<double, double?>();
            var came = new JsMap<double, double?>();
            var shut = new JsSet<double>();
            var open = new Heap();
            double TurnsTo(double yaw) => face == null ? 0 : Math.Abs(SharedMath.WrapAngle(face.Value - yaw));
            double Guess(double i, double j, CotSpot s)
            {
                var d = Left(i, j);
                return d * 1.5 + (d < 3 && !part ? TurnsTo(s.yaw) * 0.6 : 0);
            }
            var first = Key(0, 0, h0);
            g.Set(first, 0);
            open.Push(first, Guess(0, 0, from));
            List<double> Unkey(double k)
            {
                var h = k % TURNS;
                var ij = (k - h) / TURNS;
                var j = ij % W;
                return new List<double> { (ij - j) / W - W / 2, j - W / 2, h };
            }
            var near = new Near { k = first, d = Left(0, 0) };
            List<CotSpot> Back(double k)
            {
                var way = new List<CotSpot>();
                for (double? q = k; q != null; q = came.Get(q.Value))
                    way.Add(Spot(Js.Let(Unkey(q.Value), out var t1)[0], t1[1], t1[2]));
                way.Reversed();
                way.Put(0, new CotSpot(from));
                return way;
            }
            for (int n = 0; n < MOST
            && Js.Truthy(open.size); )
            {
                var k = open.Pop();
                if (shut.Has(k)) continue;
                shut.Add(k);
                n++;
                var part2 = Unkey(k);
                var i = part2[0];
                var j = part2[1];
                var h = part2[2];
                var s = Spot(i, j, h);
                var there = part
                    ? Left(i, j) < 0.6
                    && At(k, s) < 0.8
                    : V8.Hypot(s.x - end.x, s.z - end.z) < 0.2
                    && TurnsTo(s.yaw) <= TURN * 0.51;
                if (there)
                {
                    var way = Back(k);
                    if (!part) way.Add(new CotSpot { x = end.x, z = end.z, yaw = face ?? s.yaw });
                    return new CotWayResult { way = Smooth(world, bodies, start, way), part = part };
                }
                if (Left(i, j) < near.d - 0.1 && !Js.Truthy(At(k, s))) near = new Near { k = k, d = Left(i, j) };
                var here = g.Get(k).Value;
                void Go(double ni, double nj, double nh, double step)
                {
                    if (Math.Abs(ni) >= W / 2 - 1 || Math.Abs(nj) >= W / 2 - 1) return;
                    var q = Key(ni, nj, nh);
                    if (shut.Has(q)) return;
                    var to1 = Spot(ni, nj, nh);
                    var extra = At(q, to1);
                    if (extra == double.PositiveInfinity) return;
                    var d = here + step + extra * Math.Max(step, 0.2);
                    if (d >= (g.Get(q) ?? double.PositiveInfinity)) return;
                    g.Set(q, d);
                    came.Set(q, k);
                    open.Push(q, d + Guess(ni, nj, to1));
                }
                foreach (var turn in new List<double> { 1, TURNS - 1 }) Go(i, j, (h + turn) % TURNS, 0.3);
                for (int di = -1; di <= 1; di++)
                {
                    for (int dj = -1; dj <= 1; dj++)
                    {
                        if (di == 0 && dj == 0) continue;
                        var ahead = V8.Cos(V8.Atan2(di, dj) - s.yaw);
                        // Straight on is easy, backwards is slower, and sideways is awkward.
                        // (More than it is worth to turn round first: they pulled him 24 m down an open road, walking backwards.)
                        var hard = ahead > 0.9 ? 1 : ahead > 0.6 ? 1.4 : ahead < -0.9 ? 2.8 : 3.4;
                        Go(i + di, j + dj, h, V8.Hypot(di, dj) * CELL * hard);
                    }
                }
            }
            // On the way to them it goes as far as it fits, and they are carried the rest.
            if (world.ems?.phase != "approach" || near.d > 5) return null;
            return new CotWayResult { way = Smooth(world, bodies, start, Back(near.k)), part = false };
        }

        internal static CotSpot Between(CotSpot a, CotSpot b, double t) =>
            new CotSpot {
                x = a.x + (b.x - a.x) * t,
                z = a.z + (b.z - a.z) * t,
                yaw = SharedMath.WrapAngle(a.yaw + SharedMath.WrapAngle(b.yaw - a.yaw) * t),
            };

        /// <summary>One flowing move instead of a step, a turn, a step: as many of them at a time as there is room for.</summary>
        internal static List<CotSpot> Smooth(World world, List<XZ> bodies, Vec3 start, List<CotSpot> way)
        {
            var costs = way.ConvertAll(s => CostOf(world, bodies, start, s));
            var @out = new List<CotSpot>();
            for (double i = 0; i < way.Count - 1; )
            {
                var to = i + 1;
                for (double j = Math.Min(way.Count - 1, i + 14); j > i + 1; j--)
                {
                    var a = way[(int)i];
                    var b = way[(int)j];
                    var far = V8.Hypot(b.x - a.x, b.z - a.z);
                    if (Math.Abs(SharedMath.WrapAngle(b.yaw - a.yaw)) > 1.3) continue;
                    var most = Js.Max(costs.Slice(i, j + 1)) + 0.001;
                    var n = Math.Ceiling(far / 0.15 + Math.Abs(SharedMath.WrapAngle(b.yaw - a.yaw)) / 0.15);
                    var ok = true;
                    for (int k = 1; ok && k < n; k++) ok = CostOf(world, bodies, start, Between(a, b, k / n)) <= most;
                    if (!ok) continue;
                    to = j;
                    break;
                }
                @out.Add(way[(int)to]);
                i = to;
            }
            return @out;
        }

        /// <summary>One tick along that way: position and heading get to each spot together. True once at the end of it.</summary>
        public static bool PushAlong(Medic m, List<CotSpot> way)
        {
            var left = Types.DT;
            while (left > 1e-6
            && way.Count != 0)
            {
                var to = way[0];
                var far = V8.Hypot(to.x - m.pos.x, to.z - m.pos.z);
                var turn = SharedMath.WrapAngle(to.yaw - m.yaw);
                var need = Math.Max(far / PUSH, Math.Abs(turn) / SWING);
                var t = need > left ? left / need : 1;
                m.pos.x += (to.x - m.pos.x) * t;
                m.pos.z += (to.z - m.pos.z) * t;
                m.yaw = SharedMath.WrapAngle(m.yaw + turn * t);
                left -= need;
                if (t == 1) way.Shift();
            }
            return way.Count == 0;
        }
    }
}
