using System;
using System.Collections.Generic;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;
    /// As `render/skirt.ts`.
    public static class Skirt
    {
        /// Who it is cut for: the belly (0 to 2), and how much wider or slimmer than average the body is.
        public sealed class Cut
        {
            public double belly;
            public double wide;
        }

        /// A band sewn on it: from where to where, and how far outside the skirt.
        public sealed class Band { public double low, top, off; }

        /// How a skirt falls: its rings from top to bottom, its folds and how deep they are at the hem.
        /// `snug`: how close it lies on a lifted thigh, 0 to 1 (a short coat falls onto it, a long robe spans the lap).
        /// `pleats`: the folds are pressed in from the shoulders down, dark between them, with a closing down the front.
        public sealed class Fall
        {
            public List<(double, double, double)> rings;
            public double folds;
            public double deep;
            public double snug;
            public bool? pleats;
        }

        /// From under the sash, over the hips, to below the knee.
        public static readonly Fall ROBE = new Fall { rings = new List<(double, double, double)> { (0.135, 0.232, 0.152), (0.1, 0.272, 0.19), (0, 0.31, 0.222), (-0.2, 0.322, 0.236), (-0.45, 0.335, 0.25) }, folds = 11, deep = 0.014, snug = 0 };

        /// A judge's gown: out from under its own chest, wide and straight down to the middle of the shin.
        public static readonly Fall JUDGE = new Fall { rings = new List<(double, double, double)> { (0.21, 0.268, 0.188), (0.14, 0.308, 0.226), (0.06, 0.322, 0.242), (0, 0.33, 0.25), (-0.2, 0.34, 0.26), (-0.53, 0.362, 0.282) }, folds = Anatomy.PleatCount, deep = 0.016, snug = 0, pleats = true };

        /// From inside the hem of the coat to the middle of the thigh.
        public static readonly Fall COAT = new Fall { rings = new List<(double, double, double)> { (0.075, 0.24, 0.155), (0.03, 0.29, 0.2), (-0.04, 0.312, 0.222), (-0.18, 0.326, 0.238) }, folds = 5, deep = 0.004, snug = 1 };

        /// A hospital gown, over whatever else they have on: from the belly to the knees.
        public static readonly Fall GOWN = new Fall { rings = new List<(double, double, double)> { (0.2, 0.302, 0.26), (-0.03, 0.33, 0.284), (-0.28, 0.347, 0.299) }, folds = 7, deep = 0.008, snug = 0 };

        /// The name of cloth put on later that has to be laid over the legs too.
        public const string LAID = "laid";
        public const int ROUND = 56;
        /// A little squarer than an oval, as the hips are.
        public const double SQUARE = 2 / 2.4;
        public static double Bow(double v) => Math.Sign(v) * Math.Pow(Math.Abs(v), SQUARE);

        /// Half the width and depth at height `y`, the belly's share of the front included.
        public static (double, double) RingAt(Fall fall, double y)
        {
            var rings = fall.rings;
            int i = 1;
            while (i < rings.Count - 1 && rings[i].Item1 > y)
                i++;
            var a = rings[i - 1]; var b = rings[i];
            double t = Math.Min(1, Math.Max(0, (a.Item1 - y) / (a.Item1 - b.Item1)));
            return (a.Item2 + (b.Item2 - a.Item2) * t, a.Item3 + (b.Item3 - a.Item3) * t);
        }

        /// The cloth from `top` down to `low`, open at both ends, `off` metres outside the skirt (a band sewn on it).
        /// The shape is divided by `chunk`, for the body scales whatever hangs from the hips by it.
        public static BufferGeometry SkirtShape(Fall fall, Cut cut, (double, double) chunk, Band band = null)
        {
            double top = band?.top ?? fall.rings[0].Item1, low = band?.low ?? fall.rings.At(-1).Item1, off = band?.off ?? 0;
            double rows = Math.Max(1, Math.Floor((top - low) / 0.035 + 0.5));
            double hem = low + 0.03;
            var ys = Js.From(rows + 1, (_, i) => top + ((low - top) * i) / rows);
            if (!(off != 0))
                ys.InsertRange(ys.Filter(y => y > hem).Count, new[] { hem + 0.003, hem });
            double @long = fall.rings[0].Item1 - fall.rings.At(-1).Item1;
            var at = new List<double>(); var tint = new List<double>(); var faces = new List<int>();
            foreach (var y in ys)
            {
                var (hx, hz) = RingAt(fall, y);
                double down = (fall.rings[0].Item1 - y) / @long;
                double paunch = 0.036 * cut.belly * (1 - 0.6 * down);
                for (var k = 0; k <= ROUND; k++)
                {
                    // The seam is behind. The two columns beside the closing in front are drawn in to make it a thin line.
                    double mid = k - ROUND / 2.0;
                    double near = fall.pleats == true && Math.Abs(mid) == 1 ? 0.2 : 1;
                    double a = Math.PI * 2 + ((mid * near) / ROUND) * Math.PI * 2;
                    double s = Bow(Math.Sin(a)), c = Bow(Math.Cos(a));
                    // Pleats run on from the ones in the trunk, which go by the angle itself.
                    double round = Anatomy.PleatAt(fall.pleats == true ? Math.Atan2(s * hx, c * hz) : a, fall.folds);
                    double fold = fall.deep * down * (1 + round);
                    double x = s * (hx + 0.02 * cut.belly * (1 - down)) + Math.Sin(a) * (fold + off);
                    double z = c * (hz + (c > 0 ? paunch : 0)) + Math.Cos(a) * (fold + off);
                    at.AddRange(new[] { (x * cut.wide) / chunk.Item1, y / chunk.Item2, (z * cut.wide) / chunk.Item1 });
                    double dark = !(off != 0) && y <= hem ? 0.72 : 1;
                    if (fall.pleats == true)
                        dark = mid != 0 ? 1 - 0.36 * Smooth(-round, 0.1, 0.9) : 0.3;
                    tint.AddRange(new[] { dark, dark, dark });
                }
            }
            int w = ROUND + 1;
            for (var r = 0; r < ys.Count - 1; r++)
                for (var k = 0; k < ROUND; k++)
                {
                    int i = r * w + k;
                    faces.AddRange(new[] { i, i + w, i + 1, i + 1, i + w, i + w + 1 });
                }
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(at, 3));
            g.SetAttribute("color", new Float32BufferAttribute(tint, 3));
            g.SetIndex(faces);
            g.userData["snug"] = fall.snug;
            g.userData["off"] = off;
            g.userData["times"] = fall.pleats == true ? 10 : 2;
            Even(g);
            return g;
        }

        /// Normals, the same on both sides of the seam up the back. What `ComputeVertexNormals` gives, worked out in one go round the rings: for a
        /// net like this one the six triangles round a corner come down to the two halves of a hexagon. (A crew in long coats asks for it all the time.)
        public static void Even(BufferGeometry g)
        {
            var p = g.GetAttribute("position").array;
            var normal = g.attributes.normal;
            if (normal == null || normal.array.Length != p.Length) g.SetAttribute("normal", normal = new BufferAttribute(new float[p.Length], 3));
            var to = normal.array;
            const int w = (ROUND + 1) * 3, seam = ROUND * 3;
            Net(p, to, 0, ROUND, ROUND + 1, p.Length / w, true);
            for (var r = 0; r + w <= p.Length; r += w)
            {
                to[r + seam] = to[r];
                to[r + seam + 1] = to[r + 1];
                to[r + seam + 2] = to[r + 2];
            }
            normal.needsUpdate = true;
        }
        /// The normals of a net: `rows` of `many` corners, one row every `step` corners from `start` on. `closed`: it goes all the way round.
        [Unity.IL2CPP.CompilerServices.Il2CppSetOption(Unity.IL2CPP.CompilerServices.Option.ArrayBoundsChecks, false)]
        internal static void Net(float[] p, float[] to, int start, int many, int step, int rows, bool closed)
        {
            int w = step * 3;
            for (var row = 0; row < rows; row++)
            {
                int r = start * 3 + row * w, end = r + many * 3;
                bool up = row > 0, down = row + 1 < rows;
                for (var v = r; v < end; v += 3)
                {
                    bool left = closed || v > r, right = closed || v + 3 < end;
                    int lw = v > r ? v - 3 : end - 3, rt = v + 3 < end ? v + 3 : r;
                    double x = p[v], y = p[v + 1], z = p[v + 2], nx = 0, ny = 0, nz = 0;
                    // (Along an open edge the corner itself stands in for the ones that are not there.)
                    double rx = 0, ry = 0, rz = 0, lx = 0, ly = 0, lz = 0, ux = 0, uy = 0, uz = 0, ax = 0, ay = 0, az = 0, dx = 0, dy = 0, dz = 0, bx = 0, by = 0, bz = 0;
                    if (right) { rx = p[rt] - x; ry = p[rt + 1] - y; rz = p[rt + 2] - z; }
                    if (left) { lx = p[lw] - x; ly = p[lw + 1] - y; lz = p[lw + 2] - z; }
                    if (up)
                    {
                        ux = p[v - w] - x; uy = p[v - w + 1] - y; uz = p[v - w + 2] - z;
                        if (right) { ax = p[rt - w] - x; ay = p[rt - w + 1] - y; az = p[rt - w + 2] - z; }
                    }
                    if (down)
                    {
                        dx = p[v + w] - x; dy = p[v + w + 1] - y; dz = p[v + w + 2] - z;
                        if (left) { bx = p[lw + w] - x; by = p[lw + w + 1] - y; bz = p[lw + w + 2] - z; }
                    }
                    Cross(ax - dx, ay - dy, az - dz, ux - rx, uy - ry, uz - rz, ref nx, ref ny, ref nz);
                    Cross(lx - dx, ly - dy, lz - dz, bx - ux, by - uy, bz - uz, ref nx, ref ny, ref nz);
                    double far = Math.Sqrt(nx * nx + ny * ny + nz * nz), k = far > 0 ? 1 / far : 0;
                    to[v] = (float)(nx * k);
                    to[v + 1] = (float)(ny * k);
                    to[v + 2] = (float)(nz * k);
                }
            }
        }
        static void Cross(double ax, double ay, double az, double bx, double by, double bz, ref double x, ref double y, ref double z)
        {
            x += ay * bz - az * by;
            y += az * bx - ax * bz;
            z += ax * by - ay * bx;
        }

        /// The leg as it is drawn: how thick with its trousers on, from the bone.
        public static readonly (double, double) THIGH = (0.158, 0.142);
        public static readonly (double, double) SHIN = (0.142, 0.14);
        public const double CLEAR = 0.012;
        static readonly Vector3 a = new Vector3();
        static readonly Vector3 b = new Vector3();

        /// A bone under the cloth, from one end and along to the other, and how thick the leg is there.
        struct Bone
        {
            double fx, fy, fz, ax, ay, az, long2, r0, r1;
            public Bone(Vector3 from, Vector3 to, (double, double) r)
            {
                (fx, fy, fz, ax, ay, az) = (from.x, from.y, from.z, to.x - from.x, to.y - from.y, to.z - from.z);
                long2 = ax * ax + ay * ay + az * az;
                (r0, r1) = r;
            }

            /// Out of a leg's way: straight out from the bone, until it lies on the trousers.
            public void Clear(ref double x, ref double y, ref double z, double hug, double off)
            {
                double u = ((x - fx) * ax + (y - fy) * ay + (z - fz) * az) / long2;
                u = u > 0 ? u < 1 ? u : 1 : 0;
                double bx = x - (fx + ax * u), by = y - (fy + ay * u), bz = z - (fz + az * u);
                double far = Math.Sqrt(bx * bx + by * by + bz * bz);
                double thick = r0 + (r1 - r0) * u + CLEAR + off;
                if (far >= thick && hug == 0 || far <= 1e-4) return;
                double want = far < thick ? thick : far + (Math.Min(far, thick + 0.01) - far) * hug, k = (want - far) / far;
                x += bx * k;
                y += by * k;
                z += bz * k;
            }
        }

        /// A turn, in nine numbers: for so many corners that is quicker than the four of a quaternion.
        struct Spin
        {
            double a, b, c, d, e, f, g, h, i;
            public Spin(Quaternion q)
            {
                double x = q.x, y = q.y, z = q.z, w = q.w;
                (a, b, c) = (1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w));
                (d, e, f) = (2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w));
                (g, h, i) = (2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y));
            }
            public void Turn(ref double x, ref double y, ref double z)
            {
                double vx = x, vy = y, vz = z;
                x = a * vx + b * vy + c * vz;
                y = d * vx + e * vy + f * vz;
                z = g * vx + h * vy + i * vz;
            }
        }

        /// One leg as the cloth sees it.
        struct Limb
        {
            public double hx, hy, hz, kx, ky, kz;
            public Spin turn, bend;
            /// How far the cloth in front slides down the thigh, and how far the thigh is lifted.
            public double slide, lift;
            public Bone thigh, shin;
        }
        static readonly Limb[] limbs = new Limb[2];

        /// What of a skirt never changes while it is worn at one size: for every corner where it hangs, and how much of it goes
        /// with the left leg, with the thigh, with the shin, and down the thigh.
        sealed class Cloth
        {
            public const int Each = 7;
            public float[] from;
            public double sx, sy, sz;
            public double[] at;
            public readonly double[] lay = new double[20];
            public bool laid;
        }
        static Cloth ClothOf(Mesh skirt, float[] rest)
        {
            var c = skirt.userData.TryGetValue("lay", out var had) ? (Cloth)had : null;
            if (c == null) skirt.userData["lay"] = c = new Cloth();
            var s = skirt.scale;
            if (c.from == rest && c.sx == s.x && c.sy == s.y && c.sz == s.z) return c;
            (c.from, c.sx, c.sy, c.sz, c.laid) = (rest, s.x, s.y, s.z, false);
            var at = c.at = new double[rest.Length / 3 * Cloth.Each];
            for (int i = 0, k = 0; i + 2 < rest.Length; i += 3, k += Cloth.Each)
            {
                double x = rest[i] * s.x, y = rest[i + 1] * s.y, z = rest[i + 2] * s.z;
                at[k] = x;
                at[k + 1] = y;
                at[k + 2] = z;
                at[k + 3] = Smooth(x, -0.12, 0.12);
                at[k + 4] = Smooth(People.Rig.HipY + 0.07 - y, 0, 0.16);
                at[k + 5] = Smooth(People.Rig.HipY - People.Rig.Thigh + 0.05 - y, 0, 0.1);
                at[k + 6] = Math.Max(0, z) * at[k + 4] * Smooth(y, -0.45, -0.1);
            }
            return c;
        }

        static readonly double[] ring = new double[ROUND * 3];
        /// Evens the folds out round each ring: where one leg's share ends and the other's begins the hem came to ragged
        /// points on somebody sitting. Only as much as the cloth has moved: hanging straight it keeps its own folds.
        [Unity.IL2CPP.CompilerServices.Il2CppSetOption(Unity.IL2CPP.CompilerServices.Option.ArrayBoundsChecks, false)]
        static void Even(float[] pos, float[] rest, int times)
        {
            const int w = (ROUND + 1) * 3, seam = ROUND * 3;
            var was = ring;
            for (var pass = 0; pass < times; pass++)
                for (var r = 0; r + w <= pos.Length; r += w)
                {
                    for (var k = 0; k < seam; k++) was[k] = pos[r + k];
                    for (int k = 0, before = seam - 3, after = 3; k < seam; before = k, k += 3, after = k + 3 < seam ? k + 3 : 0)
                    {
                        double x = was[k], y = was[k + 1], z = was[k + 2];
                        double dx = rest[r + k] - x, dy = rest[r + k + 1] - y, dz = rest[r + k + 2] - z, moved = dx * dx + dy * dy + dz * dz;
                        // (Under 5 cm it stays as it is.)
                        if (moved > 0.0025)
                        {
                            var much = 0.35 * Smooth(Math.Sqrt(moved), 0.05, 0.2);
                            pos[r + k] = (float)(x + ((was[after] + was[before]) * 0.5 - x) * much);
                            pos[r + k + 1] = (float)(y + ((was[after + 1] + was[before + 1]) * 0.5 - y) * much);
                            pos[r + k + 2] = (float)(z + ((was[after + 2] + was[before + 2]) * 0.5 - z) * much);
                        }
                        if (k != 0) continue;
                        pos[r + seam] = pos[r];
                        pos[r + seam + 1] = pos[r + 1];
                        pos[r + seam + 2] = pos[r + 2];
                    }
                }
        }

        /// How a leg stands, and whether that is as it was (to within `near`).
        static bool As(double[] lay, ref int k, double v, double near) => Math.Abs(v - lay[k++]) < near;
        static bool As(double[] lay, ref int k, Quaternion q, double near) => As(lay, ref k, q.x, near) & As(lay, ref k, q.y, near) & As(lay, ref k, q.z, near) & As(lay, ref k, q.w, near);
        static void Keep(double[] lay, ref int k, Quaternion q) { lay[k++] = q.x; lay[k++] = q.y; lay[k++] = q.z; lay[k++] = q.w; }

        /// `near`: a smaller move than this leaves the cloth as it lies.
        /// Lays the skirt over the legs. Each spot goes with the thigh beside it, and below the knee with the shin; the
        /// cloth between them is stretched from one leg to the other, as over a lap. Nothing of it ends up inside a leg.
        /// `near`: a smaller move than this leaves the cloth as it lies.
        /// (Done for everybody in a long coat in every picture, so it is all plain numbers in here.)
        [Unity.IL2CPP.CompilerServices.Il2CppSetOption(Unity.IL2CPP.CompilerServices.Option.ArrayBoundsChecks, false)]
        public static void DrapeSkirt(Mesh skirt, People.Leg[] legs, double near = 0.004)
        {
            var g = skirt.geometry;
            var posed = g.GetAttribute("position");
            float[] pos = posed.array, rest = g.GetAttribute("rest").array;
            var cloth = ClothOf(skirt, rest);
            var lay = cloth.lay;
            var same = cloth.laid;
            var n = 0;
            for (var l = 0; l < 2 && same; l++) same = As(lay, ref n, legs[l].hip.quaternion, near) & As(lay, ref n, legs[l].knee.quaternion, near) & As(lay, ref n, legs[l].hip.position.y, near);
            if (same) return;
            n = 0;
            for (var l = 0; l < 2; l++)
            {
                Object3D hip = legs[l].hip, knee = legs[l].knee;
                Keep(lay, ref n, hip.quaternion);
                Keep(lay, ref n, knee.quaternion);
                lay[n++] = hip.position.y;
                ref var m = ref limbs[l];
                (m.hx, m.hy, m.hz) = (hip.position.x, hip.position.y, hip.position.z);
                (m.kx, m.ky, m.kz) = (knee.position.x, knee.position.y, knee.position.z);
                (m.turn, m.bend) = (new Spin(hip.quaternion), new Spin(knee.quaternion));
                a.Copy(knee.position).ApplyQuaternion(hip.quaternion).Add(hip.position);
                b.Set(0, -People.Rig.ShinLong, 0).ApplyQuaternion(knee.quaternion).ApplyQuaternion(hip.quaternion).Add(a);
                m.thigh = new Bone(hip.position, a, THIGH);
                m.shin = new Bone(a, b, SHIN);
                // How far the thigh is lifted: the cloth behind it is then under it, flat against it.
                m.lift = Smooth(b.Set(0, -1, 0).ApplyQuaternion(hip.quaternion).z, 0.3, 0.9);
                // Lifted, it has its crease at the belly: the cloth in front slides down the thigh to lie on it.
                m.slide = 0.6 * Smooth(-hip.rotation.x, 0.5, 1.8);
            }
            cloth.laid = true;
            var (snug, off, times) = ((double)g.userData["snug"], (double)g.userData["off"], (int)g.userData["times"]);
            double sx = cloth.sx, sy = cloth.sy, sz = cloth.sz;
            var at = cloth.at;
            for (int i = 0, c = 0; i + 2 < pos.Length; i += 3, c += Cloth.Each)
            {
                double x = at[c], y = at[c + 1], z = at[c + 2], left = at[c + 3], onThigh = at[c + 4], onShin = at[c + 5];
                double px = 0, py = 0, pz = 0;
                for (var k = 0; k < 2; k++)
                {
                    double share = k != 0 ? 1 - left : left;
                    if (share == 0) continue;
                    ref var m = ref limbs[k];
                    if (onThigh == 0) { px += x * share; py += y * share; pz += z * share; continue; }
                    double ax = x - m.hx, ay = y - m.hy, az = z - m.hz;
                    if (onShin != 0)
                    {
                        double qx = ax - m.kx, qy = ay - m.ky, qz = az - m.kz;
                        m.bend.Turn(ref qx, ref qy, ref qz);
                        ax += (qx + m.kx - ax) * onShin;
                        ay += (qy + m.ky - ay) * onShin;
                        az += (qz + m.kz - az) * onShin;
                    }
                    ay -= m.slide * at[c + 6];
                    m.turn.Turn(ref ax, ref ay, ref az);
                    px += (x + (ax + m.hx - x) * onThigh) * share;
                    py += (y + (ay + m.hy - y) * onThigh) * share;
                    pz += (z + (az + m.hz - z) * onThigh) * share;
                }
                for (var k = 0; k < 2; k++)
                {
                    ref var m = ref limbs[k];
                    double own = Math.Max(0, (k != 0 ? 1 - left : left) * 2 - 1);
                    if (y < 0.03) m.thigh.Clear(ref px, ref py, ref pz, m.lift * onThigh * own * (z < 0 ? 1 : snug), off);
                    if (onShin != 0) m.shin.Clear(ref px, ref py, ref pz, 0, off);
                }
                pos[i] = (float)(px / sx);
                pos[i + 1] = (float)(py / sy);
                pos[i + 2] = (float)(pz / sz);
            }
            Even(pos, rest, times);
            // Evened out that much, some of it is back in a leg: out again.
            if (times > 2)
                for (var i = 0; i + 2 < pos.Length; i += 3)
                {
                    double x = pos[i] * sx, y = pos[i + 1] * sy, z = pos[i + 2] * sz;
                    if (y > 0.03) continue;
                    for (var k = 0; k < 2; k++)
                    {
                        limbs[k].thigh.Clear(ref x, ref y, ref z, 0, off);
                        limbs[k].shin.Clear(ref x, ref y, ref z, 0, off);
                    }
                    pos[i] = (float)(x / sx);
                    pos[i + 1] = (float)(y / sy);
                    pos[i + 2] = (float)(z / sz);
                }
            posed.needsUpdate = true;
            Even(g);
            g.boundingSphere = null; // (worked out again by whoever asks: nobody does in most pictures)
        }

    }
}
