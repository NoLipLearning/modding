using System;
using System.Collections.Generic;

namespace PaidLeave.Shapes
{
    /// A flat outline drawn with lines, bends and arcs, with holes in it, and what it is when it is pushed out.
    /// `fine` is how many pieces a bend is cut into; an arc gets twice as many.
    public sealed class Outline
    {
        readonly List<Func<int, List<P2>>> parts = new List<Func<int, List<P2>>>();
        public readonly List<Outline> Holes = new List<Outline>();
        P2 at, first;

        public Outline() { }
        public Outline(params (double x, double y)[] line)
        {
            MoveTo(line[0].x, line[0].y);
            for (var i = 1; i < line.Length; i++) LineTo(line[i].x, line[i].y);
        }

        void Add(P2 from, Func<int, List<P2>> part) { if (parts.Count == 0) first = from; parts.Add(part); }
        public void MoveTo(double x, double y) => at = new P2(x, y);
        public void LineTo(double x, double y)
        {
            P2 a = at, b = new P2(x, y);
            Add(a, _ => new List<P2> { a, b });
            at = b;
        }
        public void CurveTo(double cx, double cy, double x, double y)
        {
            P2 a = at, b = new P2(x, y);
            double On(double t, double p, double q, double r) => (1 - t) * (1 - t) * p + 2 * (1 - t) * t * q + t * t * r;
            Add(a, fine =>
            {
                var l = new List<P2>();
                for (var i = 0; i <= fine; i++) { var t = (double)i / fine; l.Add(new P2(On(t, a.X, cx, b.X), On(t, a.Y, cy, b.Y))); }
                return l;
            });
            at = b;
        }
        public void CurveTo(double ax, double ay, double bx, double by, double x, double y)
        {
            P2 a = at, b = new P2(x, y);
            double On(double t, double p, double q, double r, double s) { var k = 1 - t; return k * k * k * p + 3 * k * k * t * q + 3 * k * t * t * r + t * t * t * s; }
            Add(a, fine =>
            {
                var l = new List<P2>();
                for (var i = 0; i <= fine; i++) { var t = (double)i / fine; l.Add(new P2(On(t, a.X, ax, bx, b.X), On(t, a.Y, ay, by, b.Y))); }
                return l;
            });
            at = b;
        }
        /// Where the line has got to.
        public P2 End => at;
        public void Arc(double x, double y, double r, double from, double to, bool clockwise) => Oval(x, y, r, r, from, to, clockwise);
        public void Oval(double x, double y, double rx, double ry, double from, double to, bool clockwise)
        {
            const double round = Math.PI * 2, tiny = 2.220446049250313e-16;
            var swing = to - from;
            var same = Math.Abs(swing) < tiny;
            while (swing < 0) swing += round;
            while (swing > round) swing -= round;
            if (swing < tiny) swing = same ? 0 : round;
            if (clockwise && !same) swing = swing == round ? -round : swing - round;
            P2 On(double t) => new P2(x + rx * Math.Cos(from + t * swing), y + ry * Math.Sin(from + t * swing));
            var start = On(0);
            if (parts.Count > 0 && !start.Equals(at)) LineTo(start.X, start.Y);
            Add(start, fine =>
            {
                var l = new List<P2>();
                for (var i = 0; i <= fine * 2; i++) l.Add(On((double)i / (fine * 2)));
                return l;
            });
            at = On(1);
        }
        public void Close() { if (!at.Equals(first)) LineTo(first.X, first.Y); }

        public List<P2> Points(int fine)
        {
            var all = new List<P2>();
            foreach (var part in parts)
                foreach (var p in part(fine))
                    if (all.Count == 0 || !all[all.Count - 1].Equals(p)) all.Add(p);
            return all;
        }

        static bool Clockwise(List<P2> l)
        {
            double a = 0;
            for (int p = l.Count - 1, q = 0; q < l.Count; p = q++) a += l[p].X * l[q].Y - l[q].X * l[p].Y;
            return a * 0.5 < 0;
        }
        static void Tidy(List<P2> l)
        {
            var was = l[0];
            for (var i = 1; i <= l.Count; i++)
            {
                var k = i % l.Count;
                var p = l[k];
                double dx = p.X - was.X, dy = p.Y - was.Y;
                var big = Math.Max(Math.Max(Math.Abs(p.X), Math.Abs(p.Y)), Math.Max(Math.Abs(was.X), Math.Abs(was.Y)));
                if (dx * dx + dy * dy <= 1e-10 * 1e-10 * big * big) { l.RemoveAt(k); i--; continue; }
                was = p;
            }
        }
        /// The outline itself as triangles, without thickness: its corners, and three numbers a triangle.
        public (List<P2> points, List<int> faces) Flat(int fine, IReadOnlyList<Outline> holes)
        {
            static void Shut(List<P2> l) { if (l.Count > 2 && l[l.Count - 1].Equals(l[0])) l.RemoveAt(l.Count - 1); }
            var all = Points(fine);
            if (!Clockwise(all)) all.Reverse();
            Shut(all);
            var starts = new List<int>();
            foreach (var h in holes)
            {
                var l = h.Points(fine);
                if (Clockwise(l)) l.Reverse();
                Shut(l);
                starts.Add(all.Count);
                all.AddRange(l);
            }
            return (all, Ears.Cut(all, starts));
        }
        /// Which way a corner goes when its edges are moved out by one.
        static P2 Way(P2 at, P2 before, P2 after)
        {
            const double tiny = 2.220446049250313e-16;
            double px = at.X - before.X, py = at.Y - before.Y, nx = after.X - at.X, ny = after.Y - at.Y;
            var sq = px * px + py * py;
            double x, y, by;
            if (Math.Abs(px * ny - py * nx) > tiny)
            {
                double pl = Math.Sqrt(sq), nl = Math.Sqrt(nx * nx + ny * ny);
                double ax = before.X - py / pl, ay = before.Y + px / pl, bx = after.X - ny / nl, b_y = after.Y + nx / nl;
                var k = ((bx - ax) * ny - (b_y - ay) * nx) / (px * ny - py * nx);
                x = ax + px * k - at.X;
                y = ay + py * k - at.Y;
                var l = x * x + y * y;
                if (l <= 2) return new P2(x, y);
                by = Math.Sqrt(l / 2);
            }
            else
            {
                var on = px > tiny ? nx > tiny : px < -tiny ? nx < -tiny : Math.Sign(py) == Math.Sign(ny);
                (x, y, by) = on ? (-py, px, Math.Sqrt(sq)) : (px, py, Math.Sqrt(sq / 2));
            }
            return new P2(x / by, y / by);
        }

        /// The outline (x, y) pushed out `deep` along +z, with its edges rounded in `steps` steps: `thick` beyond both ends,
        /// `size` outwards, all of it moved by `offset` first.
        public Solid Push(double deep, double thick, double size, double offset, int steps, int fine)
        {
            var rim = Points(fine);
            var holes = new List<List<P2>>();
            foreach (var h in Holes) holes.Add(h.Points(fine));
            if (!Clockwise(rim))
            {
                rim.Reverse();
                foreach (var h in holes) if (Clockwise(h)) h.Reverse();
            }
            Tidy(rim);
            foreach (var h in holes) Tidy(h);
            var rings = new List<List<P2>> { rim };
            rings.AddRange(holes);
            var points = new List<P2>();
            var ways = new List<P2>();
            foreach (var ring in rings)
                for (var i = 0; i < ring.Count; i++)
                {
                    points.Add(ring[i]);
                    ways.Add(Way(ring[i], ring[(i + ring.Count - 1) % ring.Count], ring[(i + 1) % ring.Count]));
                }
            var n = points.Count;
            var all = new List<P3>();
            List<P2> Layer(double by, double z)
            {
                var l = new List<P2>(n);
                for (var i = 0; i < n; i++)
                {
                    l.Add(new P2(points[i].X + ways[i].X * by, points[i].Y + ways[i].Y * by));
                    all.Add(new P3(l[i].X, l[i].Y, z));
                }
                return l;
            }
            double Thick(int b) => thick * Math.Cos((double)b / steps * Math.PI / 2);
            double Wide(int b) => size * Math.Sin((double)b / steps * Math.PI / 2) + offset;
            List<P2> lid = null;
            for (var b = 0; b < steps; b++) { var l = Layer(Wide(b), -Thick(b)); lid ??= l; }
            var foot = Layer(size + offset, 0);
            lid ??= foot;
            Layer(size + offset, deep);
            for (var b = steps - 1; b >= 0; b--) Layer(Wide(b), deep + Thick(b));

            var starts = new List<int>();
            for (int r = 1, from = rim.Count; r < rings.Count; from += rings[r++].Count) starts.Add(from);
            var faces = Ears.Cut(lid, starts);
            var at = new List<float>();
            var uv = new List<float>();
            void Corner(P3 p, double u, double v) { at.Add((float)p.X); at.Add((float)p.Y); at.Add((float)p.Z); uv.Add((float)u); uv.Add((float)v); }
            void Lid(int a, int b, int c) { foreach (var i in new[] { a, b, c }) Corner(all[i], all[i].X, all[i].Y); }
            for (var i = 0; i < faces.Count; i += 3) Lid(faces[i + 2], faces[i + 1], faces[i]);
            var end = n * (1 + steps * 2);
            for (var i = 0; i < faces.Count; i += 3) Lid(faces[i] + end, faces[i + 1] + end, faces[i + 2] + end);
            var first = 0;
            foreach (var ring in rings)
            {
                for (var j = ring.Count - 1; j >= 0; j--)
                {
                    var k = j == 0 ? ring.Count - 1 : j - 1;
                    for (var s = 0; s < 1 + steps * 2; s++)
                    {
                        int a = first + j + n * s, b = first + k + n * s, c = b + n, d = a + n;
                        var flat = Math.Abs(all[a].Y - all[b].Y) < Math.Abs(all[a].X - all[b].X);
                        foreach (var i in new[] { a, b, d, b, c, d }) Corner(all[i], flat ? all[i].X : all[i].Y, 1 - all[i].Z);
                    }
                }
                first += ring.Count;
            }
            return new Solid { At = at.ToArray(), Uv = uv.ToArray() }.Smooth();
        }
    }
}
