// From packages/sim/src/longGunPeople.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LongGunRadio
    {
        public string warranted;
        public string unwarranted;
    }

    public static class LongGunPeople
    {
        /// <summary>
        /// People react to a long gun (plan 08, step L6). The first time one is up within sight of the
        /// suspect, the call changes: on a call that didn't warrant one, calm people get nervous, nervous
        /// people panic (and may run or freeze), angry people get angrier, and a bystander says so. On a
        /// call that did (a reported gun, a barricade), people react less and lean towards giving up.
        /// Dispatch has a line either way. All of it once per call, and the review writes it down.
        /// </summary>
        /// <summary>How close the suspect must be to notice a long gun (metres).</summary>
        public const double SEES_LONG_GUN_M = 15;

        internal static readonly Table<List<string>> SUSPECT_UNWARRANTED = new Table<List<string>> {
            ["calm"] = new List<string> {
                "Whoa. Is that a rifle? For this?",
                "Okay, that is a lot of gun for a Tuesday.",
            },
            ["nervous"] = new List<string> {
                "Oh no. Oh no no no. Why is it so big?",
                "Please! I did not do anything rifle-sized!",
            },
            ["hostile"] = new List<string> { "Oh, you brought the big one? Come on then!", "That's how it is? Fine!" },
            ["drunk"] = new List<string> {
                "Is that... a leaf blower? Officer, is that a leaf blower?",
                "Big gun! Big gun! Everybody look at his big gun!",
            },
        };

        internal static readonly List<string> SUSPECT_WARRANTED = new List<string> {
            "Okay! Okay! I see it! I see it!",
            "Alright, you win. You win.",
        };

        internal static readonly List<string> BYSTANDER = new List<string> {
            "Is that a rifle? At this?",
            "I am filming this. That is so much gun.",
            "Somebody call the news. Actually, I am the news now.",
        };

        /// <summary>Dispatch's lines when a long gun comes out of the trunk on a call.</summary>
        public static readonly LongGunRadio LONG_GUN_RADIO = new LongGunRadio {
            warranted = "Copy, long gun deployed. Units are advised.",
            unwarranted = "Unit 12, be advised this call is not flagged for long guns. The paperwork is.",
        };

        public static void UpdateLongGunPeople(World world)
        {
            if (world.opts.patrol == true || world.longGunSeen == true) return;
            var o = world.officers.Find(x => x.alive && x.weapon == 4 && x.longGun != null);
            if (o == null) return;
            var d = world.driver;
            if (d.state == "in_car" || d.state == "down" || d.state == "cuffed" || d.escaped) return;
            if (V8.Hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z) > SEES_LONG_GUN_M) return;
            if (!Raycast.LineOfSight(world, Player.EyeOf(o), Raycast.Above(world, d.pos, 1.4))) return;
            world.longGunSeen = true;
            // Whoever called about the drones is glad to see it.
            if (world.swarm != null) return;
            var warranted = world.incident.longGun == "warranted";
            var gun = o.longGun.id;
            var k = d.temper.kind;
            if (warranted)
            {
                // A real threat: the big gun settles it sooner.
                DriverMood.Bump(world, "fear", 20);
                DriverMood.Bump(world, "anger", -10);
                DriverActions.DriverSay(world, world.rng.Pick(SUSPECT_WARRANTED), true);
            }
            else
            {
                if (k == "hostile") DriverMood.Bump(world, "anger", 30);
                else if (k == "drunk") DriverMood.Bump(world, "anger", 15);
                else DriverMood.Bump(world, "panic", k == "nervous" ? 40 : 35);
                var lines = SUSPECT_UNWARRANTED[k] ?? SUSPECT_UNWARRANTED["calm"];
                DriverActions.DriverSay(
                    world,
                    world.rng.Pick(lines).Replace1("rifle", LongGuns.LONG_GUN_NAME[gun]),
                    true
                );
                var c = world.civilians.FindAll(
                    x => CiviliansAi.CivActive(x)
                    && V8.Hypot(x.pos.x - o.pos.x, x.pos.z - o.pos.z) < 25
                ).SortJs(
                    (a, b) => V8.Hypot(a.pos.x - o.pos.x, a.pos.z - o.pos.z) - V8.Hypot(
                        b.pos.x - o.pos.x,
                        b.pos.z - o.pos.z
                    )
                ).At(0);
                if (c != null)
                    CiviliansAi.CivSay(
                        world,
                        c,
                        world.rng.Pick(BYSTANDER).Replace1("rifle", LongGuns.LONG_GUN_NAME[gun]),
                        true
                    );
            }
            world.events.Add(new SimEvent { t = world.t, type = "longGunSeen", gun = gun, warranted = warranted });
        }

        /// <summary>Dispatch's word when a long gun comes out of the trunk during a call.</summary>
        public static void LongGunRadio(World world)
        {
            if (world.opts.patrol == true || world.longGunRadioed == true) return;
            world.longGunRadioed = true;
            MissionRules.Radio(
                world,
                world.incident.longGun == "warranted" ? LONG_GUN_RADIO.warranted : LONG_GUN_RADIO.unwarranted
            );
        }
    }
}
