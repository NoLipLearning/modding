using System;
using System.Collections.Generic;

namespace PaidLeave.Three
{
    /// The sums of three.js that the game's models are built with: same names, same order, same rounding.
    /// Everything is worked out in doubles and only stored lists are floats, so a model comes out corner for corner the same.
    public class Vector2
    {
        public double x, y;
        public Vector2(double x = 0, double y = 0) { this.x = x; this.y = y; }
        public Vector2 Set(double x, double y) { this.x = x; this.y = y; return this; }
        public Vector2 Clone() => new Vector2(x, y);
        public Vector2 Copy(Vector2 v) => Set(v.x, v.y);
        public Vector2 Add(Vector2 v) => Set(x + v.x, y + v.y);
        public Vector2 Sub(Vector2 v) => Set(x - v.x, y - v.y);
        public Vector2 MultiplyScalar(double k) => Set(x * k, y * k);
        public Vector2 DivideScalar(double k) => MultiplyScalar(1 / k);
        public Vector2 Lerp(Vector2 v, double k) => Set(x + (v.x - x) * k, y + (v.y - y) * k);
        public double Dot(Vector2 v) => x * v.x + y * v.y;
        public double Cross(Vector2 v) => x * v.y - y * v.x;
        public double LengthSq() => x * x + y * y;
        public double Length() => Math.Sqrt(x * x + y * y);
        public Vector2 Normalize() { var l = Length(); return DivideScalar(l == 0 ? 1 : l); }
        public double DistanceTo(Vector2 v) => Math.Sqrt(DistanceToSquared(v));
        public double DistanceToSquared(Vector2 v) { double dx = x - v.x, dy = y - v.y; return dx * dx + dy * dy; }
        public bool Equals(Vector2 v) => v.x == x && v.y == y;
    }

    public class Vector3
    {
        public double x, y, z;
        public Vector3(double x = 0, double y = 0, double z = 0) { this.x = x; this.y = y; this.z = z; }
        public Vector3 Set(double x, double y, double z) { this.x = x; this.y = y; this.z = z; return this; }
        public Vector3 SetScalar(double k) => Set(k, k, k);
        public Vector3 SetX(double v) { x = v; return this; }
        public Vector3 SetY(double v) { y = v; return this; }
        public Vector3 SetZ(double v) { z = v; return this; }
        public double this[string k] { get => k == "x" ? x : k == "y" ? y : z; set { if (k == "x") x = value; else if (k == "y") y = value; else z = value; } }
        public double GetComponent(double i) => i == 0 ? x : i == 1 ? y : z;
        public Vector3 SetComponent(double i, double v) { if (i == 0) x = v; else if (i == 1) y = v; else z = v; return this; }
        public Vector3 Clone() => new Vector3(x, y, z);
        public Vector3 Copy(Vector3 v) => Set(v.x, v.y, v.z);
        public Vector3 Add(Vector3 v) => Set(x + v.x, y + v.y, z + v.z);
        public Vector3 AddScalar(double k) => Set(x + k, y + k, z + k);
        public Vector3 AddVectors(Vector3 a, Vector3 b) => Set(a.x + b.x, a.y + b.y, a.z + b.z);
        public Vector3 AddScaledVector(Vector3 v, double k) => Set(x + v.x * k, y + v.y * k, z + v.z * k);
        public Vector3 Sub(Vector3 v) => Set(x - v.x, y - v.y, z - v.z);
        public Vector3 SubVectors(Vector3 a, Vector3 b) => Set(a.x - b.x, a.y - b.y, a.z - b.z);
        public Vector3 Multiply(Vector3 v) => Set(x * v.x, y * v.y, z * v.z);
        public Vector3 MultiplyScalar(double k) => Set(x * k, y * k, z * k);
        public Vector3 DivideScalar(double k) => MultiplyScalar(1 / k);
        public Vector3 Negate() => Set(-x, -y, -z);
        public Vector3 Min(Vector3 v) => Set(Math.Min(x, v.x), Math.Min(y, v.y), Math.Min(z, v.z));
        public Vector3 Max(Vector3 v) => Set(Math.Max(x, v.x), Math.Max(y, v.y), Math.Max(z, v.z));
        public double Dot(Vector3 v) => x * v.x + y * v.y + z * v.z;
        public double LengthSq() => x * x + y * y + z * z;
        public double Length() => Math.Sqrt(x * x + y * y + z * z);
        public Vector3 Normalize() { var l = Length(); return DivideScalar(l == 0 ? 1 : l); }
        public Vector3 SetLength(double l) => Normalize().MultiplyScalar(l);
        public Vector3 Lerp(Vector3 v, double k) => Set(x + (v.x - x) * k, y + (v.y - y) * k, z + (v.z - z) * k);
        public Vector3 LerpVectors(Vector3 a, Vector3 b, double k) => Set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k);
        public Vector3 Cross(Vector3 v) => CrossVectors(this, v);
        public Vector3 CrossVectors(Vector3 a, Vector3 b)
        {
            double ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
            return Set(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
        }
        public double DistanceTo(Vector3 v) => Math.Sqrt(DistanceToSquared(v));
        public double DistanceToSquared(Vector3 v) { double dx = x - v.x, dy = y - v.y, dz = z - v.z; return dx * dx + dy * dy + dz * dz; }
        public double AngleTo(Vector3 v)
        {
            var d = Math.Sqrt(LengthSq() * v.LengthSq());
            return d == 0 ? Math.PI / 2 : Math.Acos(Math.Max(-1, Math.Min(1, Dot(v) / d)));
        }
        public Vector3 ApplyMatrix4(Matrix4 m)
        {
            double x = this.x, y = this.y, z = this.z;
            var e = m.elements;
            var w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
            return Set((e[0] * x + e[4] * y + e[8] * z + e[12]) * w, (e[1] * x + e[5] * y + e[9] * z + e[13]) * w, (e[2] * x + e[6] * y + e[10] * z + e[14]) * w);
        }
        public Vector3 ApplyNormalMatrix(Matrix3 m)
        {
            double x = this.x, y = this.y, z = this.z;
            var e = m.elements;
            return Set(e[0] * x + e[3] * y + e[6] * z, e[1] * x + e[4] * y + e[7] * z, e[2] * x + e[5] * y + e[8] * z).Normalize();
        }
        public Vector3 TransformDirection(Matrix4 m)
        {
            double x = this.x, y = this.y, z = this.z;
            var e = m.elements;
            return Set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z).Normalize();
        }
        public Vector3 ApplyQuaternion(Quaternion q)
        {
            double vx = x, vy = y, vz = z, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
            double tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
            return Set(vx + qw * tx + qy * tz - qz * ty, vy + qw * ty + qz * tx - qx * tz, vz + qw * tz + qx * ty - qy * tx);
        }
        public Vector3 ApplyEuler(Euler e) => ApplyQuaternion(new Quaternion().SetFromEuler(e));
        public Vector3 ApplyAxisAngle(Vector3 axis, double a) => ApplyQuaternion(new Quaternion().SetFromAxisAngle(axis, a));
        public Vector3 SetFromMatrixPosition(Matrix4 m) => Set(m.elements[12], m.elements[13], m.elements[14]);
        public Vector3 SetFromMatrixColumn(Matrix4 m, int i) => Set(m.elements[i * 4], m.elements[i * 4 + 1], m.elements[i * 4 + 2]);
        public Vector3 SetFromMatrixScale(Matrix4 m)
        {
            var c = new Vector3();
            double sx = c.SetFromMatrixColumn(m, 0).Length(), sy = c.SetFromMatrixColumn(m, 1).Length(), sz = c.SetFromMatrixColumn(m, 2).Length();
            return Set(sx, sy, sz);
        }
        public Vector3 FromBufferAttribute(BufferAttribute a, int i) => Set(a.GetX(i), a.GetY(i), a.GetZ(i));
        public Vector3 FromArray(IReadOnlyList<double> a, int at = 0) => Set(a[at], a[at + 1], a[at + 2]);
        public List<double> ToArray() => new List<double> { x, y, z };
        public bool Equals(Vector3 v) => v.x == x && v.y == y && v.z == z;
    }

    public class Euler
    {
        double _x, _y, _z;
        string _order;
        internal Action changed;
        /// The turn these angles are still to be worked out from, or null. Joints are turned a thousand times a picture, and hardly anybody asks for
        /// their angles.
        internal Quaternion late;
        void Now() { var q = late; late = null; SetFromQuaternion(q, null, false); }
        public double x { get { if (late != null) Now(); return _x; } set { if (late != null) Now(); _x = value; changed?.Invoke(); } }
        public double y { get { if (late != null) Now(); return _y; } set { if (late != null) Now(); _y = value; changed?.Invoke(); } }
        public double z { get { if (late != null) Now(); return _z; } set { if (late != null) Now(); _z = value; changed?.Invoke(); } }
        public string order { get => _order; set { if (late != null) Now(); _order = value; changed?.Invoke(); } }
        public Euler(double x = 0, double y = 0, double z = 0, string order = "XYZ") { _x = x; _y = y; _z = z; _order = order; }
        public Euler Set(double x, double y, double z, string order = null)
        {
            late = null;
            _x = x; _y = y; _z = z; _order = order ?? _order;
            changed?.Invoke();
            return this;
        }
        public Euler Copy(Euler e) => Set(e.x, e.y, e.z, e._order);
        public Euler Clone() => new Euler(x, y, z, _order);
        public Euler SetFromRotationMatrix(Matrix4 m, string order = null, bool tell = true)
        {
            var e = m.elements;
            return Turned(e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10], order, tell);
        }
        Euler Turned(double m11, double m12, double m13, double m21, double m22, double m23, double m31, double m32, double m33, string order, bool tell)
        {
            static double C(double v) => Math.Max(-1, Math.Min(1, v));
            order ??= _order;
            late = null;
            const double near = 0.9999999;
            switch (order)
            {
                case "XYZ":
                    _y = Math.Asin(C(m13));
                    if (Math.Abs(m13) < near) { _x = Math.Atan2(-m23, m33); _z = Math.Atan2(-m12, m11); } else { _x = Math.Atan2(m32, m22); _z = 0; }
                    break;
                case "YXZ":
                    _x = Math.Asin(-C(m23));
                    if (Math.Abs(m23) < near) { _y = Math.Atan2(m13, m33); _z = Math.Atan2(m21, m22); } else { _y = Math.Atan2(-m31, m11); _z = 0; }
                    break;
                case "ZXY":
                    _x = Math.Asin(C(m32));
                    if (Math.Abs(m32) < near) { _y = Math.Atan2(-m31, m33); _z = Math.Atan2(-m12, m22); } else { _y = 0; _z = Math.Atan2(m21, m11); }
                    break;
                case "ZYX":
                    _y = Math.Asin(-C(m31));
                    if (Math.Abs(m31) < near) { _x = Math.Atan2(m32, m33); _z = Math.Atan2(m21, m11); } else { _x = 0; _z = Math.Atan2(-m12, m22); }
                    break;
                case "YZX":
                    _z = Math.Asin(C(m21));
                    if (Math.Abs(m21) < near) { _x = Math.Atan2(-m23, m22); _y = Math.Atan2(-m31, m11); } else { _x = 0; _y = Math.Atan2(m13, m33); }
                    break;
                case "XZY":
                    _z = Math.Asin(-C(m12));
                    if (Math.Abs(m12) < near) { _x = Math.Atan2(m32, m22); _y = Math.Atan2(m13, m11); } else { _x = Math.Atan2(-m23, m33); _y = 0; }
                    break;
                default: throw new ArgumentException("Euler order " + order);
            }
            _order = order;
            if (tell) changed?.Invoke();
            return this;
        }
        public Euler SetFromQuaternion(Quaternion q, string order = null, bool tell = true)
        {
            // The turn as in `Matrix4.Compose`, without making one.
            double x = q.x, y = q.y, z = q.z, w = q.w, x2 = x + x, y2 = y + y, z2 = z + z;
            double xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
            return Turned(1 - (yy + zz), xy - wz, xz + wy, xy + wz, 1 - (xx + zz), yz - wx, xz - wy, yz + wx, 1 - (xx + yy), order, tell);
        }
    }

    public class Quaternion
    {
        double _x, _y, _z, _w;
        internal Action changed;
        public double x { get => _x; set { _x = value; changed?.Invoke(); } }
        public double y { get => _y; set { _y = value; changed?.Invoke(); } }
        public double z { get => _z; set { _z = value; changed?.Invoke(); } }
        public double w { get => _w; set { _w = value; changed?.Invoke(); } }
        public Quaternion(double x = 0, double y = 0, double z = 0, double w = 1) { _x = x; _y = y; _z = z; _w = w; }
        public Quaternion Set(double x, double y, double z, double w, bool tell = true)
        {
            _x = x; _y = y; _z = z; _w = w;
            if (tell) changed?.Invoke();
            return this;
        }
        public Quaternion Identity() => Set(0, 0, 0, 1);
        public Quaternion Copy(Quaternion q) => Set(q._x, q._y, q._z, q._w);
        public Quaternion Clone() => new Quaternion(_x, _y, _z, _w);
        public Quaternion SetFromEuler(Euler e, bool tell = true)
        {
            double c1 = Math.Cos(e.x / 2), c2 = Math.Cos(e.y / 2), c3 = Math.Cos(e.z / 2);
            double s1 = Math.Sin(e.x / 2), s2 = Math.Sin(e.y / 2), s3 = Math.Sin(e.z / 2);
            // The four numbers differ between the orders only in these signs.
            int a = 1, b = 1, c = 1, d = 1;
            switch (e.order)
            {
                case "XYZ": b = -1; d = -1; break;
                case "YXZ": b = -1; c = -1; break;
                case "ZXY": a = -1; d = -1; break;
                case "ZYX": a = -1; c = -1; break;
                case "YZX": c = -1; d = -1; break;
                case "XZY": a = -1; b = -1; break;
            }
            return Set(s1 * c2 * c3 + a * (c1 * s2 * s3), c1 * s2 * c3 + b * (s1 * c2 * s3), c1 * c2 * s3 + c * (s1 * s2 * c3), c1 * c2 * c3 + d * (s1 * s2 * s3), tell);
        }
        public Quaternion SetFromAxisAngle(Vector3 axis, double angle)
        {
            double h = angle / 2, s = Math.Sin(h);
            return Set(axis.x * s, axis.y * s, axis.z * s, Math.Cos(h));
        }
        public Quaternion SetFromRotationMatrix(Matrix4 m)
        {
            var e = m.elements;
            return Turned(e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]);
        }
        internal Quaternion Turned(double m11, double m12, double m13, double m21, double m22, double m23, double m31, double m32, double m33)
        {
            var trace = m11 + m22 + m33;
            if (trace > 0) { var s = 0.5 / Math.Sqrt(trace + 1.0); return Set((m32 - m23) * s, (m13 - m31) * s, (m21 - m12) * s, 0.25 / s); }
            if (m11 > m22 && m11 > m33) { var s = 2.0 * Math.Sqrt(1.0 + m11 - m22 - m33); return Set(0.25 * s, (m12 + m21) / s, (m13 + m31) / s, (m32 - m23) / s); }
            if (m22 > m33) { var s = 2.0 * Math.Sqrt(1.0 + m22 - m11 - m33); return Set((m12 + m21) / s, 0.25 * s, (m23 + m32) / s, (m13 - m31) / s); }
            { var s = 2.0 * Math.Sqrt(1.0 + m33 - m11 - m22); return Set((m13 + m31) / s, (m23 + m32) / s, 0.25 * s, (m21 - m12) / s); }
        }
        public Quaternion SetFromUnitVectors(Vector3 from, Vector3 to)
        {
            var r = from.Dot(to) + 1;
            if (r < 1e-8)
            {
                if (Math.Abs(from.x) > Math.Abs(from.z)) Set(-from.y, from.x, 0, 0, false);
                else Set(0, -from.z, from.y, 0, false);
            }
            else Set(from.y * to.z - from.z * to.y, from.z * to.x - from.x * to.z, from.x * to.y - from.y * to.x, r, false);
            return Normalize();
        }
        public double Length() => Math.Sqrt(_x * _x + _y * _y + _z * _z + _w * _w);
        public Quaternion Normalize()
        {
            var l = Length();
            if (l == 0) return Set(0, 0, 0, 1);
            l = 1 / l;
            return Set(_x * l, _y * l, _z * l, _w * l);
        }
        public Quaternion Invert() => Conjugate();
        public Quaternion Conjugate() => Set(-_x, -_y, -_z, _w);
        public double Dot(Quaternion q) => _x * q._x + _y * q._y + _z * q._z + _w * q._w;
        public double AngleTo(Quaternion q) => 2 * Math.Acos(Math.Abs(Math.Max(-1, Math.Min(1, Dot(q)))));
        public Quaternion Multiply(Quaternion q) => MultiplyQuaternions(this, q);
        public Quaternion Premultiply(Quaternion q) => MultiplyQuaternions(q, this);
        public Quaternion MultiplyQuaternions(Quaternion a, Quaternion b)
        {
            double ax = a._x, ay = a._y, az = a._z, aw = a._w, bx = b._x, by = b._y, bz = b._z, bw = b._w;
            return Set(ax * bw + aw * bx + ay * bz - az * by, ay * bw + aw * by + az * bx - ax * bz, az * bw + aw * bz + ax * by - ay * bx, aw * bw - ax * bx - ay * by - az * bz);
        }
        public Quaternion Slerp(Quaternion q, double t)
        {
            double x = q._x, y = q._y, z = q._z, w = q._w, dot = Dot(q);
            if (dot < 0) { x = -x; y = -y; z = -z; w = -w; dot = -dot; }
            var s = 1 - t;
            if (dot < 0.9995)
            {
                double theta = Math.Acos(dot), sin = Math.Sin(theta);
                s = Math.Sin(s * theta) / sin;
                t = Math.Sin(t * theta) / sin;
                return Set(_x * s + x * t, _y * s + y * t, _z * s + z * t, _w * s + w * t);
            }
            Set(_x * s + x * t, _y * s + y * t, _z * s + z * t, _w * s + w * t, false);
            return Normalize();
        }
    }

    public class Matrix3
    {
        public readonly double[] elements = { 1, 0, 0, 0, 1, 0, 0, 0, 1 };
        public Matrix3 Set(double a, double b, double c, double d, double e, double f, double g, double h, double i)
        {
            var m = elements;
            m[0] = a; m[1] = d; m[2] = g; m[3] = b; m[4] = e; m[5] = h; m[6] = c; m[7] = f; m[8] = i;
            return this;
        }
        public Matrix3 GetNormalMatrix(Matrix4 m)
        {
            // Upper left of the matrix, turned inside out, then on its side.
            var q = m.elements;
            double n11 = q[0], n21 = q[1], n31 = q[2], n12 = q[4], n22 = q[5], n32 = q[6], n13 = q[8], n23 = q[9], n33 = q[10];
            double t11 = n33 * n22 - n32 * n23, t12 = n32 * n13 - n33 * n12, t13 = n23 * n12 - n22 * n13, det = n11 * t11 + n21 * t12 + n31 * t13;
            if (det == 0) return Set(0, 0, 0, 0, 0, 0, 0, 0, 0);
            var d = 1 / det;
            var e = elements;
            e[0] = t11 * d; e[3] = (n31 * n23 - n33 * n21) * d; e[6] = (n32 * n21 - n31 * n22) * d;
            e[1] = t12 * d; e[4] = (n33 * n11 - n31 * n13) * d; e[7] = (n31 * n12 - n32 * n11) * d;
            e[2] = t13 * d; e[5] = (n21 * n13 - n23 * n11) * d; e[8] = (n22 * n11 - n21 * n12) * d;
            return this;
        }
        public Matrix3 SetUvTransform(double tx, double ty, double sx, double sy, double rotation, double cx, double cy)
        {
            double c = Math.Cos(rotation), s = Math.Sin(rotation);
            return Set(sx * c, sx * s, -sx * (c * cx + s * cy) + cx + tx, -sy * s, sy * c, -sy * (-s * cx + c * cy) + cy + ty, 0, 0, 1);
        }
    }

    public class Matrix4
    {
        public readonly double[] elements = { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 };
        public Matrix4 Set(double n11, double n12, double n13, double n14, double n21, double n22, double n23, double n24, double n31, double n32, double n33, double n34, double n41, double n42, double n43, double n44)
        {
            var e = elements;
            e[0] = n11; e[4] = n12; e[8] = n13; e[12] = n14;
            e[1] = n21; e[5] = n22; e[9] = n23; e[13] = n24;
            e[2] = n31; e[6] = n32; e[10] = n33; e[14] = n34;
            e[3] = n41; e[7] = n42; e[11] = n43; e[15] = n44;
            return this;
        }
        public Matrix4 Identity() => Set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
        public Matrix4 Clone() => new Matrix4().Copy(this);
        public Matrix4 Copy(Matrix4 m) { Array.Copy(m.elements, elements, 16); return this; }
        public Matrix4 FromArray(IReadOnlyList<double> a, int at = 0) { for (var i = 0; i < 16; i++) elements[i] = a[at + i]; return this; }
        public Matrix4 MakeBasis(Vector3 a, Vector3 b, Vector3 c) => Set(a.x, b.x, c.x, 0, a.y, b.y, c.y, 0, a.z, b.z, c.z, 0, 0, 0, 0, 1);
        public Matrix4 MakeRotationFromEuler(Euler euler)
        {
            double x = euler.x, y = euler.y, z = euler.z, a = Math.Cos(x), b = Math.Sin(x), c = Math.Cos(y), d = Math.Sin(y), e = Math.Cos(z), f = Math.Sin(z);
            double ae = a * e, af = a * f, be = b * e, bf = b * f, ce = c * e, cf = c * f, de = d * e, df = d * f, ac = a * c, ad = a * d, bc = b * c, bd = b * d;
            return euler.order switch
            {
                "XYZ" => Set(c * e, -c * f, d, 0, af + be * d, ae - bf * d, -b * c, 0, bf - ae * d, be + af * d, a * c, 0, 0, 0, 0, 1),
                "YXZ" => Set(ce + df * b, de * b - cf, a * d, 0, a * f, a * e, -b, 0, cf * b - de, df + ce * b, a * c, 0, 0, 0, 0, 1),
                "ZXY" => Set(ce - df * b, -a * f, de + cf * b, 0, cf + de * b, a * e, df - ce * b, 0, -a * d, b, a * c, 0, 0, 0, 0, 1),
                "ZYX" => Set(c * e, be * d - af, ae * d + bf, 0, c * f, bf * d + ae, af * d - be, 0, -d, b * c, a * c, 0, 0, 0, 0, 1),
                "YZX" => Set(c * e, bd - ac * f, bc * f + ad, 0, f, a * e, -b * e, 0, -d * e, ad * f + bc, ac - bd * f, 0, 0, 0, 0, 1),
                "XZY" => Set(c * e, -f, d * e, 0, ac * f + bd, a * e, ad * f - bc, 0, bc * f - ad, b * e, bd * f + ac, 0, 0, 0, 0, 1),
                _ => throw new ArgumentException("Euler order " + euler.order),
            };
        }
        static readonly Vector3 Zero = new Vector3(), One = new Vector3(1, 1, 1);
        public Matrix4 MakeRotationFromQuaternion(Quaternion q) => Compose(Zero, q, One);
        public Matrix4 MakeTranslation(double x, double y, double z) => Set(1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1);
        public Matrix4 MakeTranslation(Vector3 v) => MakeTranslation(v.x, v.y, v.z);
        public Matrix4 MakeRotationX(double t) { double c = Math.Cos(t), s = Math.Sin(t); return Set(1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1); }
        public Matrix4 MakeRotationY(double t) { double c = Math.Cos(t), s = Math.Sin(t); return Set(c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1); }
        public Matrix4 MakeRotationZ(double t) { double c = Math.Cos(t), s = Math.Sin(t); return Set(c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1); }
        public Matrix4 MakeRotationAxis(Vector3 axis, double angle)
        {
            double c = Math.Cos(angle), s = Math.Sin(angle), t = 1 - c, x = axis.x, y = axis.y, z = axis.z, tx = t * x, ty = t * y;
            return Set(tx * x + c, tx * y - s * z, tx * z + s * y, 0, tx * y + s * z, ty * y + c, ty * z - s * x, 0, tx * z - s * y, ty * z + s * x, t * z * z + c, 0, 0, 0, 0, 1);
        }
        public Matrix4 MakeScale(double x, double y, double z) => Set(x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1);
        public Matrix4 SetPosition(double x, double y, double z) { elements[12] = x; elements[13] = y; elements[14] = z; return this; }
        public Matrix4 SetPosition(Vector3 v) => SetPosition(v.x, v.y, v.z);
        public Matrix4 Scale(Vector3 v)
        {
            var e = elements;
            for (var i = 0; i < 4; i++) { e[i] *= v.x; e[4 + i] *= v.y; e[8 + i] *= v.z; }
            return this;
        }
        public Matrix4 Multiply(Matrix4 m) => MultiplyMatrices(this, m);
        public Matrix4 Premultiply(Matrix4 m) => MultiplyMatrices(m, this);
        [Unity.IL2CPP.CompilerServices.Il2CppSetOption(Unity.IL2CPP.CompilerServices.Option.ArrayBoundsChecks, false)]
        public Matrix4 MultiplyMatrices(Matrix4 a, Matrix4 b)
        {
            double[] p = a.elements, q = b.elements, to = elements;
            double p0 = p[0], p1 = p[1], p2 = p[2], p3 = p[3], p4 = p[4], p5 = p[5], p6 = p[6], p7 = p[7], p8 = p[8], p9 = p[9], p10 = p[10], p11 = p[11], p12 = p[12], p13 = p[13], p14 = p[14], p15 = p[15];
            // A column of `b` is read before the same column is written, so either one may be this one.
            for (var c = 0; c < 16; c += 4)
            {
                double x = q[c], y = q[c + 1], z = q[c + 2], w = q[c + 3];
                to[c] = p0 * x + p4 * y + p8 * z + p12 * w;
                to[c + 1] = p1 * x + p5 * y + p9 * z + p13 * w;
                to[c + 2] = p2 * x + p6 * y + p10 * z + p14 * w;
                to[c + 3] = p3 * x + p7 * y + p11 * z + p15 * w;
            }
            return this;
        }
        public double Determinant()
        {
            var e = elements;
            double n11 = e[0], n12 = e[4], n13 = e[8], n14 = e[12], n21 = e[1], n22 = e[5], n23 = e[9], n24 = e[13], n31 = e[2], n32 = e[6], n33 = e[10], n34 = e[14], n41 = e[3], n42 = e[7], n43 = e[11], n44 = e[15];
            double t11 = n23 * n34 - n24 * n33, t12 = n22 * n34 - n24 * n32, t13 = n22 * n33 - n23 * n32, t21 = n21 * n34 - n24 * n31, t22 = n21 * n33 - n23 * n31, t23 = n21 * n32 - n22 * n31;
            return n11 * (n42 * t11 - n43 * t12 + n44 * t13) - n12 * (n41 * t11 - n43 * t21 + n44 * t22) + n13 * (n41 * t12 - n42 * t21 + n44 * t23) - n14 * (n41 * t13 - n42 * t22 + n43 * t23);
        }
        [Unity.IL2CPP.CompilerServices.Il2CppSetOption(Unity.IL2CPP.CompilerServices.Option.ArrayBoundsChecks, false)]
        public Matrix4 Invert()
        {
            var e = elements;
            double n11 = e[0], n21 = e[1], n31 = e[2], n41 = e[3], n12 = e[4], n22 = e[5], n32 = e[6], n42 = e[7], n13 = e[8], n23 = e[9], n33 = e[10], n43 = e[11], n14 = e[12], n24 = e[13], n34 = e[14], n44 = e[15];
            double t1 = n11 * n22 - n21 * n12, t2 = n11 * n32 - n31 * n12, t3 = n11 * n42 - n41 * n12, t4 = n21 * n32 - n31 * n22, t5 = n21 * n42 - n41 * n22, t6 = n31 * n42 - n41 * n32;
            double t7 = n13 * n24 - n23 * n14, t8 = n13 * n34 - n33 * n14, t9 = n13 * n44 - n43 * n14, t10 = n23 * n34 - n33 * n24, t11 = n23 * n44 - n43 * n24, t12 = n33 * n44 - n43 * n34;
            var det = t1 * t12 - t2 * t11 + t3 * t10 + t4 * t9 - t5 * t8 + t6 * t7;
            if (det == 0) return Set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
            var d = 1 / det;
            e[0] = (n22 * t12 - n32 * t11 + n42 * t10) * d; e[1] = (n31 * t11 - n21 * t12 - n41 * t10) * d; e[2] = (n24 * t6 - n34 * t5 + n44 * t4) * d; e[3] = (n33 * t5 - n23 * t6 - n43 * t4) * d;
            e[4] = (n32 * t9 - n12 * t12 - n42 * t8) * d; e[5] = (n11 * t12 - n31 * t9 + n41 * t8) * d; e[6] = (n34 * t3 - n14 * t6 - n44 * t2) * d; e[7] = (n13 * t6 - n33 * t3 + n43 * t2) * d;
            e[8] = (n12 * t11 - n22 * t9 + n42 * t7) * d; e[9] = (n21 * t9 - n11 * t11 - n41 * t7) * d; e[10] = (n14 * t5 - n24 * t3 + n44 * t1) * d; e[11] = (n23 * t3 - n13 * t5 - n43 * t1) * d;
            e[12] = (n22 * t8 - n12 * t10 - n32 * t7) * d; e[13] = (n11 * t10 - n21 * t8 + n31 * t7) * d; e[14] = (n24 * t2 - n14 * t4 - n34 * t1) * d; e[15] = (n13 * t4 - n23 * t2 + n33 * t1) * d;
            return this;
        }
        [Unity.IL2CPP.CompilerServices.Il2CppSetOption(Unity.IL2CPP.CompilerServices.Option.ArrayBoundsChecks, false)]
        public Matrix4 Compose(Vector3 p, Quaternion q, Vector3 s)
        {
            double x = q.x, y = q.y, z = q.z, w = q.w, x2 = x + x, y2 = y + y, z2 = z + z;
            double xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2;
            var e = elements;
            e[0] = (1 - (yy + zz)) * s.x; e[1] = (xy + wz) * s.x; e[2] = (xz - wy) * s.x; e[3] = 0;
            e[4] = (xy - wz) * s.y; e[5] = (1 - (xx + zz)) * s.y; e[6] = (yz + wx) * s.y; e[7] = 0;
            e[8] = (xz + wy) * s.z; e[9] = (yz - wx) * s.z; e[10] = (1 - (xx + yy)) * s.z; e[11] = 0;
            e[12] = p.x; e[13] = p.y; e[14] = p.z; e[15] = 1;
            return this;
        }
        public Matrix4 Decompose(Vector3 p, Quaternion q, Vector3 s)
        {
            var e = elements;
            p.Set(e[12], e[13], e[14]);
            var det = Determinant();
            if (det == 0) { s.Set(1, 1, 1); q.Identity(); return this; }
            double sx = Math.Sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]), sy = Math.Sqrt(e[4] * e[4] + e[5] * e[5] + e[6] * e[6]), sz = Math.Sqrt(e[8] * e[8] + e[9] * e[9] + e[10] * e[10]);
            if (det < 0) sx = -sx;
            double ix = 1 / sx, iy = 1 / sy, iz = 1 / sz;
            q.Turned(e[0] * ix, e[4] * iy, e[8] * iz, e[1] * ix, e[5] * iy, e[9] * iz, e[2] * ix, e[6] * iy, e[10] * iz);
            s.Set(sx, sy, sz);
            return this;
        }
        public Matrix4 LookAt(Vector3 eye, Vector3 target, Vector3 up)
        {
            var z = new Vector3().SubVectors(eye, target);
            if (z.LengthSq() == 0) z.z = 1;
            z.Normalize();
            var x = new Vector3().CrossVectors(up, z);
            if (x.LengthSq() == 0)
            {
                if (Math.Abs(up.z) == 1) z.x += 0.0001; else z.z += 0.0001;
                z.Normalize();
                x.CrossVectors(up, z);
            }
            x.Normalize();
            var y = new Vector3().CrossVectors(z, x);
            var e = elements;
            e[0] = x.x; e[4] = y.x; e[8] = z.x; e[1] = x.y; e[5] = y.y; e[9] = z.y; e[2] = x.z; e[6] = y.z; e[10] = z.z;
            return this;
        }
    }

    public class Box3
    {
        public Vector3 min, max;
        public Box3(Vector3 min = null, Vector3 max = null)
        {
            this.min = min ?? new Vector3(double.PositiveInfinity, double.PositiveInfinity, double.PositiveInfinity);
            this.max = max ?? new Vector3(double.NegativeInfinity, double.NegativeInfinity, double.NegativeInfinity);
        }
        public Box3 MakeEmpty() { min.SetScalar(double.PositiveInfinity); max.SetScalar(double.NegativeInfinity); return this; }
        public bool IsEmpty() => max.x < min.x || max.y < min.y || max.z < min.z;
        public Box3 Clone() => new Box3(min.Clone(), max.Clone());
        public Box3 Copy(Box3 b) { min.Copy(b.min); max.Copy(b.max); return this; }
        public Box3 ExpandByPoint(Vector3 p) { min.Min(p); max.Max(p); return this; }
        public Box3 ExpandByScalar(double k) { min.AddScalar(-k); max.AddScalar(k); return this; }
        public Box3 Union(Box3 b) { min.Min(b.min); max.Max(b.max); return this; }
        public Box3 SetFromBufferAttribute(BufferAttribute a)
        {
            double ax = double.PositiveInfinity, ay = ax, az = ax, bx = double.NegativeInfinity, by = bx, bz = bx;
            var l = a.array;
            for (int k = 0, step = a.itemSize; k + step <= l.Length; k += step)
            {
                double x = l[k], y = l[k + 1], z = l[k + 2];
                if (!(x >= ax)) ax = x;
                if (!(y >= ay)) ay = y;
                if (!(z >= az)) az = z;
                if (!(x <= bx)) bx = x;
                if (!(y <= by)) by = y;
                if (!(z <= bz)) bz = z;
            }
            min.Set(ax, ay, az);
            max.Set(bx, by, bz);
            return this;
        }
        public Vector3 GetCenter(Vector3 to) => IsEmpty() ? to.Set(0, 0, 0) : to.AddVectors(min, max).MultiplyScalar(0.5);
        public Vector3 GetSize(Vector3 to) => IsEmpty() ? to.Set(0, 0, 0) : to.SubVectors(max, min);
        public bool ContainsPoint(Vector3 p) => p.x >= min.x && p.x <= max.x && p.y >= min.y && p.y <= max.y && p.z >= min.z && p.z <= max.z;
        public bool IntersectsBox(Box3 b) => b.max.x >= min.x && b.min.x <= max.x && b.max.y >= min.y && b.min.y <= max.y && b.max.z >= min.z && b.min.z <= max.z;
        public Box3 SetFromCenterAndSize(Vector3 c, Vector3 size) { var h = size.Clone().MultiplyScalar(0.5); min.Copy(c).Sub(h); max.Copy(c).Add(h); return this; }
        public Box3 ApplyMatrix4(Matrix4 m)
        {
            if (IsEmpty()) return this;
            var (a, b) = (min.Clone(), max.Clone());
            MakeEmpty();
            for (var i = 0; i < 8; i++) ExpandByPoint(new Vector3((i & 4) != 0 ? b.x : a.x, (i & 2) != 0 ? b.y : a.y, (i & 1) != 0 ? b.z : a.z).ApplyMatrix4(m));
            return this;
        }
        public Box3 SetFromObject(Object3D o) { MakeEmpty(); return ExpandByObject(o); }
        public Box3 ExpandByObject(Object3D o)
        {
            o.UpdateWorldMatrix(false, false);
            if (o is Mesh m && m.geometry != null)
            {
                if (m.geometry.boundingBox == null) m.geometry.ComputeBoundingBox();
                Union(m.geometry.boundingBox.Clone().ApplyMatrix4(o.matrixWorld));
            }
            foreach (var c in o.children) ExpandByObject(c);
            return this;
        }
    }

    public class Sphere
    {
        public Vector3 center = new Vector3();
        public double radius = -1;
        public Sphere(Vector3 center = null, double radius = -1) { this.center = center ?? new Vector3(); this.radius = radius; }
    }

    public struct Hsl { public double h, s, l; }

    /// A colour, kept as light (three.js' linear working space) and given as the number a painter writes.
    public class Color
    {
        public double r = 1, g = 1, b = 1;
        public Color() { }
        public Color(double hex) => SetHex(hex);
        public Color(string style) => SetStyle(style);
        public Color(Color c) => Copy(c);
        public Color(double r, double g, double b) => SetRGB(r, g, b);
        public Color Clone() => new Color(this);
        public Color Copy(Color c) { r = c.r; g = c.g; b = c.b; return this; }
        public Color Set(Color c) => Copy(c);
        public Color Set(double hex) => SetHex(hex);
        public Color Set(string style) => SetStyle(style);
        /// Its red, green and blue put into a list, from place `at`.
        public void ToArray(float[] to, int at = 0) { to[at] = (float)r; to[at + 1] = (float)g; to[at + 2] = (float)b; }
        public Color SetScalar(double k) { r = g = b = k; return this; }
        static double ToLinear(double c) => c < 0.04045 ? c * 0.0773993808 : Math.Pow(c * 0.9478672986 + 0.0521327014, 2.4);
        static double ToSrgb(double c) => c < 0.0031308 ? c * 12.92 : 1.055 * Math.Pow(c, 0.41666) - 0.055;
        public Color SetHex(double hex)
        {
            var n = (long)Math.Floor(hex);
            return SetRGB((n >> 16 & 255) / 255.0, (n >> 8 & 255) / 255.0, (n & 255) / 255.0, true);
        }
        public Color SetRGB(double r, double g, double b, bool srgb = false)
        {
            this.r = srgb ? ToLinear(r) : r;
            this.g = srgb ? ToLinear(g) : g;
            this.b = srgb ? ToLinear(b) : b;
            return this;
        }
        public Color SetStyle(string s)
        {
            if (s.StartsWith("#") && s.Length == 7) return SetHex(Convert.ToInt32(s.Substring(1), 16));
            if (s.StartsWith("#") && s.Length == 4) return SetRGB(Convert.ToInt32(s.Substring(1, 1), 16) / 15.0, Convert.ToInt32(s.Substring(2, 1), 16) / 15.0, Convert.ToInt32(s.Substring(3, 1), 16) / 15.0, true);
            throw new ArgumentException("Color " + s);
        }
        public int GetHex()
        {
            double C(double v) => Math.Floor(Math.Max(0, Math.Min(255, ToSrgb(v) * 255)) + 0.5);
            return (int)(C(r) * 65536 + C(g) * 256 + C(b));
        }
        public string GetHexString() => GetHex().ToString("x6");
        public Hsl GetHSL()
        {
            double max = Math.Max(r, Math.Max(g, b)), min = Math.Min(r, Math.Min(g, b)), h = 0, s = 0, l = (min + max) / 2;
            if (min != max)
            {
                var d = max - min;
                s = l <= 0.5 ? d / (max + min) : d / (2 - max - min);
                if (max == r) h = (g - b) / d + (g < b ? 6 : 0);
                else if (max == g) h = (b - r) / d + 2;
                else h = (r - g) / d + 4;
                h /= 6;
            }
            return new Hsl { h = h, s = s, l = l };
        }
        static double Hue(double p, double q, double t)
        {
            if (t < 0) t += 1;
            if (t > 1) t -= 1;
            if (t < 1 / 6.0) return p + (q - p) * 6 * t;
            if (t < 1 / 2.0) return q;
            if (t < 2 / 3.0) return p + (q - p) * 6 * (2 / 3.0 - t);
            return p;
        }
        public Color SetHSL(double h, double s, double l, bool srgb = false)
        {
            h = (h % 1 + 1) % 1;
            s = Math.Max(0, Math.Min(1, s));
            l = Math.Max(0, Math.Min(1, l));
            if (s == 0) return SetRGB(l, l, l, srgb);
            double p = l <= 0.5 ? l * (1 + s) : l + s - l * s, q = 2 * l - p;
            return SetRGB(Hue(q, p, h + 1 / 3.0), Hue(q, p, h), Hue(q, p, h - 1 / 3.0), srgb);
        }
        public Color OffsetHSL(double h, double s, double l) { var c = GetHSL(); return SetHSL(c.h + h, c.s + s, c.l + l); }
        public Color Add(Color c) { r += c.r; g += c.g; b += c.b; return this; }
        public Color Multiply(Color c) { r *= c.r; g *= c.g; b *= c.b; return this; }
        public Color MultiplyScalar(double k) { r *= k; g *= k; b *= k; return this; }
        public Color Lerp(Color c, double k) { r += (c.r - r) * k; g += (c.g - g) * k; b += (c.b - b) * k; return this; }
        public Color LerpColors(Color a, Color c, double k) { r = a.r + (c.r - a.r) * k; g = a.g + (c.g - a.g) * k; b = a.b + (c.b - a.b) * k; return this; }
        public bool Equals(Color c) => c.r == r && c.g == g && c.b == b;
        public static implicit operator Color(int hex) => new Color((double)hex);
        public static implicit operator Color(double hex) => new Color(hex);
        public static implicit operator Color(string style) => style == null ? null : new Color(style);
    }
}
