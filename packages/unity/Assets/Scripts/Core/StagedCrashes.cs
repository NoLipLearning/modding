using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// Car crashes put in place for a short film: `--csharp --film=<folder> --call=crash:wall`, with and without `--old-crashes`
    /// (Rules/Sim/Smash.cs). Who drives where is arranged here; what comes of it is the rules' and the cars' own.
    /// It starts after half a second, and is over by the ninth. tools/unity/playcs draws them without Unity (`-- crash`).
    public static class StagedCrashes
    {
        public static readonly string[] Names = { "wall", "tbone", "row", "ambulance", "kinds", "ladder" };

        /// Before the first picture of a call that has just begun.
        public static void Begin(Play play, string name)
        {
            var w = play.World;
            if (Array.IndexOf(Names, name) < 0) throw new ArgumentException($"No such crash: {name}. There is {string.Join(", ", Names)}.");
            Vehicle car = null;
            var pins = new List<(Walker who, double x, double z, double yaw)>();
            var awake = new HashSet<Walker>();
            var was = 0.0;
            var hands = false;

            void Person(double x, double z, double yaw)
            {
                var p = new Walker { pos = new Vec3 { x = x, y = 0, z = z }, yaw = yaw, walk = "", next = 0, speed = 1.2, phase = pins.Count };
                w.walkers.Add(p);
                pins.Add((p, x, z, yaw));
            }
            Vehicle Stands(string id, double x, double z, double yaw, string kind, double color = 0)
            {
                var v = VehicleRules.NewCar(id, new Vec3 { x = x, y = 0, z = z }, yaw, kind == "patrol" || kind == "suv");
                if (kind == "suv") v.suv = true;
                if (kind == "ambulance" || kind == "engine")
                {
                    (v.ambulance, v.half) = (true, new XZ(kind == "engine" ? FireCrewRules.ENGINE_HALF : VehicleRules.AMBULANCE_HALF));
                    if (kind == "engine") v.engine = true;
                }
                if (kind == "") v.color = color;
                w.cars.Add(v);
                return v;
            }
            void Mine(double x, double z, double yaw, string kind)
            {
                car = Stands("staged", x, z, yaw, kind);
                car.seats[0] = 0;
                w.officer.seated = true;
            }

            double top = 17;
            switch (name)
            {
                case "wall":
                    // Out of the alley, over Market Street and into the front of the credit union.
                    Mine(-21.6, -114.5, Math.PI, "patrol");
                    top = 20;
                    Person(-18.9, -140.2, 0.4);
                    break;
                case "tbone":
                    Mine(0, -14, 0, "suv");
                    Stands("other", 0.3, 20, Math.PI / 2, "", 0xc8342a);
                    Person(1.6, 24.4, Math.PI);
                    Person(-0.6, 24.9, Math.PI + 0.5);
                    Person(0.6, 26.2, Math.PI - 0.4);
                    top = 18;
                    break;
                case "row":
                // (The same, seen from higher up: the ladder on its roof.)
                case "ladder":
                    Mine(1, -14, 0, "engine");
                    // (The colour says what kind it is: a small one, a pickup, an ordinary one. See `PaintedCars`.)
                    Stands("a", 0.4, 17, 0.06, "", 0x2a9a8a);
                    Stands("b", 1.5, 22.6, -0.05, "", 0xe0b52a);
                    Stands("c", 0.8, 28.2, 0.04, "", 0xc8342a);
                    top = 16;
                    break;
                case "ambulance":
                    Mine(0, -14, 0, "ambulance");
                    Stands("other", 1.2, 20, 2.5, "patrol");
                    top = 18;
                    break;
                case "kinds":
                    // One of each, hit by nobody: the dents come out of the blue, first in front, then in the side, then behind.
                    Stands("k0", -4.5, 10, Math.PI / 2, "patrol");
                    Stands("k1", -4.5, 14, Math.PI / 2, "suv");
                    Stands("k2", -4.5, 18, Math.PI / 2, "", 0xc8342a);
                    Stands("k3", 4.5, 9, Math.PI / 2, "", 0x2a9a8a);
                    Stands("k4", 4.5, 13, Math.PI / 2, "", 0xe0b52a);
                    Stands("k5", 4.5, 17.5, Math.PI / 2, "ambulance");
                    Stands("k6", 4.5, 22, Math.PI / 2, "engine");
                    w.officer.pos = new Vec3 { x = -14, y = w.officer.pos.y, z = 2 };
                    break;
            }

            var hits = 0;

            play.TestInput = i =>
            {
                for (var n = 0; n < pins.Count; n++)
                {
                    var (who, x, z, yaw) = pins[n];
                    if (awake.Contains(who)) continue;
                    // (As in Staged.cs: they see it late, one after the other.)
                    var near = car == null || car.speed < 4 ? 99 : V8.Hypot(x - car.pos.x, z - car.pos.z) - 2.4;
                    if (near < (n * 7 % 5) * 0.9 + 3.5)
                    {
                        awake.Add(who);
                        var from = new XZ { x = car.pos.x, z = car.pos.z };
                        who.waitT = null;
                        who.yaw = V8.Atan2(from.x - x, from.z - z);
                        who.react = new Reaction { mode = n % 3 == 0 ? "freeze" : "flee", t = 6, then = 4, speed = 3.4 + n % 3 * 0.4, from = from, why = "fight" };
                        continue;
                    }
                    if (who.down == true || CarHit.Reeling(w, Raycast.WalkerId(w.walkers.IndexOf(who)))) continue;
                    (who.pos.x, who.pos.z, who.yaw, who.react, who.waitT) = (x, z, yaw, null, 1);
                }
                if (name == "kinds")
                {
                    if (hits < 3 && w.t >= 1 + hits * 1.6)
                    {
                        foreach (var c in w.cars.FindAll(c => c.id.StartsWith("k", StringComparison.Ordinal)))
                        {
                            var half = c.half ?? VehicleRules.CAR_HALF;
                            var spot = hits == 0 ? new XZ { x = half.x * 0.4, z = half.z } : hits == 1 ? new XZ { x = half.x, z = 0.3 } : new XZ { x = -half.x * 0.5, z = -half.z };
                            CarDents.DentAt(c, VehicleRules.CarPoint(c, spot), 22);
                        }
                        hits++;
                    }
                    return;
                }
                i.yaw = VehicleRules.SeatYaw(car);
                // What he runs into is the rules' business: after that he only brakes.
                hands |= car.speed < was * 0.7;
                if (hands)
                {
                    i.move = new XZ { x = 0, z = car.speed > 0.5 ? -1 : 0 };
                    return;
                }
                // (At full speed from the start: pushed up to it in two seconds, an ambulance rears up on its back wheels.)
                car.speed = top;
                was = car.speed;
                i.move = new XZ { x = 0, z = 1 };
            };

            play.Outside = f =>
            {
                var (from, look, fov) = Seen(f);
                // Whoever holds the camera feels it.
                var hit = w.events.FindLast(e => (e.type == "carCrash" || e.type == "carHit") && e.t <= f.t);
                var k = hit == null ? 0 : (hit.type == "carCrash" ? 0.16 : 0.1) * Math.Exp(-6 * (f.t - hit.t)) * Math.Sin(f.t * 55);
                look.y += k;
                look.x += k * 0.6;
                return (from, look, fov);
            };

            (Vec3 at, Vec3 look, double fov) Seen(TypesFrame f)
            {
                var at = car == null ? null : f.cars?.Find(c => c.police == car.police && c.suv == car.suv && c.ambulance == car.ambulance && Math.Abs(c.yaw - car.yaw) < 1 && V8.Hypot(c.pos.x - car.pos.x, c.pos.z - car.pos.z) < 3)?.pos ?? car.pos;
                Vec3 P(double x, double y, double z) => new Vec3 { x = x, y = y, z = z };
                return name switch
                {
                    "wall" => (P(-13.4, 2.6, -136), P(-20.4, 0.8, -138.6), 50),
                    "kinds" => (P(0.2, 6.5, 26), P(0, 0.3, 14), 60),
                    "row" => (P(8.3, 2.6, 21.5), P(0.9, 0.9, Math.Max(13, Math.Min(21.5, at.z + 9))), 62),
                    "ladder" => (P(-7, 6.5, 15), P(0.3, 1.8, 10.5), 62),
                    "ambulance" => (P(-10.5, 3, 28.5), P(1, 0.6, 26.5), 62),
                    _ => (P(5.4, 2.3, 34.5), P(0, 0.9, Math.Max(13, Math.Min(27, at.z + 9))), 50),
                };
            }
        }
    }
}
