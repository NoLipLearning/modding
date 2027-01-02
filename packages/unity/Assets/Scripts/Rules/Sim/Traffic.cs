// From packages/sim/src/traffic.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Slots
    {
        public string route;
        public double i;
    }

    public sealed partial class RelativeResult
    {
        public double ahead;
        public double side;
    }

    public sealed partial class FollowLaneResult
    {
        public XZ target;
        public double turnIn;
        public bool tight;
    }

    public sealed partial class Going2
    {
        public Vehicle car;
        public List<XZ> way;
    }

    public sealed partial class Avoid
    {
        /// <summary>The lane shift that clears what is in the way (undefined: nothing, or nowhere to go).</summary>
        public double? off;
        /// <summary>What it is edging round (not slowed for).</summary>
        public object around;
    }

    public sealed partial class Things2
    {
        public IThingsO o;
        public double clear;
    }

    public sealed partial class ThingsO
    {
        public XZ pos;
    }

    public sealed partial class Best6
    {
        public IThingsO o;
        public double clear;
        public double ahead;
        public double lat;
    }

    public static class Traffic
    {
        /// <summary>
        /// Ambient life on the patrol map: cars that drive the level's `routes` in their lanes, slow for
        /// corners and for whatever is in front of them, and pull over for a police car with its lights
        /// on; and pedestrians walking the `walks` loops. Kept light: no traffic lights, no crossings.
        /// </summary>
        /// <summary>Cruising speed, a speeder's speed, and corner speed (m/s).</summary>
        internal const double CRUISE = 9;

        internal const double SPEEDING = 16;

        internal const double CORNER = 5;

        /// <summary>A route corner counts as reached this close (m).</summary>
        internal const double REACH = 3;

        /// <summary>A route leg shorter than this (m) is a tight bend: slow down and look less far ahead.</summary>
        internal const double TIGHT_LEG = 8;

        /// <summary>Speed round a tight bend (m/s).</summary>
        internal const double BEND = 2.5;

        /// <summary>How far down the lane the driver looks (m), plus a bit more at speed.</summary>
        internal const double LOOKAHEAD = 6;

        /// <summary>How long lights must be on right behind a car before it pulls over (s).</summary>
        internal const double PULLOVER_AFTER = 1.2;

        /// <summary>Plan 16 N7: a police car with lights on this close behind (m), and this near its lane, makes a car yield.</summary>
        internal const double YIELD_BEHIND = 30;

        internal const double YIELD_SIDE = 6;

        /// <summary>A yielding car moves this far toward the kerb (m) and drives at this share of its speed.</summary>
        internal const double YIELD_SHIFT = 1.5;

        internal const double YIELD_SPEED = 0.4;

        /// <summary>Most a car will swerve sideways round something (m), and how fast it moves sideways (m/s).</summary>
        internal const double SWERVE_MAX = 3.4;

        internal const double SWERVE_RATE = 2.5;

        /// <summary>Speed while edging round a person or a stopped car (m/s).</summary>
        internal const double SWERVE_SPEED = 4;

        /// <summary>Seconds stuck behind something before the horn (plus up to PATIENCE_SPREAD, per driver).</summary>
        internal const double HONK_AFTER = 2;

        internal const double PATIENCE_SPREAD = 1.5;

        /// <summary>Road rage: odds per honk, the least time between two outbursts (s), and how long one lasts (s).</summary>
        public static readonly double RAGE_ODDS = 1d / 40;

        public const double RAGE_GAP = 300;

        internal const double RAGE_FOR = 4;

        /// <summary>Least time between two honks anywhere on the map (s), so a queue of cars is a honk or two, not a chorus.</summary>
        public const double HONK_GAP = 1.2;

        /// <summary>A police car must be at least this fast (m/s) to count as "coming up behind" (a parked one is not).</summary>
        internal const double YIELD_COP_SPEED = 2;

        /// <summary>Whether a walk, route or wait point runs in this world's time of day (any time when unmarked).</summary>
        internal static bool RunsNow(World world, List<string> when)
        {
            return SharedTimeOfDay.RunsAt(when, world.time ?? "night");
        }

        /// <summary>
        /// Civilian paint: bright and varied, so traffic never reads as a patrol car at night (playtest:
        /// the old greys, navies and blacks all looked like cop cars under the street lights).
        /// </summary>
        public static readonly List<double> CIVILIAN_COLORS = new List<double> {
            0xc8352a,
            0x2f7fd0,
            0xe0b52a,
            0x2a9a6a,
            0xd2702a,
            0x7a3fb0,
            0x8fc23a,
            0x3fb8c0,
            0xa52a4a,
        };

        internal static readonly List<double> COLORS = CIVILIAN_COLORS;

        /// <summary>Puts up to `cars` cars on the routes (spread along them) and `people` walkers on the walks.</summary>
        public static void SpawnAmbient(World world, double cars, double people)
        {
            // Nobody sets out on a loop with a hole in it (`roadwork.ts`).
            var routes = (world.level.routes ?? new List<Walk>()).FindAll(
                r => RunsNow(world, r.when)
                && !RoadworkRules.NeedsWorks(world.roadwork, r.points, true)
            );
            var slots = new List<Slots>();
            foreach (var r in routes.Each())
            {
                r.points.ForAll(
                    (_p, i) =>
                    {
                        slots.Add(new Slots { route = r.id, i = i });
                    }
                );
            }
            for (int n = 0; n < cars
            && slots.Count != 0; n++)
            {
                var part1 = slots.Splice(Math.Floor(world.rng.Next() * slots.Count), 1)[0];
                var route = part1.route;
                var i = part1.i;
                var pts = routes.Find(r => r.id == route).points;
                var a = pts[(int)i];
                var b = pts[(int)((i + 1) % pts.Count)];
                var k = world.rng.Range(0.2, 0.6);
                var pos = new Vec3 { x = a.x + (b.x - a.x) * k, y = 0, z = a.z + (b.z - a.z) * k };
                var car = VehicleRules.NewCar($"traffic{Js.Str(n)}", pos, V8.Atan2(b.x - a.x, b.z - a.z), false);
                car.color = COLORS[(int)((double)n % COLORS.Count)];
                car.ai = new TrafficAi {
                    route = route,
                    next = (i + 1) % pts.Count,
                    mode = "drive",
                    violator = false,
                    behindT = 0,
                };
                car.speed = CRUISE * 0.6;
                // Don't start on top of another car.
                if (world.cars.Exists(c => V8.Hypot(c.pos.x - pos.x, c.pos.z - pos.z) < 9)) continue;
                world.cars.Add(car);
            }
            var walks = BrainLife.WalksOf(world.level).FindAll(w => RunsNow(world, w.when));
            for (int n = 0; n < people
            && walks.Count != 0; n++)
            {
                // Spread over every loop rather than filling the first few.
                var w = walks[(int)(Math.Floor(n * walks.Count / people) % walks.Count)];
                var i = Math.Floor(world.rng.Next() * w.points.Count);
                var a = w.points[(int)i];
                var b = w.points[(int)((i + 1) % w.points.Count)];
                var k = world.rng.Next();
                world.walkers.Add(
                    new Walker {
                        pos = new Vec3 { x = a.x + (b.x - a.x) * k, y = 0, z = a.z + (b.z - a.z) * k },
                        yaw = V8.Atan2(b.x - a.x, b.z - a.z),
                        walk = w.id,
                        next = (i + 1) % w.points.Count,
                        speed = world.rng.Range(1.1, 1.5),
                        phase = world.rng.Range(0, 6.28),
                        brain = BrainTraits.MakeBrain(world.seed, $"walker{Js.Str(n)}"),
                    }
                );
            }
        }

        internal static XZ FwdOf(Vehicle c) => new XZ { x = V8.Sin(c.yaw), z = V8.Cos(c.yaw) };

        /// <summary>The car's right-hand side (toward -x when facing +z).</summary>
        internal static XZ RightOf(Vehicle c) => new XZ { x = -V8.Cos(c.yaw), z = V8.Sin(c.yaw) };

        /// <summary>Where something is relative to a car: metres ahead and to the side.</summary>
        internal static RelativeResult Relative(Vehicle c, XZ p)
        {
            var dx = p.x - c.pos.x;
            var dz = p.z - c.pos.z;
            var f = FwdOf(c);
            var r = RightOf(c);
            return new RelativeResult { ahead = dx * f.x + dz * f.z, side = dx * r.x + dz * r.z };
        }

        /// <summary>
        /// Lane keeping: the point a little way down the route from where the car is (pure pursuit), so it
        /// holds its lane and swings wide enough at corners. Moves on to the next leg at each corner.
        /// </summary>
        internal static FollowLaneResult FollowLane(Vehicle car, List<XZ> pts, TrafficAi ai)
        {
            double n = pts.Count;
            for (int guard = 0; guard < n; guard++)
            {
                var a = pts[(int)((ai.next - 1 + n) % n)];
                var b = pts[(int)ai.next];
                var len = Js.Or(V8.Hypot(b.x - a.x, b.z - a.z), 1);
                var t = ((car.pos.x - a.x) * (b.x - a.x) + (car.pos.z - a.z) * (b.z - a.z)) / (len * len);
                if (t < 1 && V8.Hypot(b.x - car.pos.x, b.z - car.pos.z) > REACH)
                {
                    // A short leg is a tight bend (the cul-de-sac turnaround): look less far ahead so the car
                    // follows the bend instead of cutting across it and ending up in a yard.
                    var tight = len < TIGHT_LEG;
                    var look = tight ? Math.Min(LOOKAHEAD, len * 0.7) : LOOKAHEAD + Math.Abs(car.speed) * 0.4;
                    var along = Math.Max(0, t) * len + look;
                    if (along <= len)
                        return new FollowLaneResult {
                            target = new XZ {
                                x = a.x + (b.x - a.x) * along / len,
                                z = a.z + (b.z - a.z) * along / len,
                            },
                            turnIn = len - t * len,
                            tight = tight,
                        };
                    // Past the corner: aim down the next leg.
                    var c = pts[(int)((ai.next + 1) % n)];
                    var len2 = Js.Or(V8.Hypot(c.x - b.x, c.z - b.z), 1);
                    var extra = Math.Min(len2, along - len);
                    return new FollowLaneResult {
                        target = new XZ { x = b.x + (c.x - b.x) * extra / len2, z = b.z + (c.z - b.z) * extra / len2 },
                        turnIn = len - t * len,
                        tight = tight,
                    };
                }
                ai.next = (ai.next + 1) % n;
            }
            return new FollowLaneResult { target = pts[(int)ai.next], turnIn = double.PositiveInfinity, tight = false };
        }

        /// <summary>Plan 16 N7: traffic's own dice (never `world.rng`), resumed from `world.traffic.rng`.</summary>
        internal static Rng TrafficRng(World world)
        {
            return RngRules.CreateRng(world.traffic?.rng ?? Js.Ushr(Js.Xor32(world.seed, 0x7a771c), 0));
        }

        /// <summary>Remembers when the last honk was (the dice state stays as it was).</summary>
        internal static void NoteHonk(World world)
        {
            world.traffic = new TrafficState(world.traffic) {
                rng = world.traffic?.rng ?? TrafficRng(world).State(),
                lastHonk = world.t,
            };
        }

        internal static void KeepRng(World world, Rng rng)
        {
            world.traffic = new TrafficState(world.traffic) { rng = rng.State() };
        }

        /// <summary>How patient this driver is, 0 to 1, from the car's name (no dice, so it never shifts a run).</summary>
        internal static double Patience(World world, Vehicle car)
        {
            var h = Js.Ushr(Js.Xor32(world.seed, 2654435769d), 0);
            for (int i = 0; i < car.id.Length; i++) h = Js.Ushr(Js.Imul(Js.Xor32(h, car.id.CodeAt(i)), 2654435761d), 0);
            return h / 4294967296d;
        }

        /// <summary>
        /// Whether an outburst of road rage starts now: one in 40 honks, and never within 5 minutes of the
        /// last one. Always draws once, so the stream moves the same either way.
        /// </summary>
        public static bool RollRage(World world, Rng rng)
        {
            var roll = rng.Next() < RAGE_ODDS;
            var last = world.traffic?.lastRage;
            if (!roll || last != null && world.t - last.Value < RAGE_GAP) return false;
            world.traffic = new TrafficState(world.traffic) { rng = rng.State(), lastRage = world.t };
            return true;
        }

        /// <summary>Whether there is tarmac `d` metres ahead of the car, `off` metres to its right.</summary>
        internal static bool RoadAhead(World world, Vehicle car, double off, double d)
        {
            var f = FwdOf(car);
            var r = RightOf(car);
            var k = SharedLevel.SurfaceAt(
                world.level,
                car.pos.x + f.x * d + r.x * off,
                car.pos.z + f.z * d + r.z * off
            );
            return k == "road" || k == "concrete";
        }

        /// <summary>How far down the road two drivers look for where their ways cross (m), and how near counts as crossing.</summary>
        internal const double CROSS_LOOK = 14;

        internal const double CROSS_NEAR = 2.6;

        /// <summary>The tail of a car is still in the crossing this far behind its middle (m).</summary>
        internal const double TAIL = 3;

        /// <summary>Whoever gives way stops this far short of the crossing (m, middle of the car)...</summary>
        internal const double CROSS_STOP = 2.5;

        /// <summary>...and stops waiting after this long, so three cars can never wait for each other for good (s).</summary>
        internal const double CROSS_PATIENCE = 12;

        /// <summary>Where the car will be, metre by metre, from its tail to `CROSS_LOOK` metres down its route.</summary>
        internal static List<XZ> WayAhead(Vehicle car, List<XZ> pts, TrafficAi ai)
        {
            var f = FwdOf(car);
            var @out = new List<XZ>();
            for (double d = -TAIL; d < 0; d++) @out.Add(new XZ { x = car.pos.x + f.x * d, z = car.pos.z + f.z * d });
            // Steered as it will be, corners and all.
            var ghost = new Vehicle(car) { pos = new Vec3(car.pos) };
            var mind = new TrafficAi(ai);
            for (int d = 0; d <= CROSS_LOOK; d++)
            {
                @out.Add(new XZ { x = ghost.pos.x, z = ghost.pos.z });
                ghost.pos.Assign(StepToward(ghost.pos, FollowLane(ghost, pts, mind).target, 1));
            }
            return @out;
        }

        /// <summary>
        /// Who gives way at a junction. Two cars whose ways cross used to stop nose to nose, one inside the other,
        /// each waiting for the other for the rest of the shift (Eric, Dec 24). Now the one nearer the crossing goes
        /// and the other stops short of it. Returns, for each car, whom it waits for and how far it has left.
        /// </summary>
        internal static JsMap<Vehicle, JsMap<Vehicle, double?>> Crossings(World world)
        {
            var @out = new JsMap<Vehicle, JsMap<Vehicle, double?>>();
            var going = new List<Going2>();
            foreach (var car in world.cars.Each())
            {
                if (car.ai?.mode != "drive" || car.rail != null) continue;
                var pts = world.level.routes?.Find(r => r.id == car.ai.route)?.points;
                if (pts != null) going.Add(new Going2 { car = car, way = WayAhead(car, pts, car.ai) });
            }
            going.ForAll(
                (a, i) =>
                {
                    foreach (var b in going.Slice(i + 1))
                    {
                        if (V8.Hypot(a.car.pos.x - b.car.pos.x, a.car.pos.z - b.car.pos.z) > 2 * CROSS_LOOK) continue;
                        // One behind the other: keeping the distance does it.
                        if (Math.Abs(SharedMath.WrapAngle(a.car.yaw - b.car.yaw)) < 0.5) continue;
                        bool Near(XZ p, XZ q) => V8.Hypot(p.x - q.x, p.z - q.z) < CROSS_NEAR;
                        var da = a.way.FindIndex(p => b.way.Exists(q => Near(p, q))) - TAIL;
                        if (da < -TAIL) continue;
                        var db = b.way.FindIndex(q => a.way.Exists(p => Near(p, q))) - TAIL;
                        var part1 = db < da
                            ? new List<object> { a.car, b.car, da }
                            : new List<object> { b.car, a.car, db };
                        var waits = part1[0];
                        var goes = part1[1];
                        var left = part1[2];
                        if (!@out.Has((Vehicle)waits)) @out.Set((Vehicle)waits, new JsMap<Vehicle, double?>());
                        @out.Get((Vehicle)waits).Set((Vehicle)goes, (double?)left);
                    }
                }
            );
            return @out;
        }

        /// <summary>
        /// Plan 16 N7: something stands in the car's lane (a person, or a stopped car): swing out round it
        /// toward the kerb if there is tarmac and nobody there, else the far side, else give up (it stops).
        /// </summary>
        internal static Avoid PlanAvoid(World world, Vehicle car, TrafficAi ai, Func<Vehicle, bool> crossing)
        {
            var cur = ai.off ?? 0;
            var things = new List<Things2>();
            foreach (var o in world.officers)
                if (o.alive && o.seated != true) things.Add(new Things2 { o = o, clear = CLEAR_SIDE + 0.1 });
            foreach (var w in world.walkers.Each())
                if (!StreetStop.OffStreet(w)) things.Add(new Things2 { o = w, clear = CLEAR_SIDE + 0.1 });
            // Traffic that is only waiting its turn is queued behind, not overtaken into the corner.
            bool Queueing(Vehicle c) =>
                c.ai?.mode == "drive"
                && !Js.Truthy(c.ai.rageT)
                && (c.ai.blockedT ?? 0) < CROSS_PATIENCE;
            foreach (var c in world.cars.Each())
                if (c != car && c.rail == null && Math.Abs(c.speed) < 1.5 && !crossing(c) && !Queueing(c))
                    things.Add(new Things2 { o = c, clear = VehicleRules.CAR_HALF.x * 2 + 0.25 });
            Best6 best = null;
            foreach (var t in things.Each())
            {
                var rel = Relative(car, t.o.pos);
                var lat = rel.side + cur;
                if (rel.ahead < -VehicleRules.CAR_HALF.z || rel.ahead > 16 || Math.Abs(lat) >= t.clear) continue;
                if (best == null || rel.ahead < best.ahead) best = new Best6(t) { ahead = rel.ahead, lat = lat };
            }
            if (best == null) return new Avoid();
            // (Somebody walking the line for an officer isn't edged round: they stop, and honk.)
            if (best.o is Walker tested && StreetWork.LineOnRoad(world, tested)) return new Avoid();
            // Right (toward the kerb) first, then left; the nearer one if the right is no good.
            var right = best.lat + best.clear + 0.4;
            var left = best.lat - best.clear - 0.4;
            var order = Math.Abs(left) + 0.6 < Math.Abs(right)
                ? new List<double> { left, right }
                : new List<double> { right, left };
            foreach (var off in order.Each())
            {
                if (Math.Abs(off) > SWERVE_MAX) continue;
                if (!RoadAhead(world, car, off, 6) || !RoadAhead(world, car, off, 12)) continue;
                var free = true;
                foreach (var t in things.Each())
                {
                    if (t.o == best.o) continue;
                    var rel = Relative(car, t.o.pos);
                    if (rel.ahead > -3 && rel.ahead < 16 && Math.Abs(rel.side + cur - off) < t.clear) free = false;
                }
                // Moving cars in that lane too.
                foreach (var c in world.cars.Each())
                {
                    if (c == car || Math.Abs(c.speed) < 1.5) continue;
                    var rel = Relative(car, c.pos);
                    if (rel.ahead > -3
                        && rel.ahead < 16
                        && Math.Abs(rel.side + cur - off) < VehicleRules.CAR_HALF.x * 2 + 0.25)
                        free = false;
                }
                if (free) return new Avoid { off = off, around = best.o };
            }
            return new Avoid();
        }

        /// <summary>One honk, and maybe the rare outburst after it.</summary>
        internal static void Honk(World world, Vehicle car, TrafficAi ai)
        {
            // Someone else just leaned on the horn: wait a moment and ask again (nothing is rolled, no dice move).
            var last = world.traffic?.lastHonk;
            if (last != null && world.t - last.Value < HONK_GAP) return;
            var rng = TrafficRng(world);
            NoteHonk(world);
            world.events.Add(new SimEvent { t = world.t, type = "carHonk", id = car.id });
            ai.honkCool = 3.5 + rng.Next() * 2.5;
            KeepRng(world, rng);
            if (RollRage(world, rng))
            {
                ai.rageT = RAGE_FOR;
                ai.honkCool = 0.7;
                world.events.Add(new SimEvent { t = world.t, type = "roadRage", id = car.id });
            }
        }

        /// <summary>The lit police car nearest this car, other than itself.</summary>
        internal static Vehicle NearestCop(World world, Vehicle car, List<Vehicle> lit)
        {
            Vehicle best = null;
            var bestD = double.PositiveInfinity;
            foreach (var c in lit)
            {
                if (c == car) continue;
                var d = V8.Hypot(c.pos.x - car.pos.x, c.pos.z - car.pos.z);
                if (d < bestD)
                {
                    best = c;
                    bestD = d;
                }
            }
            return best;
        }

        /// <summary>Sets this tick's pedals and wheel for every ambient car (the car physics then moves them).</summary>
        public static void UpdateTraffic(World world)
        {
            var routes = world.level.routes ?? new List<Walk>();
            // Police cars with lights on, found once a tick (not once per car).
            var lit = world.cars.FindAll(c => c.police && c.lights && c.rail == null);
            var cross = Crossings(world);
            foreach (var car in world.cars.Each())
            {
                var ai = car.ai;
                if (ai == null) continue;
                // Waiting for them at a junction, or they for this one.
                bool Crossing(Vehicle o) => cross.Get(car)?.Has(o) == true || cross.Get(o)?.Has(car) == true;
                var cruise = ai.violator ? SPEEDING : CRUISE;
                // Plan 16 N5: a shot nearby: foot down for a few seconds (corners and traffic still slow it).
                if (Js.Truthy(ai.scareT))
                {
                    ai.scareT = Js.Truthy(Js.Let(Math.Max(0, ai.scareT.Value - Types.DT), out var t1)) ? t1 : null;
                    if (ai.mode == "drive") cruise *= Crowd.CAR_SCARE_SPEED;
                }
                XZ target = null;
                var avoid = new Avoid();
                // A pursuit or a stop took over mid-outburst: it is over.
                if (Js.Truthy(ai.rageT) && ai.mode != "drive") ai.rageT = null;
                if (ai.mode == "drive" && Js.Truthy(ai.rageT))
                {
                    // A driver having a moment: stopped, leaning on the horn.
                    ai.rageT = Math.Max(0, ai.rageT.Value - Types.DT);
                    ai.honkCool = Math.Max(0, (ai.honkCool ?? 0) - Types.DT);
                    if (!Js.Truthy(ai.honkCool))
                    {
                        world.events.Add(new SimEvent { t = world.t, type = "carHonk", id = car.id });
                        ai.honkCool = 0.7;
                        NoteHonk(world);
                    }
                    car.input = new VehicleInput { throttle = car.speed > 0.3 ? -1 : 0, steer = 0 };
                    continue;
                }
                if (ai.mode == "drive")
                {
                    var pts = routes.Find(r => r.id == ai.route)?.points;
                    if (pts == null) continue;
                    var lane = FollowLane(car, pts, ai);
                    target = lane.target;
                    if (lane.turnIn < 16) cruise = Math.Min(cruise, CORNER);
                    if (lane.tight) cruise = Math.Min(cruise, BEND);
                    // A chase is coming: pull in to the kerb and wait, unless it is in the way and has to get clear first.
                    object chase = PursuitTraffic.PursuitYield(world, car);
                    if (Js.Truthy(chase) && !Js.Same(chase, "clear"))
                    {
                        ai.mode = "yield";
                        ai.stopAt = ((PursuitYieldResult)chase).stopAt;
                    }
                    // Pulls over for a police car right behind it with its lights on.
                    // (The cars in a pursuit are not stopping anybody.)
                    var cop = NearestCop(world, car, lit);
                    var rel = cop != null ? Relative(car, cop.pos) : null;
                    if (rel != null
                        && world.noPullover != true
                        && rel.ahead < -3
                        && rel.ahead > -30
                        && Math.Abs(rel.side) < 4)
                        ai.behindT += Types.DT;
                    else ai.behindT = Math.Max(0, ai.behindT - Types.DT);
                    // Plan 16 N7: lights and siren coming up behind (a call or not): ease over toward the kerb and
                    // slow down, so the police car can get by. A stop is the lights staying right behind.
                    var yielding = rel != null
                    && cop != null
                    && Math.Abs(cop.speed) > YIELD_COP_SPEED
                    && !Js.Truthy(car.flats)
                    && rel.ahead < -3
                    && rel.ahead > -YIELD_BEHIND ? Math.Abs(rel.side) < YIELD_SIDE : (bool?)null;
                    avoid = PlanAvoid(world, car, ai, Crossing);
                    var want = avoid.off ?? 0;
                    if (yielding == true)
                    {
                        cruise *= YIELD_SPEED;
                        if (avoid.off == null && RoadAhead(world, car, YIELD_SHIFT, 6)) want = YIELD_SHIFT;
                    }
                    if (avoid.off != null) cruise = Math.Min(cruise, SWERVE_SPEED);
                    var cur = ai.off ?? 0;
                    ai.off = cur + Math.Max(-SWERVE_RATE * Types.DT, Math.Min(SWERVE_RATE * Types.DT, want - cur));
                    if (Math.Abs(ai.off.Value) < 1e-3) ai.off = null;
                    if (Js.Truthy(ai.off))
                    {
                        var r = RightOf(car);
                        target = new XZ { x = target.x + r.x * ai.off.Value, z = target.z + r.z * ai.off.Value };
                    }
                    // On flat tyres it limps to the kerb (see `spikes.ts`); that is not a traffic stop.
                    if (Js.Truthy(car.flats) && car.flatT != null)
                    {
                        // On a pursuit strip, keep following the lane or yielding to the convoy.
                        ai.behindT = 0;
                    }
                    else if (Js.Truthy(car.flats))
                    {
                        ai.mode = "pullover";
                        ai.violator = false;
                        var f = FwdOf(car);
                        var r = RightOf(car);
                        var k = 6 + Math.Abs(car.speed) * 1.2;
                        ai.stopAt = new XZ { x = car.pos.x + f.x * k + r.x * 1.6, z = car.pos.z + f.z * k + r.z * 1.6 };
                    }
                    else if (ai.behindT >= PULLOVER_AFTER)
                    {
                        ai.mode = "pullover";
                        ai.violator = false;
                        var f = FwdOf(car);
                        var r = RightOf(car);
                        ai.stopAt = new XZ {
                            x = car.pos.x + f.x * 14 + r.x * 1.6,
                            z = car.pos.z + f.z * 14 + r.z * 1.6,
                        };
                        world.events.Add(new SimEvent { t = world.t, type = "pullingOver", id = car.id });
                    }
                }
                else if (ai.mode == "yield")
                {
                    if (!Js.Truthy(PursuitTraffic.PursuitYield(world, car)))
                    {
                        // The chase has gone by: carry on.
                        ai.mode = "drive";
                        ai.stopAt = null;
                        car.input = new VehicleInput { throttle = 0, steer = 0 };
                        continue;
                    }
                    target = ai.stopAt;
                    var left = V8.Hypot(target.x - car.pos.x, target.z - car.pos.z);
                    cruise = left < 1.2 || Relative(car, target).ahead < 0 ? 0 : Math.Min(6, left * 0.9);
                    if (!Js.Truthy(cruise) && Math.Abs(car.speed) < 0.3)
                    {
                        car.speed = 0;
                        car.input = new VehicleInput { throttle = 0, steer = 0 };
                        continue;
                    }
                }
                else if (ai.mode == "pullover")
                {
                    target = ai.stopAt;
                    var left = V8.Hypot(target.x - car.pos.x, target.z - car.pos.z);
                    cruise = Math.Min(5, left * 0.8);
                    if (left < 2.5 || Relative(car, target).ahead < 0)
                    {
                        cruise = 0;
                        if (Math.Abs(car.speed) < 0.3)
                        {
                            ai.mode = Js.Truthy(car.flats) ? "flat" : "stopped";
                            car.speed = 0;
                            if (!Js.Truthy(car.flats))
                                world.events.Add(new SimEvent { t = world.t, type = "pulledOver", id = car.id });
                        }
                    }
                }
                else
                {
                    car.input = new VehicleInput { throttle = 0, steer = 0 };
                    continue;
                }
                var want1 = V8.Atan2(target.x - car.pos.x, target.z - car.pos.z);
                var err = SharedMath.WrapAngle(want1 - car.yaw);
                // Slow for cars and people in the lane ahead (unless it is swinging out round them).
                var held = false;
                foreach (var other in world.cars.Each())
                {
                    if (other == car || Js.Same(other, avoid.around) || Crossing(other)) continue;
                    var rel = Relative(car, other.pos);
                    if (rel.ahead > 0 && rel.ahead < 14 && Math.Abs(rel.side) < 2.2)
                    {
                        cruise = Math.Min(cruise, Math.Max(0, (rel.ahead - 6.5) * 1.2));
                        if (rel.ahead < 9) held = true;
                    }
                }
                if ((ai.blockedT ?? 0) < CROSS_PATIENCE)
                {
                    foreach (var left in (cross.Get(car) ?? new JsMap<Vehicle, double?>()).Values())
                    {
                        cruise = Math.Min(cruise, Math.Max(0, (left.Value - CROSS_STOP) * 1.2));
                        if (left.Value < CROSS_STOP + 1) held = true;
                    }
                }
                foreach (var o in new List<IOfficerOrWalker>(world.officers.FindAll(
                    x => x.alive
                    && x.seated != true
                ).ConvertAll<IOfficerOrWalker>(x2 => x2)) {
                    Js.Spread(world.walkers.FindAll(
                        x => !StreetStop.OffStreet(x)
                    ).ConvertAll<IOfficerOrWalker>(x3 => x3)),
                })
                {
                    if (Js.Same(o, avoid.around)) continue;
                    var rel = Relative(car, o.pos);
                    if (rel.ahead > 0 && rel.ahead < 12 && Math.Abs(rel.side) < CLEAR_SIDE + (o is Walker tested && StreetWork.LineOnRoad(world, tested) ? 1.6 : 0.6))
                    {
                        cruise = Math.Min(cruise, Math.Max(0, (rel.ahead - 4) * 1.2));
                        if (rel.ahead < 9) held = true;
                    }
                }
                if (Js.Truthy(avoid.around))
                {
                    // Edging round: very close and still in the way means stopping after all.
                    var rel = Relative(car, ((IThingsO)avoid.around).pos);
                    if (rel.ahead > 0
                        && rel.ahead < VehicleRules.CAR_HALF.z + 1
                        && Math.Abs(rel.side) < VehicleRules.CAR_HALF.x + 0.3)
                        cruise = 0;
                }
                if (ai.mode == "drive")
                {
                    // Plan 16 N7: stuck behind something: the horn (and, rarely, road rage).
                    ai.honkCool = Math.Max(0, (ai.honkCool ?? 0) - Types.DT);
                    if (held && Math.Abs(car.speed) < 0.5) ai.blockedT = (ai.blockedT ?? 0) + Types.DT;
                    else if (Js.Truthy(ai.blockedT))
                        ai.blockedT = Js.Truthy(Js.Let(Math.Max(
                            0,
                            ai.blockedT.Value - 2 * Types.DT
                        ), out var t4)) ? t4 : null;
                    if ((ai.blockedT ?? 0) >= HONK_AFTER + Patience(world, car) * PATIENCE_SPREAD
                        && !Js.Truthy(ai.honkCool))
                        Honk(world, car, ai);
                }
                var v = car.speed;
                var throttle = v < cruise - 0.4
                    ? Math.Min(1, Math.Max(0.25, (cruise - v) / 3))
                    : v > cruise + 0.4 ? -Math.Min(1, Math.Max(0.2, (v - cruise) / 4)) : 0;
                car.input = new VehicleInput { throttle = throttle, steer = Math.Max(-1, Math.Min(1, -err * 2.2)) };
            }
        }

        /// <summary>Where `from` would be after `d` metres toward `to`.</summary>
        internal static XZ StepToward(XZ from, XZ to, double d)
        {
            var dx = to.x - from.x;
            var dz = to.z - from.z;
            var l = Js.Or(V8.Hypot(dx, dz), 1);
            return new XZ { x = from.x + dx / l * d, z = from.z + dz / l * d };
        }

        /// <summary>Half the car's width, plus room for a person's shoulders.</summary>
        internal static readonly double CLEAR_SIDE = VehicleRules.CAR_HALF.x + 0.6;

        /// <summary>
        /// Whether a moving car is about to reach someone at `pos`. In its path and close: 'dodge' (they are
        /// moved sideways out of the lane here, quick as a jump). Just beside its path: 'wait' (don't step
        /// in). Otherwise 'clear'. Cars on a pursuit rail can't brake for anyone, so walkers watch for them.
        /// </summary>
        internal static string CarComing(World world, XZ pos, bool move = true)
        {
            var @out = "clear";
            foreach (var car in world.cars.Each())
            {
                var v = car.speed;
                if (Math.Abs(v) < 0.5) continue;
                var rel = Relative(car, pos);
                var ahead = v > 0 ? rel.ahead : -rel.ahead;
                // From the back bumper to where the car will be in about a second and a half.
                // A driver from the academy gives no such warning: they see it late and only step aside, unless the
                // siren is on (Eric, Dec 23: being hit by a car should happen).
                var late = (car.seats.At(0) ?? -1) >= 0
                && !car.siren;
                var reach = late
                    ? VehicleRules.CAR_HALF.z + 0.6 + Math.Abs(v) * 0.45
                    : VehicleRules.CAR_HALF.z + 1.5 + Math.Abs(v) * 1.5;
                if (ahead < -VehicleRules.CAR_HALF.z || ahead > reach) continue;
                var side = Math.Abs(rel.side);
                if (side < CLEAR_SIDE)
                {
                    if (move)
                    {
                        // Out of the lane, to whichever side is nearer.
                        var r = RightOf(car);
                        var push = Math.Min(CLEAR_SIDE + 0.1 - side, (late ? 3 : 8) * Types.DT);
                        // The nearer side first; if another car is there, the far side; if both, stand still.
                        double near = rel.side >= 0 ? 1 : -1;
                        foreach (var dir in new List<double> { near, -near })
                        {
                            var to = new XZ { x = pos.x + r.x * push * dir, z = pos.z + r.z * push * dir };
                            if (InsideCar(world, to, car)) continue;
                            pos.x = to.x;
                            pos.z = to.z;
                            break;
                        }
                    }
                    return "dodge";
                }
                if (side < CLEAR_SIDE + 1.2) @out = "wait";
            }
            return @out;
        }

        /// <summary>Whether `p` is inside (or within a shoulder's width of) any car but `skip`.</summary>
        internal static bool InsideCar(World world, XZ p, Vehicle skip)
        {
            foreach (var c in world.cars.Each())
            {
                if (c == skip) continue;
                var rel = Relative(c, p);
                if (Math.Abs(rel.ahead) < VehicleRules.CAR_HALF.z + 0.4 && Math.Abs(rel.side) < CLEAR_SIDE) return true;
            }
            return false;
        }

        /// <summary>Shoulders of somebody walking by.</summary>
        internal const double WALKER_R = 0.25;

        /// <summary>
        /// A step along the walk. Cars that stand there (the officer's, or one waiting in the road), posts and walls
        /// are solid: they go round the nearer end, not through (Eric, Dec 24).
        /// </summary>
        internal static void StrollStep(World world, Walker w, XZ dir)
        {
            var step = w.speed * Types.DT;
            var was = new XZ { x = w.pos.x, z = w.pos.z };
            var solids = ColliderGrid.SolidsNearPoint(
                SharedInterior.LevelGeometry(world.level).solids,
                was.x,
                was.z,
                1
            );
            bool Move(double x, double z)
            {
                w.pos.x = was.x + x * step;
                w.pos.z = was.z + z * step;
                var ax = w.pos.x;
                var az = w.pos.z;
                VehicleRules.CollideCars(world, w.pos, WALKER_R);
                Player.Collide(w.pos, WALKER_R, solids, world.level.bounds);
                return V8.Hypot(w.pos.x - ax, w.pos.z - az) > 1e-6;
            }
            if (!Move(dir.x, dir.z)) return;
            if ((w.pos.x - was.x) * dir.x + (w.pos.z - was.z) * dir.z > step * 0.3) return;
            // Square on to it: along it instead, away from the middle of whatever it is.
            var side = new XZ { x = dir.z, z = -dir.x };
            XZ at = null;
            var least = double.PositiveInfinity;
            void Consider(double x, double z, double gap)
            {
                if (gap < least) (least, at) = (gap, new XZ { x = x, z = z });
            }
            foreach (var c in world.cars.Each())
            {
                var rel = Relative(c, was);
                var half = c.half ?? VehicleRules.CAR_HALF;
                Consider(
                    c.pos.x,
                    c.pos.z,
                    V8.Hypot(Math.Max(0, Math.Abs(rel.side) - half.x), Math.Max(0, Math.Abs(rel.ahead) - half.z))
                );
            }
            foreach (var s in solids.Each())
                Consider(
                    (s.minX + s.maxX) / 2,
                    (s.minZ + s.maxZ) / 2,
                    V8.Hypot(
                        Math.Max(Math.Max(0, s.minX - was.x), was.x - s.maxX),
                        Math.Max(Math.Max(0, s.minZ - was.z), was.z - s.maxZ)
                    )
                );
            double k = at != null && (was.x - at.x) * side.x + (was.z - at.z) * side.z < 0 ? -1 : 1;
            Move(side.x * k, side.z * k);
        }

        /// <summary>Walks every pedestrian along their loop.</summary>
        public static void UpdateWalkers(World world)
        {
            Crowd.NoteNoise(world);
            var walks = BrainLife.WalksOf(world.level);
            var waits = world.level.waits ?? new List<LevelWaits>();
            foreach (var (wi, w) in world.walkers.Entries())
            {
                if (w.stop != null && !CarHit.Reeling(world, Raycast.WalkerId(wi))) StreetWork.Step(world, w, wi);
                if (w.down == true)
                {
                    w.react = null;
                    Residents.OffPost(w);
                    continue;
                }
                if (w.stop != null && !CarHit.Reeling(world, Raycast.WalkerId(wi)) && StreetStop.StopStep(world, w, wi))
                    continue;
                if (w.post != null)
                {
                    if (!CarHit.Reeling(world, Raycast.WalkerId(wi))) Residents.PostStep(world, w);
                    continue;
                }
                // Wherever last tick's step, scare or dodge put them: not in a car.
                if (!CarHit.Reeling(world, Raycast.WalkerId(wi))) VehicleRules.CollideCars(world, w.pos, WALKER_R);
                if (CarHit.Reeling(world, Raycast.WalkerId(wi)))
                {
                    // Knocked off the wall they leaned on.
                    if (w.life != null) w.life.leans = null;
                    continue;
                }
                // Plan 16 N5: ducking, running, frozen or filming after a shot: not on the walk for now.
                if (w.react != null) BrainLife.LifeDisturbed(w);
                if (w.react != null && Crowd.ReactStep(world, w)) continue;
                // A car coming at them: jump out of its way, or wait at the kerb until it has passed.
                var threat = CarComing(world, w.pos);
                if (threat == "dodge") continue;
                if (threat == "wait" && !Js.Truthy(w.waitT))
                {
                    var p = walks.Find(x => x.id == w.walk)?.points.At(w.next);
                    if (p != null && CarComing(world, StepToward(w.pos, p, 0.6), false) != "clear") continue;
                }
                if (w.job != null)
                {
                    RoadworkRules.StandAbout(world, w, dir => StrollStep(world, w, dir));
                    continue;
                }
                // An officer has somebody stopped here: round the two of them, not between them and the officer.
                if (StreetStop.GiveRoom(world, w, wi, walks.Find(x => x.id == w.walk)?.points)) continue;
                // NPC life: errands, idling at a bench or a shop door, chats, keeping clear of you.
                if (!Js.Truthy(w.waitT) && BrainLife.LifeStep(world, w, wi)) continue;
                if (Js.Truthy(w.waitT))
                {
                    // Waiting: stand still (the walk cycle stops) until the time is up.
                    w.waitT = Math.Max(0, w.waitT.Value - Types.DT);
                    if (!Js.Truthy(w.waitT))
                    {
                        w.pose = null;
                        w.waitCool = 25;
                    }
                    continue;
                }
                if (Js.Truthy(w.waitCool)) w.waitCool = Math.Max(0, w.waitCool.Value - Types.DT);
                else
                {
                    foreach (var k in waits.Each())
                    {
                        if (!RunsNow(world, k.when) || V8.Hypot(k.at.x - w.pos.x, k.at.z - w.pos.z) > 0.35) continue;
                        // How long is picked from the tick and the walker, not the dice, so it can't shift a run.
                        var u = Js.Ushr((world.tick + wi * 977) * 2654435761d, 0) / 4294967296d;
                        w.waitT = k.secs[0] + (k.secs[1] - k.secs[0]) * u;
                        w.pose = k.pose;
                        break;
                    }
                }
                if (Js.Truthy(w.waitT)) continue;
                var pts = walks.Find(x => x.id == w.walk)?.points;
                if (pts == null) continue;
                var p1 = pts[(int)w.next];
                if (V8.Hypot(p1.x - w.pos.x, p1.z - w.pos.z) < 0.5)
                {
                    w.next = (w.next + 1) % pts.Count;
                    p1 = pts[(int)w.next];
                }
                var dx = p1.x - w.pos.x;
                var dz = p1.z - w.pos.z;
                var d = Js.Or(V8.Hypot(dx, dz), 1);
                StrollStep(world, w, new XZ { x = dx / d, z = dz / d });
                w.yaw = SharedMath.WrapAngle(
                    w.yaw + SharedMath.WrapAngle(V8.Atan2(dx, dz) - w.yaw) * Math.Min(1, 6 * Types.DT)
                );
                w.phase += Types.DT * 7;
            }
        }

        /// <summary>The ambient car pulled over at the curb, waiting for the officer, if any.</summary>
        public static Vehicle PulledOver(World world)
        {
            return world.cars.Find(c => c.ai?.mode == "stopped");
        }

        /// <summary>Marks a car near `from` (between `min` and `max` metres away) as speeding. Returns it, if any.</summary>
        public static Vehicle PickViolator(World world, XZ from, double min, double max)
        {
            var options = world.cars.FindAll(
                c =>
                {
                    if (c.ai == null || c.ai.mode != "drive" || c.ai.violator) return false;
                    var d = V8.Hypot(c.pos.x - from.x, c.pos.z - from.z);
                    return d >= min
                    && d <= max;
                }
            );
            if (options.Count == 0) return null;
            var car = world.rng.Pick(options);
            car.ai.violator = true;
            world.events.Add(new SimEvent { t = world.t, type = "violation", id = car.id });
            return car;
        }
    }
}
