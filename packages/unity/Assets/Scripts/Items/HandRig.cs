using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Items.HandSculpt;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Items
{
    /// A hand whose every joint bends (handRig.ts): the hands of the gestures, the fists and the shove. The palm is the sculpted one; each
    /// finger is a tube redrawn along its own bend whenever the pose changes, so a finger curls like a finger instead of one stiff hand
    /// being swapped for another.
    ///
    /// Hand space is `HandSculpt`'s: wrist at the origin, fingers +y, thumb +x (-x on the left), palm +z.
    public static class HandRig
    {
        /// A pose as plain numbers, so any two can be mixed: 12 finger joints, 4 leans, 3 thumb directions.
        public const int POSE_N = 25;

        public static double[] PackPose(HandShape s)
        {
            var to = new double[POSE_N];
            for (var f = 0; f < 4; f++)
            {
                (to[f * 3], to[f * 3 + 1], to[f * 3 + 2]) = s.fingers[f];
                to[12 + f] = s.spread?[f] ?? 0;
            }
            for (var j = 0; j < 3; j++)
            {
                var (x, y, z) = s.thumb[j];
                var l = Hypot(x, y, z);
                if (l == 0) l = 1;
                (to[16 + j * 3], to[17 + j * 3], to[18 + j * 3]) = (x / l, y / l, z / l);
            }
            return to;
        }

        const int SEG = 12;
        /// Rings along a finger; more would not show.
        const int RINGS = 22;
        static readonly (double, double, double)[] KNUCKLE = { (0.0295, 0.087, 0), (0.0098, 0.091, 0), (-0.0098, 0.088, 0), (-0.028, 0.08, 0) };
        static readonly double[][] BONES = { new[] { 0.044, 0.028, 0.025 }, new[] { 0.049, 0.031, 0.026 }, new[] { 0.045, 0.029, 0.025 }, new[] { 0.035, 0.023, 0.022 } };
        static readonly (double, double, double) THUMB_ROOT = (0.024, 0.02, 0.009);
        static readonly double[] THUMB_BONES = { 0.046, 0.034, 0.03 };
        /// Chunky cartoon fingers, but slim enough to tell apart.
        static readonly double[] THICK = { 0.0142, 0.0146, 0.0139, 0.0124 };
        const double THUMB_THICK = 0.0165;
        /// The sizes of the four fingers and of the thumb, for working out how they close round a thing (`Fingers`).
        public static ((double x, double y, double z) root, double[] bones, double thick) FingerBones(int f) => (KNUCKLE[f], BONES[f], THICK[f]);
        public static ((double x, double y, double z) root, double[] bones) ThumbBones() => (THUMB_ROOT, THUMB_BONES);

        const byte GLOVE = 0, SKIN = 1, GUARD = 2, NAIL = 5;
        const int NAIL_U = 5, NAIL_V = 4;
        static double Smooth(double x)
        {
            var t = Clamp01(x);
            return t * t * (3 - 2 * t);
        }

        struct Row { public double s, r; public byte slot; }
        /// Where along a digit (from its knuckle) each ring sits; the glove's hem is two rings in one place.
        static Row[] Rings(double len, double r, double hem)
        {
            var to = new List<Row>();
            const int gloveN = 6, n = RINGS - gloveN - 1;
            // A round knuckle, inside the palm on a straight finger: a fist turns this end outward.
            foreach (var (back, wide) in new[] { (0.75, 0.01), (0.62, 0.55), (0.35, 0.88) }) to.Add(new Row { s = -r * back, r = r * 1.1 * wide, slot = GLOVE });
            for (var i = 0; i < gloveN; i++) to.Add(new Row { s = hem * i / (gloveN - 1), r = r * 1.1, slot = GLOVE });
            // A rolled hem, then bare skin a little thinner.
            to.Add(new Row { s = hem + 0.0015, r = r * 1.06, slot = GLOVE });
            for (var i = 0; i < n; i++)
            {
                var s = hem + 0.0015 + (len - hem - 0.0015) * i / (n - 1);
                to.Add(new Row { s = s, r = r * (1 - 0.16 * (s / len)), slot = SKIN });
            }
            return to.ToArray();
        }

        sealed class Digit
        {
            public Row[] rows;
            public double[] bones;
            public (double, double, double) root;
            public double len, r;
            public int at, nailAt;
            /// The first corner after it.
            public int End => nailAt + NAIL_U * NAIL_V;
        }
        static readonly Digit[] DIGITS = new Digit[5];
        /// How many corners the five digits have, their triangles as the left hand has them, and what each corner is.
        static readonly int VERTS;
        static readonly int[] INDEX;
        static readonly byte[] SLOTS;
        static HandRig()
        {
            var index = new List<int>();
            var slots = new List<byte>();
            for (var f = 0; f < 5; f++)
            {
                var thumb = f == 4;
                var bones = thumb ? THUMB_BONES : BONES[f];
                double len = bones[0] + bones[1] + bones[2], r = thumb ? THUMB_THICK : THICK[f];
                var d = DIGITS[f] = new Digit { rows = Rings(len, r, bones[0] * (thumb ? 0.95 : 0.72)), bones = bones, root = thumb ? THUMB_ROOT : KNUCKLE[f], len = len, r = r, at = slots.Count };
                for (var i = 0; i < d.rows.Length; i++)
                    for (var j = 0; j < SEG; j++)
                    {
                        slots.Add(d.rows[i].slot);
                        if (i == d.rows.Length - 1) continue;
                        int a = d.at + i * SEG + j, b = d.at + i * SEG + (j + 1) % SEG;
                        index.AddRange(new[] { a, b, a + SEG, b, b + SEG, a + SEG });
                    }
                d.nailAt = slots.Count;
                for (var i = 0; i < NAIL_U; i++)
                    for (var j = 0; j < NAIL_V; j++)
                    {
                        slots.Add(NAIL);
                        if (i == NAIL_U - 1 || j == NAIL_V - 1) continue;
                        var a = d.nailAt + i * NAIL_V + j;
                        index.AddRange(new[] { a, a + 1, a + NAIL_V, a + 1, a + NAIL_V + 1, a + NAIL_V });
                    }
            }
            (VERTS, INDEX, SLOTS) = (slots.Count, index.ToArray(), slots.ToArray());
        }

        /// Which way a digit runs at `s` along it: `lean` and three joints for a finger, three directions for the thumb.
        static void Way(double[] p, int f, double b0, double b1, double sinLean, double cosLean, double s, out double x, out double y, out double z)
        {
            const double h = 0.011;
            double j1 = Smooth((s - b0 + h) / (2 * h)), j2 = Smooth((s - b0 - b1 + h) / (2 * h));
            if (f < 4)
            {
                double a = p[f * 3] * Smooth((s + 0.012) / 0.022) + p[f * 3 + 1] * j1 + p[f * 3 + 2] * j2, c = Math.Cos(a);
                (x, y, z) = (sinLean * c, cosLean * c, Math.Sin(a));
                return;
            }
            double Mix(int k)
            {
                double u = p[16 + k], v = p[19 + k], w = p[22 + k];
                return (u + (v - u) * j1) * (1 - j2) + w * j2;
            }
            (x, y, z) = (Mix(0), Mix(1), Mix(2));
            var l = Hypot(x, y, z);
            if (l == 0) return;
            (x, y, z) = (x / l, y / l, z / l);
        }

        static readonly double[] COS = new double[SEG], SIN = Round();
        static double[] Round()
        {
            var sin = new double[SEG];
            for (var j = 0; j < SEG; j++)
            {
                var a = (double)j / SEG * Math.PI * 2;
                (COS[j], sin[j]) = (Math.Cos(a), Math.Sin(a));
            }
            return sin;
        }

        static void Put(float[] pos, float[] nor, int i, int flip, double x, double y, double z, double nx, double ny, double nz)
        {
            var l = Hypot(nx, ny, nz);
            if (l == 0) l = 1;
            i *= 3;
            pos[i] = (float)(x * flip);
            pos[i + 1] = (float)y;
            pos[i + 2] = (float)z;
            nor[i] = (float)(nx / l * flip);
            nor[i + 1] = (float)(ny / l);
            nor[i + 2] = (float)(nz / l);
        }

        /// Redraws the five digits of a right hand (`flip` -1: a left one) into `pos` and `nor`.
        public static void DrawDigits(double[] p, int flip, float[] pos, float[] nor)
        {
            for (var f = 0; f < 5; f++)
            {
                var d = DIGITS[f];
                double b0 = d.bones[0], b1 = d.bones[1], last = 0;
                var (x, y, z) = d.root;
                // The sideways axis of the finger's bend (constant for a finger; carried along for the thumb).
                double lean = f < 4 ? p[12 + f] : 0, sinLean = Math.Sin(lean), cosLean = Math.Cos(lean);
                double sx = cosLean, sy = -sinLean, sz = 0;
                if (f == 4) (sx, sy, sz) = (0.35, -0.3, 0.88);
                double tipX = 0, tipY = 0, tipZ = 0, tx = 0, ty = 1, tz = 0, px = 0, py = 0, pz = 1;
                for (var i = 0; i < d.rows.Length; i++)
                {
                    var row = d.rows[i];
                    // Walk the bend in small steps, so a tight curl keeps the finger's length.
                    var steps = Math.Max(1, (int)Math.Ceiling((row.s - last) / 0.003));
                    var ds = (row.s - last) / steps;
                    for (var k = 0; k < steps; k++)
                    {
                        Way(p, f, b0, b1, sinLean, cosLean, last + ds * (k + 0.5), out tx, out ty, out tz);
                        x += tx * ds;
                        y += ty * ds;
                        z += tz * ds;
                    }
                    last = row.s;
                    Way(p, f, b0, b1, sinLean, cosLean, row.s, out tx, out ty, out tz);
                    var t = sx * tx + sy * ty + sz * tz;
                    sx -= tx * t;
                    sy -= ty * t;
                    sz -= tz * t;
                    var l = Hypot(sx, sy, sz);
                    if (l == 0) l = 1;
                    sx /= l;
                    sy /= l;
                    sz /= l;
                    // Palm side of the finger: side x along.
                    (px, py, pz) = (sy * tz - sz * ty, sz * tx - sx * tz, sx * ty - sy * tx);
                    // The round end, the pad of the fingertip and a little bulge at each joint.
                    double left = d.len - row.s, tip = left < row.r ? (row.r - left) / row.r : 0;
                    var dome = left < row.r ? Math.Sqrt(Max(0, 1 - tip * tip)) : 1;
                    double k1 = (row.s - b0) / 0.007, k2 = (row.s - b0 - b1) / 0.006;
                    var r = row.r * dome * (row.slot == SKIN ? 1 + 0.05 * (Math.Exp(-(k1 * k1)) + Math.Exp(-(k2 * k2))) : 1);
                    for (var j = 0; j < SEG; j++)
                    {
                        double c = COS[j], s = SIN[j], flat = s < 0 ? 0.93 : 1;
                        double nx = sx * c + px * s, ny = sy * c + py * s, nz = sz * c + pz * s;
                        Put(pos, nor, d.at + i * SEG + j, flip,
                            x + (sx * c + px * s * flat) * r, y + (sy * c + py * s * flat) * r, z + (sz * c + pz * s * flat) * r,
                            nx * (1 - tip) + tx * tip, ny * (1 - tip) + ty * tip, nz * (1 - tip) + tz * tip);
                    }
                    if (left >= d.r * 1.15) (tipX, tipY, tipZ) = (x, y, z);
                }
                // The nail: a small curved plate on the back of the last bone.
                double w = d.r * 0.62, along = d.r * 1.35;
                for (var i = 0; i < NAIL_U; i++)
                    for (var j = 0; j < NAIL_V; j++)
                    {
                        double u = (double)i / (NAIL_U - 1), v = (double)j / (NAIL_V - 1) * 2 - 1;
                        var wide = w * (i == 0 ? 0.7 : i == NAIL_U - 1 ? 0.75 : 1);
                        double a = u * along - d.r * 0.35, lift = d.r * (0.9 - 0.22 * v * v - 0.42 * Math.Pow(Max(0, u - 0.45), 1.6));
                        Put(pos, nor, d.nailAt + i * NAIL_V + j, flip,
                            tipX + tx * a + sx * wide * v - px * lift, tipY + ty * a + sy * wide * v - py * lift, tipZ + tz * a + sz * wide * v - pz * lift,
                            -px + sx * v * 0.5, -py + sy * v * 0.5, -pz + sz * v * 0.5);
                    }
            }
        }

        static readonly HandShape NO_FINGERS = new HandShape { fingers = new (double, double, double)[4], thumb = Ways((1, 0, 0), (1, 0, 0), (1, 0, 0)) };

        internal static BufferGeometry DigitsGeometry(bool left) =>
            // Wound so that the outside is what shows. (The marks are shared: nobody changes them.)
            Painted(new float[VERTS * 3], new float[VERTS * 3], (int[])DigitsLayout(left).index.Clone(), SLOTS);

        /// The five digits' corner count, triangles and which corners are nails, for a hand drawn in one piece. Shared, not to be changed.
        public sealed class Layout { public int verts; public int[] index; public bool[] nails; }
        static readonly Layout[] LAYOUTS = new Layout[2];
        public static Layout DigitsLayout(bool left)
        {
            ref var l = ref LAYOUTS[left ? 1 : 0];
            if (l != null) return l;
            var index = (int[])INDEX.Clone();
            if (!left) Flip(index);
            return l = new Layout { verts = VERTS, index = index, nails = Array.ConvertAll(SLOTS, s => s == NAIL) };
        }

        /// Where a round took a finger off: which one (4 is the thumb), and the ring the stump ends at.
        public struct Stump { public int digit, row; }
        /// The first ring that stands clear of the palm, on a finger and on the thumb.
        const int CLEAR = 9;
        /// The middle and the thickness of one ring of a drawn digit.
        static (double x, double y, double z, double r) RingAt(float[] pos, int digit, int row)
        {
            var from = DIGITS[digit].at + row * SEG;
            double x = 0, y = 0, z = 0;
            for (var i = from; i < from + SEG; i++)
            {
                x += (double)pos[i * 3] / SEG;
                y += (double)pos[i * 3 + 1] / SEG;
                z += (double)pos[i * 3 + 2] / SEG;
            }
            var o = from * 3;
            return (x, y, z, Hypot(pos[o] - x, pos[o + 1] - y, pos[o + 2] - z));
        }
        /// The finger a round meets, or null when it goes into the palm (or past the hand). `o` and `d` are the shot in the hand's own space,
        /// `pos` the digits as drawn. `slack` is how near a miss still counts.
        public static Stump? DigitHit(float[] pos, Vector3 o, Vector3 d, double slack = 0.004)
        {
            Stump? best = null;
            var first = double.PositiveInfinity;
            for (var digit = 0; digit < DIGITS.Length; digit++)
            {
                var many = DIGITS[digit].rows.Length;
                for (var row = CLEAR; row < many; row++)
                {
                    var (x, y, z, r) = RingAt(pos, digit, row);
                    var t = (x - o.x) * d.x + (y - o.y) * d.y + (z - o.z) * d.z;
                    var off = Hypot(x - o.x - d.x * t, y - o.y - d.y * t, z - o.z - d.z * t);
                    if (off > r + slack) continue;
                    // The ring the round goes through the middle of.
                    var near = t + off;
                    if (near < first) (first, best) = (near, new Stump { digit = digit, row = Math.Min(row, many - 4) });
                }
            }
            return best;
        }
        /// Ends a drawn digit at its stump: everything past it is folded into the middle of the cut.
        public static void CutDigit(float[] pos, float[] nor, Stump at)
        {
            var (x, y, z, _) = RingAt(pos, at.digit, at.row);
            var (bx, by, bz, _) = RingAt(pos, at.digit, at.row - 1);
            var l = Hypot(x - bx, y - by, z - bz);
            if (l == 0) l = 1;
            var g = DIGITS[at.digit];
            for (var i = (g.at + at.row * SEG) * 3; i < g.End * 3; i += 3)
            {
                (pos[i], pos[i + 1], pos[i + 2]) = ((float)x, (float)y, (float)z);
                (nor[i], nor[i + 1], nor[i + 2]) = ((float)((x - bx) / l), (float)((y - by) / l), (float)((z - bz) / l));
            }
        }
        /// How red a corner of the hand is beside a stump: 1 on the cut, less for a few rings below it.
        public static double StumpRed(int i, Stump at)
        {
            var g = DIGITS[at.digit];
            if (i < g.at || i >= g.End) return 0;
            return Clamp01(1 - (at.row - 1 - (i - g.at) / SEG) * 0.3);
        }
        /// The palm alone, coarser than the officer's own: it is seen from a metre or more. Shared, not to be changed.
        public static HandMesh PalmMesh(bool left) => PALMS[left ? 1 : 0] ??= SculptHand(NO_FINGERS, left, 0.006, NO_BONES);
        static readonly HandMesh[] PALMS = new HandMesh[2];

        /// Fields over the palm: below zero is inside the shape that gets its own colour. The strap round the wrist, the plate over the
        /// knuckles, and the grooves that split it in four.
        static double Strap(double x, double y, double z) => Abs(y + 0.017) - 0.0065;
        static double Plate(double x, double y, double z) => Max(Hypot(Max(0, Abs(x) - 0.026), Max(0, Abs(y - 0.08) - 0.006)) - 0.0095, z + 0.004);
        static readonly double[] GROOVE_AT = { -0.0185, 0, 0.0185 };
        static double Grooves(double x) => Min(Abs(x - GROOVE_AT[0]), Abs(x - GROOVE_AT[1]), Abs(x - GROOVE_AT[2])) - 0.0009;

        /// Splits every triangle that a field's edge runs through, so its colour ends in a clean line.
        static List<int> Cut(List<double> pos, List<double> nor, List<int> tris, Func<double, double, double, double> f)
        {
            double At(int i) => f(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
            var made = new Dictionary<(int, int), int>();
            int Between(int a, int b)
            {
                var key = a < b ? (a, b) : (b, a);
                if (made.TryGetValue(key, out var had)) return had;
                double fa = At(a), t = fa / (fa - At(b));
                var n = pos.Count / 3;
                for (var k = 0; k < 3; k++)
                {
                    pos.Add(pos[a * 3 + k] + (pos[b * 3 + k] - pos[a * 3 + k]) * t);
                    nor.Add(nor[a * 3 + k] + (nor[b * 3 + k] - nor[a * 3 + k]) * t);
                }
                return made[key] = n;
            }
            var to = new List<int>();
            for (var i = 0; i < tris.Count; i += 3)
            {
                bool i0 = At(tris[i]) < 0, i1 = At(tris[i + 1]) < 0, i2 = At(tris[i + 2]) < 0;
                if (i0 == i1 && i1 == i2)
                {
                    to.Add(tris[i]);
                    to.Add(tris[i + 1]);
                    to.Add(tris[i + 2]);
                    continue;
                }
                // Turn it so the odd corner out comes first.
                var odd = i1 == i2 ? 0 : i0 == i2 ? 1 : 2;
                int a = tris[i + odd], b = tris[i + (odd + 1) % 3], c = tris[i + (odd + 2) % 3], ab = Between(a, b), ac = Between(a, c);
                to.AddRange(new[] { a, ab, ac, ab, b, c, ab, c, ac });
            }
            return to;
        }

        internal static BufferGeometry PalmGeometry(bool left)
        {
            var m = SculptHand(NO_FINGERS, false, 0.0042, NO_BONES);
            var pos = new List<double>(Array.ConvertAll(m.position, v => (double)v));
            var nor = new List<double>(Array.ConvertAll(m.normal, v => (double)v));
            var tris = Cut(pos, nor, new List<int>(m.index), Strap);
            tris = Cut(pos, nor, tris, Plate);
            // The grooves as straight edges: they are narrower than the triangles they run through.
            foreach (var g in GROOVE_AT)
            {
                tris = Cut(pos, nor, tris, (x, y, z) => x - g - 0.0009);
                tris = Cut(pos, nor, tris, (x, y, z) => x - g + 0.0009);
            }
            // Each colour gets its own corners, so nothing bleeds across a line.
            List<float> position = new List<float>(), normal = new List<float>();
            var slot = new List<byte>();
            var seen = new Dictionary<int, int>();
            var index = new int[tris.Count];
            var flip = left ? -1 : 1;
            for (var t = 0; t < index.Length; t += 3)
            {
                double Mid(int k) => (pos[tris[t] * 3 + k] + pos[tris[t + 1] * 3 + k] + pos[tris[t + 2] * 3 + k]) / 3;
                double x = Mid(0), y = Mid(1), z = Mid(2);
                var s = Strap(x, y, z) < 0 || (Plate(x, y, z) < 0 && Grooves(x) > 0) ? GUARD : GLOVE;
                for (var i = t; i < t + 3; i++)
                {
                    int v = tris[i], key = v * 4 + s;
                    if (!seen.TryGetValue(key, out var n))
                    {
                        seen[key] = n = slot.Count;
                        slot.Add(s);
                        for (var k = 0; k < 3; k++)
                        {
                            position.Add((float)(pos[v * 3 + k] * (k == 0 ? flip : 1)));
                            normal.Add((float)(nor[v * 3 + k] * (k == 0 ? flip : 1)));
                        }
                    }
                    index[i] = n;
                }
            }
            if (left) Flip(index);
            return Painted(position.ToArray(), normal.ToArray(), index, slot.ToArray());
        }

        /// A hand held in one shape for good (on a tool, on the bodycam's button): the same palm and fingers.
        public static BufferGeometry[] StillHand(HandShape shape, bool left)
        {
            var digits = DigitsGeometry(left);
            DrawDigits(PackPose(shape), left ? -1 : 1, digits.attributes.position.array, digits.attributes.normal.array);
            return new[] { PalmGeometry(left), digits };
        }
    }

    /// One of the officer's own hands (`createJointedHand`). Behind it run a wrist, a forearm and an upper arm to a shoulder just under the camera.
    public sealed class JointedHand
    {
        const double HAND_SCALE = 1.34;
        public readonly Group group = new Group();
        /// The hand itself: what it holds hangs on this.
        public readonly Group hand = new Group();
        readonly bool left;
        readonly Three.Mesh palm, digits, fore, upper, elbow;
        readonly Group cuff;
        readonly Vector3 S = new Vector3(), W = new Vector3(), E = new Vector3(), side = new Vector3(), back = new Vector3();
        readonly double[] old = new double[HandRig.POSE_N];

        public JointedHand(bool left)
        {
            this.left = left;
            Array.Fill(old, double.NaN);
            hand.scale.SetScalar(HAND_SCALE);
            palm = new Three.Mesh(HandRig.PalmGeometry(left), HandMaterial());
            digits = new Three.Mesh(HandRig.DigitsGeometry(left), HandMaterial());
            hand.Add(palm, digits);
            group.Add(hand);
            if (left)
            {
                // The wristwatch, over the end of the glove.
                var watch = new PartKit()
                    .Tube(0x15161a, (0.0405, 0.0405, 0.017), (0, 0, 0), null, 18)
                    .Box(0x2a2d34, (0.034, 0.03, 0.01), (0, 0, -0.0425))
                    .Box(0x9fe8c0, (0.025, 0.021, 0.003), (0, 0, -0.048))
                    .Box(0x15161a, (0.0025, 0.009, 0.001), (0.001, 0.004, -0.05))
                    .Box(0x15161a, (0.0075, 0.0025, 0.001), (-0.003, 0, -0.05))
                    .Build("hold:watch", false);
                watch.position.y = -0.006;
                hand.Add(watch);
            }
            // Stretched between the joints: the cuff, the forearm, the elbow and the upper arm.
            double k = PaidLeave.Sculpting.Anatomy.OfficerArms, wrist = PaidLeave.Sculpting.Anatomy.OfficerWrists;
            cuff = Sleeve.CuffMesh(0.058 * wrist, 0.056, !left);
            fore = Sleeve.LimbMesh(0.054 * wrist, 0.08 * k, 0.16, 0.12);
            upper = Sleeve.LimbMesh(0.08 * k, 0.09 * k, 0.12, 0);
            elbow = Sleeve.ElbowMesh(0.08 * k);
            group.Add(cuff, fore, upper, elbow);
            group.Traverse(o => o.frustumCulled = false);
        }

        /// `pitch`: how far the camera looks up (radians).
        public void Pose(double x, double y, double z, Quaternion q, double[] fingers, double pitch = 0)
        {
            hand.position.Set(x, y, z);
            hand.quaternion.Copy(q);
            var moved = false;
            for (var i = 0; i < HandRig.POSE_N; i++)
                if (!(Math.Abs(old[i] - fingers[i]) < 1e-4))
                {
                    moved = true;
                    // (Kept as short numbers, like the browser's.)
                    old[i] = (float)fingers[i];
                }
            if (moved)
            {
                BufferAttribute p = digits.geometry.attributes.position, n = digits.geometry.attributes.normal;
                HandRig.DrawDigits(old, left ? -1 : 1, p.array, n.array);
                p.needsUpdate = n.needsUpdate = true;
            }
            // The arm: the wrist is where the glove ends.
            back.Set(0, -1, 0).ApplyQuaternion(q);
            W.Set(x, y, z).AddScaledVector(back, 0.03);
            Sleeve.SolveArm(left ? -1 : 1, W, back, pitch, S, E);
            // The left cuff stops short of the watch; the forearm starts inside its far end.
            Sleeve.PlaceCuff(cuff, W, E, back, side.Set(1, 0, 0).ApplyQuaternion(q), left ? 0.008 : 0.022);
            Sleeve.SpanLimb(fore, W.Set(0, 0.046, 0).ApplyQuaternion(cuff.quaternion).Add(cuff.position), E);
            Sleeve.SpanLimb(upper, E, S);
            elbow.position.Copy(E);
        }
        public void SetLook(HandLook look)
        {
            PaintHand(palm.geometry, look);
            PaintHand(digits.geometry, look);
        }
        public void Dispose() => group.Traverse(o => (o as Three.Mesh)?.geometry?.Dispose());
    }
}
