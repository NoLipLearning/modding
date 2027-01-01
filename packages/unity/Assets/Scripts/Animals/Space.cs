using System;
using System.Runtime.CompilerServices;
using static PaidLeave.Animals.Sums;

namespace PaidLeave.Animals
{
    // Points, turns and matrices the way three.js works them out, without Unity. Right-handed, as the game's drawing is.
    public struct V3
    {
        public double x, y, z;
        public static readonly V3 Up = new V3(0, 1, 0), One = new V3(1, 1, 1);
        public V3(double x, double y, double z) { this.x = x; this.y = y; this.z = z; }
        public static V3 At(double[] a, int i) => new V3(a[i], a[i + 1], a[i + 2]);
        public void To(double[] a, int i) { a[i] = x; a[i + 1] = y; a[i + 2] = z; }
        public double this[int axis]
        {
            get => axis == 0 ? x : axis == 1 ? y : z;
            set { if (axis == 0) x = value; else if (axis == 1) y = value; else z = value; }
        }
        public static V3 operator +(V3 a, V3 b) => new V3(a.x + b.x, a.y + b.y, a.z + b.z);
        public static V3 operator -(V3 a, V3 b) => new V3(a.x - b.x, a.y - b.y, a.z - b.z);
        public static V3 operator *(V3 a, double k) => new V3(a.x * k, a.y * k, a.z * k);
        public static double Dot(V3 a, V3 b) => a.x * b.x + a.y * b.y + a.z * b.z;
        public static V3 Cross(V3 a, V3 b) => new V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
        public double Length => Math.Sqrt(x * x + y * y + z * z);
        public V3 Unit { get { var l = Length; return this * (1 / (l == 0 || double.IsNaN(l) ? 1 : l)); } }
        public static double Far(V3 a, V3 b) => Math.Sqrt(Far2(a, b));
        public static double Far2(V3 a, V3 b)
        {
            double dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
            return dx * dx + dy * dy + dz * dz;
        }
        public static V3 Mix(V3 a, V3 b, double t) => new V3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
        public V3 Turned(in Turn q)
        {
            double tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
            return new V3(x + q.w * tx + q.y * tz - q.z * ty, y + q.w * ty + q.z * tx - q.x * tz, z + q.w * tz + q.x * ty - q.y * tx);
        }
    }

    /// A quaternion.
    public struct Turn
    {
        public double x, y, z, w;
        public static readonly Turn None = new Turn(0, 0, 0, 1);
        public Turn(double x, double y, double z, double w) { this.x = x; this.y = y; this.z = z; this.w = w; }
        public static Turn operator *(in Turn a, in Turn b) => new Turn(
            a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y,
            a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
            a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x,
            a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z);
        /// Tipped (x), turned (y) and rolled (z): in the order YXZ.
        public static Turn Of(double x, double y = 0, double z = 0)
        {
            double c1 = Cos(x / 2), c2 = Cos(y / 2), c3 = Cos(z / 2), s1 = Sin(x / 2), s2 = Sin(y / 2), s3 = Sin(z / 2);
            return new Turn(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3);
        }
        public static Turn Round(V3 axis, double angle)
        {
            var s = Sin(angle / 2);
            return new Turn(axis.x * s, axis.y * s, axis.z * s, Cos(angle / 2));
        }
        Turn Unit
        {
            get
            {
                var l = Math.Sqrt(x * x + y * y + z * z + w * w);
                if (l == 0) return None;
                l = 1 / l;
                return new Turn(x * l, y * l, z * l, w * l);
            }
        }
        /// The shortest way from one direction to another.
        public static Turn Between(V3 a, V3 b)
        {
            var r = V3.Dot(a, b) + 1;
            if (r < 1e-8) return (Math.Abs(a.x) > Math.Abs(a.z) ? new Turn(-a.y, a.x, 0, 0) : new Turn(0, -a.z, a.y, 0)).Unit;
            return new Turn(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x, r).Unit;
        }
        public static Turn Of(in M4 m)
        {
            var trace = m.xx + m.yy + m.zz;
            if (trace > 0)
            {
                var s = 0.5 / Math.Sqrt(trace + 1);
                return new Turn((m.yz - m.zy) * s, (m.zx - m.xz) * s, (m.xy - m.yx) * s, 0.25 / s);
            }
            if (m.xx > m.yy && m.xx > m.zz)
            {
                var s = 2 * Math.Sqrt(1 + m.xx - m.yy - m.zz);
                return new Turn(0.25 * s, (m.yx + m.xy) / s, (m.zx + m.xz) / s, (m.yz - m.zy) / s);
            }
            if (m.yy > m.zz)
            {
                var s = 2 * Math.Sqrt(1 + m.yy - m.xx - m.zz);
                return new Turn((m.yx + m.xy) / s, 0.25 * s, (m.zy + m.yz) / s, (m.zx - m.xz) / s);
            }
            else
            {
                var s = 2 * Math.Sqrt(1 + m.zz - m.xx - m.yy);
                return new Turn((m.zx + m.xz) / s, (m.zy + m.yz) / s, 0.25 * s, (m.xy - m.yx) / s);
            }
        }
        public static Turn Slerp(in Turn a, Turn b, double t)
        {
            var dot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
            if (dot < 0)
            {
                b = new Turn(-b.x, -b.y, -b.z, -b.w);
                dot = -dot;
            }
            var s = 1 - t;
            if (dot >= 0.9995) return new Turn(a.x * s + b.x * t, a.y * s + b.y * t, a.z * s + b.z * t, a.w * s + b.w * t).Unit;
            var theta = Acos(dot);
            var sin = Sin(theta);
            s = Sin(s * theta) / sin;
            t = Sin(t * theta) / sin;
            return new Turn(a.x * s + b.x * t, a.y * s + b.y * t, a.z * s + b.z * t, a.w * s + b.w * t);
        }
    }

    /// Where something is, how it is turned and how large it is. `xy` is how far its own x goes along y.
    public struct M4
    {
        public double xx, xy, xz, yx, yy, yz, zx, zy, zz, tx, ty, tz;
        public static readonly M4 None = Scale(1, 1, 1);
        public static M4 Scale(double x, double y, double z) { var m = default(M4); m.xx = x; m.yy = y; m.zz = z; return m; }
        public static M4 Move(double x, double y, double z)
        {
            var m = default(M4);
            m.xx = m.yy = m.zz = 1;
            m.tx = x;
            m.ty = y;
            m.tz = z;
            return m;
        }
        public static M4 Move(V3 p) => Move(p.x, p.y, p.z);
        public static M4 Back(V3 p) => Move(-p.x, -p.y, -p.z);
        public static M4 Axes(V3 x, V3 y, V3 z, V3 at = default)
        {
            M4 m;
            m.xx = x.x; m.xy = x.y; m.xz = x.z;
            m.yx = y.x; m.yy = y.y; m.yz = y.z;
            m.zx = z.x; m.zy = z.y; m.zz = z.z;
            m.tx = at.x; m.ty = at.y; m.tz = at.z;
            return m;
        }
        public static M4 Of(V3 p, in Turn q, V3 s)
        {
            double x2 = q.x + q.x, y2 = q.y + q.y, z2 = q.z + q.z;
            double xx = q.x * x2, xy = q.x * y2, xz = q.x * z2, yy = q.y * y2, yz = q.y * z2, zz = q.z * z2, wx = q.w * x2, wy = q.w * y2, wz = q.w * z2;
            M4 m;
            m.xx = (1 - (yy + zz)) * s.x; m.xy = (xy + wz) * s.x; m.xz = (xz - wy) * s.x;
            m.yx = (xy - wz) * s.y; m.yy = (1 - (xx + zz)) * s.y; m.yz = (yz + wx) * s.y;
            m.zx = (xz + wy) * s.z; m.zy = (yz - wx) * s.z; m.zz = (1 - (xx + yy)) * s.z;
            m.tx = p.x; m.ty = p.y; m.tz = p.z;
            return m;
        }
        /// Tipped, turned and rolled (in the order YXZ), then made larger, at `p`.
        public static M4 Of(double x, double y, double z, V3 s, V3 p)
        {
            double a = Cos(x), b = Sin(x), c = Cos(y), d = Sin(y), e = Cos(z), f = Sin(z);
            double ce = c * e, cf = c * f, de = d * e, df = d * f;
            M4 m;
            m.xx = (ce + df * b) * s.x; m.xy = a * f * s.x; m.xz = (cf * b - de) * s.x;
            m.yx = (de * b - cf) * s.y; m.yy = a * e * s.y; m.yz = (df + ce * b) * s.y;
            m.zx = a * d * s.z; m.zy = -b * s.z; m.zz = a * c * s.z;
            m.tx = p.x; m.ty = p.y; m.tz = p.z;
            return m;
        }
        public static M4 operator *(in M4 a, in M4 b)
        {
            M4 m;
            m.xx = a.xx * b.xx + a.yx * b.xy + a.zx * b.xz;
            m.xy = a.xy * b.xx + a.yy * b.xy + a.zy * b.xz;
            m.xz = a.xz * b.xx + a.yz * b.xy + a.zz * b.xz;
            m.yx = a.xx * b.yx + a.yx * b.yy + a.zx * b.yz;
            m.yy = a.xy * b.yx + a.yy * b.yy + a.zy * b.yz;
            m.yz = a.xz * b.yx + a.yz * b.yy + a.zz * b.yz;
            m.zx = a.xx * b.zx + a.yx * b.zy + a.zx * b.zz;
            m.zy = a.xy * b.zx + a.yy * b.zy + a.zy * b.zz;
            m.zz = a.xz * b.zx + a.yz * b.zy + a.zz * b.zz;
            m.tx = a.xx * b.tx + a.yx * b.ty + a.zx * b.tz + a.tx;
            m.ty = a.xy * b.tx + a.yy * b.ty + a.zy * b.tz + a.ty;
            m.tz = a.xz * b.tx + a.yz * b.ty + a.zz * b.tz + a.tz;
            return m;
        }
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        public static V3 operator *(in M4 m, V3 p) => new V3(
            m.xx * p.x + m.yx * p.y + m.zx * p.z + m.tx,
            m.xy * p.x + m.yy * p.y + m.zy * p.z + m.ty,
            m.xz * p.x + m.yz * p.y + m.zz * p.z + m.tz);
        /// A direction carried along.
        public V3 Along(V3 p) => new V3(xx * p.x + yx * p.y + zx * p.z, xy * p.x + yy * p.y + zy * p.z, xz * p.x + yz * p.y + zz * p.z).Unit;
        public V3 At => new V3(tx, ty, tz);
        public M4 Inverse
        {
            get
            {
                double t1 = xx * yy - xy * yx, t2 = xx * yz - xz * yx, t4 = xy * yz - xz * yy;
                double t7 = zx * ty - zy * tx, t8 = zx * tz - zz * tx, t10 = zy * tz - zz * ty;
                var det = t1 * zz - t2 * zy + t4 * zx;
                if (det == 0) return default;
                det = 1 / det;
                M4 m;
                m.xx = (yy * zz - yz * zy) * det;
                m.xy = (xz * zy - xy * zz) * det;
                m.xz = t4 * det;
                m.yx = (yz * zx - yx * zz) * det;
                m.yy = (xx * zz - xz * zx) * det;
                m.yz = -t2 * det;
                m.zx = (yx * zy - yy * zx) * det;
                m.zy = (xy * zx - xx * zy) * det;
                m.zz = t1 * det;
                m.tx = (yy * t8 - yx * t10 - yz * t7) * det;
                m.ty = (xx * t10 - xy * t8 + xz * t7) * det;
                m.tz = (ty * t2 - tx * t4 - tz * t1) * det;
                return m;
            }
        }
        /// Turned round its corner, for something that is only turned.
        public M4 Flipped
        {
            get
            {
                M4 m;
                m.xx = xx; m.xy = yx; m.xz = zx;
                m.yx = xy; m.yy = yy; m.yz = zy;
                m.zx = xz; m.zy = yz; m.zz = zz;
                m.tx = m.ty = m.tz = 0;
                return m;
            }
        }
        public void Apart(out V3 p, out Turn q)
        {
            p = At;
            var det = xx * (yy * zz - zy * yz) - yx * (xy * zz - zy * xz) + zx * (xy * yz - yy * xz);
            if (det == 0) { q = Turn.None; return; }
            double sx = Math.Sqrt(xx * xx + xy * xy + xz * xz), sy = Math.Sqrt(yx * yx + yy * yy + yz * yz), sz = Math.Sqrt(zx * zx + zy * zy + zz * zz);
            if (det < 0) sx = -sx;
            (sx, sy, sz) = (1 / sx, 1 / sy, 1 / sz);
            var m = default(M4);
            m.xx = xx * sx; m.xy = xy * sx; m.xz = xz * sx;
            m.yx = yx * sy; m.yy = yy * sy; m.yz = yz * sy;
            m.zx = zx * sz; m.zy = zy * sz; m.zz = zz * sz;
            q = Turn.Of(m);
        }
        /// As three.js keeps it: a column at a time.
        public int To(double[] a, int i)
        {
            a[i] = xx; a[i + 1] = xy; a[i + 2] = xz; a[i + 3] = 0;
            a[i + 4] = yx; a[i + 5] = yy; a[i + 6] = yz; a[i + 7] = 0;
            a[i + 8] = zx; a[i + 9] = zy; a[i + 10] = zz; a[i + 11] = 0;
            a[i + 12] = tx; a[i + 13] = ty; a[i + 14] = tz; a[i + 15] = 1;
            return i + 16;
        }
        public static M4 From(double[] a, int i) => Axes(V3.At(a, i), V3.At(a, i + 4), V3.At(a, i + 8), V3.At(a, i + 12));
    }
}
