using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading.Tasks;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// The metal of an ambulance or fire engine, pushed in where it was hit: `bend` and `finer` of the browser's render/dents.ts, sum
    /// for sum, on bare numbers and beside the picture, on a thread of its own, so that a crash does not hold the picture up.
    /// tools/unity/cars/bend.mjs compares the two.
    public sealed class Crumple
    {
        int crashes, shapes, bent;
        double spent, waited;
        public string Told => $"CRUMPLE {crashes} crashes, {shapes} shapes, {bent} bent, {spent:0.0} ms beside the picture, held it up {waited:0.0} ms";

        /// One crash of one car. `Add` a shape and all it `Has`, `Go`, and some pictures later `Wait` (true: it went well) and `Take`.
        public Crash Crash() => new(this);
        internal void Done(Metal[] all, double ms, double wait)
        {
            crashes++;
            shapes += all.Length;
            foreach (var m in all) bent += m.corners != 0 ? 1 : 0;
            (spent, waited) = (spent + ms, waited + wait);
        }
    }

    public sealed class Crash
    {
        readonly Crumple of;
        readonly List<Metal> all = new();
        Task<double> work;
        internal Crash(Crumple of) => this.of = of;

        /// A shape, by its places first: where it sits on the car (`at`, and back again), its triangles (or null), the dents and half
        /// the size of the car.
        public void Add(object places, object triangles, object at, object back, object dents, double halfZ) => all.Add(new Metal(
            Read(places), triangles is ITypedArray<ushort> s ? Array.ConvertAll(s.ToArray(), x => (int)x) : triangles is ITypedArray<uint> l ? Array.ConvertAll(l.ToArray(), x => (int)x) : null,
            ((ITypedArray<double>)at).ToArray(), ((ITypedArray<double>)back).ToArray(), Read(dents), halfZ));
        public void Has(object list, int size) => all[^1].Has(Read(list), size);
        static float[] Read(object a) => ((ITypedArray<float>)a).ToArray();

        public void Go()
        {
            var mine = all.ToArray();
            work = Task.Run(() =>
            {
                var from = Stopwatch.GetTimestamp();
                foreach (var m in mine) m.Bend();
                return (Stopwatch.GetTimestamp() - from) * 1000.0 / Stopwatch.Frequency;
            });
        }

        public bool Wait()
        {
            var from = Stopwatch.GetTimestamp();
            try { of.Done(all.ToArray(), work.Result, (Stopwatch.GetTimestamp() - from) * 1000.0 / Stopwatch.Frequency); }
            catch (AggregateException) { return false; }
            return true;
        }

        /// How many corners a shape has now; below 0 when it was cut finer (three corners of its own for every triangle); 0: as it was.
        public int Corners(int shape) => all[shape].corners;
        /// The places (0), what else it had, in the order it was told of it, and last which way each corner faces.
        public void Take(int shape, int which, object to) { var a = all[shape].made[which].all; ((ITypedArray<float>)to).Write(a, 0, (ulong)a.Length, 0); }
    }

    sealed class Metal
    {
        /// What there is of one kind for every corner: places, normals, where the picture goes on it.
        internal sealed class List { public float[] all; public int size; }
        readonly List<List> had = new();
        internal readonly List<List> made = new();
        internal int corners;
        readonly int[] index;
        readonly double[] to, back;
        /// Three numbers a dent: to its left, to its front, how deep.
        readonly float[] dents;
        readonly double front;

        internal Metal(float[] places, int[] triangles, double[] at, double[] inverse, float[] hits, double halfZ)
        {
            (index, to, back, dents, front) = (triangles, at, inverse, hits, halfZ);
            had.Add(new List { all = places, size = 3 });
        }
        internal void Has(float[] all, int size) => had.Add(new List { all = all, size = size });

        const double Tall = 0.95, TallUp = 0.45, Side = 0.95, Fine = 0.24;

        internal void Bend()
        {
            var cut = Finer();
            if (!cut) made.Add(new List { all = (float[])had[0].all.Clone(), size = 3 });
            var p = made[0].all;
            var moved = false;
            for (var i = 0; i < p.Length; i += 3)
            {
                var (x, y, z) = Put(to, p[i], p[i + 1], p[i + 2]);
                var (x0, y0, z0) = (x, y, z);
                for (var d = 0; d < dents.Length; d += 3)
                {
                    double dx = dents[d], dz = dents[d + 1], deep = dents[d + 2];
                    var end = Math.Abs(dz) > front - 0.5 ? Math.Sign(dz) : 0;
                    if (end != 0)
                    {
                        var k = Math.Max(0, Math.Min(1, (z * end - (front - 1.15)) / 1.1));
                        var up = Math.Max(0, y0 - Tall) / TallUp;
                        var high = Math.Max(0, 1 - up * up);
                        if (k == 0 || high == 0) continue;
                        var mid = high * (1 - 0.45 * Math.Min(1, Math.Abs(x - dx) / 1.1));
                        z -= end * k * k * 0.52 * deep * mid * Fold(y0, x0);
                    }
                    else
                    {
                        var (a, b, c) = (x - dx, (y - Tall) * 0.9, z - dz);
                        var r = Math.Sqrt(a * a + b * b + c * c) / Side;
                        if (r < 1) x -= Math.Sign(dx) * (1 - r * r) * 0.26 * deep * Fold(y0, z0);
                    }
                }
                if (x == x0 && y == y0 && z == z0) continue;
                moved = true;
                (x, y, z) = Put(back, x, y, z);
                (p[i], p[i + 1], p[i + 2]) = ((float)x, (float)y, (float)z);
            }
            if (!moved) return;
            made.Add(new List { all = Normals(cut), size = 3 });
            corners = cut ? -p.Length / 3 : p.Length / 3;
            points = null;
        }

        /// Which way each corner faces now, as three.js works it out.
        float[] Normals(bool cut)
        {
            var p = made[0].all;
            var n = new float[p.Length];
            var own = cut || index == null;
            var count = own ? p.Length / 3 : index.Length;
            for (var i = 0; i + 2 < count; i += 3)
            {
                var (a, b, c) = own ? (i * 3, i * 3 + 3, i * 3 + 6) : (index[i] * 3, index[i + 1] * 3, index[i + 2] * 3);
                double ux = (double)p[c] - p[b], uy = (double)p[c + 1] - p[b + 1], uz = (double)p[c + 2] - p[b + 2];
                double vx = (double)p[a] - p[b], vy = (double)p[a + 1] - p[b + 1], vz = (double)p[a + 2] - p[b + 2];
                var (x, y, z) = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
                Add(a);
                Add(b);
                Add(c);
                void Add(int k) => (n[k], n[k + 1], n[k + 2]) = ((float)(n[k] + x), (float)(n[k + 1] + y), (float)(n[k + 2] + z));
            }
            for (var i = 0; i < n.Length; i += 3)
            {
                var l = Math.Sqrt((double)n[i] * n[i] + (double)n[i + 1] * n[i + 1] + (double)n[i + 2] * n[i + 2]);
                if (l == 0) continue;
                (n[i], n[i + 1], n[i + 2]) = ((float)(n[i] * (1 / l)), (float)(n[i + 1] * (1 / l)), (float)(n[i + 2] * (1 / l)));
            }
            return n;
        }

        static (double, double, double) Put(double[] m, double x, double y, double z) => (
            m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
        static double Fold(double y, double along) => 0.8 + 0.2 * Math.Sin(y * 6 + along * 3) * Math.Sin(along * 6 + 1.3);

        // ---- large flat sheets get corners where the hit was, before they can bend ----

        /// One corner after the other: its place on the car, then all that is known about it.
        double[] points;
        int used, wideAs;
        readonly List<int> outs = new();

        int Corner() { if (used * wideAs + wideAs > points.Length) Array.Resize(ref points, points.Length * 2); return used++; }

        bool Finer()
        {
            wideAs = 3;
            foreach (var h in had) wideAs += h.size;
            points = new double[Math.Max(64, had[0].all.Length / 3 * wideAs * 2)];
            used = 0;
            outs.Clear();
            var n = had[0].all.Length / 3;
            for (var i = 0; i < n; i++)
            {
                var o = Corner() * wideAs;
                var p = had[0].all;
                (points[o], points[o + 1], points[o + 2]) = Put(to, p[i * 3], p[i * 3 + 1], p[i * 3 + 2]);
                o += 3;
                foreach (var h in had) for (var c = 0; c < h.size; c++) points[o++] = h.all[i * h.size + c];
            }
            var count = index?.Length ?? n;
            for (var i = 0; i + 2 < count; i += 3)
                if (index == null) Split(i, i + 1, i + 2); else Split(index[i], index[i + 1], index[i + 2]);
            if (used == n) return false;
            var at = 3;
            foreach (var h in had)
            {
                var all = new float[outs.Count * h.size];
                for (var i = 0; i < outs.Count; i++) for (var c = 0; c < h.size; c++) all[i * h.size + c] = (float)points[outs[i] * wideAs + at + c];
                made.Add(new List { all = all, size = h.size });
                at += h.size;
            }
            return true;
        }

        /// How long that side is, if it is to be cut (0 if not). It depends on the side alone, so sheets that meet stay together.
        double Cut(int a, int b)
        {
            var (i, j) = (a * wideAs, b * wideAs);
            double x = points[i] - points[j], y = points[i + 1] - points[j + 1], z = points[i + 2] - points[j + 2];
            var l = Math.Sqrt(x * x + y * y + z * z);
            if (l <= Fine) return 0;
            var pad = l / 2;
            (x, y, z) = ((points[i] + points[j]) / 2, (points[i + 1] + points[j + 1]) / 2, (points[i + 2] + points[j + 2]) / 2);
            for (var d = 0; d < dents.Length; d += 3)
            {
                double dx = x - dents[d], dy = y - Tall, dz = z - dents[d + 1];
                if (Math.Abs(dents[d + 1]) > front - 0.5
                    ? z * Math.Sign(dents[d + 1]) > front - 1.3 - pad && y < Tall + TallUp + pad
                    : Math.Sqrt(dx * dx + dy * dy + dz * dz) < Side + 0.1 + pad) return l;
            }
            return 0;
        }

        void Split(int a, int b, int c)
        {
            while (true)
            {
                var (ab, bc, ca) = (Cut(a, b), Cut(b, c), Cut(c, a));
                var most = Math.Max(ab, Math.Max(bc, ca));
                if (most == 0) { outs.Add(a); outs.Add(b); outs.Add(c); return; }
                if (most == bc && bc > ab) { (a, b, c) = (b, c, a); continue; }
                if (most == ca && ca > ab) { (a, b, c) = (c, a, b); continue; }
                var mid = Corner();
                for (var i = 0; i < wideAs; i++) points[mid * wideAs + i] = (points[a * wideAs + i] + points[b * wideAs + i]) / 2;
                Split(a, mid, c);
                a = mid;
            }
        }
    }
}
