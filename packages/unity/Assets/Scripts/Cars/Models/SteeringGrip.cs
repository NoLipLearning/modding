using System;

namespace PaidLeave.Models
{
    public static class SteeringGrip
    {
        public const double X = .42, Y = .89, Z = .16, Tilt = .42, Radius = .17;
        public static int Tool(bool alive, bool seated, int selected) => alive && !seated ? selected : 0;
        public static double Angle(double steer) => Math.Max(-.84, Math.Min(.84, steer * 1.6));
        public static (double x, double y) Point(int side, double steer)
        {
            double angle = Angle(steer);
            return (side * Radius * Math.Cos(angle), side * Radius * Math.Sin(angle));
        }
    }
}
