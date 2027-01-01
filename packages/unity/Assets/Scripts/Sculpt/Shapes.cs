using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Threading.Tasks;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// One untouched part of a body, shared by everyone shaped the same (`Built` in body.ts). Nothing in it changes once it is made.
    public sealed class Part
    {
        public string key;
        public Segment seg;
        public Grid grid;
        public Mesh mesh;
        /// A ball round it: middle and radius.
        public double[] ball;
        /// Lower legs: which bone moves each corner, and how much.
        public byte[] bones;
        public float[] weights;
    }

    /// Makes the parts of bodies and their clothes, and keeps them (body.ts). Any thread may ask.
    public sealed class Shapes
    {
        readonly ConcurrentDictionary<string, Part> parts = new();
        /// The clothes' pictures by `TileKey`; an empty one for a part without clothes.
        readonly ConcurrentDictionary<string, byte[]> tiles = new();

        /// `wide`: somebody waits for it, so on several threads. Two threads may make the same part at once: both come out the same, and the
        /// game never stands still for the slow one.
        public Part Get(Segment seg, Variant v, bool low, bool wide)
        {
            string key = seg.Key(v, low);
            if (parts.TryGetValue(key, out var p)) return p;
            var grid = Sample(seg, v, low, wide);
            var mesh = Mesher.Make(grid);
            Edges.Set(mesh, seg, v, grid.cell);
            p = new Part { key = key, seg = seg, grid = grid, mesh = mesh, ball = Ball(mesh.position) };
            if (seg.kind == Segment.Kind.Knee) (p.bones, p.weights) = Ankle(mesh.position, seg.side, KneeHigh, KneeWide);
            return parts.GetOrAdd(key, p);
        }
        public byte[] Tile(Segment seg, Variant v, bool low, bool wide)
        {
            if (seg.painted < 0) return null;
            string key = seg.TileKey(v, low);
            if (tiles.TryGetValue(key, out var t)) return t;
            return tiles.GetOrAdd(key, ClothPainter.Bake(seg, v, Get(seg, v, low, wide).grid, low, wide));
        }

        static readonly ParallelOptions helpers = new() { MaxDegreeOfParallelism = Math.Max(1, Math.Min(4, Environment.ProcessorCount - 1)) };
        /// Does 0 to n in pieces of `size`, on this thread or shared out over a few.
        public static void Share(int n, int size, bool wide, Action<int, int> piece)
        {
            if (!wide || helpers.MaxDegreeOfParallelism == 1) piece(0, n);
            else Parallel.For(0, (n + size - 1) / size, helpers, k => piece(k * size, Math.Min(n, (k + 1) * size)));
        }

        static double Cell(Segment seg, Variant v, bool low, bool big)
        {
            if (big) return low ? 0.013 : 0.0085;
            if (seg.kind == Segment.Kind.Neck) return low ? 0.015 : 0.01;
            if (seg.kind == Segment.Kind.Knee) return low ? 0.016 : 0.0095;
            // A cut neckline needs a finer trunk, or its edge looks chewed.
            if (seg.kind == Segment.Kind.Spine && (v.neckline != Neckline.none || v.wear == Outfit.judge)) return low ? 0.02 : 0.011;
            return low ? 0.025 : 0.015;
        }

        static Grid Sample(Segment seg, Variant v, bool low, bool wide)
        {
            bool big = v.big != BigKind.none && seg.kind == Segment.Kind.Neck;
            double cell = Cell(seg, v, low, big);
            var b = big ? Segment.BigBox : seg.box;
            const int pad = 2;
            double At(double low0) => (Math.Floor(low0 / cell) - pad) * cell;
            int Many(double from, double to) => (int)(Math.Ceiling(to / cell) + pad - Math.Floor(from / cell) + 1);
            double ox = At(b[0]), oy = At(b[2]), oz = At(b[4]);
            int nx = Many(b[0], b[1]), ny = Many(b[2], b[3]), nz = Many(b[4], b[5]);
            var g = new Grid(nx, ny, nz, ox, oy, oz, cell);
            Array.Fill(g.d, (float)cell);
            // Outside the part's box nothing of it exists; that keeps the padding empty.
            bool Inside(double at, double from, double to) => at >= from - cell && at <= to + cell;
            int first = 0, last = nx;
            while (!Inside(ox + first * cell, b[0], b[1])) first++;
            while (!Inside(ox + (last - 1) * cell, b[0], b[1])) last--;
            // A big head has a lot of room round it, so whole blocks of four far from the skin are looked at once.
            int bx = (nx >> 2) + 1, bz = (nz >> 2) + 1, blocks = big ? bx * bz * ((ny >> 2) + 1) : 0;
            var (seen, block, blockSlot) = (new bool[blocks], new float[blocks], new byte[blocks]);
            double Mid(int a, double o) => o + ((a >> 2) * 4 + 1.5) * cell;
            Share(ny, 4, wide, (j0, j1) =>
            {
                var body = new Anatomy();
                for (int j = j0; j < j1; j++)
                    for (int k = 0; k < nz; k++)
                    {
                        double y = oy + j * cell, z = oz + k * cell;
                        if (!Inside(y, b[2], b[3]) || !Inside(z, b[4], b[5])) continue;
                        int n = (j * nz + k) * nx;
                        if (!big)
                        {
                            for (int i = first; i < last; i++)
                            {
                                g.d[n + i] = (float)body.Sample(seg, ox + i * cell, y, z, v);
                                g.slot[n + i] = (byte)body.slot;
                            }
                            continue;
                        }
                        int row = ((j >> 2) * bz + (k >> 2)) * bx;
                        for (int i = first; i < last;)
                        {
                            int at = row + (i >> 2);
                            if (!seen[at])
                            {
                                double away = body.Sample(seg, Mid(i, ox), Mid(j, oy), Mid(k, oz), v);
                                seen[at] = true;
                                block[at] = Abs(away) > cell * 5 ? (float)away : 0;
                                blockSlot[at] = (byte)body.slot;
                            }
                            int end = Math.Min(((i >> 2) + 1) * 4, last);
                            float far = block[at];
                            for (; i < end; i++)
                            {
                                g.d[n + i] = far != 0 ? far : (float)body.Sample(seg, ox + i * cell, y, z, v);
                                g.slot[n + i] = far != 0 ? blockSlot[at] : (byte)body.slot;
                            }
                        }
                    }
            });
            return g;
        }

        static double[] Ball(float[] p)
        {
            int all = p.Length / 3, n = Math.Min(all, 4000);
            double[] low = { 1e9, 1e9, 1e9 }, high = { -1e9, -1e9, -1e9 };
            int Spot(int i) => (int)((long)i * all / n) * 3;
            for (int i = 0; i < n; i++)
                for (int at = Spot(i), k = 0; k < 3; k++)
                {
                    low[k] = Min(low[k], p[at + k]);
                    high[k] = Max(high[k], p[at + k]);
                }
            double x = (low[0] + high[0]) * 0.5, y = (low[1] + high[1]) * 0.5, z = (low[2] + high[2]) * 0.5, most = 0;
            for (int i = 0; i < n; i++)
            {
                int at = Spot(i);
                double dx = x - p[at], dy = y - p[at + 1], dz = z - p[at + 2];
                most = Max(most, dx * dx + dy * dy + dz * dz);
            }
            return new[] { x, y, z, Math.Sqrt(most) + 0.02 };
        }

        /// How much shorter and wider the lower leg is drawn (`CHUNK` in body.ts).
        const double KneeHigh = 0.58, KneeWide = 1.85;
        const double ShoeTop = -0.222, ShinEnd = -0.15;
        /// How far each corner of a lower leg goes with the shoe when it turns on the ankle.
        public static (byte[] bones, float[] weights) Ankle(float[] position, int side, double high, double wide)
        {
            int n = position.Length / 3;
            var (bones, weights) = (new byte[n * 4], new float[n * 4]);
            for (int i = 0; i < n; i++)
            {
                // The toes of a chunky shoe come up as high as the ankle but are all shoe.
                double y = position[i * 3 + 1] * high - 0.7 * Max(0, position[i * 3 + 2] * wide - 0.13);
                double k = Clamp01((ShinEnd - y) / (ShinEnd - ShoeTop)), w = k * k * (3 - 2 * k);
                bones[i * 4 + 1] = (byte)(side == 1 ? 1 : 2);
                weights[i * 4] = (float)(1 - w);
                weights[i * 4 + 1] = (float)w;
            }
            return (bones, weights);
        }
    }

    /// One part of one body with holes in it.
    public sealed class Wounded
    {
        public readonly Part whole;
        public readonly Variant variant;
        readonly Grid grid;
        /// As it was last made.
        public Mesh mesh;

        public Wounded(Part whole, Variant variant) => (this.whole, this.variant, grid) = (whole, variant, whole.grid.Copy());

        public Grid Grid => grid;
        public (int i0, int i1, int j0, int j1, int k0, int k1) Dig(double x, double y, double z, double radius, double seed, double tall, double thin) =>
            Carver.Dig(grid, whole.grid, whole.seg, x, y, z, radius, seed, tall, thin);
        public void Remake()
        {
            mesh = Mesher.Make(grid);
            Edges.Set(mesh, whole.seg, variant, grid.cell);
        }
    }
}
