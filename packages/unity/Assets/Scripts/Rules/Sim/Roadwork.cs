// From packages/sim/src/roadwork.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// A closed street (Eric, Dec 25). In some shifts one stretch of road is shut for roadworks: a row of
    /// barriers and cones at each end, a hole in the middle, and three men who are not doing anything about it.
    ///
    ///  - traffic goes round: the loops that use that stretch are not driven this shift, and a pursuit is
    ///    never offered on a road that is dug up. No call is on it (the stretches below are picked for that);
    ///  - for you nothing is really shut. The barriers and cones go flying, and there is room past the hole;
    ///  - a car that finds the hole goes in nose first and stays there until you back it out.
    ///
    /// It is all rolled from the shift's own seed, without its dice, and gone with the shift.
    /// </summary>
    public sealed partial class WorksBit
    {
        public string kind;
        public double x;
        public double z;
        public double yaw;
        /// <summary>0 standing, 1 flat on the ground, and how fast it is going.</summary>
        public double tip;
        public double vx;
        public double vz;
        public double spin;
        /// <summary>Gone over the edge: how far down it is (m).</summary>
        public double? down;
    }

    public sealed partial class Roadwork
    {
        public string id;
        public double x;
        public double z;
        /// <summary>The way the road runs (radians, like a car's yaw), and half its width (m).</summary>
        public double yaw;
        public double half;
        /// <summary>Replaced, never changed in place, so recorded frames can share it.</summary>
        public List<WorksBit> bits;
        /// <summary>What the men there have seen happen and not yet spoken of (see `streetTalk.ts`).</summary>
        public MuckRulesMuck seen;
        /// <summary>Told already this shift, and when a barrier last clattered.</summary>
        public List<string> told;
        public double? noise;
    }

    public sealed partial class Hole
    {
        public double r;
        public double edge;
    }

    public sealed partial class Stretches
    {
        public string id;
        public double x;
        public double z;
        public double yaw;
        public double half;
    }

    public sealed partial class RoadworkRulesPlace
    {
        public double x;
        public double z;
        public double half;
        /// <summary>The way the road runs (radians, like a car's yaw), and half its width (m).</summary>
        public double yaw;
    }

    public sealed partial class LocalResult
    {
        public double across;
        public double along;
    }

    public sealed partial class Workers
    {
        public string voice;
        public double across;
        public double along;
        public object pose;
    }

    public sealed partial class Out2
    {
        public double v;
        public double s;
    }

    public sealed partial class FrameRoadwork
    {
        public double x;
        public double z;
        public double yaw;
        public double half;
        public List<WorksBit> bits;
    }

    public static class RoadworkRules
    {
        /// <summary>The hole: how far across the middle a car's nose or tail drops in, and how close anybody walks to it.</summary>
        public static readonly Hole HOLE = new Hole { r = 1.7, edge = 2.3 };

        /// <summary>From the hole to each row of barriers (m), and how much further traffic and lanes keep off.</summary>
        internal const double ROW = 9;

        internal const double CLEAR = 2;

        /// <summary>One shift in this many has a street closed.</summary>
        internal const double ONE_IN = 3;

        /// <summary>Stretches that no call happens on, each with a way round.</summary>
        public static readonly List<Stretches> STRETCHES = new List<Stretches> {
            new Stretches { id = "cedar", x = 26, z = 60.5, yaw = Math.PI / 2, half = 4.5 },
            new Stretches { id = "alder", x = 42, z = 0, yaw = Math.PI / 2, half = 4.5 },
            new Stretches { id = "mill", x = 32, z = -53, yaw = Math.PI / 2, half = 3 },
            new Stretches { id = "market", x = -41.5, z = -128, yaw = Math.PI / 2, half = 4.5 },
        };

        /// <summary>`across` the road and `along` it from the hole, as a spot on the map.</summary>
        internal static XZ Spot(IRoadworkRulesPlace r, double across, double along)
        {
            var s = V8.Sin(r.yaw);
            var c = V8.Cos(r.yaw);
            return new XZ { x = r.x + across * c + along * s, z = r.z - across * s + along * c };
        }

        internal static LocalResult Local(IRoadworkRulesPlace r, XZ p)
        {
            var s = V8.Sin(r.yaw);
            var c = V8.Cos(r.yaw);
            var dx = p.x - r.x;
            var dz = p.z - r.z;
            return new LocalResult { across = dx * c - dz * s, along = dx * s + dz * c };
        }

        /// <summary>On the closed stretch, or within `pad` of it?</summary>
        public static bool InWorks(IRoadworkRulesPlace r, XZ p, double pad = 0)
        {
            if (r == null) return false;
            var l = Local(r, p);
            return Math.Abs(l.along) < ROW + pad && Math.Abs(l.across) < r.half + pad;
        }

        /// <summary>Whether a way (a traffic loop, a chase) goes through it.</summary>
        public static bool NeedsWorks(IRoadworkRulesPlace r, List<XZ> path, bool loop = false)
        {
            if (r == null) return false;
            return path.Some(
                (a, i) =>
                {
                    var b = path.At(i + 1) ?? (loop ? path[0] : a);
                    var n = Math.Max(1, Math.Ceiling(V8.Hypot(b.x - a.x, b.z - a.z)));
                    for (int k = 0; k <= n; k++)
                        if (InWorks(r, new XZ { x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n }, CLEAR))
                            return true;
                    return false;
                }
            );
        }

        /// <summary>Which street is shut this shift, if any. Only one this map has a road on.</summary>
        public static Roadwork RollRoadwork(Level level, double seed)
        {
            if (Js.Truthy(Modifiers.HashSeed($"roadwork:{Js.Str(seed)}") % ONE_IN)) return null;
            var here = STRETCHES.FindAll(s => OnRoad(level, s));
            return here.Count != 0
                ? CloseStreet(here[(int)(Modifiers.HashSeed($"roadwork-where:{Js.Str(seed)}") % here.Count)])
                : null;
        }

        internal static bool OnRoad(Level level, IRoadworkRulesPlace s) =>
            Js.Truthy(level.routes?.Count)
            && (level.surfaces ?? new List<LevelSurfaces>()).Exists(
                arg =>
                {
                    if (arg.kind != "road") return false;
                    return new List<double> { -ROW, ROW }.TrueForAll(
                        d =>
                        {
                            var p = Spot(s, 0, d);
                            return p.x > arg.area.minX
                            && p.x < arg.area.maxX
                            && p.z > arg.area.minZ
                            && p.z < arg.area.maxZ;
                        }
                    );
                }
            );

        /// <summary>The stretch with everything put out: the rows at both ends, the board in front of each.</summary>
        public static Roadwork CloseStreet(Stretches s)
        {
            var bits = new List<WorksBit>();
            double Put(string kind, double across, double along, double turn) =>
                bits.Push(
                    Js.Make(new WorksBit { kind = kind }, o1 =>
                    {
                        o1.Assign(Spot(s, across, along));
                        o1.yaw = s.yaw + turn;
                        o1.tip = 0;
                        o1.vx = 0;
                        o1.vz = 0;
                        o1.spin = 0;
                    })
                );
            foreach (var end in new List<double> { 1, -1 })
            {
                var face = end > 0 ? 0 : Math.PI;
                double n = s.half > 4 ? 3 : 2;
                for (int i = 0; i < n; i++)
                    Put(
                        "barrier",
                        (i - (n - 1) / 2) * 2.5,
                        end * (ROW - 0.4 + (double)i % 2 * 0.3),
                        face + (i - 1) * 0.09
                    );
                // They ran out of barriers.
                Put("cone", end * (s.half - 0.35), end * (ROW + 0.3), 0);
                Put("cone", -end * (s.half - 0.45), end * (ROW - 1.4), 0);
                Put("sign", end * (s.half > 4 ? 1.3 : 0.6), end * (ROW + 1), face);
            }
            Put("cone", -2.6, 1.4, 0);
            Put("cone", 2.5, -1.7, 0);
            return new Roadwork {
                id = s.id,
                x = s.x,
                z = s.z,
                yaw = s.yaw,
                half = s.half,
                bits = bits,
                told = new List<string>(),
            };
        }

        // ---------------------------------------------------------------- the men
        /// <summary>Whose voice each of them has (walk-ons with recordings of their own), and where he stands.</summary>
        public static readonly List<Workers> WORKERS = new List<Workers> {
            new Workers { voice = "gymGuy", across = -2.55, along = -0.6, pose = "browse" },
            new Workers { voice = "stoner", across = 1.1, along = 2.75, pose = null },
            new Workers { voice = "conspiracyUncle", across = 2.3, along = 1.9, pose = "converse" },
        };

        public static void HireWorkers(World world)
        {
            var r = world.roadwork;
            if (r == null) return;
            WORKERS.ForAll(
                (m, job) =>
                {
                    var at = Spot(r, m.across, m.along);
                    world.walkers.Add(
                        new Walker {
                            pos = new Vec3 { x = at.x, y = 0, z = at.z },
                            yaw = V8.Atan2(r.x - at.x, r.z - at.z),
                            walk = "roadwork",
                            next = 0,
                            speed = 1.2,
                            phase = job * 2,
                            job = job,
                        }
                    );
                }
            );
        }

        /// <summary>He stands by the hole and looks at it, or at whatever is in it. Moved off, he strolls back.</summary>
        public static void StandAbout(World world, Walker w, Action<XZ> stroll)
        {
            var r = world.roadwork;
            var m = WORKERS.At(w.job ?? 0);
            if (r == null || m == null) return;
            var post = Spot(r, m.across, m.along);
            var d = new XZ { x = post.x - w.pos.x, z = post.z - w.pos.z };
            var far = V8.Hypot(d.x, d.z);
            // There is a car where he stood: he will not get any nearer, and does not walk on the spot.
            var taken = world.cars.Exists(c => c.pit != null && V8.Hypot(c.pos.x - post.x, c.pos.z - post.z) < 3.2);
            var go = far > (Js.Truthy(w.waitT) ? 0.25 : 0.9) && !(taken && far < 4);
            var look = V8.Atan2(r.x - w.pos.x, r.z - w.pos.z);
            if (go)
            {
                // Round the hole, not over it.
                var dir = new XZ { x = d.x / far, z = d.z / far };
                var @out = new XZ { x = w.pos.x - r.x, z = w.pos.z - r.z };
                var off = Js.Or(V8.Hypot(@out.x, @out.z), 1);
                if (off < HOLE.edge + 0.7 && dir.x * @out.x + dir.z * @out.z < 0)
                {
                    double side = @out.x * dir.z - @out.z * dir.x > 0 ? 1 : -1;
                    dir = new XZ { x = -@out.z / off * side, z = @out.x / off * side };
                }
                stroll(dir);
                look = V8.Atan2(dir.x, dir.z);
                w.phase += Types.DT * 7;
            }
            // `waitT` here only says that he is on his way back, so he goes all the way.
            if (go) w.waitT = 1;
            else w.waitT = null;
            var turn = V8.Atan2(V8.Sin(look - w.yaw), V8.Cos(look - w.yaw));
            w.yaw += turn * Math.Min(1, 5 * Types.DT);
        }

        /// <summary>How he stands: into the hole, or with a point to make now and then.</summary>
        public static string WorkPose(Walker w)
        {
            if (w.job == null || w.down == true || w.react != null || Js.Truthy(w.waitT)) return null;
            return (string)WORKERS.At(w.job.Value)?.pose;
        }

        // ---------------------------------------------------------------- what cars do to it
        /// <summary>A car's nose (1) or tail (-1).</summary>
        internal static XZ End(Vehicle car, double way)
        {
            var z = ((car.half ?? VehicleRules.CAR_HALF).z - 0.45) * way;
            return new XZ { x = car.pos.x + V8.Sin(car.yaw) * z, z = car.pos.z + V8.Cos(car.yaw) * z };
        }

        /// <summary>Holding the other way this long gets it out (s); how fast it comes, and for how long.</summary>
        internal const double PULL_S = 0.7;

        internal static readonly Out2 OUT = new Out2 { v = 3.4, s = 0.95 };

        internal const double DROP_S = 0.22;

        /// <summary>How much further it goes in as it drops (m).</summary>
        internal const double OVER = 1.2;

        /// <summary>How far the car tips into it (radians), and how far down that puts the people in it (m).</summary>
        public const double PIT_TILT = 0.34;

        public static double PitDrop(VehiclePit pit) => pit != null ? pit.deep * 0.47 : 0;

        /// <summary>Along the way it points, unless something is there.</summary>
        internal static void Roll(World world, Vehicle car, double step)
        {
            var was = new Vec3(car.pos);
            car.pos.x += V8.Sin(car.yaw) * step;
            car.pos.z += V8.Cos(car.yaw) * step;
            if (VehicleRules.CarBlocked(world, car)) car.pos = was;
        }

        /// <summary>In the hole: stuck there until its driver backs out. Called instead of its physics (`updateCars`).</summary>
        public static void StepPit(World world, Vehicle car)
        {
            var p = car.pit;
            car.speed = 0;
            car.drift = null;
            car.steer *= 0.9;
            if (p.@out == null)
            {
                var drv = car.seats[0];
                var throttle = drv >= 0 && world.officers.At(drv)?.alive == true ? car.input?.throttle ?? 0 : 0;
                p.pull = throttle * p.end < -0.3 ? p.pull + Types.DT : Math.Max(0, p.pull - Types.DT);
                if (p.deep < 1)
                {
                    // On over the edge as it goes down.
                    p.deep = Math.Min(1, p.deep + Types.DT / DROP_S);
                    Roll(world, car, p.end * OVER / DROP_S * Types.DT);
                }
                if (p.pull >= PULL_S) p.@out = 0;
                return;
            }
            Roll(world, car, -p.end * OUT.v * Types.DT);
            p.@out += Types.DT;
            p.deep = Math.Max(0, 1 - p.@out.Value / (OUT.s * 0.6));
            if (p.@out.Value < OUT.s) return;
            car.pit = null;
            car.speed = -p.end * OUT.v;
        }

        internal static void FallIn(World world, Roadwork r, Vehicle car)
        {
            if (car.pit != null || car.rail != null || Math.Abs(car.speed) < 0.8) return;
            double way = car.speed > 0 ? 1 : -1;
            var at = End(car, way);
            if (V8.Hypot(at.x - r.x, at.z - r.z) > HOLE.r) return;
            var hard = Math.Max(7, Math.Abs(car.speed));
            car.pit = new VehiclePit { end = way, deep = 0, pull = 0 };
            car.speed = 0;
            FleetRules.WearCar(car, hard);
            CarDents.DentAt(car, new Vec3 { x = at.x, y = 0, z = at.z }, hard);
            world.events.Add(
                new SimEvent { t = world.t, type = "carCrash", speed = hard, car = car.id, at = new Vec3(car.pos) }
            );
            r.seen = new MuckRulesMuck { what = "pit", at = world.t };
        }

        /// <summary>Everything a car touches there goes flying. Nothing stops it.</summary>
        internal static void Knock(World world, Roadwork r)
        {
            var moved = false;
            var bits = r.bits.ConvertAll(
                b =>
                {
                    var n = b;
                    foreach (var car in world.cars.Each())
                    {
                        var v = car.speed;
                        if (Math.Abs(v) < 0.6) continue;
                        var half = car.half ?? VehicleRules.CAR_HALF;
                        var s = V8.Sin(car.yaw);
                        var c = V8.Cos(car.yaw);
                        var dx = n.x - car.pos.x;
                        var dz = n.z - car.pos.z;
                        var lx = dx * c - dz * s;
                        var lz = dx * s + dz * c;
                        var wide = n.kind == "cone" ? 0.15 : 0.45;
                        if (Math.Abs(lx) > half.x + wide || Math.Abs(lz) > half.z + 0.25) continue;
                        var course = car.yaw + (car.drift ?? 0);
                        var fast = Js.Sign(v) * Math.Min(11, Math.Abs(v) * 1.15 + 0.6);
                        var side = Js.Or(lx, 0.1) * 1.6;
                        if (n.tip == 0)
                        {
                            if (world.t - (r.noise ?? -9) > 0.12)
                            {
                                r.noise = world.t;
                                world.events.Add(
                                    new SimEvent {
                                        t = world.t,
                                        type = "coneHit",
                                        pos = new Vec3 { x = n.x, y = 0.4, z = n.z },
                                    }
                                );
                            }
                            if (car.ai == null) r.seen ??= new MuckRulesMuck { what = "cones", at = world.t };
                        }
                        n = new WorksBit(n) {
                            tip = Math.Max(n.tip, 0.01),
                            vx = V8.Sin(course) * fast + c * side,
                            vz = V8.Cos(course) * fast - s * side,
                            spin = (lx > 0 ? -1 : 1) * Math.Min(9, 2 + Math.Abs(v) * 0.6),
                        };
                    }
                    n = SlideOn(world, r, n);
                    if (n != b) moved = true;
                    return n;
                }
            );
            if (moved) r.bits = bits.FindAll(b => (b.down ?? 0) < 1.6);
        }

        internal static WorksBit SlideOn(World world, Roadwork r, WorksBit b)
        {
            if (!Js.Truthy(b.tip)) return b;
            if (b.down != null || V8.Hypot(b.x - r.x, b.z - r.z) < HOLE.r - 0.4)
            {
                var x = b.x + b.vx * 0.3 * Types.DT;
                var z = b.z + b.vz * 0.3 * Types.DT;
                return new WorksBit(b) {
                    x = x,
                    z = z,
                    tip = Math.Min(1, b.tip + Types.DT * 4.5),
                    down = (b.down ?? 0) + Types.DT * 3.2,
                };
            }
            var v = V8.Hypot(b.vx, b.vz);
            if (b.tip == 1 && v == 0) return b;
            var slow = v > 0 ? Math.Max(0, v - 9 * Types.DT) / v : 0;
            var next = new XZ { x = b.x + b.vx * Types.DT, z = b.z + b.vz * Types.DT };
            var hit = ColliderGrid.SolidsNearPoint(
                StopCar.GeometryNow(world).solids,
                next.x,
                next.z,
                0.4
            ).Exists(
                s => next.x > s.minX - 0.3
                && next.x < s.maxX + 0.3
                && next.z > s.minZ - 0.3
                && next.z < s.maxZ + 0.3
            );
            return Js.Make(new WorksBit(b), o1 =>
            {
                if (!(hit)) {
                    o1.Assign(next);
                }
                o1.vx = hit ? 0 : b.vx * slow;
                o1.vz = hit ? 0 : b.vz * slow;
                o1.yaw = b.yaw + b.spin * Types.DT;
                o1.spin = hit || !Js.Truthy(slow) ? 0 : b.spin * V8.Exp(-3 * Types.DT);
                o1.tip = Math.Min(1, b.tip + Types.DT * 4.5);
            });
        }

        public static void UpdateRoadwork(World world)
        {
            var r = world.roadwork;
            if (r == null) return;
            Knock(world, r);
            foreach (var car in world.cars.Each()) FallIn(world, r, car);
        }

        /// <summary>Nobody walks into the hole, or through a barrier that is standing.</summary>
        public static void KeepOffWorks(World world, Vec3 p, double radius)
        {
            var r = world.roadwork;
            if (r == null || !InWorks(r, p, 4)) return;
            var dx = p.x - r.x;
            var dz = p.z - r.z;
            var d = V8.Hypot(dx, dz);
            var need = HOLE.edge + radius;
            if (d < need)
            {
                p.x = r.x + (d > 1e-6 ? dx / d : 1) * need;
                p.z = r.z + (d > 1e-6 ? dz / d : 0) * need;
            }
            foreach (var b in r.bits)
            {
                if (Js.Truthy(b.tip)) continue;
                var half = b.kind == "cone" ? 0.14 : b.kind == "sign" ? 0.8 : 0.95;
                var s = V8.Sin(b.yaw);
                var c = V8.Cos(b.yaw);
                var lx = (p.x - b.x) * c - (p.z - b.z) * s;
                var lz = (p.x - b.x) * s + (p.z - b.z) * c;
                var ox = lx - Math.Max(-half, Math.Min(half, lx));
                var oz = lz - Math.Max(-0.14, Math.Min(0.14, lz));
                var gap = V8.Hypot(ox, oz);
                if (gap >= radius) continue;
                // (Right inside: out the way the barrier faces.)
                var push = gap > 1e-6
                    ? new XZ { x = ox / gap * (radius - gap), z = oz / gap * (radius - gap) }
                    : new XZ { x = 0, z = radius };
                p.x += push.x * c + push.z * s;
                p.z += -push.x * s + push.z * c;
            }
        }

        /// <summary>For the view.</summary>
        public static FrameRoadwork WorksFrame(Roadwork r) =>
            new FrameRoadwork { x = r.x, z = r.z, yaw = r.yaw, half = r.half, bits = r.bits };
    }
}
