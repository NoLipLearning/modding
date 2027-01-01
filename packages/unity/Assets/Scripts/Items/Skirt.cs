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

        /// Normals, the same on both sides of the seam up the back.
        public static void Even(BufferGeometry g)
        {
            g.ComputeVertexNormals();
            var n = g.GetAttribute("normal");
            int w = ROUND + 1;
            for (var i = 0; i < n.count; i += w)
            {
                a.FromBufferAttribute(n, i)
                    .Add(b.FromBufferAttribute(n, i + ROUND))
                    .Normalize();
                n.SetXYZ(i, a.x, a.y, a.z);
                n.SetXYZ(i + ROUND, a.x, a.y, a.z);
            }
        }

        /// The leg as it is drawn: how thick with its trousers on, from the bone.
        public static readonly (double, double) THIGH = (0.158, 0.142);
        public static readonly (double, double) SHIN = (0.142, 0.14);
        public const double CLEAR = 0.012;
        static readonly Vector3 a = new Vector3();
        static readonly Vector3 b = new Vector3();
        static readonly Vector3 p0 = new Vector3();
        static readonly Vector3 p1 = new Vector3();
        static readonly Vector3 p2 = new Vector3();

        public sealed class Bone
        {
            public Vector3 from;
            public Vector3 to;
            public (double, double) r;
        }

        /// Out of a leg's way: straight out from the bone, until it lies on the trousers.
        public static void ClearOf(Vector3 p, Bone bone, double hug, double off)
        {
            var (from, to, r) = (bone.from, bone.to, bone.r);
            a.SubVectors(to, from);
            double u = Math.Min(1, Math.Max(0, b.SubVectors(p, from).Dot(a) / a.LengthSq()));
            b.Copy(from).AddScaledVector(a, u).Sub(p).Negate();
            double far = b.Length();
            double thick = r.Item1 + (r.Item2 - r.Item1) * u + CLEAR + off;
            double want = far < thick ? thick : far + (Math.Min(far, thick + 0.01) - far) * hug;
            if (far > 1e-4)
                p.AddScaledVector(b, (want - far) / far);
        }

        /// Evens the folds out round each ring: where one leg's share ends and the other's begins the hem came to ragged
        /// points on somebody sitting. Only as much as the cloth has moved: hanging straight it keeps its own folds.
        public static void Even(BufferAttribute pos, BufferAttribute rest, double times)
        {
            int w = ROUND + 1;
            for (var pass = 0; pass < times; pass++)
                for (var r = 0; r < pos.count; r += w)
                {
                    for (var k = 0; k < ROUND; k++)
                        ring[k].FromBufferAttribute(pos, r + k);
                    for (var k = 0; k < ROUND; k++)
                    {
                        var here = ring[k];
                        a.AddVectors(ring[(k + 1) % ROUND], ring[(k + ROUND - 1) % ROUND]).MultiplyScalar(0.5);
                        double moved = b.FromBufferAttribute(rest, r + k).DistanceTo(here);
                        a.LerpVectors(here, a, 0.35 * Smooth(moved, 0.05, 0.2));
                        pos.SetXYZ(r + k, a.x, a.y, a.z);
                        if (!(k != 0))
                            pos.SetXYZ(r + ROUND, a.x, a.y, a.z);
                    }
                }
        }

        static readonly List<Vector3> ring = Js.From(ROUND, _ => new Vector3());

        /// `near`: a smaller move than this leaves the cloth as it lies.
        /// Lays the skirt over the legs. Each spot goes with the thigh beside it, and below the knee with the shin; the
        /// cloth between them is stretched from one leg to the other, as over a lap. Nothing of it ends up inside a leg.
        public static void DrapeSkirt(Mesh skirt, People.Leg[] legs, double near = 0.004)
        {
            var was = skirt.userData.TryGetValue("lay", out var old) ? (List<double>)old : null;
            var now = legs.FlatMap(l => new List<double> { l.hip.quaternion.x, l.hip.quaternion.y, l.hip.quaternion.z, l.hip.quaternion.w, l.knee.quaternion.x, l.knee.quaternion.y, l.knee.quaternion.z, l.knee.quaternion.w, l.hip.position.y });
            now.AddRange(new[] { skirt.scale.x, skirt.scale.y });
            if (was != null && now.Map((v, i) => Math.Abs(v - was[i]) < near).Every(same => same))
                return;
            skirt.userData["lay"] = now;
            var g = skirt.geometry;
            var pos = g.GetAttribute("position"); var rest = g.GetAttribute("rest");
            var scale = skirt.scale;
            var (snug, off, times) = ((double)g.userData["snug"], (double)g.userData["off"], (int)g.userData["times"]);
            var bones = legs.Map(l =>
            {
                var (hip, knee) = (l.hip, l.knee);
                var mid = new Vector3().Copy(knee.position).ApplyQuaternion(hip.quaternion).Add(hip.position);
                var end = new Vector3(0, -People.Rig.ShinLong, 0)
                    .ApplyQuaternion(knee.quaternion)
                    .ApplyQuaternion(hip.quaternion)
                    .Add(mid);
                /// How far the thigh is lifted: the cloth behind it is then under it, flat against it.
                double lift = Smooth(b.Set(0, -1, 0).ApplyQuaternion(hip.quaternion).z, 0.3, 0.9);
                /// Lifted, it has its crease at the belly: the cloth in front slides down the thigh to lie on it.
                double slide = 0.6 * Smooth(-hip.rotation.x, 0.5, 1.8);
                return (slide: slide, thigh: new Bone { from = hip.position, to = mid, r = THIGH }, shin: new Bone { from = mid, to = end, r = SHIN }, lift: lift);
            });
            for (var i = 0; i < pos.count; i++)
            {
                p0.FromBufferAttribute(rest, i).Multiply(scale);
                var (x, y, z) = (p0.x, p0.y, p0.z);
                double left = Smooth(x, -0.12, 0.12);
                double onThigh = Smooth(People.Rig.HipY + 0.07 - y, 0, 0.16);
                double onShin = Smooth(People.Rig.HipY - People.Rig.Thigh + 0.05 - y, 0, 0.1);
                p2.Set(0, 0, 0);
                for (var k = 0; k < legs.Length; k++)
                {
                    var (hip, knee) = (legs[k].hip, legs[k].knee);
                    double share = k != 0 ? 1 - left : left;
                    if (!(share != 0))
                        continue;
                    a.Copy(p0).Sub(hip.position);
                    if (onShin != 0)
                    {
                        p1.Copy(a).Sub(knee.position).ApplyQuaternion(knee.quaternion).Add(knee.position);
                        a.Lerp(p1, onShin);
                    }
                    a.y -= bones[k].slide * Math.Max(0, z) * onThigh * Smooth(y, -0.45, -0.1);
                    a.ApplyQuaternion(hip.quaternion).Add(hip.position);
                    p2.AddScaledVector(p1.Copy(p0).Lerp(a, onThigh), share);
                }
                for (var k = 0; k < bones.Count; k++)
                {
                    var (_, thigh, shin, lift) = bones[k];
                    double own = Math.Max(0, (k != 0 ? 1 - left : left) * 2 - 1);
                    if (y < 0.03)
                        ClearOf(p2, thigh, lift * onThigh * own * (z < 0 ? 1 : snug), off);
                    if (onShin != 0)
                        ClearOf(p2, shin, 0, off);
                }
                pos.SetXYZ(i, p2.x / scale.x, p2.y / scale.y, p2.z / scale.z);
            }
            Even(pos, rest, times);
            // Evened out that much, some of it is back in a leg: out again.
            if (times > 2)
                for (var i = 0; i < pos.count; i++)
                {
                    p2.FromBufferAttribute(pos, i).Multiply(scale);
                    if (p2.y > 0.03)
                        continue;
                    foreach (var (_, thigh, shin, _) in bones)
                    {
                        ClearOf(p2, thigh, 0, off);
                        ClearOf(p2, shin, 0, off);
                    }
                    pos.SetXYZ(i, p2.x / scale.x, p2.y / scale.y, p2.z / scale.z);
                }
            pos.needsUpdate = true;
            Even(g);
            g.ComputeBoundingSphere();
        }
    }
}
