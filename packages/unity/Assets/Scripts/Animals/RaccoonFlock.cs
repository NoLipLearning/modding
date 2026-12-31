using System;
using System.Collections.Generic;
using static PaidLeave.Animals.Sums;

namespace PaidLeave.Animals
{
    /// A hole: where on the animal at rest, how far the blood spreads, and when it was made.
    public struct Wound { public V3 p; public double r, at; }

    /// One raccoon as it is drawn.
    public sealed class Shown
    {
        public M4 root;
        public Mover who;
        /// Its own row of the table, kept while it is about.
        public int row;
        /// 0 close by, 1 across the yard, 2 far off: how fine a skin it wears.
        public int tier;
        public List<Wound> wounds;
        public double now, seed;
        /// Nobody is moving it: its falling body, and the ground round it.
        public Flop flop;
        public Floors floor;
        /// Only knocked over.
        public bool awake;
        public bool noTail;
        /// Blown apart, this many seconds ago (not a number: it isn't).
        public double burst = double.NaN;
        /// Nothing about it has changed since it was last drawn.
        public bool still;
    }

    /// All raccoons of one kind: how that kind is built, and every bone of whichever of them is asked for.
    public sealed class Flock
    {
        public const int Wounds = 5;
        /// Three texels a bone, one for its mood (angry, how many wounds, what is missing, mouth open), then its wounds.
        public const int Row = (Joints.Count * 3 + 1 + Wounds) * 4;
        const int B = Joints.Count;

        struct Leg { public V3 a, w; public double la, lb; public M4 up, low; }
        public readonly Joints joints;
        public readonly FlopSpec spec;
        readonly V3[] at, skin;
        readonly int[] kind, main;
        readonly V3[][] ends;
        readonly V3[] headEnds;
        readonly V3[][] pawEnds = new V3[4][];
        readonly FlopReader reader;
        readonly Leg[] legs = new Leg[4];
        readonly M4[] bones = new M4[B];
        readonly double[] laid = new double[FlopSpec.N * 3];
        static readonly int[][] moves = Movers();
        static readonly int[] carried = Carried();
        /// The face of one that is dead, and of one that is only knocked over.
        readonly double[] dead = new double[Pose.Count], dazed = new double[Pose.Count];
        static readonly double[] flat = { 0, 0 };
        readonly Action read;
        double[] face;

        /// `skin`: every point of its coarsest skin, `main`: the bone that moves it most, `kind`: what it is made of.
        public Flock(Joints joints, V3[] skin, int[] main, int[] kind)
        {
            this.joints = joints;
            (this.skin, this.main, this.kind) = (skin, main, kind);
            at = joints.at;
            ends = Skin.Ends(skin, main, B);
            var all = new List<V3>();
            foreach (var b in new[] { Joints.Head, Joints.Jaw, Joints.Ear, Joints.Ear + 1 }) all.AddRange(ends[b]);
            headEnds = all.ToArray();
            for (var l = 0; l < 4; l++)
            {
                all.Clear();
                all.AddRange(ends[Joints.Leg + l * 4 + 2]);
                all.AddRange(ends[Joints.Leg + l * 4 + 3]);
                pawEnds[l] = all.ToArray();
            }
            var s = joints.look.head;
            V3[] Four(int k) => new[] { at[Joints.Leg + k], at[Joints.Leg + 4 + k], at[Joints.Leg + 8 + k], at[Joints.Leg + 12 + k] };
            V3 Tail(double d) => new V3(0, at[Joints.Tail].y, at[Joints.Tail].z - d * Joints.Tails * Joints.TailLong);
            spec = new FlopSpec(new FlopRest
            {
                top = Four(0), knee = Four(1), paw = Four(2), neck = at[Joints.Neck],
                skull = joints.skull, skullR = 0.082 * s, nose = new V3(0, joints.skull.y - 0.012 * s, joints.skull.z + 0.1 * s),
                tail = new[] { Tail(0), Tail(1.0 / 3), Tail(2.0 / 3), Tail(1) },
                chest = at[Joints.Chest], hips = at[Joints.Hips], thick = 0.1 * joints.look.belly, pawR = 0.026, tailR = 0.04,
            });
            reader = new FlopReader(spec, at[Joints.Spine]);
            for (var l = 0; l < 4; l++)
            {
                var i = Joints.Leg + l * 4;
                V3 a = at[i], e = at[i + 1], w = at[i + 2];
                var d0 = (w - a).Unit;
                var rest = e - a;
                rest = (rest + d0 * -V3.Dot(rest, d0)).Unit;
                M4 Back(V3 p, V3 q) => Basis((q - p).Unit, rest, 1).Flipped * M4.Back(p);
                legs[l] = new Leg { a = a, w = w, la = V3.Far(e, a), lb = V3.Far(w, e), up = Back(a, e), low = Back(e, w) };
            }
            Pose.Stand(dead, joints);
            (dead[Pose.Jaw], dead[Pose.Lid], dead[Pose.Ear]) = (0.26, 1, 0.25);
            Pose.Stand(dazed, joints);
            (dazed[Pose.Jaw], dazed[Pose.Lid], dazed[Pose.Ear], dazed[Pose.EarOut]) = (0.14, 0.3, -0.5, 0.3);
            read = () => Fallen(laid);
        }

        static int[][] Movers()
        {
            var m = new int[B][];
            for (var b = 0; b < B; b++) m[b] = Skin.Head;
            (m[Joints.Hips], m[Joints.Spine], m[Joints.Chest], m[Joints.Neck]) = (Skin.Hips, Skin.Spine, Skin.Chest, Skin.Neck);
            for (var i = 0; i < Joints.Tails; i++) m[Joints.Tail + i] = Skin.Tail(i >> 1);
            for (var l = 0; l < 4; l++) for (var k = 0; k < 4; k++) m[Joints.Leg + l * 4 + k] = k == 0 ? Skin.Upper(l) : Skin.Lower(l);
            return m;
        }
        /// The bone that carries each point of the falling body.
        static int[] Carried()
        {
            var c = new int[FlopSpec.N];
            for (var i = 0; i < 5; i++) (c[i], c[i + 5]) = (Joints.Chest, Joints.Hips);
            c[10] = c[11] = c[12] = Joints.Head;
            for (var l = 0; l < 4; l++) (c[FlopSpec.Knee + l], c[FlopSpec.Paw + l]) = (Joints.Leg + l * 4, Joints.Leg + l * 4 + 1);
            for (var i = 0; i < 3; i++) c[FlopSpec.Tail + i] = Joints.Tail + (i + 1) * 2 - 1;
            return c;
        }

        /// Turns bone `i` about its own joint.
        M4 Turned(int i, double x, double y, double z, double sx, double sy, double sz) => M4.Of(x, y, z, new V3(sx, sy, sz), at[i]) * M4.Back(at[i]);
        /// The same in the frame its parent has already been carried to.
        void Joint(int parent, int i, double x, double y, double z, double sx = 1, double sy = 1, double sz = 1) => bones[i] = bones[parent] * Turned(i, x, y, z, sx, sy, sz);
        static M4 Basis(V3 d, V3 pole, double k)
        {
            var x = V3.Cross(d, pole).Unit;
            return M4.Axes(d * k, V3.Cross(x, d).Unit, x);
        }
        void Limb(int i, in M4 rest, double len, V3 a, V3 b, V3 pole)
        {
            var d = b - a;
            bones[i] = M4.Move(a) * Basis(d.Unit, pole, d.Length / len) * rest;
        }
        void Face(double[] o, double[] ears)
        {
            Joint(Joints.Head, Joints.Jaw, o[Pose.Jaw], 0, 0);
            Joint(Joints.Head, Joints.Ear, o[Pose.Ear] + ears[0], 0, o[Pose.EarOut]);
            Joint(Joints.Head, Joints.Ear + 1, o[Pose.Ear] + ears[1], 0, -o[Pose.EarOut]);
            for (var i = 0; i < 2; i++) Joint(Joints.Head, Joints.Eye + i, 0, 0, (i == 1 ? 1 : -1) * 0.5 * o[Pose.Mood], 1, Max(0.08, 1 - o[Pose.Lid]), 1);
        }

        /// The bones of one on its feet.
        void Standing(Mover who)
        {
            var o = who.pose;
            var belly = who.Belly;
            bones[Joints.Hips] = M4.Move(0, o[Pose.Y], o[Pose.Z]) * Turned(Joints.Hips, o[Pose.Pitch], o[Pose.Yaw], o[Pose.Roll], 1 - belly * 0.5, 1 + belly, 1);
            Joint(Joints.Hips, Joints.Spine, o[Pose.Arch] * 0.5, o[Pose.BendY], 0, 1 - belly * 0.7, 1 + belly * 0.8, 1);
            Joint(Joints.Spine, Joints.Chest, o[Pose.Arch] * 0.35 + o[Pose.Chest], o[Pose.BendY], 0);
            // A bent back turns the front down: the neck gives it back, so the face keeps looking at you.
            Joint(Joints.Chest, Joints.Neck, o[Pose.Neck] - o[Pose.Arch] * 0.5 - o[Pose.Chest] * 0.6, o[Pose.HeadY] * 0.35, 0);
            Joint(Joints.Neck, Joints.Head, o[Pose.HeadX] - o[Pose.Arch] * 0.35 - o[Pose.Chest] * 0.4 - o[Pose.Pitch] * 0.35 * (o[Pose.Pitch] > -0.6 ? 1 : 0), o[Pose.HeadY] * 0.65, o[Pose.HeadZ]);
            Face(o, who.ear);
            for (var i = 0; i < Joints.Tails; i++) Joint(i == 0 ? Joints.Hips : Joints.Tail + i - 1, Joints.Tail + i, who.tail[i * 2], who.tail[i * 2 + 1], 0);
            var sit = Smooth(-o[Pose.Pitch], 0.3, 0.9);
            for (var l = 0; l < 4; l++)
            {
                ref var g = ref legs[l];
                var i = Joints.Leg + l * 4;
                var front = l < 2;
                var p = Pose.Paw(l, 0);
                var top = bones[front ? Joints.Chest : Joints.Hips] * g.a;
                var to = V3.At(o, p);
                // Rolled over its toes, the whole foot is that much higher, or they would be in the ground.
                bones[i + 2] = M4.Move(to - g.w) * Turned(i + 2, o[p + 3], 0, 0, 1, 1, 1);
                Joint(i + 2, i + 3, o[p + 4], 0, 0);
                var deep = Max(Skin.Under(ends[i + 2], bones[i + 2]), Skin.Under(ends[i + 3], bones[i + 3]));
                if (deep != 0)
                {
                    to.y += deep;
                    bones[i + 2].ty += deep;
                    bones[i + 3].ty += deep;
                }
                var d = to - top;
                var far = Max(0.03, d.Length);
                // A leg near its full length gives a little instead of locking straight, which is where knees pop.
                var over = Max(0, far / (g.la + g.lb) - 0.9);
                var grow = 1 + over * over / (over + 0.1);
                var reach = Max(Abs(g.la - g.lb) + 0.004, far);
                double ga = g.la * grow, gb = g.lb * grow;
                d = d.Unit;
                var side = l % 2 == 1 ? 1 : -1;
                var pole = front ? new V3(side * Lerp(0.25, 0.7, sit), Lerp(-0.15, -1, sit), Lerp(-1, -0.3, sit)) : new V3(side * 0.35, 0.1, 1);
                pole = (pole + d * -V3.Dot(pole, d)).Unit;
                var x = Min(ga, Max(-ga, (ga * ga - gb * gb + reach * reach) / (2 * reach)));
                var knee = top + d * x + pole * Math.Sqrt(Max(0, ga * ga - x * x));
                Limb(i, g.up, g.la, top, knee, pole);
                Limb(i + 1, g.low, g.lb, knee, to, pole);
            }
        }

        /// A spot along the tail of a falling body, which has four points.
        static V3 Along(double[] p, double d)
        {
            const double part = Joints.Tails * Joints.TailLong / 3;
            var u = Min(2.999, d / part);
            var k = (int)Floor(u);
            return V3.Mix(V3.At(p, (k == 0 ? 9 : FlopSpec.Tail + k - 1) * 3), V3.At(p, (FlopSpec.Tail + k) * 3), u - k);
        }
        /// The same bones, read off a body that is falling or lying there.
        void Fallen(double[] p)
        {
            reader.Read(p);
            bones[Joints.Hips] = reader.hips;
            bones[Joints.Spine] = reader.spine;
            bones[Joints.Chest] = reader.chest;
            bones[Joints.Neck] = reader.neck;
            bones[Joints.Head] = reader.head;
            Face(face, flat);
            // The tail hangs along its own four points, one bone turning a little further than the last.
            var turn = Turn.Of(reader.hips);
            for (var i = 0; i < Joints.Tails; i++)
            {
                var a = Along(p, i * Joints.TailLong);
                var way = (Along(p, (i + 1) * Joints.TailLong) - a).Unit;
                turn = Turn.Between(new V3(0, 0, -1).Turned(turn), way) * turn;
                bones[Joints.Tail + i] = M4.Of(a, turn, V3.One) * M4.Back(at[Joints.Tail + i]);
            }
            for (var l = 0; l < 4; l++)
            {
                var i = Joints.Leg + l * 4;
                bones[i] = reader.upper[l];
                bones[i + 1] = reader.lower[l];
                Joint(i + 1, i + 2, l < 2 ? 0.7 : 0.5, 0, 0);
                Joint(i + 2, i + 3, 0.25, 0, 0);
            }
        }

        double[] FaceOf(Shown it) => it.awake ? dazed : dead;
        /// Every bone as `it` is drawn now, in its own space.
        void Take(Shown it)
        {
            if (it.flop == null) { Standing(it.who); return; }
            face = FaceOf(it);
            Skin.Lay(it.flop.p, laid, it.floor, ends, moves, read, bones);
            Fallen(laid);
        }
        /// The points of a falling body, taken from the pose of one on its feet.
        public void Points(Mover who, double[] to)
        {
            Standing(who);
            for (var i = 0; i < FlopSpec.N; i++) (bones[carried[i]] * spec.rest[i]).To(to, i * 3);
        }

        /// Where on the animal at rest a point (in its own space) is, on its skin, on the part that was hit.
        public V3 SkinAt(Shown it, V3 p, Part part)
        {
            Take(it);
            var leg = part >= Part.Leg0 ? Joints.Leg + (part - Part.Leg0) * 4 : 0;
            var tries = leg != 0 ? new[] { leg, leg + 1 } : part == Part.Head ? new[] { Joints.Head }
                : part == Part.Tail ? new[] { Joints.Tail, Joints.Tail + 2, Joints.Tail + 4 } : new[] { Joints.Hips, Joints.Spine, Joints.Chest };
            var best = default(V3);
            var near = double.PositiveInfinity;
            foreach (var b in tries)
            {
                var q = bones[b].Inverse * p;
                // How far that is from the middle of this bone's own piece of the animal.
                var end = part == Part.Head ? joints.skull : leg != 0 ? at[b + 1] : at[b];
                var d = V3.Far(V3.Mix(at[b], end, 0.5), q);
                if (d < near) (near, best) = (d, q);
            }
            near = double.PositiveInfinity;
            var from = best;
            for (var i = 0; i < skin.Length; i++)
            {
                var mine = part == Part.Head ? kind[i] == RaccoonShape.Head : part == Part.Tail ? kind[i] == RaccoonShape.Tail
                    : leg != 0 ? main[i] >= leg && main[i] < leg + 4 : kind[i] == RaccoonShape.Body && main[i] < Joints.Head;
                if (!mine) continue;
                var d = V3.Far2(skin[i], from);
                if (d < near) (near, best) = (d, skin[i]);
            }
            return best;
        }

        /// Blown apart: the head, the tail and four paws fly out in an arc and lie where they land.
        void Scatter(double[] o, double seed, double t)
        {
            var k = Min(1, t / 0.6);
            double hop = 4 * k * (1 - k), go = 1 - Square(1 - k), spin = Square(1 - k);
            void Fly(int i, V3 from, double x, double y, double z, double high, double rx, double ry, double rz, V3[] all)
            {
                var spot = new V3(from.x + (x - from.x) * go, from.y + (y - from.y) * k + high * hop, from.z + (z - from.z) * go);
                bones[i] = M4.Of(rx + spin * 5 * (Pose.Rnd(seed + i) - 0.5), ry + spin * 4, rz + spin * 7 * (Pose.Rnd(seed + i * 3) - 0.5), V3.One, spot) * M4.Back(from);
                // The toes and the ears go with it, and none of it lands in the ground.
                bones[i].ty += Skin.Under(all, bones[i]);
            }
            var turn = Pose.Rnd(seed) * 2 - 1;
            (o[Pose.Jaw], o[Pose.Lid], o[Pose.Ear], o[Pose.EarOut], o[Pose.Mood]) = (0.35, 1, 0.2, 0, 0);
            Fly(Joints.Head, joints.skull, 0.12 * turn, 0.1 * joints.look.head, 0.3, 0.3, -0.25, turn * 0.8, turn > 0 ? 1.25 : -1.25, headEnds);
            Face(o, flat);
            Fly(Joints.Tail, at[Joints.Tail], -0.12 * turn, 0.05, -0.26, 0.22, 0, -turn, 0, ends[Joints.Tail]);
            for (var i = 1; i < Joints.Tails; i++) Joint(Joints.Tail + i - 1, Joints.Tail + i, 0, 0.16 * turn, 0);
            bones[Joints.Hips] = bones[Joints.Tail];
            for (var l = 0; l < 4; l++)
            {
                var i = Joints.Leg + l * 4;
                double a = l * 1.57 + 0.8 + Pose.Rnd(seed + l * 7), far = 0.24 + 0.16 * Pose.Rnd(seed + l * 5);
                Fly(i + 2, legs[l].w, Sin(a) * far, 0.026, Cos(a) * far, 0.18 + 0.2 * Pose.Rnd(seed + l), 1.3, a, 0.4, pawEnds[l]);
                bones[i] = bones[i + 1] = bones[i + 3] = bones[i + 2];
            }
        }

        /// Its row of the table the graphics card reads.
        public void Draw(Shown it, double[] to, int a)
        {
            var o = it.who.pose;
            var burst = !double.IsNaN(it.burst);
            if (burst)
            {
                // The spine, chest and neck are where the last one drawn left them: that part of it is not drawn.
                Scatter(o, it.seed, it.burst);
            }
            else
            {
                Take(it);
                if (it.flop != null) o = FaceOf(it);
            }
            for (var b = 0; b < B; b++)
            {
                var q = it.root * bones[b];
                (to[a], to[a + 1], to[a + 2], to[a + 3]) = (q.xx, q.yx, q.zx, q.tx);
                (to[a + 4], to[a + 5], to[a + 6], to[a + 7]) = (q.xy, q.yy, q.zy, q.ty);
                (to[a + 8], to[a + 9], to[a + 10], to[a + 11]) = (q.xz, q.yz, q.zz, q.tz);
                a += 12;
            }
            var holes = it.wounds == null ? 0 : Math.Min(Wounds, it.wounds.Count);
            to[a] = Clamp(o[Pose.Mood], 0, 1);
            to[a + 1] = burst ? 0 : holes;
            to[a + 2] = (it.noTail ? 1 : 0) + (burst ? 2 : 0);
            to[a + 3] = Smooth(o[Pose.Jaw], 0.03, 0.12);
            for (var i = 0; i < holes; i++)
            {
                a += 4;
                var h = it.wounds[i];
                h.p.To(to, a);
                to[a + 3] = h.r * (0.4 + 0.6 * Smooth(it.now - h.at, 0, 1.6));
            }
        }
    }
}
