using System;

namespace PaidLeave.Models
{
    public static class SteeringGrip
    {
        public static bool On;
        public const double X = .42, Y = .99, Z = .24, Tilt = .42, Radius = .17;
        public static int Tool(bool alive, bool seated, int selected) => alive && !seated ? selected : 0;
        public static double Angle(double steer) => Math.Max(-.53, Math.Min(.53, -steer * 1.12));
        public static (double x, double y) Point(int side, double steer)
        {
            double angle = Angle(steer);
            return (side * Radius * Math.Cos(angle), side * Radius * Math.Sin(angle));
        }
    }
}
