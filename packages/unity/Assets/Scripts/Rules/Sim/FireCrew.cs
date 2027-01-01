// From packages/sim/src/fireCrew.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FireMan
    {
        public Vec3 pos;
        public double yaw;
        public string act;
        /// <summary>When he started doing it.</summary>
        public double since;
        public List<Vec3> path;
        /// <summary>In the engine: not out yet, or back in.</summary>
        public bool gone;
        /// <summary>Off the ground: on the roof, or jumping.</summary>
        public double? up;
        /// <summary>When he gets out.</summary>
        public double outAt;
        /// <summary>Where he works, when he has one place.</summary>
        public Vec3 spot;
        /// <summary>Can't be knocked over again before this.</summary>
        public double dryUntil;
        /// <summary>The last clear floor his body was on: where he gets up when it came to rest against a wall.</summary>
        public XZ clear;
        /// <summary>Running: how fast he is going now, and which way. Missing when he stands.</summary>
        public FireManRun run;
        /// <summary>On the ground this long, when it was a car.</summary>
        public double? lieFor;
        /// <summary>Buckets: full.</summary>
        public bool? full;
        /// <summary>On the medics' stretcher: how high (m).</summary>
        public double? ride;
        /// <summary>Hoses: which fire he is on, until when, where the water is coming down, and a whirl he can't stop.</summary>
        public FireManAim aim;
        public FireManSpin spin;
    }

    public sealed partial class FireManRun
    {
        public double v;
        public double dir;
        public double t;
    }

    public sealed partial class FireManAim
    {
        public double fire;
        public double until;
    }

    public sealed partial class FireManSpin
    {
        public double from;
        public double yaw;
        public double dir;
    }

    public sealed partial class FireCrew
    {
        public string phase;
        public double since;
        public double dueAt;
        public double fire;
        public Vec3 at;
        public Lane lane;
        public bool? laneKnown;
        public Vec3 @base;
        public List<FireMan> men;
        /// <summary>`by`: the officer who holds it, by index.</summary>
        public List<FrameFireCrewJets> jets;
        public double nextYell;
        public List<double> said;
        /// <summary>When an officer was last soaked, by index.</summary>
        public List<double?> wet;
        /// <summary>Hoses nobody has hold of, and who is not knocked over again yet by a hose of ours (`hoseHold.ts`).</summary>
        public List<LooseHose> loose;
        public Table<double?> doused;
        /// <summary>When the wrong bucket goes on.</summary>
        public double? oops;
        /// <summary>When everybody next goes round, and which way.</summary>
        public double? swapAt;
        public double? swapDir;
        public double? swapped;
        /// <summary>When one of them last went over from the water.</summary>
        public double? fellAt;
        /// <summary>They have the measure of it.</summary>
        public bool? beaten;
        /// <summary>This is one of the times it wins, and when they noticed.</summary>
        public bool? doomed;
        public double? lost;
        /// <summary>When the fire next makes a run for the engine, and the line that did.</summary>
        public double? runAt;
        public double? run;
        public double? savedAt;
        /// <summary>How many were alight, to notice one more.</summary>
        public double? alight;
        /// <summary>Hoses and buckets when missing. And where the gun on the roof is pointed.</summary>
        public string fight;
        public XZ gun;
    }

    public sealed partial class FireCrewRulesShape
    {
        public double t;
        public string type;
        public Vec3 at;
        public Vec3 dir;
    }

    public sealed partial class Front
    {
        public Vec3 pos;
        public double yaw;
        public bool gone;
        public string act;
        public List<object> path;
    }

    public sealed partial class UntilWallResult
    {
        public double end;
        public bool? hit;
    }

    public sealed partial class Lines
    {
        public double n;
        public double man;
        public string when;
        public string text;
    }

    public sealed partial class Fit
    {
        public FireMan m;
        public double i;
    }

    public static class FireCrewRules
    {
        /// <summary>Id of the engine in `world.cars`, and half its size.</summary>
        public const string ENGINE = "engine";

        public static readonly XZ ENGINE_HALF = new XZ { x = 1.15, z = 3.6 };

        /// <summary>Seconds from the call to it pulling up.</summary>
        public const double FIRE_ETA = 13;

        /// <summary>They come to a fire the officer has dealt with too, once the scene's own talk about it is over.</summary>
        internal const double LATE_ETA = 16;

        public const double CREW = 12;

        internal const double CAPTAIN = 0;

        internal const double HOSE_A = 1;

        internal const double BACK_A = 2;

        internal const double HOSE_B = 3;

        internal const double BACK_B = 4;

        public const double LOOSE = 5;

        internal const double BUCKET_A = 6;

        internal const double BUCKET_B = 7;

        internal const double CAN = 8;

        internal const double PANICKER = 9;

        internal const double AXE = 10;

        internal const double LATE = 11;

        /// <summary>The ones with a nozzle in their hands.</summary>
        public static readonly List<double> STREAMS = new List<double> { HOSE_A, HOSE_B, LOOSE };

        internal const double DRIVE_SPEED = 12;

        internal const double BRAKE = 5;

        internal const double RUN = 4.3;

        internal const double RADIUS = 0.28;

        /// <summary>Water: speed off the nozzle, and how much of a fire's heat a second of it takes, dead on.</summary>
        internal const double HOSE_SPEED = 13;

        public const double HOSE_COOL = 0.085;

        internal const double BUCKET_COOL = 0.07;

        internal const double CAN_COOL = 0.02;

        internal const double NOZZLE_Y = 0.85;

        /// <summary>The gun on the roof: how fast it throws, and the number its three jets start at.</summary>
        internal const double GUN_SPEED = 15;

        public const double GUN = 20;

        public const double TALL = 1.5;

        internal const double HIT_R = 0.42;

        /// <summary>They go on hosing this long after it is out, and are this long packing up at most.</summary>
        internal const double SOAK_S = 9;

        internal const double PACK_S = 12;

        /// <summary>After this long they have got the measure of it: it stops spreading, and the water starts to tell.</summary>
        internal const double BEATEN_S = 26;

        /// <summary>Nobody works at one fire longer than this: it is out by then whatever they have done.</summary>
        internal const double GIVE_UP_S = 75;

        /// <summary>How often it gets the better of them, and how long that takes to sink in.</summary>
        internal const double LOSE = 0.04;

        internal const double LOST_S = 30;

        /// <summary>Seconds between everybody being sent round to the other side.</summary>
        internal static readonly List<double> SWAP_S = new List<double> { 16, 21 };

        internal const double FIRST_SWAP_S = 12;

        /// <summary>At least this long between two of them going over, so that each is a joke and not a heap.</summary>
        internal const double FALL_GAP_S = 2.6;

        /// <summary>How quickly a man gets up to speed (m/s a second), and how fast he can change direction (rad/s).</summary>
        internal const double PICK_UP = 11;

        internal const double TURN = 8;

        /// <summary>A nozzle swung right round, with him on it.</summary>
        internal const double SPIN_S = 1.5;

        public static void UpdateFireCrew(World world)
        {
            var c = world.fireCrew;
            if (c == null || c.phase == "gone")
            {
                Dispatch(world);
                return;
            }
            var car = world.cars.Find(x => x.id == ENGINE);
            c.jets = new List<FrameFireCrewJets>();
            switch (c.phase)
            {
                case "enRoute":
                    Arrive(world, c);
                    return;
                case "driving":
                    Drive(world, c, car);
                    return;
                case "leaving":
                    Leave(world, c, car);
                    break;
                default:
                    Work(world, c, car);
                    break;
            }
            HoseHoldRules.UpdateHoses(world, c);
            Yelling(world, c);
        }

        /// <summary>The way there on foot, and none at all when there isn't one: nobody goes through a wall to get to a fire.</summary>
        internal static List<Vec3> Route(World world, Vec3 from, Vec3 to)
        {
            var way = Nav.FindPath(world.level, from, to);
            return way != null ? EmsCrew.AroundCars(world, from, way) : new List<Vec3>();
        }

        internal static bool ClearOfCars(World world, Vec3 p) =>
            !world.cars.Exists(v => Far(v.pos, p) < (v.half?.z ?? 2.4) + 0.3);

        /// <summary>Somewhere to stand and fight it from: on his feet, able to get there, and nothing but air in between.</summary>
        internal static bool Fits(World world, FireCrew c, Vec3 p, Vec3 at = null)
        {
            at ??= c.at;
            if (!EmsCrew.Standable(world, p) || FuelRules.Walled(world, p, at, 0.9)) return false;
            if (!ClearOfCars(world, p)) return false;
            var way = Nav.FindPath(world.level, c.@base, p);
            var end = way?.FromEnd(1);
            if (end == null || Far(end, p) > 0.4) return false;
            double @long = 0;
            way.Reduce(c.@base, (a, b) => Js.Then(@long += Far(a, b), b));
            return @long < Far(c.@base, p) * 1.7 + 8;
        }

        internal static Fire FireOf(World world, FireCrew c) => world.fires?.Find(f => f.id == c.fire);

        /// <summary>Everything still alight that came from the fire they were sent to.</summary>
        internal static List<Fire> Blaze(World world, FireCrew c)
        {
            var f = FireOf(world, c);
            return f != null
                ? Fires.Family(world, f).FindAll(x => Fires.Burning(x) && !Js.Truthy(x.on))
                : new List<Fire>();
        }

        internal static Fire Nearest(List<Fire> fires, Vec3 p) =>
            fires.Reduce(
                (Fire)null,
                (a, b) => a != null && V8.Hypot(a.x - p.x, a.z - p.z) <= V8.Hypot(b.x - p.x, b.z - p.z) ? a : b
            );

        internal static void SetPhase(World world, FireCrew c, string phase)
        {
            c.phase = phase;
            c.since = world.t;
        }

        // ---------------------------------------------------------------- the call
        internal static void Dispatch(World world)
        {
            if (world.mission.ended) return;
            // A scene's own fire is left to the officer first: it is his moment, and they turn up after it.
            var f = world.fires?.Find(
                x => x.called != true
                && (Js.Truthy(x.piece) ? !Fires.Burning(x) || world.t - x.litAt > 60 : Fires.Burning(x))
            );
            if (f == null) return;
            f.called = true;
            world.fireCrew = new FireCrew {
                phase = "enRoute",
                since = world.t,
                dueAt = world.t + (Js.Truthy(f.piece) ? LATE_ETA : FIRE_ETA),
                fire = f.id,
                at = new Vec3 { x = f.x, y = f.y, z = f.z },
                @base = new Vec3 { x = f.x, y = 0, z = f.z },
                men = new List<FireMan>(),
                jets = new List<FrameFireCrewJets>(),
                nextYell = 0,
                said = new List<double>(),
                wet = new List<double?>(),
            };
            MissionRules.Radio(world, f.cause == "bin" ? FireCrewLines.FIRE_RADIO.bin : FireCrewLines.FIRE_RADIO.fire);
        }

        internal static void Arrive(World world, FireCrew c)
        {
            if (world.mission.ended) return;
            if (c.laneKnown != true)
            {
                c.lane = Backup.PlanLane(world, c.at, ENGINE_HALF);
                c.laneKnown = true;
            }
            var lane = c.lane;
            var travel = lane != null ? lane.length / (DRIVE_SPEED * 0.8) + 2 : 0;
            if (world.t < c.dueAt - travel) return;
            if (lane != null)
            {
                var car = VehicleRules.NewCar(ENGINE, lane.start, lane.yaw, false);
                // Driven by itself and nobody else's car, exactly like the ambulance.
                car.ambulance = true;
                car.engine = true;
                car.half = new XZ(ENGINE_HALF);
                car.lights = true;
                car.siren = true;
                car.color = 0xc22a20;
                world.cars.Add(car);
                SetPhase(world, c, "driving");
                return;
            }
            c.@base = Backup.WalkInPoint(world, c.at);
            // Somebody's car may be standing on it.
            if (!EmsCrew.Standable(world, c.@base) || !ClearOfCars(world, c.@base))
            {
                for (int k = 0; k < 40; k++)
                {
                    var p = EmsCrew.Ahead(c.@base, k * 2.4, 1 + k * 0.12);
                    if (!EmsCrew.Standable(world, p)
                        || !ClearOfCars(world, p)
                        || Nav.FindPath(world.level, p, c.at) == null)
                        continue;
                    c.@base = p;
                    break;
                }
            }
            OnScene(world, c, null);
        }

        internal static void Drive(World world, FireCrew c, Vehicle car)
        {
            var lane = c.lane;
            if (car == null || lane == null)
            {
                SetPhase(world, c, "gone");
                return;
            }
            var left = (lane.stop.x - car.pos.x) * V8.Sin(car.yaw) + (lane.stop.z - car.pos.z) * V8.Cos(car.yaw);
            var room = Math.Min(left, VehicleRules.ClearOfPeople(world, car, 1) - 1);
            var want = room > 0.3 ? Math.Min(DRIVE_SPEED, Math.Sqrt(2 * BRAKE * room)) : 0;
            var throttle = Math.Max(-1, Math.Min(1, (want - car.speed) * 0.7));
            if (want == 0 && car.speed > 0.2) throttle = -1;
            var stopped = left <= 0.3 && Math.Abs(car.speed) < 0.3 || world.t - c.since > 25;
            car.input = new VehicleInput { throttle = stopped ? 0 : throttle, steer = 0 };
            if (!stopped) return;
            car.siren = false;
            car.speed = 0;
            // The side of it that has a way to the fire.
            var sides = new List<double> { 1, -1 }.ConvertAll(
                k => VehicleRules.CarPoint(car, new XZ { x = k * (ENGINE_HALF.x + 0.6), z = 1.2 })
            );
            c.@base = sides.Find(
                p => EmsCrew.Standable(world, p)
                && Nav.FindPath(world.level, p, c.at) != null
            ) ?? sides[0];
            OnScene(world, c, car);
        }

        /// <summary>Where man `i` gets out: both cab doors, both crew doors and the back step.</summary>
        internal static Vec3 Door(World world, FireCrew c, Vehicle car, double i)
        {
            if (car == null)
            {
                var p = EmsCrew.Ahead(c.@base, i * 2.4, 0.3 + i % 3 * 0.3);
                return Nav.Walkable(world.level, c.@base, p) ? p : new Vec3(c.@base);
            }
            var x = (Js.Truthy(i % 2) ? 1 : -1) * (ENGINE_HALF.x + 0.6);
            var z = i % 4 < 2 ? 2.4 : 1.1;
            var back = new XZ { x = x * 0.4, z = -ENGINE_HALF.z - 0.7 };
            // A door that opens onto a wall is no good to him: the other side, or the back step.
            var ways = i >= 8
                ? new List<XZ> { back, new XZ { x = x, z = z }, new XZ { x = -x, z = z } }
                : new List<XZ> { new XZ { x = x, z = z }, new XZ { x = -x, z = z }, back };
            var ok = ways.ConvertAll(o => VehicleRules.CarPoint(car, o)).Find(
                p => EmsCrew.Standable(world, p)
                && Nav.FindPath(world.level, p, c.@base) != null
            );
            return ok ?? new Vec3(c.@base);
        }

        internal static void OnScene(World world, FireCrew c, Vehicle car)
        {
            world.events.Add(new SimEvent { t = world.t, type = "fireCrew", phase = "arrived" });
            SetPhase(world, c, "work");
            var from = car != null ? car.pos : c.@base;
            // The scene's own fire was put out before they got here. It thinks again when it sees them.
            var f = FireOf(world, c);
            if (Js.Truthy(f?.piece) && !Fires.Burning(f))
            {
                var again = Fires.LightFire(
                    world,
                    new LightFireF { x = f.x, y = 0, z = f.z, size = Math.Max(1.25, f.size), cause = "pump" }
                );
                if (again != null)
                {
                    again.root = f.id;
                    again.called = true;
                    again.heat = 1.1;
                    again.creepAt = world.t + 2;
                    c.fire = again.id;
                }
            }
            // Two hoses side on to the way they came in, so they have each other in the line of fire.
            var home = EmsCrew.Towards(c.at, from);
            Vec3 Spot(double off, double d)
            {
                foreach (var near in new List<double> { d, d * 0.8, d * 1.2, d * 0.6, d * 0.45 })
                {
                    foreach (var k in new List<double> {
                        0,
                        0.35,
                        -0.35,
                        0.7,
                        -0.7,
                        1.1,
                        -1.1,
                        1.7,
                        -1.7,
                        2.4,
                        -2.4,
                        3.1,
                    })
                    {
                        var p = EmsCrew.Ahead(c.at, home + off + k, near);
                        if (Fits(world, c, p)) return p;
                    }
                }
                // Nowhere to see it from: as near as he can get.
                return Route(world, c.@base, c.at).FromEnd(1) ?? new Vec3(c.@base);
            }
            var spots = new Table<Vec3> {
                [CAPTAIN] = Spot(0.15, 7),
                [HOSE_A] = Spot(-0.75, 5.6),
                [BACK_A] = Spot(-0.8, 6.5),
                [HOSE_B] = Spot(0.85, 5.4),
                [BACK_B] = Spot(0.9, 6.3),
                [LOOSE] = Spot(-1.7, 6.2),
                [CAN] = Spot(1.7, 2.6),
                [AXE] = ToChop(world, c.at, c.@base) ?? Spot(2.6, 4),
                [LATE] = Spot(0.4, 5.4),
            };
            c.men = Js.Range<FireMan>(
                CREW,
                (_, i) =>
                {
                    var pos = new Vec3(Door(world, c, car, i)) { y = 0 };
                    return new FireMan {
                        pos = pos,
                        yaw = EmsCrew.Towards(pos, c.at),
                        act = "run",
                        since = world.t,
                        path = new List<Vec3>(),
                        gone = true,
                        outAt = world.t + 0.15 + (i == LATE ? 9 : Math.Floor(i / 3) * 0.55 + i % 3 * 0.17),
                        dryUntil = 0,
                        spot = spots[i] != null ? spots[i] : null,
                        full = i == BUCKET_A || i == BUCKET_B ? true : (bool?)null,
                    };
                }
            );
            c.nextYell = world.t + 0.3;
            c.swapAt = world.t + FIRST_SWAP_S;
            c.swapDir = world.rng.Next() < 0.5 ? 1 : -1;
            c.alight = Blaze(world, c).Count;
            c.runAt = world.t + world.rng.Range(8, 13);
            // Only a fire of their own making can beat them, and only one with an engine there to lose.
            if (car != null && Js.Truthy(c.alight) && !Js.Truthy(FireOf(world, c)?.piece) && world.rng.Next() < LOSE)
                c.doomed = true;
            c.fight = PickFight(world, c, car);
        }

        /// <summary>This is one of the times it beats them (for looking at it in the preview, and for the tests).</summary>
        public static void DoomCrew(World world)
        {
            var c = world.fireCrew;
            if (c?.phase != "work") return;
            c.doomed = true;
            if (c.fight != "hoses") SetFight(world, "hoses");
        }

        /// <summary>Has them do it this way (the preview and the tests again).</summary>
        public static void SetFight(World world, string how)
        {
            var c = world.fireCrew;
            if (!Js.Truthy(c?.men.Count)) return;
            ToHoses(world, c, world.cars.Find(x => x.id == ENGINE));
            c.fight = how;
        }

        /// <summary>Everybody round to the other side: a big step round the ring, all the same way, whatever they are holding.</summary>
        internal static void Swap(World world, FireCrew c)
        {
            var live = Blaze(world, c);
            if (live.Count == 0) return;
            // The ring goes round whatever is burning hardest now.
            var main = live.Reduce((a, b) => b.heat * b.size > a.heat * a.size ? b : a);
            c.fire = main.id;
            var old = c.at;
            c.at = new Vec3 { x = main.x, y = main.y, z = main.z };
            var dir = c.swapDir ?? 1;
            var by = world.rng.Range(1.1, 1.7) * dir;
            c.men.ForAll(
                (m, i) =>
                {
                    if (m.spot == null || i == AXE || m.gone) return;
                    var a = EmsCrew.Towards(old, m.spot);
                    var d = i == CAN ? 2.6 : Math.Max(4.6, Far(m.spot, old));
                    foreach (var k in new List<double> { 1, 0.8, 1.2, 0.55, 1.5, 0.3, 0 })
                    {
                        var p = EmsCrew.Ahead(c.at, a + by * k, d);
                        if (!Fits(world, c, p)) continue;
                        m.spot = p;
                        break;
                    }
                    // Round the outside, not through the middle of it.
                    var start = EmsCrew.Towards(c.at, m.pos);
                    var turn = SharedMath.WrapAngle(EmsCrew.Towards(c.at, m.spot) - start);
                    var way = Js.Sign(turn) == dir || Math.Abs(turn) < 0.5 ? turn : turn + dir * Math.PI * 2;
                    var steps = Math.Max(1, Math.Ceiling(Math.Abs(way) / 0.6));
                    var arc = Js.Range<Vec3>(steps, (_, n) => EmsCrew.Ahead(c.at, start + way * (n + 1) / steps, d));
                    var clear = arc.Every(
                        (p, n) => Nav.Walkable(world.level, Js.Truthy(n) ? arc[(int)(n - 1)] : m.pos, p)
                    );
                    m.path = Math.Abs(way) < 4.4 && clear ? arc : Route(world, m.pos, m.spot);
                }
            );
            if (world.rng.Next() < 0.3) c.swapDir = dir == 1 ? -1 : 1;
            c.swapped = world.t;
            Yell(world, c, CAPTAIN, "swap");
            c.nextYell = world.t + 0.5;
        }

        /// <summary>The fire makes a run for their engine, once or twice a visit. They stop it. Nearly always.</summary>
        internal static string Running(World world, FireCrew c, List<Fire> live, Vehicle car, double on)
        {
            var line = world.fireLines?.Find(l => l.id == c.run);
            if (line?.end == "there") return "there";
            if (line != null && !Js.Truthy(line.end)) return "on";
            if (c.run != null && c.savedAt == null && c.doomed != true)
            {
                c.savedAt = world.t;
                c.nextYell = world.t + 0.1;
            }
            if (car == null || live.Count == 0 || c.runAt == null || world.t < c.runAt.Value) return "none";
            // The one that will get there waits until they are worn out.
            if (c.doomed == true && on < LOST_S - 12) return "none";
            c.runAt = null;
            // From the nearest one that has a clear way there: something in front of the first is no reason not to.
            var sorted = new List<Fire>(live).SortJs(
                (a, b) => V8.Hypot(a.x - car.pos.x, a.z - car.pos.z) - V8.Hypot(b.x - car.pos.x, b.z - car.pos.z)
            );
            if (!sorted.Exists(f => Fires.RunLine(world, f, BesideEngine(car, f), "engine", c.doomed ?? false)))
                return "none";
            // (Every try takes a number: the line that did start is the last one.)
            c.run = world.fireLines.FromEnd(1).id;
            c.savedAt = null;
            c.nextYell = world.t + 0.2;
            if (c.beaten != true && c.doomed != true && world.rng.Next() < 0.4)
                c.runAt = world.t + world.rng.Range(20, 26);
            return "on";
        }

        /// <summary>The spot by the side of the engine nearest a fire.</summary>
        internal static Vec3 BesideEngine(Vehicle car, Fire f)
        {
            var l = EmsCrew.Towards(car.pos, f);
            var s = V8.Sin(l - car.yaw);
            var k = V8.Cos(l - car.yaw);
            var x = ENGINE_HALF.x;
            var z = ENGINE_HALF.z;
            var @out = Math.Min(x / Math.Max(0.01, Math.Abs(s)), z / Math.Max(0.01, Math.Abs(k))) + 0.35;
            return EmsCrew.Ahead(car.pos, l, @out);
        }

        /// <summary>It has beaten them. Their own engine is alight, and that is that.</summary>
        internal static void Lose(World world, FireCrew c, Vehicle car)
        {
            c.lost = world.t;
            var lit = Fires.LightFire(
                world,
                new LightFireF { x = car.pos.x, y = 2.1, z = car.pos.z, size = 0.9, cause = "car" }
            );
            if (lit != null)
            {
                lit.on = ENGINE;
                lit.called = true;
            }
            foreach (var m in c.men) m.path = new List<Vec3>();
            Yell(world, c, CAPTAIN, "lost");
            c.nextYell = world.t + 0.5;
        }

        /// <summary>Something near the fire to take an axe to: a parked car, a bin, a sign. Not the thing on fire.</summary>
        internal static Vec3 ToChop(World world, Vec3 at, Vec3 from)
        {
            Spots best = null;
            foreach (var b in FuelRules.Solids(world))
            {
                if (!Js.Truthy(b.tag)
                    || !Js.Re(@"^(car|trashcan|bin|prop|streetprop|pump|furniture:\w+)$", "").IsMatch(b.tag)
                    || b.center.y - b.half.y > 0.5)
                    continue;
                var d = V8.Hypot(b.center.x - at.x, b.center.z - at.z);
                if (d < 3 || d > 11 || best != null && d >= best.d) continue;
                var l = V8.Hypot(at.x - b.center.x, at.z - b.center.z);
                var ux = (at.x - b.center.x) / l;
                var uz = (at.z - b.center.z) / l;
                var @out = Math.Min(
                    b.half.x / Math.Max(0.01, Math.Abs(ux)),
                    b.half.z / Math.Max(0.01, Math.Abs(uz))
                ) + 0.6;
                var p = new Vec3 { x = b.center.x + ux * @out, y = 0, z = b.center.z + uz * @out };
                if (EmsCrew.Standable(world, p) && Nav.FindPath(world.level, from, p) != null)
                    best = new Spots { p = p, d = d };
            }
            return best?.p;
        }

        // ---------------------------------------------------------------- working
        internal static void Doing(World world, FireMan m, string act)
        {
            if (m.act == act) return;
            // Off the roof with him: the body falls from up there.
            if (act == "fallen" || act == "tased" || act == "down") m.up = null;
            m.act = act;
            m.since = world.t;
        }

        internal static void Face(FireMan m, double yaw, double rate = 9)
        {
            m.yaw = SharedMath.WrapAngle(m.yaw + SharedMath.WrapAngle(yaw - m.yaw) * (1 - V8.Exp(-rate * Types.DT)));
        }

        internal static double Far(Vec3 a, Vec3 b) => V8.Hypot(a.x - b.x, a.z - b.z);

        /// <summary>
        /// One step of a run by somebody with weight: he gets up to speed, leans into the corners instead of turning on
        /// the spot, and slows for the last bit. Against a wall or a car he goes the plain way, straight at the corner.
        /// </summary>
        internal static WalkStepResult Stride(World world, FireMan m, double speed)
        {
            var next = m.path[0];
            var to = EmsCrew.Towards(m.pos, next);
            var fresh = m.run == null || world.t - m.run.t > 0.1;
            var r = m.run ??= new FireManRun { v = 0, dir = to, t = 0 };
            if (fresh)
            {
                r.v = 1;
                r.dir = to;
            }
            r.t = world.t;
            var d = Far(m.pos, next);
            var off = SharedMath.WrapAngle(to - r.dir);
            r.dir = SharedMath.WrapAngle(r.dir + Math.Max(-TURN * Types.DT, Math.Min(TURN * Types.DT, off)));
            var left = SharedMath.WrapAngle(to - r.dir);
            // Slower in a tight corner, and for the last step of the way.
            var want = Math.Min(
                speed * Math.Max(0.3, V8.Cos(Math.Min(1.4, Math.Abs(left)))),
                m.path.Count == 1 ? 1.3 + d * 4.5 : speed
            );
            r.v += Math.Max(-PICK_UP * 1.6 * Types.DT, Math.Min(PICK_UP * Types.DT, want - r.v));
            // Round the corner a little early, where the way on is open.
            if (m.path.Count > 1 && d < 0.55 && Nav.Walkable(world.level, m.pos, m.path[1])) m.path.Shift();
            if (Math.Abs(left) > 0.05 && d > 0.5)
            {
                var ahead_ = EmsCrew.Ahead(m.pos, r.dir, r.v * Types.DT);
                if (EmsCrew.Standable(world, ahead_) && Nav.Walkable(world.level, m.pos, ahead_))
                {
                    WalkRules.WalkStep(world, m.pos, new List<Vec3> { ahead_ }, r.v + 0.01, RADIUS, true);
                    return new WalkStepResult { yaw = r.dir, arrived = false };
                }
                r.dir = to;
            }
            return WalkRules.WalkStep(world, m.pos, m.path, r.v, RADIUS, true);
        }

        internal static bool Go(World world, FireMan m, string act, double? speedGiven = null)
        {
            double speed = speedGiven ?? RUN;
            if (m.path.Count == 0) return true;
            // Shoved, punched or clipped by a car: finding their feet first.
            if (CarHit.Reeling(world, $"fire:{Js.Str(world.fireCrew.men.IndexOf(m))}")) return false;
            Doing(world, m, act);
            // They do not knock. That is what the axe is for.
            Doors.BurstDoors(world, m.pos);
            var was = new Vec3(m.pos);
            // A corner on their way that is in the paint of a car: next to it is near enough.
            // One further on that he can skip, he skips: he used to shake on the spot at the corner of the engine, trying
            // to get to a point in the middle of it (Eric, Dec 26: "more smooth").
            bool InPaint(Vec3 p) => world.cars.Exists(c => EmsCrew.Clearance(c, p) < RADIUS);
            while (m.path.Count > 1 && InPaint(m.path[0])) m.path.Shift();
            if (Far(m.pos, m.path[0]) < 0.9 && InPaint(m.path[0])) m.path.Shift();
            if (m.path.Count == 0) return true;
            var part1 = Stride(world, m, speed);
            var yaw = part1.yaw;
            var arrived = part1.arrived;
            RoundCar.RoundCars(world, was, m.pos, m.path.At(0), speed);
            VehicleRules.CollideCars(world, m.pos, RADIUS);
            var dx = m.pos.x - was.x;
            var dz = m.pos.z - was.z;
            Face(m, V8.Hypot(dx, dz) > 0.02 ? V8.Atan2(dx, dz) : yaw);
            return arrived;
        }

        internal static void Work(World world, FireCrew c, Vehicle car)
        {
            var f = FireOf(world, c);
            var on = world.t - c.since;
            if (c.phase == "work")
            {
                if (on > GIVE_UP_S)
                {
                    foreach (var x in Blaze(world, c))
                    {
                        if (Js.Truthy(x.piece))
                            world.pieces = new Table<PieceState>(world.pieces) {
                                [x.piece] = new PieceState { set = "out", t = world.t },
                            };
                        Fires.PutOut(world, x);
                    }
                }
                // Out already when they got here: that is no reason not to hose it.
                var live = Blaze(world, c);
                if (c.doomed != true && on > BEATEN_S) c.beaten = true;
                var run = Running(world, c, live, car, on);
                if (c.doomed == true
                    && live.Count != 0
                    && car != null
                    && (run == "there"
                    || on > LOST_S
                    && run == "none"))
                {
                    Lose(world, c, car);
                    SetPhase(world, c, "pack");
                }
                else if (live.Count != 0)
                {
                    if (live.Count > (c.alight ?? 0) && c.nextYell > world.t) c.nextYell = world.t;
                    // The one they were on is out, or it is simply time.
                    var next = f != null && !Fires.Burning(f) ? (c.swapped ?? 0) + 7 : c.swapAt ?? 0;
                    // Not while they have the truck to save.
                    if (!Js.Truthy(f?.piece) && world.t >= next && on > 5 && run == "none")
                    {
                        Swap(world, c);
                        c.swapAt = world.t + world.rng.Range(SWAP_S[0], SWAP_S[1]);
                    }
                }
                else if (f == null || !Fires.Burning(f) && on > (f.outAt.Value < c.since ? 6 : 0))
                {
                    SetPhase(world, c, "soak");
                    // Nothing left to run from: what was on its way somewhere goes out, or it would light that behind their backs.
                    foreach (var l in world.fireLines ?? new List<FireLine>()) l.end ??= "cut";
                    c.nextYell = world.t + 0.4;
                }
                // One of the buckets came off the wrong shelf. It goes on as soon as they are winning.
                if (f != null
                    && Fires.Burning(f)
                    && f.flared != true
                    && !Js.Truthy(f.piece)
                    && c.oops == null
                    && on > 9
                    && f.heat < 0.65)
                    c.oops = world.t;
            }
            else if (c.phase == "soak" && on > SOAK_S && !world.officers.Exists(o => o.hose != null))
            {
                SetPhase(world, c, "pack");
                world.events.Add(new SimEvent { t = world.t, type = "fireCrew", phase = "off" });
                foreach (var m in c.men) m.path = new List<Vec3>();
            }
            c.men.ForAll(
                (m, i) =>
                {
                    if (m.gone && m.outAt > 0 && world.t >= m.outAt)
                    {
                        m.gone = false;
                        m.outAt = 0;
                        Doing(world, m, "run");
                        if (m.spot != null) m.path = Route(world, m.pos, m.spot);
                    }
                    if (m.gone || m.act == "down") return;
                    if (Flat(m))
                    {
                        var was = m.clear;
                        var ok = EmsCrew.Standable(world, m.pos)
                        && !(was != null
                        && FuelRules.Walled(world, was, m.pos, 0.9));
                        if (ok) m.clear = new XZ { x = m.pos.x, z = m.pos.z };
                        if (world.t - m.since <= FlatFor(m)) return;
                        if (!ok && was != null) m.pos.Assign(was);
                        Doing(world, m, "getUp");
                        return;
                    }
                    m.clear = null;
                    if (m.act == "getUp" && world.t - m.since < FireCrewPose.GET_UP_S) return;
                    if (c.phase == "pack") ClimbDown(world, c, car, m, i);
                    m.up = null;
                    if (c.phase == "pack") Pack(world, c, car, m, i);
                    else if (Lent(world, c, m, i)) return;
                    else if (OtherWay(world, c, car, m, i)) return;
                    else Role(world, c, f, m, i);
                }
            );
            RoomForAll(world, c);
            var at = c.phase == "work" || c.phase == "soak";
            if (c.fight == "blanket" && at)
            {
                // Four of them will do.
                var s = world.fireWays?.sheet;
                var held = FireWaysRules.BLANKET_MEN.Filter(
                    (i, n) => Up(c.men[(int)i])
                    && (s == null
                    || Far(c.men[(int)i].pos, FireWaysRules.CornerOf(s, n)) < 1.5)
                );
                var fine = FireWaysRules.UpdateSheet(
                    world,
                    c.@base,
                    Blaze(world, c),
                    held.Count >= 4,
                    from =>
                    {
                        foreach (var p in CarHit.OnFoot(world))
                        {
                            if (Far(p.pos, from) < 3.1)
                            {
                                var l = Js.Or(Far(p.pos, from), 1);
                                CarHit.BowlOver(
                                    world,
                                    p,
                                    new XZ { x = (p.pos.x - from.x) / l, z = (p.pos.z - from.z) / l },
                                    5,
                                    "blanket"
                                );
                            }
                        }
                    }
                );
                if (!fine) ToHoses(world, c, car);
            }
            else if (c.fight == "cannon" && at) Cannon(world, c, car);
            else PumpWater(world, c, f);
            if (!at)
            {
                if (world.fireWays != null) world.fireWays.sheet = null;
            }
            // (Counted afresh: `on` is from before this very tick may have started the packing up.)
            var packing = world.t - c.since;
            if (c.phase == "pack" && (!Js.Truthy(c.lost) || packing > 2))
            {
                var waiting = c.men.Some((m, i) => i != PANICKER && !m.gone && m.act != "down");
                if (!waiting || packing > PACK_S)
                {
                    SetPhase(world, c, "leaving");
                    // Everybody in. Nearly everybody.
                    c.men.ForAll(
                        (m, i) =>
                        {
                            if (i != PANICKER && m.act != "down") m.gone = true;
                            m.path = new List<Vec3>();
                        }
                    );
                    c.nextYell = world.t + 0.5;
                }
            }
        }

        /// <summary>Along somebody flat on his back: his middle, his chest, his head and his legs (m, the way he faces).</summary>
        internal static readonly List<double> LAID = new List<double> { 0, -0.45, -0.95, 0.5 };

        /// <summary>How fast one of them is moved out of something he is in (m/s).</summary>
        internal const double OUT_V = 2.5;

        /// <summary>
        /// Twelve men round one fire, and none of them inside another, or with his head in the side of the engine
        /// (Eric, Dec 24): on their feet they make room, and one who goes over next to a truck or a wall slides clear.
        /// </summary>
        internal static void RoomForAll(World world, FireCrew c)
        {
            var here = c.men.FindAll(m => !m.gone && !Js.Truthy(m.up) && m.ride == null && m.act != "down");
            here.ForAll(
                (a, n) =>
                {
                    foreach (var b in here.Slice(n + 1))
                        if (Math.Abs(a.pos.x - b.pos.x) < SHOULDERS && Math.Abs(a.pos.z - b.pos.z) < SHOULDERS)
                            PersonalSpace.MakeRoom(world, a.pos, b.pos, SHOULDERS);
                }
            );
            var others = CarHit.OnFoot(world).FlatMap(
                p => p.kind == "fire" ? new List<Vec3>() : new List<Vec3> { p.pos }
            );
            // Nor on top of somebody lying there.
            foreach (var d in new List<Driver> { world.driver, Js.Spread(world.extras) })
                if (d.state == "prone" || d.state == "cuffed" || d.state == "down") others.Add(d.pos);
            foreach (var m in here.Each())
            {
                if (Up(m)) foreach (var p in others.Each()) EmsCrew.StepRound(world, m.pos, p, SHOULDERS);
                if (!Flat(m) && m.act != "getUp") continue;
                var s = V8.Sin(m.yaw);
                var k = V8.Cos(m.yaw);
                var x = 0d;
                var z = 0d;
                foreach (var off in LAID.Each())
                {
                    var p = new Vec3 { x = m.pos.x + s * off + x, y = 0, z = m.pos.z + k * off + z };
                    var to = new Vec3(p);
                    Settle(world, to);
                    x += to.x - p.x;
                    z += to.z - p.z;
                }
                var d = V8.Hypot(x, z);
                if (d < 0.005) continue;
                var by = Math.Min(1, OUT_V * Types.DT / d);
                Shove(world, m, x * by, z * by);
            }
        }

        internal const double SHOULDERS = 0.5;

        internal static void Pack(World world, FireCrew c, Vehicle car, FireMan m, double i)
        {
            if (i == PANICKER)
            {
                Circle(world, c, m, 4.6);
                return;
            }
            // They stand and look at it for a moment.
            if (Js.Truthy(c.lost) && car != null && world.t - c.lost.Value < 1.4 + i * 0.15)
            {
                Face(m, EmsCrew.Towards(m.pos, car.pos), 14);
                Doing(world, m, "stand");
                return;
            }
            var to = Door(world, c, car, i);
            if (m.path.Count == 0)
            {
                if (Far(m.pos, to) < 1)
                {
                    m.gone = true;
                    return;
                }
                m.path = Route(world, m.pos, to);
            }
            Go(world, m, Js.Truthy(c.lost) ? "panic" : "run", Js.Truthy(c.lost) ? 5 : RUN);
            if (Far(m.pos, to) < 0.9) m.gone = true;
        }

        /// <summary>Round and round the fire with their arms up.</summary>
        internal static void Circle(World world, FireCrew c, FireMan m, double r)
        {
            if (m.path.Count == 0)
            {
                var a = EmsCrew.Towards(c.at, m.pos);
                foreach (var step in new List<double> { 0.9, 1.5, 2.2, -0.9 })
                {
                    var p = EmsCrew.Ahead(c.at, a + step, r + world.rng.Range(-0.8, 0.8));
                    if (!Nav.Walkable(world.level, m.pos, p) || world.cars.Exists(v => EmsCrew.Crosses(v, m.pos, p)))
                        continue;
                    m.path = new List<Vec3> { p };
                    break;
                }
                // Hemmed in, by their own truck as often as not: out the long way, not up and down on the spot.
                if (m.path.Count == 0 && Math.Floor(world.t / Types.DT) % 20 == 0)
                {
                    var p = EmsCrew.Ahead(c.at, a + (Js.Truthy(Math.Floor(world.t) % 2) ? 1.9 : -1.9), r);
                    if (EmsCrew.Standable(world, p)) m.path = Route(world, m.pos, p);
                }
            }
            if (Go(world, m, "panic", 4.8)) return;
            // Up against something: turn round and try the other way.
            if (world.t - m.since > 2.5 && world.rng.Next() < 0.01) m.path = new List<Vec3>();
        }

        /// <summary>Something only this way of fighting it has him do. False when he has his usual job.</summary>
        internal static bool OtherWay(World world, FireCrew c, Vehicle car, FireMan m, double i)
        {
            if (world.fireWays?.hats.Exists(h => h.id == $"fire:{Js.Str(i)}") == true)
            {
                Circle(world, c, m, 5.4);
                return true;
            }
            if (c.fight == "cannon" && car != null)
            {
                if (i == CAPTAIN)
                {
                    var p = VehicleRules.CarPoint(car, new XZ { x = 0, z = -0.6 });
                    m.path = new List<Vec3>();
                    m.pos.x = p.x;
                    m.pos.z = p.z;
                    m.up = ROOF;
                    m.yaw = c.gun != null
                        ? EmsCrew.Towards(p, new Vec3 { x = c.gun.x, y = 0, z = c.gun.z })
                        : EmsCrew.Towards(p, c.at);
                    Doing(world, m, "hose");
                    return true;
                }
                // Nothing for the rest of the hose crew to do but tell him where to point it.
                if (i == HOSE_A || i == HOSE_B || i == BACK_A || i == BACK_B || i == LOOSE)
                {
                    if (Go(world, m, "run"))
                    {
                        Face(m, EmsCrew.Towards(m.pos, c.at));
                        Doing(world, m, i == LOOSE ? "panic" : "wave");
                    }
                    return true;
                }
            }
            if (c.fight != "blanket") return false;
            if (i == LOOSE)
            {
                Circle(world, c, m, 6);
                return true;
            }
            double n = FireWaysRules.BLANKET_MEN.IndexOf(i);
            var s = world.fireWays?.sheet;
            if (n < 0) return false;
            if (s == null) return true;
            var stomping = s.phase == "stomp";
            var to = FireWaysRules.CornerOf(s, n, stomping ? 0.5 : 0.98);
            var d = Far(m.pos, to);
            // Left behind (somebody bowled him over): he runs after it.
            if (d > 3)
            {
                if (m.path.Count == 0) m.path = Route(world, m.pos, to);
                Go(world, m, "run", 5);
                return true;
            }
            m.path = new List<Vec3>();
            var step = Math.Min(d, 5.6 * Types.DT);
            if (d > 0.02) Shove(world, m, (to.x - m.pos.x) / d * step, (to.z - m.pos.z) / d * step);
            if (stomping)
            {
                Face(m, EmsCrew.Towards(m.pos, new Vec3 { x = s.x, y = 0, z = s.z }));
                if (d < 0.4) m.up = 0.12 + Math.Abs(V8.Sin(world.t * 6.5 + n * 1.3)) * 0.5;
                Doing(world, m, "panic");
            }
            else
            {
                Face(m, s.phase == "go" ? s.yaw : EmsCrew.Towards(m.pos, new Vec3 { x = s.x, y = 0, z = s.z }), 12);
                Doing(world, m, d > 1.5 ? "run" : s.y > 1.3 ? "panic" : "bucketRun");
            }
            return true;
        }

        /// <summary>How high the roof of the engine is, for the man on it.</summary>
        internal const double ROOF = 2.35;

        /// <summary>Where the gun on the roof is.</summary>
        internal static Vec3 GunAt(Vehicle car) =>
            new Vec3(VehicleRules.CarPoint(car, new XZ { x = 0, z = 0.1 })) { y = ROOF + 1 };

        /// <summary>Nothing between it and a fire: buildings are taller than the engine.</summary>
        internal static bool InShot(World world, Vehicle car, XZ f) =>
            !FuelRules.Walled(world, GunAt(car), f, 1.7)
            && Far(GunAt(car), new Vec3 { x = f.x, y = 0, z = f.z }) < 19;

        /// <summary>
        /// The way they go about this one: foam on petrol and indoors, the roof gun where it has a clear shot, the
        /// blanket over something small out in the open, and now and then just the hoses, like always.
        /// </summary>
        internal static string PickFight(World world, FireCrew c, Vehicle car)
        {
            var f = FireOf(world, c);
            if (f == null || c.doomed == true) return "hoses";
            var ways = new List<(string, double)> { ("hoses", 1d) };
            if (f.cause == "pump" || f.cause == "stove" || f.cause == "soft") ways.Add(("foam", 3d));
            else
            {
                if (car != null && InShot(world, car, f)) ways.Add(("cannon", 2d));
                if (FireWaysRules.SheetWay(world, c.@base, f) != null) ways.Add(("blanket", 2.5));
            }
            var roll = FireWaysRules.Dice(world, rng => rng.Next()) * ways.Reduce(0d, (n, pair) => n + pair.Item2);
            return ways.First(pair => (roll -= pair.Item2) < 0)?.Item1 ?? "hoses";
        }

        /// <summary>That is not going to work here. Back to the hoses.</summary>
        internal static void ToHoses(World world, FireCrew c, Vehicle car)
        {
            c.fight = "hoses";
            if (world.fireWays != null) world.fireWays.sheet = null;
            c.men.ForAll(
                (m, i) =>
                {
                    ClimbDown(world, c, car, m, i);
                    if (!m.gone && !Flat(m) && m.act != "down" && m.spot != null) m.path = Route(world, m.pos, m.spot);
                }
            );
        }

        /// <summary>Off the roof, by the door.</summary>
        internal static void ClimbDown(World world, FireCrew c, Vehicle car, FireMan m, double i)
        {
            if ((m.up ?? 0) > 1.5)
            {
                m.pos.Assign(Door(world, c, car, i));
                m.pos.y = 0;
            }
            m.up = null;
        }

        /// <summary>One great gun on the roof of the engine. Whoever is in the way goes with it.</summary>
        internal static void Cannon(World world, FireCrew c, Vehicle car)
        {
            if (car == null || world.t - c.since < (c.phase == "work" ? 3 : 0)) return;
            var captain = c.men[(int)CAPTAIN];
            if (captain.gone || Flat(captain) || captain.act == "down") return;
            var all = Blaze(world, c);
            var live = all.FindAll(x => InShot(world, car, x));
            // What is left of it is round a corner.
            if (all.Count != 0 && live.Count == 0)
            {
                ToHoses(world, c, car);
                return;
            }
            var from = GunAt(car);
            var t = world.t;
            var line = FireLines.AtEngine(world);
            var on = line != null ? FireLines.HeadOf(line) : Nearest(live, from) ?? c.at;
            var k = 1 - V8.Exp(-(line != null ? 3 : 1.6) * Types.DT);
            var a = c.gun ??= new XZ { x = c.at.x, z = c.at.z };
            // It kicks. He gets his eye in, slowly.
            var wild = (line != null ? 0.35 : 1) * (0.45 + V8.Exp(-(t - c.since) / 14));
            a.x += (on.x + V8.Sin(t * 0.9) * 3.9 * wild - a.x) * k;
            a.z += (on.z + V8.Cos(t * 0.7) * 3.3 * wild - a.z) * k;
            var main = Water.AimJet(from, new Vec3 { x = a.x, y = 0, z = a.z }, GUN_SPEED);
            var yaw = V8.Atan2(main.vx, main.vz);
            var dir = new XZ { x = V8.Sin(yaw), z = V8.Cos(yaw) };
            var people = CarHit.OnFoot(world);
            var w = FireWaysRules.WaysOf(world);
            for (int n = 0; n < 3; n++)
            {
                var j = new Loose(main) {
                    vx = main.vx + (n - 1) * 0.35 * dir.z,
                    vz = main.vz - (n - 1) * 0.35 * dir.x,
                };
                var part1 = UntilWall(world, c, j);
                var end = part1.end;
                var hit = part1.hit;
                foreach (var p in people.Each())
                {
                    if (p.id == $"fire:{Js.Str(CAPTAIN)}" || (w.spare[p.id] ?? 0) > t) continue;
                    var near = Water.JetNear(j, p.pos, TALL, end);
                    if (near.d > 0.7) continue;
                    end = near.t;
                    hit = true;
                    w.spare[p.id] = t + 12;
                    var l = new FireCrewRulesShape {
                        t = t,
                        type = "soaked",
                        at = new Vec3(p.pos),
                        dir = new Vec3(dir) { y = 0 },
                    };
                    if (p.kind == "officer")
                    {
                        world.events.Add(
                            Js.Make(new SimEvent(l), o2 =>
                            {
                                if (Js.Truthy(p.i)) {
                                    o2.oi = p.i;
                                }
                            })
                        );
                    }
                    else if (p.kind == "fire") world.events.Add(new SimEvent(l) { man = p.i });
                    CarHit.BowlOver(world, p, dir, 7, "cannon");
                }
                var p1 = Water.JetAt(j, end);
                Fires.Douse(world, p1.x, p1.z, HOSE_COOL * Types.DT * Punch(world, c) * 0.5);
                c.jets.Add(
                    Js.Make(new FrameFireCrewJets(j) { man = GUN + n, t = end }, o3 =>
                    {
                        if (hit == true) {
                            o3.hit = hit;
                        }
                    })
                );
            }
            if (c.said.Contains(-1)) return;
            c.said.Add(-1);
            world.events.Add(new SimEvent { t = t, type = "fireCrew", phase = "water" });
        }

        /// <summary>An officer has his hose, or nobody does: he goes after it instead of doing his job.</summary>
        internal static bool Lent(World world, FireCrew c, FireMan m, double i)
        {
            var l = HoseHoldRules.LentTo(world, c, i);
            if (l == null) return false;
            var d = Far(m.pos, l.to);
            if (d > 3 || m.path.Count != 0 && d > 1.2)
            {
                var end = m.path.FromEnd(1);
                if (end == null || Far(end, l.to) > 1.5) m.path = Route(world, m.pos, l.to);
                Go(world, m, "run");
                return true;
            }
            m.path = new List<Vec3>();
            var step = Math.Min(Math.Max(0, d - l.near), 3.4 * Types.DT);
            if (step > 0) Shove(world, m, (l.to.x - m.pos.x) / d * step, (l.to.z - m.pos.z) / d * step);
            Face(m, l.face, 12);
            Doing(world, m, step >= 3.3 * Types.DT ? "run" : l.act);
            return true;
        }

        internal static void Role(World world, FireCrew c, Fire f, FireMan m, double i)
        {
            switch (i)
            {
                case var it1 when it1 == PANICKER:
                    Circle(world, c, m, 4.6);
                    return;
                case var it2 when it2 == BUCKET_A:
                case var it3 when it3 == BUCKET_B:
                    Bucket(world, c, f, m, i);
                    return;
            }
            if (m.spot == null) return;
            var line = FireLines.AtEngine(world);
            if (i == CAN && line != null)
            {
                // He gets himself in front of it, and lets it have the lot.
                var post = FireLines.BitAt(line, Math.Floor(FireLines.Bits(line) * 0.72));
                if (m.path.Count == 0 && Far(m.pos, post) > 1.6) m.path = Route(world, m.pos, post);
                if (!Go(world, m, "run", 4.6)) return;
                var head = FireLines.HeadOf(line);
                Face(m, EmsCrew.Towards(m.pos, head), 14);
                Doing(world, m, "extinguish");
                if (Far(m.pos, head) < 2.4) Fires.Douse(world, head.x, head.z, CAN_COOL * Types.DT * 3);
                return;
            }
            // The one behind the nozzle goes wherever it swings him.
            var nozzle = i == BACK_A ? HOSE_A : i == BACK_B ? HOSE_B : (double?)null;
            var cop = nozzle == null ? null : HoseHoldRules.HolderOf(world, nozzle.Value);
            // (Behind the officer who has it now: he faces the other way round from everybody else.)
            var front = cop != null
                ? (IFireManOrFront)new Front {
                    pos = cop.pos,
                    yaw = cop.yaw + Math.PI,
                    gone = false,
                    act = "hose",
                    path = new List<object>(),
                }
                : nozzle == null ? null : c.men[(int)nozzle.Value];
            if (front != null && m.path.Count == 0 && !front.gone && (front.act == "hose" || front.path.Count != 0))
            {
                // A wall right behind him: to one side of him then, not in the same boots.
                var to = new List<double> { 0, 0.7, -0.7, 1.4, -1.4 }.ConvertAll(
                    r => EmsCrew.Ahead(front.pos, front.yaw + Math.PI + r, Js.Truthy(r) ? 0.75 : 0.95)
                ).Find(p => Nav.Walkable(world.level, front.pos, p)) ?? m.pos;
                var d = Far(m.pos, to);
                var step = Math.Min(d, Math.Min(5.4, d * 7) * Types.DT);
                if (d > 0.01)
                {
                    Shove(world, m, (to.x - m.pos.x) / d * step, (to.z - m.pos.z) / d * step);
                }
                Face(m, EmsCrew.Towards(m.pos, front.pos), 14);
                Doing(world, m, d > 1.3 ? "run" : "hoseBack");
                return;
            }
            if (!Go(world, m, "run")) return;
            if (Far(m.pos, m.spot) > 1.2 && m.act == "getUp")
            {
                m.path = Route(world, m.pos, m.spot);
                if (m.path.Count != 0) return;
            }
            if (m.spin == null) Face(m, EmsCrew.Towards(m.pos, c.at));
            switch (i)
            {
                case var it4 when it4 == CAPTAIN:
                    Doing(world, m, c.phase == "soak" ? "wave" : "megaphone");
                    return;
                case var it5 when it5 == HOSE_A:
                case var it6 when it6 == HOSE_B:
                    Doing(world, m, "hose");
                    return;
                case var it7 when it7 == BACK_A:
                case var it8 when it8 == BACK_B:
                    Doing(world, m, "hoseBack");
                    return;
                case var it9 when it9 == LOOSE:
                {
                    Doing(world, m, "whip");
                    // The hose goes where it wants, and he goes with it.
                    var t = world.t - m.since;
                    var p = new Vec3 {
                        x = m.spot.x + V8.Sin(t * 2.1) * 1.3 + V8.Sin(t * 5.3) * 0.35,
                        y = 0,
                        z = m.spot.z + V8.Cos(t * 1.7) * 1.1 - 1.1 + V8.Sin(t * 4.1) * 0.35,
                    };
                    var k = Math.Min(1 - V8.Exp(-6 * Types.DT), 0.25 / Math.Max(0.01, Far(m.pos, p)));
                    Shove(world, m, (p.x - m.pos.x) * k, (p.z - m.pos.z) * k);
                    m.yaw = SharedMath.WrapAngle(m.yaw + (V8.Sin(t * 1.3) * 3.4 + V8.Sin(t * 3.7) * 3) * Types.DT);
                    return;
                }
                case var it10 when it10 == CAN:
                    Doing(world, m, "extinguish");
                    Fires.Douse(world, c.at.x, c.at.z, CAN_COOL * Types.DT * Punch(world, c));
                    return;
                case var it11 when it11 == AXE:
                    Face(m, EmsCrew.Towards(c.at, m.pos), 14);
                    Doing(world, m, "chop");
                    return;
                case var it12 when it12 == LATE:
                    Doing(world, m, world.t - m.since > 3 || m.act == "wave" ? "wave" : "run");
                    return;
            }
        }

        /// <summary>Keeps somebody who has been pushed out of the walls and the cars.</summary>
        /// <summary>Shoves him along by hand, but never through a wall.</summary>
        internal static void Shove(World world, FireMan m, double x, double z)
        {
            var to = new Vec3 { x = m.pos.x + x, y = 0, z = m.pos.z + z };
            if (!Nav.Walkable(world.level, m.pos, to) && FuelRules.Walled(world, m.pos, to, 0.9)) return;
            var was = new Vec3(m.pos);
            m.pos.x = to.x;
            m.pos.z = to.z;
            Settle(world, m.pos);
            if (Far(was, m.pos) < 0.6 && !FuelRules.Walled(world, was, m.pos, 0.9)) return;
            m.pos.x = was.x;
            m.pos.z = was.z;
        }

        public static void Settle(World world, Vec3 p)
        {
            Player.Collide(p, RADIUS, StopCar.GeometryNow(world).solids, world.level.bounds);
            VehicleRules.CollideCars(world, p, RADIUS);
        }

        /// <summary>Runs to the fire, throws it, runs back for another.</summary>
        internal static void Bucket(World world, FireCrew c, Fire main, FireMan m, double i)
        {
            var f = Js.Truthy(main?.piece) ? main : Nearest(Blaze(world, c), m.pos) ?? main;
            var goal = f != null ? new Vec3 { x = f.x, y = f.y, z = f.z } : c.at;
            if (m.act == "throw")
            {
                var t = world.t - m.since;
                Face(m, EmsCrew.Towards(m.pos, goal), 14);
                if (m.full == true && t >= FireCrewPose.THROW_AT)
                {
                    m.full = null;
                    var from = new Vec3 { x = m.pos.x, y = 1, z = m.pos.z };
                    var wrong = i == BUCKET_A
                    && c.oops != null
                    && f != null
                    && Fires.Burning(f) ? f.flared != true : (bool?)null;
                    if (wrong == true)
                    {
                        Fires.FlareUp(world, f);
                        c.nextYell = world.t + 0.25;
                        // Everyone near enough goes over backwards.
                        foreach (var o in c.men.Each())
                            if (!o.gone && Far(o.pos, goal) < f.size + 2.4) Knock(world, c, o, goal);
                    }
                    else
                    {
                        Fires.Douse(world, goal.x, goal.z, BUCKET_COOL * Punch(world, c));
                        var j = Water.AimJet(from, new Vec3(goal) { y = 0.3 }, 6.5);
                        c.jets.Add(new FrameFireCrewJets(j) { man = i, t = Water.JetTime(j) });
                    }
                }
                if (t < FireCrewPose.THROW_S) return;
                m.path = Route(world, m.pos, c.@base);
            }
            if (m.path.Count == 0)
            {
                if (Far(m.pos, c.@base) < 1.6) m.full = true;
                var at = EmsCrew.Ahead(
                    goal,
                    EmsCrew.Towards(goal, m.pos) + (i == BUCKET_A ? 0.2 : -0.2),
                    (f?.size ?? 1) + 1.5
                );
                if (m.full == true && Far(m.pos, goal) < (f?.size ?? 1) + 2.2)
                {
                    Doing(world, m, "throw");
                    return;
                }
                m.path = Route(world, m.pos, m.full == true ? at : c.@base);
            }
            // Can't get there: throws it from where they are.
            if (world.t - m.since > 9)
            {
                m.path = new List<Vec3>();
                m.full = true;
                Doing(world, m, "throw");
                return;
            }
            Go(world, m, "bucketRun", 3.9);
        }

        // ---------------------------------------------------------------- water
        /// <summary>The solids round each fire, once: a jet stops at a wall. Worked out from the level, so no need to send it.</summary>
        internal static readonly WeakMap<FireCrew, List<Box>> NEAR = new WeakMap<FireCrew, List<Box>>();

        internal static List<Box> Walls(World world, FireCrew c)
        {
            var w = NEAR.Get(c);
            if (w == null)
            {
                w = FuelRules.Solids(world).FindAll(
                    b => Math.Abs(b.center.x - c.at.x) < 24 + b.half.x
                    && Math.Abs(b.center.z - c.at.z) < 24 + b.half.z
                    && b.half.y > 0.1
                    && b.center.y + b.half.y > 0.2
                );
                NEAR.Set(c, w);
            }
            return w;
        }

        /// <summary>How long a jet flies before a wall or the ground stops it.</summary>
        public static UntilWallResult UntilWall(World world, FireCrew c, ILoose jet)
        {
            var end = Water.JetTime(jet);
            var solids = Walls(world, c);
            var steps = Math.Ceiling(end / 0.06);
            for (int k = 1; k < steps; k++)
            {
                var p = Water.JetAt(jet, k * end / steps);
                if (solids.Exists(b => RaycastTags.PointInBox(p, b, 0)))
                    return new UntilWallResult { end = k * end / steps, hit = true };
            }
            return new UntilWallResult { end = end };
        }

        /// <summary>What a drop of their water is worth: the longer they are at it the more, unless this one has their number.</summary>
        internal static double Punch(World world, FireCrew c)
        {
            if (c.doomed == true) return 0.5;
            var over = world.t - c.since - BEATEN_S;
            return over < 0 ? 2.4 : Math.Min(9, 3 + over * 0.25);
        }

        /// <summary>Where this hose is pointed: a fire of its own for a few seconds, then another, the water dragged across between.</summary>
        internal static Vec3 Target(World world, FireCrew c, FireMan m, double i, Fire f)
        {
            var all = Blaze(world, c);
            var seen = all.FindAll(x => !FuelRules.Walled(world, m.pos, x, 0.9));
            var live = seen.Count != 0 ? seen : all;
            var a = m.aim ??= Js.Make(new FireManAim { fire = -1, until = 0 }, o1 =>
            {
                o1.Assign(c.at);
            });
            var on = live.Find(x => x.id == a.fire);
            if (live.Count != 0 && (on == null || world.t > a.until))
            {
                // Each takes the nearest, unless the other hose has it and there is one going spare.
                var other = c.men[(int)(i == HOSE_A ? HOSE_B : HOSE_A)].aim?.fire;
                var spare = live.FindAll(x => x.id != other && (x.id != a.fire || live.Count < 3));
                var next = Nearest(spare.Count != 0 ? spare : live, m.pos);
                if (a.fire != -1 && next.id != a.fire && world.rng.Next() < 0.45)
                    m.spin = new FireManSpin { from = world.t, yaw = m.yaw, dir = world.rng.Next() < 0.5 ? 1 : -1 };
                a.fire = next.id;
                a.until = world.t + world.rng.Range(5, 8);
                on = next;
            }
            // One of them drops everything for a line on its way to the truck, and once it is halfway they both do.
            var line = FireLines.AtEngine(world);
            var chase = line != null ? i == HOSE_A || line.lit.Count > FireLines.Bits(line) * 0.5 : (bool?)null;
            // The other one keeps the ground round it from getting away.
            var edge = i == HOSE_B ? FireWaysRules.EdgeOf(world, m.pos) : null;
            var to = chase == true ? FireLines.HeadOf(line) : ((edge ?? on) ?? f) ?? c.at;
            var k = 1 - V8.Exp(-(chase == true ? 4 : 2.6) * Types.DT);
            a.x += (to.x - a.x) * k;
            a.y += (to.y - a.y) * k;
            a.z += (to.z - a.z) * k;
            return a;
        }

        /// <summary>The nozzle has got away from him and he is going round with it.</summary>
        internal static bool Whirl(World world, FireMan m)
        {
            var s = m.spin;
            if (s == null) return false;
            var k = (world.t - s.from) / SPIN_S;
            if (k >= 1 || m.act != "hose")
            {
                m.spin = null;
                return false;
            }
            m.yaw = SharedMath.WrapAngle(s.yaw + s.dir * Math.PI * 2 * k * k * (3 - 2 * k));
            return true;
        }

        /// <summary>Knocked over by the water, or tased: on the ground, and how long they stay there.</summary>
        public static bool Up(FireMan m) => !m.gone && !Flat(m) && m.act != "down" && m.act != "getUp";

        internal static bool Flat(FireMan m) => m.act == "fallen" || m.act == "tased";

        internal static double FlatFor(FireMan m) => m.act == "tased" ? TasedRules.TASED.cycle + 0.5 : m.lieFor ?? 1.9;

        internal static void PumpWater(World world, FireCrew c, Fire f)
        {
            if (c.phase != "work" && c.phase != "soak") return;
            var started = false;
            foreach (var i in STREAMS.Each())
            {
                var m = c.men[(int)i];
                if (HoseHoldRules.OffHand(world, c, i)) continue;
                var low = Flat(m)
                || m.act == "getUp";
                // Running round to the other side with it still on.
                var dragging = m.act == "run"
                && c.swapped != null
                && m.path.Count > 0;
                if (m.gone
                    || !(m.act == "hose"
                    || m.act == "whip"
                    || dragging
                    || low
                    && m.spot != null
                    && Far(m.pos, m.spot) < 3))
                    continue;
                if (!low && !dragging && world.t - m.since < (Js.Truthy(c.swapped) ? 0.15 : 0.6)) continue;
                started = true;
                var t = world.t + i * 7 + world.seed % 97 + c.fire * 31;
                ILoose jet = null;
                var spin = Whirl(world, m);
                if (dragging || m.act == "hose" && spin)
                {
                    jet = Water.JetFrom(
                        new Vec3(EmsCrew.Ahead(m.pos, m.yaw, 0.55)) { y = NOZZLE_Y },
                        m.yaw + (spin ? 0 : V8.Sin(t * 4.3) * 0.9),
                        0.75 + V8.Sin(t * 3.1) * 0.2,
                        HOSE_SPEED * 0.8
                    );
                }
                else if (m.act == "hose")
                {
                    var on = Target(world, c, m, i, f);
                    // All over the place at first. They get their eye in, and lose it again.
                    var wild = FireLines.AtEngine(world) != null
                    && i == HOSE_A
                        ? 0.8
                        : 0.4 + 1.8 * V8.Exp(-(world.t - c.since) / 6) + Math.Max(0, V8.Sin(t * 0.45)) * 0.8;
                    var nose = new Vec3(EmsCrew.Ahead(m.pos, m.yaw, 0.55)) { y = NOZZLE_Y };
                    jet = Water.AimJet(
                        nose,
                        new Vec3 {
                            x = on.x + (V8.Sin(t * 1.9) + V8.Sin(t * 3.1)) * 0.5 * wild,
                            y = Math.Max(0, on.y),
                            z = on.z + (V8.Cos(t * 1.6) + V8.Sin(t * 2.7)) * 0.5 * wild,
                        },
                        HOSE_SPEED
                    );
                    Face(m, V8.Atan2(jet.vx, jet.vz), 20);
                }
                else
                {
                    var up = low ? 1.15 + V8.Sin(t * 3) * 0.25 : 0.55 + V8.Sin(t * 2.3) * 0.5;
                    jet = Water.JetFrom(
                        new Vec3(EmsCrew.Ahead(m.pos, m.yaw, 0.4)) { y = low ? 0.4 : 1.2 },
                        m.yaw + V8.Sin(t * 5) * 0.3,
                        up,
                        low ? 9 : 10
                    );
                }
                var part1 = UntilWall(world, c, jet);
                var end = part1.end;
                var hit = part1.hit;
                // Anyone in the way. The one behind the nozzle is the only one who is safe.
                c.men.ForAll(
                    (o, n) =>
                    {
                        if (n == i || i != LOOSE && n == i + 1 || o.gone || o.act == "down" || Flat(o)) return;
                        var near = Water.JetNear(jet, o.pos, TALL, end);
                        if (near.d > HIT_R || near.t < 0.06) return;
                        end = near.t;
                        hit = true;
                        if (world.t < o.dryUntil) return;
                        if (world.t - (c.fellAt ?? -9) < FALL_GAP_S) return;
                        c.fellAt = world.t;
                        Knock(world, c, o, m.pos);
                    }
                );
                world.officers.ForAll(
                    (o, oi) =>
                    {
                        if (o.away == true || o.seated == true) return;
                        var near = Water.JetNear(jet, o.pos, TALL + 0.1, end);
                        if (near.d > HIT_R || near.t < 0.04) return;
                        end = near.t;
                        hit = true;
                        var l = Js.Or(V8.Hypot(jet.vx, jet.vz), 1);
                        var dir = new Vec3 { x = jet.vx / l, y = 0, z = jet.vz / l };
                        // A shove, not a knock-down: he can walk out of it.
                        if (o.alive && o.down == null)
                        {
                            o.pos.x += dir.x * 1.5 * Types.DT;
                            o.pos.z += dir.z * 1.5 * Types.DT;
                            Settle(world, o.pos);
                        }
                        if (world.t - (c.wet.At(oi) ?? -9) < 1.2) return;
                        c.wet.Put(oi, world.t);
                        world.events.Add(
                            new SimEvent {
                                t = world.t,
                                type = "soaked",
                                at = new Vec3(o.pos),
                                dir = dir,
                                oi = Js.Truthy(oi) ? oi : (double?)null,
                            }
                        );
                    }
                );
                var p = Water.JetAt(jet, end);
                if (c.fight == "foam" && i != LOOSE) FireWaysRules.FoamAt(world, p.x, p.z);
                // The longer they are at it the more of it there is.
                Fires.Douse(world, p.x, p.z, HOSE_COOL * Types.DT * Punch(world, c));
                c.jets.Add(
                    Js.Make(new FrameFireCrewJets(jet) { man = i, t = end }, o2 =>
                    {
                        if (hit == true) {
                            o2.hit = hit;
                        }
                    })
                );
            }
            if (started && !c.said.Contains(-1))
            {
                c.said.Add(-1);
                world.events.Add(new SimEvent { t = world.t, type = "fireCrew", phase = "water" });
            }
        }

        internal static void Knock(World world, FireCrew c, FireMan m, Vec3 from)
        {
            if (m.act == "down" || Flat(m)) return;
            Doing(world, m, "fallen");
            m.lieFor = null;
            m.path = new List<Vec3>();
            m.yaw = EmsCrew.Towards(m.pos, from);
            m.dryUntil = world.t + 7;
            double i = c.men.IndexOf(m);
            var l = Js.Or(V8.Hypot(m.pos.x - from.x, m.pos.z - from.z), 1);
            Shove(world, m, (m.pos.x - from.x) / l * 0.35, (m.pos.z - from.z) / l * 0.35);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "soaked",
                    man = i,
                    at = new Vec3(m.pos),
                    dir = new Vec3 { x = (m.pos.x - from.x) / l, y = 0, z = (m.pos.z - from.z) / l },
                }
            );
            if (world.rng.Next() < 0.4 || !Yell(world, c, i, "hit")) Yell(world, c, i, null);
        }

        // ---------------------------------------------------------------- yelling
        /// <summary>One of them yells. `null` is a scream with no words in it.</summary>
        public static bool Yell(World world, FireCrew c, double man, string when)
        {
            var m = c.men[(int)man];
            var lines = FireCrewLines.FIRE_YELLS.Map(
                (l, n) => new Lines(l) { n = n }
            ).FindAll(l => l.when == when && l.man == man && !c.said.Contains(l.n));
            if (Js.Truthy(when) && lines.Count == 0) return false;
            var line = Js.Truthy(when) ? world.rng.Pick(lines) : null;
            if (line != null) c.said.Add(line.n);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "yell",
                    man = man,
                    at = new Vec3 { x = m.pos.x, y = 1.3, z = m.pos.z },
                    words = line != null ? line.text : null,
                    dur = line != null ? SharedVoice.EstimateLineSeconds(line.text) : 0.9,
                }
            );
            return true;
        }

        /// <summary>Number `man` yells something for the moment, if they still have something to say about it.</summary>
        public static bool YellFrom(World world, double man, string when) =>
            world.fireCrew != null
            && Yell(world, world.fireCrew, man, when);

        internal static void Yelling(World world, FireCrew c)
        {
            if (world.t < c.nextYell) return;
            var f = FireOf(world, c);
            var lately = f?.flared == true && Fires.Burning(f) ? f.heat > 1.05 : (bool?)null;
            double alight = Blaze(world, c).Count;
            var more = alight > (c.alight ?? 0) && c.phase == "work";
            c.alight = alight;
            var line = FireLines.AtEngine(world);
            var when = c.phase == "leaving"
                ? "left"
                : c.phase == "pack"
                    ? (Js.Truthy(c.lost) ? "lost" : "pack")
                    : c.phase == "soak"
                        ? "out"
                        : line != null
                            ? "truck"
                            : world.t - (c.savedAt ?? -9) < 2.5
                                ? "saved"
                                : lately == true
                                    ? "flare"
                                    : more
                                        ? "spread"
                                        : world.t - (c.swapped ?? -9) < 3
                                            ? "swap"
                                            : world.t - c.since < 2.5 ? "arrive" : "work";
            var fit = c.men.Map((m, i) => new Fit { m = m, i = i }).FindAll(
                arg => !arg.m.gone
                && !Flat(arg.m)
                && arg.m.act != "down"
            );
            if (fit.Count != 0)
            {
                // Somebody who still has something to say about it, or else a scream (they never run out of those).
                var some = when == "spread"
                || when == "swap"
                || when == "lost"
                || when == "truck"
                || when == "saved"
                    ? fit.FindAll(
                        arg => FireCrewLines.FIRE_YELLS.Some(
                            (l, n) => l.man == arg.i
                            && l.when == when
                            && !c.said.Contains(n)
                        )
                    )
                    : fit;
                var i = world.rng.Pick(some.Count != 0 ? some : fit).i;
                var captain = when == "out" && world.rng.Next() < 0.5 && !c.men[(int)CAPTAIN].gone ? CAPTAIN : i;
                if (!Yell(world, c, captain, when) && when != "arrive" && when != "pack" && when != "out")
                    Yell(world, c, i, null);
            }
            c.nextYell = world.t + (when == "flare"
            || when == "lost"
            || when == "truck"
                ? world.rng.Range(0.15, 0.4)
                : when == "pack" ? 1.6 : world.rng.Range(0.45, 1.15));
        }

        // ---------------------------------------------------------------- leaving
        internal static void Leave(World world, FireCrew c, Vehicle car)
        {
            if (Js.Truthy(c.lost))
            {
                if (!c.said.Contains(-2) && world.t - c.since > 3)
                {
                    c.said.Add(-2);
                    MissionRules.Radio(world, FireCrewLines.FIRE_RADIO.lost);
                }
                // With nobody helping it burns itself out, one after another.
                var live = Blaze(world, c);
                if (world.t - c.since > 7)
                {
                    live.Slice(0, 2).ForAll(
                        x =>
                        {
                            x.heat -= Types.DT * (0.45 + 0.05);
                            if (x.heat <= 0.02) Fires.PutOut(world, x);
                        }
                    );
                }
                if (live.Count != 0 && Blaze(world, c).Count == 0) Yell(world, c, PANICKER, "alone");
            }
            var last = c.men[(int)PANICKER];
            // He never noticed them go.
            var busy = Js.Truthy(c.lost) && (Blaze(world, c).Count > 0 || world.t - c.since < 8);
            var @out = c.lane != null ? c.lane.start : c.@base;
            if (car != null && c.lane != null)
            {
                var back = (car.pos.x - c.lane.start.x) * V8.Sin(car.yaw) + (car.pos.z - c.lane.start.z) * V8.Cos(
                    car.yaw
                );
                car.input = new VehicleInput { throttle = car.speed > -6.5 ? -1 : 0, steer = 0 };
                // A body in the road behind it, or stuck: it goes when nobody would see the difference.
                if (back <= 1 || world.t - c.since > 30)
                {
                    world.cars.Splice(world.cars.IndexOf(car), 1);
                    world.events.Add(new SimEvent { t = world.t, type = "fireCrew", phase = "left" });
                }
            }
            if (!last.gone && last.act != "down")
            {
                // The engine is pulling out and he is not on it.
                if (Flat(last) || last.act == "getUp" && world.t - last.since < FireCrewPose.GET_UP_S)
                {
                    if (Flat(last) && world.t - last.since > FlatFor(last)) Doing(world, last, "getUp");
                }
                else if (busy) Circle(world, c, last, 4.6);
                else
                {
                    if (Js.Truthy(c.lost) && last.path.Count == 1) last.path = new List<Vec3>();
                    if (last.path.Count == 0) last.path = Route(world, last.pos, @out);
                    if (Go(world, last, "panic", 5) || Far(last.pos, @out) < 1.5) last.gone = true;
                }
            }
            var here = world.cars.Exists(x => x.id == ENGINE);
            if (!here && !busy && (last.gone || last.act == "down" || world.t - c.since > 40))
                SetPhase(world, c, "gone");
        }

        /// <summary>Friendly fire: `i` is shot. The rest carry on; there are eleven more.</summary>
        /// <summary>Knocked off his feet with nothing worse than a sore back: up again after `secs`. The body is the caller's.</summary>
        public static void FellOver(World world, double i, double secs)
        {
            var c = world.fireCrew;
            var m = c?.men.At(i);
            if (c == null || m == null) return;
            m.path = new List<Vec3>();
            m.dryUntil = world.t + secs + 4;
            Doing(world, m, "fallen");
            m.lieFor = secs;
            Yell(world, c, i, null);
        }

        public static void ShootFireman(
            World world,
            double i,
            string zone,
            double dmg,
            string by,
            string weapon,
            Blow blow = null
        )
        {
            var c = world.fireCrew;
            var m = c?.men.At(i);
            if (c == null || m == null || m.gone) return;
            // The helmet takes the rest: only a round or a fast car kills one.
            var dead = blow?.dead ?? weapon == "pistol" && dmg >= 60;
            if (m.act == "down")
            {
                Bodies.HitAgain(
                    world,
                    $"fire:{Js.Str(i)}",
                    zone,
                    weapon,
                    new HitAgainArg { blow = blow, by = by, dead = dead }
                );
                return;
            }
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "civilianHit",
                    id = $"fire:{Js.Str(i)}",
                    zone = zone,
                    dead = dead,
                    by = by,
                    weapon = weapon,
                }
            );
            m.path = new List<Vec3>();
            if (weapon == "car" && !dead)
            {
                m.dryUntil = world.t + 9;
                Bodies.DropPerson(world, $"fire:{Js.Str(i)}", "fall", new Drop { blow = blow });
                Doing(world, m, "fallen");
                m.lieFor = 3.2;
                Yell(world, c, i, null);
                return;
            }
            if (weapon == "taser")
            {
                // Back up when the cycle is over.
                if (Flat(m)) return;
                Bodies.DropPerson(world, $"fire:{Js.Str(i)}", "tase");
                Doing(world, m, "tased");
                return;
            }
            if (weapon == "pistol" && Bleed.GetsUp(world, $"fire:{Js.Str(i)}", zone, weapon, dead, blow))
            {
                Bodies.DropPerson(world, $"fire:{Js.Str(i)}", "shot", new Drop { zone = zone, blow = blow });
                FellOver(world, i, Bodies.WINDED_S);
                return;
            }
            if (weapon != "pistol" && weapon != "car")
            {
                m.dryUntil = 0;
                Bodies.DropPerson(world, $"fire:{Js.Str(i)}", "beanbag", new Drop { zone = zone, blow = blow });
                Knock(world, c, m, EmsCrew.Ahead(m.pos, m.yaw, 1));
                return;
            }
            Bodies.DropPerson(
                world,
                $"fire:{Js.Str(i)}",
                weapon == "car" ? "fall" : "shot",
                new Drop { zone = zone, blow = blow, dead = dead }
            );
            Doing(world, m, "down");
            double near = c.men.FindIndex(x => x != m && !x.gone && x.act != "down");
            if (near >= 0) Yell(world, c, near, null);
        }

        // ---------------------------------------------------------------- the picture
        internal static double Cm(double v) => Js.Round(v * 100) / 100;

        public static List<FrameFires> FireFrame(World world) =>
            world.fires.ConvertAll(
                f => new FrameFires {
                    x = f.x,
                    y = f.y,
                    z = f.z,
                    size = f.size,
                    heat = Cm(f.heat),
                    steam = Cm(f.steam),
                    age = Cm(world.t - f.litAt),
                    @out = f.outAt != null ? Cm(world.t - f.outAt.Value) : (double?)null,
                    own = Js.Truthy(f.piece) ? true : (bool?)null,
                }
            );

        public static FrameFireCrew CrewFrame(World world, FireCrew c, double? nowGiven = null)
        {
            double now = nowGiven ?? world.t;
            return Js.Make(new FrameFireCrew { crew = CREW }, o1 =>
            {
                o1.Assign(HoseHoldRules.HoseFrame(world, c));
                o1.men = c.men.FlatMap(
                    (m, i) => m.gone
                        ? new List<FrameFireCrewMen>()
                        : new List<FrameFireCrewMen> {
                            Js.Make(new FrameFireCrewMen {
                                i = i,
                                x = Cm(m.pos.x),
                                z = Cm(m.pos.z),
                                yaw = Cm(m.yaw),
                                act = m.act,
                                @for = Cm(now - m.since),
                                y = Js.Truthy(m.up) ? Cm(m.up.Value) : (double?)null,
                                ride = m.ride != null ? Cm(m.ride.Value) : (double?)null,
                            }, o2 =>
                            {
                                o2.Assign(Bodies.BodyFrame(world, $"fire:{Js.Str(i)}"));
                            }),
                        }
                );
                o1.jets = c.jets.ConvertAll(
                    j => new FrameFireCrewJets(j) {
                        x = Cm(j.x),
                        y = Cm(j.y),
                        z = Cm(j.z),
                        vx = Cm(j.vx),
                        vy = Cm(j.vy),
                        vz = Cm(j.vz),
                        t = Cm(j.t),
                    }
                );
            });
        }
    }
}
