using System;

namespace PaidLeave.Shapes
{
    /// A point on a flat outline.
    public readonly struct P2 : IEquatable<P2>
    {
        public readonly double X, Y;
        public P2(double x, double y) { X = x; Y = y; }
        public bool Equals(P2 o) => X == o.X && Y == o.Y;
    }

    /// A point or a direction. In doubles, as the shapes were always worked out; only what is drawn is rounded (`Solid`).
    public readonly struct P3
    {
        public readonly double X, Y, Z;
        public P3(double x, double y, double z) { X = x; Y = y; Z = z; }
        public static P3 operator +(P3 a, P3 b) => new P3(a.X + b.X, a.Y + b.Y, a.Z + b.Z);
        public static P3 operator -(P3 a, P3 b) => new P3(a.X - b.X, a.Y - b.Y, a.Z - b.Z);
        public static P3 operator *(P3 a, double k) => new P3(a.X * k, a.Y * k, a.Z * k);
        public static double Dot(P3 a, P3 b) => a.X * b.X + a.Y * b.Y + a.Z * b.Z;
        public static P3 Cross(P3 a, P3 b) => new P3(a.Y * b.Z - a.Z * b.Y, a.Z * b.X - a.X * b.Z, a.X * b.Y - a.Y * b.X);
        public double Length => Math.Sqrt(X * X + Y * Y + Z * Z);
        public P3 Unit { get { var l = Length; return this * (1 / (l == 0 ? 1 : l)); } }
        public P3 AtZ(double z) => new P3(X, Y, z);
    }

    /// Turned, then moved. (Nothing is ever stretched, so a direction turns the same way a point does.)
    public readonly struct Place
    {
        // Rows: xx xy xz x / yx yy yz y / zx zy zz z.
        readonly double xx, xy, xz, yx, yy, yz, zx, zy, zz;
        public readonly P3 At;
        Place(double xx, double xy, double xz, double yx, double yy, double yz, double zx, double zy, double zz, P3 at)
        {
            (this.xx, this.xy, this.xz, this.yx, this.yy, this.yz, this.zx, this.zy, this.zz, At) = (xx, xy, xz, yx, yy, yz, zx, zy, zz, at);
        }
        public P3 Turn(P3 p) => new P3(xx * p.X + xy * p.Y + xz * p.Z, yx * p.X + yy * p.Y + yz * p.Z, zx * p.X + zy * p.Y + zz * p.Z);
        public P3 Point(P3 p) => Turn(p) + At;

        static Place Spun(double x, double y, double z, double w, P3 at)
        {
            double x2 = x + x, y2 = y + y, z2 = z + z;
            double x_x = x * x2, x_y = x * y2, x_z = x * z2, y_y = y * y2, y_z = y * z2, z_z = z * z2, w_x = w * x2, w_y = w * y2, w_z = w * z2;
            return new Place(1 - (y_y + z_z), x_y - w_z, x_z + w_y, x_y + w_z, 1 - (x_x + z_z), y_z - w_x, x_z - w_y, y_z + w_x, 1 - (x_x + y_y), at);
        }
        public static Place Moved(double x, double y, double z) => new Place(1, 0, 0, 0, 1, 0, 0, 0, 1, new P3(x, y, z));
        /// Turned about y, then x, then z, each about the axes as they are by then ('YXZ').
        public static Place Set(double x, double y, double z, double rx = 0, double ry = 0, double rz = 0)
        {
            double c1 = Math.Cos(rx / 2), c2 = Math.Cos(ry / 2), c3 = Math.Cos(rz / 2);
            double s1 = Math.Sin(rx / 2), s2 = Math.Sin(ry / 2), s3 = Math.Sin(rz / 2);
            return Spun(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 - s1 * s2 * c3, c1 * c2 * c3 + s1 * s2 * s3, new P3(x, y, z));
        }
        /// Turned about z, then y, then x, about axes that stand still (three.js calls it 'XYZ', its usual order).
        public static Place SetXYZ(double x, double y, double z, double rx, double ry, double rz)
        {
            double c1 = Math.Cos(rx / 2), c2 = Math.Cos(ry / 2), c3 = Math.Cos(rz / 2);
            double s1 = Math.Sin(rx / 2), s2 = Math.Sin(ry / 2), s3 = Math.Sin(rz / 2);
            return Spun(s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3, new P3(x, y, z));
        }
        /// What pointed along +z points along `to` (one long).
        public static Place Along(P3 to, P3 at)
        {
            var r = to.Z + 1;
            if (r < 1e-8) return Spun(0, -1, 0, 0, at);
            double x = -to.Y, y = to.X, l = 1 / Math.Sqrt(x * x + y * y + r * r);
            return Spun(x * l, y * l, 0, r * l, at);
        }
        public static Place X(double a, double x = 0, double y = 0, double z = 0) { double c = Math.Cos(a), s = Math.Sin(a); return new Place(1, 0, 0, 0, c, -s, 0, s, c, new P3(x, y, z)); }
        public static Place Y(double a, double x = 0, double y = 0, double z = 0) { double c = Math.Cos(a), s = Math.Sin(a); return new Place(c, 0, s, 0, 1, 0, -s, 0, c, new P3(x, y, z)); }
        public static Place Z(double a, double x = 0, double y = 0, double z = 0) { double c = Math.Cos(a), s = Math.Sin(a); return new Place(c, -s, 0, s, c, 0, 0, 0, 1, new P3(x, y, z)); }
        /// First `b`, then `a`.
        public static Place operator *(Place a, Place b)
        {
            P3 i = a.Turn(new P3(b.xx, b.yx, b.zx)), j = a.Turn(new P3(b.xy, b.yy, b.zy)), k = a.Turn(new P3(b.xz, b.yz, b.zz));
            return new Place(i.X, j.X, k.X, i.Y, j.Y, k.Y, i.Z, j.Z, k.Z, a.Point(b.At));
        }
    }
}
