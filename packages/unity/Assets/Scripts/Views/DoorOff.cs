using System;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// A door as it stands: swung to `angle`, or lifted off. Then it comes up with a jerk, out of its frame, along the wall and down
    /// again, and is left leaning there beside the doorway.
    public static class DoorOff
    {
        static double Ease(double k, double from, double to)
        {
            var t = Math.Max(0, Math.Min(1, (k - from) / (to - from)));
            return t * t * (3 - 2 * t);
        }

        public static void PlaceDoor(Object3D g, Door def, double angle, FrameLifted off = null)
        {
            g.rotation.Set(0, def.rotY + angle, 0, "YXZ");
            g.position.Set(def.hinge.x, 0, def.hinge.z);
            if (off == null) return;
            var up = Ease(off.k, 0, 0.12) - Ease(off.k, 0.86, 1);
            var @out = Ease(off.k, 0.1, 0.35) * off.side;
            var along = Ease(off.k, 0.3, 0.85) * (def.width + 0.08);
            double s = Math.Sin(def.rotY), c = Math.Cos(def.rotY);
            // Leaning: its foot stands further out than its top.
            var lean = Ease(off.k, 0.7, 1) * 0.07;
            g.position.x += c * along + s * @out * (0.12 + lean * 2);
            g.position.z += -s * along + c * @out * (0.12 + lean * 2);
            g.position.y += up * 0.13;
            g.rotation.x = -off.side * lean + Math.Sin(off.k * 40) * 0.03 * up;
        }
    }
}
