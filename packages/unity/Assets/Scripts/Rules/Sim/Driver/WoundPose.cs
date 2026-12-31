// From packages/sim/src/driver/woundPose.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DriverWoundPose
    {
        /// <summary>
        /// How a wound shows in the way someone stands and moves: a limp on the hit leg, a shot arm that
        /// hangs, a hunch with a hand pressed to a torso wound, a stagger with a hand to the head. These are
        /// offsets on top of whatever pose the person is in, read from the wound record (`d.wounds`), so
        /// both co-op players and the replay see the same thing. Nothing here rolls dice.
        /// </summary>
        /// <summary>Seconds someone staggers after a hit to the head.</summary>
        public const double STAGGER_S = 2.5;

        /// <summary>A torso wound slows how fast they can turn by this much.</summary>
        public const double HUNCH_TURN = 0.6;

        internal static double Sum(Driver d, double a, double b) => (d.wounds.At(a) ?? 0) + (d.wounds.At(b) ?? 0);

        public static bool LegHurt(Driver d, string side) => (side == "L" ? Sum(d, 7, 8) : Sum(d, 9, 10)) > 0;

        public static bool ArmHurt(Driver d, string side) => (side == "L" ? Sum(d, 3, 4) : Sum(d, 5, 6)) > 0;

        public static bool TorsoHurt(Driver d) => Sum(d, 1, 2) > 0;

        /// <summary>Both hits on one leg: that leg cannot carry them.</summary>
        public static bool LegGone(Driver d, double hitDamage) =>
            Sum(d, 7, 8) >= hitDamage * 2
            || Sum(d, 9, 10) >= hitDamage * 2;

        /// <summary>States where the body is upright and its arms are its own to move.</summary>
        internal static readonly JsSet<string> UPRIGHT = new JsSet<string>(new List<string> {
            "standing",
            "holding",
            "hands_up",
            "flee",
            "armed",
            "reaching",
        });

        /// <summary>The legs they limp on: shot ones while they bleed, and (`sore`) the one they turned up with.</summary>
        public static string LimpOf(Driver d, bool sore = true)
        {
            bool On(string side) => d.bleed > 0 && LegHurt(d, side) || sore && d.sore?.Contains(side) == true;
            return (On("L") ? "L" : "") + (On("R") ? "R" : "");
        }

        /// <summary>Adds the wound offsets to `out` (a pose, 16 angles). `running` is the stride phase when on the move.</summary>
        public static void WoundPose(Driver d, List<double> @out, double t, double? running)
        {
            if (d.hp <= 0) return;
            var upright = UPRIGHT.Has(d.state);
            if (upright) Gait.LimpPose(@out, LimpOf(d, Gait.OnFeet(@out)), running);
            if (d.bleed <= 0) return;
            if (!upright) return;
            var armed = d.gunOut || d.knifeOut;
            // A shot arm hangs, whatever the rest of the body is doing. The gun hand keeps its job while it
            // still holds a weapon.
            var hangL = ArmHurt(d, "L");
            var hangR = ArmHurt(d, "R") && !armed;
            if (hangL) Gait.HangArm(@out, "L");
            if (hangR) Gait.HangArm(@out, "R");
            if (TorsoHurt(d))
            {
                // Hunched over, a free hand pressed to the wound.
                @out.Put(2, (@out.At(2) ?? 0) + 0.3);
                @out.Put(4, (@out.At(4) ?? 0) + 0.12);
                if (!hangL)
                {
                    @out.Put(6, -0.55);
                    @out.Put(7, -0.4);
                    @out.Put(8, -1.7);
                }
                else if (!hangR && !armed)
                {
                    @out.Put(9, -0.55);
                    @out.Put(10, 0.4);
                    @out.Put(11, -1.7);
                }
            }
            var stagger = d.staggerUntil - t;
            if (stagger > 0)
            {
                // A graze to the head: they reel, a hand goes up to it.
                var k = Math.Min(1, stagger / 0.5);
                @out.Put(2, (@out.At(2) ?? 0) + V8.Sin(t * 7) * 0.16 * k);
                @out.Put(3, (@out.At(3) ?? 0) + V8.Sin(t * 4.3) * 0.2 * k);
                @out.Put(4, (@out.At(4) ?? 0) + 0.2 * k);
                if (!hangL && !TorsoHurt(d))
                {
                    @out.Put(6, -2.5 * k + (@out.At(6) ?? 0) * (1 - k));
                    @out.Put(7, 0.35 * k + (@out.At(7) ?? 0) * (1 - k));
                    @out.Put(8, -2.1 * k + (@out.At(8) ?? 0) * (1 - k));
                }
                else if (!hangR && !armed)
                {
                    @out.Put(9, -2.5 * k + (@out.At(9) ?? 0) * (1 - k));
                    @out.Put(10, -0.35 * k + (@out.At(10) ?? 0) * (1 - k));
                    @out.Put(11, -2.1 * k + (@out.At(11) ?? 0) * (1 - k));
                }
            }
        }
    }
}
