using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;

    /// A suit on somebody is eleven pieces of cloth and a fan of five. Drawn one by one, a march is a thousand things to draw. Here they are one
    /// shape with a bone for each piece, so that every suit is drawn in one go (`Show` keeps it up to date).
    public static partial class Inflatable
    {
        static readonly Dictionary<(string kind, bool far, int step, bool taped), BufferGeometry> sewn = new Dictionary<(string, bool, int, bool), BufferGeometry>();
        static readonly PersonPaint[] glowing = new PersonPaint[TINTS.Length];
        /// The same nylon, where every corner may shine by itself: the red light behind the fan.
        static PersonPaint Glowing(int state)
        {
            if (glowing[state] != null) return glowing[state];
            var m = Style.ToonUnique(new ToonOpts { color = new Color(TINTS[state]), raw = true, smooth = true, vertexColors = true, side = PaidLeave.Three.Side.Double });
            m.self = new double[] { 0, 0, 0.16, 0, 1 };
            return glowing[state] = Cloths.BodyLit(m);
        }

        /// What is the same however much air is in a suit: its colours, which bone pulls at which corner and which corners make a triangle. That is three
        /// quarters of it, and it was made anew for each of the twenty-two shapes a suit goes through: a megabyte each, in the middle of the riot (Jan 2).
        sealed class Same
        {
            public BufferAttribute ink, glow, bone, weight;
            public PaidLeave.Three.Index faces;
        }
        static readonly Dictionary<(string kind, bool far, bool lit, bool taped), Same> alike = new Dictionary<(string, bool, bool, bool), Same>();

        sealed class Seam
        {
            readonly float[] at, n, c, glow, bone, weight;
            readonly int[] faces;
            Same same;
            int corners, laid;
            public Seam(List<BufferGeometry> all, Same same)
            {
                int many = 0, sides = 0;
                foreach (var g in all) (many, sides) = (many + g.attributes.position.count, sides + (g.index?.array.Length ?? g.attributes.position.count));
                (at, n) = (new float[many * 3], new float[many * 3]);
                if (same != null && same.ink.count == many && same.faces.count == sides) this.same = same;
                else (c, glow, bone, weight, faces) = (new float[many * 3], new float[many * 3], new float[many * 4], new float[many * 4], new int[sides]);
            }
            /// `ink`: the one colour of all of it (null: its own).
            public void Add(BufferGeometry g, int b, Color ink = null, Color shine = null)
            {
                var (first, p) = (corners, g.attributes.position);
                Array.Copy(p.array, 0, at, first * 3, p.count * 3);
                Array.Copy(g.attributes.normal.array, 0, n, first * 3, p.count * 3);
                corners += p.count;
                if (same != null) return;
                if (ink == null) Array.Copy(g.attributes.color.array, 0, c, first * 3, p.count * 3);
                for (var i = first; i < first + p.count; i++)
                {
                    if (ink != null) (c[i * 3], c[i * 3 + 1], c[i * 3 + 2]) = ((float)ink.r, (float)ink.g, (float)ink.b);
                    if (shine != null) (glow[i * 3], glow[i * 3 + 1], glow[i * 3 + 2]) = ((float)shine.r, (float)shine.g, (float)shine.b);
                    (bone[i * 4], weight[i * 4]) = (b, 1);
                }
                if (g.index == null) for (var i = 0; i < p.count; i++) faces[laid++] = first + i;
                else foreach (var i in g.index.array) faces[laid++] = first + (int)i;
            }
            public BufferGeometry Done(out Same kept)
            {
                kept = same ??= new Same
                {
                    ink = new BufferAttribute(c, 3), glow = new BufferAttribute(glow, 3), bone = new BufferAttribute(bone, 4), weight = new BufferAttribute(weight, 4),
                    faces = new PaidLeave.Three.Index(faces),
                };
                var g = new BufferGeometry();
                g.SetAttribute("position", new BufferAttribute(at, 3));
                g.SetAttribute("normal", new BufferAttribute(n, 3));
                g.SetAttribute("color", same.ink);
                g.SetAttribute("glow", same.glow);
                g.SetAttribute("skinIndex", same.bone);
                g.SetAttribute("skinWeight", same.weight);
                g.index = same.faces;
                return g;
            }
        }

        /// In the order they are worn, then the fan and its blades.
        static readonly string[] PIECES = { "trunk", "armL", "armR", "foreL", "foreR", "thigh", "thigh", "shin", "shin", "foot", "foot" };
        static BufferGeometry Together(string kind, bool far, int step, int state)
        {
            var taped = state == 3 && !CUTS[kind].ring && Taped(step);
            if (sewn.TryGetValue((kind, far, step, taped), out var g)) return g;
            var began = System.Diagnostics.Stopwatch.GetTimestamp();
            var cloth = new List<BufferGeometry>();
            foreach (var part in PIECES) cloth.Add(Shape(kind, far ? "~" + part : part, step));
            var all = new List<BufferGeometry>(cloth) { frame };
            if (step > 1) all.Add(disc);
            if (!far) { all.Add(guard); all.Add(blades); }
            if (taped) all.Add(Strips(kind));
            var look = (kind, far, step > 1, taped);
            var s = new Seam(all, alike.TryGetValue(look, out var was) ? was : null);
            for (var i = 0; i < cloth.Count; i++) s.Add(cloth[i], i);
            int fan = PIECES.Length, turning = fan + 1;
            var dark = new Color(0x202026);
            s.Add(frame, fan, dark);
            if (step > 1) s.Add(disc, fan, new Color(0xff5a1e), new Color(0xff4a10).MultiplyScalar(1.8));
            if (!far) { s.Add(guard, fan, dark); s.Add(blades, turning, dark); }
            // (The nylon of that state is not white: the tape on it has a colour of its own.)
            if (taped) { var (ink, under) = (new Color(0x9aa0a6), new Color(TINTS[3])); s.Add(Strips(kind), 0, new Color(ink.r / under.r, ink.g / under.g, ink.b / under.b)); }
            g = sewn[(kind, far, step, taped)] = s.Done(out was);
            alike[look] = was;
            var took = (System.Diagnostics.Stopwatch.GetTimestamp() - began) * 1000.0 / System.Diagnostics.Stopwatch.Frequency;
            (Stitched, Longest) = (Stitched + 1, Math.Max(Longest, took));
            return g;
        }
        /// For the checks: how many were sewn, and how long the slowest took (ms).
        public static int Stitched { get; private set; }
        public static double Longest { get; private set; }

        // One suit is sewn a picture and no more: when a whole row of them loses air at once, the others wait a picture for theirs. In a picture where none
        // is, the next one somebody will need is made ahead.
        static double clock = double.NaN;
        static bool free = true;
        static readonly Queue<(string kind, bool far, int step, int state)> next = new Queue<(string, bool, int, int)>();
        static bool Has(string kind, bool far, int step, int state) => sewn.ContainsKey((kind, far, step, state == 3 && !CUTS[kind].ring && Taped(step)));
        static void Picture(double t)
        {
            if (t == clock) return;
            clock = t;
            while (free && next.Count > 0)
            {
                var (kind, far, step, state) = next.Dequeue();
                if (Has(kind, far, step, state)) continue;
                Together(kind, far, step, state);
                break;
            }
            free = true;
        }
        static bool Taped(int step) => step > FULL * 0.9 && step <= FULL;

        /// One suit on one person.
        sealed class Joined
        {
            public SkinnedMesh mesh;
            public Piece[] pieces;
            public Group[] hangs;
            public int step = -1;
            public bool far, on;
        }
        /// Null when it isn't all there.
        static Joined Join(Carry carry)
        {
            var all = new List<(Group g, Piece p)>();
            foreach (var g in carry.Worn) if (g.userData.TryGetValue(PIECE, out var o)) all.Add((g, (Piece)o));
            if (all.Count != PIECES.Length) return null;
            for (var i = 0; i < all.Count; i++) if (all[i].p.part != PIECES[i]) return null;
            var (trunk, bones, inverses) = (all[0].p, new List<Bone>(), new List<Matrix4>());
            void Hang(Object3D on) { var b = new Bone(); on.Add(b); bones.Add(b); inverses.Add(new Matrix4()); }
            foreach (var (g, _) in all) Hang(g);
            Hang(trunk.blades.parent.parent);
            Hang(trunk.blades);
            var one = new Joined { pieces = all.ConvertAll(x => x.p).ToArray(), hangs = all.ConvertAll(x => x.g).ToArray(), mesh = new SkinnedMesh(trunk.skin.geometry, Glowing(trunk.state)) { castShadow = true, receiveShadow = true, frustumCulled = false, visible = false } };
            one.mesh.Bind(new Skeleton(bones, inverses), new Matrix4());
            all[0].g.Add(one.mesh);
            return one;
        }
        /// Somebody who lost an arm, or is otherwise only partly to be seen, has every piece by itself again.
        static bool Seen(Object3D o)
        {
            for (; o.parent != null; o = o.parent) if (!o.visible) return false;
            return true;
        }
        static void Sew(Joined one)
        {
            var trunk = one.pieces[0];
            var on = Seen(one.hangs[0]);
            // (Nobody sees any of them: nothing to choose.)
            if (!on) return;
            for (var i = 1; on && i < one.hangs.Length; i++) on = Seen(one.hangs[i]);
            if (on && (one.step != trunk.step || one.far != trunk.far))
            {
                if (!Has(trunk.kind, trunk.far, trunk.step, trunk.state))
                {
                    if (!free) { if (one.step < 0) return; goto wait; }
                    free = false;
                }
                var way = one.step < 0 || trunk.step >= one.step ? 1 : -1;
                (one.step, one.far) = (trunk.step, trunk.far);
                one.mesh.geometry = Together(trunk.kind, trunk.far, trunk.step, trunk.state);
                foreach (var to in new[] { way, -way }) if (trunk.step + to >= 0 && trunk.step + to <= MOST && next.Count < 60 && !Has(trunk.kind, trunk.far, trunk.step + to, trunk.state)) next.Enqueue((trunk.kind, trunk.far, trunk.step + to, trunk.state));
                if (next.Count < 60 && !Has(trunk.kind, !trunk.far, trunk.step, trunk.state)) next.Enqueue((trunk.kind, !trunk.far, trunk.step, trunk.state));
            }
            wait:
            if (on != one.on)
            {
                one.on = one.mesh.visible = on;
                foreach (var p in one.pieces) p.skin.visible = !on;
                trunk.works.visible = !on;
            }
        }
    }
}
