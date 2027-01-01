using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// A net of cord, second by second: it falls, lies on whoever is in it and moves with them, draws together round
    /// the edge like a sack, and goes where hands pull it. Cords only ever pull, so it folds and hangs like a net, not
    /// like a sheet. Only for looking at: nothing in the game depends on where a knot is.
    public sealed class NetCloth
    {
        /// Knots along one side, and the side of a net laid out (m).
        public const int KNOTS = 21;
        public const double NET_SIDE = 2.5;
        const int N = KNOTS * KNOTS;
        const double GAP = NET_SIDE / (KNOTS - 1);
        const double STEP = 1.0 / 60;
        const int PASSES = 12;
        /// Cord is light: it floats down, and doesn't drag itself off somebody's head.
        const double GRAVITY = 6;
        /// Half a cord, and a hair's breadth.
        const double CLEAR = 0.012;

        public static readonly IReadOnlyList<(int a, int b, bool rim)> CORDS = Cords();
        public static readonly IReadOnlyList<int> RIM = Rim();
        /// The same cords as plain numbers, where the first number of each end is: the sums below go over them thousands of times a picture.
        internal static readonly int[] from = From(c => c.a * 3), till = From(c => c.b * 3);
        static readonly bool[] edge = From(c => c.rim);
        static T[] From<T>(Func<(int a, int b, bool rim), T> part)
        {
            var to = new T[CORDS.Count];
            for (var c = 0; c < to.Length; c++) to[c] = part(CORDS[c]);
            return to;
        }
        static readonly bool[] onRim = OnRim();

        static (int, int, bool)[] Cords()
        {
            var to = new List<(int, int, bool)>();
            const int last = KNOTS - 1;
            for (var j = 0; j < KNOTS; j++)
                for (var i = 0; i < KNOTS; i++)
                {
                    var k = j * KNOTS + i;
                    if (i < last) to.Add((k, k + 1, j == 0 || j == last));
                    if (j < last) to.Add((k, k + KNOTS, i == 0 || i == last));
                }
            return to.ToArray();
        }
        static int[] Rim()
        {
            var to = new List<int>();
            for (var k = 0; k < N; k++)
            {
                int i = k % KNOTS, j = k / KNOTS;
                if (i == 0 || j == 0 || i == KNOTS - 1 || j == KNOTS - 1) to.Add(k);
            }
            return to.ToArray();
        }
        static bool[] OnRim()
        {
            var to = new bool[N];
            foreach (var k in RIM) to[k] = true;
            return to;
        }

        /// A thick line through a body that the net can't get into. `shape`: how thick it is each way round, `r` at most;
        /// `turn` takes a direction in the world to the part's own space.
        public sealed class Limb
        {
            public readonly Vector3 a = new Vector3(), b = new Vector3();
            public double r;
            public float[] shape;
            public readonly Matrix3 turn = new Matrix3();
        }

        /// A knot in somebody's hands, and where those are.
        public struct Held
        {
            public int k;
            public Vector3 at;
            public double? pull;
        }

        /// Where knot `k` is laid: u and v from -0.5 to 0.5.
        public delegate Vector3 Spot(double u, double v, int k);

        public readonly float[] pos = new float[N * 3];
        readonly float[] was = new float[N * 3];
        /// The ends of the limbs at the last step, six numbers each.
        double[] old = new double[6 * 40];
        int olds;
        /// The ends of the limbs part of the way through a step, before and after one tick.
        double[] before = new double[6 * 40], after = new double[6 * 40];

        /// How far a knot has to move to be out of a limb; `along` says where on it.
        double pushX, pushY, pushZ, along;

        void Put(int k, double x, double y, double z, double vx = 0, double vy = 0, double vz = 0)
        {
            var o = k * 3;
            pos[o] = (float)x; pos[o + 1] = (float)y; pos[o + 2] = (float)z;
            was[o] = (float)(x - vx * STEP); was[o + 1] = (float)(y - vy * STEP); was[o + 2] = (float)(z - vz * STEP);
        }

        bool Inside(double x, double y, double z, double[] ends, int e, Limb l, double more = 0)
        {
            double ax = ends[e], ay = ends[e + 1], az = ends[e + 2], r = l.r;
            double ux = ends[e + 3] - ax, uy = ends[e + 4] - ay, uz = ends[e + 5] - az;
            double px = x - ax, py = y - ay, pz = z - az;
            var len = ux * ux + uy * uy + uz * uz;
            along = Math.Min(1, Math.Max(0, (px * ux + py * uy + pz * uz) / (len == 0 ? 1 : len)));
            double dx = px - ux * along, dy = py - uy * along, dz = pz - uz * along;
            var d2 = dx * dx + dy * dy + dz * dz;
            if (d2 >= (r + more) * (r + more)) return false;
            var d = Math.Sqrt(d2);
            var thick = r + more;
            if (l.shape != null)
            {
                var m = l.turn.elements;
                var x1 = m[0] * dx + m[3] * dy + m[6] * dz;
                var y1 = m[1] * dx + m[4] * dy + m[7] * dz;
                var z1 = m[2] * dx + m[5] * dy + m[8] * dz;
                thick = l.shape[BodyShape.CellOf(along, x1, y1, z1)] + CLEAR + more;
                if (d >= thick) return false;
            }
            if (d < 1e-4) (pushX, pushY, pushZ) = (0, thick, 0);
            else
            {
                var k = (thick - d) / d;
                pushX = dx * k;
                pushY = dy * k;
                pushZ = dz * k;
            }
            return true;
        }

        void Push(int o)
        {
            pos[o] = (float)(pos[o] + pushX);
            pos[o + 1] = (float)(pos[o + 1] + pushY);
            pos[o + 2] = (float)(pos[o + 2] + pushZ);
        }

        /// Knots and cords out of one body part: a cord counts too, or a head comes up through the mesh.
        void Clear(double[] ends, int e, Limb l)
        {
            // Nearly all of it is nowhere near this part: a box round the part settles that before the real sum.
            var wide = l.r + 1e-6;
            double x0 = Math.Min(ends[e], ends[e + 3]) - wide, x1 = Math.Max(ends[e], ends[e + 3]) + wide;
            double y0 = Math.Min(ends[e + 1], ends[e + 4]) - wide, y1 = Math.Max(ends[e + 1], ends[e + 4]) + wide;
            double z0 = Math.Min(ends[e + 2], ends[e + 5]) - wide, z1 = Math.Max(ends[e + 2], ends[e + 5]) + wide;
            var pos = this.pos;
            for (var o = 0; o < N * 3; o += 3)
            {
                double y = pos[o + 1];
                if (y < y0 || y > y1) continue;
                double x = pos[o], z = pos[o + 2];
                if (x < x0 || x > x1 || z < z0 || z > z1) continue;
                if (Inside(x, y, z, ends, e, l)) Push(o);
            }
            int[] from = NetCloth.from, till = NetCloth.till;
            for (var c = 0; c < from.Length; c++)
            {
                int i = from[c], j = till[c];
                var y = ((double)pos[i + 1] + pos[j + 1]) / 2;
                if (y < y0 || y > y1) continue;
                double x = ((double)pos[i] + pos[j]) / 2, z = ((double)pos[i + 2] + pos[j + 2]) / 2;
                if (x < x0 || x > x1 || z < z0 || z > z1) continue;
                if (Inside(x, y, z, ends, e, l))
                {
                    Push(i);
                    Push(j);
                }
            }
        }

        static void Grow(ref double[] a, int n)
        {
            if (a.Length < n) Array.Resize(ref a, n * 2);
        }

        static void Ends(double[] to, int e, Limb l)
        {
            to[e] = l.a.x; to[e + 1] = l.a.y; to[e + 2] = l.a.z;
            to[e + 3] = l.b.x; to[e + 4] = l.b.y; to[e + 5] = l.b.z;
        }

        /// Knots and cords out of the bodies.
        public void Clear(IReadOnlyList<Limb> limbs)
        {
            Grow(ref after, limbs.Count * 6);
            for (var i = 0; i < limbs.Count; i++)
            {
                Ends(after, i * 6, limbs[i]);
                Clear(after, i * 6, limbs[i]);
            }
        }

        /// What lies on a body goes along with it.
        void Cling(IReadOnlyList<Limb> limbs)
        {
            for (var n = 0; n < limbs.Count; n++)
            {
                var e = n * 6;
                for (var o = 0; o < N * 3; o += 3)
                {
                    if (!Inside(pos[o], pos[o + 1], pos[o + 2], after, e, limbs[n], 0.02)) continue;
                    for (var x = 0; x < 3; x++)
                    {
                        var m = (after[e + x] - before[e + x]) * (1 - along) + (after[e + 3 + x] - before[e + 3 + x]) * along;
                        double v = (double)pos[o + x] - was[o + x];
                        was[o + x] = (float)(pos[o + x] - (v + (m - v) * 0.7));
                    }
                }
            }
        }

        /// Lays it out: knot k at `at(u, v)`, moving at `vel`.
        public void Lay(Spot at, Vector3 vel = null)
        {
            for (var k = 0; k < N; k++)
            {
                var c = at((double)(k % KNOTS) / (KNOTS - 1) - 0.5, (double)(k / KNOTS) / (KNOTS - 1) - 0.5, k);
                Put(k, c.x, c.y, c.z, vel?.x ?? 0, vel?.y ?? 0, vel?.z ?? 0);
            }
            olds = 0;
        }

        /// All of it goes along by this much.
        public void Shift(Vector3 by)
        {
            for (var k = 0; k < N * 3; k += 3)
                for (var x = 0; x < 3; x++)
                {
                    var m = x == 0 ? by.x : x == 1 ? by.y : by.z;
                    pos[k + x] = (float)(pos[k + x] + m);
                    was[k + x] = (float)(was[k + x] + m);
                }
        }

        /// Gives all of it a speed: `v` for the middle, a bit more or less for every knot.
        public void ThrowAt(Vector3 v)
        {
            for (var k = 0; k < N; k++)
            {
                var s = 0.8 + 0.4 * Math.Abs(Math.Sin(k * 12.9));
                Put(k, pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2], v.x * s, v.y * s, v.z * s);
            }
            olds = 0;
        }

        void Between(double[] to, double[] from, IReadOnlyList<Limb> limbs, double k)
        {
            for (var i = 0; i < limbs.Count; i++)
            {
                var (e, l) = (i * 6, limbs[i]);
                for (var x = 0; x < 6; x++)
                {
                    var end = x < 3 ? l.a : l.b;
                    var now = x % 3 == 0 ? end.x : x % 3 == 1 ? end.y : end.z;
                    var had = from == null ? now : from[e + x];
                    to[e + x] = had + (now - had) * k;
                }
            }
        }

        /// `drawn`: how far the edge is pulled together (0 to 1). `heap`: how far all of it is in a heap (0 to 1), at `to`.
        /// `held`: knots in somebody's hands.
        /// `most`: sixtieths of a second at a time. After a slow picture it catches up no further than that, or its own work makes the next one slow too.
        public void Step(double dt, IReadOnlyList<Limb> limbs, double floor, double drawn, double heap = 0, Vector3 to = null, IReadOnlyList<Held> held = null, int most = 3)
        {
            var rounded = Math.Floor(dt / STEP + 0.5);
            var n = (int)Math.Min(most, Math.Max(1, rounded));
            var from = olds == limbs.Count ? old : null;
            Grow(ref before, limbs.Count * 6);
            Grow(ref after, limbs.Count * 6);
            var pos = this.pos;
            int[] begins = NetCloth.from, ends = till;
            double min = GAP * 0.22, max0 = GAP * (1 - 0.35 * heap), max1 = GAP * (1 - 0.77 * drawn) * (1 - 0.35 * heap);
            for (var s = 1; s <= n; s++)
            {
                Between(before, from, limbs, (double)(s - 1) / n);
                Between(after, from, limbs, (double)s / n);
                for (var i = 0; i < N * 3; i++)
                {
                    var v = Math.Max(-0.2, Math.Min(0.2, ((double)pos[i] - was[i]) * 0.985));
                    was[i] = pos[i];
                    pos[i] = (float)(pos[i] + (v - (i % 3 == 1 ? GRAVITY * STEP * STEP : 0)));
                }
                for (var r = 0; r < RIM.Count; r++)
                {
                    var y = RIM[r] * 3 + 1;
                    pos[y] = (float)(pos[y] - 1.5 * STEP * STEP);
                }
                if (to != null && heap > 0)
                    for (var k = 0; k < N; k++)
                    {
                        pos[k * 3] = (float)(pos[k * 3] + (to.x - pos[k * 3]) * 0.05 * heap);
                        pos[k * 3 + 2] = (float)(pos[k * 3 + 2] + (to.z - pos[k * 3 + 2]) * 0.05 * heap);
                    }
                for (var pass = 0; pass < PASSES; pass++)
                {
                    for (var h = 0; held != null && h < held.Count; h++)
                    {
                        var hand = held[h];
                        int o = hand.k * 3;
                        var pull = hand.pull ?? 0.7;
                        pos[o] = (float)(pos[o] + (hand.at.x - pos[o]) * pull);
                        pos[o + 1] = (float)(pos[o + 1] + (hand.at.y - pos[o + 1]) * pull);
                        pos[o + 2] = (float)(pos[o + 2] + (hand.at.z - pos[o + 2]) * pull);
                    }
                    for (var c = 0; c < begins.Length; c++)
                    {
                        int i = begins[c], j = ends[c];
                        double dx = (double)pos[j] - pos[i], dy = (double)pos[j + 1] - pos[i + 1], dz = (double)pos[j + 2] - pos[i + 2];
                        var max = edge[c] ? max1 : max0;
                        var d = Math.Sqrt(dx * dx + dy * dy + dz * dz);
                        if (d == 0) d = 1e-5;
                        var want = d > max ? max : d < min ? min : d;
                        if (want == d) continue;
                        var f = (d - want) / d * 0.48;
                        pos[i] = (float)(pos[i] + dx * f);
                        pos[i + 1] = (float)(pos[i + 1] + dy * f);
                        pos[i + 2] = (float)(pos[i + 2] + dz * f);
                        pos[j] = (float)(pos[j] - dx * f);
                        pos[j + 1] = (float)(pos[j + 1] - dy * f);
                        pos[j + 2] = (float)(pos[j + 2] - dz * f);
                    }
                    if (pass % 3 == 2)
                        for (var l = 0; l < limbs.Count; l++) Clear(after, l * 6, limbs[l]);
                }
                Cling(limbs);
                for (var k = 0; k < N; k++)
                {
                    var y = floor + 0.012 + 0.012 * Math.Abs(Math.Sin(k * 7.7));
                    if (pos[k * 3 + 1] >= y) continue;
                    pos[k * 3 + 1] = (float)y;
                    for (var x = 0; x <= 2; x += 2) was[k * 3 + x] = (float)(was[k * 3 + x] + ((double)pos[k * 3 + x] - was[k * 3 + x]) * 0.4);
                    was[k * 3 + 1] = (float)y;
                }
            }
            Grow(ref old, limbs.Count * 6);
            for (var i = 0; i < limbs.Count; i++) Ends(old, i * 6, limbs[i]);
            olds = limbs.Count;
        }

        /// The knots nearest to these spots, never the same one twice; `edge` for only those of the edge.
        /// `into`: a list to fill instead of a new one.
        public List<int> Grab(IReadOnlyList<Vector3> hands, bool edge = false, List<int> into = null)
        {
            var found = into ?? new List<int>();
            found.Clear();
            for (var h = 0; h < hands.Count; h++)
            {
                var best = double.PositiveInfinity;
                var k = 0;
                for (var i = 0; i < N; i++)
                {
                    double dx = hands[h].x - pos[i * 3], dy = hands[h].y - pos[i * 3 + 1], dz = hands[h].z - pos[i * 3 + 2];
                    var d = dx * dx + dy * dy + dz * dz;
                    if (d < best && !found.Contains(i) && (!edge || onRim[i])) (best, k) = (d, i);
                }
                found.Add(k);
            }
            return found;
        }
    }
}
