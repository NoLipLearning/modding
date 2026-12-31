using System;
using System.Collections.Generic;

namespace PaidLeave.Front
{
    /// A hit on this officer: from where, and how many seconds ago.
    public sealed class HitMark { public double X, Z, Age; }

    /// Which side a hit came from: a red arc on a ring round the middle of the screen, pointing at whoever hurt you, that fades
    /// (packages/client/src/hud/hitDir.ts).
    public static class HitDir
    {
        public const double HitMarkS = 1.5;

        /// From where the officer looks to the point: 0 is dead ahead, positive to the right, pi (or -pi) behind.
        public static double HitAngle(Vec3 pos, double yaw, double x, double z)
        {
            double dx = x - pos.X, dz = z - pos.Z;
            // Looking along (-sin yaw, -cos yaw); right is (cos yaw, -sin yaw).
            var ahead = dx * -Math.Sin(yaw) + dz * -Math.Cos(yaw);
            var right = dx * Math.Cos(yaw) + dz * -Math.Sin(yaw);
            return Math.Atan2(right, ahead);
        }

        public static void DrawHitDir(Pen pen, Vec3 pos, double yaw, IReadOnlyList<HitMark> marks)
        {
            foreach (var m in marks)
            {
                var k = 1 - m.Age / HitMarkS;
                if (k <= 0) continue;
                // A canvas counts from the right, with the clock; ahead is the top of the ring.
                var a = HitAngle(pos, yaw, m.X, m.Z) - Math.PI / 2;
                const double r = Draw.H * 0.3;
                pen.Save();
                pen.LineCap = "round";
                pen.StrokeStyle = $"rgba(255, 59, 48, {Js.Str(0.85 * k)})";
                pen.LineWidth = 10;
                pen.BeginPath();
                pen.Arc(Draw.W / 2, Draw.H / 2, r, a - 0.34, a + 0.34);
                pen.Stroke();
                pen.StrokeStyle = $"rgba(0, 0, 0, {Js.Str(0.35 * k)})";
                pen.LineWidth = 2;
                pen.BeginPath();
                pen.Arc(Draw.W / 2, Draw.H / 2, r + 7, a - 0.34, a + 0.34);
                pen.Stroke();
                pen.Restore();
            }
        }
    }
}
