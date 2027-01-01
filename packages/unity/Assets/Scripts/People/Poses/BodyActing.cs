// bodyActing.ts: the body's share of a conversation, on screen only and on top of the life in it. Without it people in a call were a
// cartoon head on a post:
//  - weight on one hip, then across to the other, with the shoulders tipping the other way;
//  - the chest comes round to whoever they are dealing with, not the head alone;
//  - talking leans in and puts free hands on the loud words; listening goes back on the heels;
//  - a take (the rules' takes): dip, up, held dead still, let go.
// Feet stay where they are: the legs undo whatever the hips do.
using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.People
{
    /// Added to the joints that the pose has just set (radians, and rig metres for the hips).
    public sealed class Acting
    {
        public double hipsX, hipsY, hipsYaw, hipsRoll, legYaw, legRoll, thigh, knee, spineX, spineYaw, spineRoll, neckX, neckYaw, neckRoll;
        /// [forward, out, elbow], left then right.
        public readonly double[][] arms = { new double[3], new double[3] };

        internal void Still()
        {
            hipsX = hipsY = hipsYaw = hipsRoll = legYaw = legRoll = thigh = knee = 0;
            spineX = spineYaw = spineRoll = neckX = neckYaw = neckRoll = 0;
            Array.Clear(arms[0], 0, 3);
            Array.Clear(arms[1], 0, 3);
        }
    }

    public sealed class BodyActing
    {
        /// Hip to ankle, rig metres: how far a leg tips for the feet to stay put under a hip that slides.
        const double LEG = 0.85;
        /// Length of a take, and when it starts to let go.
        public const double TAKE_S = 2.1;
        const double LET_GO = 1.5;

        static double Smooth(double v)
        {
            var x = Math.Max(0, Math.Min(1, v));
            return x * x * (3 - 2 * x);
        }

        static double At(IReadOnlyList<double> p, int i) => i < p.Count ? p[i] : 0;

        /// Standing up straight enough to shift about: not kneeling, sitting, leaning on something or running.
        static bool Standing(IReadOnlyList<double> p) =>
            At(p, 0) > 0.8 &&
            Math.Abs(At(p, 1)) < 0.2 &&
            Math.Abs(At(p, 2)) < 0.4 &&
            Math.Abs(At(p, 12) - At(p, 14)) < 0.45 &&
            Math.Max(Math.Abs(At(p, 13)), Math.Abs(At(p, 15))) < 0.6;

        readonly int seed;
        readonly double ph;
        bool ready;
        double lastT, lastX, lastZ, speed, on, talk, beat, quiet = 9, turn;
        int side;
        readonly double[] free = { 0, 0 };
        /// The take being acted (null: none yet), and when it began.
        string took;
        double tookAt;
        readonly Acting @out = new Acting();

        public BodyActing(int seed)
        {
            this.seed = seed;
            ph = (this.seed % 997) * 1.7;
            side = this.seed % 2 != 0 ? 1 : -1;
        }

        /// Forget the motion so far: after a fall or a jump in time.
        public void Reset() => ready = false;

        static double Toward(double now, double want, double rate, double d) => now + (want - now) * (1 - V8.Exp(-rate * d));

        /// What is returned is used again by the next call.
        public Acting Step(IReadOnlyList<double> pose, in LifeInput f)
        {
            @out.Still();
            var dt = f.t - lastT;
            if (!ready || dt < 0 || dt > 0.5)
            {
                ready = true;
                on = talk = beat = turn = speed = free[0] = free[1] = 0;
                quiet = 9;
                took = null;
            }
            else if (dt > 0)
                speed += (Math.Min(6, V8.Hypot(f.x - lastX, f.z - lastZ) / dt) - speed) * (1 - V8.Exp(-8 * dt));
            var d = Math.Max(0, Math.Min(0.5, dt));
            lastT = f.t;
            lastX = f.x;
            lastZ = f.z;

            on = Toward(on, !f.actingOff && Standing(pose) && speed < 0.35 ? 1 : 0, f.actingOff ? 9 : 5, d);
            var v = Math.Min(1, f.voice / 2.0);
            if (v > 0.1 && quiet > 0.7) side = -side; // the other hand for the next thing they say
            quiet = v > 0.1 ? 0 : quiet + d;
            talk = Toward(talk, quiet < 0.5 ? 1 : 0, 5, d);
            beat = Toward(beat, v, v > beat ? 16 : 6, d);
            double rel = 0;
            if (f.lookAt != null) rel = SharedMath.WrapAngle(V8.Atan2(f.lookAt.x - f.x, f.lookAt.z - f.z) - f.yaw);
            turn = Toward(turn, Math.Abs(rel) < 2.2 ? Math.Max(-1.2, Math.Min(1.2, rel)) : 0, 3, d);

            if (f.take != null && (took == null || f.takeAt != tookAt) && f.t - f.takeAt < TAKE_S) (took, tookAt) = (f.take, f.takeAt);
            var s = took != null ? f.t - tookAt : -1;
            var held =
                s >= 0 && s < TAKE_S ? Smooth(s / 0.15) * (1 - Smooth((s - LET_GO) / (TAKE_S - LET_GO))) : 0;

            // A take holds everything else still.
            var sway = on * (1 - 0.85 * held);
            var w = Math.Tanh(2.6 * V8.Sin(f.t * (0.8 + 0.25 * V8.Sin(ph)) + ph)) * sway;
            @out.hipsX = w * 0.055;
            @out.hipsRoll = -w * 0.08;
            @out.spineRoll = w * 0.13;
            @out.neckRoll = -w * 0.05;
            @out.hipsYaw = turn * 0.2 * on;
            @out.spineYaw = turn * 0.3 * on;
            @out.neckYaw = -turn * 0.5 * on;
            @out.legYaw = -@out.hipsYaw;
            @out.spineX = (0.12 * talk + 0.06 * beat - 0.05 * (1 - talk)) * sway;
            @out.neckX = -0.1 * talk * sway;
            @out.hipsY = -0.012 * beat * sway;

            for (var i = 0; i < 2; i++)
            {
                var sh = 6 + i * 3;
                // Only a hand with nothing to do: a gesture, a prop or crossed arms keep it.
                var idle =
                    !f.armsHeld &&
                    !(i != 0 && f.actingHolds) &&
                    Math.Abs(At(pose, sh)) < 0.35 &&
                    Math.Abs(At(pose, sh + 1)) < 0.35 &&
                    Math.Abs(At(pose, sh + 2)) < 0.6;
                free[i] = Toward(free[i], idle ? 1 : 0, 8, d);
                var g = talk * free[i] * (i == (side > 0 ? 0 : 1) ? 1 : 0.3) * sway;
                double outward = i != 0 ? -1 : 1;
                var a = @out.arms[i];
                a[0] = -g * (0.3 + 0.4 * beat);
                a[1] = outward * g * (0.15 + 0.28 * beat);
                a[2] = -g * (0.85 + 0.45 * beat);
            }

            if (held > 0 || (s >= 0 && s < TAKE_S))
            {
                var jump = took == "jump";
                var dip = jump ? Smooth(s / 0.2) * (1 - Smooth((s - 0.2) / 0.18)) * on : 0;
                var u = s - (jump ? 0.2 : 0);
                var gone = 1 - Smooth((s - LET_GO) / (TAKE_S - LET_GO));
                // Past the mark and back once, then nothing moves until it is let go.
                var up = u <= 0 ? 0 : Smooth(u / 0.12) * (1 - V8.Exp(-9 * u) * V8.Cos(16 * u)) * gone * on;
                var k = jump ? 1 : 0.45;
                @out.hipsY += -0.07 * dip - (jump ? 0 : 0.015) * up;
                @out.thigh = -0.34 * dip - (jump ? 0 : 0.09) * up;
                @out.knee = 0.68 * dip + (jump ? 0 : 0.18) * up;
                @out.spineX += 0.22 * dip - (jump ? 0.32 : 0.1) * up;
                @out.neckX += 0.3 * dip - (jump ? 0.1 : -0.12) * up;
                for (var i = 0; i < 2; i++)
                {
                    var a = @out.arms[i];
                    a[1] += (i != 0 ? -1 : 1) * 0.5 * k * up * free[i];
                    a[2] -= 0.5 * k * up * free[i];
                }
            }
            @out.legRoll = -@out.hipsRoll - @out.hipsX / LEG;
            return @out;
        }
    }
}
