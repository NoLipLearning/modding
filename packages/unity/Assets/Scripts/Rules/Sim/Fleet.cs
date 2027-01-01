// From packages/sim/src/fleet.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FleetJob
    {
        public string kind;
        /// <summary>The officer who asked.</summary>
        public double by;
        /// <summary>coming: not here yet. fly: on its way in. work: putting the crate down, or fixing. leave: off home.</summary>
        public string phase;
        /// <summary>When this phase began, and when a coming one shows up.</summary>
        public double since;
        public Vec3 pos;
        public double yaw;
        /// <summary>Where the crate goes down.</summary>
        public Vec3 spot;
    }

    public sealed partial class AmmoCrate
    {
        public Vec3 pos;
        public double yaw;
        public double t;
        /// <summary>Officers who have filled up from it.</summary>
        public List<double> got;
    }

    public sealed partial class Fleet
    {
        public List<FleetJob> jobs;
        public AmmoCrate crate;
    }

    public sealed partial class FrameFleet
    {
        public FrameFleetCrate crate;
        public List<FrameFleetDrones> drones;
    }

    public sealed partial class FrameFleetDrones
    {
        public double? fixing;
        public bool? crate;
        public string kind;
        public Vec3 pos;
        public double yaw;
    }

    public sealed partial class FrameFleetCrate
    {
        public Vec3 pos;
        public double yaw;
        public double age;
    }

    public static class FleetRules
    {
        public static readonly List<string> FLEET_IDS = new List<string> { "ammo", "repair" };

        /// <summary>From the radio call to the drone coming over the houses (it needs about three seconds more).</summary>
        public const double FLEET_ETA = 9;

        /// <summary>How long it takes over the hood.</summary>
        public const double FIX_S = 4.5;

        internal const double DROP_S = 0.9;

        /// <summary>The crate stays this long, and fills you up from this close (from the driver's seat too).</summary>
        public const double CRATE_S = 120;

        public const double CRATE_REACH = 1.6;

        internal const double CRATE_REACH_SEATED = 3;

        internal const double LEAVE_S = 4;

        /// <summary>It comes in from this far off and this high, this fast.</summary>
        internal const double FROM_M = 48;

        internal const double HIGH = 13;

        /// <summary>Down a hallway it stays under the ceiling and takes it easier.</summary>
        internal const double HALL_HIGH = 1.8;

        internal const double HALL_SPEED = 5;

        internal const double SPEED = 20;

        /// <summary>Fast enough to catch a cruiser flat out.</summary>
        internal const double CHASE_SPEED = 32;

        /// <summary>Slower than this counts as stopped, to be worked on or handed a crate.</summary>
        internal const double STOPPED = 0.8;

        /// <summary>A cruiser this worn smokes from the hood, and this worn it will not do its top speed.</summary>
        public const double WEAR_SMOKE = 0.3;

        public const double WEAR_BAD = 0.7;

        public const string AMMO_COMING = "Copy, Unit 12. Drone's on its way with more.";

        public const string AMMO_INSIDE = "Unit 12, your ammo's outside. The drone doesn't do doors.";

        public const string AMMO_HERE = "Unit 12, that's your ammo. It's right next to you.";

        public const string FIX_COMING = "Yeah, fleet saw. Drone's coming, stay with the car.";

        public const string FIX_FINE = "Your car's fine, Unit 12. They're sending the drone anyway, it's already up.";

        public const string FIX_WAITING = "Unit 12, you gotta stop the car. It can't fix it while you're driving it.";

        public const string FIX_DONE = "Fleet says you're good.";

        public const string ALREADY = "It's coming, Unit 12. It's a drone, it's doing its best.";

        internal static Room RoomOf(World world, Vec3 p) =>
            SharedLevel.EveryRoom(world.level).Find(
                r => r.areas.Exists(q => p.x >= q.minX && p.x <= q.maxX && p.z >= q.minZ && p.z <= q.maxZ)
            );

        /// <summary>The top of the stairs, on a level that is all inside a building (the apartment): there it comes up those.</summary>
        internal static Vec3 Stairs(World world)
        {
            var p = Points.PointAt(world, "hallExit");
            return p != null && RoomOf(world, p) != null ? p : null;
        }

        /// <summary>Somewhere the drone can get to: under the sky, or the hallway the stairs come up into.</summary>
        internal static bool Reachable(World world, Vec3 p)
        {
            var top = Stairs(world);
            return top != null ? RoomOf(world, p) == RoomOf(world, top) : RoomOf(world, p) == null;
        }

        /// <summary>The unit's own cruisers: not traffic, a car on a chase, the ambulance or Unit 14's.</summary>
        internal static bool Ours(Vehicle c) =>
            c.police
            && c.ai == null
            && c.ambulance != true
            && c.rail == null
            && !Js.Truthy(c.by)
            && c.id != Backup.BACKUP_CAR;

        /// <summary>The cruiser a repair is for: the one the officer sits in, else the nearest.</summary>
        public static Vehicle FleetCar(World world, Officer o = null)
        {
            o ??= world.officer;
            var mine = VehicleRules.SeatOf(world, world.officers.IndexOf(o))?.car;
            if (mine != null && Ours(mine)) return mine;
            return world.cars.FindAll(Ours).SortJs(
                (a, b) => SharedMath.Dist2d(a.pos, o.pos) - SharedMath.Dist2d(b.pos, o.pos)
            ).At(0);
        }

        /// <summary>Anything for fleet services to fix.</summary>
        public static bool NeedsFix(Vehicle c) => Js.Truthy(c.flats) || (c.wear ?? 0) >= WEAR_SMOKE;

        /// <summary>Whether the drone comes here: not into a Real Call, a serious one, the ride-along, the horde or the hills.</summary>
        internal static bool Served(World world)
        {
            var incident = world.incident;
            var opts = world.opts;
            var level = world.level;
            if (opts.patrol == true) return true;
            return !(incident.real != null || incident.serious != null || incident.tutorial != null || opts.horde == true || level.terrain != null);
        }

        internal static FleetJob JobOf(World world, string kind) =>
            world.fleet?.jobs.Find(j => j.kind == kind && j.phase != "leave");

        /// <summary>What the radio offers from fleet services right now.</summary>
        public static List<string> FleetCalls(World world)
        {
            if (!Served(world) || world.mission.ended) return new List<string>();
            return FLEET_IDS.FindAll(k => k == "ammo" || FleetCar(world) != null);
        }

        /// <summary>The radio call for ammo or a repair.</summary>
        public static void CallFleet(World world, string kind)
        {
            if (!FleetCalls(world).Contains(kind)) return;
            if (JobOf(world, kind) != null)
            {
                MissionRules.Radio(world, ALREADY);
                return;
            }
            var by = Math.Max(0d, world.officers.IndexOf(world.officer));
            (world.fleet ??= new Fleet { jobs = new List<FleetJob>() }).jobs.Add(
                new FleetJob {
                    kind = kind,
                    by = by,
                    phase = "coming",
                    since = world.t,
                    pos = new Vec3(world.officer.pos),
                    yaw = 0,
                }
            );
            if (kind == "ammo") MissionRules.Radio(world, AMMO_COMING);
            else MissionRules.Radio(world, NeedsFix(FleetCar(world)) ? FIX_COMING : FIX_FINE);
        }

        /// <summary>Low enough that asking is worth a hint: the last magazine is in the gun, or nearly.</summary>
        public static bool LowOnAmmo(World world, Officer o = null)
        {
            o ??= world.officer;
            return o.mags == 0 && o.ammo <= world.equipment.pistol.magSize / 2;
        }

        /// <summary>Fills an officer's belt, and whatever long gun they carry. False when nothing was missing.</summary>
        public static bool Refill(World world, Officer o)
        {
            var eq = world.equipment;
            var gun = o.longGun != null ? LongGuns.FreshGun(o.longGun.id, eq) : null;
            var was = new List<double?> { o.ammo, o.mags, o.taserSpares, o.pepper, o.longGun?.spare }.Join(",");
            o.mags = Math.Max(o.mags, eq.pistol.mags);
            // An empty gun is loaded too, unless a reload is under way (that takes one of the new magazines).
            if (o.ammo == 0 && world.t >= o.reloadUntil) o.ammo = eq.pistol.magSize;
            o.taserSpares = Math.Max(o.taserSpares, eq.taser.spareCartridges);
            o.pepper = Math.Max(o.pepper, eq.pepper.charges);
            if (gun != null) o.longGun.spare = Math.Max(o.longGun.spare, gun.spare);
            return was != new List<double?> { o.ammo, o.mags, o.taserSpares, o.pepper, o.longGun?.spare }.Join(",");
        }

        /// <summary>Clear ground the officer can reach, for the crate: in front of them, beside their car, or outside.</summary>
        internal static Vec3 CrateSpot(World world, Officer o)
        {
            var level = world.level;
            bool InCar(Vec3 p) =>
                world.cars.Exists(
                    c =>
                    {
                        var b = VehicleRules.CarBounds(c, 0.3);
                        return p.x > b.minX
                        && p.x < b.maxX
                        && p.z > b.minZ
                        && p.z < b.maxZ;
                    }
                );
            bool Clear(Vec3 p) => Nav.Walkable(level, p, p) && !InCar(p) && Reachable(world, p);
            var seat = VehicleRules.SeatOf(world, world.officers.IndexOf(o));
            if (seat != null)
            {
                double side = seat.seat == 0 ? 1 : -1;
                foreach (var x in new List<double> { 2.1 * side, -2.1 * side })
                {
                    foreach (var z in new List<double> { -0.15, 1.6, -1.8 })
                    {
                        var p = VehicleRules.CarPoint(seat.car, new XZ { x = x, z = z });
                        if (Clear(p)) return p;
                    }
                }
            }
            var inside = !Reachable(world, o.pos);
            foreach (var r in inside
                ? new List<double> { 2, 4, 6, 8, 11, 14, 18, 23 }
                : new List<double> { 1.5, 2.2, 3.2, 5, 8 })
            {
                for (int k = 0; k < 16; k++)
                {
                    // An officer faces (-sin yaw, -cos yaw): straight ahead first, then round to either side.
                    var a = o.yaw + Math.PI + (Js.Truthy((double)k % 2) ? 1 : -1) * Math.Ceiling(
                        (double)k / 2
                    ) * (Math.PI / 8);
                    var p = new Vec3 { x = o.pos.x + V8.Sin(a) * r, y = 0, z = o.pos.z + V8.Cos(a) * r };
                    if (!Clear(p)) continue;
                    var end = Nav.FindPath(level, o.pos, p)?.FromEnd(1);
                    if (end != null && SharedMath.Dist2d(end, p) < 1) return p;
                }
            }
            return new Vec3(inside ? Backup.WalkInPoint(world) : o.pos) { y = 0 };
        }

        internal static double Ground(World world, Vec3 p) => SharedTerrain.HeightAt(world.level, p.x, p.z);

        /// <summary>Flies towards a place, slowing as it gets there. Returns how far is left on the flat.</summary>
        internal static double FlyTo(World world, FleetJob j, Vec3 to, double over, double speed)
        {
            var dx = to.x - j.pos.x;
            var dz = to.z - j.pos.z;
            var d = V8.Hypot(dx, dz);
            var go = Math.Min(d, Math.Min(Stairs(world) != null ? HALL_SPEED : speed, 1.5 + d * 2.6) * Types.DT);
            if (d > 1e-6)
            {
                j.pos.x += dx / d * go;
                j.pos.z += dz / d * go;
            }
            if (d > 1.5) j.yaw = V8.Atan2(dx, dz);
            // High over the houses until it is close, then down.
            var high = Stairs(world) != null ? HALL_HIGH : HIGH;
            var y = Ground(world, to) + over + Math.Min(high - over, Math.Max(0, d - 2) * 0.55);
            j.pos.y += (y - j.pos.y) * Math.Min(1, 3.2 * Types.DT);
            return V8.Hypot(to.x - j.pos.x, to.z - j.pos.z);
        }

        /// <summary>The phase it goes on to, from now.</summary>
        internal static void Next(World world, FleetJob j, string phase)
        {
            j.phase = phase;
            j.since = world.t;
        }

        internal static void AmmoRun(World world, Fleet fleet, FleetJob j)
        {
            var o = world.officers.At(j.by) ?? world.officers[0];
            var car = VehicleRules.SeatOf(world, world.officers.IndexOf(o))?.car;
            var speed = car != null ? Math.Abs(car.speed) : 0;
            if (j.phase == "fly")
            {
                // A car that is still rolling is followed until it stops.
                if (speed > STOPPED)
                {
                    j.spot = null;
                    FlyTo(world, j, o.pos, 4.5, CHASE_SPEED);
                    return;
                }
                // They walked off while it was coming: bring it to where they are now.
                if (j.spot != null && SharedMath.Dist2d(j.spot, o.pos) > 6 && Reachable(world, o.pos)) j.spot = null;
                j.spot ??= CrateSpot(world, o);
                if (FlyTo(world, j, j.spot, 1.15, SPEED) < 0.1 && j.pos.y < Ground(world, j.spot) + 1.35)
                    Next(world, j, "work");
                return;
            }
            FlyTo(world, j, j.spot, 0.75, SPEED);
            if (world.t - j.since < DROP_S) return;
            fleet.crate = new AmmoCrate {
                pos = new Vec3(j.spot) { y = Ground(world, j.spot) },
                yaw = j.yaw,
                t = world.t,
                got = new List<double>(),
            };
            world.events.Add(new SimEvent { t = world.t, type = "crateDown", at = new Vec3(fleet.crate.pos) });
            MissionRules.Radio(world, Reachable(world, o.pos) ? AMMO_HERE : AMMO_INSIDE);
            Next(world, j, "leave");
        }

        internal static void RepairRun(World world, FleetJob j)
        {
            var o = world.officers.At(j.by) ?? world.officers[0];
            var car = FleetCar(world, o);
            // The car is gone (it went with a call): nothing to do here.
            if (car == null)
            {
                Next(world, j, "leave");
                return;
            }
            var hood = VehicleRules.CarPoint(car, new XZ { x = 0, z = 1.85 });
            var moving = Math.Abs(car.speed) > STOPPED;
            if (j.phase == "fly")
            {
                var left = FlyTo(world, j, hood, moving ? 4.5 : 1.75, moving ? CHASE_SPEED : SPEED);
                if (moving)
                {
                    // Right behind them and they are still driving: say so, once.
                    if (left < 9 && j.spot == null)
                    {
                        j.spot = new Vec3(hood);
                        MissionRules.Radio(world, FIX_WAITING);
                    }
                }
                else if (left < 0.1 && j.pos.y < Ground(world, hood) + 2) Next(world, j, "work");
                return;
            }
            // Driven off in the middle of it: start over once it stops.
            if (moving)
            {
                Next(world, j, "fly");
                return;
            }
            FlyTo(world, j, hood, 1.7, SPEED);
            j.yaw = car.yaw + Math.PI;
            if (world.t - j.since < FIX_S) return;
            car.flats = null;
            car.flatT = null;
            car.wear = null;
            car.dents = null;
            car.glass = null;
            world.events.Add(new SimEvent { t = world.t, type = "cruiserFixed", id = car.id, at = new Vec3(car.pos) });
            MissionRules.Radio(world, FIX_DONE);
            Next(world, j, "leave");
        }

        public static void UpdateFleet(World world)
        {
            var fleet = world.fleet;
            if (fleet == null) return;
            foreach (var j in fleet.jobs.Each())
            {
                if (j.phase == "coming")
                {
                    if (world.t - j.since < FLEET_ETA) continue;
                    // In from behind whoever asked, so they hear it first and then see it come over.
                    var o = world.officers.At(j.by) ?? world.officers[0];
                    var top = Stairs(world);
                    j.pos = top != null
                        ? new Vec3(top) { y = HALL_HIGH }
                        : new Vec3 {
                            x = o.pos.x + V8.Sin(o.yaw + 0.6) * FROM_M,
                            y = HIGH,
                            z = o.pos.z + V8.Cos(o.yaw + 0.6) * FROM_M,
                        };
                    Next(world, j, "fly");
                }
                else if (j.phase == "leave" && Stairs(world) != null)
                {
                    // Back down the stairs.
                    if (FlyTo(world, j, Stairs(world), HALL_HIGH, SPEED) < 0.2) j.since = -LEAVE_S;
                }
                else if (j.phase == "leave")
                {
                    var k = Math.Min(1, (world.t - j.since) / 1.4);
                    j.pos.y += 7 * k * Types.DT;
                    j.pos.x += V8.Sin(j.yaw) * 13 * k * Types.DT;
                    j.pos.z += V8.Cos(j.yaw) * 13 * k * Types.DT;
                }
                else if (j.kind == "ammo") AmmoRun(world, fleet, j);
                else RepairRun(world, j);
            }
            fleet.jobs = fleet.jobs.FindAll(j => j.phase != "leave" || world.t - j.since < LEAVE_S);
            var crate = fleet.crate;
            if (crate != null)
            {
                world.officers.ForAll(
                    (o, i) =>
                    {
                        if (o.ai != null || !o.alive || crate.got.Contains(i)) return;
                        if (SharedMath.Dist2d(o.pos, crate.pos) > (o.seated == true ? CRATE_REACH_SEATED : CRATE_REACH))
                            return;
                        if (!Refill(world, o)) return;
                        crate.got.Add(i);
                        world.events.Add(
                            new SimEvent { t = world.t, type = "ammoTaken", oi = i > 0 ? i : (double?)null }
                        );
                    }
                );
                if (world.t - crate.t > CRATE_S) fleet.crate = null;
            }
            if (fleet.jobs.Count == 0 && fleet.crate == null) world.fleet = null;
        }

        /// <summary>A hard hit wears a cruiser down: about three at speed and it is limping.</summary>
        public static void WearCar(Vehicle car, double speed)
        {
            if (!Ours(car)) return;
            car.wear = Math.Min(1, (car.wear ?? 0) + Math.Max(0, speed - 4) / 45);
        }

        /// <summary>Whatever is on its way or lying there goes along when a call starts or ends (each has its own clock).</summary>
        public static void MoveFleet(World from, World to)
        {
            var f = from.fleet;
            if (f == null) return;
            var by = to.t - from.t;
            to.fleet = new Fleet {
                jobs = f.jobs.ConvertAll(j => new FleetJob(j) { pos = new Vec3(j.pos), since = j.since + by }),
                crate = f.crate != null
                    ? new AmmoCrate(f.crate) { got = new List<double>(f.crate.got), t = f.crate.t + by }
                    : null,
            };
            from.fleet = null;
        }

        /// <summary>What the view draws: the drones in the air, and the crate on the ground.</summary>
        public static FrameFleet FleetFrame(World world)
        {
            var f = world.fleet;
            return new FrameFleet {
                drones = f.jobs.FindAll(j => j.phase != "coming").ConvertAll(
                    j => new FrameFleetDrones {
                        kind = j.kind,
                        pos = new Vec3(j.pos),
                        yaw = j.yaw,
                        crate = j.kind == "ammo" && j.phase != "leave" ? true : (bool?)null,
                        fixing = j.kind == "repair" && j.phase == "work" ? world.t - j.since : (double?)null,
                    }
                ),
                crate = f.crate != null
                    ? new FrameFleetCrate { pos = new Vec3(f.crate.pos), yaw = f.crate.yaw, age = world.t - f.crate.t }
                    : null,
            };
        }
    }
}
