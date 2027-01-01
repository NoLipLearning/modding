using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// The part of a shape's skin a picture lands on, cut to the picture's box (three.js' `DecalGeometry`, for a box and a shape that aren't turned).
    static class Decal
    {
        struct Corner { public double x, y, z, nx, ny, nz; }

        static double Along(in Corner v, int axis, double sign) => (axis == 0 ? v.x : axis == 1 ? v.y : v.z) * sign;
        static Corner Cut(in Corner a, in Corner b, int axis, double sign, double s)
        {
            double d0 = Along(a, axis, sign) - s, d1 = Along(b, axis, sign) - s;
            var k = d0 / (d0 - d1);
            return new Corner
            {
                x = a.x + k * (b.x - a.x), y = a.y + k * (b.y - a.y), z = a.z + k * (b.z - a.z),
                nx = a.nx + k * (b.nx - a.nx), ny = a.ny + k * (b.ny - a.ny), nz = a.nz + k * (b.nz - a.nz),
            };
        }
        /// Cuts off what is outside one side of the box.
        static List<Corner> Side(List<Corner> all, int axis, double sign, double s)
        {
            var to = new List<Corner>(all.Count);
            for (var i = 0; i < all.Count; i += 3)
            {
                Corner p = all[i], q = all[i + 1], r = all[i + 2];
                bool outP = Along(p, axis, sign) - s > 0, outQ = Along(q, axis, sign) - s > 0, outR = Along(r, axis, sign) - s > 0;
                switch ((outP ? 1 : 0) + (outQ ? 1 : 0) + (outR ? 1 : 0))
                {
                    case 0:
                        to.Add(p);
                        to.Add(q);
                        to.Add(r);
                        break;
                    case 1:
                        if (outQ)
                        {
                            Corner c = Cut(q, p, axis, sign, s), d = Cut(q, r, axis, sign, s);
                            to.Add(c);
                            to.Add(r);
                            to.Add(p);
                            to.Add(r);
                            to.Add(c);
                            to.Add(d);
                        }
                        else
                        {
                            Corner a = outP ? q : p, b = outP ? r : q, off = outP ? p : r;
                            Corner c = Cut(off, a, axis, sign, s), d = Cut(off, b, axis, sign, s);
                            to.Add(a);
                            to.Add(b);
                            to.Add(c);
                            to.Add(d);
                            to.Add(c);
                            to.Add(b);
                        }
                        break;
                    case 2:
                        Corner stays = !outP ? p : !outQ ? q : r, next = !outP ? q : !outQ ? r : p, last = !outP ? r : !outQ ? p : q;
                        to.Add(stays);
                        to.Add(Cut(stays, next, axis, sign, s));
                        to.Add(Cut(stays, last, axis, sign, s));
                        break;
                }
            }
            return to;
        }

        public static BufferGeometry Make(BufferAttribute position, BufferAttribute normal, List<int> faces, Vector3 centre, Vector3 size)
        {
            var all = new List<Corner>(faces.Count);
            foreach (var i in faces)
            {
                var c = new Corner { x = position.GetX(i) - centre.x, y = position.GetY(i) - centre.y, z = position.GetZ(i) - centre.z };
                if (normal != null)
                {
                    double x = normal.GetX(i), y = normal.GetY(i), z = normal.GetZ(i), l = Math.Sqrt(x * x + y * y + z * z);
                    var k = 1 / (l == 0 ? 1 : l);
                    (c.nx, c.ny, c.nz) = (x * k, y * k, z * k);
                }
                all.Add(c);
            }
            for (var axis = 0; axis < 3; axis++)
                for (var sign = 1; sign >= -1; sign -= 2) all = Side(all, axis, sign, 0.5 * Math.Abs(size.GetComponent(axis)));

            float[] at = new float[all.Count * 3], uv = new float[all.Count * 2], way = new float[all.Count * 3];
            for (var i = 0; i < all.Count; i++)
            {
                var c = all[i];
                (uv[i * 2], uv[i * 2 + 1]) = ((float)(0.5 + c.x / size.x), (float)(0.5 + c.y / size.y));
                (at[i * 3], at[i * 3 + 1], at[i * 3 + 2]) = ((float)(c.x + centre.x), (float)(c.y + centre.y), (float)(c.z + centre.z));
                (way[i * 3], way[i * 3 + 1], way[i * 3 + 2]) = ((float)c.nx, (float)c.ny, (float)c.nz);
            }
            var g = new BufferGeometry();
            g.SetAttribute("position", new BufferAttribute(at, 3));
            g.SetAttribute("uv", new BufferAttribute(uv, 2));
            if (normal != null && all.Count > 0) g.SetAttribute("normal", new BufferAttribute(way, 3));
            return g;
        }
    }
}
