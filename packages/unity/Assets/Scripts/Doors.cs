using static System.Math;

namespace PaidLeave
{
    public sealed class Doors : ViewPass
    {
        static double Ease(double k, double from, double to)
        {
            double t = Max(0, Min(1, (k - from) / (to - from)));
            return t * t * (3 - 2 * t);
        }

        // In: hinge x/z, wall yaw, width, swing angle, lift flag, progress, side.
        // Out: world position x/y/z, pitch and yaw. No history on replay seeks.
        public override void Compute(int op, double[] b)
        {
            double x = b[0], z = b[1], yaw = b[2], width = b[3], angle = b[4], k = b[6], side = b[7];
            double pitch = 0, height = 0;
            if (b[5] != 0)
            {
                double up = Ease(k, 0, .12) - Ease(k, .86, 1);
                double outward = Ease(k, .1, .35) * side;
                double along = Ease(k, .3, .85) * (width + .08);
                double lean = Ease(k, .7, 1) * .07;
                double s = Sin(yaw), c = Cos(yaw);
                x += c * along + s * outward * (.12 + lean * 2);
                z += -s * along + c * outward * (.12 + lean * 2);
                height = up * .13;
                pitch = -side * lean + Sin(k * 40) * .03 * up;
            }

            b[0] = x;
            b[1] = height;
            b[2] = z;
            b[3] = pitch;
            b[4] = yaw + angle;
        }
    }
}
#if UNITY_5_3_OR_NEWER
namespace PaidLeave {
 public sealed partial class Game {
 static partial void AttachDoors(ref ViewPass pass){pass=new Doors();}
 }}
#endif

