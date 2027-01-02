using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// Nobody who bends over a patient has his head in them (Eric's medics, Jan 2: nose in the patient's face while lifting,
    /// strapping in and hanging the drip). Done on the bodies as they are drawn: those lag behind the rules and move on top of them.
    /// He straightens up as far as it takes, and where that is not enough he is drawn a little further off.
    public sealed class HeadRoom
    {
        /// Middle of a head to middle of the next, and to the line down a trunk, with room for a nose (m).
        const double HEADS = 0.68, TRUNK = 0.39;
        /// As far as he straightens up (rad) and is moved (m).
        const double UP = 0.75, OFF = 0.45;

        static readonly Vector3 _h = new Vector3(), _his = new Vector3(), _neck = new Vector3(), _hips = new Vector3(), _p = new Vector3(), _from = new Vector3(), _nose = new Vector3(), _mask = new Vector3(), _to = new Vector3();
        static readonly Quaternion _was = new Quaternion(), _turn = new Quaternion(), _was2 = new Quaternion();
        static readonly Vector3 X = new Vector3(1, 0, 0);

        static Vector3 Head(Bones b, Vector3 to)
        {
            b.neck.UpdateWorldMatrix(true, false);
            return b.neck.LocalToWorld(to.Set(0, Rig.HeadY, 0));
        }

        /// Out from the middle of a head: the tip of a nose, the front of an oxygen mask (m); and the room each of them keeps.
        const double NOSE = 0.3, MASK = 0.26, NOSE_OFF = 0.33, MASK_OFF = 0.34;

        static void In(Vector3 mine, Vector3 his, double apart, ref double deep)
        {
            var d = apart - mine.DistanceTo(his);
            if (d <= deep) return;
            deep = d;
            _from.Copy(his);
        }

        /// How deep his head, nose and all, is in the head (with a mask on it) or trunk measured last; `_from` is the spot it is in.
        static double Deep(Bones b)
        {
            Head(b, _h);
            b.neck.LocalToWorld(_nose.Set(0, Rig.HeadY, NOSE));
            var deep = -9.0;
            In(_h, _his, HEADS, ref deep);
            In(_nose, _his, NOSE_OFF, ref deep);
            In(_h, _mask, MASK_OFF, ref deep);
            for (var i = 0; i <= 4; i++) In(_h, _p.LerpVectors(_neck, _hips, i / 4.0), TRUNK, ref deep);
            return deep;
        }

        /// How far out of a face each arm is turned, in the chest's space.
        sealed class Turned { public readonly Quaternion q = new Quaternion(); }

        /// How deep the hand is in the face measured last (head, nose and mouth); `_from` is the spot on the hand.
        static double InFace(Arm arm)
        {
            arm.hand.UpdateWorldMatrix(true, false);
            var deep = 0.0;
            for (var j = 0; j < 4; j++)
            {
                arm.hand.LocalToWorld(_p.Set(0, -0.065 * j, 0));
                var d = Math.Max(FINGERS - _p.DistanceTo(_his), Math.Max(ON_NOSE - _p.DistanceTo(_tip), ON_NOSE - _p.DistanceTo(_mask)));
                if (d <= deep) continue;
                deep = d;
                _from.Copy(_p);
            }
            return deep;
        }

        /// The same for the medic's own nose, so that the hand does not come up there instead.
        static double InOwn(Bones b, Arm arm)
        {
            b.neck.LocalToWorld(_own.Set(0, Rig.HeadY, NOSE - 0.04));
            var deep = 0.0;
            for (var j = 0; j < 4; j++) deep = Math.Max(deep, ON_NOSE - arm.hand.LocalToWorld(_spot.Set(0, -0.065 * j, 0)).DistanceTo(_own));
            return deep;
        }

        /// No fingers in the patient's face, nor in the other medic's: the arm is turned out of it at the shoulder, down
        /// (the shortest way went over the nose and the eyes), and no faster than an arm moves.
        static void HandsOut(Bones b, Kept k, IReadOnlyList<IPerson> patients, IReadOnlyList<IPerson> crew, double dt, bool cut)
        {
            for (var s = 0; s < 2; s++)
            {
                var (arm, had) = (b.arms[s], k.arms[s].q);
                if (cut) had.Identity();
                _raw.Copy(arm.sh.quaternion);
                // Back to where the pose has it, a little; then out again as far as it takes.
                var left = had.AngleTo(_none);
                _want.Copy(had).Slerp(_none, left > 1e-4 ? Math.Min(1, ARM_BACK * dt / left) : 1);
                arm.sh.quaternion.Copy(_want).Multiply(_raw);
                for (var n = 0; n < 2; n++)
                {
                    var all = n == 0 ? patients : crew;
                    for (var i = 0; i < all.Count; i++)
                    {
                        if (all[i] == null || all[i].Bones == b || !See(b, all[i].Bones)) continue;
                        if (InFace(arm) <= 0.002) continue;
                        arm.sh.LocalToWorld(_from.Set(0, 0, 0));
                        _joint.Copy(_from);
                        _was2.Copy(b.spine.GetWorldQuaternion(_turn)).Invert();
                        _start.Copy(_want);
                        double At(double u)
                        {
                            _want.Copy(_turn.Identity().Slerp(_all, u)).Multiply(_start);
                            arm.sh.quaternion.Copy(_want).Multiply(_raw);
                            return Math.Max(InFace(arm), InOwn(b, arm));
                        }
                        var clear = false;
                        arm.hand.LocalToWorld(_hand.Set(0, -0.13, 0)).Sub(_joint).ApplyQuaternion(_was2).Normalize();
                        // First towards the patient's lap, where the lower strap is, or else down at his own side, or out beside him.
                        for (var way = 0; way < 3 && !clear; way++)
                        {
                            _to.LerpVectors(_neck, _hips, 1.3);
                            if (way == 1) b.hips.LocalToWorld(_to.Set(s == 0 ? 0.3 : -0.3, -0.1, 0.1));
                            if (way == 2) b.hips.LocalToWorld(_to.Set(s == 0 ? 0.7 : -0.7, 0.1, 0.3));
                            _to.Sub(_joint).ApplyQuaternion(_was2).Normalize();
                            _all.SetFromUnitVectors(_hand, _to);
                            double best = 9, far = 1;
                            for (var go = 1; go <= 8; go++)
                            {
                                var deep = At(go / 8.0);
                                if (deep < best) (best, far) = (deep, go / 8.0);
                                if (deep <= 0.002) break;
                            }
                            var near = far - 1 / 8.0;
                            for (var go = 0; go < 4 && best <= 0.002; go++)
                            {
                                var mid = (near + far) / 2;
                                if (At(mid) <= 0.002) far = mid;
                                else near = mid;
                            }
                            if (best <= 0.03) { At(far); clear = true; }
                        }
                        if (clear) continue;
                        // All go through the face itself: then the shortest way out of it.
                        At(0);
                        for (var go = 0; go < 6; go++)
                        {
                            var deep = InFace(arm);
                            if (deep <= 0.002) break;
                            arm.sh.LocalToWorld(_p.Set(0, 0, 0));
                            _way.SubVectors(_hips, _neck).Normalize();
                            _to.SubVectors(_from, _his).Normalize().Add(_way).Normalize().MultiplyScalar(deep * 1.3).Add(_from).Sub(_p).ApplyQuaternion(_was2).Normalize();
                            _from.Sub(_p).ApplyQuaternion(_was2).Normalize();
                            _want.Premultiply(_turn.SetFromUnitVectors(_from, _to));
                            arm.sh.quaternion.Copy(_want).Multiply(_raw);
                        }
                    }
                }
                var step = had.AngleTo(_want);
                if (!cut && step > ARM_RATE * dt) _want.Copy(_turn.Copy(had).Slerp(_want, ARM_RATE * dt / step));
                had.Copy(_want);
                arm.sh.quaternion.Copy(_want).Multiply(_raw);
            }
        }
        const double FINGERS = 0.25, ON_NOSE = 0.16, ARM_RATE = 26, ARM_BACK = 2;
        static readonly Quaternion _raw = new Quaternion(), _want = new Quaternion(), _none = new Quaternion(), _all = new Quaternion(), _start = new Quaternion();
        static readonly Vector3 _way = new Vector3(), _tip = new Vector3(), _hand = new Vector3(), _joint = new Vector3(), _own = new Vector3(), _spot = new Vector3();

        /// How far a medic has straightened up and is drawn off his place, so that he never jerks.
        sealed class Kept { public double lean, x, z, t = -9; public readonly Turned[] arms = { new Turned(), new Turned() }; }
        readonly Dictionary<Bones, Kept> all = new Dictionary<Bones, Kept>();

        /// How fast he gives way (rad/s, m/s), and how fast he comes back after it.
        const double UP_RATE = 6, OFF_RATE = 3.6, DOWN_RATE = 1.2, BACK_RATE = 0.5;

        static double _x, _z;
        static void Put(Bones b, double lean, double x, double z)
        {
            b.spine.quaternion.Copy(_was).Multiply(_turn.SetFromAxisAngle(X, -lean));
            b.root.position.x = _x + x;
            b.root.position.z = _z + z;
        }

        static bool See(Bones b, Bones him)
        {
            if (!him.root.visible) return false;
            him.hips.UpdateWorldMatrix(true, false);
            him.hips.LocalToWorld(_hips.Set(0, 0, 0));
            if (V8.Hypot(b.root.position.x - _hips.x, b.root.position.z - _hips.z) > 2.2) return false;
            Head(him, _his);
            him.neck.LocalToWorld(_neck.Set(0, 0, 0));
            him.neck.LocalToWorld(_mask.Set(0, Rig.HeadY - 0.05, MASK));
            him.neck.LocalToWorld(_tip.Set(0, Rig.HeadY, NOSE - 0.04));
            return true;
        }

        /// Once per picture, when everybody is where the rest wants them. `patients` may have empty places in it.
        public void Keep(Bones b, IReadOnlyList<IPerson> patients, IReadOnlyList<IPerson> crew, double t)
        {
            if (!all.TryGetValue(b, out var k)) all[b] = k = new Kept();
            if (!b.root.visible) { k.t = -9; return; }
            var dt = t - k.t;
            var cut = dt < 0 || dt > 0.2;
            if (cut) k.lean = k.x = k.z = 0;
            k.t = t;
            _was.Copy(b.spine.quaternion);
            (_x, _z) = (b.root.position.x, b.root.position.z);
            // How far he leans by himself: he straightens up, and no further back.
            b.neck.UpdateWorldMatrix(true, false);
            b.neck.LocalToWorld(_p.Set(0, 0, 0));
            b.spine.LocalToWorld(_from.Set(0, 0, 0));
            var most = Math.Min(UP, V8.Atan2(V8.Hypot(_p.x - _from.x, _p.z - _from.z), _p.y - _from.y));
            // Back to how he was, a little; then out of the way again, as far as it takes.
            var was = V8.Hypot(k.x, k.z);
            var left = was > 0 ? Math.Max(0, was - BACK_RATE * (cut ? 0 : dt)) / was : 0;
            double lean = Math.Min(most, Math.Max(0, k.lean - DOWN_RATE * (cut ? 0 : dt))), x = k.x * left, z = k.z * left;
            foreach (var man in patients)
            {
                if (man == null || man.Bones == b || !See(b, man.Bones)) continue;
                Put(b, lean, x, z);
                if (Deep(b) <= 0) continue;
                double lo = lean, hi = most;
                Put(b, hi, x, z);
                if (Deep(b) <= 0)
                    for (var i = 0; i < 6; i++)
                    {
                        var mid = (lo + hi) / 2;
                        Put(b, mid, x, z);
                        if (Deep(b) <= 0) hi = mid;
                        else lo = mid;
                    }
                lean = hi;
                // Sideways it takes a little more than it is deep, since the heads are seldom level.
                for (var i = 0; i < 4; i++)
                {
                    Put(b, lean, x, z);
                    var deep = Deep(b);
                    if (deep <= 0.001) break;
                    b.hips.LocalToWorld(_p.Set(0, 0, 0));
                    double dx = _h.x - _from.x + (_p.x - _from.x) * 0.5, dz = _h.z - _from.z + (_p.z - _from.z) * 0.5;
                    var far = Math.Max(0.02, V8.Hypot(dx, dz));
                    x += dx / far * deep * 1.3;
                    z += dz / far * deep * 1.3;
                }
            }
            var off = V8.Hypot(x, z);
            if (off > OFF) (x, z) = (x * OFF / off, z * OFF / off);
            if (!cut)
            {
                lean = Math.Min(most, Math.Min(lean, k.lean + UP_RATE * dt));
                var step = V8.Hypot(x - k.x, z - k.z);
                var s = step > OFF_RATE * dt ? OFF_RATE * dt / step : 1;
                (x, z) = (k.x + (x - k.x) * s, k.z + (z - k.z) * s);
            }
            (k.lean, k.x, k.z) = (lean, x, z);
            Put(b, lean, x, z);
            HandsOut(b, k, patients, crew, cut ? 0 : dt, cut);
            b.root.UpdateWorldMatrix(true, true);
        }
    }
}
