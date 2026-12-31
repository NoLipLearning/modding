// Was render/impactArt.ts.
using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.People
{
    /// The pictures for bullet impacts, drawn once.
    public static class ImpactArt
    {
        /// The small generator of sculpt/sdf.ts, one number after another.
        sealed class Dice
        {
            uint a;
            public Dice(uint seed) => a = seed;
            public double Roll() => Sculpting.Sums.Next(ref a);
        }

        static CanvasTexture Canvas(double size, Action<Pen, double> paint)
        {
            var c = new Page();
            c.width = c.height = size;
            paint(c.GetContext(), size);
            return new CanvasTexture(c) { srgb = true, anisotropy = 4 };
        }

        /// A ragged blob: `n` points round the centre at about `r`, each pushed in or out by up to `j`.
        static void Blob(Pen g, double cx, double cy, double r, double j, int n, Dice d)
        {
            g.BeginPath();
            for (var i = 0; i < n; i++)
            {
                var a = (double)i / n * Math.PI * 2;
                var k = r * (1 - j + d.Roll() * j * 2);
                g.LineTo(cx + Math.Cos(a) * k, cy + Math.Sin(a) * k);
            }
            g.ClosePath();
        }

        /// A chipped crater: pale scar round a charred dent with a black core and cracks running out.
        public static CanvasTexture Crater()
        {
            var d = new Dice(11);
            return Canvas(128, (g, s) =>
            {
                var c = s / 2;
                g.fillStyle = "rgba(214,206,190,0.6)";
                Blob(g, c, c, s * 0.47, 0.16, 11, d);
                g.Fill();
                g.fillStyle = "rgba(40,34,34,0.94)";
                Blob(g, c, c, s * 0.34, 0.2, 9, d);
                g.Fill();
                g.strokeStyle = "rgba(18,16,18,0.85)";
                g.lineCap = "round";
                for (var i = 0; i < 8; i++)
                {
                    var a = i / 8.0 * Math.PI * 2 + d.Roll() * 0.5;
                    var l0 = s * 0.28;
                    var l1 = s * (0.4 + d.Roll() * 0.08);
                    g.lineWidth = 2 + d.Roll() * 2;
                    g.BeginPath();
                    g.MoveTo(c + Math.Cos(a) * l0, c + Math.Sin(a) * l0);
                    g.LineTo(c + Math.Cos(a + 0.2) * l1, c + Math.Sin(a + 0.2) * l1);
                    g.Stroke();
                }
                g.fillStyle = "#050507";
                Blob(g, c, c, s * 0.2, 0.25, 7, d);
                g.Fill();
            });
        }

        /// A hole punched through sheet metal or plastic: black core, bright torn ring, a dark scuff round it.
        public static CanvasTexture Dent()
        {
            var d = new Dice(23);
            return Canvas(128, (g, s) =>
            {
                var c = s / 2;
                var halo = g.CreateRadialGradient(c, c, s * 0.2, c, c, s * 0.5);
                halo.AddColorStop(0, "rgba(10,10,14,0.5)");
                halo.AddColorStop(1, "rgba(10,10,14,0)");
                g.fillStyle = halo;
                g.FillRect(0, 0, s, s);
                // The torn ring of bare metal round a black core.
                g.fillStyle = "#c4c9d2";
                Blob(g, c, c, s * 0.27, 0.2, 10, d);
                g.Fill();
                g.fillStyle = "#4a4f5a";
                Blob(g, c, c, s * 0.2, 0.15, 10, d);
                g.Fill();
                g.fillStyle = "#050507";
                Blob(g, c, c, s * 0.16, 0.18, 8, d);
                g.Fill();
                // Flecks of paint flaked away round it.
                g.fillStyle = "rgba(226,230,238,0.85)";
                for (var i = 0; i < 7; i++)
                {
                    var a = d.Roll() * Math.PI * 2;
                    var far = s * (0.32 + d.Roll() * 0.13);
                    Blob(g, c + Math.Cos(a) * far, c + Math.Sin(a) * far, s * (0.025 + d.Roll() * 0.03), 0.3, 4, d);
                    g.Fill();
                }
            });
        }

        /// A bullet hole in safety glass: a small punched hole in a patch of glass crushed white, with thin uneven cracks running out
        /// of it and a few short cracks across between them. Nothing is evenly spaced, so it never reads as a spider's web.
        public static CanvasTexture Web()
        {
            var d = new Dice(37);
            return Canvas(512, (g, s) =>
            {
                var c = s / 2;
                g.lineCap = "round";
                g.lineJoin = "round";
                // The stressed glass round the hole: a faint milky bloom.
                var haze = g.CreateRadialGradient(c, c, 0, c, c, s * 0.3);
                haze.AddColorStop(0, "rgba(225,238,246,0.55)");
                haze.AddColorStop(0.35, "rgba(225,238,246,0.16)");
                haze.AddColorStop(1, "rgba(225,238,246,0)");
                g.fillStyle = haze;
                g.FillRect(0, 0, s, s);
                // Long cracks: kinked lines that thin out and fade towards the tip.
                const int n = 17;
                var rays = new List<(double a, double len)>();
                void Crack(double a0, double from, double len, double w, double alpha)
                {
                    double a = a0, far = from, x = c + Math.Cos(a) * far, y = c + Math.Sin(a) * far;
                    var steps = 4 + (int)Math.Floor(d.Roll() * 4);
                    for (var k = 0; k < steps; k++)
                    {
                        var t = (double)k / steps;
                        a = a0 + (d.Roll() - 0.5) * 0.34;
                        far += (len - from) / steps;
                        double nx = c + Math.Cos(a) * far, ny = c + Math.Sin(a) * far;
                        g.strokeStyle = "rgba(238,247,252," + Js.Fixed(alpha * (1 - t * 0.75), 3) + ")";
                        g.lineWidth = w * (1 - t * 0.6);
                        g.BeginPath();
                        g.MoveTo(x, y);
                        g.LineTo(nx, ny);
                        g.Stroke();
                        (x, y) = (nx, ny);
                    }
                }
                for (var i = 0; i < n; i++)
                {
                    var a = (double)i / n * Math.PI * 2 + (d.Roll() - 0.5) * 0.3;
                    // A few run long, most stop short.
                    var len = s * (d.Roll() < 0.3 ? 0.34 + d.Roll() * 0.14 : 0.14 + d.Roll() * 0.16);
                    rays.Add((a, len));
                    Crack(a, s * 0.02, len, 2.6, 0.9);
                    if (d.Roll() < 0.4) Crack(a + (d.Roll() < 0.5 ? 0.35 : -0.35), len * 0.5, len * (0.75 + d.Roll() * 0.3), 1.6, 0.6);
                }
                // Short cracks across, between neighbours, at uneven distances: broken arcs, never a full ring.
                g.lineWidth = 1.5;
                for (var i = 0; i < n; i++)
                {
                    var (r, next) = (rays[i], rays[(i + 1) % n]);
                    for (var k = 0; k < 3; k++)
                    {
                        if (d.Roll() < 0.5) continue;
                        var far = s * (0.05 + d.Roll() * 0.2);
                        if (far > r.len || far > next.len) continue;
                        var far2 = far * (0.85 + d.Roll() * 0.3);
                        g.strokeStyle = "rgba(238,247,252," + Js.Fixed(0.75 - far / s * 2, 3) + ")";
                        g.BeginPath();
                        g.MoveTo(c + Math.Cos(r.a) * far, c + Math.Sin(r.a) * far);
                        g.LineTo(c + Math.Cos(next.a) * far2, c + Math.Sin(next.a) * far2);
                        g.Stroke();
                    }
                }
                // Crushed glass packed round the hole: lots of tiny bright crumbs.
                for (var i = 0; i < 260; i++)
                {
                    var a = d.Roll() * Math.PI * 2;
                    var far = s * (0.02 + Math.Pow(d.Roll(), 1.6) * 0.11);
                    double x = c + Math.Cos(a) * far, y = c + Math.Sin(a) * far;
                    var k = 1.2 + d.Roll() * 2.6;
                    g.fillStyle = "rgba(244,250,253," + Js.Fixed(0.5 + d.Roll() * 0.45, 3) + ")";
                    g.BeginPath();
                    g.MoveTo(x, y);
                    g.LineTo(x + k, y + (d.Roll() - 0.5) * k);
                    g.LineTo(x + (d.Roll() - 0.5) * k, y + k);
                    g.ClosePath();
                    g.Fill();
                }
                // The hole itself.
                g.fillStyle = "#05080c";
                Blob(g, c, c, s * 0.02, 0.35, 8, d);
                g.Fill();
            });
        }
    }
}
