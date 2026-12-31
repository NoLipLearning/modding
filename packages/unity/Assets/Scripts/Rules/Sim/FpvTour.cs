// From packages/sim/src/fpvTour.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FpvTourShape
    {
        public double x;
        public double z;
        public double yaw;
        public double speed;
    }

    public static class FpvTour
    {
        /// <summary>
        /// The first flight of the drone call, before the player has it: who is where, second by second, copied from
        /// how a real clip was flown (fast in behind them, past and round to face them, over their heads, high, back in
        /// behind, over the cars, round them, and a wide low circle at the end). The runners' ways are in here too, so
        /// the camera always has them. `drone` looks at `on`: runner 0 (the one ahead), 1 (the one behind) or both (2).
        /// </summary>
        public const double TOUR_S = 30.5;

        /// <summary>The opening before it: he gets the call, puts the goggles on, and the drone goes up behind him (seconds).</summary>
        public const double OPEN_S = 12.4;

        /// <summary>When it leaves the hood of his car.</summary>
        public const double OPEN_UP = 8.6;

        /// <summary>What falls out of the bags during the first flight, so everybody sees what a close pass does: [when, whose].</summary>
        public static readonly List<List<double>> TOUR_DROPS = new List<List<double>> {
            new List<double> { 10.7, 0 },
            new List<double> { 11.1, 1 },
            new List<double> { 20.6, 1 },
        };

        /// <summary>The drone at `t` seconds of the opening, by a pilot who stands at `o` with his back to the car.</summary>
        public static Vec3 OpenDrone(double t, Vec3 o)
        {
            var up = Math.Max(0, t - OPEN_UP);
            var k = Math.Min(1, up / 1.5);
            var s = k * k * (3 - 2 * k);
            // Up, a look around, and away over his head.
            var go = Math.Max(0, up - 2.1);
            return new Vec3 {
                x = o.x - 1.75 + go * go * 3.2,
                y = 1.13 + s * 1.15 + 0.04 * V8.Sin(up * 5) * k + go * go * 0.35,
                z = o.z - 0.42,
            };
        }

        /// <summary>[0] is the main suspect; [1] runs at her elbow the whole way, on whichever side the drone isn't.</summary>
        public static readonly List<List<List<double>>> TOUR_WAYS = new List<List<List<double>>> {
            new List<List<double>> {
                new List<double> { 0, -4.6, 18.6 },
                new List<double> { 5, -4, 3.2 },
                new List<double> { 6.1, -2.2, 0.2 },
                new List<double> { 7.7, 2.3, -2.4 },
                new List<double> { 9.1, 3.35, -6 },
                new List<double> { 11.6, 3.35, -12 },
                new List<double> { 12.7, 3.4, -15.5 },
                new List<double> { 14.8, 3.1, -22 },
                new List<double> { 16.6, 6.4, -23.4 },
                new List<double> { 19.6, 15, -20.6 },
                new List<double> { 21, 18.2, -20 },
                new List<double> { 21.9, 18.6, -19.6 },
                new List<double> { 24, 14.5, -19.4 },
                new List<double> { 26.2, 18, -24.4 },
                new List<double> { 27.8, 19.3, -27.8 },
                new List<double> { 29.2, 17.2, -28.4 },
                new List<double> { 30.2, 16.75, -27.9 },
                new List<double> { 60, 16.75, -27.9 },
            },
            new List<List<double>> {
                new List<double> { 0, -5.54, 18.76 },
                new List<double> { 3, -5.18, 9.52 },
                new List<double> { 3.5, -5, 8.29 },
                new List<double> { 4.5, -5.01, 4.74 },
                new List<double> { 5, -3.18, 3.68 },
                new List<double> { 6, -1.62, 1.35 },
                new List<double> { 6.5, -0.75, 0.44 },
                new List<double> { 7, 0.72, -0.18 },
                new List<double> { 7.5, 2.21, -1.25 },
                new List<double> { 8, 3.25, -2.56 },
                new List<double> { 9, 4.36, -5.35 },
                new List<double> { 9.5, 4.48, -6.76 },
                new List<double> { 11.5, 4.48, -11.56 },
                new List<double> { 12.5, 4.52, -14.66 },
                new List<double> { 13, 4.29, -16.26 },
                new List<double> { 14, 4.15, -19.36 },
                new List<double> { 14.5, 4.04, -20.75 },
                new List<double> { 15, 4.08, -21.43 },
                new List<double> { 15.5, 4.55, -21.61 },
                new List<double> { 16, 5.46, -22 },
                new List<double> { 16.5, 6.05, -22.39 },
                new List<double> { 17, 7.15, -21.95 },
                new List<double> { 17.5, 8.5, -21.74 },
                new List<double> { 19.5, 14.24, -19.87 },
                new List<double> { 20, 15.52, -19.35 },
                new List<double> { 20.5, 16.66, -19.13 },
                new List<double> { 21, 17.73, -19.18 },
                new List<double> { 21.5, 17.53, -19.45 },
                new List<double> { 22, 18.4, -20.54 },
                new List<double> { 23, 16.62, -20.43 },
                new List<double> { 23.5, 15.68, -20.58 },
                new List<double> { 24, 15.65, -19.4 },
                new List<double> { 24.5, 14.4, -20.86 },
                new List<double> { 25.5, 15.99, -23.13 },
                new List<double> { 26, 16.6, -24.34 },
                new List<double> { 26.5, 17.31, -25.2 },
                new List<double> { 27, 17.52, -26.3 },
                new List<double> { 27.5, 17.91, -27.16 },
                new List<double> { 28, 18.39, -27.16 },
                new List<double> { 28.5, 18.05, -26.97 },
                new List<double> { 29, 17.66, -27.38 },
                new List<double> { 29.5, 17.64, -27.25 },
                new List<double> { 30, 17.66, -27.52 },
                new List<double> { 60, 17.66, -27.52 },
            },
        };

        /// <summary>When each of them ducks in the first flight (the drone is right over them): [from, seconds].</summary>
        public static readonly List<List<List<double>>> TOUR_DUCKS = new List<List<List<double>>> {
            new List<List<double>> {
                new List<double> { 1.6, 0.8 },
                new List<double> { 10.2, 1.3 },
                new List<double> { 20.3, 0.9 },
                new List<double> { 29.9, 5 },
            },
            new List<List<double>> {
                new List<double> { 2.9, 1 },
                new List<double> { 8.1, 0.7 },
                new List<double> { 10.6, 1.4 },
                new List<double> { 20, 1.2 },
                new List<double> { 29.6, 5 },
            },
        };

        /// <summary>When the one behind swings the bottle at it.</summary>
        public const double TOUR_SWAT = 15.9;

        internal static readonly List<List<double>> DRONE = new List<List<double>> {
            new List<double> { 0, -5.6, 1.9, 26, 2 },
            new List<double> { 1.5, -5.45, 1.6, 17, 2 },
            new List<double> { 2.1, -3.2, 1.6, 12.2, 0 },
            new List<double> { 2.7, -3.4, 1.7, 7, 0 },
            new List<double> { 3.2, -5.2, 2.1, 6.6, 1 },
            new List<double> { 3.7, -6.3, 2.7, 8.8, 1 },
            new List<double> { 4.3, -6.9, 4, 12.6, 1 },
            new List<double> { 5.1, -6.4, 5, 12.4, 2 },
            new List<double> { 6.6, -4.6, 3, 6.2, 1 },
            new List<double> { 8, 0.1, 2.2, 0.9, 1 },
            new List<double> { 8.7, 2.2, 1.9, -1.6, 1 },
            new List<double> { 9.5, 5.2, 2.7, -4.8, 1 },
            new List<double> { 10.4, 6.3, 3.2, -10, 1 },
            new List<double> { 11.3, 5, 3, -15.4, 1 },
            new List<double> { 12.1, 2.9, 3.1, -14, 1 },
            new List<double> { 12.9, 3, 2.9, -10.6, 1 },
            new List<double> { 14.5, 3.5, 2, -16.4, 2 },
            new List<double> { 15.4, 5.7, 1.8, -19, 1 },
            new List<double> { 16, 7.4, 1.8, -20.7, 1 },
            new List<double> { 16.6, 6.2, 1.7, -20.2, 1 },
            new List<double> { 17.3, 3.1, 1.9, -20.4, 2 },
            new List<double> { 19, 8, 1.7, -22, 2 },
            new List<double> { 20.4, 14, 3, -21, 1 },
            new List<double> { 21.4, 20.4, 2.7, -18.6, 2 },
            new List<double> { 22.6, 19.6, 2.1, -17, 2 },
            new List<double> { 24, 18, 1.7, -17.8, 2 },
            new List<double> { 25, 22.4, 1.5, -19.6, 2 },
            new List<double> { 26, 23.7, 1.4, -25.4, 2 },
            new List<double> { 27, 20.8, 1.5, -30.8, 2 },
            new List<double> { 28, 23.8, 1.8, -29.2, 2 },
            new List<double> { 29, 22.6, 1.9, -26, 2 },
            new List<double> { 30.5, 20, 1.8, -27, 2 },
            new List<double> { 32, 20, 1.8, -27, 2 },
        };

        /// <summary>Runner `i` at `t` seconds of the first flight.</summary>
        public static FpvTourShape TourRunner(double i, double t)
        {
            var w = TOUR_WAYS[(int)i];
            double k = 0;
            while (k < w.Count - 2 && w[(int)(k + 1)][0] <= t) k++;
            var a = w[(int)k];
            var b = w[(int)(k + 1)];
            var f = Math.Min(1, Math.Max(0, (t - a[0]) / (b[0] - a[0])));
            var dx = b[1] - a[1];
            var dz = b[2] - a[2];
            var run = V8.Hypot(dx, dz);
            return new FpvTourShape {
                x = a[1] + dx * f,
                z = a[2] + dz * f,
                yaw = V8.Atan2(dx, dz),
                speed = run / (b[0] - a[0]),
            };
        }

        internal static double Spline(double a, double b, double c, double d, List<double> ta, double t)
        {
            // Hermite with slopes from the neighbours, keys unevenly spaced: no speeding up between close ones.
            var t0 = ta[0];
            var t1 = ta[1];
            var t2 = ta[2];
            var t3 = ta[3];
            var m1 = t2 > t0 ? (c - a) / (t2 - t0) : 0;
            var m2 = t3 > t1 ? (d - b) / (t3 - t1) : 0;
            var h = t2 - t1;
            var s = (t - t1) / h;
            var s2 = s * s;
            var s3 = s * s * s;
            return (2 * s3 - 3 * s2 + 1) * b + (s3 - 2 * s2 + s) * h * m1 + (3 * s2 - 2 * s3) * c + (s3 - s2) * h * m2;
        }

        /// <summary>Where the drone is at `t`, and who it is looking at.</summary>
        public static P TourDrone(double t)
        {
            double k = 0;
            while (k < DRONE.Count - 2 && DRONE[(int)(k + 1)][0] <= t) k++;
            List<double> At(double i) => DRONE[(int)Math.Min(DRONE.Count - 1, Math.Max(0, i))];
            var a = At(k - 1);
            var b = At(k);
            var c = At(k + 1);
            var d = At(k + 2);
            var ts = new List<double> { a[0], b[0], c[0], d[0] };
            var u = Math.Min(c[0], Math.Max(b[0], t));
            double One(double j) => Spline(a[(int)j], b[(int)j], c[(int)j], d[(int)j], ts, u);
            return new P { x = One(1), y = One(2), z = One(3), on = t - b[0] > (c[0] - b[0]) * 0.5 ? c[4] : b[4] };
        }

        /// <summary>Turning from `a` toward `b`, no more than `most` at once.</summary>
        public static double TurnTo(double a, double b, double k, double most) =>
            a + Math.Max(-most, Math.Min(most, SharedMath.WrapAngle(b - a) * k));
    }
}
