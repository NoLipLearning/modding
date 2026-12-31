using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Replay
{
    /// A box; one that holds nothing yet is inside out.
    public struct Box
    {
        public V3 min, max;
        public static Box Empty => new Box
        {
            min = new V3(double.PositiveInfinity, double.PositiveInfinity, double.PositiveInfinity), max = new V3(double.NegativeInfinity, double.NegativeInfinity, double.NegativeInfinity),
        };
        public bool IsEmpty => max.x < min.x || max.y < min.y || max.z < min.z;
        public void Hold(V3 p)
        {
            min = new V3(Math.Min(min.x, p.x), Math.Min(min.y, p.y), Math.Min(min.z, p.z));
            max = new V3(Math.Max(max.x, p.x), Math.Max(max.y, p.y), Math.Max(max.z, p.z));
        }
        /// The upright box round this one once `m` has moved and turned it.
        public Box Moved(double[] m)
        {
            if (IsEmpty) return this;
            var o = Empty;
            for (var i = 0; i < 8; i++) o.Hold(Mat.Point(m, new V3((i & 4) == 0 ? min.x : max.x, (i & 2) == 0 ? min.y : max.y, (i & 1) == 0 ? min.z : max.z)));
            return o;
        }
    }

    /// The triangles of one or more things.
    public sealed class SceneShape
    {
        public const int All = int.MaxValue;
        /// Three numbers a corner. `index` null: every three corners are a triangle, seen from the side they go round
        /// counter-clockwise.
        public float[] positions;
        public int[] index;
        /// Goes up when the corners or the index change.
        public int version;
        /// Which part of the corners is drawn.
        public int start, count = All;
        /// Which corners have which of the thing's materials, when it has several.
        public List<Group> groups = new List<Group>();
        /// What three.js calls this kind of shape; only in the flicker test's names.
        public string kind = "BufferGeometry";
        public struct Group { public int start, count, material; }

        public int Corners => index?.Length ?? positions.Length / 3;
        public V3 Spot(int i) => new V3(positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
        public V3 Corner(int i) => Spot(index == null ? i : index[i]);

        int known = -1;
        Box box;
        V3 middle;
        double reach;
        void Measure()
        {
            if (known == version) return;
            known = version;
            box = Box.Empty;
            var n = positions.Length / 3;
            for (var i = 0; i < n; i++) box.Hold(Spot(i));
            middle = box.IsEmpty ? new V3() : (box.min + box.max) * 0.5;
            double most = 0;
            for (var i = 0; i < n; i++) { var d = Spot(i) - middle; most = Math.Max(most, V3.Dot(d, d)); }
            reach = Math.Sqrt(most);
        }
        public Box Bounds { get { Measure(); return box; } }
        /// The ball round it: its middle and how far it reaches.
        public (V3 middle, double reach) Ball { get { Measure(); return (middle, reach); } }
    }

    /// Something in the scene, with everything under it. The Unity side makes these out of its own objects (ThingUnity);
    /// `visible` and `layers` are what the cutaway and the photo tools change on them.
    public class SceneThing
    {
        public enum Side { Front, Back, Both }

        public string name = "", type = "Object3D";
        public SceneThing parent;
        public readonly List<SceneThing> children = new List<SceneThing>();
        public virtual bool visible { get; set; } = true;
        /// One bit a layer; the pictures show layer 0.
        public virtual uint layers { get; set; } = 1;
        public double[] world = Mat.Compose(new V3(), Quat.None, new V3(1, 1, 1));
        /// Null: nothing to see of its own, or a line, a cloud of points or a sprite, which no sight line here cares about.
        public SceneShape shape;
        /// One for each material. `several`: the shape's groups say which goes where.
        public Side[] sides = { Side.Front };
        public bool several;
        /// Copies of the shape: 16 numbers each, from the thing's own place. Null: just the one.
        public float[] copies;
        /// Where the corners are when bones or morphs have moved them, three a corner. Null: where the shape has them.
        public double[] posed;
        /// The first material's colour as six hex digits, null without one. For the flicker test's names.
        public string colour;

        public SceneThing Add(SceneThing child) { child.parent = this; children.Add(child); return this; }
        /// Brings `world` of everything under it up to date. The Unity side does the work.
        public virtual void UpdateWorld() { }
        public bool IsMesh => shape != null;
        /// It, and then everything under it, parents before children.
        public IEnumerable<SceneThing> Everything()
        {
            var todo = new Stack<SceneThing>();
            todo.Push(this);
            while (todo.Count > 0)
            {
                var o = todo.Pop();
                yield return o;
                for (var i = o.children.Count - 1; i >= 0; i--) todo.Push(o.children[i]);
            }
        }
        /// Neither it nor anything it hangs on is hidden.
        public bool Shown
        {
            get
            {
                for (var a = this; a != null; a = a.parent) if (!a.visible) return false;
                return true;
            }
        }
    }

    public struct Hit { public double distance; public V3 point; public SceneThing thing; }

    /// A line from somewhere, one way, as far as `far`: what THREE.Raycaster does, for triangles only.
    public sealed class SightLine
    {
        public V3 from, way;
        public double far = double.PositiveInfinity;
        public SightLine(V3 from, V3 way) { this.from = from; this.way = way; }
        V3 At(double t) => from + way * t;

        /// Everything it goes through at or under these things, nearest first.
        public List<Hit> Through(IEnumerable<SceneThing> things)
        {
            var hits = new List<Hit>();
            foreach (var t in things)
                foreach (var o in t.Everything())
                    if (o.IsMesh && (o.layers & 1) != 0) Meet(o, hits, o.shape.start, o.shape.count);
            return hits.OrderBy(h => h.distance).ToList();
        }

        /// Adds where it meets the thing's triangles; `start` and `count` pick a part of the corners.
        public void Meet(SceneThing o, List<Hit> hits, int start, int count)
        {
            if (o.copies == null) { Meet(o, o.world, hits, start, count); return; }
            var m = new double[16];
            for (var i = 0; i + 16 <= o.copies.Length; i += 16)
            {
                for (var k = 0; k < 16; k++) m[k] = o.copies[i + k];
                Meet(o, Mat.Times(o.world, m), hits, start, count);
            }
        }

        void Meet(SceneThing o, double[] world, List<Hit> hits, int start, int count)
        {
            var s = o.shape;
            if (o.posed == null)
            {
                var (middle, reach) = s.Ball;
                middle = Mat.Point(world, middle);
                reach *= Mat.Stretch(world);
                var off = middle - from;
                if (!(V3.Dot(off, off) <= reach * reach))
                {
                    var along = V3.Dot(off, way);
                    var beside = V3.Dot(off, off) - along * along;
                    if (beside > reach * reach) return;
                    var half = Math.Sqrt(reach * reach - beside);
                    if (along + half < 0) return;
                    var first = At(along - half < 0 ? along + half : along - half) - from;
                    if (V3.Dot(first, first) > far * far) return;
                }
            }
            var local = Local(world);
            if (o.posed == null && !local.Meets(s.Bounds)) return;
            var all = s.Corners;
            var end = (long)start + count;
            if (!o.several) Triangles(o, world, local, o.sides[0], Math.Max(0, start), (int)Math.Min(all, end), hits);
            else
                foreach (var g in s.groups)
                    Triangles(o, world, local, o.sides[g.material], Math.Max(g.start, start), (int)Math.Min(all, Math.Min((long)g.start + g.count, end)), hits);
        }

        /// The same line as the thing itself sees it.
        public SightLine Local(double[] world)
        {
            var back = Mat.Inverse(world);
            return new SightLine(Mat.Point(back, from), Mat.Way(back, way));
        }

        void Triangles(SceneThing o, double[] world, SightLine local, SceneThing.Side side, int start, int end, List<Hit> hits)
        {
            var s = o.shape;
            V3 Corner(int i)
            {
                if (o.posed == null) return s.Corner(i);
                var k = (s.index == null ? i : s.index[i]) * 3;
                return new V3(o.posed[k], o.posed[k + 1], o.posed[k + 2]);
            }
            for (var i = start; i + 2 < end; i += 3)
            {
                V3 a = Corner(i), b = Corner(i + 1), c = Corner(i + 2);
                if (!(side == SceneThing.Side.Back ? local.Meets(c, b, a, true, out var at) : local.Meets(a, b, c, side == SceneThing.Side.Front, out at))) continue;
                var point = Mat.Point(world, at);
                var distance = (from - point).Length();
                if (distance > far) continue;
                hits.Add(new Hit { distance = distance, point = point, thing = o });
            }
        }

        public bool Meets(Box box)
        {
            double ix = 1 / way.x, iy = 1 / way.y, iz = 1 / way.z;
            double lo = ((ix >= 0 ? box.min.x : box.max.x) - from.x) * ix, hi = ((ix >= 0 ? box.max.x : box.min.x) - from.x) * ix;
            double ylo = ((iy >= 0 ? box.min.y : box.max.y) - from.y) * iy, yhi = ((iy >= 0 ? box.max.y : box.min.y) - from.y) * iy;
            if (lo > yhi || ylo > hi) return false;
            if (ylo > lo || double.IsNaN(lo)) lo = ylo;
            if (yhi < hi || double.IsNaN(hi)) hi = yhi;
            double zlo = ((iz >= 0 ? box.min.z : box.max.z) - from.z) * iz, zhi = ((iz >= 0 ? box.max.z : box.min.z) - from.z) * iz;
            if (lo > zhi || zlo > hi) return false;
            if (zhi < hi || double.IsNaN(hi)) hi = zhi;
            return !(hi < 0);
        }

        /// Woop, Benthin and Wald's watertight test, as three.js has it: a line on the edge of two triangles never slips
        /// between them.
        bool Meets(V3 a, V3 b, V3 c, bool frontOnly, out V3 at)
        {
            at = default;
            V3 ao = a - from, bo = b - from, co = c - from;
            double adx = Math.Abs(way.x), ady = Math.Abs(way.y), adz = Math.Abs(way.z);
            // The axis it mostly goes along comes last; the other two change places when it goes backwards, to keep the way round.
            Func<V3, V3> turn;
            if (adx >= ady && adx >= adz) turn = way.x >= 0 ? YZX : ZYX;
            else if (ady >= adz) turn = way.y >= 0 ? ZXY : XZY;
            else turn = way.z >= 0 ? XYZ : YXZ;
            V3 d = turn(way), ak = turn(ao), bk = turn(bo), ck = turn(co);
            if (d.z == 0) return false;
            double sx = d.x / d.z, sy = d.y / d.z, sz = 1 / d.z;
            double ax = ak.x - sx * ak.z, ay = ak.y - sy * ak.z, bx = bk.x - sx * bk.z, by = bk.y - sy * bk.z, cx = ck.x - sx * ck.z, cy = ck.y - sy * ck.z;
            double u = cx * by - cy * bx, v = ax * cy - ay * cx, w = bx * ay - by * ax;
            var under = u < 0 || v < 0 || w < 0;
            if (frontOnly ? under : under && (u > 0 || v > 0 || w > 0)) return false;
            var det = u + v + w;
            if (det == 0) return false;
            var t = sz * (u * ak.z + v * bk.z + w * ck.z);
            if (det > 0 ? t < 0 : t > 0) return false;
            at = At(t / det);
            return true;
        }
        static readonly Func<V3, V3> XYZ = p => p, YXZ = p => new V3(p.y, p.x, p.z), YZX = p => new V3(p.y, p.z, p.x),
            ZYX = p => new V3(p.z, p.y, p.x), ZXY = p => new V3(p.z, p.x, p.y), XZY = p => new V3(p.x, p.z, p.y);
    }
}
