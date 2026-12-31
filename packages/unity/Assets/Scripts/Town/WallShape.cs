using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    /// The drawn shape of walls: the blocks of one wall as one skin.
    public static class WallShape
    {
        /// A wall block; its corners by axis (0 x, 1 y, 2 z).
        sealed class Block
        {
            public double[] lo, hi;
            public string color;
            public double[] At(bool up) => up ? hi : lo;
        }
        /// A piece's end: which way it faces, and the other pieces of the wall that carry on from there.
        sealed class End
        {
            public List<(double from, double to)> cover;
            public List<double> cuts;
        }
        static readonly int[] Along = { 0, 2 };
        static readonly bool[] Ways = { false, true };

        /// To a hundredth of a millimetre, so two pieces that touch get the very same number.
        static double Snap(double v) => Js.Round(v * 1e5) / 1e5;

        /// A wall that meets another one ends inside it, a third short of the far face. Left flush with its far face, the two are in the
        /// very same place there: the kitchen wall of the donut shop was a flickering grey stripe on the pink outside.
        /// One at a time, so at a corner the second wall still reaches the outside and closes it.
        static void TuckIn(List<Block> blocks)
        {
            var faces = new Dictionary<(int, bool, double), List<Block>>();
            foreach (var b in blocks)
                foreach (var axis in Along)
                    foreach (var up in Ways)
                    {
                        var k = (axis, up, b.At(up)[axis]);
                        if (!faces.TryGetValue(k, out var list)) faces[k] = list = new List<Block>();
                        list.Add(b);
                    }
            foreach (var a in blocks)
                foreach (var axis in Along)
                    foreach (var up in Ways)
                    {
                        var across = 2 - axis;
                        var at = a.At(up)[axis];
                        // Not where its own wall goes on (the block above a door, say).
                        if (faces.TryGetValue((axis, !up, at), out var on) && on.Exists(b => b.lo[across] == a.lo[across] && b.hi[across] == a.hi[across])) continue;
                        faces.TryGetValue((axis, up, at), out var there);
                        var into = there?.Find(b => b != a && b.At(up)[axis] == at && b.hi[axis] - b.lo[axis] < a.hi[axis] - a.lo[axis]
                            && b.lo[1] <= a.lo[1] && b.hi[1] >= a.hi[1] && b.lo[across] <= a.lo[across] && b.hi[across] >= a.hi[across]);
                        if (into != null) a.At(up)[axis] = Snap(at + ((up ? -1 : 1) * (into.hi[axis] - into.lo[axis])) / 3);
                    }
        }

        static List<double> InOrder(IEnumerable<double> all) => new List<double>(all.Distinct().OrderBy(y => y));

        /// The drawn shape of each wall block (`levelGeometry` pieces, not furniture), in the world. The blocks of
        /// one wall are drawn as one skin: no end faces where the wall carries on, and every corner of a block is
        /// also a corner of the block next to it. As plain boxes, single dots stayed open along the edge beside a
        /// door or window, and the lit end inside the wall showed through them and flickered as you moved.
        public static List<BufferGeometry> WallShapes(List<Piece> pieces)
        {
            var blocks = pieces.ConvertAll(p => new Block
            {
                lo = new[] { Snap(p.center.x - p.half.x), Snap(p.center.y - p.half.y), Snap(p.center.z - p.half.z) },
                hi = new[] { Snap(p.center.x + p.half.x), Snap(p.center.y + p.half.y), Snap(p.center.z + p.half.z) },
                color = Js.Str(p.color),
            });
            TuckIn(blocks);
            // Pieces by the end they have at a place: only one of the same thickness and colour carries a wall on.
            var ends = new Dictionary<(int, bool, double, double, double, string), List<Block>>();
            (int, bool, double, double, double, string) Key(Block b, int axis, bool up, double at) => (axis, up, at, b.lo[2 - axis], b.hi[2 - axis], b.color);
            foreach (var b in blocks)
                foreach (var axis in Along)
                    foreach (var up in Ways)
                    {
                        var k = Key(b, axis, up, b.At(up)[axis]);
                        if (!ends.TryGetValue(k, out var list)) ends[k] = list = new List<Block>();
                        list.Add(b);
                    }
            End EndOf(Block b, int axis, bool up)
            {
                var cover = new List<(double from, double to)>();
                if (ends.TryGetValue(Key(b, axis, !up, b.At(up)[axis]), out var next))
                    foreach (var n in next)
                    {
                        var (y0, y1) = (Math.Max(b.lo[1], n.lo[1]), Math.Min(b.hi[1], n.hi[1]));
                        if (y1 > y0) cover.Add((y0, y1));
                    }
                return new End { cover = cover, cuts = InOrder(new[] { b.lo[1], b.hi[1] }.Concat(cover.SelectMany(c => new[] { c.from, c.to }))) };
            }
            return blocks.ConvertAll(b => Skin(b, (axis, up) => EndOf(b, axis, up)));
        }

        static BufferGeometry Skin(Block b, Func<int, bool, End> endOf)
        {
            List<double> pos = new List<double>(), normal = new List<double>(), uv = new List<double>();
            // A triangle that faces along `axis`, whichever way round its corners are given; uv in metres.
            void Tri(int axis, bool up, double[] p, double[] q, double[] r)
            {
                var (i, j) = ((axis + 1) % 3, (axis + 2) % 3);
                var turn = (q[i] - p[i]) * (r[j] - p[j]) - (q[j] - p[j]) * (r[i] - p[i]);
                foreach (var c in turn > 0 == up ? new[] { p, q, r } : new[] { p, r, q })
                {
                    pos.AddRange(c);
                    for (var k = 0; k < 3; k++) normal.Add(k == axis ? (up ? 1 : -1) : 0);
                    uv.Add(axis == 0 ? c[2] : c[0]);
                    uv.Add(axis == 1 ? c[2] : c[1]);
                }
            }
            var side = new Dictionary<(int, bool), End>();
            foreach (var axis in Along)
                foreach (var up in Ways) side[(axis, up)] = endOf(axis, up);
            foreach (var axis in Along)
                foreach (var up in Ways)
                {
                    var across = 2 - axis;
                    var mine = side[(axis, up)];
                    double[] At(double over, double y)
                    {
                        var c = new[] { 0, y, 0 };
                        c[axis] = b.At(up)[axis];
                        c[across] = over;
                        return c;
                    }
                    // The two upright edges of this face, with a corner wherever a piece beside either face has one.
                    var left = InOrder(side[(across, false)].cuts.Concat(mine.cuts));
                    var right = InOrder(side[(across, true)].cuts.Concat(mine.cuts));
                    for (var k = 0; k + 1 < mine.cuts.Count; k++)
                    {
                        var (y0, y1) = (mine.cuts[k], mine.cuts[k + 1]);
                        if (mine.cover.Exists(c => c.from <= y0 && c.to >= y1)) continue;
                        var l = left.FindAll(y => y >= y0 && y <= y1);
                        var r = right.FindAll(y => y >= y0 && y <= y1);
                        for (int i = 0, j = 0; i + 1 < l.Count || j + 1 < r.Count;)
                        {
                            var onLeft = j + 1 >= r.Count || (i + 1 < l.Count && l[i + 1] <= r[j + 1]);
                            var (p, q) = (At(b.lo[across], l[i]), At(b.hi[across], r[j]));
                            Tri(axis, up, p, q, onLeft ? At(b.lo[across], l[++i]) : At(b.hi[across], r[++j]));
                        }
                    }
                }
            foreach (var up in Ways)
            {
                var y = b.At(up)[1];
                double[] p = { b.lo[0], y, b.lo[2] }, q = { b.hi[0], y, b.lo[2] }, r = { b.hi[0], y, b.hi[2] }, s = { b.lo[0], y, b.hi[2] };
                Tri(1, up, p, q, r);
                Tri(1, up, p, r, s);
            }
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            g.SetAttribute("normal", new Float32BufferAttribute(normal, 3));
            g.SetAttribute("uv", new Float32BufferAttribute(uv, 2));
            return g;
        }
    }
}
