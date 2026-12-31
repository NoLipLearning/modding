using System;

namespace PaidLeave.Views
{
    /// How a car's body sits on its springs.
    public struct Sits { public double heave, pitch, roll; }

    /// The springs of one car. Pitch above 0 dips the nose, roll above 0 lifts the left side.
    public sealed class MotionState
    {
        public double pitch, roll, heave, vp, vr, vh;
        /// Smoothed accelerations (m/s²): along the car and sideways (toward its left).
        public double @long, lat;
        /// The reading before this one.
        public bool hasLast;
        public double lastT, lastSpeed, lastYaw;
    }

    /// Car body motion, drawn only: the body dips its nose under braking, squats under throttle, leans out of turns and bobs after a
    /// hit. Each car keeps a small spring per axis, fed by the speed and heading the frames carry.
    public static class CarMotion
    {
        /// Spring stiffness and damping (a little under critical, so a hard stop rocks once).
        const double K = 60, C = 10;
        /// Radians of lean per m/s² of acceleration, and the most the body ever leans.
        const double PITCH_PER = 0.004, ROLL_PER = 0.004;
        public const double MAX_PITCH = 0.07, MAX_ROLL = 0.087;
        /// A change of speed this sudden (m/s²) is a hit, not braking: the body gets a kick instead.
        const double HIT_ACC = 40;
        /// How fast the acceleration readings settle (1/s).
        const double SMOOTH = 14;

        public static MotionState NewMotion() => new MotionState();

        static double Wrap(double a) => Math.Atan2(Math.Sin(a), Math.Cos(a));
        static double Clamp(double x, double m) => Math.Max(-m, Math.Min(m, x));

        /// Moves the springs on to time `t` from the car's speed and heading now.
        public static MotionState StepMotion(MotionState m, double speed, double yaw, double t)
        {
            var had = m.hasLast;
            double lastT = m.lastT, lastSpeed = m.lastSpeed, lastYaw = m.lastYaw;
            (m.hasLast, m.lastT, m.lastSpeed, m.lastYaw) = (true, t, speed, yaw);
            if (!had) return m;
            var raw = t - lastT;
            // Time went backwards (a replay rewound) or jumped (tab hidden): start again from rest.
            if (raw < 0 || raw > 0.5)
            {
                m.pitch = m.roll = m.heave = m.vp = m.vr = m.vh = m.@long = m.lat = 0;
                return m;
            }
            if (raw == 0) return m;
            var dt = Math.Min(raw, 0.1);
            var dv = speed - lastSpeed;
            var acc = dv / raw;
            var yawRate = Wrap(yaw - lastYaw) / raw;
            var blend = 1 - Math.Exp(-SMOOTH * dt);
            if (Math.Abs(acc) > HIT_ACC)
            {
                // A crash: the nose dives (or kicks up when hit from behind) and the body drops and bounces.
                m.vp += Clamp(-dv * 0.06, 0.9);
                m.vh -= Math.Min(0.5, Math.Abs(dv) * 0.03);
            }
            else m.@long += (acc - m.@long) * blend;
            m.lat += (speed * yawRate - m.lat) * blend;
            var tp = Clamp(-m.@long * PITCH_PER, MAX_PITCH);
            var tr = Clamp(m.lat * ROLL_PER, MAX_ROLL);
            // Small fixed steps keep the spring steady whatever the frame rate.
            var n = Math.Ceiling(dt / (1.0 / 120));
            var h = dt / n;
            for (var i = 0; i < n; i++)
            {
                m.vp += (K * (tp - m.pitch) - C * m.vp) * h;
                m.vr += (K * (tr - m.roll) - C * m.vr) * h;
                m.vh += (K * -m.heave - C * m.vh) * h;
                m.pitch += m.vp * h;
                m.roll += m.vr * h;
                m.heave += m.vh * h;
            }
            m.pitch = Clamp(m.pitch, MAX_PITCH * 1.5);
            m.roll = Clamp(m.roll, MAX_ROLL * 1.5);
            m.heave = Clamp(m.heave, 0.08);
            return m;
        }

        /// True while the tyres would be screaming: a hard stop or a fast turn (for skid marks).
        public static bool Skidding(MotionState m, double speed) =>
            m.@long * Math.Sign(speed) < -11 && Math.Abs(speed) > 6 || Math.Abs(m.lat) > 18 && Math.Abs(speed) > 8;
    }
}
