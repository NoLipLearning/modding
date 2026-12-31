// From packages/sim/src/jolts.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Small starts and glances ("make everything in the game more fluid", Eric): a door slams, a car goes into
    /// something, somebody hits the floor, and whoever is near jumps a little and looks where it came from, one
    /// after the other. Looks only: nobody's mood, state or path changes, and no dice are thrown (the moment comes
    /// from who they are), so every rule and every co-op player gets the same. It works for suspects, bystanders,
    /// medics, firefighters, the handler and passers-by; what somebody then decides to do is up to `crowd.ts` and
    /// their own rules.
    /// </summary>
    public sealed partial class Jolts
    {
        /// <summary>How many of `world.events` have been looked at.</summary>
        public double at;
        /// <summary>Until when somebody has had enough of starts, and how loud the last one was.</summary>
        public Table<JoltsHad> had;
        /// <summary>Where they look for it, and when.</summary>
        public Table<JoltsLook> look;
        /// <summary>Doors somebody walked into and opened this tick, and where they stood (`walk.ts`, `doors.ts`).</summary>
        public List<JoltsOpened> opened;
    }

    public sealed partial class JoltsHad
    {
        public double until;
        public double loud;
    }

    public sealed partial class JoltsLook
    {
        public double x;
        public double z;
        public double from;
        public double until;
    }

    public sealed partial class JoltsOpened
    {
        public string id;
        public double x;
        public double z;
    }

    public sealed partial class Noise
    {
        public INoiseAt at;
        /// <summary>How far it is noticed (m), and inside what distance it makes them jump.</summary>
        public double far;
        public double near;
        /// <summary>0 is only worth a glance and has to be seen; 3 is a gunshot.</summary>
        public double loud;
        /// <summary>Whose own doing or misfortune it is: they have other things on their mind.</summary>
        public List<string> not;
    }

    public sealed partial class NoiseAt
    {
        public double x;
        public double? y;
        public double z;
    }

    public sealed partial class JoltsRulesNear
    {
        public string who;
        public Vec3 pos;
        public bool? suspect;
    }

    public sealed partial class Civs
    {
        public string who;
        public Vec3 pos;
    }

    public static class JoltsRules
    {
        internal static readonly Table<List<string>> JUMP = new Table<List<string>> {
            ["0"] = new List<string> { "drawBack", "recoil" },
            ["1"] = new List<string> { "drawBack", "startle", "recoil" },
            ["2"] = new List<string> { "startle" },
            ["3"] = new List<string> { "duck" },
        };

        /// <summary>A suspect's hands are how the player reads danger: he only starts with them open and in sight.</summary>
        internal static readonly Table<string> SUSPECT = new Table<string> { ["recoil"] = "drawBack" };

        internal static readonly Table<List<string>> FACES = new Table<List<string>> {
            ["0"] = new List<string> { "wincing", "mockShock" },
            ["1"] = new List<string> { "alarmed", "wincing", "mockShock" },
            ["2"] = new List<string> { "alarmed", "mockShock" },
            ["3"] = new List<string> { "terrified", "alarmed" },
        };

        /// <summary>Seconds before the same person starts again at something no louder.</summary>
        internal static readonly List<double> AGAIN_S = new List<double> { 6, 4, 2.2, 1.6 };

        internal static readonly List<double> LOOK_S = new List<double> { 0.9, 1.2, 1.6, 1.8 };

        /// <summary>Sound, and then a moment to take it in, a little different for everybody (s).</summary>
        internal const double SOUND = 90;

        /// <summary>The middle of a door.</summary>
        internal static Vec3 DoorAt(World world, string id)
        {
            var d = world.level.doors?.Find(x => x.id == id);
            if (d == null) return null;
            return new Vec3 {
                x = d.hinge.x + V8.Cos(d.rotY) * d.width / 2,
                y = 1.2,
                z = d.hinge.z - V8.Sin(d.rotY) * d.width / 2,
            };
        }

        internal static string SuspectId(IDripTag e) => Js.Truthy(e.si) ? $"extra{Js.Str(e.si)}" : "driver";

        /// <summary>What there was to hear or see in something that happened, if anything.</summary>
        internal static Noise NoiseOf(World world, SimEvent e)
        {
            switch (e.type)
            {
                case "shot":
                    return e.critter == true
                        ? null
                        : new Noise { at = (INoiseAt)e.from, far = 26, near = 12, loud = 3 };
                case "taser":
                    return e.critter == true ? null : new Noise { at = (INoiseAt)e.a, far = 12, near = 5, loud = 1 };
                case "beanbag":
                    return e.critter == true ? null : new Noise { at = (INoiseAt)e.a, far = 20, near = 9, loud = 2 };
                case "door":
                {
                    var at = DoorAt(world, e.id);
                    if (at == null) return null;
                    if (e.how == "kick") return new Noise { at = at, far = 14, near = 8, loud = 2 };
                    if (e.how == "slam") return new Noise { at = at, far = 12, near = 7, loud = 2 };
                    return e.how == null && e.open == true ? new Noise { at = at, far = 6, near = 0, loud = 0 } : null;
                }
                case "punch":
                {
                    if (e.phase != "land" || !Js.Truthy(e.hit)) return null;
                    var by = Js.Same(e.by, "officer") ? null : (string)e.from ?? SuspectId(e);
                    var at = Js.Truthy(by) ? StageRules.PersonOf(world, by)?.pos : world.officers.At(e.oi ?? 0)?.pos;
                    return at != null ? new Noise {
                        at = at,
                        far = 9,
                        near = 3.5,
                        loud = 1,
                        not = Js.Truthy(by) ? new List<string> { by } : null,
                    } : null;
                }
                case "brawlHit":
                {
                    var at = StageRules.PersonOf(world, e.id)?.pos;
                    return at != null ? new Noise {
                        at = at,
                        far = 9,
                        near = 3.5,
                        loud = 1,
                        not = new List<string> { e.id, (string)e.by },
                    } : null;
                }
                case "fall":
                    return e.ragdoll == true ? new Noise { at = e.pos, far = 8, near = 2.6, loud = 0 } : null;
                case "carHit":
                    return new Noise {
                        at = (INoiseAt)e.at,
                        far = 16,
                        near = Js.Same(e.kind, "hit") ? 8 : 3,
                        loud = Js.Same(e.kind, "hit") ? 2 : 0,
                        not = new List<string> { (string)e.who },
                    };
                case "carThump":
                    return new Noise {
                        at = (INoiseAt)e.at,
                        far = 14,
                        near = 6,
                        loud = 1,
                        not = new List<string> { (string)e.who },
                    };
                case "carGlass":
                    return new Noise { at = e.p, far = 12, near = 6, loud = 1 };
                case "carCrash":
                    return e.at != null
                    && e.speed.Value > 2
                        ? new Noise { at = (INoiseAt)e.at, far = 24, near = 12, loud = 2 }
                        : null;
                case "crash":
                case "rammed":
                    return new Noise { at = e.pos, far = 26, near = 13, loud = 2 };
                case "spiked":
                    return new Noise { at = e.pos, far = 14, near = 6, loud = 1 };
                case "mess":
                    return new Noise { at = (INoiseAt)e.at, far = 16, near = 7, loud = 1 };
                case "carSkid":
                    return new Noise { at = (INoiseAt)e.at, far = 14, near = 4, loud = 1 };
                case "emsBoom":
                    return new Noise { at = (INoiseAt)e.at, far = 40, near = 24, loud = 3 };
                case "carHonk":
                {
                    var at = world.cars.Find(c => c.id == e.id)?.pos;
                    return at != null ? new Noise { at = at, far = 14, near = 5, loud = 1 } : null;
                }
                default:
                    return null;
            }
        }

        /// <summary>A steady number for each person and moment, so a crowd never jumps on one tick and never twice alike.</summary>
        internal static double Own(string who, double t)
        {
            var h = Js.Round(t * 30) + 7;
            for (int i = 0; i < who.Length; i++) h = Js.Ushr(Js.Imul(h, 31) + who.CodeAt(i), 0);
            return Js.Ushr(Js.Imul(h, 2654435761d), 8);
        }

        internal static readonly List<string> SUSPECT_IN = new List<string> {
            "in_car",
            "standing",
            "hands_up",
            "kneeling",
            "cuffed",
        };

        internal static readonly List<string> CIV_IN = new List<string> {
            "idle",
            "argue",
            "film",
            "handsUp",
            "cower",
            "kneel",
            "walk",
        };

        /// <summary>Everybody awake, on their own two feet or in a seat, and with nothing worse going on.</summary>
        internal static List<IJoltsRulesNear> Listeners(World world)
        {
            var @out = new List<IJoltsRulesNear>();
            new List<Driver> { world.driver, Js.Spread(world.extras) }.ForAll(
                (d, i) =>
                {
                    // (Between calls there is no suspect, only his empty place.)
                    if (world.opts.patrol == true) return;
                    // (In his own turn an extra swaps places with the main one; here nobody's turn it is.)
                    if (d.hp <= 0
                        || !SUSPECT_IN.Contains(d.state)
                        || d.ragdoll != null
                        || Js.Truthy(d.slump)
                        || d.loaded == true)
                        return;
                    if (d.gunOut
                        || d.knifeOut
                        || Js.Truthy(d.brawl)
                        || Js.Truthy(d.fight?.stage)
                        || d.walkBack
                        || Tells.WindingUp(d))
                        return;
                    if (d.stage?.move != null) return;
                    @out.Add(
                        new JoltsRulesNear {
                            who = Js.Truthy(i) ? $"extra{Js.Str(i)}" : "driver",
                            pos = d.pos,
                            suspect = true,
                        }
                    );
                }
            );
            foreach (var c in world.civilians)
            {
                if (c.hp <= 0
                    || !CIV_IN.Contains(c.state)
                    || c.fighter != null
                    || c.stage?.move != null
                    || world.bodies?[c.id] != null)
                    continue;
                if (world.driver.brawl == c.id) continue;
                @out.Add(new JoltsRulesNear { who = c.id, pos = c.pos });
            }
            foreach (var o in Others.OthersIn(world)) if (o.up && !o.who.Starts("officer:")) @out.Add(o);
            return @out;
        }

        internal static void Hear(World world, Noise n, List<IJoltsRulesNear> people)
        {
            var j = world.jolts;
            foreach (var p in people.Each())
            {
                var d = SharedMath.Dist2d(p.pos, new Vec3 { x = n.at.x, y = 0, z = n.at.z });
                // Right on top of it, it is them who did it.
                if (d > n.far || d < 0.9 || n.not?.Contains(p.who) == true) continue;
                var had = j.had[p.who];
                if (had != null && world.t < had.until && had.loud >= n.loud) continue;
                if (n.loud < 2
                    && !Raycast.LineOfSight(world, new Vec3(n.at) { y = 1.2 }, new Vec3(p.pos) { y = 1.3 }, true))
                    continue;
                var k = Own(p.who, world.t);
                var from = world.t + d / SOUND + 0.04 + k % 8 * 0.035;
                j.had[p.who] = new JoltsHad { until = from + AGAIN_S[(int)n.loud], loud = n.loud };
                j.look[p.who] = new JoltsLook {
                    x = n.at.x,
                    z = n.at.z,
                    from = from + 0.12,
                    until = from + LOOK_S[(int)n.loud] + k % 5 * 0.1,
                };
                if (d > n.near) continue;
                // Further off a shot is a start, not a dive.
                var loud = n.loud == 3 && d > n.near * 0.7 ? 2 : n.loud;
                var jump = JUMP[loud][(int)(k % JUMP[loud].Count)];
                var name = p.suspect == true ? SUSPECT[jump] ?? jump : jump;
                var body = StageRules.PersonOf(world, p.who) != null ? null : Others.OtherBody(world, p.who);
                // A passer-by who is already diving or running has that to do.
                var walker = Js.Exec(Js.Re(@"^walker:(\d+)$", ""), p.who);
                if (walker != null && world.walkers.At(Js.Num(walker.At(1)))?.react != null) continue;
                StageRules.ActBeat(world, p.who, new ActBeatB { @do = name });
                var beats = ((IStageBody)body ?? StageRules.PersonOf(world, p.who)?.stage)?.beats;
                if (beats != null) beats.Put(beats.Count - 1, new Doing(beats.FromEnd(1)) { from = from });
                if (!StageRules.FaceFresh(world, p.who) && StageRules.FacePassing(world, p.who) == null)
                    StageRules.FaceUntil(world, p.who, FACES[loud][(int)(k % FACES[loud].Count)], from + 1.3);
            }
        }

        /// <summary>How far (m) somebody can have moved between opening a door and the end of the tick.</summary>
        internal const double SINCE = 0.4;

        /// <summary>Whoever walked up to a door and opened it puts a hand to it: the one on the side it is held, not across themselves.</summary>
        internal static void Pushes(World world, JoltsOpened o)
        {
            var def = world.level.doors?.Find(x => x.id == o.id);
            var mid = DoorAt(world, o.id);
            if (def == null || mid == null) return;
            var suspects = new List<Driver> {
                world.driver,
                Js.Spread(world.extras),
            }.FlatMap(
                (d, i) => world.opts.patrol != true
                && new List<string> { "standing", "flee" }.Contains(d.state)
                && d.ragdoll == null
                && !Tells.WindingUp(d)
                    ? new List<IJoltsRulesNear> {
                        new JoltsRulesNear { who = Js.Truthy(i) ? $"extra{Js.Str(i)}" : "driver", pos = d.pos },
                    }
                    : new List<IJoltsRulesNear>()
            );
            var civs = world.civilians.FindAll(
                c => c.path.Count != 0
                && c.hp > 0
            ).ConvertAll(c => (ICivs)new Civs { who = c.id, pos = c.pos });
            // Crew with a patient or a stretcher in their hands put a shoulder to it instead.
            bool Full(string who)
            {
                var i = who.Starts("medic:") ? Js.Num(who.Slice(6)) : -1;
                return i >= 0 && (world.ems.medics[(int)i].busy == true || i == 1 && world.ems.grip);
            }
            // (An officer's own hands are another matter; he is in the list so nobody else gets his door.)
            var others = Others.OthersIn(world).FindAll(p => p.up);
            var at = new Vec3 { x = o.x, y = 0, z = o.z };
            IJoltsRulesNear by = null;
            foreach (var p in new List<ICivs>(suspects.ConvertAll(x1 => (ICivs)x1)) {
                Js.Spread(civs),
                Js.Spread(others.ConvertAll<ICivs>(x2 => x2)),
            })
                if (SharedMath.Dist2d(p.pos, at) < (by != null ? SharedMath.Dist2d(by.pos, at) : SINCE))
                    by = (IJoltsRulesNear)p;
            if (by == null || by.who.Starts("officer:") || Full(by.who)) return;
            var free = new XZ { x = 2 * mid.x - def.hinge.x, z = 2 * mid.z - def.hinge.z };
            var to = V8.Atan2(free.x - by.pos.x, free.z - by.pos.z) - V8.Atan2(mid.x - by.pos.x, mid.z - by.pos.z);
            StageRules.ActBeat(
                world,
                by.who,
                new ActBeatB { @do = "pushDoor", hand = V8.Sin(to) > 0 ? "left" : "right" }
            );
        }

        /// <summary>Once a tick, after everybody has moved and before anybody looks at anybody.</summary>
        public static void UpdateJolts(World world)
        {
            var j = world.jolts ??= new Jolts { at = 0, had = new Table<JoltsHad>(), look = new Table<JoltsLook>() };
            var events = world.events;
            var from = Math.Min(j.at, events.Count);
            j.at = events.Count;
            var opened = j.opened ?? new List<JoltsOpened>();
            j.opened = null;
            if (world.incident.real != null) return;
            foreach (var o in opened.Each()) Pushes(world, o);
            List<IJoltsRulesNear> people = null;
            for (double i = from; i < events.Count; i++)
            {
                var e = events[(int)i];
                var n = NoiseOf(world, e);
                // While somebody holds a take, only something really loud breaks it.
                // (A bang from nowhere, as some tests make them, is heard by nobody.)
                if (n?.at != null && (n.loud > 1 || !DialogueTakes.HoldStill(world)))
                    Hear(world, n, people ??= Listeners(world));
            }
            foreach (var (who, l) in j.look.Entries())
            {
                if (world.t >= l.until) j.look.Remove(who);
                else if (world.t >= l.from && StageRules.PersonOf(world, who) == null)
                {
                    var b = Others.OtherBody(world, who);
                    if (b != null) b.gaze = new XZ { x = l.x, z = l.z };
                }
            }
        }

        /// <summary>Where somebody is looking for a noise right now.</summary>
        public static XZ JoltLook(World world, string who)
        {
            var l = world.jolts?.look[who];
            return l != null && world.t >= l.from && world.t < l.until ? new XZ { x = l.x, z = l.z } : null;
        }
    }
}
