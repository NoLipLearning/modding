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
