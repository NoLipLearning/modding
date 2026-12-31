// From packages/sim/src/residents.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Resident
    {
        public ILook look;
        /// <summary>The walk-on character whose voice they have (walk-ons.json), one nobody on the street uses.</summary>
        public string voice;
        /// <summary>How far off they will speak to you (m).</summary>
        public double? hear;
        public Table<List<string>> lines;
    }

    public sealed partial class Jumpsuit
    {
        public string outfit;
        public double top;
        public double bottom;
    }

    public sealed partial class Post
    {
        /// <summary>Which of the level's `residents`.</summary>
        public string id;
        /// <summary>Knocked off their spot: they stay where they got up.</summary>
        public bool? off;
    }

    public static class Residents
    {
        internal static ILook Man(ManL l) => new Look(l) { sex = "m" };

        internal static ILook Woman(ManL l) => new Look(l) { sex = "f" };

        internal static readonly Jumpsuit JUMPSUIT = new Jumpsuit {
            outfit = "sweatshirt",
            top = 0xf07a22,
            bottom = 0xe06c1a,
        };

        public static readonly Table<Resident> RESIDENTS = new Table<Resident> {
            ["judge"] = new Resident {
                look = Woman(
                    new ManL {
                        skin = 0xe0b08a,
                        top = 0x17171d,
                        bottom = 0x17171d,
                        hair = 0xe4e2dc,
                        hairdo = "bob",
                        outfit = "judge",
                        glasses = true,
                        old = true,
                    }
                ),
                voice = "unionRep",
                hear = 8,
                lines = new Table<List<string>> {
                    ["pass"] = new List<string> {
                        "I've got a lunch. Everybody's guilty until one.",
                        "Next. Who brought the fish?",
                    },
                    ["stare"] = new List<string> {
                        "Next. Who brought the fish?",
                        "I've got a lunch. Everybody's guilty until one.",
                    },
                    ["gun"] = new List<string> { "Not in here. There's a bowl." },
                    ["shot"] = new List<string> { "Recess! Recess!" },
                },
            },
            ["someGuy"] = new Resident {
                look = Man(
                    new ManL {
                        skin = 0xc59374,
                        top = 0x8a6a4a,
                        bottom = 0x4a3d2c,
                        hair = 0x3b2618,
                        hairdo = "crop",
                        outfit = "suit",
                        build = "heavy",
                    }
                ),
                voice = "sovereign",
                lines = new Table<List<string>> {
                    ["pass"] = new List<string> { "It was one fish. It was a gift." },
                    ["shot"] = new List<string> { "I'll plead! I'll plead!" },
                    ["gun"] = new List<string> { "I'll plead! I'll plead!" },
                },
            },
            ["jurorNina"] = new Resident {
                look = Woman(
                    new ManL {
                        skin = 0x6e4630,
                        top = 0xd9e021,
                        bottom = 0x2b3552,
                        hair = 0x14110f,
                        hairdo = "bun",
                        outfit = "hivis",
                    }
                ),
                voice = "podcaster",
                lines = new Table<List<string>> {
                    ["pass"] = new List<string> { "I came in to use the bathroom. That was Tuesday." },
                    ["stare"] = new List<string> { "I came in to use the bathroom. That was Tuesday." },
                },
            },
            ["jurorRobe"] = new Resident {
                look = Man(
                    new ManL {
                        skin = 0xf0c8a8,
                        top = 0x7aa0d8,
                        bottom = 0x5a5a60,
                        hair = 0x9a9a96,
                        hairdo = "bald",
                        outfit = "robe",
                        old = true,
                    }
                ),
            },
            ["jurorHat"] = new Resident {
                look = Man(
                    new ManL {
                        skin = 0x8a5a3c,
                        top = 0x2f7ad0,
                        bottom = 0x24262c,
                        hair = 0x0f0c0a,
                        hairdo = "buzz",
                        outfit = "jogger",
                        hat = "cap",
                        build = "slim",
                    }
                ),
            },
            ["waiting"] = new Resident {
                look = Woman(
                    new ManL {
                        skin = 0xd1a07e,
                        top = 0xb84a7a,
                        bottom = 0x3c4a5a,
                        hair = 0x8a6a3a,
                        hairdo = "curly",
                        outfit = "cardigan",
                        build = "heavy",
                    }
                ),
                voice = "appMom",
                lines = new Table<List<string>> {
                    ["pass"] = new List<string> { "I'm ninety-four. What are they on, forty-one?" },
                    ["stare"] = new List<string> { "I'm ninety-four. What are they on, forty-one?" },
                },
            },
            ["jailClerk"] = new Resident {
                look = Man(
                    new ManL {
                        skin = 0xe0b896,
                        top = 0x6a8a7a,
                        bottom = 0x4a4e56,
                        hair = 0x5a3a22,
                        hairdo = "short",
                        outfit = "cardigan",
                        glasses = true,
                        build = "slim",
                    }
                ),
                voice = "manager",
                hear = 6,
                lines = new Table<List<string>> {
                    ["pass"] = new List<string> { "Dropping off or picking up?" },
                    ["gun"] = new List<string> { "Whoa, whoa. I'm a temp." },
                    ["shot"] = new List<string> { "Whoa, whoa. I'm a temp." },
                },
            },
            ["inmateBars"] = new Resident {
                look = Man(
                    Js.Make(new ManL { skin = 0x8a5a3c, hair = 0x14110f, hairdo = "curly" }, o1 =>
                    {
                        o1.Assign(JUMPSUIT);
                    })
                ),
                voice = "candidate",
                lines = new Table<List<string>> {
                    ["pass"] = new List<string> { "Hey. How do I get the one with the TV?" },
                    ["stare"] = new List<string> { "Hey. How do I get the one with the TV?" },
                },
            },
            ["inmateDuck"] = new Resident {
                look = Man(
                    Js.Make(new ManL {
                        skin = 0xf0c8a8,
                        hair = 0xb8b4a8,
                        hairdo = "long",
                        old = true,
                        build = "slim",
                    }, o2 =>
                    {
                        o2.Assign(JUMPSUIT);
                    })
                ),
                voice = "detector",
                lines = new Table<List<string>> {
                    ["stare"] = new List<string> { "The duck's mine. I did the duck." },
                    ["pass"] = new List<string> { "The duck's mine. I did the duck." },
                },
            },
            ["inmatePremium"] = new Resident {
                look = Man(
                    Js.Make(new ManL { skin = 0xd1a07e, hair = 0x3b2618, hairdo = "short", build = "heavy" }, o3 =>
                    {
                        o3.Assign(JUMPSUIT);
                    })
                ),
                voice = "cryptoBro",
                lines = new Table<List<string>> {
                    ["pass"] = new List<string> { "No, I got out Monday. I'm just finishing the season." },
                    ["stare"] = new List<string> { "No, I got out Monday. I'm just finishing the season." },
                    ["gun"] = new List<string> { "Okay, okay! Take the fish!" },
                    ["shot"] = new List<string> { "Okay, okay! Take the fish!" },
                },
            },
        };

        /// <summary>A gun out this close (m), pointed roughly their way, and their hands go up.</summary>
        internal const double GUN_NEAR = 9;

        /// <summary>They notice a shot from this far (m); a taser or a fight from nearer.</summary>
        internal static readonly Table<double?> HEARD = new Table<double?> {
            ["shot"] = 30,
            ["taser"] = 14,
            ["fight"] = 10,
        };

        internal static LevelResidents PlaceOf(Level level, string id) => level.residents?.Find(r => r.id == id);

        /// <summary>Puts everybody who belongs in the level's buildings in their places.</summary>
        public static void SpawnResidents(World world)
        {
            foreach (var r in world.level.residents ?? new List<LevelResidents>())
            {
                if (RESIDENTS[r.id] == null) throw new Exception($"nobody is called \"{r.id}\" in residents.ts");
                world.walkers.Add(
                    new Walker {
                        pos = new Vec3 {
                            x = r.at.x,
                            y = SharedTerrain.HeightAt(world.level, r.at.x, r.at.z),
                            z = r.at.z,
                        },
                        yaw = r.yaw,
                        walk = "",
                        next = 0,
                        speed = 0,
                        phase = 0,
                        post = new Post { id = r.id },
                        up = Js.Truthy(r.seat) ? r.seat : (double?)null,
                    }
                );
            }
        }

        /// <summary>On their seat right now (nothing going on, and never knocked off it).</summary>
        internal static bool Settled(Walker w) => w.post.off != true && !(w.react != null && w.react.delay <= 0);

        /// <summary>The pose of somebody at their post, or undefined for an ordinary passer-by.</summary>
        public static string PostPose(Level level, Walker w)
        {
            if (w.post == null || w.down == true) return null;
            var r = PlaceOf(level, w.post.id);
            if (r == null || !Settled(w)) return null;
            return r.seat != null ? "seated" : r.pose;
        }

        /// <summary>How their body really is, for rounds and falls.</summary>
        public static List<double> PostBody(Level level, Walker w) =>
            SkeletonRules.POSES[PostPose(level, w) ?? "idle"] ?? SkeletonRules.POSES["idle"];

        /// <summary>Something loud: whoever is at their post and near enough gets down (called by `hear` in crowd.ts).</summary>
        public static void PostsHear(World world, XZ at, string why)
        {
            foreach (var (i, w) in world.walkers.Entries())
            {
                if (w.post == null || w.down == true || w.stop != null) continue;
                var d = V8.Hypot(w.pos.x - at.x, w.pos.z - at.z);
                if (d > HEARD[why].Value) continue;
                var mode = why == "shot" ? "duck" : "freeze";
                // Still down behind the desk from the last one: a while longer.
                var delay = w.react != null && w.react.delay <= 0 ? 0 : 0.1 + d / 60 + i % 5 * 0.09;
                w.react = new Reaction {
                    mode = mode,
                    delay = delay,
                    t = 5 + i % 4,
                    then = 0,
                    speed = 0,
                    from = new XZ { x = at.x, z = at.z },
                    why = why,
                };
            }
        }

        /// <summary>An officer close by with a gun out and turned their way, whom they can see.</summary>
        internal static XZ GunAt(World world, Walker w)
        {
            return world.officers.Find(
                o =>
                {
                    if (!o.alive || o.seated == true || !(o.weapon > 0)) return false;
                    var dx = w.pos.x - o.pos.x;
                    var dz = w.pos.z - o.pos.z;
                    var d = V8.Hypot(dx, dz);
                    if (d > GUN_NEAR || dx * -V8.Sin(o.yaw) + dz * -V8.Cos(o.yaw) < d * 0.8) return false;
                    return Raycast.LineOfSight(world, new Vec3(o.pos) { y = 1.5 }, new Vec3(w.pos) { y = 1.45 }, true);
                }
            )?.pos;
        }

        internal static double Toward(double v, double to, double step) =>
            Math.Abs(to - v) <= step ? to : v + Js.Sign(to - v) * step;

        /// <summary>One tick of somebody at their post.</summary>
        public static void PostStep(World world, Walker w)
        {
            var post = w.post;
            var r = PlaceOf(world.level, post.id);
            if (r == null) return;
            var re = w.react;
            if (re != null && re.delay > 0) re.delay = Math.Max(0, re.delay - Types.DT);
            else if (re != null && (re.t -= Types.DT) <= 0) w.react = null;
            if (w.react == null || w.react.why == "gun")
            {
                var gun = (world.tick + r.id.Length) % 3 == 0 ? GunAt(world, w) : null;
                if (gun != null)
                    w.react = new Reaction {
                        mode = "freeze",
                        delay = w.react != null ? 0 : 0.25,
                        t = 1.6,
                        then = 0,
                        speed = 0,
                        from = new XZ { x = gun.x, z = gun.z },
                        why = "gun",
                    };
            }
            // Shoved or carried well off their spot: that is where they are now.
            if (V8.Hypot(w.pos.x - r.at.x, w.pos.z - r.at.z) > 1.4) post.off = true;
            var calm = Settled(w);
            if (post.off != true)
            {
                var to = calm ? r.at : r.stand ?? r.at;
                w.pos.x = Toward(w.pos.x, to.x, 1.6 * Types.DT);
                w.pos.z = Toward(w.pos.z, to.z, 1.6 * Types.DT);
            }
            var up = Toward(w.up ?? 0, calm ? r.seat ?? 0 : 0, 1.6 * Types.DT);
            if (Js.Truthy(up)) w.up = up;
            else w.up = null;
            var yaw = r.yaw;
            if (w.react != null && !calm) yaw = V8.Atan2(w.react.from.x - w.pos.x, w.react.from.z - w.pos.z);
            else if (post.off == true) yaw = w.yaw;
            w.yaw = SharedMath.WrapAngle(w.yaw + SharedMath.WrapAngle(yaw - w.yaw) * Math.Min(1, 7 * Types.DT));
        }

        /// <summary>They hit the floor: that seat is empty from now on.</summary>
        public static void OffPost(Walker w)
        {
            if (w.post == null) return;
            w.post.off = true;
            w.up = null;
        }
    }
}
