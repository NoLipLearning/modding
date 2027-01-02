// From packages/sim/src/streetStop.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Free roam: any person on the street can be stopped, cuffed, walked to the car, put in the back and
    /// dropped off at the station, or let go again. All with the use key: a press stops them, holding it puts
    /// the cuffs on (or takes them off), a tap lets them go (or puts them in the car). About one in four runs.
    ///
    /// It works on everybody in `world.walkers`: passers-by, the men at the roadworks, the judge, and whoever is
    /// on the ground after a taser. The state is on the walker, so co-op copies carry it, and the dice are
    /// hashed from the seed, never `world.rng`. Nothing here happens outside free roam (`opts.freeRoam`).
    /// </summary>
    public sealed partial class Stop
    {
        /// <summary>Stopped, running for it, in cuffs, in the back of the car, or away at the station.</summary>
        public string phase;
        /// <summary>The officer who has them (index), and since when.</summary>
        public double by;
        public double since;
        /// <summary>How they take being stopped.</summary>
        public string mood;
        /// <summary>The press that did the last thing is still down: it does not count as the next one.</summary>
        public bool? key;
        /// <summary>Where they were when it started: they go back there.</summary>
        public XZ from;
        /// <summary>In the back of this car, on this seat.</summary>
        public string car;
        public double? seat;
        /// <summary>On the way to its back door on their own feet, since then; and sitting down in it, since then.</summary>
        public double? walkIn;
        public double? sitDown;
        public XZ doorAt;
        /// <summary>At the station: walking in by the front door, until then.</summary>
        public double? goIn;
        /// <summary>Seconds left standing in cuffs with nobody near.</summary>
        public double? alone;
        /// <summary>The way round what is between them and the officer they follow.</summary>
        public List<XZ> path;
        public double? stuck;
        /// <summary>What is being done with them (see `StreetWork`): which, how far along, and when the next step may come.</summary>
        public string work;
        public double? step;
        public double? at;
        /// <summary>What has been done with them already.</summary>
        public List<string> did;
        /// <summary>The line they are walking, and how much of it they have done (m).</summary>
        public XZ way;
        public double? gone;
    }

    public static class StreetStop
    {
        /// <summary>How near, and how square on, to stop somebody (m; 1 is dead ahead).</summary>
        internal const double REACH = 2.4;

        internal const double AHEAD = 0.8;

        /// <summary>A runner is caught from this near (m), runs this fast (m/s; an officer sprints 5.7) and this long (s).</summary>
        internal const double GRAB = 1.9;

        internal const double RUN = 4.3;

        internal const double RUN_FOR = 25;

        /// <summary>Holding the key this long puts cuffs on, or takes them off (s). A tap is shorter than `TAP` of it.</summary>
        internal const double CUFF_S = 1.6;

        public const double TAP = 0.22;

        /// <summary>Walk away this far from somebody you have stopped and they take it as a yes (m).</summary>
        internal const double LEFT = 14;

        /// <summary>In cuffs they walk this fast at most, and stop this near (m/s, m).</summary>
        internal const double FOLLOW = 3.4;

        internal const double HEEL = 1.4;

        /// <summary>Left standing in cuffs this long, somebody finds them a key (s).</summary>
        internal const double FORGOTTEN = 60;

        /// <summary>This near the car (m) they can be put in it.</summary>
        internal const double CAR_NEAR = 5;

        /// <summary>The back seats, in the car's own frame.</summary>
        internal static readonly List<XZ> BACK = new List<XZ> {
            new XZ { x = 0.4, z = -1 },
            new XZ { x = -0.4, z = -1 },
        };

        /// <summary>The car this near the station, and stopped, is a drop-off (m, m/s).</summary>
        internal const double STATION = 25;

        /// <summary>They are back on the street after this long (s), once nobody is there to see it.</summary>
        internal static readonly List<double> JAIL = new List<double> { 60, 90 };

        internal const double UNSEEN = 35;

        internal const double HIDDEN = -10;

        /// <summary>Where they stand to get in: this far out from the middle of the car (m). Sitting down takes this long (s).</summary>
        internal const double DOOR_OUT = 1.3;

        internal const double SIT_DOWN = 0.6;

        /// <summary>The longest anybody walks from the car to the front desk (s).</summary>
        internal const double WALK_IN = 22;

        /// <summary>Not out on the street: in the back of a car, or away. Nothing out there can touch or see them.</summary>
        public static bool OffStreet(Walker w) => w.stop?.phase == "riding" || w.stop?.phase == "booked";

        /// <summary>Already in a cell.</summary>
        internal static bool Jailed(Walker w) => w.post?.id.Starts("inmate") == true;

        /// <summary>Whether they have the cuffs on their wrists.</summary>
        public static bool InCuffs(Walker w) =>
            w.stop?.phase == "cuffed"
            || w.stop?.phase == "riding"
            || w.stop?.phase == "booked";

        /// <summary>Somebody is putting the cuffs on them: they turn round, hands behind them.</summary>
        internal static bool Cuffing(World world, Walker w)
        {
            var o = world.officers.At(w.stop?.by ?? -1);
            return o != null && o.cuffProg > 0.25 && V8.Hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < REACH;
        }

        /// <summary>The pose of somebody who has been stopped, or undefined.</summary>
        public static string StopPose(Walker w, World world = null)
        {
            var s = w.stop;
            if (s == null || w.down == true) return null;
            if (s.phase == "cuffed") return "cuffedStand";
            if (s.phase == "riding") return s.walkIn != null ? "cuffedStand" : "cuffedRide";
            if (s.phase == "booked") return s.goIn != null ? "cuffedStand" : null;
            if (s.phase != "held") return null;
            if (world != null && Cuffing(world, w)) return "cuffedStand";
            if (StreetWork.OnTheLine(w)) return "balance";
            if (s.work == "search") return "handsUp";
            if (s.mood == "hands") return HandsUp.StreetPose(world, $"walker:{Js.Str(world?.walkers.IndexOf(w) ?? 0)}", world == null ? 0 : world.t - s.since);
            return s.mood == "phone" ? "holdPhone" : HandsUp.StreetNo(world, $"walker:{Js.Str(world?.walkers.IndexOf(w) ?? 0)}", world == null ? 0 : world.t - s.since);
        }

        /// <summary>Whoever the acting officer is facing and could do something about now, or -1.</summary>
        public static double Facing(World world)
        {
            var o = world.officer;
            if (world.opts.freeRoam != true || !o.alive || o.seated == true || o.hose != null || o.weapon == 4)
                return -1;
            var fx = -V8.Sin(o.yaw);
            var fz = -V8.Cos(o.yaw);
            double best = -1;
            var near = double.PositiveInfinity;
            foreach (var (i, w) in world.walkers.Entries())
            {
                if (OffStreet(w) || Jailed(w)) continue;
                // On the ground for good is for the medics; winded or tased is for you.
                if (w.down == true && world.bodies?[Raycast.WalkerId(i)]?.upAt == null) continue;
                var dx = w.pos.x - o.pos.x;
                var dz = w.pos.z - o.pos.z;
                var d = V8.Hypot(dx, dz);
                if (d >= REACH) continue;
                var ahead = d > 0.01 ? (dx * fx + dz * fz) / d : 1;
                if (d > 0.5 && ahead < (w.down == true ? 0.5 : AHEAD)) continue;
                // Whoever you are looking at, before whoever is nearest, and the ones you already have before the rest.
                var rank = d + (1 - ahead) * 6 - (w.stop != null ? 0.4 : 0);
                if (rank >= near) continue;
                var y = SharedTerrain.HeightAt(world.level, w.pos.x, w.pos.z);
                if (w.down != true
                    && !Raycast.LineOfSight(
                        world,
                        new Vec3(o.pos) { y = o.pos.y + 1.3 },
                        new Vec3(w.pos) { y = y + 1.2 }
                    ))
                    continue;
                if (w.down == true && Doors.ShutDoorCrossing(world, o.pos, w.pos) != null) continue;
                best = i;
                near = rank;
            }
            return best;
        }

        /// <summary>A cruiser of the unit's with room in the back, close to somebody in cuffs.</summary>
        internal static ISeatOfResult2 CarFor(World world, Walker w)
        {
            ISeatOfResult2 best = null;
            var near = CAR_NEAR;
            foreach (var car in world.cars.Each())
            {
                if (!car.police
                    || car.ai != null
                    || car.ambulance == true
                    || car.rail != null
                    || Math.Abs(car.speed) > 0.5)
                    continue;
                var d = V8.Hypot(car.pos.x - w.pos.x, car.pos.z - w.pos.z);
                double seat = BACK.IndexWhere(
                    (_b, k) => !world.walkers.Exists(
                        x => x.stop?.phase == "riding"
                        && x.stop.car == car.id
                        && x.stop.seat == k
                    )
                );
                if (seat < 0 || d >= near) continue;
                best = new SeatOfResult2 { car = car, seat = seat };
                near = d;
            }
            return best;
        }

        /// <summary>What the use key would do to the person in front of you, or null.</summary>
        public static string StopHint(World world)
        {
            var w = world.walkers.At(Facing(world));
            if (w == null) return null;
            var busy = world.officer.cuffProg > TAP;
            var s = w.stop;
            // At your own car door the key is for the door.
            if (s == null && VehicleRules.ReachableSeat(world) != null) return null;
            if (s == null || s.phase == "ran")
                return w.down == true ? "F  Hold: handcuff" : s != null ? "F  Grab them" : "F  Stop them";
            if (s.phase == "cuffed")
            {
                if (busy) return "Taking the cuffs off…";
                return $"{(CarFor(world, w) != null ? "F  Tap: put them in the back" : "They follow you. Walk them to your car")}   F  Hold: cuffs off";
            }
            return busy ? "Handcuffing…" : "F  Hold: handcuff   F  Tap: let them go";
        }

        internal static void Tell(World world, double wi, string cue, string text = null)
        {
            (world.stopSays ??= new List<WorldStopSays>()).Add(new WorldStopSays { wi = wi, cue = cue, t = world.t, text = text });
        }

        internal static void Begin(World world, Walker w, double wi)
        {
            var n = world.stopsMade = (world.stopsMade ?? 0) + 1;
            var roll = Modifiers.HashSeed($"stop:{Js.Str(world.seed)}:{Js.Str(wi)}:{Js.Str(n)}") % 100;
            // Somebody at work, or with a trial on, has nowhere to run to.
            var runs = w.down != true && w.post == null && w.job == null && roll < 26;
            w.stop = new Stop {
                phase = runs ? "ran" : "held",
                by = world.officers.IndexOf(world.officer),
                since = world.t,
                mood = roll < 60 ? "hands" : roll < 80 ? "phone" : "stand",
                from = new XZ { x = w.pos.x, z = w.pos.z },
                key = w.down == true ? (bool?)null : true,
            };
            BrainLife.LifeDisturbed(w);
            w.react = null;
            w.waitT = null;
            w.pose = null;
            if (w.down == true)
            {
                world.officer.cuffProg = Types.DT / CUFF_S;
                return;
            }
            Residents.OffPost(w);
            MissionRules.OfficerSay(world, "Stop! Don't move!");
            if (!runs) Tell(world, wi, "stare");
        }

        /// <summary>Off they go: back to where they were, with somewhere to be.</summary>
        internal static void Release(Walker w)
        {
            var from = w.stop.from;
            w.stop = null;
            if (w.post != null) return;
            w.react = new Reaction {
                mode = "return",
                delay = 0,
                t = 14,
                then = 0,
                speed = 2,
                from = from,
                home = new XZ(from),
            };
        }

        /// <summary>Out of the handcuffs, they stand there and rub their wrists for this long before they go (s).</summary>
        internal const double RUB_S = 1.5;

        /// <summary>
        /// The use key on somebody in the street. `pressed`: it went down this tick. True when the key was theirs
        /// (nothing else it could do happens).
        /// </summary>
        public static bool UseStop(World world, bool held, bool pressed, bool orCar)
        {
            var o = world.officer;
            var wi = Facing(world);
            var w = world.walkers.At(wi);
            if (w == null)
            {
                // Looked away: half a cuffing is no cuffing.
                o.cuffProg = 0;
                return false;
            }
            var s = w.stop;
            if (s == null)
            {
                // At your own car door the key is for the door.
                if (!pressed || orCar) return false;
                Begin(world, w, wi);
                return true;
            }
            if (s.key == true)
            {
                if (held) return true;
                s.key = null;
            }
            // Put down by a taser or a car on the way: that is the end of the running, and the press is for the cuffs.
            if (s.phase == "ran" && w.down == true)
            {
                s.phase = "held";
                w.react = null;
            }
            if (s.phase == "ran")
            {
                if (!pressed || V8.Hypot(w.pos.x - o.pos.x, w.pos.z - o.pos.z) > GRAB) return false;
                s.phase = "held";
                s.mood = "hands";
                s.since = world.t;
                s.by = world.officers.IndexOf(o);
                s.key = true;
                w.react = null;
                Tell(world, wi, "bump");
                return true;
            }
            if (held)
            {
                // Only a press that started on them: walking up with the key down is not an arrest.
                if (o.cuffProg <= 0 && !pressed) return false;
                o.cuffProg += Types.DT / CUFF_S;
                // Whoever has the key in the lock is the one they turn their back on.
                if (o.cuffProg > TAP) s.by = world.officers.IndexOf(o);
                if (o.cuffProg < 1) return true;
                // For everybody: a partner still holding the key would take them straight off again.
                foreach (var x in world.officers) x.cuffProg = 0;
                s.since = world.t;
                s.by = world.officers.IndexOf(o);
                s.key = true;
                if (s.phase == "cuffed")
                {
                    Release(w);
                    if (w.react != null) w.react.delay = RUB_S;
                    return true;
                }
                s.phase = "cuffed";
                world.events.Add(new SimEvent { t = world.t, type = "streetCuffs", walker = wi, at = new Vec3(w.pos) });
                MissionRules.OfficerSay(world, $"Dispatch, {(o.name ?? "Unit 12")}, one in custody.");
                Tell(world, wi, "bump");
                // Dispatch has a question, when nobody has turned anything up.
                if (w.stop.did?.Count > 0) MissionRules.Radio(world, StreetWork.Deserved(world, s, wi) ? "Copy, twelve. One in custody." : "Twelve, for what?");
                return true;
            }
            if (o.cuffProg <= 0) return false;
            var tap = o.cuffProg < TAP;
            o.cuffProg = 0;
            if (!tap) return true;
            if (s.phase == "held")
            {
                if (w.down != true) Release(w);
                return true;
            }
            var seat = w.down == true ? null : CarFor(world, w);
            if (seat != null)
            {
                s.phase = "riding";
                s.car = seat.car.id;
                s.seat = seat.seat;
                s.since = (s.walkIn = world.t).Value;
                s.path = null;
            }
            return true;
        }

        /// <summary>No nearer to somebody than this, however crowded it gets (m).</summary>
        internal const double SHOULDER = 0.55;

        /// <summary>Pushes `a` out to `min` from `b`.</summary>
        internal static void KeepOut(XZ a, XZ b, double min)
        {
            var dx = a.x - b.x;
            var dz = a.z - b.z;
            var d = V8.Hypot(dx, dz);
            if (d >= min || d < 1e-6) return;
            a.x = b.x + dx / d * min;
            a.z = b.z + dz / d * min;
        }

        /// <summary>The way `go` points, bent round the nearest person standing in it.</summary>
        internal static XZ RoundPeople(XZ at, XZ go, List<XZ> others)
        {
            var near = 1.2;
            double side = 0;
            foreach (var p in others)
            {
                var dx = p.x - at.x;
                var dz = p.z - at.z;
                var ahead = dx * go.x + dz * go.z;
                var across = dx * go.z - dz * go.x;
                if (ahead <= 0 || Math.Abs(across) > 0.7 || ahead > near) continue;
                near = ahead;
                side = across > 0 ? -1 : 1;
            }
            if (!Js.Truthy(side)) return go;
            var x = go.x + go.z * side * 1.4;
            var z = go.z - go.x * side * 1.4;
            var l = V8.Hypot(x, z);
            return new XZ { x = x / l, z = z / l };
        }

        /// <summary>Keeps up with the officer who has them, round whatever is in the way.</summary>
        internal static void Follow(World world, Walker w, Stop s)
        {
            var o = world.officers.At(s.by);
            var d = o != null ? V8.Hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) : double.PositiveInfinity;
            if (o == null || !o.alive || o.away == true || o.seated == true || d > 30)
            {
                // Left there. They wait, and after a good while somebody turns up with a key.
                s.alone = (s.alone ?? 0) + Types.DT;
                var seen = world.officers.Exists(x => V8.Hypot(x.pos.x - w.pos.x, x.pos.z - w.pos.z) < 25);
                if (s.alone.Value > FORGOTTEN && !seen) Release(w);
                return;
            }
            s.alone = null;
            if (d <= HEEL)
            {
                s.path = null;
                Turn(w, o.pos, 5);
                return;
            }
            var next = s.path?.At(0);
            if (next != null && V8.Hypot(next.x - w.pos.x, next.z - w.pos.z) < 0.4) s.path.Shift();
            if (s.path != null && s.path.Count == 0) s.path = null;
            var to = s.path?.At(0) ?? o.pos;
            var dx = to.x - w.pos.x;
            var dz = to.z - w.pos.z;
            var l = Js.Or(V8.Hypot(dx, dz), 1);
            var v = Math.Min(FOLLOW, Math.Max(1, (d - HEEL) * 2));
            var was = new XZ { x = w.pos.x, z = w.pos.z };
            var others = new List<IOfficerOrWalker>(world.walkers.FindAll(
                x => x != w
                && x.down != true
                && !OffStreet(x)
            ).ConvertAll<IOfficerOrWalker>(x1 => x1)) {
                Js.Spread(world.officers.FindAll(
                    x => x.alive
                    && x.away != true
                    && x.seated != true
                ).ConvertAll<IOfficerOrWalker>(x2 => x2)),
            }.ConvertAll(x => x.pos);
            var aside = RoundPeople(w.pos, new XZ { x = dx / l, z = dz / l }, others.ConvertAll<XZ>(x3 => x3));
            w.pos.x += aside.x * v * Types.DT;
            w.pos.z += aside.z * v * Types.DT;
            foreach (var x in world.walkers.Each())
                if (x != w && x.down != true && x.post == null && !OffStreet(x))
                    PersonalSpace.MakeRoom(world, w.pos, x.pos);
            // Whoever could not step aside (somebody right behind them) is still not walked into.
            foreach (var p in others.Each()) KeepOut(w.pos, p, SHOULDER);
            WalkRules.OpenDoors(world, w.pos);
            VehicleRules.CollideCars(world, w.pos, 0.3);
            Player.Collide(w.pos, 0.3, StopCar.GeometryNow(world).solids, world.level.bounds);
            Doors.CollideDoors(world, w.pos, 0.3);
            var moved = V8.Hypot(w.pos.x - was.x, w.pos.z - was.z);
            Turn(w, to, 8);
            w.phase += moved / Types.DT * Types.DT * 4.5;
            s.stuck = moved < v * Types.DT * 0.4 ? (s.stuck ?? 0) + 1 : 0;
            if (s.stuck.Value < 8) return;
            s.stuck = 0;
            var way = Nav.FindPath(world.level, new Vec3(w.pos) { y = 0 }, new Vec3(o.pos) { y = 0 });
            if (Js.Truthy(way?.Count)) s.path = way.ConvertAll(p => new XZ { x = p.x, z = p.z });
        }

        /// <summary>Nobody else comes this near to an officer and whoever they have stopped, or to the line between them (m).</summary>
        internal const double ROOM = 1.5;

        /// <summary>
        /// Passers-by go round somebody who has been stopped: they crowded in, and stood in front of the officer's camera (film, Jan 2).
        /// True when this was their step.
        /// </summary>
        internal static bool GiveRoom(World world, Walker w, double wi, List<XZ> walk)
        {
            foreach (var x in world.walkers)
            {
                if (x == w || x.stop == null || x.stop.phase != "held" && x.stop.phase != "cuffed") continue;
                var o = world.officers.At(x.stop.by);
                if (o == null || !o.alive || o.seated == true || V8.Hypot(o.pos.x - x.pos.x, o.pos.z - x.pos.z) > 7) continue;
                if (V8.Hypot(w.pos.x - x.pos.x, w.pos.z - x.pos.z) > 10) continue;
                XZ Off(XZ p)
                {
                    double ax = o.pos.x - x.pos.x, az = o.pos.z - x.pos.z, l = ax * ax + az * az;
                    var k = l < 1e-6 ? 0 : Math.Max(0, Math.Min(1, ((p.x - x.pos.x) * ax + (p.z - x.pos.z) * az) / l));
                    return new XZ { x = p.x - x.pos.x - ax * k, z = p.z - x.pos.z - az * k };
                }
                var off = Off(w.pos);
                var d = V8.Hypot(off.x, off.z);
                if (d > ROOM + 0.8) continue;
                BrainLife.LifeDisturbed(w);
                var (ux, uz) = d > 0.01 ? (off.x / d, off.z / d) : (1, 0);
                double gx = 0, gz = 0;
                if (walk != null && walk.Count > 0)
                {
                    // (A corner of their round that is in there: the next one.)
                    for (var n = 0; n < walk.Count && Off(walk[(int)w.next]) is var c && V8.Hypot(c.x, c.z) < ROOM + 0.5; n++) w.next = (w.next + 1) % walk.Count;
                    var to = walk[(int)w.next];
                    var far = Js.Or(V8.Hypot(to.x - w.pos.x, to.z - w.pos.z), 1);
                    (gx, gz) = ((to.x - w.pos.x) / far, (to.z - w.pos.z) / far);
                }
                var inward = gx * ux + gz * uz;
                if (d >= ROOM && inward >= 0 && walk != null) return false;
                // Along the edge of it, the way they were going; straight at it, left or right by who they are.
                var along = gx * uz - gz * ux;
                double side = Math.Abs(along) > 0.15 ? Math.Sign(along) : wi % 2 == 0 ? 1 : -1;
                var push = d >= ROOM ? 0 : 1 + (ROOM - d) * 2;
                double dx = uz * side + ux * push, dz = -ux * side + uz * push, h = V8.Hypot(dx, dz);
                Traffic.StrollStep(world, w, new XZ { x = dx / h, z = dz / h });
                w.pose = null;
                Turn(w, new XZ { x = w.pos.x + dx, z = w.pos.z + dz }, 6);
                w.phase += Types.DT * 7;
                return true;
            }
            return false;
        }

        internal static void Turn(Walker w, XZ to, double rate)
        {
            var yaw = V8.Atan2(to.x - w.pos.x, to.z - w.pos.z);
            w.yaw = SharedMath.WrapAngle(w.yaw + SharedMath.WrapAngle(yaw - w.yaw) * Math.Min(1, rate * Types.DT));
        }

        /// <summary>Beside the back door on the side they are on.</summary>
        internal static XZ BackDoor(Vehicle car, Walker w)
        {
            var across = (w.pos.x - car.pos.x) * V8.Cos(car.yaw) - (w.pos.z - car.pos.z) * V8.Sin(car.yaw);
            return VehicleRules.CarPoint(car, new XZ { x = (across < 0 ? -1 : 1) * DOOR_OUT, z = BACK[0].z });
        }

        /// <summary>To the back door on their own feet, and then down into the seat. True while they are at it.</summary>
        internal static bool GetIn(World world, Walker w, Stop s, Vehicle car)
        {
            if (s.walkIn != null)
            {
                var door = BackDoor(car, w);
                var far = V8.Hypot(door.x - w.pos.x, door.z - w.pos.z);
                // The car is off, or something is in the way: in they go.
                if (far > 0.12 && far < 7 && Math.Abs(car.speed) < 0.5 && world.t - s.walkIn.Value < 5)
                {
                    var v = Math.Min(FOLLOW, 1.4 + far * 0.4) * Types.DT;
                    var k = Math.Min(1, v / far);
                    w.pos.x += (door.x - w.pos.x) * k;
                    w.pos.z += (door.z - w.pos.z) * k;
                    VehicleRules.CollideCars(world, w.pos, 0.3);
                    Turn(w, door, 8);
                    w.phase += v * 4.5;
                    return true;
                }
                s.walkIn = null;
                s.sitDown = far < 1 ? world.t : -9;
                s.doorAt = new XZ(door);
            }
            var k1 = Math.Min(1, (world.t - (s.sitDown ?? -9)) / SIT_DOWN);
            var p = VehicleRules.CarPoint(car, BACK[(int)(s.seat ?? 0)]);
            var at = k1 < 1 && s.doorAt != null ? s.doorAt : p;
            w.pos.x = at.x + (p.x - at.x) * k1;
            w.pos.z = at.z + (p.z - at.z) * k1;
            w.yaw = car.yaw;
            return k1 < 1;
        }

        /// <summary>Out of the car at the station and in by its front door. True while they are on the way.</summary>
        internal static bool WalkInside(World world, Walker w, Stop s)
        {
            if (s.goIn == null) return false;
            if (world.t < s.goIn.Value && Js.Truthy(s.path?.Count))
            {
                var path = s.path.ConvertAll(p => new Vec3(p) { y = 0 });
                var was = new Vec3(w.pos);
                var part1 = WalkRules.WalkStep(world, w.pos, path, 1.9, 0.3);
                var yaw = part1.yaw;
                var arrived = part1.arrived;
                VehicleRules.CollideCars(world, w.pos, 0.3);
                w.yaw = SharedMath.WrapAngle(w.yaw + SharedMath.WrapAngle(yaw - w.yaw) * Math.Min(1, 8 * Types.DT));
                w.phase += V8.Hypot(w.pos.x - was.x, w.pos.z - was.z) * 4.5;
                s.path = path.ConvertAll<XZ>(x2 => x2);
                if (!arrived) return true;
            }
            s.goIn = null;
            s.path = null;
            w.ride = HIDDEN;
            return false;
        }

        /// <summary>The way from the car to the front desk, if there is one.</summary>
        internal static List<XZ> WayIn(World world, Walker w)
        {
            var door = world.level.doors?.Find(d => d.id == "station-lobby:lobbyDoor");
            if (door == null) return null;
            var desk = new Vec3 { x = door.hinge.x + door.width / 2, y = 0, z = door.hinge.z - 1.6 };
            return Nav.FindPath(world.level, new Vec3(w.pos) { y = 0 }, desk)?.ConvertAll(
                p => new XZ { x = p.x, z = p.z }
            );
        }

        /// <summary>One tick of somebody who has been stopped. True when that is all they do this tick.</summary>
        public static bool StopStep(World world, Walker w, double wi)
        {
            var s = w.stop;
            if (s == null) return false;
            var o = world.officers.At(s.by);
            switch (s.phase)
            {
                case "held":
                    w.react = null;
                    if (o == null || V8.Hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) > LEFT) Release(w);
                    else if (StreetWork.OnTheLine(w) && !Cuffing(world, w)) return true;
                    else if (Cuffing(world, w))
                        Turn(w, new XZ { x = 2 * w.pos.x - o.pos.x, z = 2 * w.pos.z - o.pos.z }, 9);
                    else Turn(w, o.pos, 6);
                    return true;
                case "ran":
                    if (world.t - s.since > RUN_FOR || o == null)
                    {
                        w.stop = null;
                        return false;
                    }
                    // Away from whoever is after them, for as long as it takes (`reactStep` does the running).
                    w.react = new Reaction(w.react) {
                        mode = "flee",
                        delay = 0,
                        t = 3,
                        then = 3,
                        speed = RUN,
                        from = new XZ { x = o.pos.x, z = o.pos.z },
                        home = w.react?.home ?? new XZ(s.from),
                    };
                    return false;
                case "cuffed":
                    w.react = null;
                    // The cuffs come off the way they went on: back turned, standing still.
                    if (o != null && w.down != true && Cuffing(world, w))
                        Turn(w, new XZ { x = 2 * w.pos.x - o.pos.x, z = 2 * w.pos.z - o.pos.z }, 9);
                    else Follow(world, w, s);
                    return true;
                case "riding":
                {
                    var car = world.cars.Find(c => c.id == s.car);
                    if (car == null || car.wreck != null)
                    {
                        s.phase = "cuffed";
                        s.since = world.t;
                        return true;
                    }
                    if (GetIn(world, w, s, car)) return true;
                    var home = world.level.points["patrolCarStart"] ?? world.level.points["playerStart"];
                    var there = V8.Hypot(car.pos.x - home.x, car.pos.z - home.z) < STATION;
                    if (!there || Math.Abs(car.speed) > 0.5 || world.t - s.since < 2) return true;
                    s.phase = "booked";
                    s.since = world.t;
                    {
                        var @out = BackDoor(car, w);
                        w.pos.x = @out.x;
                        w.pos.z = @out.z;
                        s.path = WayIn(world, w);
                        s.goIn = world.t + WALK_IN;
                    }
                    world.booked = (world.booked ?? 0) + 1;
                    return true;
                }
                case "booked":
                {
                    if (WalkInside(world, w, s)) return true;
                    var wait = JAIL[0] + Modifiers.HashSeed(
                        $"jail:{Js.Str(world.seed)}:{Js.Str(wi)}"
                    ) % (JAIL[1] - JAIL[0]);
                    var near = world.officers.Exists(x => V8.Hypot(x.pos.x - s.from.x, x.pos.z - s.from.z) < UNSEEN);
                    if (world.t - s.since < wait || near) return true;
                    w.pos.x = s.from.x;
                    w.pos.z = s.from.z;
                    w.ride = null;
                    w.stop = null;
                    if (w.post != null) w.post.off = null;
                    return true;
                }
            }
            return default;
        }
    }
}
