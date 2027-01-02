using System;
using System.Collections.Generic;
using System.Threading;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using Index = PaidLeave.Three.Index;

namespace PaidLeave.People
{
    /// A body part with far fewer corners, for somebody too far away to tell. Corners that are close together become one of them; only two colours
    /// that meet, or a sharp edge, keep a corner each. All of them stand in the same spot then, so there are never gaps.
    public sealed class Rough
    {
        /// How far corners may be apart to become one (m), from near to far.
        public static readonly double[] Cells = { 0.02, 0.04 };

        /// For each corner which one of the real shape it is.
        readonly int[] pick;
        readonly BufferAttribute position;
        /// The front of a head, as smooth as an egg instead of with a nose: in hard light from one side the few corners left of a nose throw dark
        /// patches over the cheek. Null for everything else.
        readonly float[] egg;
        readonly Index index;

        /// Shared by everybody with this shape.
        public static Rough Of(Built b, int level) => b.afar[level] ??= new Rough(b.part.mesh, Cells[level], b.part.seg.kind == Segment.Kind.Neck, level == 0);
        static readonly Queue<Built> ahead = new Queue<Built>();
        static bool busy;
        /// Has both made beside the game: the first passers-by at every distance came with a stop of their own. One that is needed sooner is made on the spot.
        public static void Ahead(Built b)
        {
            lock (ahead)
            {
                ahead.Enqueue(b);
                if (busy) return;
                busy = true;
            }
            new Thread(Make) { IsBackground = true, Priority = ThreadPriority.BelowNormal, Name = "bodies from afar" }.Start();
        }
        static void Make()
        {
            while (true)
            {
                Built b;
                lock (ahead)
                {
                    if (ahead.Count == 0) { busy = false; return; }
                    b = ahead.Dequeue();
                }
                for (var i = 0; i < Cells.Length; i++) Of(b, i);
            }
        }
        public static bool Has(Built b, int level) => b.afar[level] != null;

        /// `head`: the face lies close on the front of it. That side keeps all its corners (`fine`), or sinks in a little, or it would stick through.
        Rough(Sculpting.Mesh m, double cell, bool head, bool fine)
        {
            const double FRONT = 0.02, SUNK = 0.012;
            var (p, n, s) = (m.position, m.normal, m.slots);
            var count = m.Corners;
            // Which box each corner is in, and the middle of what is in there.
            var boxes = new Dictionary<long, int>();
            var box = new int[count];
            var sum = new List<double>();
            for (var i = 0; i < count; i++)
            {
                long X(int k) => (long)Math.Floor(p[i * 3 + k] / cell) + (1 << 19);
                var own = head && fine && p[i * 3 + 2] > FRONT;
                var key = own ? -1 - i : X(0) << 42 | X(1) << 21 | X(2);
                if (!boxes.TryGetValue(key, out var b)) { boxes[key] = b = boxes.Count; for (var k = 0; k < 4; k++) sum.Add(0); }
                box[i] = b;
                for (var k = 0; k < 3; k++) sum[b * 4 + k] += p[i * 3 + k];
                sum[b * 4 + 3]++;
            }
            double Off(int i)
            {
                var (b, d) = (box[i] * 4, 0.0);
                for (var k = 0; k < 3; k++) { var e = p[i * 3 + k] - sum[b + k] / sum[b + 3]; d += e * e; }
                return d;
            }
            // In each box one corner for every colour and every side it faces: the one nearest to the middle.
            var kinds = new Dictionary<long, int>();
            var of = new int[count];
            var best = new List<(int corner, double off)>();
            var spot = new (int corner, double off)[boxes.Count];
            for (var i = 0; i < spot.Length; i++) spot[i].off = double.PositiveInfinity;
            for (var i = 0; i < count; i++)
            {
                var side = 0;
                for (var k = 1; k < 3; k++) if (Math.Abs(n[i * 3 + k]) > Math.Abs(n[i * 3 + side])) side = k;
                side = side * 2 + (n[i * 3 + side] < 0 ? 1 : 0);
                var colour = (int)(s[i * 3 + 2] > 0.5f ? s[i * 3 + 1] : s[i * 3]);
                var key = ((long)box[i] << 16) | (long)(colour & 0xfff) << 4 | (long)side;
                var off = Off(i);
                if (!kinds.TryGetValue(key, out var c)) { kinds[key] = c = best.Count; best.Add((i, off)); }
                else if (off < best[c].off) best[c] = (i, off);
                of[i] = c;
                if (off < spot[box[i]].off) spot[box[i]] = (i, off);
            }
            pick = new int[best.Count];
            var at = new float[pick.Length * 3];
            for (var c = 0; c < pick.Length; c++)
            {
                pick[c] = best[c].corner;
                var j = spot[box[pick[c]]].corner * 3;
                var sunk = head && !fine && p[j + 2] > FRONT ? SUNK : 0;
                for (var k = 0; k < 3; k++) at[c * 3 + k] = (float)(p[j + k] - n[j + k] * sunk);
            }
            position = new BufferAttribute(at, 3);
            if (head)
            {
                double low = double.PositiveInfinity, high = double.NegativeInfinity;
                for (var i = 0; i < count; i++) (low, high) = (Math.Min(low, p[i * 3 + 1]), Math.Max(high, p[i * 3 + 1]));
                var (middle, much) = ((low + high) / 2, fine ? 0.6 : 0.9);
                egg = new float[pick.Length * 3];
                for (var c = 0; c < pick.Length; c++)
                {
                    var j = pick[c] * 3;
                    double x = p[j], y = (p[j + 1] - middle) * 0.6, z = p[j + 2], l = Math.Sqrt(x * x + y * y + z * z);
                    // Only as far as it is front: ears and the back of the head stay as they are.
                    var k = l < 1e-6 || z <= 0 ? 0 : much * Math.Min(1, z / FRONT / 2);
                    x = n[j] * (1 - k) + (k > 0 ? x / l * k : 0); y = n[j + 1] * (1 - k) + (k > 0 ? y / l * k : 0); z = n[j + 2] * (1 - k) + (k > 0 ? z / l * k : 0);
                    l = Math.Sqrt(x * x + y * y + z * z);
                    if (l < 1e-6) (x, y, z, l) = (n[j], n[j + 1], n[j + 2], 1);
                    (egg[c * 3], egg[c * 3 + 1], egg[c * 3 + 2]) = ((float)(x / l), (float)(y / l), (float)(z / l));
                }
            }
            var to = new List<int>();
            var seen = new HashSet<(int, int, int)>();
            for (var t = 0; t + 2 < m.index.Length; t += 3)
            {
                int a = (int)m.index[t], b = (int)m.index[t + 1], d = (int)m.index[t + 2];
                int A = box[a], B = box[b], D = box[d];
                if (A == B || B == D || A == D) continue;
                // The same three spots once, whichever it starts with.
                var one = A < B && A < D ? (A, B, D) : B < D ? (B, D, A) : (D, A, B);
                if (!seen.Add(one)) continue;
                to.Add(of[a]); to.Add(of[b]); to.Add(of[d]);
            }
            index = new Index(to.ToArray());
        }

        /// Somebody's own part (`whole`: their colours and clothes) with these corners.
        public BufferGeometry Worn(BufferGeometry whole)
        {
            var g = new BufferGeometry { boundingSphere = whole.boundingSphere };
            g.SetAttribute("position", position);
            foreach (var name in new[] { "normal", "color", "pdCloth4", "pdPaint", "pdEdge", "skinIndex", "skinWeight" })
            {
                if (whole.GetAttribute(name) is not { } from) continue;
                if (name == "normal" && egg != null) { g.SetAttribute(name, new BufferAttribute(egg, 3)); continue; }
                var size = from.itemSize;
                var to = new float[pick.Length * size];
                for (var i = 0; i < pick.Length; i++) Array.Copy(from.array, pick[i] * size, to, i * size, size);
                g.SetAttribute(name, new BufferAttribute(to, size, from.normalized));
            }
            g.SetIndex(index);
            return g;
        }
    }
}
