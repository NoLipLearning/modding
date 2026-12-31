// From packages/sim/src/crew.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Crew
    {
        /// <summary>The first stranger, and people who sneak off, come with this many officers.</summary>
        public double from;
        /// <summary>Officers have to be there from the start for a stranger to come with them (s).</summary>
        public double start;
        public double reach;
        /// <summary>How long after the fight is over the first one tries, and the wait between two tries (s).</summary>
        public double first;
        public double every;
        /// <summary>Close enough to an officer to be stopped, once he has gone `off` from his spot (m).</summary>
        public double stop;
        public double off;
        /// <summary>Nobody sneaks off before an officer is in the room (m).</summary>
        public double near;
        /// <summary>He stands there caught at least this long (s), and his answer is not kept back longer than `wait`.</summary>
        public double caught;
        public double wait;
        /// <summary>The suspect gets ideas once no officer has been within `mind` metres of him for this long (s).</summary>
        public double alone;
        public double mind;
    }

    public sealed partial class CrewRulesCrew
    {
        /// <summary>The next one tries at this time (-1: the fight is still on).</summary>
        public double next;
        /// <summary>How many times each of them has been stopped.</summary>
        public Table<double?> tries;
        /// <summary>Whose turn it is in the list.</summary>
        public double turn;
        public CrewNow now;
        /// <summary>When somebody was last near the suspect (on two officers or more).</summary>
        public double? watched;
        /// <summary>Waiting for a gap in the talk to be said.</summary>
        public CrewSay say;
    }

    public sealed partial class CrewNow
    {
        public string who;
        public Vec3 from;
        public double? caught;
    }

    public sealed partial class CrewSay
    {
        public string who;
        public string text;
        public double until;
    }

    public sealed partial class Find
    {
        public string id;
        public string piece;
        public string label;
        public string text;
        /// <summary>Only looked at: it stays where it is.</summary>
        public bool? stays;
        /// <summary>For something wide: how near its middle is near enough (m).</summary>
        public double? reach;
    }

    public static class CrewRules
    {
        /// <summary>
        /// Something for a third and a fourth officer to do (`crew` in an incident file, docs/scenes.md): a scene can
        /// keep two of them busy talking. The others look the floor over, and what they pick up gives the ones talking
        /// something new to say; and somebody has to mind the door, because people walk off with things. Alone, one
        /// officer can do the looking too; nobody sneaks out on fewer than three (Eric, Dec 26: always playable solo).
        /// </summary>
        public static readonly Crew CREW = new Crew {
            from = 3,
            start = 5,
            reach = 1.5,
            first = 14,
            every = 17,
            stop = 1.6,
            off = 1.2,
            near = 9,
            caught = 2.2,
            wait = 14,
            alone = 25,
            mind = 9,
        };

        /// <summary>Players on this call, there or dropped out for a moment.</summary>
        public static double CrewSize(World w) => w.officers.FindAll(o => o.ai == null).Count;

        /// <summary>Players who can stand in a doorway right now.</summary>
        public static List<Officer> OnDuty(World w) =>
            w.officers.FindAll(o => o.ai == null && o.away != true && o.alive);

        internal static Civilian Civ(World w, string id) => w.civilians.Find(c => c.id == id);

        /// <summary>One stranger who is sure to walk in for every officer past the second.</summary>
        public static void BringStrangers(World world)
        {
            var list = world.incident.crew?.strangers ?? new List<string>();
            if (world.t > CREW.start || world.opts.patrol == true || world.horde != null) return;
            list.Slice(0, Math.Max(0, CrewSize(world) - CREW.from + 1)).ForAll(
                (want, k) =>
                {
                    bool Chosen(string id) => list.Contains(id);
                    var defs = world.incident.civilians ?? new List<CivilianDef>();
                    if (want != "any")
                    {
                        if (Civ(world, want) == null) CiviliansAi.ArriveLate(world, defs.Find(d => d.id == want));
                        return;
                    }
                    // Any of the walk-ons: the same one however often this is asked, unless he is here already.
                    if (world.strangers?.Contains(k) == true) return;
                    var pool = defs.FindAll(
                        d => d.chance != null
                        && !Chosen(d.id)
                        && !Js.Truthy(d.twist)
                        && Civ(world, d.id) == null
                    );
                    if (pool.Count == 0) return;
                    world.strangers = new List<double>(world.strangers ?? new List<double>()) { k };
                    CiviliansAi.ArriveLate(
                        world,
                        pool[(int)(Modifiers.HashSeed($"stranger:{Js.Str(world.seed)}:{Js.Str(k)}") % pool.Count)]
                    );
                }
            );
        }

        /// <summary>What the officer could pick up here.</summary>
        public static Find FindHere(World w)
        {
            if (!w.officer.alive || Js.Truthy(w.driver.brawl) || w.mission.ended) return null;
            return w.incident.crew?.finds?.Find(
                f =>
                {
                    var at = StageRules.PlaceOf(w, f.piece);
                    var there = !w.mission.flags.Contains(f.id)
                    && w.pieces?[f.piece]?.set != "gone";
                    return at != null
                    && there
                    && SharedMath.Dist2d(at, w.officer.pos) < (f.reach ?? CREW.reach);
                }
            );
        }

        public static bool TakeFind(World world)
        {
            var f = FindHere(world);
            if (f == null) return false;
            if (f.stays != true) StageRules.RunAct(world, new Act { piece = f.piece, set = "gone" });
            MissionRules.RaiseFlag(world, f.id);
            world.events.Add(new SimEvent { t = world.t, type = "found", id = f.id, text = f.text });
            return true;
        }

        internal static bool Idle(Civilian c) =>
            c != null
            && new List<string> { "idle", "argue", "film" }.Contains(c.state)
            && !c.scared
            && c.fighter == null
            && c.hp > 0;

        /// <summary>People who would like to be gone, one at a time, with something that isn't theirs.</summary>
        public static void UpdateCrew(World world)
        {
            if (Js.Truthy(world.incident.crew?.until) && CrewSize(world) > 1 && world.horde == null)
            {
                var c = world.crew ??= new CrewRulesCrew { next = -1, tries = new Table<double?>(), turn = 0 };
                var near = OnDuty(world).Exists(o => SharedMath.Dist2d(o.pos, world.driver.pos) < CREW.mind);
                if (near || Js.Truthy(world.driver.brawl)) c.watched = world.t;
            }
            var sneaks = world.incident.crew?.sneaks;
            if (!Js.Truthy(sneaks?.Count) || world.horde != null) return;
            var c1 = world.crew ??= new CrewRulesCrew { next = -1, tries = new Table<double?>(), turn = 0 };
            if (c1.say != null && (world.t > c1.say.until || SceneRules.Remark(world, c1.say.who, c1.say.text)))
                c1.say = null;
            if (world.mission.ended) return;
            if (Js.Truthy(world.driver.brawl) || CrewSize(world) < CREW.from) return;
            var due = sneaks.FindAll(s => !Js.Truthy(s.after) || world.mission.flags.Contains(s.after));
            if (due.Count == 0) return;
            if (c1.next < 0)
            {
                var inside = due.Exists(
                    arg =>
                    {
                        var p = Civ(world, arg.who);
                        return p != null
                        && OnDuty(world).Exists(o => SharedMath.Dist2d(o.pos, p.pos) < CREW.near);
                    }
                );
                if (!inside) return;
                c1.next = world.t + CREW.first;
            }
            if (c1.now != null)
            {
                Follow(world, c1, c1.now);
                return;
            }
            if (world.t < c1.next) return;
            for (int i = 0; i < sneaks.Count; i++)
            {
                var s = sneaks[(int)((c1.turn + i) % sneaks.Count)];
                var p = Civ(world, s.who);
                if (!due.Contains(s) || !Idle(p) || (c1.tries[s.who] ?? 0) >= s.caught.Count) continue;
                // Not under the nose of somebody who is standing right there.
                if (OnDuty(world).Exists(o => SharedMath.Dist2d(o.pos, p.pos) < CREW.stop + 0.4)) continue;
                var from = new Vec3(p.pos);
                if (!CiviliansAi.Stroll(world, p, null)) continue;
                c1.turn += i + 1;
                c1.now = new CrewNow { who = s.who, from = from };
                MissionRules.RaiseFlag(world, "sneaking");
                return;
            }
        }

        internal static void Follow(World world, CrewRulesCrew c, CrewNow now)
        {
            var def = world.incident.crew.sneaks.Find(s => s.who == now.who);
            var p = Civ(world, now.who);
            void Over()
            {
                c.now = null;
                c.next = world.t + CREW.every;
            }
            if (now.caught != null)
            {
                // He has said his piece, and back he goes.
                if (world.t < now.caught.Value + CREW.caught || c.say != null) return;
                if (Idle(p)) CiviliansAi.Stroll(world, p, now.from);
                Over();
                return;
            }
            if (p.left != null || p.state == "gone")
            {
                MissionRules.RaiseFlag(world, "gotAway");
                if (def.gone != null) c.say = new CrewSay(def.gone) { until = world.t + CREW.wait * 2 };
                Over();
                return;
            }
            var met = OnDuty(world).Exists(o => SharedMath.Dist2d(o.pos, p.pos) < CREW.stop);
            var told = p.state == "handsUp" || p.state == "kneel";
            if (told || p.state == "walk" && met && SharedMath.Dist2d(p.pos, now.from) > CREW.off)
            {
                var n = c.tries[now.who] ?? 0;
                c.tries[now.who] = n + 1;
                CiviliansAi.HoldUp(world, p);
                now.caught = world.t;
                c.say = new CrewSay { who = now.who, text = def.caught[(int)n], until = world.t + CREW.wait };
                MissionRules.RaiseFlag(world, "caughtOne");
                return;
            }
            // Frightened, knocked down or sent somewhere else: that was that.
            if (p.state != "walk" || p.goal != "leave") Over();
        }
    }
}
