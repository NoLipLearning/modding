// From packages/sim/src/stopCar.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ShotAtWheelWho
    {
        public string id;
        public Vec3 pos;
    }

    public sealed partial class Moved
    {
        public double x;
        public double z;
        public LevelGeometry @out;
    }

    public static class StopCar
    {
        /// <summary>
        /// A stopped car that can leave (`stopCar` in an incident file). On those calls it is one of the world's
        /// cars instead of part of the scenery: it follows a route of the call's own when the script says so, the
        /// driver, the door and the window go with it (see `pointAt`), and the officer's patrol car is a real one
        /// to go after it in. It never runs into anyone's car: it stops short, and says so with a flag.
        /// </summary>
        /// <summary>It pulls away harder than traffic does, and brakes harder still.</summary>
        internal const double PULL = 4.5;

        internal const double BRAKE = 11;

        /// <summary>Clear road it wants in front of its nose (metres), and how long it sits there before it counts as boxed in.</summary>
        internal const double ROOM = 1.6;

        internal const double BOXED_S = 1.5;

        /// <summary>A window goes all the way up or down in this many seconds.</summary>
        internal const double WINDOW_S = 2.4;

        public static Vehicle StopCar_(IStopCarW w) => w.cars.Find(c => c.id == Points.STOP_CAR);

        /// <summary>Which way whoever sits in the stopped car faces when looking ahead (it is only scenery on most calls).</summary>
        public static double StopCarYaw(World w) => (StopCar_(w)?.yaw ?? Points.ParkedCar(w)?.rotY) ?? 0;

        /// <summary>Which way the car they sit in points: the stopped one, or the patrol car once they are in the back of it.</summary>
        public static double SeatHeading(World w, ISeatHeadingD d) =>
            d.loaded == true ? w.cars.Find(c => c.id == "unit")?.yaw ?? 0 : StopCarYaw(w);

        public static bool StopCarMoving(World w) => (StopCar_(w)?.speed ?? 0) > 0.3;

        /// <summary>The driver's window, 0 open to 1 shut.</summary>
        public static double StopCarWindow(World w) => StopCar_(w)?.window ?? 0;

        /// <summary>Puts the stopped car and the officer's own on the road, for a call that wants them.</summary>
        public static void PlaceStopCar(World world)
        {
            var unit = world.incident.unitCar;
            var spot = unit != null ? world.site?.points?["patrolCar"] ?? world.level.points["patrolCar"] : null;
            if (spot != null)
                world.cars.Add(
                    new Vehicle(VehicleRules.NewCar(
                        "unit",
                        new Vec3(spot) { y = 0 },
                        unit.yaw
                    )) { lights = true, suv = true }
                );
            var def = world.incident.stopCar;
            // One that only ever goes straight on is scenery until it does.
            if (def == null || def.routes.Values().TrueForAll(r => !Js.IsList(r))) return;
            var prop = world.site?.adds?.props?.Find(p => p.id == Points.STOP_CAR);
            if (prop == null) throw new Exception($"level {world.level.id} has no stopped car for this call");
            world.cars.Add(
                Js.Make(new Vehicle(VehicleRules.NewCar(
                    Points.STOP_CAR,
                    prop.pos,
                    prop.rotY ?? 0,
                    false
                )) { rail = 0, window = 0 }, o1 =>
                {
                    if (def.half != null) {
                        o1.half = new XZ(def.half);
                    }
                })
            );
            var at = world.site?.points?["patrolCar"] ?? world.level.points["patrolCar"];
            if (at != null)
                world.cars.Add(
                    new Vehicle(VehicleRules.NewCar(
                        "unit",
                        new Vec3(at) { y = 0 },
                        prop.rotY ?? 0
                    )) { lights = true, suv = true }
                );
        }

        /// <summary>Somebody is at the wheel: its driver, or whoever a script put there (`by`).</summary>
        internal static bool Manned(World world, Vehicle car)
        {
            if (car.by == "officer") return car.seats[0] >= 0 && world.officers.At(car.seats[0])?.alive == true;
            if (Js.Truthy(car.by)) return world.civilians.Exists(c => c.id == car.by && c.hp > 0 && c.state != "gone");
            return world.driver.state == "in_car" && world.driver.hp > 0;
        }

        /// <summary>Whoever moved it for its driver gets out again.</summary>
        internal static void GetOut(World world, Vehicle car)
        {
            var oi = car.seats[0];
            var o = car.by == "officer" ? world.officers.At(oi) : null;
            var at = VehicleRules.CarPoint(car, VehicleRules.DRIVER_DOOR);
            if (o != null)
            {
                car.seats.Put(0, -1);
                o.seated = false;
                o.pos = at;
                o.vel = new Vec3 { x = 0, y = 0, z = 0 };
                world.events.Add(new SimEvent { t = world.t, type = "carExit", oi = oi > 0 ? oi : (double?)null });
            }
            var c = world.civilians.Find(x => x.id == car.by);
            if (c != null && c.hp > 0)
            {
                c.pos = at;
                StageRules.RunAct(world, new PersonAct { who = c.id, @do = "stand" });
            }
            car.by = null;
        }

        /// <summary>A bystander shot at its wheel falls out beside it; with nobody driving, it rolls to a stop.</summary>
        public static void ShotAtWheel(World world, IShotAtWheelWho who)
        {
            var car = world.cars.Find(c => c.by == who.id);
            if (car == null) return;
            who.pos = VehicleRules.CarPoint(car, VehicleRules.DRIVER_DOOR);
            car.by = null;
        }

        /// <summary>It sets off along one of the call's routes. `by`: somebody other than its driver takes the wheel.</summary>
        public static void DriveOff(World world, string route, string by = null, double oi = 0)
        {
            object way = world.incident.stopCar?.routes[route];
            if (!Js.Truthy(way) || !Js.Truthy(by) && (world.driver.state != "in_car" || world.driver.hp <= 0)) return;
            var car = StopCar_(world);
            if (car == null)
            {
                var prop = Points.ParkedCar(world);
                if (prop == null) return;
                car = VehicleRules.NewCar(Points.STOP_CAR, prop.pos, prop.rotY ?? 0, false);
                // Windows it lost while it was only parked there stay broken.
                var lost = world.glass?[CarGlass.ParkedKey(prop.pos)];
                if (Js.Truthy(lost)) car.glass = lost;
                world.cars.Add(car);
            }
            if (Js.Truthy(by))
            {
                // Whoever had the wheel before gets out first.
                if (Js.Truthy(car.by)) GetOut(world, car);
                car.by = by;
                var o = by == "officer" ? world.officers.At(oi) : null;
                if (o != null)
                {
                    car.seats.Put(0, oi);
                    o.seated = true;
                    o.yaw = VehicleRules.SeatYaw(car);
                    o.crouch = false;
                    o.lean = 0;
                    world.events.Add(new SimEvent { t = world.t, type = "carEnter", oi = oi > 0 ? oi : (double?)null });
                }
                else StageRules.RunAct(world, new PersonAct { who = by, @do = "sit", h = 0.45 });
            }
            car.route = route;
            // Left part way along this same road (whoever had it is out of it): it goes on from there.
            var there = Js.IsList(way) ? PursuitRail.PoseAt(RailFor(world, route), car.rail ?? 0) : null;
            if (there == null || V8.Hypot(there.x - car.pos.x, there.z - car.pos.z) > 0.5) car.rail = 0;
            Raise(world, $"left:{route}");
            if (Js.Truthy(by) || Js.IsList(way) || ((IncidentStopCarRoutes)way).away != true) return;
            world.driver.fledOnce = true;
            world.events.Add(new SimEvent { t = world.t, type = "flee", car = true });
        }

        internal static Rail RailFor(World world, string route)
        {
            var path = Js.ListOf<XZ>(world.incident.stopCar.routes[route]);
            return PursuitRail.RailOf(
                world.level,
                new SpikePoint {
                    id = $"stop:{world.incident.id}:{route}",
                    name = route,
                    path = path,
                    at = path.FromEnd(1),
                }
            );
        }

        /// <summary>Something of the officer's in the way: how far the nose can still go.</summary>
        public static double RoomAhead(World world, Vehicle car)
        {
            var nose = car.half?.z ?? 2.4;
            var room = double.PositiveInfinity;
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            foreach (var o in world.cars.Each())
            {
                if (o == car) continue;
                foreach (var z in new List<double> { -2.2, 0, 2.2 })
                {
                    var p = VehicleRules.CarPoint(o, new XZ { x = 0, z = z });
                    var dx = p.x - car.pos.x;
                    var dz = p.z - car.pos.z;
                    var ahead = dx * s + dz * c;
                    if (ahead > 0 && Math.Abs(dx * c - dz * s) < 1.9) room = Math.Min(room, ahead - nose - 1);
                }
            }
            return room;
        }

        public static void Raise(World world, string name)
        {
            if (world.mission.flags.Contains(name)) return;
            world.mission.flags.Add(name);
            world.events.Add(new SimEvent { t = world.t, type = "flag", name = name });
        }

        /// <summary>How far off somebody on foot in front of the nose is.</summary>
        public static double PeopleAhead(World world, Vehicle car)
        {
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            var nose = car.half?.z ?? 2.4;
            var room = double.PositiveInfinity;
            var people = new List<ICivilianOrDriverOrOfficer>(world.officers.FindAll(
                o => o.away != true
                && o.seated != true
            ).ConvertAll<ICivilianOrDriverOrOfficer>(x1 => x1)) {
                Js.Spread(world.civilians.FindAll(x => x.state != "gone").ConvertAll<ICivilianOrDriverOrOfficer>(x2 => x2)),
                Js.Spread(world.extras.FindAll(x => x.state != "in_car").ConvertAll<ICivilianOrDriverOrOfficer>(x3 => x3)),
            };
            foreach (var item in people)
            {
                var pos = item.pos;
                var dx = pos.x - car.pos.x;
                var dz = pos.z - car.pos.z;
                var ahead = dx * s + dz * c;
                if (ahead > nose - 0.3 && Math.Abs(dx * c - dz * s) < 1.3) room = Math.Min(room, ahead - nose - 1);
            }
            return Math.Max(0, room);
        }

        /// <summary>This far off he has got away.</summary>
        internal const double AWAY_M = 45;

        /// <summary>
        /// Straight on, wherever it was stopped: a creep of a metre or two, or away for good. It won't run
        /// anybody over: with somebody standing in front of it, it stands there too. Nobody at the wheel (out
        /// of the car, or shot) and it rolls to a stop.
        /// </summary>
        internal static void StraightOn(World world, Vehicle car, IncidentStopCarRoutes way)
        {
            var was = car.rail ?? 0;
            var on = Manned(world, car);
            if (!on) car.speed = Math.Max(0, car.speed - BRAKE * Types.DT);
            else car.speed = Math.Min(way.top, car.speed + (way.away == true ? PULL * 1.4 : way.top) * Types.DT);
            var room = Math.Max(0, Math.Min(PeopleAhead(world, car), RoomAhead(world, car)));
            car.speed = Math.Min(car.speed, Math.Sqrt(2 * BRAKE * room));
            var step = Math.Min(Math.Min(car.speed * Types.DT, room), way.ahead - was);
            if (room < 0.05)
            {
                car.speed = 0;
                car.stuck = (car.stuck ?? 0) + Types.DT;
                if (car.stuck.Value > BOXED_S) Raise(world, "boxedIn");
            }
            else car.stuck = 0;
            car.rail = was + step;
            car.pos = new Vec3 {
                x = car.pos.x + V8.Sin(car.yaw) * step,
                y = 0,
                z = car.pos.z + V8.Cos(car.yaw) * step,
            };
            if (on && !Js.Truthy(car.by) && way.away == true && was < AWAY_M && car.rail.Value >= AWAY_M)
                DriverAi.Escape(world, true);
            if (car.rail.Value < way.ahead && (on || car.speed > 0)) return;
            if (car.rail.Value >= way.ahead) Raise(world, $"arrived:{car.route}");
            car.speed = 0;
            car.route = null;
            if (Js.Truthy(car.by)) GetOut(world, car);
        }

        /// <summary>He has his foot on the gas: he isn't getting out, answering or reaching for anything.</summary>
        public static bool DrivingAway(World w)
        {
            var route = StopCar_(w)?.route;
            object way = route == null ? null : w.incident.stopCar?.routes[route];
            return Js.Truthy(way) && !Js.IsList(way) && ((IncidentStopCarRoutes)way).away == true;
        }

        internal static readonly WeakMap<LevelGeometry, Moved> moved = new WeakMap<LevelGeometry, Moved>();

        /// <summary>
        /// The level's collision boxes as they stand now: the same list in the same order, with the stopped
        /// car's own boxes wherever it has got to.
        /// </summary>
        public static LevelGeometry GeometryNow(IGeometryNowWorld world)
        {
            // What has been knocked away is in nobody's way any more (Mayhem.cs).
            var g = Mayhem.Left(world as World, SharedInterior.LevelGeometry(world.level));
            var car = StopCar_((IStopCarW)world);
            var from = car != null ? Points.ParkedCar((IParkedCarWorld)world)?.pos : null;
            if (car == null || from == null) return g;
            var dx = car.pos.x - from.x;
            var dz = car.pos.z - from.z;
            if (!Js.Truthy(dx) && !Js.Truthy(dz)) return g;
            var hit = moved.Get(g);
            if (hit != null && hit.x == dx && hit.z == dz) return hit.@out;
            bool Mine(double x, double z) => V8.Hypot(x - from.x, z - from.z) < 0.6;
            var @out = new LevelGeometry(g) {
                solids = g.solids.ConvertAll(
                    b => Mine((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2)
                        ? (IAabb)new Aabb {
                            minX = b.minX + dx,
                            maxX = b.maxX + dx,
                            minZ = b.minZ + dz,
                            maxZ = b.maxZ + dz,
                        }
                        : b
                ),
                colliders = g.colliders.ConvertAll(
                    c => c.tag == "car"
                    && Mine(c.center.x, c.center.z)
                        ? new Box(c) { center = new Vec3 { x = c.center.x + dx, y = c.center.y, z = c.center.z + dz } }
                        : c
                ),
            };
            moved.Set(g, new Moved { x = dx, z = dz, @out = @out });
            return @out;
        }

        public static void UpdateStopCar(World world)
        {
            var car = StopCar_(world);
            if (car == null) return;
            var want = (car.windowTo ?? car.window) ?? 0;
            var now = car.window ?? 0;
            car.window = now + SharedMath.Clamp(want - now, -Types.DT / WINDOW_S, Types.DT / WINDOW_S);
            if (car.route == null) return;
            var rider = world.civilians.Find(c => c.id == car.by);
            if (rider != null)
            {
                rider.pos = VehicleRules.CarPoint(car, VehicleRules.SEATS[0], 0.2);
                rider.yaw = car.yaw;
            }
            // Nobody at the wheel: it rolls to a stop and stays there.
            var empty = !Manned(world, car) && !world.driver.escaped;
            if (empty && car.speed < 0.3)
            {
                car.speed = 0;
                car.route = null;
                if (Js.Truthy(car.by)) GetOut(world, car);
                return;
            }
            object way = world.incident.stopCar.routes[car.route];
            if (!Js.IsList(way))
            {
                StraightOn(world, car, (IncidentStopCarRoutes)way);
                return;
            }
            var rail = RailFor(world, car.route);
            var here = PursuitRail.PoseAt(rail, car.rail ?? 0);
            var room = RoomAhead(world, car) - ROOM;
            // The fastest it can go and still stop in the road it has.
            var limit = empty ? 0 : Math.Min(Math.Max(here.v, 1.2), Math.Sqrt(2 * BRAKE * Math.Max(0, room)));
            car.speed += SharedMath.Clamp(limit - car.speed, -BRAKE * Types.DT, PULL * Types.DT);
            if (car.speed < 0.05 && room <= 0.05)
            {
                car.speed = 0;
                car.stuck = (car.stuck ?? 0) + Types.DT;
                if (car.stuck.Value > BOXED_S) Raise(world, "boxedIn");
                return;
            }
            car.stuck = 0;
            car.rail = Math.Min(rail.total, (car.rail ?? 0) + car.speed * Types.DT);
            var at = PursuitRail.PoseAt(rail, car.rail.Value);
            car.pos = new Vec3 { x = at.x, y = 0, z = at.z };
            car.yaw = at.yaw;
            if (car.rail.Value >= rail.total)
            {
                Raise(world, $"arrived:{car.route}");
                car.speed = 0;
                car.route = null;
                if (Js.Truthy(car.by)) GetOut(world, car);
            }
        }
    }
}
