// From packages/sim/src/townJokes.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Donut
    {
        public double @out;
        public double looks;
        public double tries;
        public double trot;
        public double says;
        public double gone;
    }

    public static class TownJokes
    {
        /// <summary>
        /// Small jokes around town (Eric, Dec 25). Each one is told once a shift at most (`world.told`, which goes
        /// from the patrol to the calls and back) and none of them holds up a call.
        /// </summary>
        internal static bool Once(World world, string joke)
        {
            if (world.told?.Contains(joke) == true) return false;
            (world.told ??= new List<string>()).Add(joke);
            return true;
        }

        public const string TOWN_HALL_LINE = "Twelve, the mayor says you hit his building. He was in it.";

        /// <summary>How far from its walls the middle of a car can be when the car is up against it.</summary>
        internal const double AGAINST = 3.2;

        internal const double CALLS_AFTER = 1.6;

        /// <summary>One of our cars hit something hard at `at`: was it Town Hall? The mayor's office rings a moment later.</summary>
        public static void HitBuilding(World world, XZ at)
        {
            var hall = world.level.buildings?.Find(b => b.sign == "TOWN HALL")?.area;
            if (hall == null || world.pursuit != null) return;
            if (at.x < hall.minX - AGAINST || at.x > hall.maxX + AGAINST) return;
            if (at.z < hall.minZ - AGAINST || at.z > hall.maxZ + AGAINST) return;
            if (Once(world, "townHall")) world.mayorCallsAt = world.t + CALLS_AFTER;
        }

        public static void UpdateTownJokes(World world)
        {
            if (world.mayorCallsAt == null || world.t < world.mayorCallsAt.Value) return;
            world.mayorCallsAt = null;
            MissionRules.Radio(world, TOWN_HALL_LINE);
        }

        /// <summary>What the medic with the clipboard makes of a car with this many wheels on the road, or left across it.</summary>
        public static readonly Table<List<string>> PARKING_LINES = new Table<List<string>> {
            ["0"] = new List<string> { "None of that's on the road.", "I'm writing down parked." },
            ["1"] = new List<string> { "One wheel on the road this time.", "I'm writing down four." },
            ["2"] = new List<string> { "Two wheels on the road this time.", "I'm writing down four." },
            ["3"] = new List<string> { "Three wheels. You were so close.", "I'm writing down four." },
            ["across"] = new List<string> { "That's the whole street you're parked in.", "I'm writing down half." },
        };

        /// <summary>Half the wheelbase and half the track of a patrol car (m).</summary>
        internal const double AXLE = 1.35;

        internal const double TRACK = 0.8;

        /// <summary>What there is to say about how a car stands, if anything.</summary>
        public static object Parking(Level level, ISomebody car)
        {
            var roads = (level.surfaces ?? new List<LevelSurfaces>()).FindAll(
                s => s.kind == "road"
            ).ConvertAll(s => s.area);
            if (roads.Count == 0) return null;
            var paved = new List<IAabb>(roads) {
                Js.Spread((level.lots ?? new List<LevelLots>()).ConvertAll(l => l.area)),
            };
            var s1 = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            double on = 0;
            foreach (var f in new List<double> { AXLE, -AXLE })
            {
                foreach (var r in new List<double> { TRACK, -TRACK })
                {
                    var x = car.pos.x + s1 * f + c * r;
                    var z = car.pos.z + c * f - s1 * r;
                    if (paved.Exists(a => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ)) on++;
                }
            }
            if (on < 4) return on;
            var here = roads.FindAll(
                a => car.pos.x > a.minX
                && car.pos.x < a.maxX
                && car.pos.z > a.minZ
                && car.pos.z < a.maxZ
            );
            if (here.Count != 1) return null;
            // Square across the one road it stands in.
            var @long = here[0].maxX - here[0].minX > here[0].maxZ - here[0].minZ;
            return Math.Abs(@long ? c : s1) > 0.8 ? "across" : null;
        }

        /// <summary>The medic who has nothing to do but write looks at how you parked. Only about a car you drove here yourself.</summary>
        public static void JudgeParking(World world)
        {
            if (world.drove != true
                || SceneRules.ScenePlaying(world)
                || !world.officers.Exists(o => o.alive && o.seated != true))
                return;
            var car = world.cars.Find(c => c.ai == null && c.rail == null && !c.seats.Exists(s => s >= 0));
            object seen = car != null ? Parking(world.level, car) : null;
            if (seen == null || seen == null || !Once(world, "parking")) return;
            foreach (var line in PARKING_LINES[Js.Str(seen)]) EmsCare.MedicSay(world, line);
        }

        public const string DONUT_LINE = "K9 Unit 9: I had a donut.";

        /// <summary>
        /// Seconds: how long after his sniff the donut comes out, how long he only looks at it, how long he has to
        /// get to it, and after he has it how long he trots, when his handler owns up, and when it is gone.
        /// </summary>
        internal static readonly Donut DONUT = new Donut {
            @out = 3,
            looks = 1.6,
            tries = 6.5,
            trot = 1.3,
            says = 1.8,
            gone = 6,
        };

        /// <summary>He takes it from here (m between the middle of him and of his handler).</summary>
        internal const double REACH = 0.68;

        /// <summary>One step that way, or along whatever car or wall is there. False when there is no going on.</summary>
        internal static bool Creep(
            World world,
            Vec3 p,
            double x,
            double z,
            double speed,
            Action<World, Vec3> clear = null
        )
        {
            clear ??= K9.DogClear;
            foreach (var item in new List<List<double>> {
                new List<double> { x, z },
                new List<double> { 0, z },
                new List<double> { x, 0 },
            })
            {
                var dx = item[0];
                var dz = item[1];
                if (V8.Hypot(dx, dz) < 0.3) continue;
                var go = new Vec3 { x = p.x + dx * speed * Types.DT, y = 0, z = p.z + dz * speed * Types.DT };
                var stood = new Vec3(go);
                clear(world, stood);
                if (V8.Hypot(stood.x - go.x, stood.z - go.z) > 0.005) continue;
                p.x = go.x;
                p.z = go.z;
                return true;
            }
            return false;
        }

        /// <summary>
        /// The dog's work is done and there was nothing in the car, so his handler gets out a donut. Biscuit has
        /// been waiting for that all day. Runs only while nothing else wants him.
        /// </summary>
        public static bool StealDonut(World world)
        {
            var k = world.k9;
            if (k.phase != "result" || k.hit || k.handler.down == true)
            {
                k.donut = null;
                return false;
            }
            var dog = k.dog;
            var handler = k.handler;
            var t = world.t - k.since;
            if (k.donut == null)
            {
                if (t < DONUT.@out || t > DONUT.@out + 4 || dog.mode == "drool" || !Once(world, "donut")) return false;
                k.donut = new K9UnitDonut { at = world.t };
            }
            if (k.donut.took == null)
            {
                var u = world.t - k.donut.at;
                var dx = handler.pos.x - dog.pos.x;
                var dz = handler.pos.z - dog.pos.z;
                var d = Js.Or(V8.Hypot(dx, dz), 1);
                dog.yaw = V8.Atan2(dx, dz);
                if (u < DONUT.looks) dog.mode = "sit";
                else if (d > REACH)
                {
                    dog.mode = Creep(world, dog.pos, dx / d, dz / d, 1.2) ? "walk" : "stand";
                    // He holds it out, the fool.
                    Creep(world, handler.pos, -dx / d, -dz / d, 0.7, K9.HandlerClear);
                }
                else
                {
                    // Off with it, the way he has the most room: back where they came from.
                    var hx = k.home.x - dog.pos.x;
                    var hz = k.home.z - dog.pos.z;
                    var l = Js.Or(V8.Hypot(hx, hz), 1);
                    k.donut.took = new FireWaysTrail { at = world.t, x = hx / l, z = hz / l };
                }
                // Something is in between them. No donut, no line.
                if (u < DONUT.tries) return true;
            }
            var took = k.donut.took;
            var u1 = took != null ? world.t - took.at : DONUT.gone;
            if (took == null || u1 >= DONUT.gone)
            {
                k.donut = null;
                dog.mode = "sit";
                return false;
            }
            if (u1 < DONUT.trot)
            {
                dog.yaw = V8.Atan2(took.x, took.z);
                dog.mode = Creep(world, dog.pos, took.x, took.z, 1.9) ? "walk" : "stand";
            }
            else dog.mode = "play";
            if (u1 >= DONUT.says && k.donut.said != true)
            {
                k.donut.said = true;
                MissionRules.Radio(world, DONUT_LINE);
            }
            return true;
        }
    }
}
