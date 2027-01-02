using System;

namespace PaidLeave
{
    /// Puts a sound somewhere in the world: how loud from there, and from which side it comes to the ears.
    public sealed class SoundPlace : Part
    {
        const int Taps = Heads.Taps, Size = Taps * 2, Bins = Heads.Bins, Line = 256, Fade = 2048;
        /// Chromium's own measurements of a head, once they are ready (`Heads`).
        bool around;
        int model;
        double near = 1, roll = 1, far = 10000;

        public SoundPlace(Mixer m) : base(m)
        {
            Knobs = new[] { new Knob(m, 0), new Knob(m, 0), new Knob(m, 0) };
            Wide = 2;
        }
        protected override bool HearsSilence => true;

        public void Put(int what, double v)
        {
            if (what == 0) around = v != 0;
            else if (what == 1) model = (int)v;
            else if (what == 2) near = v;
            else if (what == 3) roll = v;
            else far = v;
        }

        double Loud(double d)
        {
            if (model == 1)
            {
                double a = Math.Min(near, far), b = Math.Max(near, far);
                return a == b ? 1 - roll : 1 - Math.Min(Math.Max(roll, 0), 1) * (Math.Min(Math.Max(d, a), b) - a) / (b - a);
            }
            if (near == 0) return 0;
            d = Math.Max(d, near);
            return model == 0 ? near / (near + roll * (d - near)) : Math.Pow(d / near, -roll);
        }

        float gain, side, height;
        readonly float[] seen = new float[12];
        bool known;

        static float At(Knob k, int i) => k.Moving ? k.All[i] : k.Now;

        /// Where the sound is as the head sees it, at one sample. Everything keeps until something moves.
        void Look(int i)
        {
            var e = Mixer.Ears.Knobs;
            var same = known;
            for (var k = 0; k < 12; k++) { var v = At(k < 3 ? Knobs[k] : e[k - 3], i); if (seen[k] != v) { seen[k] = v; same = false; } }
            if (same) return;
            known = true;
            double x = seen[0] - seen[3], y = seen[1] - seen[4], z = seen[2] - seen[5], d = Math.Sqrt(x * x + y * y + z * z);
            gain = (float)Loud(d);
            (side, height) = (0, 0);
            if (d == 0) return;
            (x, y, z) = (x / d, y / d, z / d);
            double fx = seen[6], fy = seen[7], fz = seen[8], ux = seen[9], uy = seen[10], uz = seen[11];
            double rx = fy * uz - fz * uy, ry = fz * ux - fx * uz, rz = fx * uy - fy * ux;
            Unit(ref rx, ref ry, ref rz);
            Unit(ref fx, ref fy, ref fz);
            (ux, uy, uz) = (ry * fz - rz * fy, rz * fx - rx * fz, rx * fy - ry * fx);
            var up = x * ux + y * uy + z * uz;
            double px = x - up * ux, py = y - up * uy, pz = z - up * uz;
            Unit(ref px, ref py, ref pz);
            // 0 is straight ahead, 90 is right, -90 is left, and behind is anything past that.
            var a = Math.Acos(Math.Min(Math.Max(px * rx + py * ry + pz * rz, -1), 1)) * 180 / Math.PI;
            if (px * fx + py * fy + pz * fz < 0) a = 360 - a;
            side = (float)(a <= 270 ? 90 - a : 450 - a);
            height = (float)(90 - Math.Acos(Math.Min(Math.Max(up, -1), 1)) * 180 / Math.PI);
        }
        /// Only how loud it is at one sample. The way to it is asked for once a turn with both ears, so on a walk that is all the samples need.
        float Nearness(int i)
        {
            var e = Mixer.Ears.Knobs;
            double x = At(Knobs[0], i) - At(e[0], i), y = At(Knobs[1], i) - At(e[1], i), z = At(Knobs[2], i) - At(e[2], i);
            return (float)Loud(Math.Sqrt(x * x + y * y + z * z));
        }
        static void Unit(ref double x, ref double y, ref double z)
        {
            var d = Math.Sqrt(x * x + y * y + z * z);
            if (d > 0) (x, y, z) = (x / d, y / d, z / d);
        }

        int quiet = int.MaxValue / 2;

        protected override void Turn()
        {
            Mixer.Ears.Pull();
            var moving = Knobs[0].Turn() | Knobs[1].Turn() | Knobs[2].Turn();
            foreach (var k in Mixer.Ears.Knobs) moving |= k.Moving;
            quiet = InSilent ? Math.Min(quiet + N, int.MaxValue / 2) : 0;
            var heads = around ? Mixer.Heads : null;
            if (Silent = quiet > (heads == null ? 0 : Taps + Line + Size))
            {
                if (ear != null) ear.Rest();
                return;
            }
            Look(0);
            if (heads != null)
            {
                (ear ??= new Ear()).Hear(heads, InL, InWide == 2 ? InR : InL, side, height, L, R);
                // (Turning the head on the spot changes nothing here.)
                var nearer = Knobs[0].Moving || Knobs[1].Moving || Knobs[2].Moving || Mixer.Ears.Knobs[0].Moving || Mixer.Ears.Knobs[1].Moving || Mixer.Ears.Knobs[2].Moving;
                for (var i = 0; i < N; i++) { if (nearer) gain = Nearness(i); L[i] *= gain; R[i] *= gain; }
                // `gain` is another moment's than `seen` now.
                if (nearer) known = false;
                return;
            }
            float l = 0, r = 0, was = float.NaN;
            for (var i = 0; i < N; i++)
            {
                if (moving) Look(i);
                if (side != was)
                {
                    var a = side < -90 ? -180 - side : side > 90 ? 180 - side : side;
                    var pan = InWide == 1 ? (a + 90) / 180 : a <= 0 ? (a + 90) / 90 : a / 90;
                    (l, r, was) = ((float)Math.Cos(Math.PI / 2 * pan), (float)Math.Sin(Math.PI / 2 * pan), side);
                    left = a <= 0;
                }
                float p = InL[i], q = InR[i];
                if (InWide == 1) (L[i], R[i]) = (p * l * gain, p * r * gain);
                else if (left) (L[i], R[i]) = ((p + q * l) * gain, q * r * gain);
                else (L[i], R[i]) = (p * l * gain, (q + p * r) * gain);
            }
        }
        bool left;
        Ear ear;

        /// Both ears. They hear in blocks of 256; when the sound moves to another direction the old one fades into the new.
        sealed class Ear
        {
            readonly float[] lineL = new float[Line], lineR = new float[Line], inL = new float[Size], inR = new float[Size];
            readonly float[] outL = new float[Taps], outR = new float[Taps], otherL = new float[Taps], otherR = new float[Taps];
            int write, at;
            // From direction `a` to `b`, `gone` samples on the way.
            int aroundA = -1, highA, aroundB, highB, gone;
            // Every ear is asked in turn on the one thread that mixes.
            [ThreadStatic] static float[] re, im, lr, li, rr, ri, pr, pi, qr, qi;

            public void Rest()
            {
                if (aroundA < 0) return;
                foreach (var a in new[] { lineL, lineR, inL, inR, outL, outR }) Array.Clear(a, 0, a.Length);
                (aroundA, at, gone) = (-1, 0, 0);
            }

            public void Hear(Heads heads, float[] l, float[] r, double side, double height, float[] toL, float[] toR)
            {
                var a = -side;
                if (a < 0) a += 360;
                a *= Heads.Around / 360.0;
                var around = Math.Min((int)a, Heads.Around - 1);
                var blend = (float)(a - (int)a);
                var high = (int)((Math.Min(Math.Max(height, -45), 90) + 45) / 15);
                if (aroundA < 0) (aroundA, highA, aroundB, highB) = (around, high, around, high);
                var x = gone / (float)Fade;
                Heads.Way a1 = heads.At(highA, aroundA), a2 = heads.At(highA, (aroundA + 1) % Heads.Around), b1 = heads.At(highB, aroundB), b2 = heads.At(highB, (aroundB + 1) % Heads.Around);
                Wait(lineL, l, inL, Mix(Mix(a1.DelayL, a2.DelayL, blend), Mix(b1.DelayL, b2.DelayL, blend), x));
                Wait(lineR, r, inR, Mix(Mix(a1.DelayR, a2.DelayR, blend), Mix(b1.DelayR, b2.DelayR, blend), x));
                write = (write + N) & (Line - 1);
                Array.Copy(outL, at, toL, 0, N);
                Array.Copy(outR, at, toR, 0, N);
                if ((at += N) < Taps) return;
                at = 0;
                if (re == null)
                {
                    (re, im) = (new float[Size], new float[Size]);
                    (lr, li, rr, ri, pr, pi, qr, qi) = (new float[Bins], new float[Bins], new float[Bins], new float[Bins], new float[Bins], new float[Bins], new float[Bins], new float[Bins]);
                }
                if (gone == 0) (aroundB, highB) = (around, high);
                var f = Fourier.Of(Size);
                Array.Copy(inL, re, Size);
                Array.Copy(inR, im, Size);
                f.Go(re, im);
                f.Split(re, im, lr, li, rr, ri);
                Out(f, heads.At(highA, aroundA), outL, outR);
                if (aroundA != aroundB || highA != highB)
                {
                    Out(f, heads.At(highB, aroundB), otherL, otherR);
                    for (var i = 0; i < Taps; i++)
                    {
                        x = (gone + i) / (float)Fade;
                        outL[i] += (otherL[i] - outL[i]) * x;
                        outR[i] += (otherR[i] - outR[i]) * x;
                    }
                    if ((gone += Taps) >= Fade) (gone, aroundA, highA) = (0, aroundB, highB);
                }
                Array.Copy(inL, Taps, inL, 0, Taps);
                Array.Copy(inR, Taps, inR, 0, Taps);
            }
            static float Mix(float a, float b, float x) => a + (b - a) * x;

            void Wait(float[] line, float[] from, float[] to, float wait)
            {
                wait = Math.Min(Math.Max(wait, 0), Line - N - 1);
                Array.Copy(from, 0, line, write, N);
                var p = write + Line - wait;
                var i = (int)p;
                var f = p - i;
                for (var k = 0; k < N; k++, i++) { var a = line[i & (Line - 1)]; to[Taps + at + k] = a + f * (line[(i + 1) & (Line - 1)] - a); }
            }

            static void Out(Fourier f, Heads.Way w, float[] l, float[] r)
            {
                Times(lr, li, w.Lr, w.Li, pr, pi);
                Times(rr, ri, w.Rr, w.Ri, qr, qi);
                f.Back(pr, pi, qr, qi, re, im);
                for (var i = 0; i < Taps; i++) (l[i], r[i]) = (re[Taps + i] / Size, im[Taps + i] / Size);
            }
            static void Times(float[] ar, float[] ai, float[] br, float[] bi, float[] r, float[] i)
            {
                for (var k = 0; k < Bins; k++) (r[k], i[k]) = (ar[k] * br[k] - ai[k] * bi[k], ar[k] * bi[k] + ai[k] * br[k]);
            }
        }
    }
}
