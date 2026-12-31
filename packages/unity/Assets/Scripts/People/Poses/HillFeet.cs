// render/hillFeet.ts
using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// Feet on a slope. `Steps` works out where the feet go as if the ground were as level as it is right under the body,
    /// so sideways or up a steep little hill one shoe hung in the air and the other was in the ground. This comes after it:
    /// each foot goes up or down to its own ground and tilts with it, and the hips come down as far as the lower leg needs.
    /// Where the ground is level nothing is touched. On screen only.
    public sealed class HillFeet
    {
        static readonly double THIGH = SkeletonRules.RIG.thigh;
        static readonly double REACH = (THIGH + Steps.SHIN) * 0.998;
        /// The slope under a shoe is taken from this far each side of its middle (m).
        const double SPAN = 0.12;
        /// The most a foot tilts (radians).
        const double TILT = 0.7;
        /// The most the hips come down for a foot (rig units): standing, and on the move, or a long stride has them squatting.
        const double LOWEST = 0.2;
        const double MOVING = 0.06;
        /// Ground that is further up or down than this for how far away it is (m a metre) is an edge, not a slope.
        const double CLIFF = 1;

        static readonly Vector3 UP = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);
        static readonly Vector3 _n = new Vector3(), _h = new Vector3(), _s = new Vector3(), _x = new Vector3(), _y = new Vector3(), _z = new Vector3();
        static readonly Matrix4 _m = new Matrix4();
        static readonly Quaternion _q = new Quaternion(), _q2 = new Quaternion();

        static double Smooth(double v)
        {
            var x = Math.Max(0, Math.Min(1, v));
            return x * x * (3 - 2 * x);
        }

        sealed class Goal
        {
            public readonly Vector3 at = new Vector3();
            public readonly Quaternion tilt = new Quaternion();
        }

        /// The ankles as `Steps` left them: it goes on from those, not from the tilted ones.
        readonly Quaternion[] level = { new Quaternion(), new Quaternion() };
        readonly Goal[] goal = { new Goal(), new Goal() };
        readonly double[] rise = new double[2];
        bool tilted;
        double drop;
        double last = -9;
        double lx, lz;
        /// 0 standing, 1 on the move.
        double going;

        /// Before the next steps are worked out.
        public void Undo(IReadOnlyList<Quaternion> ankles)
        {
            if (tilted)
                for (var i = 0; i < ankles.Count; i++) ankles[i].Copy(level[i]);
            tilted = false;
        }

        /// They fell, or sit somewhere: nothing is left of the slope.
        public void Reset()
        {
            tilted = false;
            drop = 0;
            last = -9;
        }

        /// After the steps: the root is placed and stands upright, and the legs are set.
        public void Apply(Object3D root, Object3D hips, Leg[] legs, IReadOnlyList<Quaternion> ankles, IReadOnlyList<Steps.Foot> feet, double t)
        {
            var dt = t - last;
            last = t;
            var fresh = dt < 0 || dt > 0.5;
            double rx = root.position.x, ry = root.position.y, rz = root.position.z;
            var speed = fresh || dt == 0 ? 0 : V8.Hypot(rx - lx, rz - lz) / dt;
            going = fresh ? 0 : going + (Smooth(speed / 0.6) - going) * (1 - Math.Exp(-7 * dt));
            (lx, lz) = (rx, rz);
            var here = Hills.Y(rx, rz);
            // On both feet, and on the ground: not on a car, on a step or in the air.
            var on = Smooth(Math.Min(feet[0].hold, feet[1].hold)) * (1 - Smooth((Math.Abs(ry - here) - 0.04) / 0.1));
            var sy = Math.Sin(root.rotation.y);
            var cy = Math.Cos(root.rotation.y);
            var sloped = false;
            for (var i = 0; i < feet.Count; i++)
            {
                var f = feet[i];
                var g = goal[i];
                g.tilt.Identity();
                rise[i] = 0;
                if (on == 0) continue;
                var up = Hills.Y(f.x, f.z) - here;
                var gx = Hills.Y(f.x - SPAN, f.z) - Hills.Y(f.x + SPAN, f.z);
                var gz = Hills.Y(f.x, f.z - SPAN) - Hills.Y(f.x, f.z + SPAN);
                if (up == 0 && gx == 0 && gz == 0) continue;
                var far = V8.Hypot(f.x - rx, f.z - rz);
                var k = on * (1 - Smooth((Math.Abs(up) - CLIFF * far) / 0.1));
                if (k == 0) continue;
                sloped = true;
                // The way up out of the ground, as the root sees it.
                _n.Set(gx * cy - gz * sy, 2 * SPAN, gx * sy + gz * cy).Normalize();
                g.tilt.SetFromUnitVectors(UP, _n);
                var angle = Math.Acos(Math.Min(1, _n.y));
                _q.Copy(g.tilt);
                g.tilt.Identity().Slerp(_q, k * Math.Min(1, TILT / Math.Max(angle, 1e-6)));
                rise[i] = (up * k) / SkeletonRules.BODY_SCALE;
            }
            if (!sloped && (fresh || drop < 1e-4))
            {
                drop = 0;
                return;
            }
            // Where each ankle goes: turned with the slope about the spot it stands on, and up or down with it.
            double need = 0;
            for (var i = 0; i < legs.Length; i++)
            {
                var l = legs[i];
                var f = feet[i];
                var g = goal[i];
                double wx = (f.x - rx) / SkeletonRules.BODY_SCALE, wz = (f.z - rz) / SkeletonRules.BODY_SCALE;
                _s.Set(wx * cy - wz * sy, 0, wx * sy + wz * cy);
                l.hip.UpdateMatrix();
                l.knee.UpdateMatrix();
                g.at.Set(0, -Steps.SHIN, 0).ApplyMatrix4(l.knee.matrix).ApplyMatrix4(l.hip.matrix);
                g.at.ApplyQuaternion(hips.quaternion).Add(hips.position);
                g.at.Sub(_s).ApplyQuaternion(g.tilt).Add(_s);
                g.at.y += rise[i];
                _h.Copy(l.hip.position).ApplyQuaternion(hips.quaternion).Add(hips.position);
                var far = V8.Hypot(g.at.x - _h.x, g.at.z - _h.z);
                need = Math.Max(need, _h.y - g.at.y - Math.Sqrt(Math.Max(0.01, REACH * REACH - far * far)));
            }
            need = Math.Min(LOWEST + (MOVING - LOWEST) * going, need);
            // Down quickly, and slowly up again: or they bob at every step (as in `Steps`).
            if (fresh) drop = need;
            else if (need > drop) drop = Math.Min(need, drop + (2 - 1.4 * going) * dt);
            else drop += (need - drop) * (1 - Math.Exp(-4 * dt));
            hips.position.y -= drop;

            for (var i = 0; i < legs.Length; i++)
            {
                var l = legs[i];
                var g = goal[i];
                var ankle = ankles[i];
                level[i].Copy(ankle);
                _h.Copy(l.hip.position).ApplyQuaternion(hips.quaternion).Add(hips.position);
                // The thigh, and the shoe, as they were.
                _q.Copy(hips.quaternion).Multiply(l.hip.quaternion);
                _x.Copy(X).ApplyQuaternion(_q);
                _q.Multiply(l.knee.quaternion).Multiply(ankle).Premultiply(g.tilt);
                ankle.Copy(_q);
                // The leg reaches for the spot in the plane it was bent in.
                _y.SubVectors(g.at, _h);
                var len = Math.Max(0.08, Math.Min(REACH, _y.Length()));
                _y.Normalize();
                _x.AddScaledVector(_y, -_x.Dot(_y)).Normalize();
                var cosHip = (len * len + THIGH * THIGH - Steps.SHIN * Steps.SHIN) / (2 * len * THIGH);
                var cosKnee = (len * len - THIGH * THIGH - Steps.SHIN * Steps.SHIN) / (2 * THIGH * Steps.SHIN);
                var bend = Math.Acos(Math.Max(-1, Math.Min(1, cosKnee)));
                _y.Negate().ApplyAxisAngle(_x, -Math.Acos(Math.Max(-1, Math.Min(1, cosHip)))); // up the thigh
                _z.CrossVectors(_x, _y);
                _q.SetFromRotationMatrix(_m.MakeBasis(_x, _y, _z));
                l.hip.quaternion.Copy(_q2.Copy(hips.quaternion).Invert().Multiply(_q));
                l.knee.rotation.Set(bend, 0, 0);
                ankle.Premultiply(_q.Multiply(l.knee.quaternion).Invert());
            }
            tilted = true;
        }
    }
}
