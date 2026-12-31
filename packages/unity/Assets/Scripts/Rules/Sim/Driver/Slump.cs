// From packages/sim/src/driver/slump.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DriverSlump
    {
        /// <summary>What a man brought round by Narcan says, on a call with no conversation of its own for it.</summary>
        internal static readonly List<string> REVIVED = new List<string> {
            "*gasps* What... what the hell?! What did you do to me?",
            "*gasps* Whoa. Whoa. Where am I? Why's my head... ugh.",
            "*gasps* Who... I was fine! I was fine, man!",
        };

        /// <summary>He comes to, and is a suspect again. After an overdose that is all at once, sick and scared.</summary>
        public static void ComeTo(World world)
        {
            var d = world.driver;
            var od = d.slump == "overdose";
            d.slump = null;
            d.exitAt = world.t + (od ? world.rng.Range(5, 9) : world.rng.Range(3, 6));
            if (!od) return;
            d.reviveAt = 0;
            d.mood.panic = Math.Min(100, d.mood.panic + 30);
            world.events.Add(new SimEvent { t = world.t, type = "revived" });
        }

        /// <summary>First aid, with whatever the officer says while giving it. An ambulance is asked for as well.</summary>
        public static void GiveAid(World world, string said = null)
        {
            var d = world.driver;
            var left = Js.Round(Bleed.AidSecondsLeft(d));
            d.aided = true;
            d.bleed *= Bleed.AID_BLEED;
            world.events.Add(new SimEvent { t = world.t, type = "aid", left = left > 0 ? left : (double?)null });
            // Narcan works in a few minutes in life; a few seconds here.
            if (d.slump == "overdose") d.reviveAt = world.t + world.rng.Range(4, 7);
            if (Js.Truthy(said)) MissionRules.OfficerSay(world, said);
            if (world.ems == null) Ems.RequestEms(world);
        }

        /// <summary>
        /// A driver slumped at the wheel. An overdose never wakes (he needs first aid and E.M.S.; left alone
        /// he gets worse). A drunk or startled driver comes to when the officer reaches the door or speaks,
        /// unless the call has a conversation that wakes him (`{ "do": "wake" }`).
        /// </summary>
        public static void Slumped(World world)
        {
            var d = world.driver;
            if (d.slump == "overdose")
            {
                if (d.aided || EmsPatient.EmsCared(world))
                {
                    if (d.reviveAt <= 0 || world.t < d.reviveAt) return;
                    ComeTo(world);
                    DriverActions.DriverSay(world, world.rng.Pick(REVIVED), true);
                }
                else if (d.hp > 0)
                {
                    d.hp -= Types.DT * 0.25;
                    if (d.hp <= 0 && !d.bledOut)
                    {
                        d.bledOut = true;
                        world.events.Add(new SimEvent { t = world.t, type = "bledOut" });
                    }
                }
                return;
            }
            // His own conversation wakes him, once it starts. An order shouted from the road can do it sooner.
            var s = world.scene;
            if (SceneRules.SceneHeld(world) || s != null && !s.free && s.done.Count == 0) return;
            var atDoor = SharedMath.Dist2d(world.officer.pos, Points.PointAt(world, "driverDoor") ?? d.pos) < 2.2;
            if (!atDoor && world.t - d.lastCmd > 3) return;
            var was = d.slump;
            ComeTo(world);
            DriverActions.DriverSay(world, DriverLines.FreshLine(world, was == "drunk" ? "agit" : "stall"), true);
        }
    }
}
