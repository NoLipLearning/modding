using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// Crashes put in place for a short film: `--csharp --film=<folder> --call=chaos:skittles`, with and without `--chaos`
    /// (Rules/Sim/Mayhem.cs). Everything that moves does so by the rules; only who stands where and who drives is arranged here.
    /// Two seconds in it starts, and it is over by the ninth.
    public static class Staged
    {
        public const string Call = "bar-fight";
        public static readonly string[] Names = { "skittles", "sidewalk", "chairs" };

        /// Before the first picture of a call that has just begun.
        public static void Begin(Play play, string name)
        {
            var w = play.World;
            if (Array.IndexOf(Names, name) < 0) throw new ArgumentException($"No such scene: {name}. There is {string.Join(", ", Names)}.");
            Vehicle car = null;
            var pins = new List<(Walker who, double x, double z, double yaw)>();
            var was = 0.0;
            var hands = false;
            var thrown = false;

            void Person(double x, double z, double yaw)
            {
                var p = new Walker { pos = new Vec3 { x = x, y = 0, z = z }, yaw = yaw, walk = "", next = 0, speed = 1.2, phase = pins.Count };
                w.walkers.Add(p);
                pins.Add((p, x, z, yaw));
            }
            void Cruiser(double x, double z, double yaw = 0)
            {
                car = VehicleRules.NewCar("staged", new Vec3 { x = x, y = 0, z = z }, yaw);
                car.seats[0] = 0;
                w.cars.Add(car);
                w.officer.seated = true;
            }

            switch (name)
            {
                case "skittles":
                    Cruiser(0, -8);
                    for (var row = 0; row < 4; row++)
                        for (var i = 0; i <= row; i++) Person((i - row / 2.0) * 0.95, 24 + row * 0.95, Math.PI + (i - row / 2.0) * 0.3);
                    // And some who thought they were far enough away.
                    Person(-1.0, 30.2, 2.6);
                    Person(0.2, 31, 3.1);
                    Person(1.3, 30, 3.7);
                    break;
                case "sidewalk":
                    Cruiser(-45, -76.5, -Math.PI / 2);
                    Person(-83.2, -74.2, Math.PI / 2);
                    Person(-84.1, -74.9, Math.PI / 2 + 0.4);
                    break;
                case "chairs":
                    Person(-19.8, -18.95, -Math.PI / 2);
                    Person(-25.6, -18.9, Math.PI / 2);
                    Person(-26.3, -19.5, Math.PI / 2);
                    // Nobody is to walk into the picture to ask about it.
                    w.officer.pos = new Vec3 { x = -23, y = w.officer.pos.y, z = -60 };
                    break;
            }

            // How far along the cruiser is, and where it wants to be across: past the lamp post, and into everything else.
            var walk = name == "sidewalk";
            double Along() => walk ? -car.pos.x : car.pos.z;
            double Lane(double along) => !walk ? 0 : along < 54 ? -76.5 : along > 67 && along < 73.5 ? -75.25 : -74.6;

            play.TestInput = i =>
            {
                foreach (var (who, x, z, yaw) in pins)
                {
                    if (who.down == true || CarHit.Reeling(w, Raycast.WalkerId(w.walkers.IndexOf(who))) || thrown && name == "chairs") continue;
                    (who.pos.x, who.pos.z, who.yaw, who.react, who.waitT) = (x, z, yaw, null, 1);
                }
                if (name == "chairs")
                {
                    if (w.t < 2 || thrown) return;
                    thrown = true;
                    var him = CarHit.OnFoot(w).Find(p => p.id == Raycast.WalkerId(w.walkers.IndexOf(pins[0].who)));
                    if (him != null) CarHit.BowlOver(w, him, new XZ { x = -1, z = 0 }, 8.5, "body");
                    return;
                }
                if (w.t < 0.5) return;
                i.yaw = VehicleRules.SeatYaw(car);
                var fast = walk ? 13 : 14;
                // What he runs into is the rules' business: stopped dead once, he stays there.
                hands |= car.speed < was * 0.55;
                var far = walk ? 92 : 26;
                var braking = Along() + 2.4 > far;
                if (hands || braking)
                {
                    i.move = new XZ { x = 0, z = car.speed > 0.5 ? -1 : 0 };
                    if (braking && !hands) car.speed = Math.Max(0, car.speed - 11.0 / 30);
                    if (braking) was = 0;
                    return;
                }
                car.speed = Math.Min(fast, car.speed + 11.0 / 30);
                was = car.speed;
                i.move = new XZ { x = 0, z = 1 };
                var aside = Lane(Along() + 3.5) - (walk ? car.pos.z : car.pos.x);
                var want = walk ? -Math.PI / 2 + Math.Atan2(aside, 5) : Math.Atan2(aside, 5);
                car.yaw += Math.Max(-0.09, Math.Min(0.09, want - car.yaw));
            };

            play.Outside = f =>
            {
                var at = f.cars != null && f.cars.Count > 0 && car != null ? f.cars[f.cars.Count - 1].pos : null;
                switch (name)
                {
                    case "skittles":
                        return (new Vec3 { x = 5.2, y = 1.45, z = 35.5 }, new Vec3 { x = 0, y = 0.9, z = Math.Max(14, Math.Min(26.5, at.z + 3)) }, 52);
                    case "sidewalk":
                    {
                        var x = Math.Max(at.x, -88);
                        return (new Vec3 { x = x - 9, y = 1.5, z = -80.6 }, new Vec3 { x = x - 1.5, y = 0.7, z = -74.6 }, 55);
                    }
                    default:
                        return (new Vec3 { x = -27.2, y = 1.75, z = -22.6 }, new Vec3 { x = -23.4, y = 0.6, z = -18.8 }, 66);
                }
            };
        }
    }
}
