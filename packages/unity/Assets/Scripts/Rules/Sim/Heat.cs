// From packages/sim/src/heat.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Heat2
    {
        public double round;
        public double kill;
        public double earshot;
        public double perHeat;
        public double maxChance;
        /// <summary>Off (Eric, Dec 8: rampage backlash was too much). Raise to bring bystanders stepping in back.</summary>
        public double maxInterveners;
        public List<double> fetch;
        /// <summary>Chance an intervener goes for a weapon instead of rushing in (higher where there's one about).</summary>
        public double fetchChance;
    }

    public sealed partial class HeatState
    {
        public double n;
        public double interveners;
        /// <summary>Fist hits that landed on the officer (the first two cannot drop him).</summary>
        public double landed;
        /// <summary>Heat level the bystanders last rolled at.</summary>
        public double rolled;
        /// <summary>A bystander gone to fetch a weapon: who, and when he comes back.</summary>
        public HeatStateFetching fetching;
    }

    public sealed partial class HeatStateFetching
    {
        public string id;
        public double at;
        public string weapon;
    }

    public static class Heat
    {
        /// <summary>
        /// Plan 13 step 8: a rampage runs hot. Bad shooting where people can see or hear it raises the
        /// call's heat; scared bystanders then sometimes stop running and step in, with fists or (rarer)
        /// something they went and got. Justified shootings add nothing.
        /// </summary>
        public static readonly Heat2 HEAT = new Heat2 {
            round = 1,
            kill = 2,
            earshot = 30,
            perHeat = 0.08,
            maxChance = 0.5,
            maxInterveners = 0,
            fetch = new List<double> { 8, 15 },
            fetchChance = 0.2,
        };

        internal static HeatState HeatOf(World w) =>
            w.heat ??= new HeatState { n = 0, interveners = 0, landed = 0, rolled = 0 };

        /// <summary>Someone can see or hear it: a civilian on scene within earshot.</summary>
        internal static bool Witnessed(World w) =>
            w.civilians.Exists(
                c => c.state != "gone"
                && c.state != "down"
                && SharedMath.Dist2d(c.pos, w.officer.pos) < HEAT.earshot
            );

        /// <summary>After the tick's shots are in: add heat and maybe turn a bystander.</summary>
        public static void UpdateHeat(World world)
        {
            if (world.horde != null || world.civilians.Count == 0) return;
            var h = HeatOf(world);
            var now = world.events.FindAll(e => e.t >= world.t - Types.DT / 2);
            double add = 0;
            foreach (var e in now.Each())
            {
                if (e.type == "shot" && Js.Same(e.by, "officer") && e.justified != true) add += HEAT.round;
                if (e.type == "down" && e.dead == true && UnjustifiedKill(world, e.si ?? 0)) add += HEAT.kill;
            }
            if (Js.Truthy(add) && Witnessed(world))
            {
                h.n += add;
                world.events.Add(new SimEvent { t = world.t, type = "heat", n = h.n });
            }
            if (h.n > h.rolled)
            {
                h.rolled = h.n;
                RollInterveners(world, h);
            }
            // Back with what he fetched.
            if (h.fetching != null && world.t >= h.fetching.at)
            {
                var c = world.civilians.Find(x => x.id == h.fetching.id);
                var weapon = h.fetching.weapon;
                h.fetching = null;
                if (c != null && c.state != "down")
                {
                    var exit = world.incident.civilians?.Find(d => d.id == c.id)?.exit;
                    var p = Js.Truthy(exit) ? Points.PointAt(world, exit) : null;
                    if (p != null) c.pos = new Vec3(p);
                    c.state = "idle";
                    MakeFighter(world, c, weapon);
                    CiviliansAi.CivSay(
                        world,
                        c,
                        weapon == "pistol" ? "I'm armed too, psycho!" : "Drop it, you maniac!",
                        true
                    );
                    world.events.Add(
                        new SimEvent { t = world.t, type = "intervene", id = c.id, weapon = weapon, phase = "back" }
                    );
                }
            }
            foreach (var c in world.civilians.Each())
            {
                if (c.fighter == null || c.state == "down" || c.state == "gone") continue;
                c.fighter.slot = true;
                Horde.TickFighter(world, c);
            }
        }

        /// <summary>The last officer shot on that suspect was not justified.</summary>
        internal static bool UnjustifiedKill(World world, double si)
        {
            for (int i = world.events.Count - 1; i >= 0; i--)
            {
                var e = world.events[i];
                if (e.type == "shot" && Js.Same(e.by, "officer") && (e.si ?? 0) == si) return e.justified != true;
            }
            return false;
        }

        internal static void RollInterveners(World world, HeatState h)
        {
            var chance = Math.Min(HEAT.maxChance, HEAT.perHeat * h.n);
            var active = world.civilians.Exists(c => c.fighter != null && c.state != "down") || h.fetching != null;
            if (active || h.interveners >= HEAT.maxInterveners) return;
            foreach (var c in world.civilians.Each())
            {
                if (!c.scared || c.fighter != null || c.state == "down" || c.state == "gone") continue;
                if (world.rng.Next() >= chance) continue;
                h.interveners++;
                var shop = new List<string> {
                    "gasStation",
                    "store",
                    "bar",
                    "diner",
                }.Contains(world.incident.site.kind);
                if (world.rng.Next() < HEAT.fetchChance * (shop ? 2 : 1))
                {
                    var weapon = world.rng.Next() < 0.5 ? "pistol" : "knife";
                    h.fetching = new HeatStateFetching {
                        id = c.id,
                        at = world.t + world.rng.Range(HEAT.fetch[0], HEAT.fetch[1]),
                        weapon = weapon,
                    };
                    CiviliansAi.CivSay(world, c, "That's it! I'm getting my piece!", true);
                    // Off scene to get it (back at his exit point later).
                    c.state = "gone";
                    world.events.Add(
                        new SimEvent { t = world.t, type = "intervene", id = c.id, weapon = weapon, phase = "fetch" }
                    );
                }
                else
                {
                    MakeFighter(world, c, "fist");
                    CiviliansAi.CivSay(
                        world,
                        c,
                        world.rng.Pick(
                            new List<string> { "Somebody stop him!", "I'm not gonna stand here and watch!", "Get him!" }
                        ),
                        true
                    );
                    world.events.Add(
                        new SimEvent { t = world.t, type = "intervene", id = c.id, weapon = "fist", phase = "rush" }
                    );
                }
                return;
            }
        }

        public static void MakeFighter(World world, Civilian c, string weapon)
        {
            c.fighter = new Fighter {
                weapon = weapon,
                slot = true,
                windAt = -1,
                hand = "R",
                from = new XZ { x = 0, z = 0 },
                cd = world.rng.Range(0.5, 1.2),
                follow = 0,
                missed = false,
                strafe = world.rng.Next() < 0.5 ? 1 : -1,
                strafeAt = 0,
                downAt = -1,
                pathAt = 0,
            };
        }
    }
}
