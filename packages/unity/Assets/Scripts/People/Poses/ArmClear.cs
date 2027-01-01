// From render/armClear.ts (and `chunkOf` of render/sculpt/body.ts, as far as arms need it)
using System;
using System.Collections.Generic;
using PaidLeave.Sculpting;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// What one arm was turned by last time: the shoulder's extra turn and the elbow's.
    public sealed class ArmAway
    {
        public readonly Quaternion turn = new Quaternion();
        public double bend;
    }
    /// What each arm was turned by last time, left and right.
    public sealed class ArmsAway
    {
        public double t = -1;
        public readonly ArmAway[] arms = { new ArmAway(), new ArmAway() };
    }

    /// Keeps people's hands out of their own heads, and out of walls and cars. The arm poses were made for a smaller head,
    /// and gestures, leaning and head turns pile on top of each other. After the pose is set, each arm that is too deep in
    /// the head or the chest is moved out along the shortest way until it rests on the surface: a face can still be
    /// touched, held or hidden in the hands, but not entered.
    public static class ArmClear
    {
        /// How deep a spot (in the chest's space) is in a wall, a counter or a car, and in `out` the way out.
        public delegate double Walls(Vector3 p, Object3D shoulder, double r, Vector3 @out);

        /// Points along the hand and forearm (their own joint's space), how fat the arm is there.
        static readonly (double y, double r)[] Hand =
        {
            (-0.05 * Rig.HandSize, 0.075 * Rig.HandSize),
            (-0.13 * Rig.HandSize, 0.095 * Rig.HandSize),
            (-0.21 * Rig.HandSize, 0.075 * Rig.HandSize),
        };
        static readonly (double y, double r)[] Fore =
        {
            (-0.07, 0.065),
            (-0.14, 0.065),
        };
        /// How far an arm may sink into the head and into the chest.
        const double SinkNeck = 0.025, SinkSpine = 0.045;
        /// A palm may lie flat on a wall or a counter: only this much of its thickness is kept out.
        const double WallR = 0.5;
        /// How fast an arm goes over to its way round the head (per second): eased, or a small turn of the head flicks a hand.
        const double Rate = 13;
        /// How fast it comes back once there is nothing in the way (per second), and the most it may turn (radians a second).
        const double Back = 5;
        const double Fastest = 7;
        /// Enough to settle an arm caught between the chin and the chest.
        const int Rounds = 10;
        const double Eps = 0.004;

        static readonly Matrix4 _m = new Matrix4();
        static readonly Vector3 _p = new Vector3();
        static readonly Vector3 _n = new Vector3();
        static readonly Vector3 _push = new Vector3();
        static readonly Vector3 _hand = new Vector3();
        static readonly Vector3 _want = new Vector3();
        static readonly Vector3 _a = new Vector3();
        static readonly Quaternion _q = new Quaternion();

        /// A body is at least this share as far away as the box it was made in (0.4 for a crop top of hair).
        public const double Away = 0.3;

        static readonly Segment neckShape = Segment.Named("neck"), spineShape = Segment.Named("spine");
        static readonly Anatomy body = new Anatomy();
        /// The caricatures' trunks against the everyday one, in `BigKind`'s order (`SHAPES` in bigHead.ts), and their heads.
        static readonly double[] bigTrunk = { 1, 1.12, 1.08, 0.8, 1.12, 0.84, 0.9 };
        const double BigHeadK = 1.3;
        internal static (double w, double h) ChunkOf(bool neck, BigKind big)
        {
            double w = neck ? 2 : 1.36, h = neck ? 2 : 0.9;
            if (big == BigKind.none) return (w, h);
            var k = neck ? BigHeadK : bigTrunk[(int)big];
            return neck ? (w * k, h * k) : (w * k, h);
        }

        /// How much deeper than it may sink a ball at `p` (in the part's own space) is in it, and the way out in `_n`. Rig units.
        /// At most `enough`: 0, and nothing in `_n`. Every arm asks about 15 times in a picture, and mostly nothing is near.
        static double DepthIn(bool neck, Vector3 p, double r, Variant v, double enough)
        {
            var seg = neck ? neckShape : spineShape;
            var (w, h) = ChunkOf(neck, v.big);
            var least = Math.Min(w, h);
            if (v.big == BigKind.none)
            {
                var box = seg.box;
                double x = p.x / w, y = p.y / h, z = p.z / w;
                var outside = Math.Max(Math.Max(box[0] - x, x - box[1]), Math.Max(box[2] - y, y - box[3]));
                outside = Math.Max(outside, Math.Max(box[4] - z, z - box[5]));
                if (outside * Away * least > r) return 0;
            }
            double At(double x, double y, double z) => body.Sample(seg, x / w, y / h, z / w, v) * least;
            var d = At(p.x, p.y, p.z);
            var deep = r - d - (neck ? SinkNeck : SinkSpine) / Rig.Scale;
            if (deep <= enough) return 0;
            _n.Set(At(p.x + Eps, p.y, p.z) - d, At(p.x, p.y + Eps, p.z) - d, At(p.x, p.y, p.z + Eps) - d);
            if (_n.LengthSq() < 1e-12) _n.Set(0, 0, 1);
            _n.Normalize();
            return deep;
        }

        static readonly Quaternion _raw = new Quaternion();
        static readonly Quaternion _best = new Quaternion();

        /// (`hurry`: somebody stands close by, who moves too.) Moves the arms (their shoulder and elbow joints) out of the head and chest. `props` are points on what
        /// the right hand holds, in the hand's space. Everything is worked out in the chest's space.
        public static void ClearArms(Bones piv, Variant v, IReadOnlyList<Vector3> props, ArmsAway was, double t, Walls wall = null, bool hurry = false)
        {
            var dt = t - was.t;
            was.t = t;
            // The first picture, or a jump in the replay: straight there.
            var k = dt < 0 || dt > 0.5 ? 1 : 1 - Math.Exp(-(hurry ? 2 : 1) * Rate * dt);
            piv.neck.UpdateMatrix();
            var intoHead = _m.Copy(piv.neck.matrix).Invert();
            for (var s = 0; s < 2; s++)
            {
                var arm = piv.arms[s];
                Object3D sh = arm.sh, el = arm.el, hand = arm.hand;
                var upper = -el.position.y;
                var fore = -hand.position.y;
                _raw.Copy(sh.quaternion);
                var rawBend = el.rotation.x;
                var own = was.arms[s];
                // Start from last time's way round, so an arm stays on the side of the head it went to.
                var keep = k == 1 ? 0 : Math.Exp(-Back * dt);
                sh.quaternion.Premultiply(_q.Identity().Slerp(own.turn, keep));
                el.rotation.x = Math.Min(0, rawBend + own.bend * keep);
                var least = double.PositiveInfinity;
                var bestBend = 0.0;
                for (var round = 0; round <= Rounds; round++)
                {
                    sh.UpdateMatrix();
                    el.UpdateMatrix();
                    hand.UpdateMatrix();
                    var worst = 0.002;
                    var lever = 1.0;
                    void Test(bool onHand, Vector3 local, double r)
                    {
                        var far = (onHand ? fore : 0) + Math.Max(0.03, -local.y);
                        if (onHand) local.ApplyMatrix4(hand.matrix);
                        local.ApplyMatrix4(el.matrix).ApplyMatrix4(sh.matrix);
                        for (var part = 0; part < 2; part++)
                        {
                            var neck = part == 0;
                            _a.Copy(local);
                            if (neck) _a.ApplyMatrix4(intoHead);
                            var deep = DepthIn(neck, _a, r, v, worst);
                            if (deep <= worst) continue;
                            worst = deep;
                            lever = far;
                            _hand.Copy(local).Sub(sh.position);
                            if (neck) _n.TransformDirection(piv.neck.matrix);
                            _push.Copy(_n);
                        }
                        var d = wall != null ? wall(_a.Copy(local), sh, r * WallR, _n) : 0;
                        if (d <= worst) return;
                        worst = d;
                        lever = far;
                        _hand.Copy(local).Sub(sh.position);
                        _push.Copy(_n);
                    }
                    foreach (var (y, r) in Hand) Test(true, _p.Set(0, y, 0.01), r);
                    if (wall != null) Test(true, _p.Set(0, -0.36 * Rig.HandSize, 0.02), 0.03);
                    foreach (var (y, r) in Fore) Test(false, _p.Set(0, y, 0), r);
                    if (s == 1)
                        for (var i = 0; i < props.Count; i++) Test(true, _p.Copy(props[i]), 0.01);
                    // Rounds can chase each other and throw the arm: the shallowest one counts, less a little for how far it went.
                    var cost = worst + 0.03 * sh.quaternion.AngleTo(_raw);
                    if (cost < least)
                    {
                        least = cost;
                        _best.Copy(sh.quaternion);
                        bestBend = el.rotation.x;
                    }
                    if (worst <= 0.002 || round == Rounds) break;
                    // The spot that is too deep goes out by as much: the elbow opens or closes, the shoulder turns.
                    _want.Copy(_hand).AddScaledVector(_push, Math.Min(0.12, worst));
                    var reach = Math.Max(Math.Abs(upper - lever) + 0.02, Math.Min(upper + lever - 0.002, _want.Length()));
                    var bend = Math.Acos(Math.Max(-1, Math.Min(1, (reach * reach - upper * upper - lever * lever) / (2 * upper * lever))));
                    el.rotation.x = -bend;
                    el.UpdateMatrix();
                    _hand.Set(0, -lever, 0).ApplyMatrix4(el.matrix).ApplyQuaternion(sh.quaternion).Normalize();
                    sh.quaternion.Premultiply(_q.SetFromUnitVectors(_hand, _want.Normalize()));
                }
                sh.quaternion.Copy(_best);
                el.rotation.x = bestBend;
                _q.Copy(sh.quaternion).Multiply(_raw.Invert());
                var most = k == 1 ? double.PositiveInfinity : (hurry ? 2 : 1) * Fastest * dt;
                var turn = own.turn.AngleTo(_q);
                own.turn.Slerp(_q, turn > 1e-6 ? Math.Min(k, most / turn) : 1);
                own.bend += Math.Max(-most, Math.Min(most, (el.rotation.x - rawBend - own.bend) * k));
                sh.quaternion.Copy(_raw.Invert()).Premultiply(own.turn);
                el.rotation.x = rawBend + own.bend;
            }
        }
    }
}
