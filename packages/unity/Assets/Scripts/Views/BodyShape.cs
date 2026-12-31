using System;
using System.Collections.Generic;
using PaidLeave.People;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// What a body really looks like from outside, for soft things that lie on it (the drone's net): a line through each
    /// part, and how thick the part is all round that line, measured on the drawn shapes themselves. So a bun, big hair,
    /// a hat, a belly and a coat all count, whoever it is.
    public static class BodyShape
    {
        const int LON = 16, LAT = 6;
        /// The middle of the line in slices all round, then a cap over each end.
        const int SLICES = 5, CAP = SLICES * LON, CELLS = CAP + 2 * LAT * LON;

        /// Which way round and how far along: `t` on the line, (x, y, z) from there in the part's own space, y along the line.
        public static int CellOf(double t, double x, double y, double z)
        {
            var lon = (int)Math.Floor((Math.Atan2(z, x) / Math.PI + 1) / 2 * LON) % LON;
            if (t > 0 && t < 1) return Math.Min(SLICES - 1, (int)Math.Floor(t * SLICES)) * LON + lon;
            var len = Math.Sqrt(x * x + y * y + z * z);
            var lat = Math.Asin(Math.Min(1, Math.Abs(y) / (len == 0 ? 1 : len))) / (Math.PI / 2);
            return CAP + ((t > 0 ? LAT : 0) + Math.Min(LAT - 1, (int)Math.Floor(lat * LAT))) * LON + lon;
        }

        /// One part: the line from (0, `from`, 0) to (0, `to`, 0) in its joint's space, and how thick it is round that.
        public sealed class Part
        {
            public Joint joint;
            public Vector3 from, to;
            public float[] map;
            public double most;
        }

        static readonly (Joint joint, double from, double to)[] LINES =
        {
            (Joint.Neck, 0.16, 0.34),
            (Joint.Spine, 0.05, 0.36),
            (Joint.Hips, -0.05, 0.08),
            (Joint.ShoulderL, -0.24, -0.02),
            (Joint.ShoulderR, -0.24, -0.02),
            (Joint.ElbowL, -0.2, -0.02),
            (Joint.ElbowR, -0.2, -0.02),
            (Joint.HipL, -0.24, -0.04),
            (Joint.HipR, -0.24, -0.04),
            (Joint.KneeL, -0.24, -0.02),
            (Joint.KneeR, -0.24, -0.02),
        };

        static void Walk(Bones bones, Object3D o, int joint, Matrix4 back, List<double>[] spots, Vector3 p)
        {
            if (!o.visible) return;
            for (var j = 0; j < Bones.Count; j++)
                if (bones.All[j] == o)
                {
                    joint = j;
                    back = o.matrixWorld.Clone().Invert();
                }
            var at = o is Mesh mesh && !(o is PaidLeave.Three.LineSegments || o is PaidLeave.Three.Line || o is PaidLeave.Three.Points) ? mesh.geometry.attributes.position : null;
            if (at != null)
            {
                var to = back.Clone().Multiply(o.matrixWorld);
                var list = spots[joint] ?? (spots[joint] = new List<double>());
                var skip = Math.Max(1, at.count / 4000);
                for (var i = 0; i < at.count; i += skip)
                {
                    p.FromBufferAttribute(at, i).ApplyMatrix4(to);
                    list.Add(p.x); list.Add(p.y); list.Add(p.z);
                }
            }
            for (var i = 0; i < o.children.Count; i++) Walk(bones, o.children[i], joint, back, spots, p);
        }

        /// Measures somebody as they are drawn now. Lengths come out in metres.
        public static List<Part> MeasureBody(Bones bones)
        {
            var root = bones.root;
            root.UpdateWorldMatrix(true, true);
            var spots = new List<double>[Bones.Count];
            var p = new Vector3();
            Walk(bones, root, (int)Joint.Root, root.matrixWorld.Clone().Invert(), spots, p);
            var scale = new Vector3();
            root.matrixWorld.Decompose(new Vector3(), new Quaternion(), scale);
            var size = scale.y;
            var parts = new List<Part>(LINES.Length);
            foreach (var (joint, from, to) in LINES)
            {
                var raw = new float[CELLS];
                var list = spots[(int)joint];
                for (var i = 0; list != null && i < list.Count; i += 3)
                {
                    double x = list[i], y = list[i + 1], z = list[i + 2];
                    var t = Math.Min(1, Math.Max(0, (y - from) / (to - from)));
                    var up = y - from - (to - from) * t;
                    var c = CellOf(t, x, up, z);
                    raw[c] = (float)Math.Max(raw[c], Math.Sqrt(x * x + up * up + z * z) * size);
                }
                // No gaps and no steps: every cell is at least nearly as thick as the ones beside it.
                var map = (float[])raw.Clone();
                for (var c = 0; c < CELLS; c++)
                {
                    int row = c / LON, lon = c % LON;
                    for (var d = -1; d <= 1; d += 2)
                    {
                        map[c] = (float)Math.Max(map[c], 0.9 * raw[row * LON + (lon + d + LON) % LON]);
                        var next = row + d;
                        var same = row < SLICES ? next >= 0 && next < SLICES : next >= SLICES && (int)Math.Floor((next - SLICES) / (double)LAT) == (row - SLICES) / LAT;
                        if (same && next < CELLS / LON) map[c] = (float)Math.Max(map[c], 0.9 * raw[next * LON + lon]);
                    }
                }
                double most = double.NegativeInfinity;
                foreach (var m in map) most = Math.Max(most, m);
                parts.Add(new Part { joint = joint, from = new Vector3(0, from, 0), to = new Vector3(0, to, 0), map = map, most = most });
            }
            return parts;
        }
    }
}
