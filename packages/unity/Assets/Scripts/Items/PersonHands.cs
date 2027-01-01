using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Items.Fingers;
using static PaidLeave.Items.Grips;
using static PaidLeave.Items.HandPoses;
using static PaidLeave.Items.HandRig;
using static PaidLeave.Items.HandSculpt;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;

    /// Real fingers for everybody (personHands.ts). The sculpted hand is one closed mitten; up close it is swapped for the officer's jointed
    /// hand at the same size and colour, whose fingers bend: open while talking, pointing, a fist, closed round whatever is held. Far away
    /// the mitten stays. A round that meets a finger takes it off where it hit; one in the palm leaves a hole there.
    public sealed class PersonHands
    {
        /// What the hands are busy with. Pairs are left, then right.
        public sealed class Use
        {
            /// What the right hand holds, by name (`gun` and `knife` too).
            public string hold;
            /// The gesture each hand is making (a beat's name), or null.
            public (string, string)? doing;
            /// Which hands are on a steering wheel: they close round it.
            public (bool, bool)? wheel;
            /// The left hand has hold of it too (`SecondHand`).
            public bool both;
            /// How far each elbow is bent, 0 or more: a raised hand opens.
            public (double, double) bent;
            /// What they do with nothing else to do (running, arms crossed), or null, and how far each arm hangs down: fingers that are still on
            /// their way to a gesture, or back from it, are loose.
            public string loose;
            public (double, double) hangs;
        }

        /// What the fingers do in a gesture. Anything not here is an open, talking hand.
        static readonly Dictionary<string, string> DOING = new Dictionary<string, string>
        {
            ["clasp"] = "hook", ["point"] = "point", ["pointDown"] = "point", ["noNo"] = "point", ["outThere"] = "pointSoft", ["temple"] = "pointSoft",
            ["thumb"] = "thumbUp", ["chop"] = "flat", ["chops"] = "flat", ["slap"] = "flat", ["stop"] = "splay", ["whoa"] = "splay",
            ["startle"] = "splay", ["duck"] = "splay", ["pushDoor"] = "press", ["openUp"] = "splay", ["fling"] = "splay", ["wave"] = "splay",
            ["thisBig"] = "reach", ["facepalm"] = "press", ["self"] = "press", ["pinch"] = "ring", ["count"] = "two", ["beckon"] = "crook",
            ["fistShake"] = "fist", ["write"] = "pen", ["scratch"] = "reach", ["rubNeckOnce"] = "reach", ["rubHands"] = "soft", ["plead"] = "flat",
        };
        /// Size of the jointed hand on the arm, matched to the mitten it stands in for: for each unit of the mitten's own scale.
        static readonly double SIZE = HAND / (2.2 * People.Rig.HandSize);
        public const double FEM = 0.86;
        /// Fingers get there about this fast (per second).
        const double RATE = 14;
        static readonly Quaternion[] TURN =
        {
            new Quaternion().SetFromEuler(new Euler(Math.PI, Math.PI / 2, 0, "YXZ")), new Quaternion().SetFromEuler(new Euler(Math.PI, -Math.PI / 2, 0, "YXZ")),
        };
        /// The biggest hole in a palm, in the jointed hand's units (it is about 0.08 wide).
        const double HOLE = 0.011;
        static readonly Color BLOOD = new Color(0x7a0c0a), DARK = new Color(0x1c0202);

        /// The colour most of the mitten has: its skin or glove, also when there is a bloody hole in it.
        static (double, double, double) Commonest(BufferAttribute c)
        {
            static long Near(double v) => (long)Math.Round(v * 1000);
            var seen = new Dictionary<(long, long, long), int>();
            int best = 0, most = 0;
            for (var i = 0; i < c.count; i++)
            {
                var key = (Near(c.GetX(i)), Near(c.GetY(i)), Near(c.GetZ(i)));
                seen.TryGetValue(key, out var n);
                seen[key] = ++n;
                if (n > most) (most, best) = (n, i);
            }
            return (c.GetX(best), c.GetY(best), c.GetZ(best));
        }

        sealed class Hand
        {
            public bool left;
            public Mesh mesh, mitt;
            /// (Kept as short numbers, like the browser's.)
            public readonly float[] now = new float[POSE_N], drawn = new float[POSE_N];
            /// Fingers shot off, and holes: where (the jointed hand's own space) and how big.
            public readonly List<Stump> stumps = new List<Stump>();
            public readonly List<(Vector3 at, double r)> holes = new List<(Vector3, double)>();
        }

        readonly Hand[] hands = { new Hand { left = true }, new Hand() };
        readonly Object3D[] joints;
        readonly Func<bool, Mesh> mittOf;
        readonly Func<bool> fem;
        readonly double[] bend = new double[POSE_N];
        double last;

        /// `left` and `right` are the hand joints. `mittOf(true)` is the left hand's sculpted mitten as it is now, or null.
        public PersonHands(Object3D left, Object3D right, Func<bool, Mesh> mittOf, Func<bool> fem)
        {
            joints = new[] { left, right };
            this.mittOf = mittOf;
            this.fem = fem;
            var loose = POSES["loose"];
            foreach (var h in hands)
            {
                for (var j = 0; j < POSE_N; j++) h.now[j] = (float)loose[j];
                Array.Fill(h.drawn, float.NaN);
            }
        }

        /// The fingers are what is shown, not the mittens.
        public bool Shown { get; private set; }

        Mesh Build(Hand h)
        {
            var d = DigitsLayout(h.left);
            var palm = PalmMesh(h.left);
            var n = d.verts * 3 + palm.position.Length;
            float[] pos = new float[n], nor = new float[n];
            palm.position.CopyTo(pos, d.verts * 3);
            palm.normal.CopyTo(nor, d.verts * 3);
            var index = new int[d.index.Length + palm.index.Length];
            d.index.CopyTo(index, 0);
            for (var i = 0; i < palm.index.Length; i++) index[d.index.Length + i] = palm.index[i] + d.verts;
            var geo = new BufferGeometry();
            geo.SetAttribute("position", new BufferAttribute(pos, 3));
            geo.SetAttribute("normal", new BufferAttribute(nor, 3));
            geo.SetAttribute("color", new BufferAttribute(new float[n], 3));
            geo.SetIndex(new PaidLeave.Three.Index(index));
            // Any bend of the fingers fits in this.
            geo.boundingSphere = new Sphere(new Vector3(0, 0.09, 0), 0.15);
            var mesh = new Mesh(geo, h.mitt.material) { castShadow = true, receiveShadow = true, name = h.left ? "fingersL" : "fingersR" };
            mesh.quaternion.Copy(TURN[h.left ? 0 : 1]);
            joints[h.left ? 0 : 1].Add(mesh);
            return mesh;
        }

        void Colour(Hand h)
        {
            var (r, g, b) = Commonest(h.mitt.geometry.GetAttribute("color"));
            // No skin is as dark as a black glove, and no nails show through one.
            var gloved = Math.Max(r, Math.Max(g, b)) < 0.05;
            BufferAttribute to = h.mesh.geometry.GetAttribute("color"), p = h.mesh.geometry.GetAttribute("position");
            var layout = DigitsLayout(h.left);
            var c = new Color();
            var v = new Vector3();
            for (var i = 0; i < to.count; i++)
            {
                var k = !gloved && i < layout.nails.Length && layout.nails[i] ? 0.25 : 0;
                (c.r, c.g, c.b) = (r + (1 - r) * k, g + (1 - g) * k * 0.8, b + (1 - b) * k * 0.8);
                foreach (var s in h.stumps) c.Lerp(BLOOD, StumpRed(i, s));
                if (i >= layout.verts)
                    foreach (var (at, wide) in h.holes)
                    {
                        var far = v.Set(p.GetX(i), p.GetY(i), p.GetZ(i)).DistanceTo(at) / wide;
                        if (far < 1) c.Copy(DARK);
                        else if (far < 2.4) c.Lerp(BLOOD, Math.Min(1, (2.4 - far) * 1.4));
                    }
                to.SetXYZ(i, c.r, c.g, c.b);
            }
            to.needsUpdate = true;
            h.mesh.position.Set(HAND_AT.Item1, HAND_AT.Item2, HAND_AT.Item3);
        }

        /// How big the jointed hand is drawn on the arm. Bigger hands (the grill call's trip) are bigger fingers too.
        double SizeOf(Hand h) => SIZE * (h.mitt ?? mittOf(h.left)).scale.x * (fem() ? FEM : 1);

        /// From the hand joint's space to the jointed hand's own.
        Vector3 Own(Hand h, Vector3 from, bool place)
        {
            var v = from.Clone();
            if (place) v.Sub(new Vector3(HAND_AT.Item1, HAND_AT.Item2, HAND_AT.Item3));
            v.ApplyQuaternion(TURN[h.left ? 0 : 1].Clone().Invert());
            return place ? v.MultiplyScalar(1 / SizeOf(h)) : v.Normalize();
        }

        void Redo(Hand h)
        {
            Array.Fill(h.drawn, float.NaN);
            if (h.mesh != null) Colour(h);
        }

        void Show(Hand h, bool live)
        {
            if (!live && h.mesh == null) return;
            h.mitt ??= mittOf(h.left);
            if (h.mitt == null) return;
            if (h.mesh == null)
            {
                h.mesh = Build(h);
                Colour(h);
            }
            if (h.mesh.visible == live && h.mitt.visible != live) return;
            h.mesh.visible = live;
            if (live) h.mitt.visible = false;
        }

        static double[] Goal(Use use, bool right)
        {
            var act = right ? use.doing?.Item2 : use.doing?.Item1;
            var bent = (right ? use.bent.Item2 : use.bent.Item1) > 0.7;
            var grip = use.hold != null ? GRIPS[use.hold] : null;
            if (use.hold != null && right) return grip != null ? FingersFor(grip) : POSES["hook"];
            if (use.both && grip != null) return OtherFingers(grip);
            if (act != null && act != "clasp" && (right ? use.hangs.Item2 : use.hangs.Item1) > 0.9) act = null;
            if (act != null) return POSES[DOING.TryGetValue(act, out var pose) ? pose : "open"];
            if ((right ? use.wheel?.Item2 : use.wheel?.Item1) == true) return FingersFor(RIM);
            if (grip?.both == true && bent) return FingersFor(grip);
            return POSES[use.loose ?? (bent ? "open" : "loose")];
        }

        /// Shows the fingers (`on`) or the mittens, and moves them on to time `t`. `body`: the person is drawn at all.
        public void Step(double t, bool on, Use use, bool body = true)
        {
            if (!on && Shown) foreach (var h in hands) if (h.mitt != null && h.mesh?.visible == true) h.mitt.visible = body;
            Shown = on;
            var dt = t - last;
            last = t;
            var k = dt < 0 || dt > 0.5 ? 1 : 1 - Math.Exp(-RATE * dt);
            foreach (var h in hands)
            {
                Show(h, on);
                if (!on || h.mesh == null) continue;
                h.mesh.scale.SetScalar(SizeOf(h));
                var goal = Goal(use, !h.left);
                var moved = false;
                for (var j = 0; j < POSE_N; j++)
                {
                    h.now[j] = (float)(h.now[j] + ((float)goal[j] - (double)h.now[j]) * k);
                    if (!(Math.Abs((double)h.now[j] - h.drawn[j]) < 0.012)) moved = true;
                }
                if (!moved) continue;
                h.now.CopyTo(h.drawn, 0);
                BufferAttribute p = h.mesh.geometry.GetAttribute("position"), n = h.mesh.geometry.GetAttribute("normal");
                Draw(h, p.array, n.array);
                p.needsUpdate = n.needsUpdate = true;
            }
        }

        void Draw(Hand h, float[] pos, float[] nor)
        {
            for (var j = 0; j < POSE_N; j++) bend[j] = h.now[j];
            DrawDigits(bend, h.left ? -1 : 1, pos, nor);
            foreach (var s in h.stumps) CutDigit(pos, nor, s);
        }

        /// Blood round a hole dug at `at` (the hand joint's space), `r` across in the same units.
        public void Wound(bool left, Vector3 at, double r)
        {
            var h = hands[left ? 0 : 1];
            if (h.holes.Count > 11 || mittOf(left) == null) return;
            h.holes.Add((Own(h, at, true), Math.Min(HOLE, r / SizeOf(h))));
            if (h.mesh != null) Colour(h);
        }

        /// A round through that hand, from `at` along `dir` in the hand joint's space. True when a finger went.
        public bool Shot(bool left, Vector3 at, Vector3 dir)
        {
            var h = hands[left ? 0 : 1];
            if (mittOf(left) == null) return false;
            var n = DigitsLayout(left).verts * 3;
            var pos = new float[n];
            Draw(h, pos, new float[n]);
            if (!(DigitHit(pos, Own(h, at, true), Own(h, dir, false)) is { } s)) return false;
            h.stumps.RemoveAll(o => o.digit == s.digit);
            h.stumps.Add(s);
            Redo(h);
            return true;
        }

        public void Heal()
        {
            foreach (var h in hands)
            {
                if (h.stumps.Count == 0 && h.holes.Count == 0) continue;
                h.stumps.Clear();
                h.holes.Clear();
                Redo(h);
            }
        }

        /// The body was re-made or re-dressed: new mittens, new colour.
        public void Dress()
        {
            foreach (var h in hands)
            {
                h.mitt = mittOf(h.left);
                if (h.mesh == null || h.mitt == null) continue;
                Colour(h);
                if (h.mesh.visible) h.mitt.visible = false;
            }
        }
    }
}
