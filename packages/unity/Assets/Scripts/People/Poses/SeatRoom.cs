// Not from the browser: there the arms of whoever sat in a car went through its door, its steering wheel and its dashboard.
using System;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// Whoever sits in a car keeps their arms in the room a front seat has: inside the door, this side of the steering wheel, the dashboard and
    /// the windscreen, under the roof. Hands that are on the wheel stay on its rim however the body turns to the window.
    /// Every car has its front seats, wheel and dash in the same places. Only for the eye: the rules never see it.
    public sealed class SeatRoom
    {
        /// Which seat: behind the wheel, beside the driver, or not known (then a door is assumed on both sides, and no wheel).
        public enum Seat { Any, Driver, Beside }

        /// Metres from the seat's middle on the car's floor: x towards the driver's door, y up, z ahead.
        const double DoorIn = 0.415, DashZ = 0.505, DashTop = 1.07, RadioZ = 0.32, RadioX = -0.262, RadioTop = 1.13, Top = 1.38;
        static readonly Vector3 Wheel = new Vector3(0, 0.89, 0.31);
        const double Tilt = 0.42, Rim = 0.17;
        /// How thick a forearm and a hand are, and how far the fingers reach from the wrist.
        const double Thick = 0.045, Fingers = 0.15;
        /// Where the wrists are with the rim in both fists, and how the hands lie there (left; the right one mirrors it). Worked out once from
        /// the pose the rules have for it, on a body that sits up straight.
        Vector3[] wrists;
        Quaternion[] lies;

        readonly double[] hold = new double[2];
        double last = -9;
        /// Which hands have the wheel in them now.
        public (bool, bool) On => (hold[0] > 0.6, hold[1] > 0.6);

        static readonly Vector3 _s = new Vector3(), _e = new Vector3(), _w = new Vector3(), _p = new Vector3(), _n = new Vector3(), _tip = new Vector3(), _push = new Vector3(), _way = new Vector3(), _pole = new Vector3(), _a = new Vector3();
        static readonly Matrix4 _room = new Matrix4(), _back = new Matrix4();
        static readonly Quaternion _q = new Quaternion(), _yaw = new Quaternion(), _r = new Quaternion();

        /// Learns where the hands are on the wheel: the arms have that pose now and the body sits up straight.
        void Learn(Bones b)
        {
            (wrists, lies) = (new Vector3[2], new Quaternion[2]);
            for (var i = 0; i < 2; i++)
            {
                wrists[i] = b.arms[i].hand.GetWorldPosition(new Vector3()).ApplyMatrix4(_back);
                // Let down under the roof or not.
                wrists[i].y -= b.root.position.y - _room.elements[13];
                b.arms[i].el.GetWorldQuaternion(_q);
                lies[i] = _yaw.Clone().Invert().Multiply(_q).Multiply(Items.Grips.WHEEL_WRISTS[i]);
            }
        }

        /// After the pose and after the roof. `floor`: how high the car's floor is, `ahead`: the way the car points.
        public void Keep(Bones b, double t, double floor, double ahead, Seat seat, Func<int, bool> atWheel)
        {
            var dt = t - last;
            last = t;
            var cut = dt < 0 || dt > 0.5;
            _yaw.SetFromAxisAngle(_a.Set(0, 1, 0), ahead);
            _room.Compose(_p.Set(b.root.position.x, floor, b.root.position.z), _yaw, _n.Set(1, 1, 1));
            _back.Copy(_room).Invert();
            b.root.UpdateWorldMatrix(true, true);
            if (wrists == null && seat == Seat.Driver) LearnStraight(b);
            for (var i = 0; i < 2; i++)
            {
                var arm = b.arms[i];
                // Cuffed behind the back: there is nothing in front of them.
                if (arm.sh.rotation.x > 0.5) { hold[i] = 0; continue; }
                var want = seat == Seat.Driver && atWheel(i) ? 1 : 0;
                hold[i] = cut ? want : hold[i] + Math.Max(-dt / 0.18, Math.Min(dt / 0.18, want - hold[i]));
                var k = hold[i] * hold[i] * (3 - 2 * hold[i]);
                arm.sh.GetWorldPosition(_s).ApplyMatrix4(_back);
                arm.el.GetWorldPosition(_e).ApplyMatrix4(_back);
                arm.hand.GetWorldPosition(_w).ApplyMatrix4(_back);
                arm.hand.GetWorldQuaternion(_q);
                _tip.Set(0, -Fingers, 0).ApplyQuaternion(_q).ApplyQuaternion(_r.Copy(_yaw).Invert());
                var moved = false;
                if (k > 0)
                {
                    _w.Lerp(wrists[i], k);
                    moved = true;
                }
                if (k < 1)
                    for (var n = 0; n < 4; n++)
                    {
                        _push.Set(0, 0, 0);
                        Out(_w, seat, 1);
                        Out(_p.Copy(_w).AddScaledVector(_tip, 0.5), seat, 1);
                        Out(_p.Copy(_w).Add(_tip), seat, 0.6);
                        Out(_p.Copy(_w).Lerp(_e, 0.45), seat, 1);
                        if (_push.LengthSq() < 1e-6) break;
                        _w.AddScaledVector(_push, 1 - k);
                        moved = true;
                    }
                if (!moved && Math.Abs(_e.x) < DoorIn - Thick) continue;
                Bend(b, i, seat);
                if (k > 0)
                {
                    arm.el.GetWorldQuaternion(_q).Invert();
                    _q.Multiply(_yaw).Multiply(lies[i]);
                    arm.hand.quaternion.Slerp(_q, k);
                }
            }
        }

        /// Puts the body up straight for a moment and looks where the hands are then.
        void LearnStraight(Bones b)
        {
            var joints = new[] { b.hips, b.spine, b.arms[0].sh, b.arms[0].el, b.arms[1].sh, b.arms[1].el };
            var was = new Quaternion[joints.Length];
            for (var i = 0; i < joints.Length; i++) was[i] = joints[i].quaternion.Clone();
            var at = b.hips.position.Clone();
            var pose = Sim.SkeletonRules.POSES["sit"];
            b.hips.position.Set(0, Rig.HipHeight(pose[PoseKey.HipsY]), 0);
            b.hips.rotation.Set(pose[PoseKey.HipsX], 0, 0);
            b.spine.rotation.Set(pose[PoseKey.SpineX], pose[PoseKey.SpineY], 0);
            for (var i = 0; i < 2; i++)
            {
                var j = i == 0 ? PoseKey.ShLx : PoseKey.ShRx;
                b.arms[i].sh.rotation.Set(pose[j], 0, pose[j + 1]);
                b.arms[i].el.rotation.Set(pose[j + 2], 0, 0);
            }
            var turned = b.root.quaternion.Clone();
            b.root.quaternion.Copy(_yaw);
            b.root.UpdateWorldMatrix(true, true);
            Learn(b);
            b.root.quaternion.Copy(turned);
            b.hips.position.Copy(at);
            for (var i = 0; i < joints.Length; i++) joints[i].quaternion.Copy(was[i]);
            b.root.UpdateWorldMatrix(true, true);
        }

        /// How far a point of the arm has to move to be clear of the car, added to `_push` where that is further than anything before.
        static void Out(Vector3 p, Seat seat, double much)
        {
            double x = 0, y = 0, z = 0;
            if (p.x > DoorIn - Thick && seat != Seat.Beside) x = DoorIn - Thick - p.x;
            if (p.x < -(DoorIn - Thick) && seat != Seat.Driver) x = -(DoorIn - Thick) - p.x;
            if (p.y > Top - Thick) y = Top - Thick - p.y;
            // The windscreen leans back from above the dash to the roof.
            var wall = p.y > DashTop ? 0.72 - (p.y - DashTop) * 0.75 : DashZ;
            var radio = (seat == Seat.Beside ? -p.x : p.x) < RadioX && p.y < RadioTop;
            if (radio) wall = Math.Min(wall, RadioZ);
            if (p.z > wall - Thick)
            {
                // Just over the top of it a hand goes up instead of back.
                if (p.y > DashTop - 0.06 && p.y < DashTop + Thick && !radio) y = DashTop + Thick - p.y;
                else z = wall - Thick - p.z;
            }
            if (seat == Seat.Driver)
            {
                // The wheel leans towards the lap: `n` points from it to the driver.
                _n.Set(0, Math.Sin(Tilt), -Math.Cos(Tilt));
                _way.Copy(p).Sub(Wheel);
                var off = _way.Dot(_n);
                var wide = Math.Sqrt(Math.Max(0, _way.LengthSq() - off * off));
                // Full size over the rim, then it lets go of it bit by bit, or the hand would jump.
                var least = Thick + 0.02 - Math.Max(0, wide - Rim - 0.02) * 2.5;
                if (off < least && off > -0.3)
                {
                    var go = least - off;
                    (y, z) = (y + _n.y * go, Math.Min(z, _n.z * go));
                }
            }
            x *= much; y *= much; z *= much;
            if (Math.Abs(x) > Math.Abs(_push.x)) _push.x = x;
            if (Math.Abs(y) > Math.Abs(_push.y)) _push.y = y;
            if (Math.Abs(z) > Math.Abs(_push.z)) _push.z = z;
        }

        /// The arm bent so that its wrist is at `_w`, its elbow down and out as far as the door lets it.
        static void Bend(Bones b, int i, Seat seat)
        {
            const double Up = Rig.UpperArm * Rig.Scale, Fore = Rig.ForeArm * Rig.Scale;
            _way.Copy(_w).Sub(_s);
            var d = Math.Min(Up + Fore - 0.004, Math.Max(0.12, _way.Length()));
            _way.Normalize();
            var along = (Up * Up - Fore * Fore + d * d) / (2 * d);
            var high = Math.Sqrt(Math.Max(0, Up * Up - along * along));
            // The elbow stays where it was as far as that goes, and comes in when it would be in the door.
            _pole.Copy(_e).Sub(_s);
            var side = i == 0 ? 1 : -1;
            for (var n = 0; n < 6; n++)
            {
                _a.Copy(_pole).AddScaledVector(_way, -_pole.Dot(_way));
                if (_a.LengthSq() < 1e-5) { _a.Set(side * 0.4, -1, -0.2); _a.AddScaledVector(_way, -_a.Dot(_way)); }
                _a.Normalize();
                _e.Copy(_s).AddScaledVector(_way, along).AddScaledVector(_a, high);
                var over = Math.Abs(_e.x) - (DoorIn - Thick);
                var door = seat == Seat.Any || (seat == Seat.Driver ? _e.x > 0 : _e.x < 0);
                if (!door || over <= 0) break;
                _pole.Copy(_a);
                _pole.x -= Math.Sign(_e.x) * (0.25 + 4 * over);
                _pole.y -= 0.2;
            }
            _w.Copy(_s).AddScaledVector(_way, d);
            // Into the chest's own axes, where the joints turn.
            b.spine.GetWorldQuaternion(_q).Invert().Multiply(_yaw);
            _p.Copy(_e).Sub(_s).ApplyQuaternion(_q);
            _n.Copy(_w).Sub(_e).ApplyQuaternion(_q);
            var (turn, bend) = FoldArms.Solve((_p.x, _p.y, _p.z), (_n.x, _n.y, _n.z));
            b.arms[i].sh.quaternion.Copy(turn);
            b.arms[i].el.rotation.Set(bend, 0, 0);
            b.arms[i].sh.UpdateWorldMatrix(false, true);
        }
    }
}
