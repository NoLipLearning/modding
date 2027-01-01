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

        sealed class Seam
        {
            readonly List<float> at = new List<float>(), n = new List<float>(), c = new List<float>(), glow = new List<float>(), bone = new List<float>(), weight = new List<float>();
            readonly List<int> faces = new List<int>();
            /// `ink`: the one colour of all of it (null: its own).
            public void Add(BufferGeometry g, int b, Color ink = null, Color shine = null)
            {
                var (first, p, m, paint) = (at.Count / 3, g.attributes.position, g.attributes.normal, g.attributes.color);
                at.AddRange(p.array);
                n.AddRange(m.array);
                if (ink == null) c.AddRange(paint.array);
                for (var i = 0; i < p.count; i++)
                {
                    if (ink != null) { c.Add((float)ink.r); c.Add((float)ink.g); c.Add((float)ink.b); }
                    glow.Add((float)(shine?.r ?? 0)); glow.Add((float)(shine?.g ?? 0)); glow.Add((float)(shine?.b ?? 0));
                    bone.Add(b); bone.Add(0); bone.Add(0); bone.Add(0);
                    weight.Add(1); weight.Add(0); weight.Add(0); weight.Add(0);
                }
                if (g.index == null) for (var i = 0; i < p.count; i++) faces.Add(first + i);
                else foreach (var i in g.index.array) faces.Add(first + i);
            }
            public BufferGeometry Done()
            {
                var g = new BufferGeometry();
                g.SetAttribute("position", new BufferAttribute(at.ToArray(), 3));
                g.SetAttribute("normal", new BufferAttribute(n.ToArray(), 3));
                g.SetAttribute("color", new BufferAttribute(c.ToArray(), 3));
                g.SetAttribute("glow", new BufferAttribute(glow.ToArray(), 3));
                g.SetAttribute("skinIndex", new BufferAttribute(bone.ToArray(), 4));
                g.SetAttribute("skinWeight", new BufferAttribute(weight.ToArray(), 4));
                g.index = new PaidLeave.Three.Index(faces.ToArray());
                return g;
            }
        }

        /// In the order they are worn, then the fan and its blades.
        static readonly string[] PIECES = { "trunk", "armL", "armR", "foreL", "foreR", "thigh", "thigh", "shin", "shin", "foot", "foot" };
        static BufferGeometry Together(string kind, bool far, int step, int state)
        {
            var taped = state == 3 && !CUTS[kind].ring && Taped(step);
            if (sewn.TryGetValue((kind, far, step, taped), out var g)) return g;
            var s = new Seam();
            for (var i = 0; i < PIECES.Length; i++) s.Add(Shape(kind, far ? "~" + PIECES[i] : PIECES[i], step), i);
            int fan = PIECES.Length, turning = fan + 1;
            var dark = new Color(0x202026);
            s.Add(frame, fan, dark);
            if (step > 1) s.Add(disc, fan, new Color(0xff5a1e), new Color(0xff4a10).MultiplyScalar(1.8));
            if (!far) { s.Add(guard, fan, dark); s.Add(blades, turning, dark); }
            // (The nylon of that state is not white: the tape on it has a colour of its own.)
            if (taped) { var (ink, under) = (new Color(0x9aa0a6), new Color(TINTS[3])); s.Add(Strips(kind), 0, new Color(ink.r / under.r, ink.g / under.g, ink.b / under.b)); }
            return sewn[(kind, far, step, taped)] = s.Done();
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
            if (on != one.on)
            {
                one.on = one.mesh.visible = on;
                foreach (var p in one.pieces) p.skin.visible = !on;
                trunk.works.visible = !on;
            }
            if (!on || one.step == trunk.step && one.far == trunk.far) return;
            (one.step, one.far) = (trunk.step, trunk.far);
            one.mesh.geometry = Together(trunk.kind, trunk.far, trunk.step, trunk.state);
        }
    }
}
