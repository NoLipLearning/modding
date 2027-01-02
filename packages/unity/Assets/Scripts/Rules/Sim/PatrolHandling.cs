using System;

namespace PaidLeave.Sim
{
    // Stateless. The vehicle already carries wheel angle and slip between fixed ticks.
    internal static class PatrolHandling
    {
        internal static double Steer(double current, double input, double limit, double speed, bool locked, double dt)
        {
            double target = input * limit;
            // Let the wheel unwind quickly, then take a set more slowly at speed.
            double rate = current * (target - current) < 0 ? 10 :
                locked ? 9 : 7.5 - 3 * Math.Min(1, Math.Abs(speed) / 20);
            return current + (target - current) * Math.Min(1, rate * dt);
        }

        internal static double Corner(double yawRate, double speed, bool locked)
        {
            // Lateral acceleration = speed * yaw rate. Keep parking lock at low speeds.
            double limit = (locked ? 7 : 10) / Math.Max(1, Math.Abs(speed));
            return Math.Max(-limit, Math.Min(limit, yawRate));
        }

        internal static double LockBrake(double drift) => 5.4 + Math.Min(2, Math.Abs(drift) * 1.6);

        internal static double Slide(double wheel, double speed, double drift)
        {
            // A tap kicks the rear out. Holding the brake still turns the car
            // around, but it rotates more slowly once it is broadside.
            double kick = 4.1 - 1.65 * Math.Min(1, Math.Abs(drift) / 1.5);
            return Math.Max(-1, Math.Min(1, wheel)) * kick * Math.Min(1, Math.Abs(speed) / 11) * Math.Sign(speed);
        }

        internal static double Bite(double drift, double wheel)
        {
            double counter = Math.Min(1, Math.Max(0, Math.Sign(drift) * wheel));
            return 4.6 - 1.9 * Math.Min(1, Math.Abs(drift)) + 2.3 * counter;
        }
    }
}
