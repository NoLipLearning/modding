// From packages/sim/src/unsteady.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SwayToP
    {
        public double? sway;
    }

    public static class Unsteady
    {
        /// <summary>
        /// People who are hurt, terrified or on something: an unsteady walk and twitches, laid over whatever pose they
        /// are in. For any person in any call (docs/staging.md, `stagger` and `twitch`). Pure: the same person at the
        /// same time is always in the same place in it, so co-op and the replay agree, and nothing here rolls the
        /// world's dice.
        /// </summary>
        /// <summary>A number from 0 to 1 that belongs to these three and never changes.</summary>
        internal static double Luck(double seed, double which, double n)
        {
            var v = V8.Sin(seed * 12.9898 + which * 78.233 + n * 37.719) * 43758.5453;
            return v - Math.Floor(v);
        }

        /// <summary>Goes from one chance place to the next every `every` seconds, quickly, and hangs there: -1 to 1.</summary>
        internal static double Lurch(double seed, double which, double t, double every)
        {
            var at = t / every + which * 0.37;
            var n = Math.Floor(at);
            var k = Math.Min(1, (at - n) / 0.6);
            var e = k * k * (3 - 2 * k);
            var a = Luck(seed, which, n) * 2 - 1;
            var b = Luck(seed, which, n + 1) * 2 - 1;
            return a + (b - a) * e;
        }

        /// <summary>Someone's own number, from their id.</summary>
        public static double SeedOf(string id) =>
            new List<string>(Js.Chars(id)).Reduce(7d, (n, c) => (n * 31 + c.CodeAt(0)) % 9973);

        /// <summary>How fast, against their usual pace, somebody this unsteady goes right now: they stop, then rush on.</summary>
        public static double Surge(double seed, double t, double amt)
        {
            return SharedMath.Clamp(1 + amt * (0.05 + 0.8 * Lurch(seed, 1, t, 0.55)), 0.2, 1.8);
        }

        /// <summary>How far off the straight line they head (radians).</summary>
        public static double Weave(double seed, double t, double amt) => amt * 0.75 * Lurch(seed, 2, t, 0.7);

        /// <summary>Goes into a stagger, or out of one, over half a second. Returns how far in they are.</summary>
        public static double SwayTo(ISwayToP p, double amt)
        {
            var now = SharedMath.Damp(p.sway ?? 0, amt, 4, Types.DT);
            if (now > 0.02) return (p.sway = now).Value;
            if (amt > 0) p.sway = now;
            else p.sway = null;
            return 0;
        }

        /// <summary>
        /// Keeping their balance while they go: arms flung out to the sides, one up as the other drops, the chest
        /// thrown forward and round. `amt` is 0 (steady) to 1 (barely on their feet), `up` how long they have been going.
        /// </summary>
        public static void StaggerPose(List<double> @out, double seed, double t, double amt, double up = 9)
        {
            var l = Lurch(seed, 3, t, 0.42);
            var r = Lurch(seed, 4, t, 0.47);
            var front = Lurch(seed, 5, t, 0.5);
            var twist = Lurch(seed, 6, t, 0.62);
            double Mix(double i, double to) => @out.Put(i, @out[(int)i] + (to - @out[(int)i]) * Math.Min(1, amt * 1.1));
            Mix(6, -0.25 + 0.45 * Lurch(seed, 7, t, 0.5));
            Mix(7, 1.1 + 0.55 * l);
            Mix(8, -0.6 + 0.5 * r);
            Mix(9, -0.25 + 0.45 * Lurch(seed, 8, t, 0.44));
            Mix(10, -1.1 - 0.55 * r);
            Mix(11, -0.6 + 0.5 * l);
            // Only just up off the ground: still bent double.
            var bent = Math.Max(0, 1 - up / 1.6);
            @out[2] += amt * (0.2 + 0.22 * front + 0.55 * bent);
            @out[4] -= amt * (0.12 * front + 0.3 * bent);
            @out[3] += amt * 0.34 * twist;
            @out[5] -= amt * 0.25 * twist;
            // Now and then a knee nearly goes.
            @out[0] -= amt * (0.05 + 0.1 * Math.Max(0, Lurch(seed, 9, t, 0.8)) + 0.12 * bent);
        }

        /// <summary>One jerk, `s` seconds in: there in a twentieth of a second, held for a moment, and let go.</summary>
        internal static double Jerk(double s) =>
            s < 0 ? 0 : s < 0.05 ? s / 0.05 : s < 0.15 ? 1 : V8.Exp(-(s - 0.15) / 0.09);

        /// <summary>[pose angle, how far it goes, about how often it may (seconds)], and what goes along with it.</summary>
        internal static readonly List<(double, double, double, List<double>)> TICS = new List<(double, double, double, List<double>)> {
            (5, 0.75, 1.1, null),
            (4d, -0.4, 1.7, new List<double> { 2, 0.1 }),
            (7d, 0.55, 1.3, new List<double> { 6, -0.35 }),
            (10d, -0.55, 1.5, new List<double> { 9, -0.35 }),
            (8, -1, 0.9, null),
            (11, -1, 1.05, null),
            (3d, 0.35, 2.1, new List<double> { 2, 0.14 }),
        };

        /// <summary>Twitches: jerks of the head, shoulders, hands and back that come in fits. `amt` 0 to 1.</summary>
        public static void TwitchPose(List<double> @out, double seed, double t, double amt)
        {
            if (amt <= 0) return;
            // A fit of them, then a moment's peace. Someone really bad hardly gets any.
            var often = amt * Math.Sqrt(amt);
            var fit = 0.5 + 0.5 * Lurch(seed, 20, t, 1.9);
            TICS.ForAll(
                (pair, c) =>
                {
                    var at = t / pair.Item3 + c * 0.41;
                    var n = Math.Floor(at);
                    if (Luck(seed, 30 + c, n) > often * (0.35 + 0.65 * fit)) return;
                    var s = (at - n) * pair.Item3 - Luck(seed, 40 + c, n) * pair.Item3 * 0.4;
                    // Often it goes twice.
                    var v = Jerk(s) + (Luck(seed, 50 + c, n) < 0.5 ? 0.8 * Jerk(s - 0.24) : 0);
                    // A head goes either way; the rest have one way to go.
                    double way = pair.Item1 == 5
                    || pair.Item1 == 3
                    || pair.Item1 == 4
                        ? (Luck(seed, 60 + c, n) < 0.5 ? -1 : 1)
                        : 1;
                    var k = v * way * (0.6 + 0.4 * amt);
                    @out[(int)pair.Item1] += pair.Item2 * k;
                    if (pair.Item4 != null)
                        @out[(int)pair.Item4[0]] += pair.Item4[1] * Math.Abs(k) * Js.Sign(
                            pair.Item2 * pair.Item4[1]
                        ) * Js.Sign(pair.Item2);
                }
            );
            // Underneath it they never stop shaking.
            var shake = amt * 0.05;
            @out[8] += shake * V8.Sin(t * 31 + seed);
            @out[11] += shake * V8.Sin(t * 28 + seed * 2);
            @out[4] += shake * 0.5 * V8.Sin(t * 24 + seed);
        }

        /// <summary>
        /// Knocked off balance (a car's tap, a shove): the top half is left behind for a moment, then they catch
        /// themselves, arms going round. `reel` is how long since, and how much of it is left (1 to 0).
        /// </summary>
        public static void ReelPose(List<double> @out, double seed, double t, List<double?> reel)
        {
            var since = reel[0];
            var left = reel[1];
            var blind = reel.At(2);
            var amt = Math.Min(1, since.Value / 0.08) * Math.Sqrt(SharedMath.Clamp(left.Value, 0, 1));
            if (amt <= 0) return;
            // Faster than somebody who is only unsteady: they have a moment to save it.
            StaggerPose(@out, seed, t * 1.9, amt);
            if (Js.Truthy(blind))
            {
                // Bent over with the heels of both hands in their eyes, rubbing, coughing.
                var k = Math.Min(1, since.Value / 0.25) * Math.Min(1, left.Value * 1.5);
                var rub = 0.16 * V8.Sin(t * 11 + seed);
                var to = new List<double> { -1.8 + rub, -0.4, -0.25, -1.8 - rub, 0.4, -0.25 };
                for (int i = 0; i < 6; i++) @out[6 + i] += (to[i] - @out[6 + i]) * k;
                var cough = Math.Max(0, V8.Sin(t * 2.3 + seed)) * V8.Sin(t * 17);
                @out[2] += k * (0.3 + 0.1 * cough);
                @out[4] += k * (0.22 + 0.08 * cough);
                return;
            }
            var whip = V8.Exp(-since.Value / 0.16) * amt;
            @out[2] -= 0.65 * whip;
            @out[4] += 0.55 * whip;
            // Big windmills, one arm behind the other.
            var w = since.Value * 13 + seed;
            @out[6] += amt * 1.3 * V8.Sin(w);
            @out[9] += amt * 1.3 * V8.Sin(w + 2.4);
        }
    }
}
