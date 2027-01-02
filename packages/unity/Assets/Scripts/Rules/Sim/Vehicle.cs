// From packages/sim/src/vehicle.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SeatOfResult2
    {
        public Vehicle car;
        public double seat;
    }

    public sealed partial class Best7
    {
        public Vehicle car;
        public double seat;
        public double d;
    }

    public sealed partial class Hit2
    {
        public Vec3 at;
        public Vehicle other;
    }

    public sealed partial class Spots3
    {
        public Vec3 pos;
        public double yaw;
        public double d;
    }

    public static class VehicleRules
    {
        /// <summary>
        /// Drivable cars: a simple bicycle model (throttle, brake, steering, drag) that stops against walls,
        /// cars and the map edge. A car faces (sin yaw, cos yaw), so yaw 0 is +z, the same way the car
        /// models are built. The driver's door is on the car's left (+x when facing +z).
        /// </summary>
        /// <summary>Pull-away for cars people drive (punchier, PR 266) and for traffic and the ambulance (as before).</summary>
        internal const double ACCEL = 10;

        internal const double AI_ACCEL = 6.5;

        internal const double BRAKE = 14;

        internal const double REVERSE = 3.5;

        internal const double MAX_SPEED = 24;

        internal const double MAX_REVERSE = 6;

        internal const double DRAG = 0.35;

        internal const double ROLL = 1.4;

        internal const double WHEELBASE = 2.8;

        internal const double MAX_STEER = 0.55;

        /// <summary>Half the car's footprint: width and length.</summary>
        public static readonly XZ CAR_HALF = new XZ { x = 0.95, z = 2.4 };

        /// <summary>Seat offsets in the car's own frame (x left, z forward): driver, front passenger.</summary>
        public static readonly List<XZ> SEATS = new List<XZ> {
            new XZ { x = 0.4, z = -0.15 },
            new XZ { x = -0.4, z = -0.15 },
        };

        /// <summary>Where you stand to get in or out, per seat.</summary>
        public static readonly List<XZ> DOORS = new List<XZ> {
            new XZ { x = 1.45, z = -0.15 },
            new XZ { x = -1.45, z = -0.15 },
        };

        /// <summary>The ambulance is longer and wider than a cruiser, and its cab is up front and higher off the road.</summary>
        public static readonly XZ AMBULANCE_HALF = new XZ { x = 1.06, z = 2.95 };

        internal static readonly List<XZ> VAN_SEATS = new List<XZ> {
            new XZ { x = 0.46, z = 1.2 },
            new XZ { x = -0.46, z = 1.2 },
        };

        internal static readonly List<XZ> VAN_DOORS = new List<XZ> {
            new XZ { x = 1.6, z = 1.3 },
            new XZ { x = -1.6, z = 1.3 },
        };

        internal static bool IsVan(Vehicle car) => car.ambulance == true && car.engine != true;

        /// <summary>Where people sit in this car, and where they stand to get in or out.</summary>
        public static List<XZ> SeatsIn(Vehicle car) => IsVan(car) ? VAN_SEATS : SEATS;

        public static List<XZ> DoorsOf(Vehicle car) => IsVan(car) ? VAN_DOORS : DOORS;

        /// <summary>How much higher than in a cruiser its seats are (m).</summary>
        public const double VAN_PERCH = 0.42;

        /// <summary>Driven by the people who came in it (the ambulance or fire crew), not by an officer.</summary>
        internal static bool ByCrew(Vehicle car) => car.ambulance == true && car.seats[0] < 0;

        /// <summary>The driver's door, in the car's own frame.</summary>
        public static readonly XZ DRIVER_DOOR = DOORS[0];

        /// <summary>How close to a door you must be to get in.</summary>
        public const double DOOR_REACH = 1.5;

        /// <summary>Too fast to jump out above this (m/s).</summary>
        internal const double EXIT_SPEED = 2;

        /// <summary>A car on flats: top speed (walking pace) and how hard the rims slow it (m/s, m/s²).</summary>
        public const double FLAT_MAX = 1.6;

        public const double FLAT_BRAKE = 7;

        /// <summary>Top speed of a cruiser that has hit too many things (m/s). Quick enough to be going on with.</summary>
        public const double WORN_MAX = 17;

        /// <summary>
        /// The handbrake (Space at the wheel). It locks the back wheels: held with the wheel turned, the tail comes
        /// round while the car goes on sliding the way it was going. Let go and the tyres bite: the way it is going
        /// swings back to the way it points, at the cost of speed. A tap swings it out, a long pull turns it right round.
        /// </summary>
        internal const double HAND_FROM = 4;

        /// <summary>How hard the locked wheels slow it, and what sliding sideways costs on top (m/s²).</summary>
        internal const double HAND_BRAKE = 6.5;

        internal const double SCRUB = 6;

        /// <summary>How fast the tail comes round at full lock and speed (radians/s), and the speed (m/s) that takes.</summary>
        internal const double SWING = 3.6;

        internal const double SWING_AT = 11;

        /// <summary>How fast the tyres find their grip again (1/s), and the slide too small to be one (radians).</summary>
        internal const double GRIP = 3.4;

        /// <summary>The same on a wet road (see `mess.ts`), and how much further the wheel brings it round there.</summary>
        internal const double WET_GRIP = 0.9;

        internal const double SPUN = 1.35;

        internal const double NO_SLIDE = 0.02;

        /// <summary>A point in the car's frame, in world space.</summary>
        public static Vec3 CarPoint(IStandUpWas car, XZ local, double y = 0)
        {
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            return new Vec3 {
                x = car.pos.x + local.x * c + local.z * s,
                y = y,
                z = car.pos.z - local.x * s + local.z * c,
            };
        }

        /// <summary>Where whoever has this seat is; up on a hill with the car, if it has driven onto one.</summary>
        internal static Vec3 SeatSpot(World world, Vehicle car, double seat) =>
            CarPoint(
                car,
                SeatsIn(car)[(int)seat],
                SharedTerrain.CarOnGround(world.level, car.pos, car.yaw).y - RoadworkRules.PitDrop(car.pit)
            );

        public static Vehicle NewCar(string id, Vec3 pos, double yaw = 0, bool police = true)
        {
            return new Vehicle {
                id = id,
                pos = new Vec3(pos),
                yaw = yaw,
                speed = 0,
                steer = 0,
                lights = false,
                siren = false,
                seats = SEATS.ConvertAll(_1 => (double)-1),
                police = police,
            };
        }

        /// <summary>The yaw an officer has when looking out of the windshield (officers look along -sin, -cos).</summary>
        public static double SeatYaw(Vehicle car)
        {
            return car.yaw + Math.PI;
        }

        /// <summary>The car's footprint as a box around it (bigger than the car when it is turned).</summary>
        public static IAabb CarBounds(Vehicle car, double pad = 0)
        {
            var s = Math.Abs(V8.Sin(car.yaw));
            var c = Math.Abs(V8.Cos(car.yaw));
            var half = car.half ?? CAR_HALF;
            var hx = half.x * c + half.z * s + pad;
            var hz = half.x * s + half.z * c + pad;
            return new Aabb {
                minX = car.pos.x - hx,
                maxX = car.pos.x + hx,
                minZ = car.pos.z - hz,
                maxZ = car.pos.z + hz,
            };
        }

        /// <summary>Three circles down the car's length (more for something as long as a fire engine), for collisions.</summary>
        internal static List<Vec3> Circles(Vehicle car)
        {
            if (car.half != null && car.half.z > CAR_HALF.z + 0.3)
            {
                var end = car.half.z - R;
                return new List<double> { -1, -0.5, 0, 0.5, 1 }.ConvertAll(
                    k => CarPoint(car, new XZ { x = 0, z = k * end })
                );
            }
            return new List<double> { -1.45, 0, 1.45 }.ConvertAll(z => CarPoint(car, new XZ { x = 0, z = z }));
        }

        /// <summary>How far from the car's middle the last of its circles can be.</summary>
        static double Reach(Vehicle car) => Math.Max(1.45, car.half?.z ?? 0);

        internal const double R = 1;

        /// <summary>True when the car, where it is now, would touch a wall, another car or the map edge.</summary>
        public static bool CarBlocked(World world, Vehicle car)
        {
            return Hits(world, car);
        }

        internal static bool Hits(World world, Vehicle car)
        {
            var b = world.level.bounds;
            var solids = SharedInterior.LevelGeometry(world.level).solids;
            foreach (var p in Circles(car))
            {
                if (p.x - R < b.minX || p.x + R > b.maxX || p.z - R < b.minZ || p.z + R > b.maxZ) return true;
                foreach (var s in ColliderGrid.SolidsNearPoint(solids, p.x, p.z, R))
                {
                    if (Mayhem.Soft(world, s)) continue;
                    var dx = p.x - Math.Max(s.minX, Math.Min(p.x, s.maxX));
                    var dz = p.z - Math.Max(s.minZ, Math.Min(p.z, s.maxZ));
                    if (dx * dx + dz * dz < R * R) return true;
                }
                foreach (var other in world.cars.Each())
                {
                    // Ambient cars ghost through each other at crossings rather than locking up.
                    if (other == car || car.ai != null && other.ai != null) continue;
                    // Nowhere near: looking for a place for the ambulance asks this thousands of times in one step.
                    var near = Reach(other) + R * 2 + 0.01;
                    if (Math.Abs(p.x - other.pos.x) > near || Math.Abs(p.z - other.pos.z) > near) continue;
                    foreach (var q in Circles(other)) if (V8.Hypot(p.x - q.x, p.z - q.z) < R * 2) return true;
                }
            }
            return false;
        }

        /// <summary>A standing person's radius against a car.</summary>
        internal const double PERSON_R = 0.35;

        /// <summary>Everyone on their feet outside a car: suspects, bystanders, pedestrians and officers.</summary>
        internal static List<Vec3> PeopleOnFoot(World world)
        {
            var @out = new List<Vec3>();
            foreach (var d in new List<Driver> { world.driver, Js.Spread(world.extras) })
                if (d.state != "in_car" && d.state != "prone" && d.state != "down" && d.ragdoll == null)
                    @out.Add(d.pos);
            foreach (var c in world.civilians) if (c.state != "gone" && c.state != "down") @out.Add(c.pos);
            foreach (var k in world.walkers.Each()) if (k.down != true && !StreetStop.OffStreet(k)) @out.Add(k.pos);
            foreach (var o in world.officers) if (o.alive && o.seated != true) @out.Add(o.pos);
            return @out;
        }

        /// <summary>Metres of clear road before someone on foot, the way the car is heading (`dir` 1 forward, -1 back).</summary>
        public static double ClearOfPeople(World world, Vehicle car, double dir)
        {
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            var clear = double.PositiveInfinity;
            var half = car.half ?? CAR_HALF;
            // The police dog counts as one of them, for as long as there is any helping him.
            var k = world.k9;
            var dog = k != null
            && k.phase != "waiting"
            && k.phase != "gone"
            && k.dog.mode != "dead"
                ? new List<Vec3> { k.dog.pos }
                : new List<Vec3>();
            foreach (var p in new List<Vec3> { Js.Spread(PeopleOnFoot(world)), Js.Spread(dog) })
            {
                var dx = p.x - car.pos.x;
                var dz = p.z - car.pos.z;
                var ahead = (dx * s + dz * c) * dir;
                if (ahead < 0 || Math.Abs(dx * c - dz * s) > half.x + PERSON_R + 0.2) continue;
                clear = Math.Min(clear, Math.Max(0, ahead - half.z - PERSON_R));
            }
            return clear;
        }

        /// <summary>The car officer `oi` sits in, and which seat (or null).</summary>
        public static ISeatOfResult2 SeatOf(World world, double oi)
        {
            foreach (var car in world.cars)
            {
                double seat = car.seats.IndexOf(oi);
                if (seat >= 0) return new SeatOfResult2 { car = car, seat = seat };
            }
            return null;
        }

        internal static double OfficerIndex(World world)
        {
            return world.officers.IndexOf(world.officer);
        }

        /// <summary>The nearest free seat whose door the acting officer stands at, if any.</summary>
        public static ISeatOfResult2 ReachableSeat(World world)
        {
            var o = world.officer;
            if (!o.alive || SeatOf(world, OfficerIndex(world)) != null) return null;
            Best7 best = null;
            foreach (var car in world.cars.Each())
            {
                if (car.engine != true && car.crewed != true && car.wreck == null)
                {
                    DoorsOf(car).ForAll(
                        (door, seat) =>
                        {
                            if (car.seats[(int)seat] >= 0 || Math.Abs(car.speed) > EXIT_SPEED || car.rail != null)
                                return;
                            var p = CarPoint(car, door);
                            var d = V8.Hypot(p.x - o.pos.x, p.z - o.pos.z);
                            if (d < DOOR_REACH && (best == null || d < best.d))
                                best = new Best7 { car = car, seat = seat, d = d };
                        }
                    );
                }
            }
            ISeatOfResult2 b = best;
            return b != null ? (ISeatOfResult2)new SeatOfResult2 { car = b.car, seat = b.seat } : null;
        }

        /// <summary>The use-key (F) hint for cars, or null when F does something else here.</summary>
        public static string CarHint(World world)
        {
            var mine = SeatOf(world, OfficerIndex(world));
            if (mine != null)
            {
                if (mine.car.pit != null && mine.seat == 0)
                    return $"Hold {(mine.car.pit.end > 0 ? "S  Back it out" : "W  Pull it out")}   F  Get out";
                var v = Math.Abs(mine.car.speed);
                var slides = mine.seat == 0
                && v > HAND_FROM * 2;
                var exit = v <= EXIT_SPEED
                    ? "F  Get out"
                    : $"Slow down to get out{(slides ? "   Space  Handbrake" : "")}";
                return mine.seat == 0
                    ? $"{exit}   L  {(mine.car.lights ? "Lights off" : "Lights")}   Hold L  {(mine.car.siren ? "Siren off" : "Siren")}"
                    : exit;
            }
            var r = ReachableSeat(world);
            return r != null ? (r.seat == 0 ? "F  Get in (drive)" : "F  Get in") : null;
        }

        /// <summary>Whoever is in this seat gets out, beside their door.</summary>
        public static void OutOf(World world, Vehicle car, double seat)
        {
            var o = world.officers.At(car.seats[(int)seat]);
            car.seats.Put(seat, -1);
            // A foot left on the pedal would go on driving it: an ambulance with nobody at the wheel is its crew's.
            if (seat == 0) car.input = null;
            if (o == null) return;
            o.seated = false;
            o.perch = null;
            o.pos = CarPoint(car, DoorsOf(car)[(int)seat]);
            o.vel = new Vec3 { x = 0, y = 0, z = 0 };
        }

        /// <summary>Puts the acting officer in a seat, or back out of the car. Returns true if it did either.</summary>
        public static bool UseCar(World world)
        {
            var oi = OfficerIndex(world);
            var o = world.officer;
            var mine = SeatOf(world, oi);
            if (mine != null)
            {
                // A script's drive (`by`) lets them out where it ends, not on a second press of the key.
                if (Js.Truthy(mine.car.by) || Math.Abs(mine.car.speed) > EXIT_SPEED) return true;
                OutOf(world, mine.car, mine.seat);
                world.events.Add(new SimEvent { t = world.t, type = "carExit", oi = oi > 0 ? oi : (double?)null });
                return true;
            }
            var r = ReachableSeat(world);
            if (r == null) return false;
            r.car.seats.Put(r.seat, oi);
            o.seated = true;
            if (IsVan(r.car)) o.perch = VAN_PERCH;
            // Sit facing the road, not the door you walked up to (the client turns the camera to match).
            o.yaw = SeatYaw(r.car);
            o.crouch = false;
            o.lean = 0;
            world.events.Add(new SimEvent { t = world.t, type = "carEnter", oi = oi > 0 ? oi : (double?)null });
            return true;
        }

        /// <summary>Keeps a seated officer in their seat; the driver's keys drive. L toggles the light bar; holding L toggles the siren.</summary>
        public static bool UpdateSeated(World world, PlayerInput input)
        {
            var oi = OfficerIndex(world);
            var mine = SeatOf(world, oi);
            if (mine == null) return false;
            var o = world.officer;
            if (mine.seat == 0)
            {
                var car = mine.car;
                car.input = new VehicleInput {
                    throttle = Math.Max(-1, Math.Min(1, input.move.z)),
                    steer = Math.Max(-1, Math.Min(1, input.move.x)),
                    handbrake = input.jump == true ? true : (bool?)null,
                };
                if ((input.flashlightToggle || input.siren == true) && !Js.Truthy(car.by))
                {
                    if (input.siren == true)
                    {
                        car.siren = !car.siren;
                        if (car.siren) car.lights = true;
                    }
                    else if (car.lights) car.lights = car.siren = false;
                    else car.lights = true;
                    world.events.Add(
                        new SimEvent { t = world.t, type = "carLights", lights = car.lights, siren = car.siren }
                    );
                }
            }
            // Either seat can work the radio.
            if (input.carRadio == true)
            {
                mine.car.radio = mine.car.radio != true;
                world.events.Add(new SimEvent { t = world.t, type = "carRadio", on = mine.car.radio });
            }
            o.yaw = input.yaw;
            o.pitch = Math.Max(-1.35, Math.Min(1.35, input.pitch));
            if (input.weapon != null) o.weapon = input.weapon.Value;
            o.vel = new Vec3 { x = 0, y = 0, z = 0 };
            o.pos = SeatSpot(world, mine.car, mine.seat);
            // Also when they were sat in it as this call began.
            if (IsVan(mine.car)) o.perch = VAN_PERCH;
            return true;
        }

        /// <summary>Moves every car one tick from its driver's last input (a car nobody drives rolls to a stop).</summary>
        public static void UpdateCars(World world)
        {
            foreach (var car in world.cars.Each())
            {
                // The pursuit moves its own cars (see `pursuit.ts`).
                if (car.rail != null) continue;
                if (Smash.Shoved(world, car)) continue;
                if (MessRules.Sliding(world, car)) continue;
                if (car.loading == true)
                {
                    car.speed = 0;
                    continue;
                }
                if (car.pit != null)
                {
                    RoadworkRules.StepPit(world, car);
                    continue;
                }
                var drv = car.seats[0];
                var driving = Js.Let(car.ai != null
                || ByCrew(car), out var t1) ? t1 : drv >= 0 ? world.officers.At(drv)?.alive : false;
                var part2 = driving == true
                && car.input != null
                    ? car.input
                    : new VehicleInput { throttle = 0, steer = 0 };
                bool patrol = driving == true && drv >= 0 && car.ai == null && car.police && car.ambulance != true && car.rail == null;
                var throttle = part2.throttle;
                var steer = part2.steer;
                var v = car.speed;
                var pull = car.ai != null
                || ByCrew(car)
                    ? AI_ACCEL * (1 - v / MAX_SPEED)
                    : ACCEL * (1 - V8.Pow(v / MAX_SPEED, 2));
                if (throttle > 0) v += (v < 0 ? BRAKE : pull) * throttle * Types.DT;
                else if (throttle < 0) v += (v > 0 ? -BRAKE : -REVERSE) * -throttle * Types.DT;
                else v -= Js.Sign(v) * Math.Min(Math.Abs(v), ROLL * Types.DT);
                v -= v * DRAG * Types.DT * (Math.Abs(v) / MAX_SPEED);
                // On flat tyres the rims drag it down to walking pace (see `spikes.ts`).
                if (Js.Truthy(car.flats) && Math.Abs(v) > FLAT_MAX)
                    v -= Js.Sign(v) * Math.Min(Math.Abs(v) - FLAT_MAX, (FLAT_BRAKE + ACCEL) * Types.DT);
                // Beat up badly enough, it won't do its top speed (see `fleet.ts`).
                if ((car.wear ?? 0) >= FleetRules.WEAR_BAD && v > WORN_MAX)
                    v -= Math.Min(v - WORN_MAX, (FLAT_BRAKE + ACCEL) * Types.DT);
                // The handbrake: no pull while it is on, and whatever slides sideways scrubs speed off.
                var pulled = driving == true
                && car.ai == null
                && car.input?.handbrake == true;
                if (pulled)
                {
                    v = Math.Min(Math.Abs(car.speed), Math.Abs(v)) * Js.Sign(car.speed);
                    var brake = patrol ? PatrolHandling.LockBrake(car.drift ?? 0) : HAND_BRAKE;
                    v -= Js.Sign(v) * Math.Min(Math.Abs(v), brake * Types.DT);
                }
                if (Js.Truthy(car.drift))
                    v -= Js.Sign(v) * Math.Min(Math.Abs(v), Math.Abs(V8.Sin(car.drift.Value)) * SCRUB * Types.DT);
                // Swung right round it may be sliding backwards faster than it can reverse.
                car.speed = Math.Max(
                    Js.Truthy(car.drift) || pulled ? -MAX_SPEED : -MAX_REVERSE,
                    Math.Min(MAX_SPEED, v)
                );
                // Steering: right (+x) turns toward -x when facing +z; less lock at speed.
                var @lock = MAX_STEER * (1 - 0.55 * Math.Min(1, Math.Abs(car.speed) / MAX_SPEED));
                if (patrol) car.steer = PatrolHandling.Steer(car.steer, -steer, @lock, car.speed, pulled, Types.DT);
                else car.steer += (-steer * @lock - car.steer) * Math.Min(1, 8 * Types.DT);
                if (Math.Abs(car.speed) < 1e-3)
                {
                    car.drift = null;
                    continue;
                }
                var was = new StandUpWas { pos = new Vec3(car.pos), yaw = car.yaw };
                var turn = car.speed / WHEELBASE * V8.Tan(car.steer) * Types.DT;
                var wet = car.ai == null
                && MessRules.NoGrip(world, car);
                if (patrol) turn = PatrolHandling.Corner(turn / Types.DT, car.speed, pulled) * Types.DT;
                if (pulled || Js.Truthy(car.drift) || wet) Swing(car, pulled, turn, car.steer / @lock, wet, patrol);
                else car.yaw += turn;
                var course = car.yaw + (car.drift ?? 0);
                car.pos.x += V8.Sin(course) * car.speed * Types.DT;
                car.pos.z += V8.Cos(course) * car.speed * Types.DT;
                if (car.ai == null && !ByCrew(car) && Hits(world, car) && Slide(world, car, was))
                {
                }
                if (Hits(world, car))
                {
                    car.drift = null;
                    var hard = Math.Abs(car.speed);
                    double? kept = null;
                    if (hard > 6)
                    {
                        world.events.Add(
                            new SimEvent {
                                t = world.t,
                                type = "carCrash",
                                speed = Math.Abs(car.speed),
                                car = car.id,
                                at = new Vec3(car.pos),
                            }
                        );
                        FleetRules.WearCar(car, hard);
                        var hit = Touched(world, car);
                        if (hit != null)
                        {
                            kept = Smash.Hit(world, hit.other, hit.at, V8.Sin(course) * car.speed, V8.Cos(course) * car.speed, Smash.Weight(car));
                            CarDents.DentAt(car, hit.at, hard);
                            Smash.Near(world, car, hit.at, hard);
                            if (hit.other != null && hit.other.rail == null) CarDents.DentAt(hit.other, hit.at, hard);
                        }
                        if (car.ai == null && !ByCrew(car)) TownJokes.HitBuilding(world, car.pos);
                    }
                    var hitAt = car.speed;
                    car.pos = was.pos;
                    car.yaw = was.yaw;
                    car.speed = kept is { } part ? car.speed * part * 0.85 : -car.speed * 0.15;
                    // A player's car glances off the way a hit corner pushes it, rather than freezing square on.
                    if (car.ai == null && !ByCrew(car)) Glance(world, car, hitAt);
                    // A player pressing on against a wall for a few seconds is wedged: back on the road (plan W5).
                    if (car.ai == null && !ByCrew(car) && Math.Abs(throttle) > 0.3)
                        car.stuck = (car.stuck ?? 0) + Types.DT;
                    if ((car.stuck ?? 0) >= UNSTICK_AFTER) Unstick(world, car);
                }
                else if (CarHit.StrikePeople(world, car))
                {
                    // Only creeping, or they have a wall behind them: people are solid (see `carHit.ts` for the rest).
                    car.pos = was.pos;
                    car.yaw = was.yaw;
                    car.speed = 0;
                }
                else if (Js.Truthy(car.stuck) && Math.Abs(car.speed) > 1) car.stuck = 0;
            }
            // Whoever is inside rides along.
            foreach (var car in world.cars.Each())
            {
                car.seats.ForAll(
                    (oi, seat) =>
                    {
                        var o = oi >= 0 ? world.officers.At(oi) : null;
                        if (o != null) o.pos = SeatSpot(world, car, seat);
                    }
                );
            }
        }

        /// <summary>One tick of sliding: `turn` is how far it would have turned on its wheels, `wheel` how far they are over (-1 to 1).</summary>
        internal static void Swing(Vehicle car, bool pulled, double turn, double wheel, bool wet = false, bool patrol = false)
        {
            var drift = car.drift ?? 0;
            if (pulled && Math.Abs(car.speed) > HAND_FROM)
            {
                var round = patrol ? PatrolHandling.Slide(wheel, car.speed, drift) * Types.DT : wheel * SWING * Math.Min(1, Math.Abs(car.speed) / SWING_AT) * Js.Sign(car.speed) * Types.DT;
                car.yaw += round;
                drift -= round;
            }
            else
            {
                // On water or fruit it comes round too far, and goes on the way it was going.
                car.yaw += wet ? turn * SPUN : turn;
                if (wet) drift -= turn * SPUN;
                // More than sideways: it is going backwards now, and the tyres bite that way.
                if (Math.Abs(drift) > Math.PI / 2)
                {
                    car.speed = -car.speed;
                    drift -= Js.Sign(drift) * Math.PI;
                }
                double grip = wet ? WET_GRIP : patrol ? PatrolHandling.Bite(drift, wheel * Js.Sign(car.speed)) : GRIP;
                drift *= V8.Exp(-grip * Types.DT);
            }
            drift = V8.Atan2(V8.Sin(drift), V8.Cos(drift));
            if (Math.Abs(drift) < NO_SLIDE) car.drift = null;
            else car.drift = drift;
        }

        /// <summary>What the car, where it is now, is touching: the spot, and the other car if it is one.</summary>
        internal static Hit2 Touched(World world, Vehicle car)
        {
            var b = world.level.bounds;
            var solids = SharedInterior.LevelGeometry(world.level).solids;
            var rings = Circles(car);
            // From the end it is going toward, so a car run flat along a wall is hit at the front.
            if (car.speed > 0) rings.Reversed();
            foreach (var p in rings.Each())
            {
                foreach (var s in ColliderGrid.SolidsNearPoint(solids, p.x, p.z, R))
                {
                    if (Mayhem.Soft(world, s)) continue;
                    var x = Math.Max(s.minX, Math.Min(p.x, s.maxX));
                    var z = Math.Max(s.minZ, Math.Min(p.z, s.maxZ));
                    if (V8.Pow(p.x - x, 2) + V8.Pow(p.z - z, 2) < R * R)
                        return new Hit2 { at = new Vec3 { x = x, y = 0, z = z } };
                }
                foreach (var other in world.cars.Each())
                {
                    if (other == car || car.ai != null && other.ai != null) continue;
                    foreach (var q in Circles(other))
                        if (V8.Hypot(p.x - q.x, p.z - q.z) < R * 2)
                            return new Hit2 {
                                at = new Vec3 { x = (p.x + q.x) / 2, y = 0, z = (p.z + q.z) / 2 },
                                other = other,
                            };
                }
                var x1 = Math.Max(b.minX, Math.Min(b.maxX, p.x + Js.Sign(p.x) * R));
                if (Math.Abs(p.x - x1) < R - 0.001) return new Hit2 { at = new Vec3 { x = x1, y = 0, z = p.z } };
                var z1 = Math.Max(b.minZ, Math.Min(b.maxZ, p.z + Js.Sign(p.z) * R));
                if (Math.Abs(p.z - z1) < R - 0.001) return new Hit2 { at = new Vec3 { x = p.x, y = 0, z = z1 } };
            }
            return null;
        }

        /// <summary>Below this share of its speed along the wall, a hit is head-on: the car stops (about 70 degrees).</summary>
        internal const double SLIDE_MIN = 0.35;

        /// <summary>How much of the gap to the wall's line the car turns each tick while it scrapes along.</summary>
        internal const double SLIDE_ALIGN = 0.3;

        /// <summary>Speed into the wall (m/s) from which a scrape leaves a dent.</summary>
        internal const double SCRAPE = 6;

        /// <summary>
        /// A glancing hit: instead of stopping dead, the car keeps the part of its move along the wall
        /// (walls are boxes on the x/z axes), loses the part going into it, and swings toward the wall's line.
        /// Returns false (nothing changed) for a head-on hit or when no slide is clear.
        /// </summary>
        internal static bool Slide(World world, Vehicle car, IStandUpWas was)
        {
            var dx = car.pos.x - was.pos.x;
            var dz = car.pos.z - was.pos.z;
            var len = V8.Hypot(dx, dz);
            if (len < 1e-6) return false;
            var tried = new StandUpWas { pos = new Vec3(car.pos), yaw = car.yaw };
            var spot = Touched(world, car)?.at;
            // The bigger part of the move first: that is the way along the wall.
            var tries = Math.Abs(dx) >= Math.Abs(dz)
                ? new List<XZ> { new XZ { x = dx, z = 0 }, new XZ { x = 0, z = dz } }
                : new List<XZ> { new XZ { x = 0, z = dz }, new XZ { x = dx, z = 0 } };
            foreach (var m in tries.Each())
            {
                var share = V8.Hypot(m.x, m.z) / len;
                if (share < SLIDE_MIN) continue;
                foreach (var yaw in new List<double> { tried.yaw, was.yaw })
                {
                    car.pos = new Vec3(was.pos) { x = was.pos.x + m.x, z = was.pos.z + m.z };
                    car.yaw = yaw;
                    if (Hits(world, car)) continue;
                    // Went into it hard before it slid off: that side has a dent now.
                    var into = Math.Abs(car.speed) * Math.Sqrt(Math.Max(0, 1 - share * share));
                    if (into > SCRAPE && spot != null) CarDents.DentAt(car, spot, into);
                    car.speed *= share;
                    // Sliding: it goes on along the wall, whichever way it is pointing.
                    if (Js.Truthy(car.drift))
                    {
                        var way = V8.Atan2(m.x, m.z) + (car.speed < 0 ? Math.PI : 0) - car.yaw;
                        car.drift = V8.Atan2(V8.Sin(way), V8.Cos(way));
                        return true;
                    }
                    // Swing the car toward the wall's line (either end of it, whichever is nearer its heading).
                    var line = m.x != 0 ? Math.PI / 2 : 0;
                    var turn = WrapHalf(line - car.yaw);
                    car.yaw += turn * SLIDE_ALIGN;
                    if (Hits(world, car)) car.yaw -= turn * SLIDE_ALIGN;
                    return true;
                }
            }
            car.pos = tried.pos;
            car.yaw = tried.yaw;
            return false;
        }

        /// <summary>The most a head-on hit turns the car (radians), reached at 15 m/s.</summary>
        internal const double GLANCE_MAX = 0.14;

        /// <summary>
        /// Head-on hit: if one front (or rear, when reversing) corner is in the wall and the other is
        /// clear, the car turns away from the hit corner, a little more the harder it hit. Deterministic,
        /// so co-op agrees; never turns the car into something.
        /// </summary>
        internal static void Glance(World world, Vehicle car, double speed)
        {
            // Every few centimetres on the way: a building's wall is only 12 cm thick since they can be entered,
            // and one look 25 cm ahead went straight through it.
            var half = car.half ?? CAR_HALF;
            bool Blocked(double x) =>
                new List<double> { 0.05, 0.1, 0.15, 0.2, 0.25 }.Exists(
                    ahead => PointBlocked(
                        world,
                        car,
                        CarPoint(car, new XZ { x = x, z = Js.Sign(speed) * (half.z + ahead) })
                    )
                );
            var left = Blocked(half.x);
            var right = Blocked(-half.x);
            if (left == right) return;
            // Hit on the left (+x) corner going forward: swing the nose right (yaw down), and the mirror.
            var turn = (left ? -1 : 1) * Js.Sign(speed) * GLANCE_MAX * Math.Min(1, Math.Abs(speed) / 15);
            car.yaw += turn;
            if (Hits(world, car)) car.yaw -= turn;
        }

        /// <summary>True when a point is inside a wall or another car's footprint, or off the map.</summary>
        internal static bool PointBlocked(World world, Vehicle car, Vec3 p)
        {
            var b = world.level.bounds;
            if (p.x < b.minX || p.x > b.maxX || p.z < b.minZ || p.z > b.maxZ) return true;
            foreach (var s in SharedInterior.LevelGeometry(world.level).solids)
                if (p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ && !Mayhem.Soft(world, s)) return true;
            foreach (var other in world.cars)
            {
                if (other == car) continue;
                var s = V8.Sin(other.yaw);
                var c = V8.Cos(other.yaw);
                var dx = p.x - other.pos.x;
                var dz = p.z - other.pos.z;
                var half = other.half ?? CAR_HALF;
                if (Math.Abs(dx * c - dz * s) < half.x && Math.Abs(dx * s + dz * c) < half.z) return true;
            }
            return false;
        }

        /// <summary>An angle folded into (-pi/2, pi/2]: the turn to a line, which has two ends.</summary>
        internal static double WrapHalf(double a)
        {
            return a - Math.PI * Js.Round(a / Math.PI);
        }

        /// <summary>Seconds of driving into a wall before the car is put back on the road.</summary>
        public const double UNSTICK_AFTER = 4;

        /// <summary>Puts a wedged car on the nearest clear stretch of road, pointing along it, stopped.</summary>
        public static bool Unstick(World world, Vehicle car)
        {
            car.stuck = 0;
            var spots = new List<Spots3>();
            foreach (var s in world.level.surfaces ?? new List<LevelSurfaces>())
            {
                if (s.kind != "road") continue;
                var a = s.area;
                var alongX = a.maxX - a.minX > a.maxZ - a.minZ;
                var cx = (a.minX + a.maxX) / 2;
                var cz = (a.minZ + a.maxZ) / 2;
                var x = alongX ? Math.Max(a.minX + 3, Math.Min(a.maxX - 3, car.pos.x)) : cx;
                var z = alongX ? cz : Math.Max(a.minZ + 3, Math.Min(a.maxZ - 3, car.pos.z));
                // Keep roughly the way it was pointing.
                var @base = alongX ? Math.PI / 2 : 0;
                var yaw = V8.Cos(car.yaw - @base) >= 0 ? @base : @base + Math.PI;
                spots.Add(
                    new Spots3 {
                        pos = new Vec3 { x = x, y = car.pos.y, z = z },
                        yaw = yaw,
                        d = V8.Hypot(x - car.pos.x, z - car.pos.z),
                    }
                );
            }
            spots.SortJs((p, q) => p.d - q.d);
            var was = new StandUpWas { pos = new Vec3(car.pos), yaw = car.yaw };
            foreach (var sp in spots.Each())
            {
                if (RoadworkRules.InWorks(world.roadwork, sp.pos, 3)) continue;
                car.pos = new Vec3(sp.pos);
                car.yaw = sp.yaw;
                if (!Hits(world, car))
                {
                    car.speed = 0;
                    car.steer = 0;
                    return true;
                }
            }
            car.pos = was.pos;
            car.yaw = was.yaw;
            return false;
        }

        /// <summary>Pushes a walker out of every car (cars are solid to people on foot).</summary>
        public static void CollideCars(World world, Vec3 p, double r)
        {
            MessRules.RoundStands(world, p, r);
            foreach (var car in world.cars)
            {
                var dx = p.x - car.pos.x;
                var dz = p.z - car.pos.z;
                var half = car.half ?? CAR_HALF;
                // Nowhere near it, however it stands.
                var near = half.x + half.z + r + 0.01;
                if (dx > near || dx < -near || dz > near || dz < -near) continue;
                // Work in the car's frame, where its footprint is an axis-aligned box.
                var s = V8.Sin(car.yaw);
                var c = V8.Cos(car.yaw);
                var lx = dx * c - dz * s;
                var lz = dx * s + dz * c;
                var nx = Math.Max(-half.x, Math.Min(lx, half.x));
                var nz = Math.Max(-half.z, Math.Min(lz, half.z));
                var ox = lx - nx;
                var oz = lz - nz;
                var d = V8.Hypot(ox, oz);
                if (d >= r) continue;
                if (d > 1e-6)
                {
                    ox = nx + ox / d * r;
                    oz = nz + oz / d * r;
                }
                else
                {
                    // Inside: out through the nearest side.
                    var toX = half.x - Math.Abs(lx);
                    var toZ = half.z - Math.Abs(lz);
                    ox = toX < toZ ? Js.Sign(Js.Or(lx, 1)) * (half.x + r) : lx;
                    oz = toX < toZ ? lz : Js.Sign(Js.Or(lz, 1)) * (half.z + r);
                }
                p.x = car.pos.x + ox * c + oz * s;
                p.z = car.pos.z - ox * s + oz * c;
            }
            RoadworkRules.KeepOffWorks(world, p, r);
        }
    }
}
