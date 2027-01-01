// From packages/sim/src/ragdoll/brace.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Brace
    {
        /// <summary>Windmills for this long, then reaching, and all over by `end` (s).</summary>
        public double mill;
        public double end;
        /// <summary>Hips lower than this off the ground: they are down, it is over (m).</summary>
        public double down;
        /// <summary>How fast the hands go round (radians a second), and the most they are ever moved at (m/s).</summary>
        public double spin;
        public double fast;
    }

    public static class RagdollBrace
    {
        /// <summary>
        /// Nobody who is awake falls like a plank (Eric, Dec 25: "funnier falls, but polish this more, it looks odd").
        /// For the first moments of a fall they fight it: the arms go round like windmills, then reach for the ground they
        /// are going to meet, and in the air the feet pedal. The hands and feet are drawn along and
        /// nothing is added to the body as a whole, so where somebody lands is still up to the fall. The dead, the tased and the cuffed do nothing of the kind.
        /// </summary>
        public static readonly Brace BRACE = new Brace { mill = 0.32, end = 0.95, down = 0.3, spin = 19, fast = 6.5 };

        internal static readonly double H = RagdollBody.TICK / RagdollBody.SUBSTEPS;

        internal static readonly List<List<double>> ARMS = new List<List<double>> {
            new List<double> { RagdollBody.P.shoulderL, RagdollBody.P.handL, 1 },
            new List<double> { RagdollBody.P.shoulderR, RagdollBody.P.handR, -1 },
        };

        /// <summary>They start to go over at `t`, awake: call it while they are still as they stood. Sitting down there is nothing to save.</summary>
        public static void StartBrace(Ragdoll rd, double t)
        {
            double Y(double i) => rd.pos[(int)(i * 3 + 1)];
            if (Math.Min(Y(RagdollBody.P.hipL), Y(RagdollBody.P.hipR)) - Math.Max(
                    Y(RagdollBody.P.kneeL),
                    Y(RagdollBody.P.kneeR)
                ) > 0.13)
                rd.brace = t;
        }

        /// <summary>One tick of it. `floor`: how high the ground is under them.</summary>
        public static void BraceStep(Ragdoll rd, double t, double floor)
        {
            if (rd.brace == null) return;
            var was = rd.prev.Slice();
            Flail(rd, t, rd.brace.Value, floor);
            // What goes into the arms comes out of the rest of them: thin air holds nobody up and pushes nobody along.
            var n = (double)was.Length / 3;
            for (int x = 0; x < 3; x++)
            {
                double sum = 0;
                for (int i = 0; i < n; i++) sum += rd.prev[i * 3 + x] - was[i * 3 + x];
                for (int i = 0; i < n; i++) rd.prev[i * 3 + x] -= sum / n;
            }
        }

        internal static void Flail(Ragdoll rd, double t, double from, double floor)
        {
            var s = t - from;
            // Thrown, they fight it for as long as they fly.
            var wild = Mayhem.Flies(rd);
            var (mill, end) = wild ? (1.5, 2) : (BRACE.mill, BRACE.end);
            double At(double i, double x) => rd.pos[(int)(i * 3 + x)];
            double Speed(double i, double x) => (At(i, x) - rd.prev[(int)(i * 3 + x)]) / H;
            if (s > end
                || rd.tased != null
                || rd.drive != null
                || rd.handsBehind
                || s > 0.2
                && At(RagdollBody.P.pelvis, 1) - floor < BRACE.down)
                return;
            // Which way they are going over.
            var vx = Speed(RagdollBody.P.neck, 0);
            var vz = Speed(RagdollBody.P.neck, 2);
            var v = V8.Hypot(vx, vz);
            var part1 = v > 0.2 ? new List<object> { vx / v, vz / v } : new List<object> { 0d, 0d };
            var dx = part1[0];
            var dz = part1[1];
            var ease = Math.Min(1, s / 0.06) * Math.Min(1, (end - s) / 0.2);
            foreach (var item in ARMS.Each())
            {
                var shoulder = item[0];
                var hand = item[1];
                var side = item[2];
                if (Js.Truthy(rd.limp.At(hand))) continue;
                var own = new List<double> { 0, 1, 2 }.ConvertAll(x => Speed(shoulder, x));
                var go = new List<double> { 0, 1, 2 }.ConvertAll(x => At(hand, x) - At(shoulder, x));
                List<double> want = null;
                if (s < mill)
                {
                    // Round the shoulder, in the plane they are falling in: one arm a little behind the other.
                    var w = BRACE.spin * (side > 0 ? 1 : 0.8);
                    var along = go[0] * (double)dx + go[2] * (double)dz;
                    want = new List<double> { -go[1] * (double)dx * w, along * w, -go[1] * (double)dz * w };
                }
                else
                {
                    var to = new List<double> {
                        At(shoulder, 0) + (double)dx * 0.3 + (double)dz * side * 0.14,
                        floor + 0.05,
                        At(shoulder, 2) + (double)dz * 0.3 - (double)dx * side * 0.14,
                    };
                    want = to.Map((q, x) => (q - At(hand, x)) * 9);
                }
                var l = V8.HypotOf(new List<double> { Js.Spread(want) });
                var k = l > BRACE.fast ? BRACE.fast / l : 1;
                RagdollForces.Steer(
                    rd,
                    new List<double> { hand },
                    0.6 * ease,
                    _2 => (IStagePieceOff)new StagePieceOff {
                        x = own[0] + want[0] * k,
                        y = own[1] + want[1] * k,
                        z = own[2] + want[2] * k,
                    }
                );
            }
            // Both feet off the ground: they run on the spot.
            if (Math.Min(At(RagdollBody.P.footL, 1), At(RagdollBody.P.footR, 1)) - floor < 0.3) return;
            foreach (var item in new List<List<double>> {
                new List<double> { RagdollBody.P.footL, RagdollBody.P.hipL, 1 },
                new List<double> { RagdollBody.P.footR, RagdollBody.P.hipR, -1 },
            })
            {
                var foot = item[0];
                var hip = item[1];
                var side = item[2];
                if (Js.Truthy(rd.limp.At(foot))) continue;
                var kick = side * V8.Cos(s * 16) * (wild ? 5 : 2.4);
                RagdollForces.Steer(
                    rd,
                    new List<double> { foot },
                    (wild ? 0.5 : 0.2) * ease,
                    _3 => (IStagePieceOff)new StagePieceOff {
                        x = Speed(hip, 0) + (double)dx * kick,
                        y = null,
                        z = Speed(hip, 2) + (double)dz * kick,
                    }
                );
            }
        }
    }
}
