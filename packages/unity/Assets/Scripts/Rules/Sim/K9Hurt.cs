// From packages/sim/src/k9Hurt.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The K9 can be hit like anybody else (Eric, Dec 23): the head, the body, the tail or any leg, by an
    /// officer, a suspect or a car. A leg or a graze drops him for a moment, then he limps off to the police
    /// car. The head, or enough of the rest, and he stays down. Nobody loses points for it: the handler, the
    /// people watching and the department have opinions instead. Next shift he is back at work.
    /// </summary>
    public sealed partial class K9Down
    {
        public double at;
        /// <summary>Gets up again then; missing when he doesn't.</summary>
        public double? until;
        public double vx;
        public double vz;
        /// <summary>Off the ground, and how fast that is changing.</summary>
        public double? y;
        public double? vy;
        /// <summary>Nothing went into him: he shakes himself off before he goes.</summary>
        public bool? shake;
    }

    /// <summary>What is still to be said about it, and who among the people watching says it.</summary>
    public sealed partial class K9Outcry
    {
        public double at;
        public bool dead;
        public bool? told;
        public bool? asked;
        public string booer;
        public bool? leave;
    }

    public static class K9Hurt
    {
        public const string K9_TAG = "k9";

        /// <summary>As big as he is drawn (`dogView.ts`: 1.3 times a model of 0.86).</summary>
        public const double DOG_SIZE = 1.118;

        /// <summary>What is left of his run on three legs (m/s).</summary>
        public const double K9_LAME = 2.6;

        internal const double FULL = 100;

        /// <summary>Out of a hundred, by what and where.</summary>
        internal static readonly Table<Table<double?>> DAMAGE = new Table<Table<double?>> {
            ["gun"] = new Table<double?> { ["head"] = 100, ["body"] = 55, ["leg"] = 25, ["tail"] = 12 },
            ["rifle"] = new Table<double?> { ["head"] = 100, ["body"] = 100, ["leg"] = 45, ["tail"] = 15 },
            ["shotgun"] = new Table<double?> { ["head"] = 34, ["body"] = 22, ["leg"] = 9, ["tail"] = 5 },
            ["beanbag"] = new Table<double?> { ["head"] = 25, ["body"] = 15, ["leg"] = 10, ["tail"] = 5 },
            ["taser"] = new Table<double?> { ["head"] = 0, ["body"] = 0, ["leg"] = 0, ["tail"] = 0 },
            ["punch"] = new Table<double?> { ["head"] = 5, ["body"] = 5, ["leg"] = 5, ["tail"] = 5 },
            ["car"] = new Table<double?> { ["head"] = 45, ["body"] = 45, ["leg"] = 45, ["tail"] = 45 },
        };

        internal static readonly Table<double?> DOWN_S = new Table<double?> {
            ["gun"] = 1.1,
            ["rifle"] = 1.4,
            ["shotgun"] = 1.4,
            ["beanbag"] = 1.8,
            ["taser"] = 3,
            ["punch"] = 0.8,
            ["car"] = 2.2,
        };

        /// <summary>How hard he is thrown (m/s): he weighs five raccoons.</summary>
        internal static readonly Table<double?> THROW = new Table<double?> {
            ["gun"] = 2.4,
            ["rifle"] = 4,
            ["shotgun"] = 5,
            ["beanbag"] = 4,
            ["taser"] = 0.2,
            ["punch"] = 1,
            ["car"] = 0,
        };

        /// <summary>And up, as a share of that. A car: see `carThrow`.</summary>
        internal const double LIFT = 0.4;

        /// <summary>Off a car and on the ground: this long before he gets up.</summary>
        internal const double OFF_CAR_S = 0.8;

        internal static readonly List<string> ROUNDS = new List<string> { "gun", "rifle", "shotgun" };

        /// <summary>Up on his feet and shaking himself, like out of a pond.</summary>
        internal const double SHAKE_S = 1.5;

        /// <summary>A car this fast is the end of him.</summary>
        internal const double CAR_KILLS = 9;

        internal const double CAR_HITS = 3;

        /// <summary>The handler, the people watching, and then the department (seconds after).</summary>
        internal const double TOLD_S = 0.9;

        internal const double BOO_S = 2;

        internal const double LEAVE_S = 9;

        public static readonly List<string> DOG_DOWN_RADIO = new List<string> {
            "K9 Unit 9: my dog's been shot! I need a vet out here, right now!",
            "K9 Unit 9: Biscuit is down! Who shot my dog? Who shot my dog?!",
        };

        public const string DOG_RUN_OVER_RADIO = "K9 Unit 9: somebody just hit my dog with a car! It was one of ours!";

        public static readonly List<string> DOG_HURT_RADIO = new List<string> {
            "K9 Unit 9: hey! Hey! That's my dog! Quit shooting my dog!",
            "K9 Unit 9: he's hit, he's walking. Everybody stop shooting for a second!",
        };

        /// <summary>The K9 has rank, so he gets what everybody with rank gets.</summary>
        public const string DOG_LEAVE_RADIO = "All units, Sergeant Biscuit is now on paid leave. With pay.";

        public static readonly List<string> DOG_SHOT_BOOS = new List<string> {
            "You shot the dog! Oh my God, you shot the dog!",
            "The dog?! What did the dog do?!",
            "Boo! He didn't even do anything! He's a dog!",
        };

        internal static readonly List<string> SITS = new List<string> { "sit", "pet", "lean", "bark", "low" };

        public static string DogStance(string m) =>
            m == "down" || m == "dead" ? "down" : SITS.Contains(m) ? "sit" : "stand";

        public static void HurtDog(
            World world,
            string by,
            string part,
            Vec3 dir,
            Vec3 p = null,
            string from = "officer",
            double? dmgGiven = null,
            double speed = 9
        )
        {
            double dmg = dmgGiven ?? DAMAGE[by][AnimalShape.PartKind(part)].Value;
            var k = world.k9;
            if (k == null || k.phase == "waiting" || k.phase == "gone") return;
            var pos = k.dog.pos;
            var body = k.down != null && k.down.until == null;
            // Beanbags and the taser flatten him. They never finish him off.
            var mild = by == "beanbag" || by == "taser" || by == "punch";
            if (!body) k.hp = Math.Max(mild ? 1 : 0, (k.hp ?? FULL) - dmg);
            var dead = !body && k.hp.Value <= 0;
            var oi = Math.Max(0d, world.officers.IndexOf(world.officer));
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "k9Hit",
                    by = by,
                    from = from,
                    dead = dead,
                    part = part,
                    p = p ?? new Vec3 {
                        x = pos.x,
                        y = SharedTerrain.HeightAt(world.level, pos.x, pos.z) + 0.35,
                        z = pos.z,
                    },
                    dir = new Vec3 { x = dir.x, y = dir.y, z = dir.z },
                    body = body ? true : (bool?)null,
                    oi = from == "officer" && oi > 0 ? oi : (double?)null,
                }
            );
            var thrown = by == "car"
                ? AnimalToss.CarThrow(speed, 0.65)
                : new CarThrowResult { push = THROW[by].Value, up = LIFT * THROW[by].Value };
            var push = thrown.push * (body ? 0.5 : 1);
            var vy = thrown.up * (body ? 0.5 : 1);
            // The rest of the same shotgun shell adds nothing to the throw.
            var same = k.down?.at == world.t;
            var vx = same ? k.down.vx : dir.x * push;
            var vz = same ? k.down.vz : dir.z * push;
            if (body)
            {
                k.down.Assign(new K9Down { vx = vx, vz = vz, vy = same ? (double?)null : vy });
                return;
            }
            K9BoltRules.DropAll(world);
            k.path = new List<Vec3>();
            // Nobody says he was nearly shot any more.
            k.booed = true;
            if (AnimalShape.PartKind(part) == "leg" && !mild) k.lame = Math.Min(2, (k.lame ?? 0) + 1);
            k.down = new K9Down {
                at = world.t,
                vx = vx,
                vz = vz,
                y = k.down?.y ?? 0,
                vy = same ? k.down.vy : vy,
                until = dead ? (double?)null : world.t + DOWN_S[by].Value,
                shake = ROUNDS.Contains(by) ? (bool?)null : true,
            };
            k.dog.mode = dead ? "dead" : "down";
            if (dead)
            {
                k.bolt = null;
                k.phase = "result";
            }
            // A punch: he picks himself up. Nobody has to be told to stop shooting.
            if (by == "punch") return;
            if (k.outcry == null || dead && !k.outcry.dead) k.outcry = new K9Outcry { at = world.t, dead = dead };
            if (by == "car") k.outcry.asked = true;
        }

        /// <summary>A car going at some speed, over the top of him. Only one a player drives can kill him, or is the officer's doing.</summary>
        internal static void RunOver(World world)
        {
            var k = world.k9;
            if (k.down != null) return;
            foreach (var car in world.cars.Each())
            {
                var v = Math.Abs(car.speed);
                if (v < CAR_HITS) continue;
                var s = V8.Sin(car.yaw);
                var c = V8.Cos(car.yaw);
                var dx = k.dog.pos.x - car.pos.x;
                var dz = k.dog.pos.z - car.pos.z;
                var half = car.half ?? VehicleRules.CAR_HALF;
                if (Math.Abs(dx * c - dz * s) > half.x + 0.1 || Math.Abs(dx * s + dz * c) > half.z + 0.2) continue;
                var way = Js.Sign(car.speed);
                var dir = new Vec3 { x = s * way, y = 0.3, z = c * way };
                var at = world.officers.At(car.seats.At(0) ?? -1);
                if (at != null && at.ai == null && !Js.Truthy(car.by))
                {
                    HurtDog(world, "car", "body", dir, null, "officer", v > CAR_KILLS ? FULL : (double?)null, v);
                    return;
                }
                // The ambulance, the fire engine, the backup: off their bumper he goes, they hit the brakes, he gets up.
                var @out = half.z + 0.3 - (dx * s + dz * c) * way;
                k.dog.pos.x += dir.x * @out;
                k.dog.pos.z += dir.z * @out;
                HurtDog(
                    world,
                    "car",
                    "body",
                    dir,
                    null,
                    "driver",
                    Math.Min(DAMAGE["car"]["body"].Value, (k.hp ?? FULL) - 1),
                    v
                );
                car.speed *= 0.1;
                return;
            }
        }

        /// <summary>What people have to say about it, each in turn, whether he is up again by then or not.</summary>
        internal static void Outcry(World world)
        {
            var k = world.k9;
            var o = k.outcry;
            var age = world.t - o.at;
            if (o.told != true && age >= TOLD_S)
            {
                o.told = true;
                // Somebody who has been shot himself has other things to say.
                if (k.handler.down == true) return;
                var lines = o.dead ? DOG_DOWN_RADIO : DOG_HURT_RADIO;
                MissionRules.Radio(
                    world,
                    o.asked == true
                    && !K9CalmRules.IsCrisis(world)
                        ? DOG_RUN_OVER_RADIO
                        : lines[(int)(Js.Ushr(world.seed, 4) % lines.Count)]
                );
                // Beside the man at the pond nobody says a word more about it.
                if (K9CalmRules.IsCrisis(world)) o.leave = true;
            }
            if (K9CalmRules.IsCrisis(world)) return;
            if (age >= BOO_S && age < BOO_S + Types.DT * 1.5) o.booer = K9BoltRules.Boo(world);
            if (Js.Truthy(o.booer)
                && K9BoltRules.BooLine(world, o.booer, o.asked == true ? DOG_SHOT_BOOS.Slice(1) : DOG_SHOT_BOOS))
                o.booer = null;
            if (o.dead && o.leave != true && age >= LEAVE_S)
            {
                o.leave = true;
                MissionRules.Radio(world, DOG_LEAVE_RADIO);
            }
        }

        /// <summary>True while he is on the ground (his visit waits, for good when he doesn't get up).</summary>
        public static bool UpdateHurt(World world)
        {
            var k = world.k9;
            if (k.phase == "waiting" || k.phase == "gone") return false;
            RunOver(world);
            if (k.outcry != null) Outcry(world);
            var d = k.down;
            if (d == null) return false;
            if (Js.Truthy(d.vx) || Js.Truthy(d.vz) || Js.Truthy(d.vy) || Js.Truthy(d.y))
            {
                var p = k.dog.pos;
                var b = new Loose { x = p.x, y = d.y ?? 0, z = p.z, vx = d.vx, vy = d.vy ?? 0, vz = d.vz };
                var on = AnimalToss.Toss(world, b);
                p.x = b.x;
                p.z = b.z;
                d.vx = b.vx;
                d.vz = b.vz;
                d.y = b.y;
                d.vy = b.vy;
                var up = b.y > 0.05 ? b.y : 0;
                Player.Collide(
                    p,
                    0.3,
                    Js.Truthy(up)
                        ? AnimalRoom.WallsOver(world, p, up)
                        : ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, p.x, p.z, 1),
                    world.level.bounds
                );
                // He finds his feet once he is off the car.
                if (on && d.until != null) d.until = Math.Max(d.until.Value, world.t + OFF_CAR_S);
            }
            if (d.until == null || world.t < d.until.Value) return true;
            if (d.shake == true && world.t < d.until.Value + SHAKE_S)
            {
                k.dog.mode = "shake";
                return true;
            }
            k.down = null;
            k.dog.mode = "walk";
            // Off to the car, and away from whoever did it.
            K9BoltRules.StartBolt(
                world,
                new Vec3 { x = k.dog.pos.x - V8.Sin(k.dog.yaw), y = 0, z = k.dog.pos.z - V8.Cos(k.dog.yaw) }
            );
            return false;
        }
    }
}
