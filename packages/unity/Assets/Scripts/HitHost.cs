using System;
using System.Collections.Generic;
using Microsoft.ClearScript.JavaScript;
using static System.Math;

namespace PaidLeave
{
    /// What a hit leaves behind, `hosts.hits`, left out with --old-hits: blood on the lens (LensDrops.cs), a shotgun's streaks
    /// (PelletTrails.cs), the star of a punch, holes in loose cloth and dents in ordinary cars (HitSurfaces.cs), and which part of a
    /// building a round can have hit. The game's own code says what was hit; nothing here decides anything for the rules.
    public sealed class HitHost : ViewPass
    {
        readonly List<LensDrops> lenses = new();
        readonly List<PelletTrails> trails = new();

        /// The first number says whose: the game and the video each have their own.
        public override void Compute(int op, double[] a)
        {
            switch (op)
            {
                case 0: lenses.Add(new LensDrops()); a[0] = lenses.Count - 1; break;
                // How far away, the dice, how much blood the player wants.
                case 1: { var l = lenses[(int)a[0]]; a[0] = l.Hit(a[1], unchecked((uint)(long)a[2]), a[3]); Drops(l, a); break; }
                case 2: { var l = lenses[(int)a[0]]; l.Update(a[1]); Drops(l, a); break; }
                case 3: { var l = lenses[(int)a[0]]; l.Reset(); Drops(l, a); break; }
                case 4: trails.Add(new PelletTrails()); a[0] = trails.Count - 1; break;
                case 5: Shot(trails[(int)a[0]], a); break;
                case 6: { var t = trails[(int)a[0]]; t.Update(a[1]); Streaks(t, a); break; }
                case 7: { var t = trails[(int)a[0]]; t.Reset(); Streaks(t, a); break; }
                case 8: Stars(a); break;
                case 9: Near(a); break;
            }
        }
        static void Drops(LensDrops l, double[] a) { for (var i = 0; i < 24; i++) a[1 + i] = l.Data[i]; }
        static void Streaks(PelletTrails t, double[] a) { a[0] = t.InAir; for (var i = 0; i < t.Matrices.Length; i++) a[1 + i] = t.Matrices[i]; }

        /// Where from (3), how many, then for each: which way (3), 1 if it met something, and where (3). The first is the shot itself.
        static void Shot(PelletTrails t, double[] a)
        {
            Pellet One(int i) => new(new ShotPoint(a[i], a[i + 1], a[i + 2]), a[i + 3] > 0 ? new ShotPoint(a[i + 4], a[i + 5], a[i + 6]) : (ShotPoint?)null, false, 0);
            var others = new Pellet[Max(0, (int)a[4] - 1)];
            for (var i = 0; i < others.Length; i++) others[i] = One(5 + 7 * (i + 1));
            t.Shot(new ShotPoint(a[1], a[2], a[3]), One(5), others);
            Streaks(t, a);
        }

        /// The star of a punch (hitStars.ts): how many, the time, then when each began. Back: is it up, how large, how solid.
        static void Stars(double[] a)
        {
            const double lasts = 0.16, size = 0.085;
            var (n, t) = ((int)a[0], a[1]);
            for (var i = n - 1; i >= 0; i--)
            {
                var k = (t - a[2 + i]) / lasts;
                var up = k >= 0 && k < 1;
                (a[3 * i + 2], a[3 * i + 3], a[3 * i + 4]) = (up ? 1 : 0, up ? size * (0.45 + 0.55 * Sqrt(k)) : 0, up ? 1 - k * k : 0);
            }
        }

        // ---- Holes in loose cloth ----

        readonly List<ClothHoles> cloths = new();
        public int Cloth() { cloths.Add(new ClothHoles()); return cloths.Count - 1; }
        public void Mend(int cloth) => cloths[cloth].Mend();
        public void Copy(int from, int to) => cloths[to].CopyFrom(cloths[from]);
        public int Holes(int cloth, object slots)
        {
            ((ITypedArray<double>)slots).Write(cloths[cloth].Slots, 0, 32, 0);
            return cloths[cloth].Count;
        }

        double[] far = new double[16];
        ShotPoint[] spots = new ShotPoint[16];
        int crossed;
        /// Where a shot goes through the cloth, nearest first. `places`, `triangles` (or null), `rest`: where a corner was in the cloth as it
        /// was made (or null). `about`: the cloth's matrix (16) and back again (16), from (3), which way (3), how far, its size (3).
        public int Cross(object places, object triangles, object rest, object about)
        {
            var p = Floats(places);
            var r = Floats(rest);
            var ix = Whole(triangles);
            var a = ((ITypedArray<double>)about).ToArray();
            var ray = new Ray(a, 16, 32);
            crossed = 0;
            for (int i = 0, n = ix?.Length ?? p.Length / 3; i + 2 < n; i += 3)
            {
                var (u, v, w) = ix == null ? (i * 3, i * 3 + 3, i * 3 + 6) : (ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3);
                if (!ray.Hits(p, u, v, w, 0, out var at)) continue;
                var there = Put(a, 0, at);
                var d = Dist(there, a, 32);
                if (d > a[38]) continue;
                // As three.js hands it on: out in the world and back in again.
                var here = r == null ? Put(a, 16, there) : Rest(p, r, u, v, w, at);
                if (crossed == far.Length) { Array.Resize(ref far, crossed * 2); Array.Resize(ref spots, crossed * 2); }
                var k = crossed++;
                for (; k > 0 && far[k - 1] > d; k--) (far[k], spots[k]) = (far[k - 1], spots[k - 1]);
                (far[k], spots[k]) = (d, new ShotPoint(here.X * a[39], here.Y * a[40], here.Z * a[41]));
            }
            return crossed;
        }
        /// The holes of the shot that went through last, in one more piece of cloth: the skirt, then the hems sewn on it.
        public void Pierce(int cloth, double entry, double exit) => cloths[cloth].Pierce(far.AsSpan(0, crossed).ToArray(), spots, entry, exit);

        static ShotPoint Rest(float[] p, float[] r, int a, int b, int c, ShotPoint at)
        {
            ShotPoint P(float[] f, int i) => new(f[i], f[i + 1], f[i + 2]);
            static double Dot(ShotPoint x, ShotPoint y) => x.X * y.X + x.Y * y.Y + x.Z * y.Z;
            var o = P(p, a).Scale(-1);
            ShotPoint v0 = P(p, c).Plus(o), v1 = P(p, b).Plus(o), v2 = at.Plus(o);
            double d00 = Dot(v0, v0), d01 = Dot(v0, v1), d02 = Dot(v0, v2), d11 = Dot(v1, v1), d12 = Dot(v1, v2), deep = d00 * d11 - d01 * d01;
            if (deep == 0) return default;
            var (inv, u, v) = (1 / deep, 0d, 0d);
            (u, v) = ((d11 * d02 - d01 * d12) * inv, (d00 * d12 - d01 * d02) * inv);
            return default(ShotPoint).Plus(P(r, a).Scale(1 - u - v)).Plus(P(r, b).Scale(v)).Plus(P(r, c).Scale(u));
        }

        // ---- Dents ----

        /// A shape of an ordinary car, bent (`bend` in dents.ts). `to`: where it sits on the car (16), and back again (16). `dents`: three
        /// numbers each. False: none of it was hit. The bent corners and which way they face go into the two lists.
        public bool Bend(object places, object triangles, object to, object dents, object bent, object faces)
        {
            var p = Floats(places);
            var m = ((ITypedArray<double>)to).ToArray();
            var d = ((ITypedArray<double>)dents).ToArray();
            var all = new (double x, double z, double deep)[d.Length / 3];
            for (var i = 0; i < all.Length; i++) all[i] = (d[i * 3], d[i * 3 + 1], d[i * 3 + 2]);
            var moved = false;
            for (var i = 0; i + 2 < p.Length; i += 3)
            {
                var was = Put(m, 0, new ShotPoint(p[i], p[i + 1], p[i + 2]));
                var now = PanelDents.Bend(was, all);
                if (now.X == was.X && now.Y == was.Y && now.Z == was.Z) continue;
                moved = true;
                var back = Put(m, 16, now);
                (p[i], p[i + 1], p[i + 2]) = ((float)back.X, (float)back.Y, (float)back.Z);
            }
            if (!moved) return false;
            ((ITypedArray<float>)bent).Write(p, 0, (ulong)p.Length, 0);
            ((ITypedArray<float>)faces).Write(Faces(p, Whole(triangles)), 0, (ulong)p.Length, 0);
            return true;
        }
        /// Which way each corner faces, as three.js works it out.
        internal static float[] Faces(float[] p, int[] ix)
        {
            var n = new float[p.Length];
            for (int i = 0, many = ix?.Length ?? p.Length / 3; i + 2 < many; i += 3)
            {
                var (a, b, c) = ix == null ? (i * 3, i * 3 + 3, i * 3 + 6) : (ix[i] * 3, ix[i + 1] * 3, ix[i + 2] * 3);
                double ux = (double)p[c] - p[b], uy = (double)p[c + 1] - p[b + 1], uz = (double)p[c + 2] - p[b + 2];
                double vx = (double)p[a] - p[b], vy = (double)p[a + 1] - p[b + 1], vz = (double)p[a + 2] - p[b + 2];
                var (x, y, z) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
                foreach (var k in stackalloc[] { a, b, c }) (n[k], n[k + 1], n[k + 2]) = ((float)(n[k] + x), (float)(n[k + 1] + y), (float)(n[k + 2] + z));
            }
            for (var i = 0; i < n.Length; i += 3)
            {
                var l = Sqrt((double)n[i] * n[i] + (double)n[i + 1] * n[i + 1] + (double)n[i + 2] * n[i + 2]);
                if (l == 0) continue;
                (n[i], n[i + 1], n[i + 2]) = ((float)(n[i] * (1 / l)), (float)(n[i + 1] * (1 / l)), (float)(n[i + 2] * (1 / l)));
            }
            return n;
        }

        // ---- What a round can have hit (impactBounds.ts) ----

        /// Every 96 triangles of a large shape have a box; the shape itself is not kept.
        const int Lot = 96 * 3;
        readonly Dictionary<int, float[]> boxes = new();
        int known;
        public int Boxes(object places, object triangles)
        {
            var p = Floats(places);
            var ix = Whole(triangles);
            var n = ix?.Length ?? p.Length / 3;
            var all = new float[(n + Lot - 1) / Lot * 6];
            for (int i = 0, o = 0; i < n; i += Lot, o += 6)
            {
                float x0 = float.PositiveInfinity, y0 = x0, z0 = x0, x1 = float.NegativeInfinity, y1 = x1, z1 = x1;
                for (int j = i, end = Min(n, i + Lot); j < end; j++)
                {
                    var k = (ix == null ? j : ix[j]) * 3;
                    float x = p[k], y = p[k + 1], z = p[k + 2];
                    if (x < x0) x0 = x; if (x > x1) x1 = x;
                    if (y < y0) y0 = y; if (y > y1) y1 = y;
                    if (z < z0) z0 = z; if (z > z1) z1 = z;
                }
                (all[o], all[o + 1], all[o + 2], all[o + 3], all[o + 4], all[o + 5]) = (x0, y0, z0, x1, y1, z1);
            }
            boxes[++known] = all;
            return known;
        }
        public void Forget(int shape) => boxes.Remove(shape);
        readonly double[] six = new double[6];
        /// The most runs that come back: a round's way in is far too short for more.
        const int Runs = 32;
        /// The shape's number and a box (lowest corner, highest corner). Back: how many runs of the shape it touches, or one more than fit,
        /// and the first and one past the last of each.
        void Near(double[] a)
        {
            var b = boxes[(int)a[0]];
            Array.Copy(a, 1, six, 0, 6);
            var (n, many) = (0, b.Length / 6);
            for (var i = 0; i < many && n <= Runs;)
            {
                if (!Touches(b, i)) { i++; continue; }
                var from = i++;
                while (i < many && Touches(b, i)) i++;
                if (n++ < Runs) (a[2 * n - 1], a[2 * n]) = (from, i);
            }
            a[0] = n;
        }
        bool Touches(float[] b, int i) => b[i * 6 + 3] >= six[0] && b[i * 6] <= six[3] && b[i * 6 + 4] >= six[1] && b[i * 6 + 1] <= six[4] && b[i * 6 + 5] >= six[2] && b[i * 6 + 2] <= six[5];

        // ---- Sums ----

        static float[] Floats(object a) => (a as ITypedArray<float>)?.ToArray();
        static int[] Whole(object a) => a switch
        {
            ITypedArray<ushort> s => Array.ConvertAll(s.ToArray(), x => (int)x),
            ITypedArray<uint> l => Array.ConvertAll(l.ToArray(), x => (int)x),
            _ => null,
        };
        static ShotPoint Put(double[] m, int o, ShotPoint p)
        {
            // A matrix of three.js, a column at a time.
            var w = 1 / (m[o + 3] * p.X + m[o + 7] * p.Y + m[o + 11] * p.Z + m[o + 15]);
            return new((m[o] * p.X + m[o + 4] * p.Y + m[o + 8] * p.Z + m[o + 12]) * w, (m[o + 1] * p.X + m[o + 5] * p.Y + m[o + 9] * p.Z + m[o + 13]) * w, (m[o + 2] * p.X + m[o + 6] * p.Y + m[o + 10] * p.Z + m[o + 14]) * w);
        }
        static double Dist(ShotPoint p, double[] a, int o) => new ShotPoint(p.X - a[o], p.Y - a[o + 1], p.Z - a[o + 2]).Length;

        /// A straight line against triangles, so that it can't slip through between two of them (Woop, Benthin and Wald, 2013), as in three.js.
        readonly struct Ray
        {
            readonly ShotPoint from, way;
            readonly int kx, ky, kz;
            readonly double sx, sy, sz;
            /// `m`: the matrix into the shape begins at `inv`, where from and which way at `at`.
            public Ray(double[] m, int inv, int at)
            {
                from = Put(m, inv, new(m[at], m[at + 1], m[at + 2]));
                double x = m[at + 3], y = m[at + 4], z = m[at + 5];
                way = new ShotPoint(m[inv] * x + m[inv + 4] * y + m[inv + 8] * z, m[inv + 1] * x + m[inv + 5] * y + m[inv + 9] * z, m[inv + 2] * x + m[inv + 6] * y + m[inv + 10] * z).Unit();
                double ax = Abs(way.X), ay = Abs(way.Y), az = Abs(way.Z);
                kz = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
                (kx, ky) = ((kz + 1) % 3, (kz + 2) % 3);
                var d = Of(way, kz);
                if (d < 0) (kx, ky) = (ky, kx);
                (sx, sy, sz) = (Of(way, kx) / d, Of(way, ky) / d, 1 / d);
            }
            static double Of(ShotPoint p, int k) => k == 0 ? p.X : k == 1 ? p.Y : p.Z;
            /// `side`: 0 both, 1 only the front.
            public bool Hits(float[] p, int i, int j, int k, int side, out ShotPoint at)
            {
                at = default;
                if (double.IsInfinity(sz) || double.IsNaN(sz)) return false;
                double fx = Of(from, kx), fy = Of(from, ky), fz = Of(from, kz);
                double akz = p[i + kz] - fz, bkz = p[j + kz] - fz, ckz = p[k + kz] - fz;
                double ax = p[i + kx] - fx - sx * akz, ay = p[i + ky] - fy - sy * akz;
                double bx = p[j + kx] - fx - sx * bkz, by = p[j + ky] - fy - sy * bkz;
                double cx = p[k + kx] - fx - sx * ckz, cy = p[k + ky] - fy - sy * ckz;
                double u = cx * by - cy * bx, v = ax * cy - ay * cx, w = bx * ay - by * ax;
                if ((u < 0 || v < 0 || w < 0) && (side == 1 || u > 0 || v > 0 || w > 0)) return false;
                var det = u + v + w;
                if (det == 0) return false;
                var t = sz * (u * akz + v * bkz + w * ckz);
                if (det > 0 ? t < 0 : t > 0) return false;
                at = from.Plus(way.Scale(t / det));
                return true;
            }
        }
    }
}
