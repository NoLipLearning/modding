// Written for the C# game: driving a patrol car and kicking a door in, for two short films.
using System;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// `--call=move:wheel --seconds=16`: the officer gets in, drives off, turns hard both ways, slides with the handbrake, stops and gets out.
    /// `--call=move:kick --seconds=5`: a shut door kicked in, through the bodycam. `move:kick:partner`: a partner kicks it, and the officer looks on.
    /// `--call=move:wires --seconds=10`: the taser through an open doorway; the officer steps aside until the wall is between them, comes back, and the door shuts.
    /// `--call=move:drive --seconds=22`: the patrol car seen from behind on a real road: full throttle, a full stop, a swerve, a long pull of the handbrake and a short tap of it.
    public static class MovesFilm
    {
        public const string Call = "drunk-disorderly";

        public static void Begin(Play play, string what, bool partner = false)
        {
            play.NoRadio = true;
            // The list of keys lies over a third of the picture.
            play.Input.ShowHelp = false;
            // Both are off in the game for now; their films are there to judge them.
            if (what == "wheel") DrivingHands.On = true; else if (what == "kick") DoorKickView.On = true;
            if (what == "wheel") Wheel(play); else if (what == "drive") Drive(play); else if (what == "wires") Wires(play); else Kick(play, partner);
        }

        static void Wheel(Play play)
        {
            Vehicle car = null;
            double pitch = -0.28;
            play.TestInput = i =>
            {
                var w = play.World;
                var o = w.officer;
                (i.move, i.fire, i.aim, i.interact, i.sprint) = (new XZ(), false, false, false, false);
                if (car == null)
                {
                    var (at, way) = Open(w);
                    car = VehicleRules.NewCar("unit", at, way);
                    w.cars.Add(car);
                    o.pos = VehicleRules.CarPoint(car, VehicleRules.DRIVER_DOOR);
                }
                var t = w.t;
                i.yaw = o.seated == true ? VehicleRules.SeatYaw(car) : car.yaw + Math.PI / 2;
                // Down at the hands first, then where the car goes, and at the hands again in the slide.
                pitch += ((t < 4 || t is > 9 and < 10.5 ? -0.5 : -0.2) - pitch) * 0.06;
                i.pitch = pitch;
                i.interact = t is > 1 and < 1.1 || t > 14.5 && t < 14.6;
                if (o.seated != true) return;
                double gas = t < 2.5 ? 0 : t < 10 ? 1 : Math.Abs(car.speed) < 0.5 ? 0 : -Math.Sign(car.speed);
                i.move = new XZ { x = t is > 4.5 and < 5.5 ? 1 : t is > 5.8 and < 6.45 ? -1 : t is > 8.6 and < 9.6 ? 1 : 0, z = gas };
                i.jump = t is > 8.8 and < 9.5;
            };
        }

        static void Drive(Play play)
        {
            Vehicle car = null;
            Vec3 eye = null, at = null;
            double way = 0;
            var run = 0;
            play.OutsideMe = true;
            play.TestInput = i =>
            {
                var w = play.World;
                var o = w.officer;
                (i.move, i.fire, i.aim, i.interact, i.sprint, i.jump) = (new XZ(), false, false, false, false, false);
                if (car == null)
                {
                    (at, way) = Open(w);
                    car = VehicleRules.NewCar("unit", at, way);
                    w.cars.Add(car);
                    o.pos = VehicleRules.CarPoint(car, VehicleRules.DRIVER_DOOR);
                }
                var t = w.t;
                i.yaw = o.seated == true ? VehicleRules.SeatYaw(car) : car.yaw + Math.PI / 2;
                i.interact = t is > 1 and < 1.1;
                if (o.seated != true) return;
                // Flat out and a full stop; a swerve and a long pull; a short tap. Every time from the same spot: no road is long enough for all three.
                var part = t < 8 ? 0 : t < 17 ? 1 : 2;
                if (part != run)
                {
                    run = part;
                    (car.pos, car.yaw, car.speed, car.drift) = (new Vec3(at), way, 0, 0);
                    eye = null;
                }
                var u = t - (part == 0 ? 2 : part == 1 ? 8.2 : 17.2);
                double gas = part == 0 ? u < 0 ? 0 : u < 4 ? 1 : Math.Abs(car.speed) < 0.5 ? 0 : -Math.Sign(car.speed) : u > 0 && (part == 1 ? u < 4.4 : u < 3.4 || u is > 4.2 and < 5) ? 1 : 0;
                double turn = part == 1 ? u is > 2.2 and < 2.6 ? 0.6 : u is > 2.6 and < 3.4 ? -0.6 : u is > 3.4 and < 3.8 ? 0.6 : u is > 4.4 and < 8 ? 1 : 0 : part == 2 && u is > 3.4 and < 3.9 ? 1 : 0;
                i.move = new XZ { x = turn, z = gas };
                i.jump = part == 1 && u is > 4.4 and < 8 || part == 2 && u is > 3.4 and < 3.8;
            };
            play.Outside = f =>
            {
                var on = car?.pos ?? play.World.officer.pos;
                // Dragged along behind it like on a rope, so that a slide is seen for what it is.
                double yaw = car?.yaw ?? 0, x = on.x - Math.Sin(yaw) * 9, z = on.z - Math.Cos(yaw) * 9;
                eye ??= new Vec3 { x = x, y = 0, z = z };
                double dx = eye.x - on.x, dz = eye.z - on.z, l = Math.Max(0.1, Math.Sqrt(dx * dx + dz * dz));
                if (l > 9 || l < 6) (eye.x, eye.z) = (on.x + dx / l * Math.Clamp(l, 6, 9), on.z + dz / l * Math.Clamp(l, 6, 9));
                return (new Vec3 { x = eye.x, y = on.y + 4.2, z = eye.z }, new Vec3 { x = on.x, y = on.y + 0.7, z = on.z }, 58);
            };
        }

        /// Where a car can go the furthest straight on along a road, with room for a slide beside it.
        static (Vec3 at, double yaw) Open(World w)
        {
            var probe = VehicleRules.NewCar("probe", new Vec3(), 0);
            // The film of Jan 2 went over lawns: the longest open way there is isn't a road.
            bool Road(double x, double z) => w.level.surfaces == null || w.level.surfaces.Exists(s => s.kind == "road" && x >= s.area.minX + 1 && x <= s.area.maxX - 1 && z >= s.area.minZ && z <= s.area.maxZ);
            (double far, Vec3 at, double yaw) best = (0, new Vec3(w.officer.pos), 0);
            bool Free(double x, double z) { probe.pos = new Vec3 { x = x, y = 0, z = z }; return Road(x, z) && !VehicleRules.CarBlocked(w, probe); }
            for (var turn = 0; turn < 4; turn++)
                for (double x = -96; x <= 96; x += 4)
                    for (double z = -96; z <= 96; z += 4)
                    {
                        double yaw = probe.yaw = turn * Math.PI / 2, sx = Math.Round(Math.Sin(yaw)), sz = Math.Round(Math.Cos(yaw)), far = 0;
                        while (far < 110 && Free(x + sx * far, z + sz * far) && Free(x + sx * far + sz * 2, z + sz * far - sx * 2) && Free(x + sx * far - sz * 2, z + sz * far + sx * 2)) far += 2;
                        if (far > best.far) best = (far, new Vec3 { x = x, y = 0, z = z }, yaw);
                    }
            return (best.at, best.yaw);
        }

        static void Wires(Play play)
        {
            var door = -1;
            Vec3 from = null, beside = null, middle = null, mark = null;
            double yaw = 0, pitch = 0, aside = 1;
            play.TestInput = i =>
            {
                var w = play.World;
                var (o, d) = (w.officer, w.driver);
                (i.move, i.fire, i.aim, i.interact, i.sprint) = (new XZ(), false, false, false, false);
                if (door < 0)
                {
                    (door, from, beside, middle) = Shut(w, 2.2);
                    if (door < 0) throw new InvalidOperationException("No shut door with room on both sides in this call.");
                    double dx = (middle.x - from.x) / 2.2, dz = (middle.z - from.z) / 2.2;
                    mark = new Vec3 { x = middle.x + dx * 2, y = middle.y, z = middle.z + dz * 2 };
                    o.pos = new Vec3(from);
                    yaw = Math.Atan2(-dx, -dz);
                    // To the side with room: right of him is (-dz, dx).
                    aside = (beside.x - from.x) * -dz + (beside.z - from.z) * dx > 0 ? 1 : -1;
                    PaidLeave.Sim.Doors.ToggleDoor(w, door);
                }
                if (w.t < 1.5)
                {
                    DriverActions.SetState(w, "standing");
                    (o.pos, d.pos, d.yaw) = (new Vec3(from), new Vec3(mark), yaw + Math.PI);
                }
                i.weapon = o.weapon == 2 ? (double?)null : 2;
                var eye = PaidLeave.Sim.Player.EyeOf(o);
                double x = d.pos.x - eye.x, z = d.pos.z - eye.z, k = 1 - Math.Exp(-9 * Types.DT);
                // Eyes on the doorway once he is down: that is where the wires are.
                pitch += (Math.Atan2(d.pos.y + (w.t < 2 ? 0.9 : 0.4) - eye.y, Math.Sqrt(x * x + z * z)) - pitch) * k;
                yaw += SharedMath.WrapAngle(Math.Atan2(-x, -z) - yaw) * k;
                (i.yaw, i.pitch, i.aim, i.fire) = (yaw, pitch, w.t < 2, w.t is > 1.6 and < 1.67);
                i.move = new XZ { x = w.t is > 3 and < 3.8 ? aside : w.t is > 4.6 and < 5.4 ? -aside : 0, z = 0 };
                if (w.t > 6.2 && w.doors[door].open) PaidLeave.Sim.Doors.ToggleDoor(w, door);
            };
        }

        static void Kick(Play play, bool partner)
        {
            var door = -1;
            double yaw = 0;
            Vec3 from = null, beside = null, middle = null;
            play.TestInput = i =>
            {
                var w = play.World;
                var o = w.officer;
                (i.move, i.fire, i.aim, i.interact, i.sprint) = (new XZ(), false, false, false, false);
                if (door < 0)
                {
                    (door, from, beside, middle) = Shut(w);
                    if (door < 0) throw new InvalidOperationException("No shut door with room before it in this call.");
                    if (partner) WorldRules.AddOfficer(w, "Friend");
                }
                yaw = Math.Atan2(-(middle.x - from.x), -(middle.z - from.z));
                var who = partner ? w.officers[1] : o;
                if (w.t < 1.5) (who.pos, who.yaw, who.vel) = (new Vec3(from), yaw, new Vec3());
                if (partner && w.t < 1.5) o.pos = new Vec3(beside);
                (i.yaw, i.pitch) = partner ? (Math.Atan2(-(from.x - beside.x), -(from.z - beside.z)), -0.12) : (yaw, -0.15);
                if (!partner) { i.kick = w.t is > 1.5 and < 1.6; return; }
                if (w.t <= 1.5 || who.kickReadyAt > 0) return;
                w.officer = who;
                PaidLeave.Sim.Doors.KickDoor(w, door);
                w.officer = o;
            };
        }

        /// A shut door, where to stand before it, and where to look on from: nothing in the way of either.
        static (int, Vec3, Vec3, Vec3) Shut(World w, double through = 0)
        {
            for (var n = 0; n < w.level.doors.Count; n++)
            {
                var d = w.level.doors[n];
                if (d.kind == "gate" || w.doors[n].open || w.doors[n].peek || w.doors[n].off != null) continue;
                // Through a doorway, both of them indoors: from the street a front door is dark.
                if (through > 0 && (d.id.Contains("front") || d.id.Contains("back") || d.id.Contains("side") || d.id.Contains("lobby"))) continue;
                var ends = PaidLeave.Sim.Doors.DoorSegment(d, 0);
                double x = (ends[0].x + ends[1].x) / 2, z = (ends[0].z + ends[1].z) / 2, ax = (ends[1].x - ends[0].x) / d.width, az = (ends[1].z - ends[0].z) / d.width;
                foreach (var side in new[] { 1, -1 })
                    foreach (var left in new[] { 1, -1 })
                    {
                        Vec3 At(double out_, double along) { double px = x - az * side * out_ + ax * left * along, pz = z + ax * side * out_ + az * left * along; return new Vec3 { x = px, y = SharedTerrain.HeightAt(w.level, px, pz), z = pz }; }
                        Vec3 a = At(through > 0 ? through : 0.95, 0), b = At(2.3, 2);
                        Vec3 Up(Vec3 p) => new Vec3 { x = p.x, y = p.y + 1, z = p.z };
                        if ((through <= 0 || Raycast.LineOfSight(w, Up(a), Up(At(0.2, 0))) && Raycast.LineOfSight(w, Up(At(-0.2, 0)), Up(At(-2.8, 0)))) && Raycast.LineOfSight(w, Up(a), Up(b)) && Raycast.LineOfSight(w, Up(a), Up(At(3, 0))) && Raycast.LineOfSight(w, Up(b), Up(At(2.3, 2.8)))) return (n, a, b, new Vec3 { x = x, y = a.y, z = z });
                    }
            }
            return (-1, null, null, null);
        }
    }
}
