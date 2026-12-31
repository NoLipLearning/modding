using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// Whoever bends a tall car (ambulance, fire engine) beside the picture, a few pictures later. False: it can't.
    public interface IDents { bool Dent(Object3D car, IReadOnlyList<VehicleDents> dents, XZ big); }

    /// Pushes a car's panels in where it was hit. A hit on either end crumples that whole end, deepest at the spot, and shoves the
    /// bonnet up; one on a side leaves a bowl. Every mesh gets its own copy of its shape, so other cars built from the same parts
    /// stay straight. The tall cars' sums are `Metal` (Cars/Crumple.cs).
    public static class Dents
    {
        const double FRONT = 2.4;

        /// The same wobble for the same spot, so the metal creases instead of bulging.
        static double Crease(double y, double x, double z) => 0.72 + 0.28 * Math.Sin(y * 23 + x * 9) * Math.Sin(x * 17 + z * 21 + 1.3);

        public static void DentCar(Object3D car, IReadOnlyList<VehicleDents> dents, XZ big = null, IDents lent = null)
        {
            if (big != null && lent != null && lent.Dent(car, dents, big)) return;
            car.UpdateMatrixWorld(true);
            Visit(car, car.matrixWorld.Clone().Invert(), dents, big);
        }

        static void Visit(Object3D o, Matrix4 inv, IReadOnlyList<VehicleDents> dents, XZ big)
        {
            if (o is Mesh m && !(o is InstancedMesh) && !(o is Line) && !(o is LineSegments) && !(o is PaidLeave.Three.Points) && !(o is Sprite)
                && !(o.userData.TryGetValue("noDent", out var no) && no is bool b && b))
            {
                var to = inv.Clone().Multiply(m.matrixWorld);
                var geo = Bend(m.geometry, to, dents, big);
                if (geo != null)
                {
                    geo.ComputeBoundingSphere();
                    m.geometry = geo;
                }
            }
            for (var i = 0; i < o.children.Count; i++) Visit(o.children[i], inv, dents, big);
        }

        /// One shape of a car, bent: `to` is where it sits on the car. A new shape, or null when none of it was hit.
        public static BufferGeometry Bend(BufferGeometry shape, Matrix4 to, IReadOnlyList<VehicleDents> dents, XZ big = null)
        {
            var src = shape.GetAttribute("position");
            if (src == null) return null;
            var back = to.Clone().Invert();
            if (big != null) return BendTall(shape, to, back, dents, big);
            var v = new Vector3();
            BufferGeometry geo = null;
            for (var i = 0; i < src.count; i++)
            {
                v.FromBufferAttribute(src, i).ApplyMatrix4(to);
                double x0 = v.x, y0 = v.y, z0 = v.z;
                for (var n = 0; n < dents.Count; n++)
                {
                    var d = dents[n];
                    var end = Math.Abs(d.z) > FRONT - 0.5 ? Math.Sign(d.z) : 0;
                    if (end != 0)
                    {
                        // How far into the crumple zone (0 at its edge, 1 at the bumper).
                        var k = Math.Max(0, Math.Min(1, (v.z * end - (FRONT - 1.15)) / 1.1));
                        if (k == 0) continue;
                        var mid = 1 - 0.45 * Math.Min(1, Math.Abs(v.x - d.x) / 1.1);
                        v.z -= end * k * k * 0.52 * d.deep * mid * Crease(y0, x0, z0);
                        // The lid buckles upward, the bumper is pushed down a little.
                        v.y += k * (1 - k) * (y0 > 0.75 ? 0.75 : -0.08) * d.deep * mid;
                    }
                    else
                    {
                        double a = v.x - d.x, b = (v.y - 0.75) * 0.9, c = v.z - d.z;
                        var r = Math.Sqrt(a * a + b * b + c * c) / 0.75;
                        if (r < 1) v.x -= Math.Sign(d.x) * (1 - r * r) * 0.2 * d.deep * Crease(y0, x0, z0);
                    }
                }
                if (v.x == x0 && v.y == y0 && v.z == z0) continue;
                geo ??= shape.Clone();
                v.ApplyMatrix4(back);
                geo.GetAttribute("position").SetXYZ(i, v.x, v.y, v.z);
            }
            geo?.ComputeVertexNormals();
            return geo;
        }

        static BufferGeometry BendTall(BufferGeometry shape, Matrix4 to, Matrix4 back, IReadOnlyList<VehicleDents> dents, XZ big)
        {
            var hits = new float[dents.Count * 3];
            for (var i = 0; i < dents.Count; i++)
                (hits[i * 3], hits[i * 3 + 1], hits[i * 3 + 2]) = ((float)dents[i].x, (float)dents[i].z, (float)dents[i].deep);
            var metal = new Metal(shape.GetAttribute("position").array, shape.index?.array, to.elements, back.elements, hits, big.z);
            var names = new List<string> { "position" };
            foreach (var pair in shape.attributes)
            {
                if (pair.Key == "position") continue;
                names.Add(pair.Key);
                metal.Has(pair.Value.array, pair.Value.itemSize);
            }
            metal.Bend();
            if (metal.corners == 0) return null;
            var normals = metal.made[metal.made.Count - 1].all;
            if (metal.corners > 0)
            {
                // Cut no finer: only where the corners are and which way they face.
                var same = shape.Clone();
                same.SetAttribute("position", new BufferAttribute(metal.made[0].all, 3));
                same.SetAttribute("normal", new BufferAttribute(normals, 3));
                return same;
            }
            var cut = new BufferGeometry();
            for (var i = 0; i < names.Count; i++) cut.SetAttribute(names[i], new BufferAttribute(metal.made[i].all, metal.made[i].size));
            cut.SetAttribute("normal", new BufferAttribute(normals, 3));
            return cut;
        }
    }
}
