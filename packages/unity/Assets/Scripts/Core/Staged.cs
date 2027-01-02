using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// Crashes put in place for a short film: `--csharp --film=<folder> --call=chaos:skittles`, with and without `--old-falls`
    /// (Rules/Sim/Mayhem.cs). Everything that moves does so by the rules; only who stands where and who drives is arranged here.
    /// Two seconds in it starts, and it is over by the ninth.
    public static class Staged
    {
        public const string Call = "bar-fight";
        public static readonly string[] Names = { "skittles", "sidewalk", "chairs", "cuffs", "tasers" };

        /// Before the first picture of a call that has just begun.
        public static void Begin(Play play, string name)
        {
            var w = play.World;
            if (name.StartsWith("hands:", StringComparison.Ordinal)) { StagedHands.Begin(play, name.Substring(6)); return; }
            // `chairs:front`: the same scene from straight ahead and a little above, to tell touching from going through.
            var front = name == "chairs:front";
            if (front) name = "chairs";
            var seats = name.StartsWith("seats:", StringComparison.Ordinal);
            var panes = name.StartsWith("panes:", StringComparison.Ordinal);
            var doors = name.StartsWith("doors:", StringComparison.Ordinal);
            // `shots:1`, `tases:1`: nobody is thrown, they are shot dead, or tased, close to a wall, a table, a counter.
            var shots = name.StartsWith("shots:", StringComparison.Ordinal);
            var tases = name.StartsWith("tases:", StringComparison.Ordinal);
            var tumbles = seats || panes || doors || shots || tases || name.StartsWith("tumbles:", StringComparison.Ordinal);
            if (Array.IndexOf(Names, name) < 0 && !tumbles) throw new ArgumentException($"No such scene: {name}. There is {string.Join(", ", Names)}.");
            Vehicle car = null;
            var pins = new List<(Walker who, double x, double z, double yaw)>();
            var was = 0.0;
            var hands = false;
            var flung = 0;
            var awake = new HashSet<Walker>();
            var ways = new List<(double x, double z, double v)>();
            var seen = new Dictionary<int, (Vec3 at, Vec3 look)>();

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
                    Cruiser(0, -12);
                    // Two by two down the road, none of them out of the way.
                    for (var n = 0; n < 14; n++) Person((n % 2 == 0 ? -0.5 : 0.5) + (n * 5 % 7 - 3) * 0.06, 20 + n * 0.85, Math.PI + (n * 3 % 5 - 2) * 0.25);
                    break;
                case "sidewalk":
                    Cruiser(-45, -76.5, -Math.PI / 2);
                    Person(-70.2, -74.6, Math.PI / 2);
                    Person(-77.4, -74.3, Math.PI / 2 + 0.4);
                    break;
                case "chairs":
                    Person(-23.5, -20.9, 0);
                    Person(-21.3, -21.1, 0);
                    Person(-22.4, -22.3, 0);
                    // Nobody is to walk into the picture to ask about it.
                    w.officer.pos = new Vec3 { x = -23, y = w.officer.pos.y, z = -60 };
                    break;
                case "cuffs":
                    play.NoLines = play.NoRadio = true;
                    // On the road outside, two people close enough to be bumped.
                    Person(0.8, 21.5, -2.4);
                    Person(-0.85, 21.6, 2.4);
                    break;
                case "tasers":
                    // A row of them, and the taser goes down the row.
                    for (var n = 0; n < 6; n++) Person(0.5 * (n % 2), 20.5 + n * 2.3, Math.PI / 2 + (n * 3 % 5 - 2) * 0.12);
                    w.officer.pos = new Vec3 { x = -23, y = w.officer.pos.y, z = -60 };
                    break;
                default:
                    Tumbles(w, int.Parse(name.Substring(name.IndexOf(':') + 1)), seats, shots || tases, panes ? LimpCars.Panes(w.level) : doors ? LimpCars.ShutDoors(w) : null, Person, ways);
                    break;
            }

            // How far along the cruiser is, and where it wants to be across: past the lamp post, and into everything else.
            var walk = name == "sidewalk";
            double Along() => walk ? -car.pos.x : car.pos.z;
            double Lane(double along) => !walk ? 0 : along < 54 ? -76.5 : along > 67 && along < 73.5 ? -75.25 : -74.6;

            play.TestInput = i =>
            {
                for (var n = 0; n < pins.Count; n++)
                {
                    var (who, x, z, yaw) = pins[n];
                    if (awake.Contains(who)) continue;
                    // The car is close: one after the other they see it. Some put their hands up, as if that helps, and the rest run.
                    // From then on they are the rules'.
                    var near = car == null || car.speed < 4 ? 99 : V8.Hypot(x - car.pos.x, z - car.pos.z) - 2.4;
                    if (near < (n * 7 % 5) * 0.9 + (walk ? 7 : 4.5))
                    {
                        awake.Add(who);
                        var from = new XZ { x = car.pos.x, z = car.pos.z };
                        who.waitT = null;
                        who.yaw = V8.Atan2(from.x - x, from.z - z);
                        who.react = new Reaction { mode = n % 3 == 0 ? "freeze" : "flee", t = 6, then = 4, speed = 3.4 + n % 3 * 0.4, from = from, why = "fight" };
                        continue;
                    }
                    if (who.down == true || CarHit.Reeling(w, Raycast.WalkerId(w.walkers.IndexOf(who))))
                    {
                        // Bumped aside by the two with the handcuffs: he goes on from there, or stays down.
                        if (name == "cuffs" && who.down == true) awake.Add(who);
                        else if (name == "cuffs") pins[n] = (who, who.pos.x, who.pos.z, who.yaw);
                        continue;
                    }
                    (who.pos.x, who.pos.z, who.yaw, who.react, who.waitT) = (x, z, yaw, null, 1);
                }
                if (tumbles)
                {
                    while (flung < pins.Count && w.t >= 1 + flung * 0.25)
                    {
                        var who = pins[flung].who;
                        awake.Add(who);
                        var (x, z, v) = ways[flung++];
                        var him = CarHit.OnFoot(w).Find(p => p.id == Raycast.WalkerId(w.walkers.IndexOf(who)));
                        if (him == null) continue;
                        if (shots)
                        {
                            // The head, the chest, the belly and a thigh in turn (`HIT_PARTS`), by a pistol and now and then something heavier.
                            var (part, zone) = new[] { (2, "torso"), (0, "head"), (1, "torso"), (8, "leg") }[flung % 4];
                            Combat.HitCivilian(w, him.id, zone, 200, "officer", "pistol", new Blow { part = part, dir = new Vec3 { x = x, y = 0, z = z }, weapon = flung % 3 == 0 ? "shotgun" : "pistol", dead = true });
                        }
                        else if (tases) Combat.HitCivilian(w, him.id, "torso", 0, "officer", "taser");
                        else CarHit.BowlOver(w, him, new XZ { x = x, z = z }, v, "blast");
                    }
                    // And shot again where they lie, always towards the wall.
                    if (shots && w.t > 3 && w.t < 7 && (int)Math.Round(w.t * 30) % 12 is var turn && turn < 1)
                        for (var n = 0; n < flung; n++)
                        {
                            var id = Raycast.WalkerId(w.walkers.IndexOf(pins[n].who));
                            if (pins[n].who.down != true || w.t < 2 + n * 0.25) continue;
                            var (part, zone) = new[] { (2, "torso"), (0, "head"), (1, "torso"), (8, "leg") }[(n + (int)(w.t * 2.5)) % 4];
                            Combat.HitCivilian(w, id, zone, 50, "officer", n % 3 == 0 ? "shotgun" : "pistol", new Blow { part = part, dir = new Vec3 { x = ways[n].x, y = 0, z = ways[n].z }, weapon = n % 3 == 0 ? "shotgun" : "pistol", dead = true });
                        }
                    return;
                }
                if (name == "tasers")
                {
                    while (flung < pins.Count && w.t >= 1.2 + flung * 0.3)
                    {
                        var who = pins[flung++].who;
                        awake.Add(who);
                        Combat.HitCivilian(w, Raycast.WalkerId(w.walkers.IndexOf(who)), "torso", 0, "officer", "taser");
                    }
                    return;
                }
                if (name == "chairs")
                {
                    // One after the other, at a slant, into the row of chairs by the wall.
                    while (flung < pins.Count && w.t >= 2 + flung * 0.55)
                    {
                        // (Once up again he goes his own way: put back where he started, he jumped there.)
                        awake.Add(pins[flung].who);
                        var id = Raycast.WalkerId(w.walkers.IndexOf(pins[flung++].who));
                        var him = CarHit.OnFoot(w).Find(p => p.id == id);
                        if (him != null) CarHit.BowlOver(w, him, new XZ { x = 0.55, z = 0.84 }, 7, "blast");
                    }
                    return;
                }
                if (name == "cuffs")
                {
                    // The suspect has his hands behind him and the officer puts the cuffs on. He fights it, and the officer hangs on.
                    var (o, d) = (w.officer, w.driver);
                    if (w.t < 1.5)
                    {
                        o.pos = new Vec3 { x = 0, y = SharedTerrain.HeightAt(w.level, 0, 20), z = 20 };
                        d.pos = new Vec3 { x = 0, y = o.pos.y, z = 20.9 };
                        (d.yaw, d.intent, d.compliance, d.handsBehind, d.state, d.t) = (0, "fight", 95, true, "hands_up", 0);
                        w.scuffled = null;
                        if (!w.twists.Contains("pullAway")) w.twists.Add("pullAway");
                    }
                    // He keeps looking at him, also when he lies there.
                    double dx = d.pos.x - o.pos.x, dz = d.pos.z - o.pos.z;
                    (i.yaw, i.pitch) = w.t < 2 || V8.Hypot(dx, dz) < 0.2 ? (Math.PI, -0.35) : (V8.Atan2(-dx, -dz), d.ragdoll != null ? -0.85 : -0.35);
                    play.Input.ShowHelp = false;
                    // Both of them want to see it from close by, and stand where he is going to land.
                    for (var n = 0; n < pins.Count && w.scuffle != null; n++)
                    {
                        if (awake.Contains(pins[n].who)) continue;
                        var off = Math.Max(0.2, V8.Hypot(dx, dz));
                        var side = n == 0 ? 0.6 : -0.6;
                        double Near(double from, double to) => from + Math.Max(-0.06, Math.Min(0.06, to - from));
                        pins[n] = (pins[n].who, Near(pins[n].x, d.pos.x + dx / off * 1.1 + dz / off * side), Near(pins[n].z, d.pos.z + dz / off * 1.1 - dx / off * side), V8.Atan2(-dx, -dz));
                    }
                    i.interact = w.t > 2 && (w.scuffle == null || (int)(w.t * 9) % 2 == 0);
                    return;
                }
                if (w.t < 0.5) return;
                i.yaw = VehicleRules.SeatYaw(car);
                var fast = 13;
                // What he runs into is the rules' business: stopped dead once, he stays there.
                hands |= car.speed < was * 0.55;
                var far = walk ? 80 : 37;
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

            // The fight over the handcuffs is seen through the officer's own camera.
            if (name != "cuffs") play.Outside = f =>
            {
                var (from, look, fov) = Seen(f);
                // Whoever holds the camera feels every hit a little.
                var hit = w.events.FindLast(e => e.type == "carHit" && e.t <= f.t);
                var k = hit == null ? 0 : 0.11 * Math.Exp(-7 * (f.t - hit.t)) * Math.Sin(f.t * 55);
                look.y += k;
                look.x += k * 0.6;
                return (from, look, fov);
            };

            (Vec3 at, Vec3 look, double fov) Seen(TypesFrame f)
            {
                var at = f.cars != null && f.cars.Count > 0 && car != null ? f.cars[f.cars.Count - 1].pos : null;
                switch (name)
                {
                    case "skittles":
                        return (new Vec3 { x = 7.5, y = 1.5, z = 35 }, new Vec3 { x = 0, y = 1, z = Math.Max(21, Math.Min(34, at.z + 4)) }, 54);
                    case "tasers":
                        return (new Vec3 { x = 8.2, y = 1.9, z = 26.25 }, new Vec3 { x = 0, y = 0.45, z = 26.25 }, 56);
                    case "sidewalk":
                    {
                        // Not past the railway crossing, whose barrier would be in front of it all.
                        return (new Vec3 { x = Math.Max(at.x - 10, -88.4), y = 1.7, z = -82.5 }, new Vec3 { x = Math.Max(at.x - 4, -88.3), y = 1.1, z = -74.6 }, 62);
                    }
                    case var _ when tumbles:
                    {
                        // They are all over town: three of them, one after the other, each from just before he flies.
                        var n = Math.Min(f.t < 2.8 ? 0 : f.t < 4.7 ? 8 : 15, pins.Count - 1);
                        if (!seen.TryGetValue(n, out var shot)) seen[n] = shot = Beside(w, pins[n].x, pins[n].z, ways[n].x, ways[n].z);
                        return (new Vec3 { x = shot.at.x, y = shot.at.y, z = shot.at.z }, new Vec3 { x = shot.look.x, y = shot.look.y, z = shot.look.z }, 50);
                    }
                    default:
                        if (front) return (new Vec3 { x = -21.9, y = 2.6, z = -22.3 }, new Vec3 { x = -21.9, y = 0.3, z = -18.7 }, 62);
                        return (new Vec3 { x = -27, y = 1.5, z = -21.6 }, new Vec3 { x = -22.4, y = 0.6, z = -19.4 }, 58);
                }
            }
        }

        /// Where to stand to see somebody at (x, z) fly along (dx, dz): from the side, with nothing between, as far off as there is room.
        static (Vec3 at, Vec3 look) Beside(World w, double x, double z, double dx, double dz)
        {
            var boxes = SharedInterior.LevelGeometry(w.level).colliders;
            var look = new Vec3 { x = x + dx * 1.2, y = 0.7, z = z + dz * 1.2 };
            bool Clear(Vec3 a, Vec3 b)
            {
                for (var i = 0; i <= 40; i++)
                {
                    double k = i / 40.0, px = a.x + (b.x - a.x) * k, py = a.y + (b.y - a.y) * k, pz = a.z + (b.z - a.z) * k;
                    if (boxes.Exists(c => Math.Abs(px - c.center.x) < c.half.x + 0.15 && Math.Abs(py - c.center.y) < c.half.y + 0.1 && Math.Abs(pz - c.center.z) < c.half.z + 0.15)) return false;
                }
                return true;
            }
            Vec3 Near(Vec3 at, double side) => new() { x = at.x + (look.x - at.x) * 0.6 + dx * side, y = 1.2, z = at.z + (look.z - at.z) * 0.6 + dz * side };
            foreach (var far in new[] { 4.5, 3.6, 2.8, 2.2 })
                foreach (var turn in new[] { 90, -90, 115, -115, 70, -70, 140, -140, 165, -165 })
                {
                    double a = turn * Math.PI / 180, cx = dx * Math.Cos(a) - dz * Math.Sin(a), cz = dx * Math.Sin(a) + dz * Math.Cos(a);
                    var at = new Vec3 { x = look.x + cx * far, y = 1.5, z = look.z + cz * far };
                    // He, and where he comes down.
                    if (Clear(at, new Vec3 { x = x - dx * 0.5, y = 1, z = z - dz * 0.5 }) && Clear(at, new Vec3 { x = x + dx * 0.9, y = 0.8, z = z + dz * 0.9 })
                        // And no wall across half the picture.
                        && Clear(at, Near(at, 1)) && Clear(at, Near(at, -1))) return (at, look);
                }
            return (new Vec3 { x = x - dx * 2, y = 1.9, z = z - dz * 2 }, look);
        }

        /// For the check, not for a film (`tumbles:1`, `tumbles:2`...): people all over town, each thrown at something that stands near him.
        /// `seats:1`, `seats:2`...: every one of them at a chair or a table, from close by and from every side.
        /// `close` (`shots:1`, `tases:1`): they stand right beside it, and go down where they stand.
        static void Tumbles(World w, int seed, bool seats, bool close, List<Box> flat, Action<double, double, double> person, List<(double x, double z, double v)> ways)
        {
            var random = new Random(seed);
            var g = SharedInterior.LevelGeometry(w.level);
            var all = g.colliders.FindAll(c => c.half.y > 0.2 && c.center.y - c.half.y < 0.5 && Math.Abs(SharedTerrain.HeightAt(w.level, c.center.x, c.center.z)) < 0.05);
            var light = all.FindAll(c => Mayhem.Light(w.level, c) && (!seats || c.tag.StartsWith("furniture:", StringComparison.Ordinal)));
            if (seats) all = light;
            // Thrown at windows or shut doors, from outside and from in the room.
            if (flat != null) all = light = flat;
            bool Open(double x, double z, double room) => !g.solids.Exists(s => x > s.minX - room && x < s.maxX + room && z > s.minZ - room && z < s.maxZ + room)
                && Math.Abs(SharedTerrain.HeightAt(w.level, x, z)) < 0.05;
            // The officer stands where nobody flies.
            for (var tries = 0; ways.Count < 16 && tries < 4000; tries++)
            {
                var from = random.Next(4) > 0 ? light : all;
                var c = from[random.Next(from.Count)];
                double turn = random.NextDouble() * Math.PI * 2, far = seats ? 0.75 + random.NextDouble() * 1.5 : close ? 0.35 + random.NextDouble() * 0.6 : 1.2 + random.NextDouble() * 2.5;
                // Straight at it, or nearly: from the side he hits the wall beside it.
                if (flat != null) turn = (c.half.x > c.half.z ? 0 : Math.PI / 2) + random.Next(2) * Math.PI + (random.NextDouble() - 0.5) * 0.7;
                double x = c.center.x + Math.Sin(turn) * (far + (flat != null ? 0 : Math.Min(c.half.x, 3))), z = c.center.z + Math.Cos(turn) * (far + (flat != null ? 0 : Math.Min(c.half.z, 3)));
                // Any spot along a long wall, as close as somebody can stand.
                if (close)
                {
                    var (wide, side, out_) = (random.Next(2) == 0, random.Next(2) * 2 - 1, random.NextDouble() * 2 - 1);
                    (x, z) = wide ? (c.center.x + out_ * c.half.x, c.center.z + side * (c.half.z + far)) : (c.center.x + side * (c.half.x + far), c.center.z + out_ * c.half.z);
                    turn = (wide ? side > 0 ? 0 : Math.PI : side > 0 ? Math.PI / 2 : -Math.PI / 2) + (random.NextDouble() - 0.5) * 1.6;
                }
                if (!Open(x, z, close ? 0.3 : 0.4) || !Open(x - Math.Sin(turn) * 0.6, z - Math.Cos(turn) * 0.6, 0.2)) continue;
                if (V8.Hypot(x - w.officer.pos.x, z - w.officer.pos.z) < 12) continue;
                // In pairs close to each other: the second lands on the first.
                person(x, z, turn + Math.PI);
                ways.Add((-Math.Sin(turn), -Math.Cos(turn), 5 + random.NextDouble() * 6));
                if (close || ways.Count % 2 == 1 || !Open(x + Math.Sin(turn) * 0.9, z + Math.Cos(turn) * 0.9, 0.3)) continue;
                person(x + Math.Sin(turn) * 0.9, z + Math.Cos(turn) * 0.9, turn + Math.PI);
                ways.Add((-Math.Sin(turn), -Math.Cos(turn), 5 + random.NextDouble() * 6));
            }
        }
    }
}
