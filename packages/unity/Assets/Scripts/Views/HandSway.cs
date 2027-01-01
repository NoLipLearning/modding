using System;

namespace PaidLeave.Views
{
    /// What the tool in the hand reacts to, each picture.
    public struct SwayIn
    {
        /// Where the view points (radians), and metres a second over the ground.
        public double yaw, pitch, speed;
        /// Metres to the nearest wall, car or person in front of the tool (infinity = clear).
        public double wall;
        /// How far the aim is up, 0..1.
        public double aim;
        /// Firing, reloading or just used: the tool stays up.
        public bool busy;
        /// The camera effects setting, 0..1: sway and shake scale with it, down to none.
        public double fx;
    }

    /// Offsets to add to the tool's pose (camera space: +x right, +y up, +z toward the eye; radians).
    public struct SwayOut
    {
        public double x, y, z, pitch, yaw, roll;
        /// Only the trailing of a turn, for hands with no tool to tuck in or lower.
        public double lagYaw, lagPitch;
        /// 0..1: pulled in against a wall, and lowered out of the way.
        public double tuck, low;
    }

    /// The tool's secondary motion (handSway.ts): it trails the view a little when you turn, pulls in against a wall instead of poking
    /// through it, lowers after a few seconds unused, and trembles after a fright or a sprint. Look only. The sums are `Viewmodel`'s.
    public sealed class HandSway
    {
        /// Seconds without aiming or using the tool before it lowers.
        public const double LOW_AFTER = 4;
        /// The tool starts to pull in when something is this close in front of it, and is fully in at the second number.
        public const double TUCK_START = 1.05, TUCK_FULL = 0.45;
        /// Seconds the hands shake after a fright.
        public const double NERVE_SECONDS = 5;
        /// The most the sway and shake may move the tool at full camera effects.
        public const double SWAY_LIMIT_ROT = 0.14, SWAY_LIMIT_POS = 0.02;

        readonly Viewmodel pass = new Viewmodel();
        readonly double[] b = new double[18];
        double lastYaw = double.NaN, lastPitch, lagYaw, lagPitch, idle, low, tuck, shake, sprint, clock;
        SwayOut @out;

        /// Something shook the officer (shot at, hit): the hands tremble for a few seconds. 0..1.
        public void Rattle(double amount) => shake = Math.Max(shake, Math.Max(0, Math.Min(1, amount)));
        /// How shaky the hands are now, 0..1.
        public double Nerves() => shake;

        public SwayOut Update(in SwayIn i, double dt)
        {
            if (dt <= 0) return @out;
            (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9]) = (lastYaw, lastPitch, lagYaw, lagPitch, idle, low, tuck, shake, sprint, clock);
            (b[10], b[11], b[12], b[13], b[14], b[15], b[16], b[17]) = (i.yaw, i.pitch, i.speed, i.wall, i.aim, i.busy ? 1 : 0, i.fx, dt);
            pass.Compute(1, b);
            (lastYaw, lastPitch, lagYaw, lagPitch, idle, low, tuck, shake, sprint, clock) = (b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7], b[8], b[9]);
            return @out = new SwayOut
            {
                x = b[10], y = b[11], z = b[12], pitch = b[13], yaw = b[14], roll = b[15], lagYaw = b[16], lagPitch = b[17], tuck = tuck, low = low,
            };
        }
    }
}
