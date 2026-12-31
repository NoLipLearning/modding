using System;
using System.Collections.Generic;
using static PaidLeave.Animals.Sums;

namespace PaidLeave.Animals
{
    /// Something that hit an animal: when, where, which way it went, with what and on which part.
    public struct Hurt
    {
        public double t;
        public V3 p, dir;
        public Blow by;
        public Part part;
        /// It killed him; or he was dead already.
        public bool dead, body;
        public bool Round => by == Blow.Gun || by == Blow.Rifle || by == Blow.Shotgun;
        public static Hurt From(double[] a, int i) => new Hurt
        {
            t = a[i], p = V3.At(a, i + 1), dir = V3.At(a, i + 4), by = (Blow)(int)a[i + 7], part = (Part)(int)a[i + 8], dead = a[i + 9] != 0, body = a[i + 10] != 0,
        };
    }

    /// The K9's skin as it is at rest, and the joints under it. The same for every view of him.
    public sealed class DogShape
    {
        public readonly V3[] rest, skin;
        /// The four joints that move each corner, and how much.
        public readonly int[] bone;
        public readonly double[] weight;
        public readonly V3[][] ends;
        public readonly FlopSpec spec;
        public readonly double size;

        public DogShape(V3[] rest, double size, V3[] skin, int[] bone, double[] weight)
        {
            (this.rest, this.size, this.skin, this.bone, this.weight) = (rest, size, skin, bone, weight);
            var main = new int[skin.Length];
            for (var i = 0; i < main.Length; i++)
            {
                var m = i * 4;
                for (var k = i * 4 + 1; k < i * 4 + 4; k++) if (weight[k] > weight[m]) m = k;
                main[i] = bone[m];
            }
            ends = Skin.Ends(skin, main, Dog.Count);
            // 0 and 2 of the falling body are on -x, which is his right.
            V3[] Legs(int front, int hind) => new[] { rest[Dog.Fore(1, front)], rest[Dog.Fore(0, front)], rest[Dog.Rear(1, hind)], rest[Dog.Rear(0, hind)] };
            spec = new FlopSpec(new FlopRest
            {
                top = Legs(0, 0), knee = Legs(1, 1), paw = Legs(2, 3),
                neck = new V3(0, 0.45, 0.2), skull = new V3(0, 0.57, 0.34), skullR = 0.115, nose = new V3(0, 0.5, 0.51),
                tail = new[] { rest[Dog.Tail], rest[Dog.Tail + 1], rest[Dog.Tail + 2], rest[Dog.Tail + 3] },
                chest = new V3(0, 0.36, 0.13), hips = new V3(0, 0.35, -0.2), thick = 0.125, pawR = 0.036, tailR = 0.04,
            });
        }
    }

    /// Where he is drawn, how fast that is moving and which way he faces.
    public struct DogAt { public double x, z, vx, vz, yaw, vyaw, up; }

    /// What happens to the K9 when something hits him: he falls as a loose body from the pose and the speed he had, gets up again if the
    /// rules say so, and has a hole where each round went in.
    public sealed class DogFall
    {
        /// Holes shown at once.
        public const int Holes = 8;
        static readonly double[] push = { 1.9, 4, 3.2, 3.4, 0.6, 1.6, 8.5 };
        const double Spread = 1.6;
        /// From the pose he was in to the loose body, and back up again (s).
        const double LetGo = 0.16, Rise = 0.55;
        /// From the middle of him to his paws: how much of a hill he feels when he stands on it.
        public const double Reach = 0.3;
        struct Hole { public V3 p; public double r, at; }

        readonly DogShape shape;
        readonly DogGait gait;
        readonly Ground ground;
        readonly FlopReader reader;
        static readonly int[] holds = Holders();
        static readonly int[][] moves = Movers();
        const int N = Dog.Count;
        /// His joints: on his feet (counted from the spot he fell on), as the loose body has them, how they have moved from rest,
        /// how far apart those two were when he fell, and as they are drawn.
        readonly M4[] standing = new M4[N], bones = new M4[N], moved = new M4[N], drawn = new M4[N];
        readonly V3[] keptP = new V3[N];
        readonly Turn[] keptQ = new Turn[N];
        readonly double[] laid = new double[FlopSpec.N * 3], points = new double[FlopSpec.N * 3];
        readonly Action read;
        Floors floor;
        V3 from;
        Flop flop;
        double rising = double.NaN, fellAt, last = double.NaN;
        readonly List<(Hurt e, double share)> hits = new List<(Hurt, double)>();
        readonly List<Hole> holes = new List<Hole>();

        public DogFall(DogShape shape, DogGait gait, Ground ground)
        {
            (this.shape, this.gait, this.ground) = (shape, gait, ground);
            reader = new FlopReader(shape.spec, shape.rest[Dog.Spine]);
            read = () =>
            {
                Read(laid);
                for (var n = 0; n < N; n++) moved[n] = bones[n] * M4.Back(shape.rest[n]);
            };
        }

        /// True while he is drawn from here and not from his own legs.
        public bool Lying => flop != null;
        public V3 Spot => from;
        public M4[] Drawn => drawn;

        /// The joint that holds each point while he is on his feet. Of the falling body's legs, 0 and 2 are his right ones.
        static int[] Holders()
        {
            var h = new int[FlopSpec.N];
            for (var i = 0; i < 5; i++) (h[i], h[i + 5]) = (Dog.Chest, Dog.Pelvis);
            h[10] = h[11] = h[12] = Dog.Head;
            for (var l = 0; l < 4; l++)
            {
                var side = 1 - l % 2;
                h[FlopSpec.Knee + l] = l < 2 ? Dog.Fore(side, 1) : Dog.Rear(side, 1);
                h[FlopSpec.Paw + l] = l < 2 ? Dog.Fore(side, 2) : Dog.Rear(side, 3);
            }
            (h[21], h[22], h[23]) = (Dog.Tail + 1, Dog.Tail + 2, Dog.Tail + 2);
            return h;
        }
        /// Which points of the loose body carry each joint.
        static int[][] Movers()
        {
            var m = new int[N][];
            m[Dog.Pelvis] = Skin.Hips;
            m[Dog.Spine] = Skin.Spine;
            m[Dog.Chest] = Skin.Chest;
            m[Dog.Neck] = Skin.Neck;
            m[Dog.Head] = m[Dog.Ear] = m[Dog.EyeL] = m[Dog.EyeR] = Skin.Head;
            for (var i = 0; i < 4; i++) m[Dog.Tail + i] = Skin.Tail(Math.Min(2, i));
            for (var side = 0; side < 2; side++)
            {
                var l = 1 - side;
                for (var k = 0; k < 3; k++) m[Dog.Fore(side, k)] = k == 0 ? Skin.Upper(l) : Skin.Lower(l);
                for (var k = 0; k < 4; k++) m[Dog.Rear(side, k)] = k == 0 ? Skin.Upper(l + 2) : Skin.Lower(l + 2);
            }
            return m;
        }

        /// `dogMotion`'s bones as they are now, counted from the spot he fell on.
        void Stand(in DogAt p)
        {
            double x = (p.x - from.x) / shape.size, z = (p.z - from.z) / shape.size;
            var place = M4.Of(new V3(x, floor.At(x, z), z), ground.Slope(p.x, p.z, Reach) * Turn.Round(V3.Up, p.yaw), V3.One);
            for (var n = 0; n < N; n++) standing[n] = place * M4.Of(gait.at[n], gait.turned[n], V3.One);
            standing[Dog.Tail + 3] = standing[Dog.Tail + 2] * M4.Move(shape.rest[Dog.Tail + 3] - shape.rest[Dog.Tail + 2]);
        }
        double[] Points()
        {
            for (var i = 0; i < FlopSpec.N; i++)
            {
                var v = standing[holds[i]] * (shape.spec.rest[i] - shape.rest[holds[i]]);
                // The loose body falls on flat ground; the hill is put back under it when it is drawn.
                v.y -= floor.At(v.x, v.z);
                v.To(points, i * 3);
            }
            return points;
        }
        void Fallen()
        {
            Skin.Lay(flop.p, laid, floor, shape.ends, moves, read, moved);
            Read(laid);
        }
        void Read(double[] p)
        {
            reader.Read(p);
            void On(int n, in M4 by) => bones[n] = by * M4.Move(shape.rest[n]);
            On(Dog.Pelvis, reader.hips);
            On(Dog.Spine, reader.spine);
            On(Dog.Chest, reader.chest);
            On(Dog.Neck, reader.neck);
            On(Dog.Head, reader.head);
            On(Dog.Ear, reader.head);
            On(Dog.EyeL, reader.head);
            On(Dog.EyeR, reader.head);
            for (var l = 0; l < 4; l++)
            {
                var side = 1 - l % 2;
                for (var k = 0; k < (l < 2 ? 3 : 4); k++) On(l < 2 ? Dog.Fore(side, k) : Dog.Rear(side, k), k == 0 ? reader.upper[l] : reader.lower[l]);
            }
            var turn = Turn.Of(reader.hips);
            for (var i = 0; i < 3; i++)
            {
                var a = i == 0 ? 9 : 20 + i;
                var d0 = (shape.rest[Dog.Tail + i + 1] - shape.rest[Dog.Tail + i]).Unit.Turned(turn);
                var v = V3.At(p, a * 3);
                var d1 = (V3.At(p, (i == 0 ? 21 : a + 1) * 3) - v).Unit;
                turn = Turn.Between(d0, d1) * turn;
                bones[Dog.Tail + i] = M4.Of(v, turn, V3.One);
            }
            bones[Dog.Tail + 3] = bones[Dog.Tail + 2];
        }
        /// How each joint was held compared with the loose body, faded out as he goes down.
        void Compare()
        {
            for (var n = 0; n < N; n++) (bones[n].Inverse * standing[n]).Apart(out keptP[n], out keptQ[n]);
        }
        /// `w`: 1 is the pose on his feet, 0 is the loose body.
        void Write(double w, bool shut)
        {
            for (var n = 0; n < N; n++)
            {
                drawn[n] = bones[n] * M4.Of(keptP[n] * w, Turn.Slerp(Turn.None, keptQ[n], w), V3.One);
                if (shut && (n == Dog.EyeL || n == Dog.EyeR)) drawn[n] *= M4.Scale(1, 0.1, 1);
            }
        }
        void Release()
        {
            flop = null;
            rising = double.NaN;
        }
        void Strike(in Hurt e, double share) => flop.Hit(e.part, e.dir, push[(int)e.by] * share, e.by == Blow.Taser);

        /// The joint as it is drawn now, in his own space.
        M4 Now(int n) => Lying ? drawn[n] : M4.Of(gait.at[n], gait.turned[n], new V3(1, n == Dog.EyeL || n == Dog.EyeR ? gait.Open : 1, 1));

        /// The spot on his skin, at rest, nearest to where something hit him. `root`: where the browser has him in the world.
        V3 SkinAt(bool now, in Hurt e, in M4 root)
        {
            var p = now
                ? (root * M4.Scale(shape.size, shape.size, shape.size)).Inverse * e.p
                // Nobody was looking: the side the round came from, more or less.
                : new V3(e.dir.z > 0 ? -0.15 : 0.15, 0.4, e.part == Part.Head ? 0.35 : 0.05);
            var mats = new M4[N];
            if (now) for (var n = 0; n < N; n++) mats[n] = Now(n) * M4.Back(shape.rest[n]);
            var best = double.PositiveInfinity;
            var spot = default(V3);
            for (var i = 0; i < shape.skin.Length; i++)
            {
                var u = shape.skin[i];
                var at = u;
                if (now)
                {
                    at = default;
                    for (var k = i * 4; k < i * 4 + 4; k++) if (shape.weight[k] != 0) at += mats[shape.bone[k]] * u * shape.weight[k];
                }
                var d = V3.Far2(at, p);
                if (d < best) (best, spot) = (d, u);
            }
            return spot;
        }

        /// Which legs he can't use, in the gait's order (left first).
        public int Lame()
        {
            var legs = 0;
            foreach (var (e, _) in hits)
                if (e.part >= Part.Leg0 && !e.dead && !e.body && e.by != Blow.Beanbag && e.by != Blow.Taser) legs |= 1 << ((e.part - Part.Leg0) ^ 1);
            return legs;
        }

        public void Hit(in Hurt e, in M4 root)
        {
            foreach (var (h, _) in hits) if (h.t == e.t && h.p.x == e.p.x && h.p.y == e.p.y && h.p.z == e.p.z) return;
            var share = hits.Count > 0 && hits[hits.Count - 1].e.t == e.t ? 0.15 : 1;
            hits.Add((e, share));
            if (hits.Count > 40) hits.RemoveAt(0);
            var now = Abs(last - e.t) < 0.4;
            if (now && flop != null && double.IsNaN(rising)) Strike(e, share);
            if (!e.Round) return;
            var bleeds = e.part == Part.Head ? 0.055 : e.part == Part.Body ? 0.075 : e.part == Part.Tail ? 0.04 : 0.042;
            holes.Add(new Hole { p = SkinAt(now, e, root), r = bleeds * (e.by == Blow.Gun ? 1 : 1.3), at = e.t });
            if (holes.Count > Holes) holes.RemoveAt(0);
        }

        /// A new call, or he is not there.
        public void Clear()
        {
            hits.Clear();
            holes.Clear();
            if (flop != null) Release();
        }

        /// Before his legs are moved. True: they are not to be moved in this picture.
        public bool Before(double t, bool down, in DogAt p, bool jump)
        {
            if (t < last - 0.01)
            {
                hits.RemoveAll(h => !(h.e.t <= t));
                holes.RemoveAll(h => !(h.at <= t));
            }
            last = t;
            if (jump && flop != null) Release();
            if (!down)
            {
                if (flop != null && double.IsNaN(rising)) rising = t;
                return false;
            }
            if (flop != null && double.IsNaN(rising)) return true;
            if (flop == null)
            {
                // The pose of the picture before; after a jump there is none, so he stands for a moment first.
                if (jump) gait.Step(0.05, Want.Of(Move.Stand));
                from = new V3(p.x, 0, p.z);
                floor = new Floors(ground, p.x, p.z, shape.size);
                Stand(p);
                flop = new Flop(shape.spec, shape.size, 4021, new Meets(ground, from.x, from.z, shape.size));
                flop.Start(Points(), new V3(p.vx, 0, p.vz));
                Fallen();
                Compare();
                fellAt = jump ? -99 : t;
            }
            else fellAt = -99;
            rising = double.NaN;
            var struck = 0;
            foreach (var (e, _) in hits) if (jump || Abs(e.t - t) < 0.3) struck++;
            var skip = struck - 9;
            foreach (var (e, share) in hits) if ((jump || Abs(e.t - t) < 0.3) && skip-- <= 0) Strike(e, share);
            if (struck == 0) flop.Hit(Part.Body, new V3(Cos(p.yaw), 0, -Sin(p.yaw)), 1.6);
            // Seen for the first time already lying there: let him land first.
            if (jump) for (var i = 0; i < 150 && !flop.Asleep; i++) flop.Step(1.0 / 30, 0, 0);
            return true;
        }

        /// After his legs were moved (or not).
        public void After(double t, double dt, in DogAt p, bool shut)
        {
            if (flop == null) return;
            var w = Max(0, 1 - (t - fellAt) / LetGo);
            var up = !double.IsNaN(rising);
            if (up)
            {
                var k = (t - rising) / Rise;
                if (k >= 1) { Release(); return; }
                Stand(p);
                flop.Climb(Points(), 0.04 + 0.96 * k * k);
                w = k * k * (3 - 2 * k);
            }
            flop.Step(Min(0.1, dt), (p.x - from.x) / shape.size, (p.z - from.z) / shape.size, p.up / shape.size);
            Fallen();
            if (up) Compare();
            Write(w, shut);
        }

        /// The holes as they are painted: where, and how far the blood has spread.
        public void Paint(double t, double[] a, int i)
        {
            for (var n = 0; n < Holes; n++, i += 4)
                if (n < holes.Count)
                {
                    var h = holes[n];
                    h.p.To(a, i);
                    a[i + 3] = h.r * (0.3 + 0.7 * Min(1, Max(0, t - h.at) / Spread));
                }
                else (a[i], a[i + 1], a[i + 2], a[i + 3]) = (0, -9, 0, 0.001);
        }
    }
}
