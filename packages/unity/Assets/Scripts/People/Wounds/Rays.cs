// What three.js' Raycaster and render/impactBounds.ts do for the bullets.
using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// Where a straight line meets something drawn.
    public sealed class RayHit
    {
        public double distance;
        public Mesh mesh;
        /// Which copy of an instanced mesh, or -1; which triangle; its first corner.
        public int copy, face, corner;
        /// In the world, and the way the triangle looks in the mesh's own space.
        public Vector3 point, normal;
    }

    /// Straight lines through the drawn scene. Only runs of triangles that lie near the line are looked at, so a wall of a whole town is quick too.
    public static class Rays
    {
        const int Run = 96 * 3;
        /// The boxes round the runs of a shape; forgotten together with it.
        sealed class Runs { public BufferAttribute at; public PaidLeave.Three.Index index; public int version, corners; public double[] boxes; }
        static readonly Beside<BufferGeometry, Runs> known = new Beside<BufferGeometry, Runs>();

        /// Everything met between `from` and `far` metres along `dir` (one long), nearest first. Shapes with several paints are left out.
        /// `wanted` is only asked about what is near the line.
        public static List<RayHit> Cast(IReadOnlyList<Mesh> meshes, Vector3 from, Vector3 dir, double far, Func<Mesh, bool> wanted = null)
        {
            var hits = new List<RayHit>();
            var world = new Matrix4();
            for (var n = 0; n < meshes.Count; n++)
            {
                var m = meshes[n];
                if (m.geometry?.attributes.position == null || m.material == null) continue;
                var many = m as InstancedMesh;
                if (many == null)
                {
                    if (!Passes(m, null, 0, from, dir, far) || wanted != null && !wanted(m)) continue;
                    Meet(m, -1, m.matrixWorld, from, dir, far, hits);
                    continue;
                }
                bool? asked = null;
                for (var i = 0; i < many.count; i++)
                {
                    if (!Passes(m, many.instanceMatrix.array, i * 16, from, dir, far)) continue;
                    if (wanted != null && !(asked ??= wanted(m))) break;
                    many.GetMatrixAt(i, world);
                    Meet(m, i, world.Premultiply(m.matrixWorld), from, dir, far, hits);
                }
            }
            // (Those equally far stay in the order they were found.)
            var order = new int[hits.Count];
            var keys = new (double, int)[hits.Count];
            for (var i = 0; i < order.Length; i++) (order[i], keys[i]) = (i, (hits[i].distance, i));
            Array.Sort(keys, order);
            var sorted = new List<RayHit>(order.Length);
            foreach (var i in order) sorted.Add(hits[i]);
            return sorted;
        }

        /// Whether the line may come near it (a bullet asks it of everything in town): never no for what `Meet` would look at, as there is some
        /// room to spare. `copy`: the matrix of one copy, from `at` on, or null.
        static bool Passes(Mesh m, float[] copy, int at, Vector3 from, Vector3 dir, double far)
        {
            var g = m.geometry;
            if (g.boundingSphere == null) g.ComputeBoundingSphere();
            var s = g.boundingSphere;
            double x = s.center.x, y = s.center.y, z = s.center.z, r = s.radius;
            if (copy != null)
            {
                double Long(int k) { double a = copy[at + k], b = copy[at + k + 1], c = copy[at + k + 2]; return a * a + b * b + c * c; }
                double cx = x, cy = y, cz = z;
                x = copy[at] * cx + copy[at + 4] * cy + copy[at + 8] * cz + copy[at + 12];
                y = copy[at + 1] * cx + copy[at + 5] * cy + copy[at + 9] * cz + copy[at + 13];
                z = copy[at + 2] * cx + copy[at + 6] * cy + copy[at + 10] * cz + copy[at + 14];
                r *= Math.Sqrt(Long(0) + Long(4) + Long(8));
            }
            var e = m.matrixWorld.elements;
            r *= Math.Sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2] + e[4] * e[4] + e[5] * e[5] + e[6] * e[6] + e[8] * e[8] + e[9] * e[9] + e[10] * e[10]);
            var dx = e[0] * x + e[4] * y + e[8] * z + e[12] - from.x;
            var dy = e[1] * x + e[5] * y + e[9] * z + e[13] - from.y;
            var dz = e[2] * x + e[6] * y + e[10] * z + e[14] - from.z;
            var along = Math.Max(0, Math.Min(far, dx * dir.x + dy * dir.y + dz * dir.z));
            (dx, dy, dz) = (dx - dir.x * along, dy - dir.y * along, dz - dir.z * along);
            r += 0.01;
            // (Not "greater than": with a size that is no number it has to be looked at.)
            return !(dx * dx + dy * dy + dz * dz > r * r);
        }

        /// Measures a shape beside the game, so that the first bullet need not measure the whole town.
        public static void Ready(BufferGeometry g)
        {
            if (g?.attributes.position == null) return;
            if (g.boundingSphere == null) g.ComputeBoundingSphere();
            RunsOf(g);
        }

        static Runs RunsOf(BufferGeometry g)
        {
            var p = g.attributes.position;
            if (known.TryGetValue(g, out var r))
            {
                if (r.at == p && r.index == g.index && r.version == p.version && r.corners == (g.index?.count ?? p.count)) return r;
            }
            var n = g.index?.count ?? p.count;
            r = new Runs { at = p, index = g.index, version = p.version, corners = n, boxes = new double[(n + Run - 1) / Run * 6] };
            for (var k = 0; k * Run < n; k++)
            {
                double x0 = double.PositiveInfinity, y0 = x0, z0 = x0, x1 = double.NegativeInfinity, y1 = x1, z1 = x1;
                for (var i = k * Run; i < Math.Min(n, (k + 1) * Run); i++)
                {
                    var c = (g.index == null ? i : g.index.array[i]) * p.itemSize;
                    double x = p.array[c], y = p.array[c + 1], z = p.array[c + 2];
                    x0 = Math.Min(x0, x); y0 = Math.Min(y0, y); z0 = Math.Min(z0, z);
                    x1 = Math.Max(x1, x); y1 = Math.Max(y1, y); z1 = Math.Max(z1, z);
                }
                var b = k * 6;
                (r.boxes[b], r.boxes[b + 1], r.boxes[b + 2], r.boxes[b + 3], r.boxes[b + 4], r.boxes[b + 5]) = (x0, y0, z0, x1, y1, z1);
            }
            known.Set(g, r);
            return r;
        }

        static void Meet(Mesh m, int copy, Matrix4 world, Vector3 from, Vector3 dir, double far, List<RayHit> hits)
        {
            var g = m.geometry;
            if (g.boundingSphere == null) g.ComputeBoundingSphere();
            var c = g.boundingSphere.center.Clone().ApplyMatrix4(world).Sub(from);
            var e = world.elements;
            double Long(int k) => e[k] * e[k] + e[k + 1] * e[k + 1] + e[k + 2] * e[k + 2];
            var reach = g.boundingSphere.radius * Math.Sqrt(Math.Max(Long(0), Math.Max(Long(4), Long(8)))) + 1e-6;
            var along = Math.Max(0, Math.Min(far, c.Dot(dir)));
            if (c.Sub(dir.Clone().MultiplyScalar(along)).LengthSq() > reach * reach) return;
            if (world.Determinant() == 0) return;
            var back = world.Clone().Invert();
            // Not made one long again: then a step along it is as many metres as in the world.
            var o = from.Clone().ApplyMatrix4(back);
            var d = from.Clone().Add(dir).ApplyMatrix4(back).Sub(o);
            double ex = o.x + d.x * far, ey = o.y + d.y * far, ez = o.z + d.z * far;
            double x0 = Math.Min(o.x, ex) - 1e-6, x1 = Math.Max(o.x, ex) + 1e-6, y0 = Math.Min(o.y, ey) - 1e-6, y1 = Math.Max(o.y, ey) + 1e-6;
            double z0 = Math.Min(o.z, ez) - 1e-6, z1 = Math.Max(o.z, ez) + 1e-6;
            var runs = RunsOf(g);
            var end = (int)Math.Min(runs.corners, g.drawCount);
            var line = new Line3(o, d);
            var p = runs.at;
            for (var k = 0; k * Run < end; k++)
            {
                var b = k * 6;
                var q = runs.boxes;
                if (q[b] > x1 || q[b + 1] > y1 || q[b + 2] > z1 || q[b + 3] < x0 || q[b + 4] < y0 || q[b + 5] < z0) continue;
                for (var i = k * Run; i + 2 < Math.Min(end, (k + 1) * Run); i += 3)
                {
                    int A(int n) => runs.index == null ? i + n : runs.index.array[i + n];
                    int ia = A(0), ib = A(1), ic = A(2);
                    (double, double, double) At(int n) { var s = n * p.itemSize; return (p.array[s], p.array[s + 1], p.array[s + 2]); }
                    var (va, vb, vc) = (At(ia), At(ib), At(ic));
                    var met = m.material.side == PaidLeave.Three.Side.Back ? line.Meets(vc, vb, va, true, out var t) : line.Meets(va, vb, vc, m.material.side == PaidLeave.Three.Side.Front, out t);
                    if (!met || t > far) continue;
                    double ux = vc.Item1 - vb.Item1, uy = vc.Item2 - vb.Item2, uz = vc.Item3 - vb.Item3;
                    double wx = va.Item1 - vb.Item1, wy = va.Item2 - vb.Item2, wz = va.Item3 - vb.Item3;
                    hits.Add(new RayHit
                    {
                        distance = t, mesh = m, copy = copy, face = i / 3, corner = ia,
                        point = from.Clone().AddScaledVector(dir, t),
                        normal = new Vector3(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx).Normalize(),
                    });
                }
            }
        }

        /// Woop, Benthin and Wald's watertight test, as three.js has it: a line on the edge of two triangles never slips between them.
        readonly struct Line3
        {
            readonly double ox, oy, oz, sx, sy, sz;
            readonly int kx, ky, kz;
            public Line3(Vector3 o, Vector3 d)
            {
                (ox, oy, oz) = (o.x, o.y, o.z);
                double ax = Math.Abs(d.x), ay = Math.Abs(d.y), az = Math.Abs(d.z);
                // The axis it mostly goes along comes last; the other two change places when it goes backwards, to keep the way round.
                kz = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
                (kx, ky) = ((kz + 1) % 3, (kz + 2) % 3);
                var way = Of(kz, d.x, d.y, d.z);
                if (way < 0) (kx, ky) = (ky, kx);
                (sx, sy, sz) = (Of(kx, d.x, d.y, d.z) / way, Of(ky, d.x, d.y, d.z) / way, 1 / way);
            }
            static double Of(int k, double x, double y, double z) => k == 0 ? x : k == 1 ? y : z;
            public bool Meets((double x, double y, double z) a, (double x, double y, double z) b, (double x, double y, double z) c, bool frontOnly, out double at)
            {
                at = 0;
                double aX = a.x - ox, aY = a.y - oy, aZ = a.z - oz, bX = b.x - ox, bY = b.y - oy, bZ = b.z - oz, cX = c.x - ox, cY = c.y - oy, cZ = c.z - oz;
                double akz = Of(kz, aX, aY, aZ), bkz = Of(kz, bX, bY, bZ), ckz = Of(kz, cX, cY, cZ);
                double ax = Of(kx, aX, aY, aZ) - sx * akz, ay = Of(ky, aX, aY, aZ) - sy * akz;
                double bx = Of(kx, bX, bY, bZ) - sx * bkz, by = Of(ky, bX, bY, bZ) - sy * bkz;
                double cx = Of(kx, cX, cY, cZ) - sx * ckz, cy = Of(ky, cX, cY, cZ) - sy * ckz;
                double u = cx * by - cy * bx, v = ax * cy - ay * cx, w = bx * ay - by * ax;
                var under = u < 0 || v < 0 || w < 0;
                if (frontOnly ? under : under && (u > 0 || v > 0 || w > 0)) return false;
                var det = u + v + w;
                if (det == 0) return false;
                at = sz * (u * akz + v * bkz + w * ckz) / det;
                return at >= 0;
            }
        }
    }
}
