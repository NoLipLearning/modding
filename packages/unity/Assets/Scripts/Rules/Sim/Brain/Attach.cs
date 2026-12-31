// From packages/sim/src/brain/attach.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Listener
    {
        public Brain brain;
        public Vec3 pos;
    }

    public static class BrainAttach
    {
        /// <summary>The brain for a suspect or driver, agreeing with the personality and temper they just rolled.</summary>
        public static Brain DriverBrain(World world, Driver d, string personId)
        {
            return BrainTraits.MakeBrain(
                world.seed,
                personId,
                BrainHints.DriverHint(d.personality?.id, d.temper.start)
            );
        }

        /// <summary>How far a gunshot, a taser crack, a spray or an order carries (metres).</summary>
        internal static readonly Table<double?> HEARD = new Table<double?> {
            ["shot"] = 45,
            ["taser"] = 18,
            ["spray"] = 12,
            ["ordered"] = 8,
            ["punch"] = 14,
            ["aid"] = 10,
        };

        /// <summary>Everyone in the world who has a brain and a place, in a fixed order.</summary>
        internal static List<Listener> Listeners(World world)
        {
            var @out = new List<Listener>();
            void Add(Brain b, Vec3 pos)
            {
                if (b != null) @out.Add(new Listener { brain = b, pos = pos });
            }
            // Patrol keeps a placeholder suspect hidden under the map: not a person.
            if (world.opts.patrol != true) Add(world.driver.brain, world.driver.pos);
            foreach (var x in world.extras.Each()) Add(x.brain, x.pos);
            foreach (var c in world.civilians.Each()) if (c.state != "gone") Add(c.brain, c.pos);
            foreach (var w in world.walkers.Each()) Add(w.brain, w.pos);
            foreach (var o in world.officers.Each()) if (o.ai != null) Add(o.brain, o.pos);
            if (world.k9 != null) Add(world.k9.brain, world.k9.dog.pos);
            return @out;
        }

        /// <summary>
        /// Lets everyone nearby note what just happened, from the events the sim already records (a shot, a
        /// taser, spray, an order shouted). Changes nothing but their own memory: no behavior reads it yet.
        /// Cheap on a quiet tick: it only looks at events it has not seen.
        /// </summary>
        public static void FeedBrains(World world)
        {
            var from = world.brainAt ?? 0;
            var events = world.events;
            if (from >= events.Count) return;
            world.brainAt = events.Count;
            List<Listener> people = null;
            for (double i = from; i < events.Count; i++)
            {
                var e = events[(int)i];
                Vec3 at = null;
                string kind = null;
                string who = null;
                if (e.type == "shot")
                {
                    kind = "shot";
                    at = (Vec3)e.from;
                    who = (string)e.by;
                }
                else if (e.type == "taser")
                {
                    kind = "taser";
                    at = (Vec3)e.a;
                    who = "officer";
                }
                else if (e.type == "spray")
                {
                    kind = "spray";
                    at = (Vec3)e.a;
                    who = "officer";
                }
                else if (e.type == "cmd")
                {
                    kind = "ordered";
                    at = world.officers.At(0)?.pos;
                    who = "officer";
                }
                else if (e.type == "punch" && e.phase == "land" && Js.Same(e.by, "officer"))
                {
                    // Someone saw the officer hit somebody. The punch has no spot of its own: it is where they stand.
                    kind = "punch";
                    at = world.officers.At(e.oi ?? 0)?.pos;
                    who = "officer";
                }
                else if (e.type == "aid" || e.type == "revived" || e.type == "emsTreat" && e.outcome != "dead")
                {
                    // The officer helped someone (first aid, Narcan, a medic's hand): people close by think better of them.
                    kind = "aid";
                    at = world.officers.At(0)?.pos;
                    who = "officer";
                }
                else if (e.type == "punch" && e.phase == "land" && !Js.Same(e.by, "officer") || e.type == "brawlHit")
                {
                    // A fistfight between others (a rioter, the suspect, a bar brawl): bystanders turn to look.
                    var civ = world.civilians.Find(c => c.id == (e.type == "brawlHit" ? (string)e.by : (string)e.from));
                    var spot = civ?.pos ?? (e.type == "punch" && !Js.Truthy(e.from) ? world.driver.pos : null);
                    if (spot != null) BrainLife.NoticeFight(world, spot);
                    continue;
                }
                else if (e.type == "tased")
                {
                    if (world.driver.brain != null) BrainMemory.Noticed(world.driver.brain, "tased", e.t, "officer");
                    continue;
                }
                if (!Js.Truthy(kind) || at == null) continue;
                people ??= Listeners(world);
                var reach = HEARD[kind];
                foreach (var p in people.Each())
                    if (SharedMath.Dist2d(p.pos, at) <= reach.Value) BrainMemory.Noticed(p.brain, kind, e.t, who);
            }
        }
    }
}
