// From packages/sim/src/actScene.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ActSpot
    {
        public string id;
        public string name;
        public XZ officer;
        public XZ other;
    }

    public sealed partial class ActRole
    {
        public string id;
        public string name;
        /// <summary>"You are the officer. Sam is ___."</summary>
        public string @is;
        public ActRoleLook look;
    }

    public sealed partial class ActRoleLook
    {
        public double skin;
        public double top;
        public double bottom;
        public double hair;
        public string outfit;
        public string sex;
        public bool? old;
        public bool? glasses;
        public string build;
    }

    /// <summary>What a host may ask for: ids only, anything unknown is the first of the list.</summary>
    public sealed partial class ActPick
    {
        public string spot;
        public string role;
    }

    public sealed partial class ActState
    {
        /// <summary>Officers (by number) who said yes to being filmed.</summary>
        public List<double> yes;
        /// <summary>Of those, who still has the key down.</summary>
        public List<double> held;
        /// <summary>Seconds of the scene left.</summary>
        public double left;
    }

    public sealed partial class ActWaitingResult
    {
        public double yes;
        public double of;
    }

    public static class ActScene
    {
        /// <summary>
        /// Act out a scene with a friend (Eric, Dec 25): two players make up a call themselves. The town is empty,
        /// nothing is scripted; the first officer is the officer and everybody else is dressed as somebody. It is
        /// filmed with their voices, so the clock and the film only run while everyone in it has said yes (the use key).
        /// </summary>
        public const double ACT_S = 180;

        public static readonly List<ActSpot> ACT_SPOTS = new List<ActSpot> {
            new ActSpot {
                id = "house",
                name = "At a front door",
                officer = new XZ { x = -29.6, z = 43.4 },
                other = new XZ { x = -33.3, z = 43.4 },
            },
            new ActSpot {
                id = "donuts",
                name = "In the donut shop",
                officer = new XZ { x = 17.4, z = -71.4 },
                other = new XZ { x = 14, z = -69 },
            },
            new ActSpot {
                id = "motel",
                name = "At a motel room",
                officer = new XZ { x = 69.1, z = -45.2 },
                other = new XZ { x = 71.4, z = -46.2 },
            },
            new ActSpot {
                id = "bank",
                name = "In the bank",
                officer = new XZ { x = -16.5, z = -142.2 },
                other = new XZ { x = -18.5, z = -145.2 },
            },
            new ActSpot {
                id = "station",
                name = "At the station",
                officer = new XZ { x = 22.2, z = -90 },
                other = new XZ { x = 22.2, z = -92.6 },
            },
            new ActSpot {
                id = "street",
                name = "On the sidewalk",
                officer = new XZ { x = 8.6, z = -84 },
                other = new XZ { x = 8.6, z = -87.5 },
            },
        };

        public static readonly List<ActRole> ACT_ROLES = new List<ActRole> {
            new ActRole {
                id = "drunk",
                name = "A drunk",
                @is = "a drunk",
                look = new ActRoleLook {
                    skin = 0xd1a07e,
                    top = 0xb9b4a4,
                    bottom = 0x3a3a44,
                    hair = 0x6a4a2a,
                    outfit = "tank",
                    build = "heavy",
                },
            },
            new ActRole {
                id = "neighbor",
                name = "An angry neighbor",
                @is = "an angry neighbor",
                look = new ActRoleLook {
                    skin = 0xe0b896,
                    top = 0x7a3f56,
                    bottom = 0x8a8a92,
                    hair = 0xb8b4a8,
                    outfit = "robe",
                    old = true,
                },
            },
            new ActRole {
                id = "clerk",
                name = "The person at work",
                @is = "the person who works here",
                look = new ActRoleLook {
                    skin = 0x8a5a3c,
                    top = 0x2f7a5d,
                    bottom = 0x24262c,
                    hair = 0x14110f,
                    outfit = "apron",
                    sex = "f",
                },
            },
            new ActRole {
                id = "lawyer",
                name = "Somebody who knows their rights",
                @is = "somebody who knows their rights",
                look = new ActRoleLook {
                    skin = 0xe0b896,
                    top = 0x2f4a7a,
                    bottom = 0x6a5c44,
                    hair = 0x8a6a3a,
                    outfit = "polo",
                    glasses = true,
                },
            },
            new ActRole {
                id = "liar",
                name = "A bad liar",
                @is = "a very bad liar",
                look = new ActRoleLook {
                    skin = 0x6e4630,
                    top = 0x5a5f66,
                    bottom = 0x22252a,
                    hair = 0x0f0c0a,
                    outfit = "hoodie",
                    build = "slim",
                },
            },
        };

        /// <summary>Whatever a host sent, as a spot and a role that exist.</summary>
        public static ActPick CleanAct(ActPick p) =>
            new ActPick { spot = ActSpot(p.spot).id, role = (ACT_ROLES.Find(r => r.id == p.role) ?? ACT_ROLES[0]).id };

        public static ActSpot ActSpot(string id = null) => ACT_SPOTS.Find(s => s.id == id) ?? ACT_SPOTS[0];

        /// <summary>Who the player in seat `oi` is: the first is the officer (null), the next has the role picked, then on down the list.</summary>
        public static ActRole ActRole(World world, double oi)
        {
            var act = world.opts.act;
            if (act == null || oi < 1) return null;
            var at = Math.Max(0d, ACT_ROLES.FindIndex(r => r.id == act.role));
            return ACT_ROLES[(int)((at + oi - 1) % ACT_ROLES.Count)];
        }

        internal static List<double> Here(World world) =>
            world.officers.FlatMap(
                (o, i) => o.away == true || o.ai != null ? new List<double>() : new List<double> { i }
            );

        /// <summary>Everyone in it said yes: it is being filmed right now.</summary>
        public static bool ActRolling(World world)
        {
            var a = world.act;
            var all = Here(world);
            return a != null && !world.mission.ended && all.Count > 0 && all.TrueForAll(i => a.yes.Contains(i));
        }

        public static ActWaitingResult ActWaiting(World world)
        {
            var all = Here(world);
            return new ActWaitingResult {
                yes = all.FindAll(i => world.act?.yes.Contains(i) == true).Count,
                of = all.Count,
            };
        }

        /// <summary>Puts the officer in seat `oi` where the scene is, facing the other one.</summary>
        public static void PlaceActor(World world, double oi)
        {
            var o = world.officers.At(oi);
            if (o == null || world.opts.act == null) return;
            var s = ActSpot(world.opts.act.spot);
            var at = oi == 0 ? s.officer : s.other;
            var to = oi == 0 ? s.other : s.officer;
            // A third person stands a step to the side.
            var side = Math.Max(0, oi - 1) * 0.8;
            o.pos = new Vec3 { x = at.x + side, y = o.pos.y, z = at.z };
            o.yaw = V8.Atan2(o.pos.x - to.x, o.pos.z - to.z);
        }

        /// <summary>What a player's keys may do in a scene: the use key says yes first; only the officer has the belt.</summary>
        public static PlayerInput ActInput(World world, double oi, PlayerInput input)
        {
            var a = world.act;
            if (a == null) return input;
            if (!a.yes.Contains(oi))
            {
                if (input.interact)
                {
                    a.yes.Add(oi);
                    a.held.Add(oi);
                }
                return new PlayerInput(input) { interact = false, fire = false, aim = false, weapon = 0 };
            }
            // The press that said yes does not open a door as well: the key works again once it is let go.
            if (a.held.Contains(oi))
            {
                if (input.interact) input = new PlayerInput(input) { interact = false };
                else a.held = a.held.FindAll(i => i != oi);
            }
            return oi == 0 ? input : new PlayerInput(input) { aim = false, weapon = 0 };
        }

        public static void UpdateAct(World world)
        {
            var a = world.act;
            if (a == null || world.mission.ended || !ActRolling(world)) return;
            a.left = Math.Max(0, a.left - Types.DT);
            if (a.left > 0) return;
            world.mission.ended = true;
            world.mission.endAt = world.t;
        }
    }
}
