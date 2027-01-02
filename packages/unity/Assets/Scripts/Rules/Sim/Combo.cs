// Written in C#, not in the old game. Goes with Scuffle.cs: off when the game is started with `--old-cuffs`.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public sealed partial class OfficerFists
    {
        /// <summary>Which punch of a run this is (1 jab, 2 cross, 3 haymaker), when the last one was over, and what it is called.</summary>
        public double? combo;
        public double? comboAt;
        public string blow;
    }

    /// <summary>
    /// The officer's bare hands, one after the other: a quick jab with the left, a straight right behind it, and if he keeps at it a
    /// haymaker from the next county, slow to come and hard to get up from. A miss or a pause starts again at the jab.
    /// </summary>
    public static class Combo
    {
        /// <summary>From one punch to the next (s): any longer and it is a new run.</summary>
        internal const double CHAIN = 0.9;

        static Punch Of(double windup, double low, double high, double knockDown, double recover, double reach, double stagger) => new Punch
        {
            windup = windup, reach = reach, cone = Fists.PUNCH.cone, damage = new List<double> { low, high }, stagger = stagger,
            knockDown = knockDown, recover = recover, missRecover = Fists.PUNCH.missRecover,
        };

        public static readonly Table<Punch> BLOWS = new Table<Punch>
        {
            ["jab"] = Of(0.13, 6, 10, 0.05, 0.14, 1.25, 0.55),
            ["cross"] = Of(0.2, 12, 18, 0.25, 0.2, 1.25, 0.8),
            // He steps into it: the two before it have pushed the man back.
            ["haymaker"] = Of(0.42, 20, 28, 0.7, 0.55, 1.75, 0.9),
        };

        /// <summary>The numbers of a punch by its name; no name is the old hook.</summary>
        public static Punch Like(string blow) => (blow == null ? null : BLOWS[blow]) ?? Fists.PUNCH;

        /// <summary>A haymaker puts a man down even when he saw it coming, only not as often.</summary>
        internal static bool Fresh(World world, string blow) => blow == "haymaker" && world.rng.Next() < 0.35;

        /// <summary>How far it sends somebody back (m). It is all done in one tick, so a body that falls with it flies off at that speed.</summary>
        internal static double Push(string blow) => blow == "jab" ? 0.12 : blow == "cross" ? 0.25 : blow == "haymaker" ? 0.3 : 0.4;

        /// <summary>How hard it looks: what it does to a head (1 the old hook).</summary>
        public static double Weight(string blow) => blow == "jab" ? 0.6 : blow == "haymaker" ? 1.5 : 1;

        /// <summary>A new punch begins. `hand`: the one the dice gave him, which only the haymaker follows.</summary>
        internal static void Next(World world, OfficerFists f, string hand)
        {
            f.hand = hand;
            f.blow = null;
            // With a chair in his hands there is only one way to do it.
            if (!Scuffle.On || Horde.Carried(world) != null) return;
            f.combo = f.combo > 0 && f.combo < 3 && world.t - f.comboAt < CHAIN ? f.combo + 1 : 1;
            f.blow = f.combo == 1 ? "jab" : f.combo == 2 ? "cross" : "haymaker";
            if (f.combo < 3) f.hand = f.combo == 1 ? "L" : "R";
        }

        internal static void Done(World world, OfficerFists f, bool hit)
        {
            if (!Scuffle.On) return;
            f.comboAt = world.t;
            if (!hit) f.combo = 0;
        }
    }
}
