using System;
using System.Collections.Generic;

namespace PaidLeave.Shapes
{
    /// Triangles with a normal and a picture place (u, v) at every corner: what everything that is drawn is made of.
    /// The makers below give the same corners, in the same order, as the shapes of three.js they replace, so whatever
    /// is told by a corner's number (dents, cuts, what comes off) still means the same one. No Unity in here.
    public sealed class Solid
    {
        public float[] At, Out, Uv;
        /// Three corners a triangle, or null: every three in a row are one.
        public int[] Index;
        public int Count => At.Length / 3;

        sealed class Making
        {
            public readonly List<float> At = new List<float>(), Out = new List<float>(), Uv = new List<float>();
            public readonly List<int> Index = new List<int>();
            public int Count => At.Count / 3;
            public void Corner(double x, double y, double z, double nx, double ny, double nz, double u, double v)
            {
                At.Add((float)x); At.Add((float)y); At.Add((float)z);
                Out.Add((float)nx); Out.Add((float)ny); Out.Add((float)nz);
                Uv.Add((float)u); Uv.Add((float)v);
            }
            public void Face(int a, int b, int c) { Index.Add(a); Index.Add(b); Index.Add(c); }
            public Solid Done() => new Solid { At = At.ToArray(), Out = Out.ToArray(), Uv = Uv.ToArray(), Index = Index.ToArray() };
        }

        public P3 Corner(int i) => new P3(At[i * 3], At[i * 3 + 1], At[i * 3 + 2]);
        void Put(float[] to, int i, P3 p) { to[i * 3] = (float)p.X; to[i * 3 + 1] = (float)p.Y; to[i * 3 + 2] = (float)p.Z; }

        public Solid Move(Place m)
        {
            for (var i = 0; i < Count; i++)
            {
                Put(At, i, m.Point(Corner(i)));
                Put(Out, i, m.Turn(new P3(Out[i * 3], Out[i * 3 + 1], Out[i * 3 + 2])).Unit);
            }
            return this;
        }
        public Solid Copy() => new Solid { At = (float[])At.Clone(), Out = (float[])Out?.Clone(), Uv = (float[])Uv.Clone(), Index = Index };
        /// Bigger or smaller along each axis.
        public Solid Stretch(double x, double y, double z)
        {
            for (var i = 0; i < Count; i++)
            {
                Put(At, i, new P3(At[i * 3] * x, At[i * 3 + 1] * y, At[i * 3 + 2] * z));
                Put(Out, i, new P3(Out[i * 3] / x, Out[i * 3 + 1] / y, Out[i * 3 + 2] / z).Unit);
            }
            return this;
        }
        public (P3 least, P3 most) Bounds()
        {
            double x0 = double.MaxValue, y0 = x0, z0 = x0, x1 = -x0, y1 = -x0, z1 = -x0;
            for (var i = 0; i < Count; i++)
            {
                var p = Corner(i);
                x0 = Math.Min(x0, p.X); y0 = Math.Min(y0, p.Y); z0 = Math.Min(z0, p.Z);
                x1 = Math.Max(x1, p.X); y1 = Math.Max(y1, p.Y); z1 = Math.Max(z1, p.Z);
            }
            return (new P3(x0, y0, z0), new P3(x1, y1, z1));
        }
        /// Every corner somewhere else. The normals are left as they were: see `Smooth`.
        public Solid Bend(Func<P3, P3> to)
        {
            for (var i = 0; i < Count; i++) Put(At, i, to(Corner(i)));
            return this;
        }
        /// Normals from the triangles as they lie now; corners that are shared get the middle of their faces.
        public Solid Smooth()
        {
            Out = new float[At.Length];
            var n = Index?.Length ?? Count;
            for (var i = 0; i < n; i += 3)
            {
                var (a, b, c) = Index == null ? (i, i + 1, i + 2) : (Index[i], Index[i + 1], Index[i + 2]);
                var f = P3.Cross(Corner(c) - Corner(b), Corner(a) - Corner(b));
                void Lean(int k) => Put(Out, k, new P3(Out[k * 3], Out[k * 3 + 1], Out[k * 3 + 2]) + f);
                Lean(a); Lean(b); Lean(c);
            }
            for (var i = 0; i < Count; i++) Put(Out, i, new P3(Out[i * 3], Out[i * 3 + 1], Out[i * 3 + 2]).Unit);
            return this;
        }
        /// Every triangle with corners of its own.
        public Solid Loose()
        {
            if (Index == null) return this;
            var n = Index.Length;
            var to = new Solid { At = new float[n * 3], Out = new float[n * 3], Uv = new float[n * 2] };
            for (var i = 0; i < n; i++)
            {
                Array.Copy(At, Index[i] * 3, to.At, i * 3, 3);
                Array.Copy(Out, Index[i] * 3, to.Out, i * 3, 3);
                Array.Copy(Uv, Index[i] * 2, to.Uv, i * 2, 2);
            }
            return to;
        }
        public static Solid Together(IReadOnlyList<Solid> all)
        {
            var n = 0;
            foreach (var s in all) n += s.Count;
            var to = new Solid { At = new float[n * 3], Out = new float[n * 3], Uv = new float[n * 2] };
            n = 0;
            foreach (var s in all)
            {
                if (s.Index != null) throw new ArgumentException("only loose triangles go together");
                s.At.CopyTo(to.At, n * 3); s.Out.CopyTo(to.Out, n * 3); s.Uv.CopyTo(to.Uv, n * 2);
                n += s.Count;
            }
            return to;
        }

        public static Solid Box(double w, double h, double d, int nx = 1, int ny = 1, int nz = 1)
        {
            var m = new Making();
            // `at` turns (across, down, out) into (x, y, z).
            void Side(double wide, double high, double deep, int gx, int gy, int us, int vs, Func<double, double, double, P3> at)
            {
                double sw = wide / gx, sh = high / gy, hw = wide / 2, hh = high / 2, hd = deep / 2;
                var from = m.Count;
                var n = at(0, 0, deep > 0 ? 1 : -1);
                for (var j = 0; j <= gy; j++)
                    for (var i = 0; i <= gx; i++)
                    {
                        var p = at((i * sw - hw) * us, (j * sh - hh) * vs, hd);
                        m.Corner(p.X, p.Y, p.Z, n.X, n.Y, n.Z, (double)i / gx, 1 - (double)j / gy);
                    }
                Grid(m, from, gx, gy);
            }
            Side(d, h, w, nz, ny, -1, -1, (u, v, o) => new P3(o, v, u));
            Side(d, h, -w, nz, ny, 1, -1, (u, v, o) => new P3(o, v, u));
            Side(w, d, h, nx, nz, 1, 1, (u, v, o) => new P3(u, o, v));
            Side(w, d, -h, nx, nz, 1, -1, (u, v, o) => new P3(u, o, v));
            Side(w, h, d, nx, ny, 1, -1, (u, v, o) => new P3(u, v, o));
            Side(w, h, -d, nx, ny, -1, -1, (u, v, o) => new P3(u, v, o));
            return m.Done();
        }
        static void Grid(Making m, int from, int gx, int gy)
        {
            for (var j = 0; j < gy; j++)
                for (var i = 0; i < gx; i++)
                {
                    int a = from + i + (gx + 1) * j, b = a + gx + 1;
                    m.Face(a, b, a + 1);
                    m.Face(b, b + 1, a + 1);
                }
        }
        /// Flat, facing +z.
        public static Solid Plane(double w, double h, int nx = 1, int ny = 1)
        {
            var m = new Making();
            for (var j = 0; j <= ny; j++)
                for (var i = 0; i <= nx; i++)
                    m.Corner(i * (w / nx) - w / 2, -(j * (h / ny) - h / 2), 0, 0, 0, 1, (double)i / nx, 1 - (double)j / ny);
            Grid(m, 0, nx, ny);
            return m.Done();
        }
        /// Standing along y, `top` and `foot` wide (radius).
        public static Solid Cylinder(double top, double foot, double h, int seg, bool open = false)
        {
            var m = new Making();
            var slope = (foot - top) / h;
            for (var j = 0; j <= 1; j++)
            {
                var r = j * (foot - top) + top;
                for (var i = 0; i <= seg; i++)
                {
                    var u = (double)i / seg;
                    double s = Math.Sin(u * Math.PI * 2), c = Math.Cos(u * Math.PI * 2);
                    var n = new P3(s, slope, c).Unit;
                    m.Corner(r * s, -j * h + h / 2, r * c, n.X, n.Y, n.Z, u, 1 - j);
                }
            }
            for (var i = 0; i < seg; i++)
            {
                if (top > 0) m.Face(i, seg + 1 + i, i + 1);
                if (foot > 0) m.Face(seg + 1 + i, seg + 2 + i, i + 1);
            }
            if (open) return m.Done();
            void Lid(double r, int up)
            {
                var mid = m.Count;
                for (var i = 0; i < seg; i++) m.Corner(0, h / 2 * up, 0, 0, up, 0, 0.5, 0.5);
                for (var i = 0; i <= seg; i++)
                {
                    var a = (double)i / seg * Math.PI * 2;
                    double c = Math.Cos(a), s = Math.Sin(a);
                    m.Corner(r * s, h / 2 * up, r * c, 0, up, 0, c * 0.5 + 0.5, s * 0.5 * up + 0.5);
                }
                for (var i = 0; i < seg; i++)
                    if (up > 0) m.Face(mid + seg + i, mid + seg + i + 1, mid + i);
                    else m.Face(mid + seg + i + 1, mid + seg + i, mid + i);
            }
            if (top > 0) Lid(top, 1);
            if (foot > 0) Lid(foot, -1);
            return m.Done();
        }
        /// A ring, or `arc` of one, standing in x and y: `r` to the middle of the tube, `tube` thick (radius).
        public static Solid Torus(double r, double tube, int around, int along, double arc = Math.PI * 2)
        {
            var m = new Making();
            for (var j = 0; j <= around; j++)
            {
                var v = (double)j / around * (Math.PI * 2);
                for (var i = 0; i <= along; i++)
                {
                    var u = (double)i / along * arc;
                    var p = new P3((r + tube * Math.Cos(v)) * Math.Cos(u), (r + tube * Math.Cos(v)) * Math.Sin(u), tube * Math.Sin(v));
                    var n = (p - new P3(r * Math.Cos(u), r * Math.Sin(u), 0)).Unit;
                    m.Corner(p.X, p.Y, p.Z, n.X, n.Y, n.Z, (double)i / along, (double)j / around);
                }
            }
            for (var j = 1; j <= around; j++)
                for (var i = 1; i <= along; i++)
                {
                    int a = (along + 1) * j + i - 1, b = (along + 1) * (j - 1) + i - 1;
                    m.Face(a, b, a + 1);
                    m.Face(b, b + 1, a + 1);
                }
            return m.Done();
        }
        public static Solid Sphere(double r, int wide, int high)
        {
            var m = new Making();
            for (var j = 0; j <= high; j++)
            {
                var v = (double)j / high;
                var y = r * Math.Cos(v * Math.PI);
                var ring = Math.Sqrt(r * r - y * y);
                var shift = j == 0 ? 0.5 / wide : j == high ? -0.5 / wide : 0;
                for (var i = 0; i <= wide; i++)
                {
                    var u = (double)i / wide;
                    var p = new P3(-ring * Math.Cos(u * Math.PI * 2), y, ring * Math.Sin(u * Math.PI * 2));
                    var n = p.Unit;
                    m.Corner(p.X, p.Y, p.Z, n.X, n.Y, n.Z, u + shift, 1 - v);
                }
            }
            for (var j = 0; j < high; j++)
                for (var i = 0; i < wide; i++)
                {
                    int b = j * (wide + 1) + i, a = b + 1, c = b + wide + 1, d = c + 1;
                    if (j != 0) m.Face(a, b, d);
                    if (j != high - 1) m.Face(b, c, d);
                }
            return m.Done();
        }
        /// A flat disc facing +z.
        public static Solid Circle(double r, int seg)
        {
            var m = new Making();
            m.Corner(0, 0, 0, 0, 0, 1, 0.5, 0.5);
            for (var i = 0; i <= seg; i++)
            {
                var a = (double)i / seg * (Math.PI * 2);
                double x = r * Math.Cos(a), y = r * Math.Sin(a);
                m.Corner(x, y, 0, 0, 0, 1, (x / r + 1) / 2, (y / r + 1) / 2);
            }
            for (var i = 1; i <= seg; i++) m.Face(i, i + 1, 0);
            return m.Done();
        }
        /// An outline (how far out, how high) turned once round y, as on a lathe.
        public static Solid Lathe(IReadOnlyList<P2> line, int seg)
        {
            var m = new Making();
            var last = line.Count - 1;
            var turned = new P3[line.Count];
            var was = new P3(0, 0, 0);
            for (var j = 0; j <= last; j++)
            {
                if (j == last) { turned[j] = was.Unit; break; }
                var n = new P3(line[j + 1].Y - line[j].Y, -(line[j + 1].X - line[j].X), 0);
                turned[j] = (j == 0 ? n : n + was).Unit;
                was = n;
            }
            for (var i = 0; i <= seg; i++)
            {
                var a = i * (1.0 / seg) * (Math.PI * 2);
                double s = Math.Sin(a), c = Math.Cos(a);
                for (var j = 0; j <= last; j++)
                    m.Corner(line[j].X * s, line[j].Y, line[j].X * c, turned[j].X * s, turned[j].Y, turned[j].X * c, (double)i / seg, (double)j / last);
            }
            for (var i = 0; i < seg; i++)
                for (var j = 0; j < last; j++)
                {
                    int a = j + i * line.Count, b = a + line.Count;
                    m.Face(a, b, a + 1);
                    m.Face(b + 1, a + 1, b);
                }
            return m.Done();
        }
    }
}
