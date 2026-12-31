using System;
using Microsoft.ClearScript.JavaScript;
using static System.Math;

namespace PaidLeave
{
    /// The rest of fire and smoke, `hosts.fireFX`, left out with --old-fireFX: the cloud of a dye pack (dyeSmoke.ts), the smoke over the
    /// lens (smokeEye.ts), where water goes through things (waterCuts.ts), and foam, burning tyres and the blanket (fireWaysView.ts). All of it
    /// is worked out from the time alone, so that the video can jump about in it. The flames themselves are Billows.cs.
    public sealed class FireHost : ViewPass
    {
        public override void Compute(int op, double[] a)
        {
            switch (op)
            {
                case 0: Dye(a); break;
                case 1: Banks(a); break;
                case 2: Cuts(a); break;
                case 3: Sheet(a); break;
                case 4: Lies(a); break;
                case 5: Tyres(a); break;
            }
        }
        static double Rnd(double i, double k) { var v = Sin(i * 91.7 + k * 233.1) * 43758.5453; return v - Floor(v); }

        // ---- The pink cloud: seventy puffs, six numbers each (where, how large, how much is left, its own number) ----

        const int Puffs = 70;
        static double Dice(int i, int k) { var v = Sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Floor(v); }
        static void Dye(double[] a)
        {
            const double most = 6.5;
            var since = a[0];
            for (var i = 0; i < Puffs; i++)
            {
                var life = 2.4 + Dice(i, 1) * (most - 2.4);
                var k = Min(1, Max(0, since / life));
                // Thrown out hard, stopped by the air, then it only drifts and climbs.
                var gone = 1 - Exp(-since * (4 + 3 * Dice(i, 2)));
                var far = Sqrt(Dice(i, 3)) * 1.05 * gone + since * 0.09;
                var swirl = i * 2.39996 + since * 0.12;
                var o = i * 6;
                a[o] = Cos(swirl) * far;
                a[o + 1] = 0.3 + 1.45 * Dice(i, 4) * gone + since * (0.05 + 0.09 * Dice(i, 5));
                a[o + 2] = Sin(swirl) * far;
                a[o + 3] = (0.2 + 0.26 * Dice(i, 6)) * Min(1, 0.25 + since * 5) + since * 0.085;
                a[o + 4] = Min(1, since * 12) * Pow(1 - k, 1.6) * 0.6;
                a[o + 5] = Dice(i, 7);
            }
        }

        // ---- The smoke over the lens ----

        /// How many fires, then for each: where (2), how far its smoke reaches, 1 if it is out, how wet it is. Back: the four that reach
        /// furthest (with more alight than that, the rest are inside those), four numbers each, and before them whether there is any.
        static void Banks(double[] a)
        {
            var n = (int)a[0];
            var share = 0;
            Span<int> worst = stackalloc int[] { -1, -1, -1, -1 };
            for (var i = 0; i < n; i++)
            {
                var r = a[1 + i * 5 + 2];
                if (r > 0.5) share++;
                for (var k = 0; k < 4; k++)
                {
                    if (worst[k] >= 0 && a[1 + worst[k] * 5 + 2] >= r) continue;
                    for (var j = 3; j > k; j--) worst[j] = worst[j - 1];
                    worst[k] = i;
                    break;
                }
            }
            // Several fires share one cloud, or nobody would see the fight inside it.
            var thin = 1 / Sqrt(Max(1, share));
            Span<double> to = stackalloc double[17];
            to.Clear();
            for (var k = 0; k < 4; k++)
            {
                var o = 1 + worst[k] * 5;
                if (worst[k] < 0 || a[o + 2] < 0.5) continue;
                to[0] = 1;
                (to[1 + k * 4], to[2 + k * 4], to[3 + k * 4]) = (a[o], a[o + 1], a[o + 2] * 1.15);
                // Water on it makes it worse, and it is thickest once they have drowned it.
                to[4 + k * 4] = thin * (a[o + 3] > 0 ? 0.8 : 0.35 + 0.3 * Min(1, a[o + 4]));
            }
            for (var i = 0; i < 17; i++) a[i] = to[i];
        }

        // ---- Where water goes through things ----

        const double Gravity = 9.8;
        const int Pieces = 3;
        static (double x, double y, double z) Jet(double[] a, int o, double t) => (a[o] + a[o + 3] * t, a[o + 1] + a[o + 4] * t - Gravity / 2 * t * t, a[o + 2] + a[o + 5] * t);
        /// How many streams, then for each: where from (3), how fast (3), how long it flies. Back: how many lengths, seven numbers each.
        static void Cuts(double[] a)
        {
            const double stream = 0.55, splash = 1;
            const int most = 12;
            var streams = (int)a[0];
            var into = new double[1 + most * 7];
            var n = 0;
            for (var j = 0; j < streams; j++)
            {
                var o = 1 + j * 7;
                var from = Jet(a, o, 0);
                for (var k = 1; k <= Pieces; k++) { var to = Jet(a, o, a[o + 6] * k / Pieces); Put(from, to, stream); from = to; }
                Put((from.x, 0, from.z), (from.x, from.y + 0.7, from.z), splash);
            }
            into[0] = n;
            Array.Copy(into, a, 1 + n * 7);
            void Put((double x, double y, double z) f, (double x, double y, double z) t, double r)
            {
                if (n == most) return;
                var o = 1 + n++ * 7;
                (into[o], into[o + 1], into[o + 2], into[o + 3], into[o + 4], into[o + 5], into[o + 6]) = (f.x, f.y, f.z, t.x, t.y, t.z, r);
            }
        }

        // ---- Foam ----

        double[] told = Array.Empty<double>();
        float[] balls = Array.Empty<float>();
        /// `about`: the time, how many heaps, for each where (2), how large and how high the ground is, then the streams that throw it, as in
        /// Cuts, and the ground under each. `into`: a matrix a ball. Says how many.
        public int Foam(object about, int numbers, object into)
        {
            if (told.Length < numbers) told = new double[numbers * 2];
            ((ITypedArray<double>)about).Read(0, (ulong)numbers, told, 0);
            var to = (ITypedArray<float>)into;
            if (balls.Length < (int)to.Length) balls = new float[to.Length];
            var (t, heaps, n, most) = (told[0], (int)told[1], 0, (int)to.Length / 16);
            for (var h = 0; h < heaps; h++)
            {
                var o = 2 + h * 4;
                var (x, z, r, y, i) = (told[o], told[o + 1], told[o + 2], told[o + 3], h * 3);
                var wob = 1 + 0.03 * Sin(t * 2 + i);
                Ball(x, y + r * 0.12, z, r * 0.75 * wob, 0.8);
                for (var k = 0; k < 4; k++)
                {
                    var w = k * 1.57 + Rnd(i, 9) * 6;
                    Ball(x + Cos(w) * r * 0.42, y + r * (0.15 + 0.3 * Rnd(i, k)), z + Sin(w) * r * 0.42, r * (0.34 + 0.2 * Rnd(i, k + 5)) * wob, 1);
                }
            }
            for (var o = 2 + heaps * 4; o < numbers; o += 8)
                for (var k = 0; k < 26; k++)
                {
                    var u = (k + t * 26) / 26 % 1 * told[o + 6];
                    var p = Jet(told, o, u);
                    var r = 0.07 + u / told[o + 6] * 0.2 * (0.6 + 0.6 * Rnd(k, 1));
                    Ball(p.x + (Rnd(k, 2) - 0.5) * r, p.y + told[o + 7] + (Rnd(k, 3) - 0.5) * r, p.z + (Rnd(k, 4) - 0.5) * r, r, 1);
                }
            if (n > 0) to.Write(balls, 0, (ulong)(n * 16), 0);
            return n;
            void Ball(double x, double y, double z, double r, double flat)
            {
                if (n == most) return;
                var o = n++ * 16;
                Array.Clear(balls, o, 16);
                (balls[o], balls[o + 5], balls[o + 10]) = ((float)r, (float)(r * flat), (float)r);
                (balls[o + 12], balls[o + 13], balls[o + 14], balls[o + 15]) = ((float)x, (float)y, (float)z, 1);
            }
        }

        // ---- The blanket: a cloth of fourteen by fourteen squares ----

        const int N = 14, Corners = (N + 1) * (N + 1);
        /// The time, where (3), which way round, how far open, how far down, 1 while it goes up, 1 with a fire under it. Back: every corner,
        /// over flat ground.
        static void Sheet(double[] a)
        {
            var (t, bx, by, bz, yaw, open, down, up, under) = (a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7] > 0, a[8] > 0);
            var (sn, cs, wide, lump) = (Sin(yaw), Cos(yaw), 2.1 * (0.32 + 0.68 * open), under ? 0.55 : 0.12);
            for (var i = 0; i < Corners; i++)
            {
                double u = i % (N + 1) / (double)N * 2 - 1, v = i / (N + 1) / (double)N * 2 - 1;
                var mid = (1 - u * u) * (1 - v * v);
                var held = by - 0.5 * mid + Sin(t * 7 + u * 4 + v * 3) * 0.06 * (1 - down) + (up ? mid * 0.9 : 0);
                var lain = 0.04 + mid * mid * lump * (1 + 0.35 * Sin(t * 13 + u * 5) * Cos(t * 9 + v * 6)) + 0.03 * Sin(u * 13 + v * 7);
                double x = u * wide * (1 - 0.05 * mid), z = v * wide;
                (a[i * 3], a[i * 3 + 1], a[i * 3 + 2]) = (bx + x * cs + z * sn, held + (Max(0.03, lain) - held) * down, bz - x * sn + z * cs);
            }
        }
        static readonly int[] Squares = Cloth();
        /// As PlaneGeometry of three.js has them.
        static int[] Cloth()
        {
            var to = new int[N * N * 6];
            for (int z = 0, k = 0; z < N; z++)
                for (var x = 0; x < N; x++)
                {
                    int a = x + (N + 1) * z, b = x + (N + 1) * (z + 1);
                    foreach (var c in new[] { a, b, a + 1, b, b + 1, a + 1 }) to[k++] = c;
                }
            return to;
        }
        /// Which way every corner faces, once it lies on the ground as it is there.
        static void Lies(double[] a)
        {
            var p = new float[Corners * 3];
            for (var i = 0; i < p.Length; i++) p[i] = (float)a[i];
            var n = HitHost.Faces(p, Squares);
            for (var i = 0; i < p.Length; i++) a[i] = n[i];
        }

        /// Burning tyres. How many, the time, and for each: how far it rolled, how fast. Back: how high it hops, how far over it leans.
        static void Tyres(double[] a)
        {
            var (n, t) = ((int)a[0], a[1]);
            for (var i = 0; i < n; i++)
            {
                var (roll, speed) = (a[2 + i * 2], a[3 + i * 2]);
                a[2 + i * 2] = 0.385 + Abs(Sin(roll * 0.7)) * 0.1 * Min(1, speed / 3);
                a[3 + i * 2] = Sin(t * 5) * 0.12 + Max(0, 1 - speed) * 1.3;
            }
        }
    }
}
