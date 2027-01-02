// From packages/sim/src/emsCrew.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Medic
    {
        public Vec3 pos;
        public double yaw;
        public List<double> pose;
        public List<double> blend;
        public List<Vec3> path;
        /// <summary>Where that path was planned to, and when.</summary>
        public MedicGoal goal;
        /// <summary>Heading to turn to once there (null: keep facing the way they walked).</summary>
        public double? face;
        public string act;
        /// <summary>When they started doing it.</summary>
        public double since;
        /// <summary>What they still have to do for this patient, in order (see `emsCare.ts`).</summary>
        public List<Step> todo;
        /// <summary>Part way through the first of them.</summary>
        public bool? busy;
        public double runPhase;
        /// <summary>Has the jump bag.</summary>
        public bool? bag;
        /// <summary>Metres off the ground: climbing into the ambulance, or sat in it.</summary>
        public double? up;
        /// <summary>Where they were as they began to climb in.</summary>
        public Spot climbFrom;
        /// <summary>Sat in the ambulance: where, in its own frame. Out of reach, and nothing hits them.</summary>
        public MedicSeat seat;
        /// <summary>Where they step down to, getting out.</summary>
        public MedicOut @out;
        /// <summary>On the way into or out of that seat: where from, and since when.</summary>
        public MedicHop hop;
        /// <summary>Busy with a door of it: which side's (0: the back), on the way in or out, since when, and sat down since when.</summary>
        public MedicDoor door;
        /// <summary>The way with the stretcher in front of them (cotPath.ts), for which `goal` and which look at it; null: none found.</summary>
        public MedicCot cot;
        /// <summary>Pushing the stretcher up against something: for how long by now (s), and until when they lift it through.</summary>
        public MedicJam jam;
        /// <summary>Where the one pushing was last getting anywhere, since when, and until when they just go.</summary>
        public MedicSlow slow;
        /// <summary>Lifting it over a rail: to here.</summary>
        public Vec3 over;
        /// <summary>Where they were the step before, and when: how fast and which way they really got anywhere.</summary>
        public Vec3 before;
        public double beforeAt;
        /// <summary>That, in metres a second.</summary>
        public double going;
        /// <summary>Beside the stretcher: which of the spots there, and since when.</summary>
        public double? beside;
        public double besideAt;
        /// <summary>Gone for good (off with the ambulance, or out the way they came).</summary>
        public bool gone;
        /// <summary>Shot (friendly fire): lies where he fell, and the crew stops work.</summary>
        public bool? down;
    }

    public sealed partial class MedicGoal
    {
        public Vec3 to;
        public double at;
        public MedicGoalMoved moved;
    }

    public sealed partial class MedicGoalMoved
    {
        public double x;
        public double z;
        public double t;
        public double? stuck;
    }

    public sealed partial class MedicSeat
    {
        public double turn;
    }

    public sealed partial class MedicOut
    {
        public Vec3 pos;
        public double yaw;
        public Vec3 land;
    }

    public sealed partial class MedicHop
    {
        public Vec3 pos;
        public double yaw;
        public double up;
        public double at;
    }

    public sealed partial class MedicDoor
    {
        public double side;
        public string way;
        public double at;
        public double? sat;
    }

    public sealed partial class MedicCot
    {
        public MedicGoal goal;
        public double look;
        public double until;
        public List<CotSpot> way;
        public bool part;
    }

    public sealed partial class MedicJam
    {
        public double s;
        public double free;
        public double n;
    }

    public sealed partial class MedicSlow
    {
        public double x;
        public double z;
        public double t;
        public double go;
    }

    public sealed partial class InGurneyG
    {
        public Vec3 pos;
        public double yaw;
        public double? tilt;
    }

    public static class EmsCrew
    {
        /// <summary>The ambulance crew on foot (see `ems.ts`): walking round walls and parked cars, and their poses and lines.</summary>
        /// <summary>How far ahead of the medic pushing it the gurney's middle is.</summary>
        public const double GURNEY_REACH = 1.4;

        /// <summary>Half the gurney's width and length.</summary>
        public static readonly XZ GURNEY_HALF = new XZ { x = 0.33, z = 0.95 };

        /// <summary>
        /// Where all of it does not fit flat, it is stood on its foot end, patient and all, and walked round the corner
        /// (Eric, Dec 25: "nobody walks through things"). How far over (radians), and how much floor it then takes:
        /// half its length, and how far its middle is from whoever pushes it.
        /// </summary>
        public const double UPRIGHT = 1.2;

        public static double CotHalf(double tilt = 0) =>
            tilt == 0 ? GURNEY_HALF.z : GURNEY_HALF.z * V8.Cos(tilt) + 0.22 * V8.Sin(tilt);

        /// <summary>How far it is raised then (m), so that it stands on its foot wheels and its push bar clears the floor.</summary>
        public static double CotLift(double deck, double tilt = 0) =>
            Js.Truthy(tilt) ? Math.Max(0.72 * V8.Sin(tilt), V8.Sin(tilt) - (deck + 0.1) * V8.Cos(tilt) + 0.02) : 0;

        public static double CotReach(double tilt = 0) =>
            tilt == 0 ? 0.45 + CotHalf() : 0.45 + 0.05 * V8.Sin(tilt) + CotHalf(tilt);

        /// <summary>Brisk: playtest said the crew felt slow, and an emergency should feel urgent.</summary>
        internal const double WALK = 3.1;

        internal const double PUSH = 2.6;

        public const double RADIUS = 0.3;

        public static Medic NewMedic(Vec3 pos, double yaw)
        {
            return new Medic {
                pos = new Vec3(pos) { y = 0 },
                yaw = yaw,
                pose = SkeletonRules.POSES["idle"].Slice(),
                blend = SkeletonRules.POSES["idle"].Slice(),
                path = new List<Vec3>(),
                face = null,
                act = "stand",
                since = 0,
                todo = new List<Step>(),
                runPhase = 0,
                gone = false,
            };
        }

        /// <summary>Starts doing it (unless they already are).</summary>
        public static void Doing(World world, Medic m, string act)
        {
            if (m.act == act) return;
            m.act = act;
            m.since = world.t;
        }

        public static double Towards(Vec3 from, Vec3 to) => V8.Atan2(to.x - from.x, to.z - from.z);

        public static Vec3 Ahead(Vec3 p, double yaw, double d) =>
            new Vec3 { x = p.x + V8.Sin(yaw) * d, y = 0, z = p.z + V8.Cos(yaw) * d };

        /// <summary>`d` metres to the right of someone at `p` facing `yaw`.</summary>
        public static Vec3 SideStep(Vec3 p, double yaw, double d) => Ahead(p, yaw - Math.PI / 2, d);

        public static bool Standable(World world, Vec3 p) => Nav.Walkable(world.level, p, p);

        /// <summary>
        /// Walks a medic to `to` (round walls and parked cars), to face `face` once there. True once they are, or
        /// once it has taken longer than `limit`: something is in the way, and they work from where they are.
        /// </summary>
        public static bool GoTo(World world, Medic m, Vec3 to, double? face, double limit = 25)
        {
            m.face = face;
            if (m.goal == null || V8.Hypot(m.goal.to.x - to.x, m.goal.to.z - to.z) > 0.35)
            {
                // Keeping up with something that moves is still the same walk: with a fresh start every step they never noticed
                // that they were caught on a door, and stood there while the stretcher drove off.
                var same = m.goal != null
                && m.path.Count != 0 ? V8.Hypot(m.goal.to.x - to.x, m.goal.to.z - to.z) < 0.8 : (bool?)null;
                var moved = same == true ? m.goal.moved : new MedicGoalMoved { x = m.pos.x, z = m.pos.z, t = world.t };
                m.goal = new MedicGoal { to = new Vec3(to), at = world.t, moved = moved };
                m.path = EmsBeside.RoundPeople(world, m.pos, WayTo(world, m.pos, to));
            }
            if (m.path.Count == 0) return true;
            var was = m.goal.moved;
            if (V8.Hypot(m.pos.x - was.x, m.pos.z - was.z) > 0.4)
                m.goal.moved = new MedicGoalMoved { x = m.pos.x, z = m.pos.z, t = world.t };
            // (The first look comes quickly: nobody runs on against a door or somebody's back for a second and more.)
            else if (world.t - was.t > (m.cot?.way != null && m.cot.goal == m.goal ? 2.6 : was.stuck == null ? 0.5 : 1.2))
            {
                // Getting nowhere: another look at the way from here, and that is near enough if it is only a step off.
                // Three looks and still no way through: they make do from here.
                was.stuck = (was.stuck ?? 0) + 1;
                // (With the other one at work right there, or the stretcher, in the only way through, there is no use in more
                // looks: they jostled for five seconds.)
                var e = world.ems;
                var partner = m.act != "push" && e != null && (e.gurney.visible && CotDepth(m.pos, e.gurney) > -0.1
                || e.medics.Exists(o => o != m && o.path.Count == 0 && o.act != "walk" && o.act != "stand" && SharedMath.Dist2d(o.pos, m.pos) < 1.3));
                if (V8.Hypot(m.pos.x - to.x, m.pos.z - to.z) < 1 || was.stuck.Value > (partner ? 1 : 3)) m.path = new List<Vec3>();
                else m.path = EmsBeside.RoundPeople(world, m.pos, WayTo(world, m.pos, to));
                was.t = world.t;
            }
            if (world.t - m.goal.at < limit) return false;
            m.path = new List<Vec3>();
            return true;
        }

        /// <summary>The way on foot from one spot to another, round walls and parked cars.</summary>
        public static List<Vec3> WayTo(World world, Vec3 from, Vec3 to) =>
            AroundCars(world, from, Nav.FindPath(world.level, from, to) ?? new List<Vec3> { new Vec3(to) });

        /// <summary>A car's frame: x to its left, z forward.</summary>
        public static XZ ToLocal(Vehicle car, Vec3 p)
        {
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            var dx = p.x - car.pos.x;
            var dz = p.z - car.pos.z;
            return new XZ { x = dx * c - dz * s, z = dx * s + dz * c };
        }

        /// <summary>How far outside the car a spot is (m): negative inside it.</summary>
        public static double Clearance(Vehicle car, Vec3 p)
        {
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            var dx = p.x - car.pos.x;
            var dz = p.z - car.pos.z;
            var half = car.half ?? VehicleRules.CAR_HALF;
            return Math.Max(Math.Abs(dx * c - dz * s) - half.x, Math.Abs(dx * s + dz * c) - half.z);
        }

        /// <summary>The ground segment a-b passes through the car, with a little room to spare unless it starts or ends that close.</summary>
        public static bool Crosses(Vehicle car, Vec3 a, Vec3 b)
        {
            var la = ToLocal(car, a);
            var lb = ToLocal(car, b);
            var half = car.half ?? VehicleRules.CAR_HALF;
            var pad = Math.Max(0, Math.Min(Math.Min(0.4, Clearance(car, a) - 0.02), Clearance(car, b) - 0.02));
            var hx = half.x + pad;
            var hz = half.z + pad;
            double t0 = 0;
            double t1 = 1;
            foreach (var item in new List<List<double>> {
                new List<double> { la.x, lb.x, hx },
                new List<double> { la.z, lb.z, hz },
            })
            {
                var p = item[0];
                var q = item[1];
                var h = item[2];
                var d = q - p;
                if (Math.Abs(d) < 1e-9)
                {
                    if (Math.Abs(p) > h) return false;
                    continue;
                }
                var u0 = (-h - p) / d;
                var u1 = (h - p) / d;
                if (u0 > u1) (u0, u1) = (u1, u0);
                t0 = Math.Max(t0, u0);
                t1 = Math.Min(t1, u1);
                if (t0 > t1) return false;
            }
            return true;
        }

        /// <summary>The shortest way round one car from `a` to `b`: the corners to turn at.</summary>
        internal static List<Vec3> RoundIt(World world, Vehicle car, Vec3 a, Vec3 b)
        {
            var half = car.half ?? VehicleRules.CAR_HALF;
            var hx = half.x + 0.75;
            var hz = half.z + 0.75;
            var corners = new List<List<double>> {
                new List<double> { hx, hz },
                new List<double> { hx, -hz },
                new List<double> { -hx, -hz },
                new List<double> { -hx, hz },
            }.ConvertAll(
                pair =>
                {
                    var x = pair.At(0);
                    var z = pair.At(1);
                    return VehicleRules.CarPoint(car, new XZ { x = x.Value, z = z.Value });
                }
            );
            var best = new List<Vec3>();
            var bestD = double.PositiveInfinity;
            for (int i = 0; i < 4; i++)
            {
                foreach (var dir in new List<double> { 1, 3 })
                {
                    var way = new List<Vec3>();
                    double d = 0;
                    var from = a;
                    if (Crosses(car, a, corners[i])) break;
                    for (int n = 0; n < 4; n++)
                    {
                        var k = (i + n * dir) % 4;
                        way.Add(corners[(int)k]);
                        // One that is up against a wall will do if there is no other way.
                        d += V8.Hypot(corners[(int)k].x - from.x, corners[(int)k].z - from.z);
                        if (!Nav.Walkable(world.level, from, corners[(int)k])) d += 50;
                        from = corners[(int)k];
                        if (Crosses(car, from, b)) continue;
                        d += V8.Hypot(b.x - from.x, b.z - from.z) + (Nav.Walkable(world.level, from, b) ? 0 : 20);
                        if (d < bestD)
                        {
                            bestD = d;
                            best = way;
                        }
                        break;
                    }
                }
            }
            return best;
        }

        /// <summary>Adds corners to a walking path so it goes round parked cars instead of through them.</summary>
        internal static List<Vec3> AroundCars(World world, Vec3 from, List<Vec3> path)
        {
            var @out = new List<Vec3>();
            var todo = path.ConvertAll(p => new Vec3(p));
            var a = from;
            // Right up against one already (just out of its door): a step clear of it first.
            var by = world.cars.Find(c => Clearance(c, a) < 0.05);
            if (by != null)
            {
                var l = ToLocal(by, a);
                var half = by.half ?? VehicleRules.CAR_HALF;
                a = half.x - Math.Abs(l.x) < half.z - Math.Abs(l.z)
                    ? VehicleRules.CarPoint(by, new XZ { x = Js.Sign(Js.Or(l.x, 1)) * (half.x + 0.5), z = l.z })
                    : VehicleRules.CarPoint(by, new XZ { x = l.x, z = Js.Sign(Js.Or(l.z, 1)) * (half.z + 0.5) });
                @out.Add(a);
            }
            for (int guard = 0; todo.Count != 0
            && guard < 24; guard++)
            {
                var b = todo[0];
                var car = world.cars.Find(c => Crosses(c, a, b));
                if (car == null)
                {
                    @out.Add(b);
                    a = b;
                    todo.Shift();
                    continue;
                }
                var way = RoundIt(world, car, a, b);
                if (way.Count == 0)
                {
                    // Nowhere to go but through: whatever they are after is inside it.
                    @out.Add(b);
                    a = b;
                    todo.Shift();
                    continue;
                }
                @out.Add(way[0]);
                a = way[0];
                todo.InsertRange(0, new List<Vec3> { Js.Spread(way.Slice(1)) });
                // From the last corner on, round whatever else is in the way.
                var last = way.FromEnd(1);
                if (!Nav.Walkable(world.level, last, b))
                {
                    var on = Nav.FindPath(world.level, last, b);
                    if (on != null && on.Count > 1)
                        todo.Splice(way.Count - 1, 0, new List<Vec3> { Js.Spread(on.Slice(0, -1)) });
                }
            }
            return @out.Concat(todo);
        }

        /// <summary>How far in the space of the stretcher somebody is (m, with a little room round it): 0 or less is clear of it.</summary>
        public static double CotDepth(Vec3 p, IInGurneyG g)
        {
            var s = V8.Sin(g.yaw);
            var c = V8.Cos(g.yaw);
            var dx = p.x - g.pos.x;
            var dz = p.z - g.pos.z;
            return Math.Min(
                GURNEY_HALF.x + 0.1 - Math.Abs(dx * c - dz * s),
                CotHalf(g.tilt ?? 0) + 0.05 - Math.Abs(dx * s + dz * c)
            );
        }

        /// <summary>How far a spot has to move to be next to the stretcher instead of in it.</summary>
        public static XZ BesideCot(Vec3 p, IInGurneyG g)
        {
            if (CotDepth(p, g) <= 0) return new XZ { x = 0, z = 0 };
            var s = V8.Sin(g.yaw);
            var c = V8.Cos(g.yaw);
            var across = (p.x - g.pos.x) * c - (p.z - g.pos.z) * s;
            var by = Js.Sign(Js.Or(across, 1)) * (GURNEY_HALF.x + 0.12) - across;
            return new XZ { x = by * c, z = -by * s };
        }

        /// <summary>In the space of the stretcher itself, or about to be.</summary>
        public static bool InGurney(Vec3 p, IInGurneyG g) => CotDepth(p, g) > 0;

        /// <summary>On his way past somebody: `p` moves out of `o`, a little sideways, slower than anybody walks.</summary>
        public static void StepRound(World world, Vec3 p, Vec3 o, double room)
        {
            var dx = p.x - o.x;
            var dz = p.z - o.z;
            var d = V8.Hypot(dx, dz);
            if (d >= room) return;
            var k = Math.Min(room - d, 1.8 * Types.DT);
            var part1 = d > 0.01 ? new List<object> { dx / d, dz / d } : new List<object> { 1d, 0d };
            var ux = part1[0];
            var uz = part1[1];
            foreach (var item in new List<List<double>> {
                new List<double> { (double)ux - (double)uz * 0.6, (double)uz + (double)ux * 0.6 },
                new List<double> { (double)ux + (double)uz * 0.6, (double)uz - (double)ux * 0.6 },
            })
            {
                var x = item[0];
                var z = item[1];
                var to = new Vec3 { x = p.x + x * k, y = p.y, z = p.z + z * k };
                if (world.cars.Exists(c => Clearance(c, to) < RADIUS - 0.05)) continue;
                if (!Standable(world, to))
                {
                    // Close by a wall already: as long as they stay out of it.
                    if (Standable(world, p)) continue;
                    var @out = new Vec3(to);
                    Player.Collide(
                        @out,
                        RADIUS,
                        ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, to.x, to.z, RADIUS),
                        world.level.bounds
                    );
                    if (V8.Hypot(@out.x - to.x, @out.z - to.z) > 0.01) continue;
                }
                p.x = to.x;
                p.z = to.z;
                return;
            }
        }

        /// <summary>The outline of the stretcher, and the middle of it: [across, along].</summary>
        internal static readonly List<List<double>> COT = new List<double> {
            -1,
            -0.5,
            0,
            0.5,
            1,
        }.FlatMap(
            z => new List<double> { -1, 0, 1 }.ConvertAll(
                x => new List<double> { x * GURNEY_HALF.x, z * GURNEY_HALF.z }
            )
        );

        /// <summary>
        /// How far the stretcher would be into a wall, the furniture or a car (m), and the way out of it, by the spot
        /// on it that is in deepest. 0: it is clear.
        /// </summary>
        internal static VehicleDents CotHit(World world, Vec3 g, double yaw, double tilt = 0)
        {
            var hit = new VehicleDents { deep = 0, x = 0, z = 0 };
            // As far out as any spot on it gets, with a little over: what is further off can't touch it.
            var most = GURNEY_HALF.x + CotHalf(tilt) + 0.01;
            List<IAabb> near = null;
            var all = ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, g.x, g.z, 1.1);
            for (int i = 0; i < all.Count; i++)
            {
                var b = all[i];
                if (b.minX < g.x + most && b.maxX > g.x - most && b.minZ < g.z + most && b.maxZ > g.z - most)
                    (near ??= new List<IAabb>()).Add(b);
            }
            List<Vehicle> cars = null;
            for (int i = 0; i < world.cars.Count; i++)
                if (Clearance(world.cars[i], g) < 1.1) (cars ??= new List<Vehicle>()).Add(world.cars[i]);
            if (near == null && cars == null) return hit;
            near ??= new List<IAabb>();
            cars ??= new List<Vehicle>();
            var s = V8.Sin(yaw);
            var c = V8.Cos(yaw);
            void Take(double deep, double x, double z)
            {
                if (deep > hit.deep)
                {
                    hit.deep = deep;
                    hit.x = x;
                    hit.z = z;
                }
            }
            var k = CotHalf(tilt) / GURNEY_HALF.z;
            foreach (var item in COT.Each())
            {
                var u = item[0];
                var w = item[1];
                var v = w * k;
                var p = new Vec3 { x = g.x + u * c + v * s, y = 0, z = g.z - u * s + v * c };
                foreach (var b in near.Each())
                {
                    var l = p.x - b.minX;
                    var r = b.maxX - p.x;
                    var k1 = p.z - b.minZ;
                    var f = b.maxZ - p.z;
                    var least = Math.Min(Math.Min(Math.Min(l, r), k1), f);
                    if (least <= 0) continue;
                    // Out of it towards the middle of the stretcher, or a thin wall would push it on through.
                    var wide = b.maxX - b.minX > b.maxZ - b.minZ;
                    if (wide && (g.z < b.minZ || g.z > b.maxZ)) Take(g.z < b.minZ ? k1 : f, 0, g.z < b.minZ ? -1 : 1);
                    else if (!wide && (g.x < b.minX || g.x > b.maxX))
                        Take(g.x < b.minX ? l : r, g.x < b.minX ? -1 : 1, 0);
                    else if (least == l || least == r) Take(least, least == l ? -1 : 1, 0);
                    else Take(least, 0, least == k1 ? -1 : 1);
                }
                foreach (var car in cars.Each())
                {
                    var half = car.half ?? VehicleRules.CAR_HALF;
                    var q = ToLocal(car, p);
                    var ox = half.x - Math.Abs(q.x);
                    var oz = half.z - Math.Abs(q.z);
                    if (ox <= 0 || oz <= 0) continue;
                    var cs = V8.Sin(car.yaw);
                    var cc = V8.Cos(car.yaw);
                    if (ox < oz) Take(ox, Js.Sign(Js.Or(q.x, 1)) * cc, -Js.Sign(Js.Or(q.x, 1)) * cs);
                    else Take(oz, Js.Sign(Js.Or(q.z, 1)) * cs, Js.Sign(Js.Or(q.z, 1)) * cc);
                }
            }
            return hit;
        }

        public static double CotIn(World world, Vec3 g, double yaw, double tilt = 0) =>
            CotHit(world, g, yaw, tilt).deep;

        /// <summary>Not a metre further in this long (s), and for how long they then go straight on whatever is in the way.</summary>
        internal const double SLOW_S = 5;

        internal const double GO_S = 10;

        /// <summary>The highest thing (m) a stretcher is lifted over, and how fast (m/s).</summary>
        internal const double LOW = 1.3;

        internal const double HOIST = 0.8;

        /// <summary>The first free spot straight ahead on the other side of a rail or a low wall, if that is what stops them.</summary>
        internal static Vec3 OverIt(World world, Medic m)
        {
            var to = m.path.At(0) ?? m.goal?.to;
            if (to == null) return null;
            var yaw = Towards(m.pos, to);
            bool Tall(Vec3 p) =>
                StopCar.GeometryNow(world).colliders.Exists(
                    arg => arg.center.y + arg.half.y > LOW
                    && arg.center.y - arg.half.y < 1.5
                    && Math.Abs(p.x - arg.center.x) < arg.half.x + 0.1
                    && Math.Abs(p.z - arg.center.z) < arg.half.z + 0.1
                );
            for (double d = 0.2; d < 1.5; d += 0.1)
            {
                var p = Ahead(m.pos, yaw, d);
                if (Tall(p)) return null;
                if (d > 0.6 && Standable(world, p) && world.cars.TrueForAll(c => Clearance(c, p) > RADIUS)) return p;
            }
            return null;
        }

        /// <summary>
        /// Whether the one pushing has been getting nowhere: then they stop minding each other and the van, lift it
        /// over the rail if there is one, and go. On the pier they shuffled for two minutes with a man on the stretcher.
        /// </summary>
        public static bool PressOn(World world, Medic m)
        {
            if (m.over != null)
            {
                var d = V8.Hypot(m.over.x - m.pos.x, m.over.z - m.pos.z);
                var k = Math.Min(1, HOIST * Types.DT / Math.Max(d, 0.001));
                m.pos.x += (m.over.x - m.pos.x) * k;
                m.pos.z += (m.over.z - m.pos.z) * k;
                if (k < 1) return true;
                m.over = null;
                m.goal = null;
            }
            var s = m.slow;
            if (s != null && world.t < s.go) return true;
            if (s == null || Js.Truthy(s.go) || V8.Hypot(m.pos.x - s.x, m.pos.z - s.z) > 1)
                m.slow = new MedicSlow { x = m.pos.x, z = m.pos.z, t = world.t, go = 0 };
            else if (world.t - s.t > SLOW_S)
            {
                s.go = world.t + GO_S;
                m.over = OverIt(world, m);
                if (m.over == null) m.over = null;
            }
            return false;
        }

        /// <summary>How long the stretcher may be wedged before they simply lift it over whatever it is, and how long that takes (s).</summary>
        internal const double JAM_S = 1.5;

        internal const double LIFT_S = 4;

        /// <summary>How fast it is shoved clear of things (m/s).</summary>
        internal const double CLEAR = 3;

        /// <summary>
        /// Whoever pushes the stretcher takes the corners wide enough for all of it (Eric, Dec 24: it went through the
        /// side of the ambulance and the sofa): what it runs into pushes it, and them, back; and it does not swing
        /// round into anything. Wedged in a room too tight for it, they get through all the same. `was`: before this
        /// tick's step.
        /// </summary>
        public static void SteerCot(World world, Medic m, IStandUpWas was, double tilt = 0)
        {
            Vec3 Cot(double? yawGiven = null)
            {
                double yaw = yawGiven ?? m.yaw;
                return Ahead(m.pos, yaw, CotReach(tilt));
            }
            var hit = CotHit(world, Cot(), m.yaw, tilt);
            var jam = m.jam;
            if (jam != null && world.t < jam.free) return;
            if (hit.deep < 0.02)
            {
                // (Clear for a moment is not past it: they were pushed back and forth in front of it for good.)
                if (jam != null && jam.s > 0) jam.s = Math.Max(0, jam.s - Types.DT * 0.25);
                return;
            }
            var s = (jam?.s ?? 0) + Types.DT;
            var n = jam?.n ?? 0;
            // Three times as long each time: between the van and the rail of a pier they shuffled for two minutes.
            m.jam = s > JAM_S
                ? new MedicJam { s = 0, free = world.t + LIFT_S * V8.Pow(3, n), n = n + 1 }
                : new MedicJam { s = s, free = 0, n = n };
            // Not round any further, if that is what did it.
            var straight = CotHit(world, Cot(was.yaw), was.yaw, tilt);
            if (straight.deep < hit.deep - 0.005)
            {
                m.yaw = was.yaw;
                hit = straight;
            }
            var left = CLEAR * Types.DT;
            for (int k = 0; k < 3
            && hit.deep > 0.01
            && left > 0; k++)
            {
                var d = Math.Min(hit.deep, left);
                left -= d;
                var to = new Vec3 { x = m.pos.x + hit.x * d, y = m.pos.y, z = m.pos.z + hit.z * d };
                if (!Standable(world, to) || world.cars.Exists(c => Clearance(c, to) < RADIUS - 0.05)) return;
                m.pos.x = to.x;
                m.pos.z = to.z;
                hit = CotHit(world, Cot(), m.yaw, tilt);
            }
        }

        /// <summary>How fast he gets out of its way: a quick step, not a jump.</summary>
        internal const double ASIDE = 3.4;

        /// <summary>Whoever isn't pushing walks beside the gurney, never in it (Eric, Dec 23: "why is the medic in the bed").</summary>
        public static void BesideGurney(World world, Medic m, IInGurneyG g)
        {
            var s = V8.Sin(g.yaw);
            var c = V8.Cos(g.yaw);
            var dx = m.pos.x - g.pos.x;
            var dz = m.pos.z - g.pos.z;
            var side = dx * c - dz * s;
            var along = dx * s + dz * c;
            var wide = GURNEY_HALF.x + RADIUS - Math.Abs(side);
            var @long = CotHalf(g.tilt ?? 0) + RADIUS - Math.Abs(along);
            // He starts to move over a little before the front of it reaches him.
            if (wide <= 0 || @long <= (along > 0 ? -0.5 : 0)) return;
            // Out past its side; round the foot of it only when that is much nearer. The head end has the other medic.
            double @out = side < 0 ? -1 : 1;
            var ways = new List<List<double>> {
                Js.Spread(along > 0
                && @long > 0
                && @long < wide * 0.5
                    ? new List<List<double>> { new List<double> { 0, 1, @long } }
                    : new List<List<double>>()),
                new List<double> { @out, 0, wide },
                Js.Spread(@long > 0
                    ? new List<List<double>> { new List<double> { 0, along < 0 ? -1 : 1, @long } }
                    : new List<List<double>>()),
                new List<double> { -@out, 0, wide + 2 * Math.Abs(side) },
            };
            foreach (var item in ways.Each())
            {
                var x = item[0];
                var z = item[1];
                var room = item[2];
                var step = Math.Min(room, ASIDE * Types.DT);
                var ux = x * c + z * s;
                var uz = z * c - x * s;
                var to = new Vec3 { x = m.pos.x + ux * step, y = m.pos.y, z = m.pos.z + uz * step };
                if (!Standable(world, new Vec3 { x = to.x + ux * RADIUS, y = 0, z = to.z + uz * RADIUS })) continue;
                VehicleRules.CollideCars(world, to, RADIUS);
                m.pos.x = to.x;
                m.pos.z = to.z;
                return;
            }
        }

        /// <summary>How fast they turn: with a stretcher in front it swings round, it doesn't whip.</summary>
        internal const double TURN = 6, TURN_WALKING = 8;

        internal const double TURN_PUSHING = 3;

        internal const double SWING = 1.4;

        /// <summary>Along the way that all of the stretcher fits through, if there is one.</summary>
        internal static bool WithCot(World world, Medic m)
        {
            var look = m.goal?.moved.stuck ?? 0;
            if (m.goal == null) return false;
            // (None found: another look in a while, it is a lot of looking.)
            if (m.cot != null && m.cot.way == null && world.t < m.cot.until) return false;
            if (m.cot?.goal != m.goal || m.cot.look != look || m.cot.way == null)
            {
                var found = CotPath.CotWay(
                    world,
                    new CotSpot { x = m.pos.x, z = m.pos.z, yaw = m.yaw },
                    m.path,
                    m.goal.to,
                    m.face
                );
                m.cot = new MedicCot {
                    goal = m.goal,
                    look = look,
                    until = world.t + 4,
                    way = found?.way,
                    part = found?.part == true,
                };
            }
            var way = m.cot.way;
            if (way == null) return false;
            var at = new Vec3(m.pos);
            // (The doors, and a car that has moved since.)
            var done = CotPath.PushAlong(m, way);
            WalkRules.OpenDoors(world, m.pos);
            if (world.cars.Exists(c => Clearance(c, m.pos) < 0)) m.pos.Assign(at);
            m.pos.y = 0;
            if (done && m.cot.part)
            {
                m.cot = null;
                m.path = WayTo(world, m.pos, m.goal.to);
            }
            else if (done) m.path = new List<Vec3>();
            return true;
        }

        /// <summary>How fast they pick up speed, and stop again (m/s each second).</summary>
        internal const double SPEED_UP = 9, SLOW_DOWN = 16;

        /// <summary>This near a corner, on to the next one (m).</summary>
        internal const double CUT = 0.6;

        /// <summary>
        /// How fast to go this step: off from a standstill, slower while they still have to turn that way, and round a sharp
        /// corner. At full speed from the first step they went sideways out of every door and round every corner.
        /// </summary>
        static double Pace(Medic m, double now, Vec3 to)
        {
            var far = SharedMath.Dist2d(m.pos, to);
            var off = far < 0.05 ? 1 : V8.Cos(SharedMath.WrapAngle(V8.Atan2(to.x - m.pos.x, to.z - m.pos.z) - m.yaw));
            var want = WALK * Math.Max(0.25, off);
            if (far < 0.5)
            {
                var on = m.path.At(1);
                var bend = on == null ? 0 : V8.Cos(SharedMath.WrapAngle(V8.Atan2(on.x - to.x, on.z - to.z) - V8.Atan2(to.x - m.pos.x, to.z - m.pos.z)));
                want = Math.Min(want, 1.8 + (WALK - 1.8) * Math.Max(far / 0.5, Math.Max(0, bend)));
            }
            return Math.Max(0.5, Math.Min(now + SPEED_UP * Types.DT, Math.Max(now - SLOW_DOWN * Types.DT, want)));
        }

        /// <summary>Round the edge of a door that stands open across their way, not on into it. `shove`: no room to, so it gives.</summary>
        internal static Vec3 RoundLeaf(World world, Vec3 from, Vec3 to, out bool shove)
        {
            shove = false;
            var defs = world.level.doors;
            for (var i = 0; i < (defs?.Count ?? 0); i++)
            {
                var st = world.doors[i];
                if (!st.open || st.off != null || Math.Abs(st.angle) < 0.3 || Doors.DoorFar(defs[i], from, 1.4)) continue;
                var leaf = Doors.DoorSegment(defs[i], st.angle);
                var (a, b) = (leaf[0], leaf[1]);
                var l = V8.Hypot(b.x - a.x, b.z - a.z);
                if (l < 0.1) continue;
                var (ex, ez) = ((b.x - a.x) / l, (b.z - a.z) / l);
                double Along(Vec3 q) => (q.x - a.x) * ex + (q.z - a.z) * ez;
                double Off(Vec3 q) => (q.x - a.x) * ez - (q.z - a.z) * ex;
                var (n0, n1) = (Off(from), Off(to));
                if (n0 * n1 >= 0) continue;
                var through = Along(from) + (Along(to) - Along(from)) * n0 / (n0 - n1);
                if (through < 0 || through > l + RADIUS) continue;
                var by = new Vec3 { x = b.x + ex * (RADIUS + 0.15), y = from.y, z = b.z + ez * (RADIUS + 0.15) };
                // Still beside it: wide of the edge first, then across.
                if (Along(from) < l + RADIUS)
                {
                    var side = n0 < 0 ? -1 : 1;
                    by.x += ez * side * (RADIUS + 0.12);
                    by.z -= ex * side * (RADIUS + 0.12);
                }
                if (Nav.Walkable(world.level, from, by)) return by;
                shove = true;
            }
            return null;
        }

        /// <summary>`pushing`: with the gurney in front of them.</summary>
        public static void Animate(World world, Medic m, bool pushing)
        {
            var yawT = m.yaw;
            var went = m.before != null && world.t - m.beforeAt < 1.5 * Types.DT ? new XZ { x = (m.pos.x - m.before.x) / Types.DT, z = (m.pos.z - m.before.z) / Types.DT } : new XZ { x = 0, z = 0 };
            var going = V8.Hypot(went.x, went.z);
            (m.before, m.beforeAt, m.going) = (new Vec3(m.pos), world.t, going);
            if (pushing && m.path.Count != 0 && WithCot(world, m))
            {
                m.runPhase += Types.DT * 7;
                Doing(world, m, "push");
                Settle(m, EmsPose.MedicPose(m.act, world.t - m.since), 8);
                return;
            }
            if (m.path.Count != 0)
            {
                var to = m.path[0];
                // Swung round first, then pushed: nobody walks a stretcher along sideways.
                var off = pushing ? V8.Cos(SharedMath.WrapAngle(V8.Atan2(to.x - m.pos.x, to.z - m.pos.z) - m.yaw)) : 1;
                // Caught behind the leaf of an open door, he shoves it aside: the way round it is not always there.
                var barge = pushing
                || Js.Truthy(m.goal?.moved.stuck);
                if (pushing) yawT = WalkRules.WalkStep(world, m.pos, m.path, PUSH * V8.Pow(Math.Max(0.12, off), 2), RADIUS, barge).yaw;
                else
                {
                    // Round a corner in a curve where there is room to, as anybody does, not right up to it and then on.
                    if (m.path.Count > 1 && SharedMath.Dist2d(m.pos, to) < CUT && Nav.Walkable(world.level, m.pos, m.path[1]) && !world.cars.Exists(c => Crosses(c, m.pos, m.path[1])))
                    {
                        m.path.Shift();
                        to = m.path[0];
                    }
                    var round = RoundLeaf(world, m.pos, to, out var shove);
                    var speed = Pace(m, Math.Min(WALK, going), round ?? to);
                    yawT = WalkRules.WalkStep(world, m.pos, round != null ? new List<Vec3> { round } : m.path, speed, RADIUS, barge || shove).yaw;
                }
                VehicleRules.CollideCars(world, m.pos, RADIUS);
                m.runPhase += Types.DT * 7;
                // (Held up by something: they stand, they don't run on the spot against it.)
                if (m.act != "drip") Doing(world, m, pushing ? "push" : going < 0.15 && Js.Truthy(m.goal?.moved.stuck) ? "stand" : "walk");
            }
            // Walking along beside something, or getting out of somebody's way: they look where they are going.
            else if (!pushing && going > 0.8 && (m.act == "walk" || m.act == "stand" || m.act == "drip")) yawT = V8.Atan2(went.x, went.z);
            else if (m.face != null) yawT = m.face.Value;
            if (m.path.Count == 0 && (m.act == "walk" || m.act == "push" && !pushing)) Doing(world, m, "stand");
            var turn = SharedMath.WrapAngle(yawT - m.yaw) * (1 - V8.Exp(-(pushing ? TURN_PUSHING : m.path.Count != 0 || m.act == "drip" ? TURN_WALKING : TURN) * Types.DT));
            if (pushing) turn = Math.Max(-SWING * Types.DT, Math.Min(SWING * Types.DT, turn));
            m.yaw = SharedMath.WrapAngle(m.yaw + turn);
            Settle(m, EmsPose.MedicPose(m.act, world.t - m.since), QUICK.Has(m.act) ? 16 : 8);
        }

        /// <summary>Work with a beat to it: the body has to keep up with the hands.</summary>
        internal static readonly JsSet<string> QUICK = new JsSet<string>(new List<string> {
            "cpr",
            "wrap",
            "clear",
            "dab",
            "strap",
        });

        public static void Settle(Medic m, List<double> target, double rate = 10)
        {
            for (int i = 0; i < target.Count; i++)
                m.blend.Put(i, SharedMath.Damp(m.blend.At(i) ?? 0, target.At(i) ?? 0, rate, Types.DT));
            m.pose = m.blend.Slice();
        }

        public static readonly List<string> ARRIVE = new List<string> {
            "Medic 7. Where is our patient?",
            "Medic 7, coming through. Who are we here for?",
            "Fire rescue, ambulance. Where is he?",
        };

        public static readonly Table<List<string>> TREAT = new Table<List<string>> {
            ["transport"] = new List<string> {
                "Sir, can you hear me? Okay. Pressure here. Good work, officer.",
                "Okay, he's breathing. Pulse is weak. Let's get him on the cot.",
                "Talk to me, buddy. You're going for a ride. Nice and easy.",
            },
            ["release"] = new List<string> {
                "Nose is broken, but you'll live. Ice and a lawyer, my friend.",
                "Nothing a few stitches won't fix. You can make your own way to the E.R.",
            },
            ["narcan"] = new List<string> {
                "Pinpoint pupils. Narcan going in. There he is. He's all yours, officer.",
                "Breathing's shallow. Second dose of Narcan. Okay, he's coming round. Good luck with him.",
            },
            ["dead"] = new List<string> {
                "No pulse. He's gone. We'll leave him for the coroner.",
                "I'm sorry, officer. There's nothing we can do. Calling it.",
            },
            ["fine"] = new List<string> {
                "Officer, there's nothing wrong with this guy. Next time call him a cab.",
                "He's fine. Vitals are good. We're clearing.",
            },
        };
    }
}
