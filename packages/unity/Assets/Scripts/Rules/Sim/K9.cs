// From packages/sim/src/k9.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class K9Unit
    {
        public string phase;
        /// <summary>When it arrives (seconds into the call).</summary>
        public double at;
        public double since;
        public K9UnitDog dog;
        /// <summary>`way`: the way round, while there is a wall between him and the dog.</summary>
        public K9UnitHandler handler;
        /// <summary>The way the dog is walking, corner by corner.</summary>
        public List<Vec3> path;
        /// <summary>Where it came from (and goes back to).</summary>
        public Vec3 home;
        /// <summary>Being petted until then, and by whom (officer index).</summary>
        public double? petUntil;
        public double? petBy;
        /// <summary>How many times he has been petted on this call.</summary>
        public double? pets;
        /// <summary>After a runner (k9Chase.ts): which suspect, since when, and when he got him (-1: still running).</summary>
        public K9UnitChase chase;
        /// <summary>When he first saw somebody run, and how often an officer has sent him.</summary>
        public double? sawRun;
        public double? sent;
        /// <summary>He gave up on a chase: his handler won't start another.</summary>
        public bool? tired;
        /// <summary>Sitting with somebody frightened (k9Calm.ts), and everybody he has done that for.</summary>
        public K9Calm calm;
        public List<string> calmed;
        /// <summary>An officer radioed for him (k9Find.ts), and he is on his way to them.</summary>
        public bool? asked;
        public bool? toOfficer;
        /// <summary>What he is nosing out (k9Find.ts), what he has found already, and when he next looks for a way there.</summary>
        public K9Find find;
        public List<string> found;
        public double? pathAt;
        /// <summary>Hiding from gunfire (k9Bolt.ts), how many of `world.events` he has listened to, and whether people have booed a near miss.</summary>
        public K9Bolt bolt;
        public double? heard;
        public bool? booed;
        /// <summary>Shot, or run down (k9Hurt.ts). `down`: he can't be asked for anything until it is over.</summary>
        public double? hp;
        public double? lame;
        public K9Down down;
        public K9Outcry outcry;
        /// <summary>Following somebody who hid (k9Track.ts), and the ones he could not get to.</summary>
        public K9Track track;
        public List<double> tracked;
        /// <summary>The donut (townJokes.ts): out since `at`, when he got it and which way he went with it, and whether his handler has owned up.</summary>
        public K9UnitDonut donut;
        /// <summary>Drugs on the driver: the dog will alert.</summary>
        public bool hit;
        /// <summary>Going round somebody who stands in his way (k9Round.ts).</summary>
        public K9Round round;
        /// <summary>Plan 16 N1: traits and a short memory.</summary>
        public Brain brain;
    }

    public sealed partial class K9UnitDog
    {
        public Vec3 pos;
        public double yaw;
        public string mode;
    }

    public sealed partial class K9UnitHandler
    {
        public Vec3 pos;
        public double yaw;
        public bool? down;
        public K9UnitHandlerWay way;
    }

    public sealed partial class K9UnitHandlerWay
    {
        public double at;
        public List<Vec3> path;
    }

    public sealed partial class K9UnitChase
    {
        public double who;
        public double at;
        public double pathAt;
        public double caught;
    }

    public sealed partial class K9UnitDonut
    {
        public double at;
        public FireWaysTrail took;
        public bool? said;
    }

    public static class K9
    {
        /// <summary>Share of traffic stops that get a dog.</summary>
        public const double K9_CHANCE = 0.35;

        internal const double ARRIVE_S = 30;

        public const double TROT = 2.6;

        public const double SNIFF = 1.1;

        internal const double RING_M = 2.9;

        public const string K9_NAME = "K9 Unit 9";

        /// <summary>One dog, one name, every time (Eric's K9 plan, Dec 23).</summary>
        public const string DOG_NAME = "Sergeant Biscuit";

        /// <summary>How close you stand to pet him, how long it lasts, and how long before he will have more (seconds).</summary>
        internal const double PET_M = 1.7;

        internal const double PET_CLOSE_M = 0.88;

        internal const double PET_S = 3;

        internal const double PET_AGAIN_S = 2;

        /// <summary>How long he waits about after his sniff before he goes home.</summary>
        internal const double STAY_S = 20;

        /// <summary>Called out on purpose, he stays longer.</summary>
        internal const double STAY_ASKED_S = 60;

        /// <summary>No drugs, but now and then there is food in the car: he drools at it, and his handler owns up to it.</summary>
        public const double FOOD_CHANCE = 0.25;

        public static readonly List<string> FOOD_LINES = new List<string> {
            "K9 Unit 9: that's not an alert. That's a cheeseburger.",
            "K9 Unit 9: no drugs. There's food in there and he knows it.",
            "K9 Unit 9: negative. Ignore the drool. He smells fries.",
        };

        /// <summary>Said while petting him, in turn.</summary>
        public static readonly List<string> PET_LINES = new List<string> {
            "Hey, buddy. Yeah. Who's a good boy.",
            "You're the only one here doing any work, you know that?",
            "Okay. Okay. Not the mouth.",
            "Don't tell the others I like you.",
        };

        /// <summary>
        /// Decides once, on the first tick, whether this stop gets a dog. `?k9=1` forces it (tests, previews);
        /// `opts.k9` false keeps him away (a shift that has had him already, a first shift). Never on a Real Call.
        /// </summary>
        public static void PlanK9(World world, bool force = false)
        {
            if (world.k9 != null || world.k9Known == true) return;
            world.k9Known = true;
            if (!(StopRules.IsStop(world)
                || K9CalmRules.IsCrisis(world))
                || world.opts.k9 == false
                || world.incident.real != null
                && !force)
            {
                world.k9 = null;
                return;
            }
            var roll = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x9d09), 0)).Next();
            if (!force && roll >= K9_CHANCE)
            {
                world.k9 = null;
                return;
            }
            // On a stop nobody brings a dog nobody asked for: dispatch says he can be had (`Offer`).
            if (!force && !K9CalmRules.IsCrisis(world))
            {
                world.k9 = null;
                return;
            }
            var car = K9CalmRules.IsCrisis(world)
                ? Suspects.MainSuspect(world).pos
                : Points.PointAt(world, "suspectCar");
            var patrol = Points.PointAt(world, "patrolCar") ?? Points.PointAt(world, "playerStart");
            if (car == null || patrol == null)
            {
                world.k9 = null;
                return;
            }
            // They walk up from behind the patrol car, well back from it.
            var away = new XZ { x = patrol.x - car.x, z = patrol.z - car.z };
            var len = Js.Or(V8.Hypot(away.x, away.z), 1);
            var home = new Vec3 { x = patrol.x + away.x / len * 9, y = 0, z = patrol.z + away.z / len * 9 };
            world.k9 = K9Unit(world, force ? 1 : ARRIVE_S, home);
        }

        /// <summary>The dog and his handler, due at `at`, getting out at `home`.</summary>
        public static K9Unit K9Unit(World world, double at, Vec3 home)
        {
            return new K9Unit {
                phase = "waiting",
                at = at,
                since = 0,
                dog = new K9UnitDog { pos = new Vec3(home), yaw = 0, mode = "stand" },
                handler = new K9UnitHandler { pos = new Vec3 { x = home.x + 0.8, y = 0, z = home.z }, yaw = 0 },
                path = new List<Vec3>(),
                home = home,
                hit = !K9CalmRules.IsCrisis(world)
                && Search.RollFinds(world, false).Exists(f => f.kind == "drugs"),
                brain = BrainTraits.MakeBrain(world.seed, "k9", BrainHints.K9_HINT),
            };
        }

        /// <summary>Once round the stopped car.</summary>
        public static List<Vec3> Ring(World world)
        {
            var car = Points.PointAt(world, "suspectCar");
            var @out = new List<Vec3>();
            for (int i = 0; i <= 8; i++)
            {
                var a = (double)i / 8 * Math.PI * 2;
                @out.Add(new Vec3 { x = car.x + V8.Sin(a) * RING_M, y = 0, z = car.z + V8.Cos(a) * RING_M * 1.3 });
            }
            return @out;
        }

        internal static bool Step(World world, double speed)
        {
            var k = world.k9;
            var next = k.path.At(0);
            if (next == null) return true;
            var p = k.dog.pos;
            var dx = next.x - p.x;
            var dz = next.z - p.z;
            var d = V8.Hypot(dx, dz);
            var s = speed * Types.DT;
            if (d > 1e-6) k.dog.yaw = V8.Atan2(dx, dz);
            if (d <= s)
            {
                p.x = next.x;
                p.z = next.z;
                k.path.Shift();
                ClearOfThings(world, p, DOG_R);
            }
            else
            {
                var was = new XZ { x = p.x, z = p.z };
                p.x += dx / d * s;
                p.z += dz / d * s;
                ClearOfThings(world, p, DOG_R);
                // Brushing along a car or a wall he keeps his pace, rather than drag himself round its corner.
                var mx = p.x - was.x;
                var mz = p.z - was.z;
                var went = V8.Hypot(mx, mz);
                if (went > s * 0.3 && went < s * 0.98)
                {
                    p.x += mx / went * (s - went);
                    p.z += mz / went * (s - went);
                    ClearOfThings(world, p, DOG_R);
                }
                // That spot is up against something: this is as near as he gets, and on to the next.
                if (d < 1
                    && d - V8.Hypot(next.x - p.x, next.z - p.z) < s * 0.1
                    && V8.Hypot(p.x - was.x, p.z - was.z) < s * 0.3)
                    k.path.Shift();
            }
            return k.path.Count == 0;
        }

        /// <summary>How much room the dog and his handler take up (m).</summary>
        internal const double DOG_R = 0.2;

        internal const double HANDLER_R = 0.32;

        /// <summary>Out of the cars and the walls (Eric, Dec 24: the two of them walked through the police car).</summary>
        internal static void ClearOfThings(World world, Vec3 p, double r)
        {
            Player.Collide(
                p,
                r,
                ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, p.x, p.z, r + 0.2),
                world.level.bounds
            );
            VehicleRules.CollideCars(world, p, r);
            PersonalSpace.OffCarDoor(world, p, 0, null, false, true);
        }

        /// <summary>The same for the dog and for his handler, for whoever else moves them.</summary>
        public static void DogClear(World world, Vec3 p) => ClearOfThings(world, p, DOG_R);

        public static void HandlerClear(World world, Vec3 p) => ClearOfThings(world, p, HANDLER_R);

        /// <summary>The next spot on the handler's way round whatever is between him and the dog, if anything is.</summary>
        internal static Vec3 WayRound(World world)
        {
            var dog = world.k9.dog;
            var h = world.k9.handler;
            if (Nav.Walkable(world.level, h.pos, dog.pos))
            {
                h.way = null;
                return null;
            }
            if (h.way == null || world.t - h.way.at > 0.5)
                h.way = new K9UnitHandlerWay {
                    at = world.t,
                    path = Nav.FindPath(world.level, h.pos, dog.pos) ?? new List<Vec3>(),
                };
            var path = h.way.path;
            while (path.Count != 0 && SharedMath.Dist2d(path[0], h.pos) < 0.1) path.Shift();
            return path.At(0);
        }

        /// <summary>The handler keeps a lead's length behind the dog.</summary>
        internal static void Heel(World world)
        {
            var k = world.k9;
            var h = k.handler;
            if (h.down == true) return;
            Follow(world);
            var pos = h.pos;
            var near = SharedMath.Dist2d(pos, k.dog.pos);
            // The dog comes back past him: he takes a step back rather than stand in him.
            if (near < BESIDE && near > 0.01)
            {
                var s = Math.Min(BESIDE - near, 2 * Types.DT) / near;
                pos.x += (pos.x - k.dog.pos.x) * s;
                pos.z += (pos.z - k.dog.pos.z) * s;
            }
            ClearOfThings(world, pos, HANDLER_R);
        }

        internal const double BESIDE = 0.6;

        internal static void Follow(World world)
        {
            var k = world.k9;
            var h = k.handler;
            var d = SharedMath.Dist2d(h.pos, k.dog.pos);
            if (d > 1.6)
            {
                // Left behind by a chase or a hug, he walks to catch up.
                var next = WayRound(world);
                var to = next ?? k.dog.pos;
                var t = Math.Min(
                    1,
                    Math.Min(d - 1.6, 4.5 * Types.DT) / (next != null ? SharedMath.Dist2d(to, h.pos) : d)
                );
                var x = h.pos.x + (to.x - h.pos.x) * t;
                var z = h.pos.z + (to.z - h.pos.z) * t;
                // He gives the dog more lead rather than walk into the stopped car.
                var car = Points.PointAt(world, "suspectCar");
                var inCar = car != null ? V8.Pow((x - car.x) / RING_M, 2) + V8.Pow(
                    (z - car.z) / (RING_M * 1.3),
                    2
                ) < 0.62 : (bool?)null;
                if (inCar != true)
                {
                    if (next != null) h.yaw = V8.Atan2(x - h.pos.x, z - h.pos.z);
                    h.pos.x = x;
                    h.pos.z = z;
                    if (next != null) return;
                }
            }
            h.yaw = V8.Atan2(k.dog.pos.x - h.pos.x, k.dog.pos.z - h.pos.z);
        }

        /// <summary>True when this officer can pet him right now: he is done working, close by, in front of them, and nobody is a danger.</summary>
        public static bool CanPet(World world)
        {
            var k = world.k9;
            var o = world.officer;
            if (k == null
                || K9CalmRules.IsCrisis(world)
                || k.down != null
                || k.bolt != null
                || k.chase != null
                || k.calm != null
                || k.find != null
                || k.track != null
                || k.phase != "result"
                && k.phase != "leaving"
                || !o.alive
                || o.down != null
                || o.seated == true)
                return false;
            if (world.t < (k.petUntil ?? -99) + PET_AGAIN_S || SharedMath.Dist2d(o.pos, k.dog.pos) > PET_M)
                return false;
            var d = Js.Or(SharedMath.Dist2d(o.pos, k.dog.pos), 1);
            var facing = (-V8.Sin(o.yaw) * (k.dog.pos.x - o.pos.x) - V8.Cos(o.yaw) * (k.dog.pos.z - o.pos.z)) / d;
            if (facing < 0.4) return false;
            return !new List<Driver> { world.driver, Js.Spread(world.extras) }.Exists(
                d1 => d1.gunOut
                || d1.knifeOut
                || d1.state == "armed"
                || d1.state == "flee"
                || d1.state == "struggling"
            );
        }

        public static void PetDog(World world)
        {
            var k = world.k9;
            k.petUntil = world.t + PET_S;
            k.petBy = world.officers.IndexOf(world.officer);
            k.pets = (k.pets ?? 0) + 1;
            k.dog.mode = "pet";
            world.events.Add(new SimEvent { t = world.t, type = "k9", result = "pet" });
            MissionRules.OfficerSay(world, PET_LINES[(int)((Js.Ushr(world.seed, 3) + k.pets.Value) % PET_LINES.Count)]);
        }

        /// <summary>Holds everything while he is petted: he turns to whoever is doing it. True while it lasts.</summary>
        internal static bool BeingPetted(World world)
        {
            var k = world.k9;
            if (k.petUntil == null || k.dog.mode != "pet") return false;
            if (world.t < k.petUntil.Value)
            {
                var o = world.officers.At(k.petBy ?? 0);
                if (o != null)
                {
                    k.dog.yaw = V8.Atan2(o.pos.x - k.dog.pos.x, o.pos.z - k.dog.pos.z);
                    // He comes in under the hand.
                    if (SharedMath.Dist2d(o.pos, k.dog.pos) > PET_CLOSE_M)
                    {
                        k.dog.pos.x += V8.Sin(k.dog.yaw) * SNIFF * Types.DT;
                        k.dog.pos.z += V8.Cos(k.dog.yaw) * SNIFF * Types.DT;
                    }
                }
                k.since += Types.DT;
                return true;
            }
            // After a pet he is off duty: a play bow if he is staying, or on his way.
            k.dog.mode = k.phase == "leaving" ? "walk" : "play";
            return false;
        }

        /// <summary>His handler is on the ground: he comes to them and sits there, whatever he was doing.</summary>
        internal static void StayWith(World world)
        {
            var dog = world.k9.dog;
            var handler = world.k9.handler;
            var d = SharedMath.Dist2d(dog.pos, handler.pos);
            dog.yaw = V8.Atan2(handler.pos.x - dog.pos.x, handler.pos.z - dog.pos.z);
            if (d <= 0.9)
            {
                dog.mode = "sit";
                return;
            }
            dog.mode = "walk";
            var s = Math.Min(d - 0.8, TROT * Types.DT);
            dog.pos.x += V8.Sin(dog.yaw) * s;
            dog.pos.z += V8.Cos(dog.yaw) * s;
        }

        internal static readonly List<string> HANDLER_SHOT = new List<string> {
            "You shot me? The DOG has a better record than you.",
            "Officer down! By officer! The dog saw everything!",
        };

        internal static readonly List<string> HANDLER_RUN_OVER = new List<string> {
            "You hit me with the CAR? The dog is not even allowed to drive and he is better at it.",
            "I got run over. By us. The dog is laughing.",
        };

        /// <summary>Friendly fire on the handler: they go down as a limp body, like anybody else.</summary>
        public static void ShootHandler(
            World world,
            string zone,
            double dmg,
            string by,
            string weapon,
            Blow blow = null
        )
        {
            var h = world.k9?.handler;
            if (h == null) return;
            var dead = weapon == "car" ? blow?.dead == true : dmg >= 60;
            if (h.down == true)
            {
                Bodies.HitAgain(
                    world,
                    Others.HANDLER,
                    zone,
                    weapon,
                    new HitAgainArg { blow = blow, by = by, dead = dead }
                );
                return;
            }
            Bodies.DropPerson(
                world,
                Others.HANDLER,
                Bodies.FALLS[weapon],
                new Drop {
                    zone = zone,
                    blow = blow,
                    dead = dead,
                    up = Bleed.GetsUp(world, Others.HANDLER, zone, weapon, dead, blow),
                }
            );
            h.down = true;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "civilianHit",
                    id = Others.HANDLER,
                    zone = zone,
                    dead = dead,
                    by = by,
                    weapon = weapon,
                }
            );
            var lines = weapon == "car" ? HANDLER_RUN_OVER : HANDLER_SHOT;
            if (!dead) MissionRules.Radio(world, $"{K9_NAME}: {lines[(int)(world.seed % lines.Count)]}");
        }

        internal static void SetPhase(World world, string phase)
        {
            world.k9.phase = phase;
            world.k9.since = world.t;
        }

        internal const string OFFER_LINE = "Copy, Twelve. You can ask for the K9. He finds people. Mostly people with food.";

        /// <summary>
        /// On some stops dispatch says the dog is free, and "K9" goes on the short list for a while. He used to walk up by
        /// himself half a minute in ("why did the dog randomly show up unprompted").
        /// </summary>
        internal static void Offer(World world)
        {
            if (world.t < ARRIVE_S || world.t - Types.DT >= ARRIVE_S) return;
            if (!StopRules.IsStop(world) || world.opts.k9 == false || world.opts.patrol == true || !K9FindRules.CanCallDog(world)) return;
            if (RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x9d09), 0)).Next() >= K9_CHANCE || Menu.PastTalk(world)) return;
            MissionRules.Radio(world, OFFER_LINE);
            Commands.Follow(world, new List<string> { "k9" });
        }

        public static void UpdateK9(World world)
        {
            Offer(world);
            var k = world.k9;
            if (k == null || k.phase == "gone") return;
            var was = new Vec3(k.dog.pos);
            Visit(world, k);
            K9RoundRules.RoundPeople(world, was, p => ClearOfThings(world, p, DOG_R));
        }

        /// <summary>Whichever of his jobs is the one that counts just now.</summary>
        internal static void Visit(World world, K9Unit k)
        {
            var donut = k.donut;
            k.donut = null;
            if (K9Hurt.UpdateHurt(world))
            {
                Heel(world);
                return;
            }
            if (K9BoltRules.UpdateBolt(world))
            {
                Heel(world);
                return;
            }
            if (K9Chase.UpdateChase(world))
            {
                k.calm = null;
                K9TrackRules.DropTrack(world);
                K9FindRules.DropFind(world);
                return;
            }
            if (k.handler.down == true)
            {
                StayWith(world);
                return;
            }
            if (BeingPetted(world))
            {
                Heel(world);
                return;
            }
            if (K9TrackRules.UpdateTrack(world))
            {
                Heel(world);
                return;
            }
            if (k.find == null && K9CalmRules.UpdateCalm(world)) return;
            if (K9FindRules.UpdateFind(world))
            {
                Heel(world);
                return;
            }
            // Nobody needs him for anything: back to the donut.
            if (donut != null) k.donut = donut;
            if (TownJokes.StealDonut(world))
            {
                if (k.donut?.took == null) Heel(world);
                return;
            }
            switch (k.phase)
            {
                case "waiting":
                    if (world.t < k.at) return;
                    // A call that is already over (or a suspect who has gone) doesn't need a dog.
                    if (world.mission.ended || world.driver.escaped)
                    {
                        SetPhase(world, "gone");
                        return;
                    }
                    MissionRules.Radio(world, $"{K9_NAME} on scene. {DOG_NAME} is gonna take a walk around the car.");
                    world.events.Add(new SimEvent { t = world.t, type = "k9", result = "arrived" });
                    k.path = EmsCrew.WayTo(world, k.dog.pos, Ring(world)[0]);
                    SetPhase(world, "approach");
                    k.dog.mode = "walk";
                    break;
                case "approach":
                    if (Step(world, TROT))
                    {
                        var last = Ring(world).FromEnd(1);
                        var door = Points.PointAt(world, "driverDoor") ?? last;
                        // Round the car, then in to the driver's door on his own feet.
                        k.path = new List<Vec3>(Ring(world).Slice(1)) {
                            new Vec3 {
                                x = door.x + (last.x - door.x) * 0.2,
                                y = 0,
                                z = door.z + (last.z - door.z) * 0.2,
                            },
                        };
                        k.dog.mode = "sniff";
                        SetPhase(world, "sniff");
                    }
                    break;
                case "sniff":
                    // Done with the ring, he goes in to the door a little quicker than he sniffs.
                    if (Step(world, k.path.Count > 1 ? SNIFF : SNIFF * 1.4))
                    {
                        var dice = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0xf00d), 0));
                        var food = !k.hit
                        && dice.Next() < FOOD_CHANCE;
                        k.dog.mode = k.hit ? "sit" : food ? "drool" : "stand";
                        var car = Points.PointAt(world, "suspectCar");
                        if (food && car != null) k.dog.yaw = V8.Atan2(car.x - k.dog.pos.x, car.z - k.dog.pos.z);
                        world.events.Add(new SimEvent { t = world.t, type = "k9", result = k.hit ? "alert" : "clear" });
                        MissionRules.Radio(
                            world,
                            k.hit
                                ? $"{K9_NAME}: positive alert on the driver's side. {DOG_NAME} says that's probable cause."
                                : food
                                    ? dice.Pick(FOOD_LINES)
                                    : $"{K9_NAME}: nothing. {DOG_NAME} would like it noted he is still a good boy."
                        );
                        SetPhase(world, "result");
                    }
                    break;
                case "result":
                    if (world.t - k.since > (k.asked == true ? STAY_ASKED_S : STAY_S))
                    {
                        k.path = Nav.FindPath(world.level, k.dog.pos, k.home) ?? new List<Vec3> { new Vec3(k.home) };
                        k.dog.mode = "walk";
                        SetPhase(world, "leaving");
                    }
                    break;
                case "leaving":
                    if (Step(world, TROT * 0.8)) SetPhase(world, "gone");
                    break;
            }
            Heel(world);
        }
    }
}
