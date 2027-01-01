using System;
using System.Collections.Generic;
using PaidLeave.Three;
using static PaidLeave.Animals.Sums;
using static PaidLeave.People.FaceSums;

namespace PaidLeave.People
{
    /// How somebody's features are drawn.
    public sealed class FaceStyle
    {
        public bool fem, dark;
        /// Null: nobody has said yet.
        public bool? old;
        public string brow;
        public double? browW;
        /// One buck tooth hanging out of the resting grin.
        public bool tooth;
    }

    /// A wound on or by the face, in the head's own units: it runs, and the run bends with the skin.
    public struct Bleed
    {
        /// `age`: seconds since the round went in. `dx`, `dy`: which way is down on this head just now (it may be lying on its side).
        /// `r`: how big the hole itself is; a run starts at its lip.
        public double x, y, age, dx, dy, k, r;
    }

    /// What wounds have taken out of a face (`Torn` in faceTorn.ts): outlines of open flesh seen from the front (x, y, x, y ... in the head's own
    /// units), and how much of the mouth and of each eye is gone, 0 to 1.
    public interface ITorn
    {
        IReadOnlyList<double[]> shapes { get; }
        double mouth { get; }
        double eyeL { get; }
        double eyeR { get; }
    }

    /// The drawn features, laid out fresh for every picture from the actor's controls: nothing snaps (faceDraw.ts).
    public static class FaceDraw
    {
        const string Ink = "#17100d", Blood = "#8e0f12";
        const double U = 1600, Pi = Math.PI;
        /// More than this much of a mouth or an eye shot away, and none of it is drawn.
        const double Gone = 0.55;
        static readonly List<Bleed> none = new List<Bleed>();
        static double Px(double x) => (0.5 + x / 0.2) * 320;
        static double Py(double y) => (0.5 - (y - 0.16) / 0.24) * 384;

        /// `mouth`: blood in the mouth, 0 to 1. `torn`: what is gone altogether. `wideHole`: hit by the mouth with something bigger than one handgun round.
        public static void DrawFace(Pen g, FaceFrame a, FaceStyle st, double rubber, List<Bleed> runs = null, double mouth = 0, ITorn torn = null, bool wideHole = false, double off = 0)
        {
            runs ??= none;
            var old = st.old == true;
            var k = g.canvas.width / 320;
            g.SetTransform(k, 0, 0, k, 0, 0);
            g.ClearRect(0, 0, 320, 384);
            g.lineJoin = "round";
            g.lineCap = "round";
            // On dark skin the ink gets a soft pale edge, as today's faces have.
            g.shadowColor = st.dark ? "rgba(255,226,195,.55)" : "transparent";
            g.shadowBlur = st.dark ? 2 * k : 0;
            var fold = st.dark ? "#3a1d14" : "#8a4a34";

            void Ell(double x, double y, double rx, double ry, string c)
            {
                g.fillStyle = c;
                g.BeginPath();
                g.Ellipse(Px(x), Py(y), Max(0, rx * U), Max(0, ry * U), 0, 0, 7);
                g.Fill();
            }
            /// A stroke that swells in the middle, like a brush.
            void Brush(double ax, double ay, double bx, double by, double cx, double cy, double w, string c = Ink, double tail = 0.45, double alpha = 1)
            {
                if (alpha < 0.01 || w <= 0) return;
                g.globalAlpha = alpha;
                g.fillStyle = c;
                g.BeginPath();
                const int n = 18;
                double AtX(double q) { var u = 1 - q; return Px(u * u * ax + 2 * u * q * bx + q * q * cx); }
                double AtY(double q) { var u = 1 - q; return Py(u * u * ay + 2 * u * q * by + q * q * cy); }
                for (var s = 1; s >= -1; s -= 2)
                    for (var i = 0; i <= n; i++)
                    {
                        var q = s > 0 ? (double)i / n : 1 - (double)i / n;
                        double after = Min(1, q + 0.01), before = Max(0, q - 0.01);
                        double x = AtX(q), y = AtY(q), x2 = AtX(after), y2 = AtY(after), x1 = AtX(before), y1 = AtY(before);
                        var l = Hypot(x2 - x1, y2 - y1);
                        if (l == 0) l = 1;
                        var h = w * U * 0.5 * (tail + (1 - tail) * Sin(Pi * q));
                        g.LineTo(x - (y2 - y1) / l * h * s, y + (x2 - x1) / l * h * s);
                    }
                g.Fill();
                g.globalAlpha = 1;
            }
            
            if (a.drunk > 0.03)
            {
                var b = g.CreateRadialGradient(Px(0), Py(0.124), 1, Px(0), Py(0.124), 0.036 * U);
                b.AddColorStop(0, "rgba(214,58,58," + Text(0.75 * Clamp(a.drunk)) + ")");
                b.AddColorStop(1, "rgba(214,58,58,0)");
                g.fillStyle = b;
                g.FillRect(Px(-0.036), Py(0.16), 0.072 * U, 0.072 * U);
            }
            double gone = Clamp(a.gone);
            for (var s = 1; s >= -1; s -= 2)
            {
                double lift = s > 0 ? a.bl : a.br,
                    tilt = s > 0 ? a.tl : a.tr,
                    op = Max(0, s > 0 ? a.el : a.er);
                double ex = s * 0.061,
                    ey = 0.186;
                if (a.blush > 0.02)
                {
                    double x = Px(s * 0.066),
                        y = Py(0.134);
                    var b = g.CreateRadialGradient(x, y, 1, x, y, 50);
                    b.AddColorStop(0, "rgba(232,70,58," + Text(0.5 * Clamp(a.blush)) + ")");
                    b.AddColorStop(1, "rgba(222,71,48,0)");
                    g.fillStyle = b;
                    g.FillRect(x - 50, y - 50, 100, 100);
                }
                double big = (1.05 + 0.14 * a.pop * rubber) * (old ? 0.93 : 1);
                double white = Clamp(Max(Ease(0.98, 1.16, (a.el + a.er) / 2), a.white));
                // Small dots in big whites are fear up close, but blank eyes from across the street: the further off, the less so.
                var wide = white * (1 - 0.5 * off);
                double rx = 0.0175 * big,
                    ry = 0.0245 * big;
                double wx = Mix(rx, rx + 0.0085, wide),
                    wy = Mix(ry, ry + 0.0065, wide) * (1 + 0.12 * Max(0, op - 1));
                // The lids close over a round eye: the upper one falls past the middle, the cheek lifts the lower.
                double shut = Clamp(1 - op / 0.94);
                double top = ey + Mix(wy * 1.25, -0.006 + 0.012 * a.sq, Ease(0, 1, shut));
                double low = ey - Mix(wy * 1.3, wy * 0.42, Clamp(a.sq) * 0.75) * Mix(1, 0.6, shut);
                double arch = Mix(0.011, Mix(-0.008, 0.016, Ease(0.3, 0.7, a.sq)), Ease(0.45, 1, shut));
                void Cut()
                {
                    g.BeginPath();
                    g.MoveTo(Px(ex - 0.034), Py(top - arch));
                    g.QuadraticCurveTo(Px(ex), Py(top + arch), Px(ex + 0.034), Py(top - arch));
                    g.LineTo(Px(ex + 0.034), Py(low - 0.004));
                    g.QuadraticCurveTo(Px(ex), Py(low + 0.008 * a.sq), Px(ex - 0.034), Py(low - 0.004));
                    g.ClosePath();
                    g.Clip();
                }
                if (shut < 0.97 && gone < 0.5)
                {
                    g.Save();
                    Cut();
                    if (white > 0.02)
                    {
                        g.globalAlpha = Ease(0.01, 0.12, white);
                        Ell(ex, ey, wx + 0.003, wy + 0.003, Ink);
                        Ell(ex, ey, wx, wy, "#fff8e6");
                        g.globalAlpha = 1;
                    }
                    double small = Mix(1, 0.6 * a.pupil, white) * (a.pupil > 1 ? Mix(Pow(a.pupil, 0.5), 1, white) : 1);
                    small = Max(small, Min(1, small + (0.9 - small) * off));
                    double sx = ex + a.gx * Mix(0.009, 0.0115, white) - s * a.cross * Mix(0.006, 0.0095, white),
                        sy = ey + a.gy * Mix(0.007, 0.0125, white);
                    if (white > 0.02)
                    {
                        g.BeginPath();
                        g.Ellipse(Px(ex), Py(ey), wx * U, wy * U, 0, 0, 7);
                        if (white > 0.5) g.Clip();
                    }
                    double charm = Max(a.star, a.heart);
                    if (charm > 0.3)
                    {
                        // Stars or hearts, drawn as big as the eye allows.
                        double R = 0.0205 * Min(1.25, charm);
                        g.BeginPath();
                        if (a.heart >= a.star)
                        {
                            double y = ey - 0.002;
                            g.MoveTo(Px(ex), Py(y - R));
                            for (var d = 1; d >= -1; d -= 2)
                                g.BezierCurveTo(
                                    Px(ex + d * R * (d > 0 ? 1.5 : 0.45)),
                                    Py(y + (d > 0 ? -0.05 : 1.45) * R),
                                    Px(ex + d * R * (d > 0 ? 0.45 : 1.5)),
                                    Py(y + (d > 0 ? 1.45 : -0.05) * R),
                                    Px(ex),
                                    Py(y + (d > 0 ? 0.45 : -1) * R)
                                );
                            g.fillStyle = "#e0323c";
                        }
                        else
                        {
                            for (double i = 0; i < 10; i++)
                            {
                                double q = (i * Pi) / 5 + 0.12 * Sin(a.t * 3 + s);
                                double d = R * (i % 2 != 0 ? 0.48 : 1.08);
                                g.LineTo(Px(ex + d * Sin(q)), Py(ey + d * Cos(q)));
                            }
                            g.fillStyle = "#f2b21b";
                        }
                        g.ClosePath();
                        g.Fill();
                        g.strokeStyle = Ink;
                        g.lineWidth = 0.0032 * U;
                        g.Stroke();
                    }
                    else Ell(sx, sy, rx * small, ry * small, Ink);
                    // The glint ate half of a small pupil: from a few steps away that was grey, not black.
                    var glint = Sqrt(small) * (1 - 0.45 * off);
                    Ell(
                        sx - 0.005 * small,
                        sy + 0.0085 * small,
                        0.0056 * glint,
                        0.006 * glint,
                        "#fff"
                    );
                    if (a.pupil > 1.05) Ell(sx + 0.006, sy - 0.008, 0.003, 0.0032, "#fff");
                    g.Restore();
                }
                if (gone >= 0.5)
                {
                    // Out cold: crosses, drawn in as the eyes give up.
                    double h = 0.0165 * Ease(0.5, 0.95, gone);
                    for (var d = 1; d >= -1; d -= 2)
                        Brush(ex - h, ey + d * h, ex, ey, ex + h, ey - d * h, 0.0085, Ink, 0.6);
                }
                double lash = gone >= 0.5 ? 0 : Ease(0.04, 0.22, shut);
                Brush(ex - 0.027, top - arch * 0.75, ex, top + arch * 0.85, ex + 0.027, top - arch * 0.75, 0.0078, Ink, 0.45, lash);
                if (st.fem && gone < 0.5)
                {
                    double y = Mix(ey + wy * 0.55, top - arch * 0.75, Ease(0.1, 0.6, shut));
                    for (var j = 0; j <= 1; j++)
                        Brush(ex + s * (0.02 + j * 0.004), y + 0.003 - j * 0.007, ex + s * (0.028 + j * 0.003), y + 0.006 - j * 0.007, ex + s * (0.034 + j * 0.002), y + 0.013 - j * 0.009, 0.0042, Ink, 0.3);
                }
                Brush(ex - 0.022, ey - 0.031, ex, ey - 0.02 - 0.003 * a.sq, ex + 0.022, ey - 0.031, 0.0045, fold, 0.3, Ease(0.15, 0.5, a.sq));
                if (old)
                {
                    Brush(ex - 0.018, ey - 0.036, ex, ey - 0.043, ex + 0.019, ey - 0.035, 0.0035, fold, 0.2, 0.65);
                    for (var j = 0; j <= 1; j++)
                        Brush(s * 0.09, 0.19 - j * 0.011, s * 0.096, 0.191 - j * 0.013, s * 0.101, 0.194 - j * 0.016, 0.003, fold, 0.3, 0.6 + 0.4 * Clamp(a.sq));
                    Brush(s * 0.035, 0.116, s * (0.05 + 0.008 * a.smile), 0.1, s * 0.051, 0.078, 0.0042, fold, 0.2, 0.6);
                }
                if (torn != null && (s > 0 ? torn.eyeL : torn.eyeR) > Gone)
                {
                    // Shot out: no bits of an eye left hanging round the hole.
                    g.globalCompositeOperation = "destination-out";
                    Ell(ex, ey - 0.002, 0.037, 0.034, "#000");
                    g.globalCompositeOperation = "source-over";
                }
                double by = 0.2215 + (lift > 0 ? 0.0115 * Tanh(lift * 0.8) : 0.016 * lift);
                double w = (st.browW ?? 0.0145) * (1 + 0.12 * Max(0, -lift));
                Brush(s * (0.03 - 0.005 * Max(0, -tilt)), by + tilt * 0.011, s * 0.06, by + 0.0085 + lift * 0.0025 + 0.002 * tilt, s * 0.094, by - tilt * 0.0105 - 0.002, w, st.brow ?? Ink);
                if (a.tear > 0.05)
                {
                    double y = 0.158;
                    Brush(ex - 0.017, y, ex, y - 0.006, ex + 0.017, y, 0.006, "#83cff4", 0.3, Clamp(a.tear));
                    double f = (a.t * 0.55 + (s > 0 ? 0.45 : 0)) % 1;
                    double ty = Mix(0.154, 0.085, f * f);
                    if (a.tear > 0.55) Ell(ex + s * 0.012, ty, 0.0042 * Ease(0, 0.15, f), 0.0065 * Ease(0, 0.15, f), "#8fd6fa");
                }
            }
            if (a.sweat > 0.2)
            {
                double f = (a.t * 0.4) % 1;
                g.globalAlpha = Clamp(a.sweat) * Ease(0, 0.1, f) * (1 - Ease(0.85, 1, f));
                double y = Mix(0.24, 0.17, f * f);
                Ell(0.0905, y, 0.0042, 0.0075, "#86cdee");
                Ell(0.0895, y + 0.002, 0.0014, 0.0026, "#fff");
                g.globalAlpha = 1;
            }
            if (a.vein > 0.1)
            {
                // It stands out on the side of the forehead, and beats.
                double v = Clamp(a.vein, 0, 1.4);
                for (var h = 1; h >= -1; h -= 2)
                {
                    double x = h > 0 ? 0.028 : 0.037, y = h > 0 ? 0.246 : 0.238;
                    Brush(x - 0.011 * v, y + 0.008 * h * v, x + 0.001 * h, y + 0.001 * h, x + 0.011 * v, y + 0.006 * h * v, 0.0052 * v, "#a32c2c", 0.35, Clamp(a.vein * 1.4));
                }
            }
            if (a.snot > 0.08)
            {
                double n = Clamp(a.snot),
                    x = -0.009,
                    y = 0.115;
                double len = 0.02 * n * (1 + 0.25 * Sin(a.t * 2.1));
                g.globalAlpha = Clamp(n * 2) * 0.9;
                Ell(x, y - len * 0.5, 0.0032, len * 0.55, "#b9d59a");
                Ell(x, y - len, 0.0045, 0.0052, "#b9d59a");
                Ell(x - 0.0012, y - len + 0.001, 0.0012, 0.0016, "#fff");
                g.globalAlpha = 1;
            }
            // Frown lines, brow lines, wrinkled nose.
            double frown = Ease(0.2, 0.9, -(a.tl + a.tr) / 2 - (a.bl + a.br) * 0.25);
            for (var s = 1; s >= -1; s -= 2)
            {
                Brush(s * 0.009, 0.224, s * 0.012, 0.214, s * 0.008, 0.204, 0.0045, fold, 0.3, frown);
                Brush(s * 0.006, 0.166 + 0.004 * a.nose, s * 0.016, 0.172, s * 0.024, 0.163, 0.0045, fold, 0.3, Ease(0.15, 0.7, a.nose));
            }
            double up = Ease(0.55, 1.1, (a.bl + a.br) / 2) + (old ? 0.35 : 0);
            for (var j = 0; j <= 1; j++)
                Brush(-0.05, 0.258 + j * 0.011, 0, 0.262 + j * 0.012, 0.05, 0.258 + j * 0.011, 0.0035, fold, 0.15, 0.6 * Clamp(up));

            // Under the ink, so the eyes and mouth stay readable through it. No halo: painted underneath, it would
            // come out on top of the blood and turn it pink on dark skin.
            g.Save();
            g.shadowColor = "transparent";
            g.globalCompositeOperation = "destination-over";
            foreach (var w in runs)
            {
                double far = w.r + 0.08 * w.k * (1 - Exp(-w.age / 2.2));
                for (var i = 0; i < 3; i++)
                {
                    double side = i == 0 ? -0.011 : i == 1 ? 0.002 : 0.013, len = i == 0 ? 0.6 : i == 1 ? 1 : 0.42, wide = i == 0 ? 0.0065 : i == 1 ? 0.009 : 0.005;
                    double sx = w.x + side * w.dy,
                        sy = w.y - side * w.dx;
                    double ex = sx + w.dx * far * len,
                        ey = sy + w.dy * far * len;
                    g.strokeStyle = Blood;
                    g.lineWidth = wide * U;
                    g.BeginPath();
                    g.MoveTo(Px(sx), Py(sy));
                    g.QuadraticCurveTo(Px((sx + ex) / 2 + side * 0.3), Py((sy + ey) / 2), Px(ex), Py(ey));
                    g.Stroke();
                    Ell(ex, ey, wide * 0.72, wide * 0.8, Blood);
                }
            }
            g.Restore();
            /// Rubs the open holes out of the picture.
            void Rub()
            {
                if (torn == null || torn.shapes.Count == 0) return;
                g.Save();
                g.shadowColor = "transparent";
                g.globalCompositeOperation = "destination-out";
                g.strokeStyle = "#000";
                g.fillStyle = "#000";
                g.lineWidth = 0.004 * U;
                g.BeginPath();
                foreach (var o in torn.shapes)
                {
                    for (var i = 0; i < o.Length; i += 2)
                        if (i != 0) g.LineTo(Px(o[i]), Py(o[i + 1]));
                        else g.MoveTo(Px(o[0]), Py(o[1]));
                    g.ClosePath();
                }
                // The stroke joins the pieces up and rounds the corners off.
                g.Fill();
                g.Stroke();
                g.Restore();
            }
            // One handgun's hole in the lips leaves a mouth that can still talk; a bigger one takes its share of it.
            var spared = torn == null || !wideHole;
            if (!spared && torn.mouth > Gone) { Rub(); return; }
            if (spared) Rub();

            // ---- the mouth: one outline that slides between every shape ----
            var L = a.lip;
            double talk = Clamp(a.talk);
            double calm = 1 - 0.45 * talk * Clamp(L.loud * 1.5); // speech pulls the expression back a little
            double round = Clamp(L.round + a.pucker * 0.7 * calm);
            double half =
                0.036 *
                Mix(a.wide, 1 + (a.wide - 1) * 0.7, talk) *
                (1 + 0.2 * L.wide - 0.46 * round) *
                (1 + 0.1 * Clamp(a.smile));
            double cx = 0.006 * a.slant + 0.017 * Tanh(a.side);
            double curve = a.smile * 0.0165 * Mix(1, 0.8, talk);
            double slant = a.slant * 0.0065;
            double free = 1 - Clamp(L.shut);
            double gapAt =
                Clamp(L.open * 0.62 + L.jaw * 0.55 + a.open * calm * (1 - 0.5 * talk * (1 - L.open)), 0, 1.5) * free;
            double grit = Clamp(a.clench - L.open * 0.8) * free;
            double gap = Max(gapAt * (1 - 0.35 * rubber), grit * 0.42) * (1 - 0.7 * Clamp(L.bite));
            double middle = FaceBend.MouthY + 0.002 + 0.0015 * L.shut;
            double leftX = cx - half, leftY = middle + curve * 0.7 - slant, rightX = cx + half, rightY = middle + curve * 0.7 + slant;
            double sneer = a.sneer * 0.009;
            double part = Ease(0, 0.3, gap);
            double hi = middle - curve * Mix(1.3, curve > 0 ? 0.5 : 1.5, part) + 0.017 * gap + 0.004 * L.wide * gap;
            double lo = middle - curve * Mix(1.3, curve > 0 ? 1.6 : 0.6, part) - 0.056 * gap - 0.006 * round * gap;
            // Round mouths are round: the corners fill out as the lips purse.
            double c1 = Mix(0.26, -0.02, round),
                c2 = Mix(0.12, -0.04, round);
            void Outline()
            {
                g.BeginPath();
                g.MoveTo(Px(leftX), Py(leftY));
                g.BezierCurveTo(
                    Px(Mix(leftX, cx, c1)),
                    Py(hi + Max(0, -sneer) + (a.slant < 0 ? sneer : 0)),
                    Px(Mix(rightX, cx, c1)),
                    Py(hi + (a.slant >= 0 ? sneer : 0)),
                    Px(rightX),
                    Py(rightY)
                );
                g.BezierCurveTo(Px(Mix(rightX, cx, c2)), Py(lo), Px(Mix(leftX, cx, c2)), Py(lo), Px(leftX), Py(leftY));
                g.ClosePath();
            }
            if (st.fem)
            {
                // Lips: the same outline, a size up, in lip colour.
                Outline();
                g.strokeStyle = old ? "#b4574f" : "#c04a50";
                g.lineWidth = (0.0155 - 0.003 * L.wide + 0.004 * round) * U * (0.85 + 0.15 * free);
                g.Stroke();
            }
            Outline();
            g.fillStyle = "#3a1119";
            g.Fill();
            double inside = Ease(0.02, 0.12, gap);
            if (inside > 0.01)
            {
                g.Save();
                Outline();
                g.Clip();
                g.shadowColor = "transparent";
                g.globalAlpha = inside;
                // Tongue: low and back, up behind the teeth on L and TH, out when it is stuck out.
                double tg = Clamp(L.tongue * 0.9);
                Ell(
                    cx + 0.002,
                    Mix(lo + 0.015 * gap, hi - 0.017 * gap - 0.006, tg * 0.6),
                    half * Mix(0.72, 0.46, tg),
                    0.022 * gap + 0.003,
                    "#d9636f"
                );
                g.fillStyle = "#fff6e0";
                double th = Mix(0.006 + 0.003 * L.wide + 0.004 * L.teeth, 0.014, grit);
                double mid = (hi * 3 + (leftY + rightY) / 2) / 4; // where the curve really tops out
                g.FillRect(Px(leftX), Py(mid + 0.02), half * 2 * U, (0.02 + th) * U);
                double lowMid = (lo * 3 + (leftY + rightY) / 2) / 4;
                double both = Max(grit, L.teeth * 0.75 * (1 - round * 0.5));
                if (both > 0.05)
                {
                    double reach = Min(
                        Max(0.004, mid - th - lowMid),
                        Mix(0.002, 0.024, both) * (1 - 0.65 * Ease(0.4, 0.75, gap))
                    );
                    g.FillRect(Px(leftX), Py(lowMid + reach), half * 2 * U, 0.04 * U);
                }
                if (grit > 0.1)
                {
                    g.globalAlpha = grit * inside * (1 - Ease(0.45, 0.7, gap));
                    g.strokeStyle = "#a8907a";
                    g.lineWidth = 0.0016 * U;
                    for (double x = -4; x <= 4; x++)
                    {
                        g.BeginPath();
                        g.MoveTo(Px(cx + x * 0.011), Py(mid + 0.02));
                        g.LineTo(Px(cx + x * 0.011), Py(lowMid - 0.02));
                        g.Stroke();
                    }
                    g.BeginPath();
                    g.MoveTo(Px(leftX), Py(mid - th));
                    g.LineTo(Px(rightX), Py(mid - th));
                    g.Stroke();
                }
                g.globalAlpha = 1;
                g.Restore();
            }
            Outline();
            g.strokeStyle = Ink;
            g.lineWidth = Mix(0.0075, 0.006, inside) * U * (1 + 0.15 * L.shut);
            g.Stroke();
            if (st.tooth && talk == 0 && inside < 0.4 && a.smile > 0.25 && gone < 0.3)
            {
                g.fillStyle = "#fffbe8";
                g.strokeStyle = Ink;
                g.lineWidth = 0.003 * U;
                g.globalAlpha = Ease(0.25, 0.4, a.smile);
                g.BeginPath();
                g.RoundRect(Px(cx - 0.014), Py((lo * 3 + (leftY + rightY) / 2) / 4 - 0.001), 0.019 * U, 0.021 * U, 3);
                g.Fill();
                g.Stroke();
                g.globalAlpha = 1;
            }
            if (mouth > 0.02)
            {
                // Out of the corner that hangs, so it moves with every word.
                double ex = a.slant > 0 ? leftX : rightX, ey = a.slant > 0 ? leftY : rightY;
                var way = Sign(ex - cx);
                double wet = Clamp(mouth);
                Brush(ex - way * 0.004, ey, ex + way * 0.003, ey - 0.02 * wet, ex + way * 0.001, ey - 0.046 * wet, 0.0085, Blood, 0.55);
                Ell(ex + way * 0.001, ey - 0.046 * wet, 0.0042, 0.005, Blood);
                if (inside > 0.1)
                {
                    g.Save();
                    Outline();
                    g.Clip();
                    g.globalAlpha = 0.55 * wet * inside;
                    g.fillStyle = Blood;
                    g.FillRect(Px(leftX), Py(hi + 0.02), half * 2 * U, 0.12 * U);
                    g.Restore();
                }
            }
            // F and V, or a bitten lip: top teeth on the bottom lip.
            double nip = Clamp(Max(L.bite, a.bite * (1 - talk)));
            if (nip > 0.04)
            {
                g.globalAlpha = nip;
                g.fillStyle = "#fff6e0";
                g.strokeStyle = Ink;
                g.lineWidth = 0.003 * U;
                double ww = half * 0.95,
                    yy = (hi * 3 + (leftY + rightY) / 2) / 4;
                g.BeginPath();
                g.RoundRect(Px(cx - ww / 2), Py(yy), ww * U, 0.0105 * U * (0.5 + 0.5 * nip), 4);
                g.Fill();
                g.Stroke();
                g.globalAlpha = 1;
            }
            if (a.tongue > 0.05 && talk == 0)
            {
                double o = Clamp(a.tongue) * Ease(0.05, 0.3, gap);
                Ell(cx + 0.012, lo + 0.006 - 0.012 * o, 0.0135 * o, 0.017 * o, Ink);
                Ell(cx + 0.012, lo + 0.0065 - 0.012 * o, 0.011 * o, 0.0145 * o, "#ec7484");
                Brush(cx + 0.012, lo + 0.012, cx + 0.0125, lo, cx + 0.012, lo - 0.014, 0.002, "#b8485a", 0.3, o);
            }
            double dim = Max(Max(Ease(0.4, 0.8, a.smile), 0.7 * L.wide * talk), 0.6 * L.shut * talk);
            for (var i = 0; i < 2; i++)
            {
                double ex = i == 0 ? leftX : rightX, ey = i == 0 ? leftY : rightY;
                double s = Sign(ex - cx);
                Brush(ex + s * 0.004, ey + 0.009, ex + s * 0.009, ey, ex + s * 0.005, ey - 0.008, 0.0045, Ink, 0.3, dim);
            }
            // A lip under it all, so a shut mouth still looks pressed.
            Brush(cx - half * 0.35, lo - 0.013, cx, lo - 0.0165, cx + half * 0.35, lo - 0.013, 0.004, fold, 0.2, 0.5 + 0.3 * L.shut);
            if (!spared) Rub();
        }
    }
}
