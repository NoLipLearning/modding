using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.Core
{
    /// How a surface is painted: what `paint` in bridge/stage.ts writes down.
    public sealed class PaintLook
    {
        public bool lit, shade, corners, flat, see, add, deep, top, fog, body, person;
        public int art, map, shines, cloth, side;
        public double cut, size;
        public double[] dark = new double[3], light = new double[3], c = new double[4], glow = new double[3], self = new double[5], laid = new double[6], near = new double[2];
        /// Where the eyes look, or null for something without.
        public double[] eyes;
        /// The weave of hanging cloth, or null.
        public double[] weave;
    }
    public enum Left { Shape, Paint, Picture }
    public struct PictureLook { public bool srgb, wrap, sharp, flip; public int canvas; }
    /// The one who really draws (Stage.cs in Unity, a check outside it). The lists are the scene's own: read them, don't keep them.
    public interface ISceneHost
    {
        void Shape(int id, int kind, float[] at, float[] n, float[] uv, float[] c, int cSize, int[] index, float[] bone, float[] weight, float[] rest);
        void Dress(int id, float[] edge, float[] cloth, float[] paint, float[] mask);
        /// First corner and how many, for each part that has a paint of its own.
        void Parts(int id, (int start, int count)[] parts);
        void Paint(int id, PaintLook p);
        void Picture(int id, int w, int h, double[] orders, IReadOnlyList<string> words, PictureLook how);
        void Dots(int id, byte[] data);
        void Image(int id, byte[] data);
        /// Nobody shows this any more: a shape, a paint or a picture.
        void Let(Left what, int id);
        void Fur(int id, IReadOnlyDictionary<string, double[]> coat, float[] table, int wide, int high);
        void Sky(IReadOnlyDictionary<string, object> numbers);
        void Sky(Color plain);
    }

    /// Hands the scene over: C#'s own `collect` of bridge/stage.ts. Every picture it writes the list of what goes where, in the very
    /// numbers Stage.cs reads, and gives shapes and paints only when they changed. What has stood still for a few pictures
    /// is Unity's from then on. Everything that is drawn from C# hangs under one of `roots`.
    /// Knows nothing about Unity; tools/unity/scene/check.mjs holds it against the old one, number by number.
    public sealed class SceneList
    {
        const int Shadow = 1, Bent = 2, Boned = 4, Holed = 8, Many = 16, Tinted = 32, Marked = 64;
        /// `BODY_SCALE` of the rules (skeleton.ts).
        const double BodyScale = 1.78 / 1.96;
        const int Still = 4;
        /// How many things at most are given away in one picture: a whole town at once would hold it up.
        const int Room = 600;

        public readonly List<Object3D> roots = new List<Object3D>();
        /// The sky, the haze and the light on people come from here. False as long as the old side still gives them.
        public bool leads;
        public FogExp2 fog;
        public Color background;
        /// The list, and how much of it counts.
        public float[] numbers = new float[1 << 14];
        public int length;
        /// How long (ms) handing over new things may take in one picture; 0: until it is done. Only for when nobody sees it: what is not there
        /// yet is left out. `whole`: nothing was left out of the last picture.
        public double share;
        public bool whole { get; private set; } = true;
        readonly System.Diagnostics.Stopwatch given = new System.Diagnostics.Stopwatch();

        readonly ISceneHost host;
        int ids, keptN, turn, revs, room;
        bool skySeen;

        /// Numbers above `first` belong to this list, so that it can be drawn beside another.
        public SceneList(ISceneHost host, int first = 4_000_000) { (this.host, this.first, ids, keptN) = (host, first, first, first); }
        readonly int first;

        // ---- What is remembered from one picture to the next ----

        sealed class Shaped : Three.Drawn { public Shaped(object of) : base(of) { } public int rev, turn, count, groups, drawn, changed; public Attributes list; public bool split; public readonly BufferAttribute[] of = new BufferAttribute[14]; public readonly int[] v = new int[14]; public int[] index; }
        sealed class Painted : Three.Drawn { public Painted(object of) : base(of) { } public int turn, shown, map, shines, cloth; public double[] was; public int many; }
        sealed class Pictured : Three.Drawn { public Pictured(object of) : base(of) { } public int v = -1; public double[] drawn; }
        /// Everything that was handed over and not let go of.
        readonly List<Shaped> shapes = new List<Shaped>();
        readonly List<Painted> paints = new List<Painted>();
        readonly List<Pictured> pictures = new List<Pictured>();
        public (int shapes, int paints, int pictures) Held => (shapes.Count, paints.Count, pictures.Count);
        sealed class Kept { public int n, id, rev, paint, flags, still, turn, place; public double order, many; public bool on; public Quiet group; }
        sealed class Thing { public readonly double[] from = new double[10], world = new double[16]; public bool placed; public int rev, over, turn; public Kept[] kept; public Quiet quiet; public int fur = -1, coat; public Said said; }
        /// What was written down for somebody of a crowd when they were last looked at, where the places are in it, and where they stood.
        sealed class Said { public float[] numbers = new float[2048]; public int length, turn = -1; public bool listed; public readonly List<int> places = new List<int>(), uses = new List<int>(); public readonly Matrix4 back = new Matrix4(); }
        Said saying;
        /// Everybody who may be said again: what is written down for them names shapes and paints by number, so those are kept as long.
        readonly List<Said> told = new List<Said>();
        /// Something that says it doesn't change (`Object3D.still`), or one version of a thing in there.
        sealed class Quiet
        {
            public int changed, level, walked, passed;
            /// The last picture in which nobody had to look at it.
            public int skipped;
            public bool settled, waiting;
            public readonly List<Kept> kept = new List<Kept>();
            /// What has to be looked at in every picture all the same: lamps, dots, faces, versions.
            public readonly List<Object3D> always = new List<Object3D>();
            public readonly HashSet<Material> paints = new HashSet<Material>();
            public void Again() { settled = waiting = false; kept.Clear(); always.Clear(); paints.Clear(); }
        }
        readonly List<Kept> standing = new List<Kept>();
        Quiet quiet;
        int quietChanged;

        static Thing Of(Object3D o) => (Thing)(o.drawer ??= new Thing());

        // ---- Writing ----

        void Push(double a) { if (length == numbers.Length) Array.Resize(ref numbers, length * 2); numbers[length++] = (float)a; }
        void Push(double a, double b) { Push(a); Push(b); }
        void Push(double a, double b, double c) { Push(a); Push(b); Push(c); }
        void Push(Vector4 v) { Push(v.x, v.y); Push(v.z, v.w); }
        void Push(Matrix4 m) => PushMatrix(m.elements);
        void PushMatrix(double[] e)
        {
            if (length + 12 > numbers.Length) Array.Resize(ref numbers, numbers.Length * 2);
            for (var r = 0; r < 3; r++) for (var c = r; c < 16; c += 4) numbers[length++] = (float)e[c];
        }

        // ---- Where everything is ----

        /// Works out where a thing is, if it or what it hangs from moved. True places are kept, so that `rev` only goes up for a real move.
        void Place(Object3D o, Thing t)
        {
            t.turn = turn;
            var over = o.parent?.drawer is Thing up ? up.rev : 0;
            var moved = !t.placed || t.over != over || o.matrixWorldNeedsUpdate || !o.matrixWorldAutoUpdate;
            if (o.matrixAutoUpdate)
            {
                var (p, q, s, w) = (o.position, o.quaternion, o.scale, t.from);
                if (!t.placed || w[0] != p.x || w[1] != p.y || w[2] != p.z || w[3] != q.x || w[4] != q.y || w[5] != q.z || w[6] != q.w || w[7] != s.x || w[8] != s.y || w[9] != s.z)
                {
                    o.UpdateMatrix();
                    (w[0], w[1], w[2], w[3], w[4], w[5], w[6], w[7], w[8], w[9]) = (p.x, p.y, p.z, q.x, q.y, q.z, q.w, s.x, s.y, s.z);
                    moved = true;
                }
            }
            else moved = true;
            if (!moved) return;
            if (o.matrixWorldAutoUpdate)
            {
                if (o.parent == null) o.matrixWorld.Copy(o.matrix);
                else o.matrixWorld.MultiplyMatrices(o.parent.matrixWorld, o.matrix);
            }
            o.matrixWorldNeedsUpdate = false;
            t.over = over;
            var e = o.matrixWorld.elements;
            var same = t.placed;
            for (var i = 0; same && i < 16; i++) same = e[i] == t.world[i];
            t.placed = true;
            if (same) return;
            Array.Copy(e, t.world, 16);
            t.rev = ++revs;
        }

        /// Bones, and what a lamp points at, may hang from something nobody sees.
        void PlaceHidden(Object3D o)
        {
            var t = Of(o);
            if (t.turn == turn) return;
            // Hanging from nothing, its place is what somebody made it (the legs' own bones).
            if (o.parent == null) return;
            PlaceHidden(o.parent);
            Place(o, t);
        }

        bool Same(Object3D o, Thing t) => o.held && o.alive && t.said != null && t.said.turn == turn - 1;

        void PlaceShown(Object3D o)
        {
            if (!o.visible) return;
            var t = Of(o);
            Place(o, t);
            if (o.away || Same(o, t)) return;
            if (o.still && t.quiet is { settled: true } q && q.passed == turn - 1 && q.changed == o.changed && q.walked == t.rev) { Versions(q); return; }
            if (o is LOD l) l.Update(at);
            var c = o.children;
            for (var i = 0; i < c.Count; i++) PlaceShown(c[i]);
        }
        /// Things that stand still may still be shown finer or rougher as you come nearer or go.
        void Versions(Quiet q)
        {
            foreach (var o in q.always)
            {
                if (!(o is LOD l)) continue;
                l.Update(at);
                var mine = Of(l).quiet;
                if (mine != null && mine.level == l.GetCurrentLevel()) Versions(mine);
                else foreach (var c in l.children) PlaceShown(c);
            }
        }
        readonly Vector3 at = new Vector3();

        // ---- Shapes ----

        static float[] Numbers(BufferAttribute a, int size)
        {
            if (a == null) return null;
            if (a.itemSize == size) return a.array;
            var to = new float[a.count * size];
            for (var i = 0; i < a.count; i++) for (var c = 0; c < size; c++) to[i * size + c] = c < a.itemSize ? a.array[i * a.itemSize + c] : 1;
            return to;
        }
        readonly BufferAttribute[] now = new BufferAttribute[14];
        /// 0 a surface, 1 dots, 2 a line, 3 loose lines, 4 a picture that faces you.
        Shaped Shape(BufferGeometry g, int kind, bool parts)
        {
            var s = (Shaped)g.drawer;
            if (s != null && s.turn == turn && (!parts || s.split)) return s;
            var a = g.attributes;
            if (s != null && s.list == a && s.changed == a.changed && s.of[0] is { } had && !(parts && !s.split) && s.count == had.count && s.index == g.index?.array
                && s.drawn == (kind == 0 ? 0 : (int)Math.Min(had.count, g.drawCount)) && s.groups == (s.split ? g.groups.Count : 0))
            {
                // The same lists as in the last picture: only what is in them can have changed.
                var still = true;
                for (var i = 0; still && i < 11; i++) still = s.of[i] == null || s.of[i].version == s.v[i];
                if (still) { s.turn = turn; return s; }
            }
            var p = a.position;
            if (p == null) return null;
            if (s == null) shapes.Add(s = new Shaped(g) { id = ++ids, count = -1 });
            g.drawer = s;
            // Cut in parts only for somebody with a paint for each: a plain box has six, and is one thing to draw.
            if (parts) s.split = true;
            s.turn = turn;
            (s.list, s.changed) = (a, a.changed);
            BufferAttribute A(string k) => g.GetAttribute(k);
            var color = a.color;
            now[0] = p;
            now[1] = a.normal;
            now[2] = a.uv;
            now[3] = A("look") ?? color;
            now[4] = A("rest") ?? A("glow") ?? A("kind");
            now[5] = A("pdEdge");
            now[6] = A("pdCloth4");
            now[7] = A("pdPaint");
            now[8] = A("pdMask");
            now[9] = A("skinIndex") ?? A("bone");
            now[10] = A("skinWeight") ?? A("boneW");
            var drawn = kind == 0 ? 0 : (int)Math.Min(p.count, g.drawCount);
            var groups = s.split ? g.groups.Count : 0;
            var same = s.count == p.count && s.drawn == drawn && s.groups == groups && s.index == g.index?.array;
            for (var i = 0; i < 11; i++)
            {
                var v = now[i]?.version ?? -1;
                if (s.of[i] == now[i] && s.v[i] == v) continue;
                (s.of[i], s.v[i], same) = (now[i], v, false);
            }
            if (same) return s;
            (s.count, s.drawn, s.groups, s.index) = (p.count, drawn, groups, g.index?.array);
            s.rev++;
            var at3 = Numbers(p, 3);
            if (kind != 0 && drawn < p.count) Array.Resize(ref at3, drawn * 3);
            var cSize = color?.itemSize ?? 3;
            host.Shape(s.id, kind, at3, Numbers(now[1], 3), Numbers(now[2], 2), Numbers(now[3], cSize), cSize, g.index?.array, Numbers(now[9], 4), Numbers(now[10], 4), Numbers(now[4], 3));
            if (now[5] != null || now[6] != null || now[8] != null) host.Dress(s.id, Numbers(now[5], 4), Numbers(now[6], 4), Numbers(now[7], 4), Numbers(now[8], 1));
            if (kind == 0 && s.split)
            {
                var all = new (int, int)[g.groups.Count];
                for (var i = 0; i < all.Length; i++) all[i] = (g.groups[i].start, g.groups[i].count);
                host.Parts(s.id, all);
            }
            return s;
        }

        // ---- Paints ----

        static readonly int Putting = Page.Order("putImageData"), Copying = Page.Order("drawImage"), Wiping = Page.Order("size");
        /// A sheet that starts clean and comes out as it is already: a dead face is drawn again in every picture, and only its blood still creeps, by a
        /// millionth of a dot. Measured against what was drawn last, so that a slow creep adds up until it is drawn.
        static bool Same(double[] drawn, Page c)
        {
            if (drawn == null || drawn.Length != c.orders.Count) return false;
            for (var i = 0; i < drawn.Length; i++)
                if (!(Math.Abs(drawn[i] - c.orders[i]) < 0.004)) return false;
            return true;
        }

        int Picture(Texture t)
        {
            // Copies of a picture (a longer line, a stripe turned a little) share what is painted on it.
            var from = t.source;
            var p = (Pictured)from.drawer;
            if (p == null) { from.drawer = p = new Pictured(from) { id = ++ids }; pictures.Add(p); }
            if (p.v == from.version || from.canvas == null && from.data == null) return p.id;
            p.v = from.version;
            var c = from.canvas;
            var how = new PictureLook { srgb = t.srgb, wrap = t.wrapS == Wrap.Repeat, sharp = t.magFilter == Three.Filter.Nearest, flip = t.flipY, canvas = c != null ? first + c.id : 0 };
            if (c == null)
            {
                host.Picture(p.id, from.width, from.height, Array.Empty<double>(), Array.Empty<string>(), how);
                host.Dots(p.id, from.data);
                return p.id;
            }
            foreach (var (n, dots) in c.images) host.Image(first + n, dots);
            c.images.Clear();
            if (Same(p.drawn, c)) { c.Told(); return p.id; }
            var orders = c.orders.ToArray();
            var alone = c.again && orders.Length > 0 && orders[0] == Wiping;
            // Pictures and sheets that it speaks of by number are numbered from `first` on for whoever draws.
            for (var i = 0; i < orders.Length; i += 2 + (int)orders[i + 1])
                if ((int)orders[i] is var what && (what == Putting || what == Copying)) { orders[i + 2] += first; alone = false; }
            p.drawn = alone ? orders : null;
            host.Picture(p.id, (int)c.width, (int)c.height, orders, Page.Words, how);
            c.Told();
            return p.id;
        }

        readonly double[] sum = new double[64];
        int sums;
        void Add(double n) => sum[sums++] = n;
        void Add(bool n) => sum[sums++] = n ? 1 : 0;
        void Add(Color c) { Add(c?.r ?? -1); Add(c?.g ?? -1); Add(c?.b ?? -1); }

        static bool Shows(Material m) => m != null && m.visible && m.colorWrite && !(m.transparent && m.opacity <= 0.001);

        int Paint(Material m)
        {
            var p = (Painted)m.drawer;
            if (p != null && p.turn == turn) return p.shown;
            if (p == null) { m.drawer = p = new Painted(m) { id = ++ids, was = new double[64] }; paints.Add(p); }
            p.turn = turn;
            var art = m is ArtMaterial a ? a.art : 0;
            if (m is ShaderMaterial || art == 3) return p.shown = 0;
            var live = m as PersonPaint;
            var glow = m.emissive;
            var map = m.map != null ? Picture(m.map) : 0;
            var shines = m.emissiveMap != null ? Picture(m.emissiveMap) : 0;
            var cloth = live?.cloth != null ? Picture(live.cloth) : 0;
            (p.map, p.shines, p.cloth) = (map, shines, cloth);
            var on = m.map ?? m.emissiveMap;
            if (on != null && on.matrixAutoUpdate) on.UpdateMatrix();
            sums = 0;
            Add(m.color); Add(m.opacity); Add(m.transparent);
            Add(glow); Add(glow != null ? m.emissiveIntensity : 0);
            Add(map); Add(shines); Add(cloth);
            Add(live?.eyes?.x ?? -1); Add(live?.eyes?.y ?? -1);
            Add(m.vertexColors); Add(m.flatShading); Add((int)m.side); Add((int)m.blending); Add(m.shade); Add(m.alphaTest);
            Add(m.depthWrite); Add(m.depthTest); Add(m.polygonOffset); Add(m.polygonOffsetFactor); Add(m.polygonOffsetUnits); Add(m.fog); Add(m.size);
            Add(live != null && live.body); Add(live != null && live.person);
            if (live?.weave is { } was) { Add(was.x); Add(was.y); Add(was.z); Add(was.w); } else for (var i = 0; i < 4; i++) Add(0);
            if (m.self != null) foreach (var k in m.self) Add(k);
            if (on != null) foreach (var k in on.matrix.elements) Add(k);
            if (m is ArtMaterial own) { Add(own.dark); Add(own.light); }
            var same = p.many == sums;
            for (var i = 0; same && i < sums; i++) same = p.was[i] == sum[i];
            if (same) return p.shown = p.id;
            Array.Copy(sum, p.was, p.many = sums);
            var look = new PaintLook
            {
                lit = glow != null, art = art, shade = m.shade, map = map, shines = shines, cloth = cloth, corners = m.vertexColors, flat = m.flatShading, side = (int)m.side,
                see = m.transparent, add = m.blending == Blending.Additive, cut = m.alphaTest, deep = m.depthWrite, top = !m.depthTest, fog = m.fog, size = art == 2 ? 1 : m.size,
                body = live != null && live.body, person = live != null && live.person,
            };
            if (m.color is { } c) look.c = new[] { c.r, c.g, c.b, m.transparent ? m.opacity : 1 };
            else look.c = new[] { 1, 1, 1, m.opacity };
            if (glow != null) look.glow = new[] { glow.r * m.emissiveIntensity, glow.g * m.emissiveIntensity, glow.b * m.emissiveIntensity };
            if (m.self != null) look.self = (double[])m.self.Clone();
            if (on != null) { var e = on.matrix.elements; look.laid = new[] { e[0], e[3], e[6], e[1], e[4], e[7] }; }
            else look.laid = new double[] { 1, 0, 0, 0, 1, 0 };
            if (m.polygonOffset) look.near = new[] { m.polygonOffsetFactor, m.polygonOffsetUnits };
            if (live?.weave is { } weave) look.weave = new[] { weave.x, weave.y, weave.z, weave.w };
            if (live?.eyes is { } eyes) look.eyes = new[] { eyes.x, eyes.y };
            if (art == 2 && m is ArtMaterial cloud) { look.dark = new[] { cloud.dark.r, cloud.dark.g, cloud.dark.b }; look.light = new[] { cloud.light.r, cloud.light.g, cloud.light.b }; }
            host.Paint(p.id, look);
            return p.shown = p.id;
        }

        // ---- What stands still ----

        /// True when Unity has it as it is now. Otherwise it goes in the list; the number before it says whether Unity should keep it.
        bool Stands(Mesh o, Thing t, int part, Shaped s, int paint, int flags)
        {
            if (t.kept == null || t.kept.Length < part + 2) Array.Resize(ref t.kept, part + 2);
            var k = t.kept[part + 1] ??= new Kept { n = ++keptN };
            var inst = (flags & Many) != 0 ? (InstancedMesh)o : null;
            var many = inst != null ? (double)inst.count + inst.instanceMatrix.version * 1e5 + (inst.instanceColor?.version ?? 0) * 1e10 : 0;
            var same = k.turn == turn - 1 && k.id == s.id && k.rev == s.rev && k.paint == paint && k.flags == flags && k.order == o.renderOrder && k.many == many && k.place == t.rev;
            k.turn = turn;
            k.group = quiet;
            quiet?.kept.Add(k);
            if (!same)
            {
                (k.id, k.rev, k.paint, k.flags, k.order, k.many, k.place, k.still) = (s.id, s.rev, paint, flags, o.renderOrder, many, t.rev, 0);
                if (k.on) Gone(k);
                if (quiet != null) quiet.waiting = true;
                return false;
            }
            if (k.on) return true;
            if (++k.still < Still || room <= 0) { if (quiet != null) quiet.waiting = true; return false; }
            room -= inst?.count ?? 1;
            k.on = true;
            standing.Add(k);
            Push(12, k.n);
            return false;
        }
        void Gone(Kept k) { k.on = false; Push(13, k.n); }
        /// What was there in the last picture and is not in this one.
        void Leftovers()
        {
            var n = 0;
            for (var i = 0; i < standing.Count; i++)
            {
                var k = standing[i];
                if (k.on && k.turn != turn && !(k.group != null && k.group.skipped == turn)) Gone(k);
                if (k.on) standing[n++] = k;
            }
            standing.RemoveRange(n, standing.Count - n);
        }

        // ---- What nobody has any more ----

        /// How often it is looked for, in pictures, and how much at most is thrown away in one: a whole town at once would hold it up.
        const int Often = 60, Most = 400;
        bool more;
        int full = 5000, sweeps = -1;
        /// Lets go of every shape, paint and picture whose owner was disposed of or is gone for good, as soon as nothing that stands uses it.
        /// Shared and kept ones have an owner, so they stay.
        void Clear()
        {
            using var timed = Timed.Of("scene: letting go of old things");
            var left = Most;
            // Whoever was not in the last picture is written down anew before they are shown.
            told.RemoveAll(s => { var old = s.turn < turn - 1; if (old) s.listed = false; return old; });
            HashSet<int> used = null;
            bool Used(int id)
            {
                if (used == null)
                {
                    used = new HashSet<int>();
                    foreach (var k in standing) if (k.on) { used.Add(k.id); used.Add(k.paint); }
                    foreach (var s in told) foreach (var n in s.uses) used.Add(n);
                }
                return used.Contains(id);
            }
            void Sweep<T>(List<T> all, Left what, Func<int, bool> needed) where T : Three.Drawn
            {
                var n = 0;
                for (var i = 0; i < all.Count; i++)
                {
                    var s = all[i];
                    if (left > 0 && s.Left && !needed(s.id)) { left--; host.Let(what, s.id); }
                    else all[n++] = s;
                }
                all.RemoveRange(n, all.Count - n);
            }
            Sweep(shapes, Left.Shape, Used);
            Sweep(paints, Left.Paint, Used);
            HashSet<int> worn = null;
            Sweep(pictures, Left.Picture, id =>
            {
                if (worn == null)
                {
                    worn = new HashSet<int>();
                    foreach (var p in paints) { worn.Add(p.map); worn.Add(p.shines); worn.Add(p.cloth); }
                }
                return worn.Contains(id);
            });
            more = left == 0;
            if (more) return;
            // What nobody has any more is only found once the memory is swept. In play that happens by itself every few seconds, and asking for it
            // stops the picture (60 ms in the riot), so that is only done when it doesn't come and far too much is held.
            var held = shapes.Count + pictures.Count * 4;
            if (held <= full) { sweeps = -1; return; }
            var now = GC.CollectionCount(GC.MaxGeneration);
            if (sweeps < 0) sweeps = now;
            else if (now > sweeps) (full, sweeps) = (held * 3 / 2, -1);
            else if (held > full * 3) GC.Collect();
        }

        // ---- One thing ----

        static readonly Matrix4 one = new Matrix4(), back = new Matrix4();
        void Item(Mesh o, Thing t, Material m, int part, int kind)
        {
            if (!Shows(m)) return;
            // Only the time for new things counts: on a slow computer all the rest must not use it up.
            var fresh = share > 0 && (m.drawer == null || (o.geometry.instead ?? o.geometry).drawer == null);
            if (fresh && given.Elapsed.TotalMilliseconds > share)
            {
                whole = false;
                if (quiet != null) quiet.waiting = true;
                return;
            }
            if (fresh) given.Start();
            Hand(o, t, m, part, kind);
            if (fresh) given.Stop();
        }
        /// Of whoever is being written down.
        int rough;
        static double Long(double[] e) => Math.Sqrt(Math.Max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], Math.Max(e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10])));
        static Sphere Round(BufferGeometry g) { g.ComputeBoundingSphere(); return g.boundingSphere; }
        void Hand(Mesh o, Thing t, Material m, int part, int kind)
        {
            var id = Paint(m);
            if (id == 0) return;
            if (o is Flock flock) { Herd(flock, t, id); return; }
            var live = m as PersonPaint;
            var inst = o as InstancedMesh;
            if (inst != null && inst.count == 0) return;
            var skin = (o as SkinnedMesh)?.skeleton != null ? (SkinnedMesh)o : null;
            var holes = live?.holes is { count: > 0 } h ? h : null;
            var marks = live?.marks is { count: > 0 } k ? k : null;
            var shade = o.castShadow;
            if (rough > 0 && (o.geometry.boundingSphere ?? Round(o.geometry)) is { } ball)
            {
                var size = ball.radius * Long(o.matrixWorld.elements);
                if (rough > 1 && size < 0.025) return;
                shade &= size > (rough > 1 ? 0.09 : 0.05);
            }
            var flags = (shade ? Shadow : 0) | (live?.bend != null ? Bent : 0) | (skin != null ? Boned : 0) | (holes != null ? Holed : 0) | (inst != null ? Many : 0) | (inst?.instanceColor != null ? Tinted : 0) | (marks != null ? Marked : 0);
            var form = Shape(o.geometry.instead ?? o.geometry, kind, part >= 0);
            if (form == null) return;
            if (quiet != null) quiet.paints.Add(m);
            if (kind != 1 && kind != 4 && (flags & ~(Shadow | Many | Tinted)) == 0 && saying == null) { if (Stands(o, t, part, form, id, flags)) return; }
            else Always(o);
            Push(1, form.id, id);
            if (saying != null) { saying.uses.Add(form.id); saying.uses.Add(id); }
            Push(part, kind, flags);
            Push(o.renderOrder);
            saying?.places.Add(length);
            Push(o.matrixWorld);
            if (live?.bend is { } b) { Push(b.a); Push(b.b); Push(b.c); Push(b.toHead); Push(b.fromHead); }
            if (skin != null)
            {
                var all = skin.skeleton;
                var home = skin.Unbind();
                Push(all.bones.Count);
                for (var i = 0; i < all.bones.Count; i++)
                {
                    PlaceHidden(all.bones[i]);
                    back.MultiplyMatrices(all.bones[i].matrixWorld, all.boneInverses[i]);
                    back.Multiply(skin.bindMatrix).Premultiply(home);
                    Push(back);
                }
            }
            if (holes != null)
            {
                Push(holes.count, holes.kind);
                Push(holes.size.x, holes.size.y, holes.size.z);
                for (var i = 0; i < holes.count; i++) Push(holes.at[i]);
            }
            if (marks != null)
            {
                Push(marks.count, marks.kind);
                Push(marks.down.x, marks.down.y, marks.down.z);
                if (marks.kind == 1) Push(marks.width, 0, 0); else Push(marks.scale.x * BodyScale, marks.scale.y * BodyScale, marks.scale.z * BodyScale);
                for (var i = 0; i < marks.count; i++) { Push(marks.at[i]); Push(marks.more[i]); }
            }
            if (inst == null) return;
            Push(inst.count);
            for (var i = 0; i < inst.count; i++)
            {
                inst.GetMatrixAt(i, one);
                saying?.places.Add(length);
                Push(one.Premultiply(o.matrixWorld));
                if (inst.instanceColor is { } c) Push(c.array[i * 3], c.array[i * 3 + 1], c.array[i * 3 + 2]);
            }
        }

        void Herd(Flock o, Thing t, int id)
        {
            Always(o);
            lamp = true;
            if (o.count == 0) return;
            if (t.fur != o.version || t.coat != id) { (t.fur, t.coat) = (o.version, id); host.Fur(id, o.coat, o.table, o.wide, o.high); }
            var form = Shape(o.geometry, 0, false);
            Push(11, form.id, id);
            Push(o.castShadow ? 1 : 0, o.count);
            for (var i = 0; i < o.count; i++) Push(o.rows[i]);
        }

        void Always(Object3D o) { if (quiet != null && (quiet.always.Count == 0 || quiet.always[^1] != o)) quiet.always.Add(o); }

        static readonly Vector3 to = new Vector3(), here = new Vector3();
        void Towards(Light l, Object3D target) { PlaceHidden(target); here.SetFromMatrixPosition(l.matrixWorld); to.SetFromMatrixPosition(target.matrixWorld).Sub(here).Normalize(); }

        /// The thing itself, without what hangs from it.
        void Look(Object3D o, Thing t)
        {
            if (o is Mesh x)
            {
                if (o.name == "sky") { skySeen = true; o.onBeforeRender?.Invoke(); if (leads && x.material is ShaderMaterial s) host.Sky(s.uniforms); return; }
                var kind = o is Points ? 1 : o is LineSegments ? 3 : o is Line ? 2 : o is Sprite ? 4 : 0;
                if (o.onBeforeRender != null) { Always(o); o.onBeforeRender(); }
                if (x.material is ArtMaterial { art: 3 } lens) { Always(o); Push(10, lens.sting); return; }
                if (x.materials != null)
                {
                    var parts = x.geometry.groups;
                    for (var i = 0; i < parts.Count; i++) Item(x, t, x.materials[parts[i].materialIndex], i, kind);
                }
                else if (x.geometry != null) Item(x, t, x.material, -1, kind);
                return;
            }
            if (!(o is Light l)) return;
            Always(o);
            // Where a lamp is isn't written down as a place: nobody with one is held.
            lamp = true;
            if (o is PointLight p)
            {
                if (p.intensity <= 0) return;
                var e = p.matrixWorld.elements;
                Push(2); Push(e[12], e[13], e[14]); Push(p.color.r, p.color.g, p.color.b); Push(p.intensity, p.soft ? -p.distance : p.distance);
            }
            else if (o is SpotLight q)
            {
                if (q.intensity <= 0) return;
                Towards(q, q.target);
                Push(4); Push(here.x, here.y, here.z); Push(to.x, to.y, to.z); Push(q.color.r, q.color.g, q.color.b);
                Push(q.intensity, q.distance); Push(q.angle, q.penumbra); Push(q.castShadow ? 1 : 0, q.decay);
            }
            else if (o is HemisphereLight h)
            {
                var k = h.intensity;
                Push(3); Push(h.color.r * k, h.color.g * k, h.color.b * k); Push(h.groundColor.r * k, h.groundColor.g * k, h.groundColor.b * k);
            }
            else if (o is DirectionalLight d)
            {
                Towards(d, d.target);
                Push(5); Push(to.x, to.y, to.z); Push(d.color.r, d.color.g, d.color.b); Push(d.intensity, d.castShadow ? 1 : 0);
            }
        }

        void Below(Object3D o) { var c = o.children; for (var i = 0; i < c.Count; i++) Walk(c[i]); }

        bool lamp;
        /// Somebody of a crowd: written down as it is handed over, and said again as long as they are held.
        void Alive(Object3D o, Thing t)
        {
            if (o.away)
            {
                // As good as the last time they were in it, as long as they are held.
                if (!o.held) t.said = null;
                else if (t.said != null && t.said.turn == turn - 1) t.said.turn = turn;
                return;
            }
            if (Same(o, t))
            {
                t.said.turn = turn;
                Again(t.said, o.matrixWorld);
                return;
            }
            var s = t.said ??= new Said();
            s.places.Clear();
            s.uses.Clear();
            var start = length;
            lamp = false;
            var all = whole;
            (whole, saying, rough) = (true, s, o.rough);
            Look(o, t);
            Below(o);
            (saying, rough) = (null, 0);
            s.turn = whole && !lamp ? turn : -1;
            if (s.turn == turn && !s.listed) { s.listed = true; told.Add(s); }
            whole &= all;
            s.length = length - start;
            if (s.numbers.Length < s.length) s.numbers = new float[s.length * 5 / 4];
            Array.Copy(numbers, start, s.numbers, 0, s.length);
            for (var i = 0; i < s.places.Count; i++) s.places[i] -= start;
            s.back.Copy(o.matrixWorld).Invert();
        }
        void Again(Said s, Matrix4 now)
        {
            while (length + s.length > numbers.Length) Array.Resize(ref numbers, numbers.Length * 2);
            Array.Copy(s.numbers, 0, numbers, length, s.length);
            // From where they stood then to where they are now.
            var e = one.MultiplyMatrices(now, s.back).elements;
            foreach (var place in s.places)
            {
                var k = length + place;
                for (var c = 0; c < 4; c++)
                {
                    double x = numbers[k + c], y = numbers[k + 4 + c], z = numbers[k + 8 + c], w = c == 3 ? 1 : 0;
                    for (var r = 0; r < 3; r++) numbers[k + r * 4 + c] = (float)(e[r] * x + e[r + 4] * y + e[r + 8] * z + e[r + 12] * w);
                }
            }
            length += s.length;
        }

        void Walk(Object3D o)
        {
            if (!o.visible) return;
            var t = Of(o);
            if (o.alive && quiet == null && saying == null) { Alive(o, t); return; }
            var lod = o as LOD;
            // Something that stands still, or one of the versions of a thing that does.
            if (o.still && quiet == null || lod != null && quiet != null)
            {
                var (outer, was) = (quiet, quietChanged);
                if (outer == null) quietChanged = o.changed; else if (!outer.settled) Always(o);
                var level = lod?.GetCurrentLevel() ?? 0;
                var q = t.quiet ??= new Quiet { changed = quietChanged - 1 };
                if (q.settled && q.passed == turn - 1 && q.changed == quietChanged && q.level == level && q.walked == t.rev)
                {
                    q.passed = q.skipped = turn;
                    foreach (var m in q.paints) if (Shows(m)) Paint(m);
                    for (var i = 0; i < q.always.Count; i++) { var a = q.always[i]; if (a is LOD) { quiet = q; Walk(a); } else { quiet = null; Look(a, Of(a)); } }
                    (quiet, quietChanged) = (outer, was);
                    return;
                }
                // `Stands` still has to know that nothing happened to it while nobody looked.
                if (q.skipped == turn - 1) foreach (var k in q.kept) if (k.on) k.turn = turn - 1;
                q.Again();
                (q.changed, q.level, q.walked) = (quietChanged, level, t.rev);
                quiet = q;
                Look(o, t);
                Below(o);
                (q.settled, q.passed) = (!q.waiting, turn);
                (quiet, quietChanged) = (outer, was);
                return;
            }
            Look(o, t);
            Below(o);
        }

        /// One picture, seen from `eye`. Leaves the list in `numbers`, without the camera in front of it.
        public int Collect(PerspectiveCamera eye)
        {
            using var timed = Timed.Of("scene: looking for changes");
            turn++;
            whole = true;
            given.Reset();
            if (turn % Often == 0 || more) Clear();
            room = Room;
            length = 0;
            skySeen = false;
            quiet = null;
            at.SetFromMatrixPosition(eye.matrixWorld);
            if (leads) { Push(6); Push(fog?.color.r ?? 0, fog?.color.g ?? 0, fog?.color.b ?? 0); Push(fog?.density ?? 0); }
            foreach (var r in roots) PlaceShown(r);
            foreach (var r in roots) Walk(r);
            Leftovers();
            if (leads)
            {
                if (!skySeen) host.Sky(background ?? Black);
                Push(7, PersonPaint.BodyLight);
            }
            Push(0);
            return length;
        }
        static readonly Color Black = new Color(0, 0, 0);
        public int Standing => standing.Count;
    }
}
