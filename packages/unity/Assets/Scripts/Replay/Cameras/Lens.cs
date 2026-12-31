using System;

namespace PaidLeave.Replay
{
    /// A turn, as three.js has it: x, y, z, w.
    public struct Quat
    {
        public double x, y, z, w;
        public Quat(double x, double y, double z, double w) { this.x = x; this.y = y; this.z = z; this.w = w; }
        public static readonly Quat None = new Quat(0, 0, 0, 1);

        /// Turns in the order 'YXZ': the way a head goes, first round, then up or down, then on its side.
        public static Quat YXZ(double pitch, double yaw, double roll)
        {
            double c1 = Math.Cos(pitch / 2), s1 = Math.Sin(pitch / 2), c2 = Math.Cos(yaw / 2), s2 = Math.Sin(yaw / 2), c3 = Math.Cos(roll / 2), s3 = Math.Sin(roll / 2);
            return new Quat(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3);
        }
        /// The order three.js takes when none is named.
        public static Quat XYZ(double x, double y, double z)
        {
            double c1 = Math.Cos(x / 2), s1 = Math.Sin(x / 2), c2 = Math.Cos(y / 2), s2 = Math.Sin(y / 2), c3 = Math.Cos(z / 2), s3 = Math.Sin(z / 2);
            return new Quat(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3);
        }
        /// The turn whose three axes these are.
        public static Quat Axes(V3 x, V3 y, V3 z)
        {
            double m11 = x.x, m21 = x.y, m31 = x.z, m12 = y.x, m22 = y.y, m32 = y.z, m13 = z.x, m23 = z.y, m33 = z.z, trace = m11 + m22 + m33;
            if (trace > 0)
            {
                var s = 0.5 / Math.Sqrt(trace + 1);
                return new Quat((m32 - m23) * s, (m13 - m31) * s, (m21 - m12) * s, 0.25 / s);
            }
            if (m11 > m22 && m11 > m33)
            {
                var s = 2 * Math.Sqrt(1 + m11 - m22 - m33);
                return new Quat(0.25 * s, (m12 + m21) / s, (m13 + m31) / s, (m32 - m23) / s);
            }
            if (m22 > m33)
            {
                var s = 2 * Math.Sqrt(1 + m22 - m11 - m33);
                return new Quat((m12 + m21) / s, 0.25 * s, (m23 + m32) / s, (m13 - m31) / s);
            }
            else
            {
                var s = 2 * Math.Sqrt(1 + m33 - m11 - m22);
                return new Quat((m13 + m31) / s, (m23 + m32) / s, 0.25 * s, (m21 - m12) / s);
            }
        }
        /// How a camera at `eye` is turned when it looks at `target`, the right way up.
        public static Quat Look(V3 eye, V3 target)
        {
            var up = new V3(0, 1, 0);
            var z = eye - target;
            if (V3.Dot(z, z) == 0) z.z = 1;
            z = z.Unit();
            var x = V3.Cross(up, z);
            if (V3.Dot(x, x) == 0)
            {
                z.z += 0.0001;
                z = z.Unit();
                x = V3.Cross(up, z);
            }
            x = x.Unit();
            return Axes(x, V3.Cross(z, x), z);
        }
        /// First `b`, then `a`.
        public static Quat operator *(Quat a, Quat b) => new Quat(
            a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y, a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
            a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z);
        public static V3 operator *(Quat q, V3 v)
        {
            double tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x);
            return new V3(v.x + q.w * tx + q.y * tz - q.z * ty, v.y + q.w * ty + q.z * tx - q.x * tz, v.z + q.w * tz + q.x * ty - q.y * tx);
        }
        public static Quat Slerp(Quat a, Quat b, double t)
        {
            var dot = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
            if (dot < 0) { b = new Quat(-b.x, -b.y, -b.z, -b.w); dot = -dot; }
            var s = 1 - t;
            var close = dot >= 0.9995;
            if (!close)
            {
                double theta = Math.Acos(dot), sin = Math.Sin(theta);
                s = Math.Sin(s * theta) / sin;
                t = Math.Sin(t * theta) / sin;
            }
            var q = new Quat(a.x * s + b.x * t, a.y * s + b.y * t, a.z * s + b.z * t, a.w * s + b.w * t);
            if (!close) return q;
            var l = Math.Sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
            if (l == 0) return None;
            l = 1 / l;
            return new Quat(q.x * l, q.y * l, q.z * l, q.w * l);
        }
    }

    /// 4 by 4 numbers, column by column as three.js keeps them.
    public static class Mat
    {
        public static double[] Compose(V3 at, Quat q, V3 size)
        {
            double x2 = q.x + q.x, y2 = q.y + q.y, z2 = q.z + q.z, xx = q.x * x2, xy = q.x * y2, xz = q.x * z2, yy = q.y * y2, yz = q.y * z2, zz = q.z * z2;
            double wx = q.w * x2, wy = q.w * y2, wz = q.w * z2;
            return new[]
            {
                (1 - (yy + zz)) * size.x, (xy + wz) * size.x, (xz - wy) * size.x, 0, (xy - wz) * size.y, (1 - (xx + zz)) * size.y, (yz + wx) * size.y, 0,
                (xz + wy) * size.z, (yz - wx) * size.z, (1 - (xx + yy)) * size.z, 0, at.x, at.y, at.z, 1,
            };
        }
        public static double[] Times(double[] a, double[] b)
        {
            var o = new double[16];
            for (var c = 0; c < 4; c++)
                for (var r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
            return o;
        }
        /// All noughts when there is no way back.
        public static double[] Inverse(double[] m)
        {
            double n11 = m[0], n21 = m[1], n31 = m[2], n41 = m[3], n12 = m[4], n22 = m[5], n32 = m[6], n42 = m[7];
            double n13 = m[8], n23 = m[9], n33 = m[10], n43 = m[11], n14 = m[12], n24 = m[13], n34 = m[14], n44 = m[15];
            double t1 = n11 * n22 - n21 * n12, t2 = n11 * n32 - n31 * n12, t3 = n11 * n42 - n41 * n12, t4 = n21 * n32 - n31 * n22, t5 = n21 * n42 - n41 * n22, t6 = n31 * n42 - n41 * n32;
            double t7 = n13 * n24 - n23 * n14, t8 = n13 * n34 - n33 * n14, t9 = n13 * n44 - n43 * n14, t10 = n23 * n34 - n33 * n24, t11 = n23 * n44 - n43 * n24, t12 = n33 * n44 - n43 * n34;
            var det = t1 * t12 - t2 * t11 + t3 * t10 + t4 * t9 - t5 * t8 + t6 * t7;
            if (det == 0) return new double[16];
            var d = 1 / det;
            return new[]
            {
                (n22 * t12 - n32 * t11 + n42 * t10) * d, (n31 * t11 - n21 * t12 - n41 * t10) * d, (n24 * t6 - n34 * t5 + n44 * t4) * d, (n33 * t5 - n23 * t6 - n43 * t4) * d,
                (n32 * t9 - n12 * t12 - n42 * t8) * d, (n11 * t12 - n31 * t9 + n41 * t8) * d, (n34 * t3 - n14 * t6 - n44 * t2) * d, (n13 * t6 - n33 * t3 + n43 * t2) * d,
                (n12 * t11 - n22 * t9 + n42 * t7) * d, (n21 * t9 - n11 * t11 - n41 * t7) * d, (n14 * t5 - n24 * t3 + n44 * t1) * d, (n23 * t3 - n13 * t5 - n43 * t1) * d,
                (n22 * t8 - n12 * t10 - n32 * t7) * d, (n11 * t10 - n21 * t8 + n31 * t7) * d, (n24 * t2 - n14 * t4 - n34 * t1) * d, (n13 * t4 - n23 * t2 + n33 * t1) * d,
            };
        }
        /// Where a point goes.
        public static V3 Point(double[] e, V3 p)
        {
            var w = 1 / (e[3] * p.x + e[7] * p.y + e[11] * p.z + e[15]);
            return new V3((e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12]) * w, (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) * w, (e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]) * w);
        }
        /// Which way a direction goes, one long.
        public static V3 Way(double[] e, V3 p) =>
            new V3(e[0] * p.x + e[4] * p.y + e[8] * p.z, e[1] * p.x + e[5] * p.y + e[9] * p.z, e[2] * p.x + e[6] * p.y + e[10] * p.z).Unit();
        /// The most it stretches anything.
        public static double Stretch(double[] e) => Math.Sqrt(Math.Max(Math.Max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6]), e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
    }

    /// The camera, as plain numbers in the game's own space: metres, y up, looking down its own -z. LensUnity puts it on
    /// a camera of Unity's.
    public sealed class Lens
    {
        public V3 pos;
        public Quat turn = Quat.None;
        /// Up and down, in degrees.
        public double fov = 50, aspect = 1, near = 0.1, far = 2000;

        public Lens Copy() => (Lens)MemberwiseClone();
        public void LookAt(V3 at) => turn = Quat.Look(pos, at);
        public double[] World() => Mat.Compose(pos, turn, new V3(1, 1, 1));
        /// The sight line through a spot of the picture: -1 to 1 across and up.
        public SightLine Through(double x, double y)
        {
            double top = near * Math.Tan(Math.PI / 180 * 0.5 * fov), high = 2 * top, wide = aspect * high, left = -0.5 * wide, right = left + wide, bottom = top - high;
            var screen = new double[16];
            screen[0] = 2 * near / (right - left);
            screen[5] = 2 * near / (top - bottom);
            screen[8] = (right + left) / (right - left);
            screen[9] = (top + bottom) / (top - bottom);
            screen[10] = -(far + near) / (far - near);
            screen[14] = -2 * far * near / (far - near);
            screen[11] = -1;
            var p = Mat.Point(World(), Mat.Point(Mat.Inverse(screen), new V3(x, y, 0.5)));
            return new SightLine(pos, (p - pos).Unit());
        }
    }
}
