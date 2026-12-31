using System;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// Sums of three.js that `Three` has too, without anything left behind to clean up.
    static class BodySums
    {
        [ThreadStatic] static double[] product;
        /// `Matrix4.Multiply`.
        public static Matrix4 Times(this Matrix4 a, Matrix4 b)
        {
            double[] p = a.elements, q = b.elements, to = product ??= new double[16];
            for (var c = 0; c < 4; c++)
                for (var r = 0; r < 4; r++) to[c * 4 + r] = p[r] * q[c * 4] + p[r + 4] * q[c * 4 + 1] + p[r + 8] * q[c * 4 + 2] + p[r + 12] * q[c * 4 + 3];
            Array.Copy(to, p, 16);
            return a;
        }

        static readonly Matrix4 turned = new Matrix4();
        /// `Object3D.GetWorldQuaternion`.
        public static Quaternion WorldTurn(this Object3D o, Quaternion to)
        {
            o.UpdateWorldMatrix(true, false);
            var e = turned.Copy(o.matrixWorld).elements;
            var det = turned.Determinant();
            if (det == 0) return to.Identity();
            double sx = Math.Sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]), sy = Math.Sqrt(e[4] * e[4] + e[5] * e[5] + e[6] * e[6]), sz = Math.Sqrt(e[8] * e[8] + e[9] * e[9] + e[10] * e[10]);
            if (det < 0) sx = -sx;
            double ix = 1 / sx, iy = 1 / sy, iz = 1 / sz;
            for (var i = 0; i < 3; i++) { e[i] *= ix; e[4 + i] *= iy; e[8 + i] *= iz; }
            return to.SetFromRotationMatrix(turned);
        }
    }
}
