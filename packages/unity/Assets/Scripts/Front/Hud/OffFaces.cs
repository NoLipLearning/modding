using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// Somebody whose head may be on the screen, from the 3D side: is the body shown, where it stands, and the head joint's
    /// place in the world, sixteen numbers column by column as three.js and Unity's Matrix4x4 both count them.
    public sealed class HeadSeen
    {
        public bool Visible;
        public double X, Z;
        public double[] Head;
    }

    /// Words stay off faces: the talk list looks for the nearest place where it covers nobody (packages/client/src/hud/offFaces.ts).
    public static class OffFaces
    {
        /// Beyond this a face is a dot, and whoever it is stands behind the one you are talking to (metres).
        const double Near = 5;

        /// Where the faces of the people near the camera are on the screen, brow to chin and ear to ear.
        public static List<Box> FacesOnScreen(IEnumerable<HeadSeen> people, Vec3 eye, Project project)
        {
            var all = new List<Box>();
            foreach (var h in people)
            {
                if (h == null || !h.Visible || HudRead.Hypot(h.X - eye.X, h.Z - eye.Z) > Near) continue;
                var e = h.Head;
                var box = new Box(double.PositiveInfinity, double.PositiveInfinity, double.NegativeInfinity, double.NegativeInfinity);
                var seen = true;
                for (var i = 0; i < 8 && seen; i++)
                {
                    // The skull as the neck joint has it.
                    double x = (i & 1) != 0 ? 0.11 : -0.11, y = (i & 2) != 0 ? 0.27 : 0.06, z = (i & 4) != 0 ? 0.12 : -0.08;
                    var w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
                    var at = project(new Vec3((e[0] * x + e[4] * y + e[8] * z + e[12]) * w, (e[1] * x + e[5] * y + e[9] * z + e[13]) * w, (e[2] * x + e[6] * y + e[10] * z + e[14]) * w));
                    if (at is { } s) (box.X0, box.Y0, box.X1, box.Y1) = (Math.Min(box.X0, s.x), Math.Min(box.Y0, s.y), Math.Max(box.X1, s.x), Math.Max(box.Y1, s.y));
                    else seen = false;
                }
                if (seen && box.X1 > 0 && box.X0 < Draw.W && box.Y1 > 0 && box.Y0 < Draw.H) all.Add(box);
            }
            return all;
        }

        static double Covered(double x, double y, double w, double h, IReadOnlyList<Box> faces) =>
            faces.Sum(f => Math.Max(0, Math.Min(x + w, f.X1) - Math.Max(x, f.X0)) * Math.Max(0, Math.Min(y + h, f.Y1) - Math.Max(y, f.Y0)));

        /// The first of `spots` (best liked first) where a panel of w x h covers no face, else the one that covers least. `last`: the
        /// spot it had; it stays there while that is clear, so a nodding head does not make it jump.
        public static int ClearSpot(IReadOnlyList<(double x, double y)> spots, double w, double h, IReadOnlyList<Box> faces, int last = 0)
        {
            var best = 0;
            var least = double.PositiveInfinity;
            foreach (var i in new[] { 0, last }.Concat(Enumerable.Range(0, spots.Count)))
            {
                if (i < 0 || i >= spots.Count) continue;
                // Going back to the first place takes a little more room than staying away from it.
                var air = i == last ? 0 : 14;
                var c = Covered(spots[i].x - air, spots[i].y - air, w + 2 * air, h + 2 * air, faces);
                if (c == 0) return i;
                if (c < least) (best, least) = (i, c);
            }
            return best;
        }
    }
}
