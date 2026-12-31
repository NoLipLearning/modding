using System;

namespace PaidLeave.Replay
{
    public struct RigOut
    {
        public V3 pos;
        public double yaw, pitch, roll;
        /// The three angles as one turn.
        public Quat quat;
        public double bobX, bobY, angVel, rollShutter;
        /// Degrees to widen the view by: a small kick while sprinting, more in a fast car (scaled by the comfort setting).
        public double fovKick;
    }

    /// The chest-mounted bodycam (client/src/camera/rig.ts): it lags the officer's view, bobs with steps, rolls with
    /// strafing, slumps on death. Only the officer over time goes in, so the video shows exactly what the player saw.
    public sealed class CameraRig
    {
        /// Widest the sprint kick gets (degrees), and the speed (m/s) above walking where it starts.
        public const double SprintFov = 5;
        const double KickFrom = 3.2, KickFull = 5.4;
        /// Camera tip (rad/s of spring speed) per m/s of speed lost in a hard stop.
        const double Settle = 0.1;

        double camYaw, camPitch, stepPhase, roll, eyeH = 1.35, angVel, time, kick, lastSp, settle, settleV;
        readonly RideFeel feel = new RideFeel();

        static double EyeOf(Officer o) => o.seated == true ? 1.22 + (o.perch ?? 0) : o.crouch ? 0.92 : 1.35;

        public void Reset(Officer o)
        {
            camYaw = o.yaw;
            camPitch = o.pitch;
            stepPhase = 0;
            roll = 0;
            eyeH = EyeOf(o);
            angVel = 0;
            time = 0;
            kick = 0;
            lastSp = Num.Hypot(o.vel.x, o.vel.z);
            settle = settleV = 0;
            feel.Reset();
        }

        /// `comfort` (0 to 1) scales head bob, step roll and breathing: the comfort setting. The video uses 1.
        /// `ride`: the car they sit in (see `Ride.Of`).
        public RigOut Update(Officer o, double dt, double comfort = 1, Ride ride = null)
        {
            time += dt;
            double vx = o.vel.x, vz = o.vel.z, bobX = 0, bobY = 0, targetPitch = o.pitch;
            if (!o.alive)
            {
                eyeH = Num.Damp(eyeH, 0.22, 3, dt);
                roll = Num.Damp(roll, 1.25, 2.5, dt);
                targetPitch = 0.35;
            }
            else
            {
                var sp = Num.Hypot(vx, vz);
                stepPhase += sp * dt * 2.3;
                var m = Num.Clamp(sp / 2.5, 0, 1.8);
                bobX = Math.Sin(stepPhase) * 0.018 * m * comfort;
                bobY = Math.Abs(Math.Cos(stepPhase)) * 0.03 * m * comfort;
                var lateral = (vx * Math.Cos(o.yaw) - vz * Math.Sin(o.yaw)) / 2.5;
                roll = Num.Damp(roll, (Math.Sin(stepPhase) * 0.012 * m - lateral * 0.025) * comfort, 8, dt);
                // Ducking is quicker than standing back up.
                var eyeTo = EyeOf(o);
                eyeH = Num.Damp(eyeH, eyeTo, eyeTo < eyeH ? 12 : 8, dt);
                kick = Num.Damp(kick, o.seated == true ? 0 : Num.Clamp((sp - KickFrom) / (KickFull - KickFrom), 0, 1), 4, dt);
                // Stopping hard tips the chest (and the camera on it) forward, then it rocks back level.
                if (dt > 0)
                {
                    var lost = lastSp - sp;
                    if (lost / dt > 6 && o.seated != true) settleV -= Math.Min(lost, 1) * Settle * comfort;
                    var steps = Math.Ceiling(dt / (1.0 / 120));
                    for (var i = 0; i < steps; i++)
                    {
                        var h = dt / steps;
                        settleV += (-90 * settle - 13 * settleV) * h;
                        settle += settleV * h;
                    }
                    settle = Num.Clamp(settle, -0.05, 0.05);
                }
                lastSp = sp;
            }
            double prevYaw = camYaw, prevPitch = camPitch;
            camYaw += Num.Wrap(o.yaw - camYaw) * (1 - Math.Exp(-16 * dt));
            camPitch = Num.Damp(camPitch, targetPitch, o.alive ? 16 : 2, dt);
            if (dt > 0) angVel = Num.Damp(angVel, Math.Abs(Num.Wrap(camYaw - prevYaw)) / dt + Math.Abs(camPitch - prevPitch) / dt, 10, dt);
            var rollShutter = dt > 0 ? Num.Clamp(Num.Wrap(camYaw - prevYaw) / dt * 0.006, -0.03, 0.03) : 0;
            double fx = -Math.Sin(camYaw), fz = -Math.Cos(camYaw), rx = Math.Cos(camYaw), rz = -Math.Sin(camYaw);
            var breathe = Math.Sin(time * 1.7) * 0.004 * comfort;
            // Lean: the rules own the offset (shots come from the leaned eye); the camera also tilts into it.
            var lean = o.alive ? o.lean ?? 0 : 0;
            var lx = Math.Cos(o.yaw) * lean * FromRules.LeanOffset;
            var lz = -Math.Sin(o.yaw) * lean * FromRules.LeanOffset;
            var leanRoll = -lean * 0.2;
            var car = feel.Update(o.alive ? ride : null, o.yaw, dt, comfort);
            var pitch = camPitch + o.recoil * 0.02 + settle + car.pitch;
            var tilt = roll + leanRoll + car.roll;
            return new RigOut
            {
                pos = new V3(
                    o.pos.x + fx * 0.18 + rx * bobX + lx + car.x,
                    o.pos.y + eyeH + bobY + breathe - Math.Abs(lean) * 0.06 + car.y,
                    o.pos.z + fz * 0.18 + rz * bobX + lz + car.z),
                yaw = camYaw, pitch = pitch, roll = tilt, quat = Quat.YXZ(pitch, camYaw, tilt),
                bobX = bobX, bobY = bobY, angVel = angVel, rollShutter = rollShutter,
                fovKick = o.alive ? kick * SprintFov * comfort + car.fov : 0,
            };
        }
    }
}
