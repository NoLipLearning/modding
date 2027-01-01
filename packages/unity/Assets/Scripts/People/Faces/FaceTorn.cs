using System;
using System.Collections.Generic;
using PaidLeave.Three;
using Kind = PaidLeave.Sculpting.Slot;

namespace PaidLeave.People
{
    /// What wounds have taken out of a face (faceTorn.ts). The drawn face stays one whole picture on the skin as it was before the shot, and the
    /// true outline of every hole is rubbed out of it: cutting the skin's own triangles away ripped mouths and eyes into shards as they moved.
    public sealed class FaceTorn : ITorn
    {
        public IReadOnlyList<double[]> shapes { get; private set; }
        public double mouth { get; private set; }
        public double eyeL { get; private set; }
        public double eyeR { get; private set; }

        static bool Open(float slot) => Array.IndexOf(OPEN, (int)slot) >= 0 && slot == (int)slot;
        static readonly int[] OPEN = { Kind.Flesh, Kind.FleshB, Kind.FleshDark, Kind.Rim, Kind.RimDark, Kind.Bone, Kind.BoneDark };

        static bool Inside(double[] s, double x, double y)
        {
            var odd = false;
            for (int i = 0, j = s.Length - 2; i < s.Length; j = i, i += 2)
                if (s[i + 1] > y != s[j + 1] > y)
                {
                    var at = s[i] + (y - s[i + 1]) / (s[j + 1] - s[i + 1]) * (s[j] - s[i]);
                    if (x < at) odd = !odd;
                }
            return odd;
        }

        static double Share(List<double[]> shapes, double cx, double cy, double rx, double ry)
        {
            double all = 0, gone = 0;
            for (var i = -4; i <= 4; i++)
                for (var j = -4; j <= 4; j++)
                {
                    if (i * i + j * j > 18) continue;
                    double x = cx + i / 4.25 * rx, y = cy + j / 4.25 * ry;
                    all++;
                    foreach (var s in shapes)
                        if (Inside(s, x, y)) { gone++; break; }
                }
            return gone / all;
        }

        const double Cell = 0.005;
        const int Cols = 44, Rows = 60;
        const double Left = -Cols * Cell * 0.5, Low = 0.01;
        /// Bits of skin smaller than this many cells, with a hole all round them, go with the hole.
        const int Crumb = 60;

        static int To(double v, double from, int n) => (int)Math.Max(0, Math.Min(n - 1, Math.Floor((v - from) / Cell)));

        /// The gaps and crumbs of skin inside the holes, as more shapes: flecks of ink and blood hung in the air there.
        static void Fill(List<double[]> shapes)
        {
            var open = new bool[Cols * Rows];
            bool At(int i, int j) => i >= 0 && j >= 0 && i < Cols && j < Rows && open[j * Cols + i];
            foreach (var s in shapes)
            {
                double x0 = 9, x1 = -9, y0 = 9, y1 = -9;
                for (var i = 0; i < s.Length; i += 2)
                {
                    x0 = Math.Min(x0, s[i]);
                    x1 = Math.Max(x1, s[i]);
                    y0 = Math.Min(y0, s[i + 1]);
                    y1 = Math.Max(y1, s[i + 1]);
                }
                for (var j = To(y0, Low, Rows); j <= To(y1, Low, Rows); j++)
                    for (var i = To(x0, Left, Cols); i <= To(x1, Left, Cols); i++)
                        if (Inside(s, Left + (i + 0.5) * Cell, Low + (j + 0.5) * Cell)) open[j * Cols + i] = true;
            }
            var more = new List<int>();
            // A cell with a hole on two facing sides is a gap in it.
            for (var j = 0; j < Rows; j++)
                for (var i = 0; i < Cols; i++)
                    if (!At(i, j) && (At(i - 1, j) && At(i + 1, j) || At(i, j - 1) && At(i, j + 1))) more.Add(j * Cols + i);
            foreach (var c in more) open[c] = true;
            var seen = new bool[Cols * Rows];
            var lump = new List<int>();
            for (var c = 0; c < seen.Length; c++)
            {
                if (seen[c] || open[c]) continue;
                lump.Clear();
                lump.Add(c);
                var edge = false;
                seen[c] = true;
                for (var k = 0; k < lump.Count; k++)
                {
                    int i = lump[k] % Cols, j = lump[k] / Cols;
                    if (i == 0 || j == 0 || i == Cols - 1 || j == Rows - 1) edge = true;
                    for (var n = 0; n < 4; n++)
                    {
                        int a = i + (n == 0 ? 1 : n == 1 ? -1 : 0), b = j + (n == 2 ? 1 : n == 3 ? -1 : 0), d = b * Cols + a;
                        if (a < 0 || b < 0 || a >= Cols || b >= Rows || seen[d] || open[d]) continue;
                        seen[d] = true;
                        lump.Add(d);
                    }
                }
                if (!edge && lump.Count < Crumb) more.AddRange(lump);
            }
            foreach (var c in more)
            {
                double x = Left + c % Cols * Cell, y = Low + c / Cols * Cell;
                shapes.Add(new[] { x, y, x + Cell, y, x + Cell, y + Cell, x, y + Cell });
            }
        }

        /// `slots`: what each corner of the wounded head is made of, three numbers a corner (the first counts).
        public static ITorn Of(BufferGeometry geo, float[] slots)
        {
            var shapes = new List<double[]>();
            var at = geo.GetAttribute("position");
            var index = geo.index;
            var n = Math.Min((double)index.count, geo.drawCount);
            var c = new int[3];
            var open = new bool[3];
            var s = new List<double>();
            for (var i = 0; i + 2 < n; i += 3)
            {
                for (var k = 0; k < 3; k++) open[k] = Open(slots[(c[k] = (int)index.GetX(i + k)) * 3]);
                if (!(open[0] || open[1] || open[2]) || at.GetZ(c[0]) < -0.02 || at.GetZ(c[1]) < -0.02 || at.GetZ(c[2]) < -0.02) continue;
                // Skin blends into flesh across a triangle: the edge of the hole runs through the middle of it.
                s.Clear();
                for (var k = 0; k < 3; k++)
                {
                    int a = c[k], b = c[(k + 1) % 3];
                    if (open[k]) { s.Add(at.GetX(a)); s.Add(at.GetY(a)); }
                    if (open[k] != open[(k + 1) % 3]) { s.Add((at.GetX(a) + at.GetX(b)) / 2); s.Add((at.GetY(a) + at.GetY(b)) / 2); }
                }
                shapes.Add(s.ToArray());
            }
            Fill(shapes);
            return new FaceTorn
            {
                shapes = shapes,
                mouth = Share(shapes, 0, 0.066, 0.038, 0.022),
                eyeL = Share(shapes, 0.061, 0.186, 0.022, 0.028),
                eyeR = Share(shapes, -0.061, 0.186, 0.022, 0.028),
            };
        }
    }
}
