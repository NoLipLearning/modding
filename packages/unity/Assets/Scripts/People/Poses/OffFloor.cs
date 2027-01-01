// From render/offFloor.ts
using System;
using System.Collections.Generic;
using PaidLeave.Three;
using V8 = PaidLeave.Sim.V8;

namespace PaidLeave.People
{
    /// Keeps a drawn body out of the ground. The poses and the falls know where the joints are, not how thick the flesh
    /// round them is or that a hand has fingers. So, last of all: a body whose knee, chest or head is in the floor is
    /// lifted out of it, and a hand or foot that points into the floor bends until it lies on it.
    public static class OffFloor
    {
        /// The thick parts: which joint, how far along it the middle is, and how thick (rig units).
        static readonly (Joint joint, double up, double r)[] Flesh =
        {
            (Joint.KneeL, -0.02, 0.115),
            (Joint.KneeR, -0.02, 0.115),
            // The ankles: getting up or sitting down, a foot was under the floor and its toes couldn't bend out of it.
            (Joint.KneeL, -0.205, 0.07),
            (Joint.KneeR, -0.205, 0.07),
            (Joint.Hips, 0, 0.165),
            (Joint.Spine, 0.25, 0.165),
            (Joint.Neck, 0.3, 0.26),
            (Joint.ElbowL, 0, 0.09),
            (Joint.ElbowR, 0, 0.09),
        };
        /// How far flesh gives where it rests on something (m).
        const double Press = 0.02;
        /// A joint further up than this (m) has nothing near the floor.
        const double Near = 0.42;
        /// Hips further up than this (m) are on two straight legs.
        const double Upright = 0.56;

        /// The outside of a hand (its own space, rig units): open and curled fingers, thumb, edges and back.
        static Vector3[] Hand(int side)
        {
            var all = new[]
            {
                new Vector3(0, -0.37, 0),
                new Vector3(0, -0.3, 0.1),
                new Vector3(-0.08, -0.24, 0.17),
                new Vector3(-0.09, -0.14, 0.04),
                new Vector3(0.05, -0.16, 0),
                new Vector3(0, -0.2, -0.06),
            };
            foreach (var p in all) p.Set(p.x * side, p.y, p.z).MultiplyScalar(Rig.HandSize);
            return all;
        }
        public static readonly IReadOnlyList<Vector3> HAND_POINTS_L = Hand(1), HAND_POINTS_R = Hand(-1);
        /// A shoe, from the ankle: toe, ball and heel, both edges, and the instep.
        public static readonly IReadOnlyList<Vector3> FOOT_POINTS = new[]
        {
            new Vector3(0, -0.08, 0.26),
            new Vector3(0.07, -0.08, 0.18),
            new Vector3(-0.07, -0.08, 0.18),
            new Vector3(0, 0, 0.2),
            new Vector3(0.05, -0.08, -0.08),
            new Vector3(-0.05, -0.08, -0.08),
        };
        /// The end of a shin, all round the ankle: a leg folded under somebody on the floor lies on it.
        public static readonly IReadOnlyList<Vector3> SHIN_POINTS = new[]
        {
            new Vector3(0, -0.21, 0.07),
            new Vector3(0, -0.21, -0.07),
            new Vector3(0.06, -0.21, 0),
            new Vector3(-0.06, -0.21, 0),
        };

        static readonly Vector3 _p = new Vector3();
        static readonly Vector3 _r = new Vector3();
        static readonly Vector3 _low = new Vector3();
        static readonly Vector3 _axis = new Vector3();
        static readonly Quaternion _q = new Quaternion();
        static readonly Quaternion _was = new Quaternion();
        static readonly Quaternion _turn = new Quaternion();
        static readonly Vector3 _s = new Vector3();
        /// The furthest a wrist or an ankle gives (radians).
        const double Most = 1.7;

        /// Lifts the hips until nothing thick is in the floor. The root is placed and the pose is set. False when they are up.
        public static bool LiftOut(Bones piv)
        {
            var hips = piv.hips;
            hips.UpdateWorldMatrix(true, false);
            // Somebody on their feet: nothing but shoes is near the floor, and the steps have those.
            _p.SetFromMatrixPosition(hips.matrixWorld);
            var high = _p.y - Hills.Y(_p.x, _p.z);
            // (Far under it is out of sight on purpose: taken away in the ambulance.)
            if (high > Upright || high < -5) return false;
            hips.UpdateWorldMatrix(false, true);
            var deep = 0.0;
            foreach (var (joint, up, r) in Flesh)
            {
                _p.Set(0, up, 0).ApplyMatrix4(piv[joint].matrixWorld);
                deep = Math.Max(deep, Hills.Y(_p.x, _p.z) + r * Rig.Scale - Press - _p.y);
            }
            if (deep > 0) hips.position.y += deep / Rig.Scale;
            return true;
        }

        /// Turns `q` (how a hand or foot sits on `parent`, hung at `at`) the shortest way that brings `points` out of the
        /// floor.
        public static void BendOut(Object3D parent, Vector3 at, Quaternion q, IReadOnlyList<Vector3> points)
        {
            _r.Copy(at).ApplyMatrix4(parent.matrixWorld);
            double x = _r.x, y = _r.y, z = _r.z;
            var floor = Hills.Y(x, z);
            if (y - floor > Near) return;
            parent.matrixWorld.Decompose(_p, _q, _s);
            double px = _q.x, py = _q.y, pz = _q.z, pw = _q.w;
            _was.Copy(q);
            for (var round = 0; round < 8; round++)
            {
                var deep = 0.004;
                _turn.Set(px, py, pz, pw).Multiply(q);
                for (var i = 0; i < points.Count; i++)
                {
                    _p.Copy(points[i]).MultiplyScalar(Rig.Scale).ApplyQuaternion(_turn);
                    var d = Hills.Y(x + _p.x, z + _p.z) - Press / 2 - (y + _p.y);
                    if (d > deep)
                    {
                        deep = d;
                        _low.Copy(_p);
                    }
                }
                if (deep <= 0.004) return;
                // Straight down there is no nearest way: the fingers (and toes) go forwards.
                _axis.Set(0, 0, 0.03).ApplyQuaternion(_turn);
                _low.x += _axis.x;
                _low.z += _axis.z;
                var flat = V8.Hypot(_low.x, _low.z);
                if (flat < 1e-4) return;
                _axis.Set(-_low.z / flat, 0, _low.x / flat);
                var by = Math.Min(0.45, (deep + 0.004) / Math.Max(0.06, flat));
                _turn.Premultiply(_q.SetFromAxisAngle(_axis, by));
                q.Copy(_q.Set(px, py, pz, pw).Invert().Multiply(_turn));
                var far = q.AngleTo(_was);
                if (far > Most)
                {
                    q.Copy(_q.Copy(_was).Slerp(q, Most / far));
                    return;
                }
            }
        }

        /// How a limp hand hangs on its arm: turned about its own length, then folded towards the palm (or the back of the hand, below 0).
        public sealed class Hang { public double turn, fold; public int way; public bool pushed; public readonly Vector3 at = new Vector3(), v = new Vector3(); }
        /// The furthest a hand folds at the wrist, either way (radians), and how fast a limp one turns or folds (radians a second).
        const double Fold = 1.3, Flop = 26;
        /// The same for the hand of somebody who has hold of himself.
        const double Firm = 14;
        static readonly Vector3 _down = new Vector3(0, -1, 0), _long = new Vector3(0, 1, 0), _across = new Vector3(0, 0, 1);
        static readonly Vector3 _dir = new Vector3();
        static readonly Quaternion _swing = new Quaternion();

        /// A wrist folds towards the palm or the back of the hand, never sideways over the thumb: for that the whole forearm
        /// turns first. So a hand that was bent out of the floor or a wall keeps pointing where it points, but is turned about
        /// its own length until it gets there by folding. `side`: 0 left, 1 right. `way`: 1 folded towards the palm, -1 the
        /// other way, 0 not yet known; kept, so that it doesn't flip back and forth half way.
        static (double turn, double fold) Wrist(Quaternion q, int side, ref int way)
        {
            _dir.Copy(_down).ApplyQuaternion(q);
            var far = Math.Acos(Math.Max(-1, Math.Min(1, -_dir.y)));
            double x = _dir.x, z = _dir.z, flat = V8.Hypot(x, z);
            // The left palm looks along -x, the right one along x.
            var palm = side == 0 ? -1 : 1;
            var (turn, fold) = (0.0, 0.0);
            if (far < 0.02 || flat < 1e-4) way = 0;
            else
            {
                var towards = x * palm / flat;
                if (way == 0 || towards * way < -0.35) way = towards >= 0 ? 1 : -1;
                var u = way * palm;
                var k = Math.Min(1, far / 0.5);
                turn = Math.Atan2(-u * z, u * x) * k * k * (3 - 2 * k);
                fold = way * Math.Min(Fold, far);
            }
            Lay(q, side, turn, fold);
            return (turn, fold);
        }
        internal static void Lay(Quaternion q, int side, double turn, double fold) =>
            q.SetFromAxisAngle(_long, turn).Multiply(_swing.SetFromAxisAngle(_across, side == 0 ? -fold : fold));

        /// The furthest a limp hand hangs towards its palm in the air, and how far the forearm turns for it (radians). Slower than one that is pushed.
        const double Slack = 0.38, Round = 1.5, Swings = 7;
        /// What counts as pushed (radians), and how far back a hand is pushed at most.
        const double Pushed = 0.03, Back = 1.15;
        static readonly Quaternion _free = new Quaternion();

        /// A limp hand, start to end. In the air it hangs nearly straight and a little towards the palm, down and behind the arm as that flies
        /// (`k`: how much). Only what is in its way, `near` or the floor, bends it further or back, and then as a wrist can.
        /// `was`: how it was drawn `dt` seconds ago; it gets no further than a hand flops in that time.
        public static void LimpHand(Object3D parent, Vector3 at, Quaternion q, int side, double k, IReadOnlyList<Solid> near, Hang was, double dt)
        {
            var points = side == 0 ? HAND_POINTS_L : HAND_POINTS_R;
            var soon = dt > 0 && dt < 0.1;
            var (turn, fold) = Trail(parent, at, side, was, soon ? dt : 0);
            (turn, fold) = (turn * k, fold * k);
            Lay(q, side, turn, fold);
            _free.Copy(q);
            BendClear(parent, at, q, points, near);
            BendOut(parent, at, q, points);
            var pushed = q.AngleTo(_free) > Pushed;
            if (!pushed) { q.Copy(_free); was.way = 0; }
            // Turned about its length it may touch somewhere else: a few times round, and it lies.
            for (var i = 0; pushed && i < 4; i++)
            {
                if (i > 0) BendOut(parent, at, q, points);
                (turn, fold) = Wrist(q, side, ref was.way);
                if (fold < -Back) Lay(q, side, turn, fold = -Back);
            }
            if (soon)
            {
                var far = (pushed ? Flop : Swings) * dt;
                // Bent back by the floor it straightens as fast as it was bent.
                var let = was.fold < 0 ? Flop * dt : far;
                double Near(double to, double from, double most) => from + Math.Max(-most, Math.Min(most, to - from));
                (turn, fold) = (Near(turn, was.turn, far), Near(fold, was.fold, let));
                Lay(q, side, turn, fold);
            }
            (was.turn, was.fold, was.pushed) = (turn, fold, pushed);
        }

        /// The hand of somebody who poses, held as `q` says: out of the floor as a wrist can, never sideways over the thumb. Kept in `was` too, so that a
        /// body that goes limp starts from there.
        public static void FirmHand(Object3D parent, Vector3 at, Quaternion q, int side, Hang was, double dt)
        {
            var points = side == 0 ? HAND_POINTS_L : HAND_POINTS_R;
            _free.Copy(q);
            BendOut(parent, at, q, points);
            var pushed = q.AngleTo(_free) > Pushed;
            var soon = dt > 0 && dt < 0.1;
            // Which way it folds already is the way it goes on folding: nobody leans on the back of his hand.
            if (!pushed) { q.Copy(_free); was.way = 0; }
            else if (was.way == 0) was.way = -1;
            for (var i = 0; pushed && i < 4; i++)
            {
                if (i > 0) BendOut(parent, at, q, points);
                var (turn, fold) = Wrist(q, side, ref was.way);
                if (fold < -Back) Lay(q, side, turn, -Back);
            }
            // As `LimpHand` counts: about its own length, then the fold.
            var thumb = _axis.Set(0, 0, 1).ApplyQuaternion(q);
            var to = Math.Atan2(thumb.x, thumb.z);
            var bend = Math.Acos(Math.Max(-1, Math.Min(1, -_dir.Copy(_down).ApplyQuaternion(q).y))) * (_axis.Set(side == 0 ? -1 : 1, 0, 0).ApplyQuaternion(q).y < 0 ? -1 : 1);
            // To the floor and off it again it goes as fast as a hand does, not at once.
            if (soon && (pushed || was.pushed))
            {
                double far = Firm * dt, off = Math.IEEERemainder(to - was.turn, 2 * Math.PI);
                was.pushed = pushed || Math.Abs(off) > far || Math.Abs(bend - was.fold) > far;
                (to, bend) = (was.turn + Math.Max(-far, Math.Min(far, off)), was.fold + Math.Max(-far, Math.Min(far, bend - was.fold)));
                Lay(q, side, to, bend);
            }
            else was.pushed = pushed;
            (was.turn, was.fold) = (to, bend);
            was.at.Copy(at).ApplyMatrix4(parent.matrixWorld);
            was.v.Set(0, 0, 0);
        }

        /// Where a limp hand hangs with nothing in its way: down, and behind the way the wrist goes. Turned so that it gets there by its palm.
        static (double turn, double fold) Trail(Object3D parent, Vector3 at, int side, Hang was, double dt)
        {
            _r.Copy(at).ApplyMatrix4(parent.matrixWorld);
            if (dt > 0) was.v.Lerp(_dir.Copy(_r).Sub(was.at).MultiplyScalar(1 / dt), 0.3);
            else was.v.Set(0, 0, 0);
            was.at.Copy(_r);
            parent.matrixWorld.Decompose(_p, _q, _s);
            _dir.Copy(was.v).MultiplyScalar(-0.2).Add(_down).Normalize().ApplyQuaternion(_q.Invert());
            double x = _dir.x, z = _dir.z, flat = V8.Hypot(x, z);
            if (flat < 1e-3) return (0, 0);
            var palm = side == 0 ? -1 : 1;
            var to = Math.Atan2(-palm * z, palm * x);
            // Straight over its back both ways round are as far: it stays on the side it was.
            if (Math.Abs(to) > 2.5 && Math.Abs(was.turn) > 0.3) to = Math.Abs(to) * Math.Sign(was.turn);
            var turn = Math.Max(-Round, Math.Min(Round, to));
            var u = Math.Min(1, flat / 0.6);
            return (turn * u * u * (3 - 2 * u), Slack * flat * Math.Max(0, Math.Cos(to - turn)));
        }

        /// How far a hand or foot of the fallen may sink into a cushion or a mattress (m).
        const double Soft = 0.02;
        static readonly Vector3 _out = new Vector3();
        static readonly Vector3 _mid = new Vector3();
        /// Where the arm or leg comes from: a hand goes back out of the side it came in by.
        static readonly Vector3 _elbow = new Vector3();

        /// The same for furniture, walls and cars: a hand or a foot of somebody who fell beside one bends until it is out
        /// of it. The fall itself only knows where the wrist is, not where the fingers go.
        public static void BendClear(Object3D parent, Vector3 at, Quaternion q, IReadOnlyList<Vector3> points, IReadOnlyList<Solid> near)
        {
            if (near.Count == 0) return;
            _mid.Copy(at).ApplyMatrix4(parent.matrixWorld);
            _elbow.SetFromMatrixPosition(parent.matrixWorld);
            parent.matrixWorld.Decompose(_p, _q, _s);
            double px = _q.x, py = _q.y, pz = _q.z, pw = _q.w;
            _was.Copy(q);
            for (var round = 0; round < 10; round++)
            {
                var deep = Soft;
                _turn.Set(px, py, pz, pw).Multiply(q);
                for (var i = 0; i < points.Count; i++)
                {
                    _p.Copy(points[i]).MultiplyScalar(Rig.Scale).ApplyQuaternion(_turn);
                    var d = OffWalls.DeepIn(near, _r.Copy(_mid).Add(_p), _elbow, 0, _axis);
                    if (d <= deep) continue;
                    deep = d;
                    _low.Copy(_p);
                    _out.Copy(_axis);
                }
                if (deep <= Soft) return;
                // About the axis that takes the deepest spot straight out.
                _axis.CrossVectors(_low, _out);
                var arm = _axis.Length();
                // Pointing straight in there is no nearest way: over the back of the hand, or the toes up.
                if (arm < 0.03) _axis.Set(1, 0, 0).ApplyQuaternion(_turn);
                _axis.Normalize();
                var by = Math.Min(0.4, (deep - Soft + 0.004) / Math.Max(0.05, arm));
                _turn.Premultiply(_q.SetFromAxisAngle(_axis, by));
                q.Copy(_q.Set(px, py, pz, pw).Invert().Multiply(_turn));
                var far = q.AngleTo(_was);
                if (far > Most)
                {
                    q.Copy(_q.Copy(_was).Slerp(q, Most / far));
                    return;
                }
            }
        }

        const double Loll = 1.2;
        const double Tips = -0.55;
        const double Tipping = 0.12;
        static readonly Vector3 _up = new Vector3();

        /// Flat on their back, the head of somebody with a bun or a fire helmet rolls over to one side: it lies on its round
        /// side there, and not on the bun. `Loll`: how far it is turned (radians). `Tips` is where it goes from the one side
        /// to the other, away from where bodies come to rest, so that none of them lies in between.
        public static void LollOver(Object3D neck)
        {
            neck.UpdateWorldMatrix(true, false);
            // Which way is up, for the head.
            _up.Set(0, 1, 0).ApplyQuaternion(neck.GetWorldQuaternion(_q).Invert());
            var flat = V8.Hypot(_up.x, _up.z);
            var u = Math.Min(1, Math.Max(0, (flat - 0.5) / 0.35));
            var round = Math.Atan2(_up.x, _up.z);
            if (u == 0 || Math.Abs(round) >= Loll) return;
            var k = Math.Min(1, Math.Max(-1, (round - Tips) / Tipping));
            neck.quaternion.Multiply(_q.SetFromAxisAngle(_axis.Set(0, 1, 0), -(Loll * k - round) * u * u * (3 - 2 * u)));
        }
    }
}
