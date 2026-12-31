using System;
using System.Collections.Generic;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// What is worn over the shirt, part of the trunk's own shape (`wearOver` in anatomy.ts).
    public sealed partial class Anatomy
    {
        const double ArmY = 1.47;
        const int GownFolds = 9;
        static double FoldAt(double a, double folds) => Math.Sin(a * folds + 1.3 * Math.Sin(a * 3));

        /// Where each kind of trunk has its front, by height: buttons sit on it.
        readonly Dictionary<int, Dictionary<double, double>> allFronts = new();
        Variant frontOf;
        Dictionary<double, double> fronts;
        double FrontAt(double y, Variant v)
        {
            if (v != frontOf)
            {
                frontOf = v;
                int key = v.belly + 4 * ((v.fem ? 1 : 0) + 2 * (v.old ? 1 : 0) + 4 * (v.loose ? 1 : 0) + 8 * (v.bust + 1));
                if (!allFronts.TryGetValue(key, out fronts)) allFronts[key] = fronts = new Dictionary<double, double>();
            }
            if (fronts.TryGetValue(y, out double known)) return known;
            double z = 0.35;
            for (int i = 0; i < 40 && z > 0; i++)
            {
                double s = Trunk(0.03, y, z, v);
                if (s < 0.002) break;
                z -= s;
            }
            return fronts[y] = z + 0.004;
        }

        // ---- letters, as the strokes of a pen four units high from the bottom left

        const double Spaced = 1.9, Stroke = 0.5;
        static readonly Dictionary<char, (double[][] strokes, double wide)> letters = new()
        {
            ['A'] = (new[] { new double[] { 0, 0, 1, 4, 2, 0 }, new[] { 0.4, 1.3, 1.6, 1.3 } }, 2),
            ['C'] = (new[] { new[] { 2, 3.3, 1.4, 4, 0.6, 4, 0, 3.3, 0, 0.7, 0.6, 0, 1.4, 0, 2, 0.7 } }, 2),
            ['D'] = (new[] { new[] { 0, 0, 0, 4, 1.2, 4, 2, 3.1, 2, 0.9, 1.2, 0, 0, 0 } }, 2),
            ['E'] = (new[] { new[] { 1.9, 4, 0, 4, 0, 0, 1.9, 0 }, new[] { 0, 2, 1.6, 2 } }, 2),
            ['I'] = (new[] { new double[] { 0, 0, 0, 4 } }, 0),
            ['L'] = (new[] { new[] { 0, 4, 0, 0, 1.9, 0 } }, 2),
            ['M'] = (new[] { new[] { 0, 0, 0, 4, 1.6, 1.4, 3.2, 4, 3.2, 0 } }, 3.2),
            ['P'] = (new[] { new[] { 0, 0, 0, 4, 1.3, 4, 2, 3.4, 2, 2.4, 1.3, 1.8, 0, 1.8 } }, 2),
            ['S'] = (new[] { new[] { 2, 3.4, 1.4, 4, 0.6, 4, 0, 3.4, 0, 2.6, 0.6, 2.1, 1.4, 1.9, 2, 1.4, 2, 0.6, 1.4, 0, 0.6, 0, 0, 0.6 } }, 2),
            ['V'] = (new[] { new double[] { 0, 4, 1, 0, 2, 4 } }, 2),
            [' '] = (new double[0][], 0.6),
        };
        sealed class Word
        {
            public readonly List<double[]> lines = new();
            public readonly double wide = -Spaced;
            public Word(string text)
            {
                foreach (char l in text)
                {
                    var (strokes, own) = letters[l];
                    double from = wide + Spaced;
                    foreach (var s in strokes)
                        for (int i = 0; i + 3 < s.Length; i += 2) lines.Add(new[] { from + s[i], s[i + 1], from + s[i + 2], s[i + 3] });
                    wide = from + own;
                }
            }
        }
        static readonly Word ems = new("EMS"), medic = new("MEDIC"), leave = new("PAID LEAVE");
        static bool Lettered(Word t, double x, double y, double w, double h)
        {
            double px = x / w + t.wide / 2, py = y / h + 2;
            if (py < -Stroke || py > 4 + Stroke || px < -Stroke || px > t.wide + Stroke) return false;
            foreach (var l in t.lines)
            {
                double dx = l[2] - l[0], dy = l[3] - l[1];
                double k = Clamp01(((px - l[0]) * dx + (py - l[1]) * dy) / (dx * dx + dy * dy));
                if (Hypot(px - l[0] - dx * k, py - l[1] - dy * k) < Stroke) return true;
            }
            return false;
        }

        static readonly double[] armCos = { Math.Cos(0), Math.Cos(Math.PI / 3), Math.Cos(-Math.PI / 3) }, armSin = { Math.Sin(0), Math.Sin(Math.PI / 3), Math.Sin(-Math.PI / 3) };
        /// The six-armed star on the ambulance's doors.
        static bool SixArms(double x, double y, double r)
        {
            for (int i = 0; i < 3; i++)
                if (Abs(x * armCos[i] + y * armSin[i]) < r * 0.27 && Abs(y * armCos[i] - x * armSin[i]) < r) return true;
            return false;
        }

        /// The tiers of a judge's lace: where each starts and ends, and half its width.
        static readonly double[] lace = { 1.47, 1.34, 0.058, 1.53, 1.41, 0.05, 1.57, 1.48, 0.04 };
        /// The stains on a tank top: x, y and size.
        static readonly double[] stains = { 0.05, 1.22, 0.045, 0.09, 1.19, 0.03, 0.015, 1.26, 0.025, -0.07, 1.38, 0.03, -0.045, 1.405, 0.02 };

        double WearOver(double x, double y, double z, Variant v, double t, double shirt)
        {
            double ax = Abs(x);
            double d = shirt;
            // A piece: inside `region` (negative inside) the surface stands `th` proud of the body, rising over its last centimetre.
            void Put(double region, double th, int s)
            {
                if (region >= 0) return;
                double g = d + (t - th - d) * Min(1, 0.3 - region / 0.012);
                if (g < d) { d = g; slot = s; }
            }
            // A small bump sculpted on: buttons, knots, the hood.
            void Lump(double g, int s) { if (g < d) { d = g; slot = s; } }
            double Band(double y0, double y1) => Max(y - y1, y0 - y);
            // Something flat on the front that only the picture shows.
            void Draw(bool on, int s) { if (on && fine && z > 0 && slot != Slot.Skin) slot = s; }
            double Pocket(double cx, double cy, double w, double h) => Rbox(x, y, 0, cx, cy, 0, w, h, 1, 0.012);
            double front = -z;
            double low = Max(0, ArmY - y);
            double armhole = (0.188 + 5 * (low * low) - ax) * 0.8;
            double vest = Max(Band(1.1, 1.575), -armhole, y > 1.52 ? 0.11 - Hypot(x, z) : -1);
            bool plain = v.neckline == Neckline.none;
            switch (v.wear)
            {
                case Outfit.hivis:
                    Put(vest, 0.012, Slot.Wear);
                    if (plain) (over, skin) = (vest, 0);
                    Put(Max(vest, Band(1.2, 1.2 + 0.035)), 0.017, Slot.WearLight);
                    Put(Max(vest, Band(1.34, 1.34 + 0.035)), 0.017, Slot.WearLight);
                    if (!fine) break;
                    Draw(ax < 0.007 && y > 1.1 && y < 1.53, Slot.WearDark);
                    Draw(Abs(Pocket(0.1, 1.44, 0.036, 0.04)) < 0.0025, Slot.WearDark);
                    Draw(d != shirt && Abs(vest + 0.009) < 0.004, Slot.WearDark);
                    break;
                case Outfit.turnout:
                    Put(Max(Band(HemLoose, 1.6), y > 1.5 ? 0.09 - Hypot(x, z) : -1), 0.017, Slot.Top);
                    for (int i = 0; i < 2; i++)
                    {
                        double y0 = i == 0 ? 1.15 : 1.4;
                        Put(Band(y0, y0 + 0.058), 0.021, Slot.Wear);
                        Put(Band(y0 + 0.021, y0 + 0.037), 0.023, Slot.WearLight);
                    }
                    Put(Max(front, ax - 0.034, Band(HemLoose, 1.56)), 0.024, Slot.TopDark);
                    for (int i = 0; i < 3; i++)
                    {
                        double by = i == 0 ? 1.27 : i == 1 ? 1.34 : 1.49;
                        Put(Max(front, ax - 0.048, Band(by, by + 0.022)), 0.033, Slot.WearDark);
                    }
                    Put(Max(Band(1.545, 1.635), Hypot(x, z + 0.01) - 0.15), 0.03, Slot.TopDark);
                    break;
                case Outfit.bartender:
                case Outfit.biker:
                {
                    double open = (v.wear == Outfit.biker ? 0.05 : 0.03) + Max(0, y - 1.3) * 0.45 - ax;
                    double all = Max(vest, z > 0 ? open : -1);
                    Put(all, 0.012, Slot.Wear);
                    if (plain) (over, skin) = (all, 0);
                    if (v.wear == Outfit.bartender)
                        for (int i = 0; i < 3; i++) Lump(Sph(x, y, z, 0.06, i == 0 ? 1.17 : i == 1 ? 1.24 : 1.31, FrontAt(y, v), 0.013), Slot.WearAccent);
                    else
                    {
                        Put(Max(z, Hypot(x, y - 1.36) - 0.085), 0.016, Slot.WearAccent);
                        if (fine && z < 0)
                        {
                            double r = Hypot(x, y - 1.36), up = y - 1.36;
                            bool wing = Abs(up - 0.012 + ax * 0.25) < 0.02 - ax * 0.2 && ax > 0.018;
                            if (r < 0.085 && (Abs(r - 0.072) < 0.005 || wing || Hypot(x, (up + 0.006) * 0.8) < 0.022)) slot = Slot.WearDark;
                        }
                    }
                    bool own = slot == Slot.Wear;
                    if (!own || !fine) break;
                    Draw(Abs(vest + 0.01) < 0.0022, Slot.WearDark);
                    Draw(z > 0 && Abs(open + 0.011) < 0.0022, Slot.WearDark);
                    Draw(Abs(ax - 0.1) < 0.034 && Abs(y - 1.2 - ax * 0.12) < 0.0035, Slot.WearDark);
                    Draw(v.wear == Outfit.biker && Abs(ax - 0.1) < 0.03 && Abs(y - 1.42) < 0.004, Slot.WearLight);
                    break;
                }
                case Outfit.apron:
                    Put(Max(front, ax - 0.13, Band(1.03, 1.42)), 0.01, Slot.Wear);
                    Put(Max(Abs(ax - 0.1) - 0.014, 1.42 - y, -z - 0.06), 0.008, Slot.Wear);
                    for (int s = 1; s >= -1; s -= 2)
                        Put(Max(z + 0.03, Abs(s * x - 0.1 + (1.56 - y) * 0.42) - 0.014, 1.1 - y), 0.008, Slot.Wear);
                    Put(Max(z - 0.09, Band(1.092, 1.116)), 0.009, Slot.Wear);
                    if (z < 0)
                    {
                        WaistHalf(1.1, v, out _, out double deep);
                        double back = -deep + 0.012 * v.belly - 0.012;
                        for (int s = 1; s >= -1; s -= 2) Lump(Ell(x, y, z, s * 0.036, 1.112, back, 0.034, 0.018, 0.012), Slot.Wear);
                        Lump(Sph(x, y, z, 0, 1.105, back - 0.004, 0.014), Slot.WearDark);
                    }
                    Put(Max(front, Abs(x - 0.075) - 0.03, Band(1.3, 1.35)), 0.016, Slot.WearLight);
                    if (!fine) break;
                    Draw(Abs(x - 0.075) < 0.02 && Abs(y - 1.322) < 0.0035, Slot.WearDark);
                    if (slot == Slot.Wear)
                    {
                        Draw(ax < 0.13 && Abs(Max(ax - 0.118, y - 1.408)) < 0.0022, Slot.WearDark);
                        Draw(Abs(Pocket(0, 1.15, 0.075, 0.05)) < 0.003 || (ax < 0.0022 && y > 1.1 && y < 1.2), Slot.WearDark);
                    }
                    break;
                case Outfit.suit:
                {
                    double vee = ax - Max(0, y - 1.34) * 0.42;
                    Put(Max(front, vee, 1.34 - y), 0.004, Slot.WearLight);
                    Put(Max(front, ax - 0.016 - (1.56 - y) * 0.04, Band(1.22, 1.575)), 0.012, Slot.WearAccent);
                    Put(Max(front, Abs(vee - 0.028) - 0.022, 1.3 - y), 0.01, Slot.TopDark);
                    for (int i = 0; i < 2; i++) Lump(Sph(x, y, z, 0, i == 0 ? 1.15 : 1.23, FrontAt(y, v), 0.015), Slot.WearDark);
                    if (!fine) break;
                    if (slot == Slot.WearAccent) Draw((y * 38 + x * 38) % 1 < 0.28, Slot.WearLight);
                    else if (slot == Slot.Top || slot == Slot.TopRing)
                    {
                        Draw(y < 1.32 && Abs(x + 0.004) < 0.0022, Slot.WearDark);
                        Draw(Abs(ax - 0.112) < 0.042 && Abs(y - 1.17) < 0.0035, Slot.WearDark);
                        Draw(Abs(ax - 0.112) < 0.042 && Abs(y - 1.15) < 0.0018, Slot.TopStitch);
                        Draw(Abs(x - 0.115) < 0.026 && Abs(y - 1.405) < 0.004, Slot.WearDark);
                        Draw(Abs(x - 0.115) < 0.02 - (y - 1.409) * 0.5 && y > 1.409 && y < 1.43, Slot.WearLight);
                    }
                    if (z < 0 && ax < 0.0025 && y < 1.2) slot = Slot.WearDark;
                    break;
                }
                case Outfit.cardigan:
                    Put(Max(Max(front, Abs(ax - 0.035) - 0.014, Band(HemLoose, 1.585)), plain ? -1 : 0.004 - Opening(ax, y, z, v.neckline)), 0.009, Slot.TopDark);
                    Put(Max(front, Abs(ax - 0.11) - 0.045, Band(1.11, 1.19)), 0.008, Slot.TopDark);
                    Draw(Abs(ax - 0.11) < 0.045 && Abs(y - 1.176) < 0.0025, Slot.TopStitch);
                    for (int i = !plain && Opening(0.035, 1.455, 0.1, v.neckline) < 0 ? 1 : 0; i < 4; i++)
                        Lump(Sph(x, y, z, 0.035, 1.47 - i * 0.09, FrontAt(1.47 - i * 0.09, v), 0.013), Slot.WearLight);
                    break;
                case Outfit.western:
                {
                    double yoke = 1.475 + Abs(ax - 0.1) * 0.4 - y;
                    Put(Max(yoke, y - 1.585), 0.007, Slot.Wear);
                    Put(Abs(yoke) - 0.007, 0.01, Slot.WearLight);
                    Put(Max(front, ax - 0.016, Band(HemLoose, 1.56)), 0.008, Slot.TopDark);
                    for (int i = 0; i < 5; i++) Lump(Sph(x, y, z, 0, 1.52 - i * 0.09, FrontAt(1.52 - i * 0.09, v), 0.013), Slot.WearLight);
                    Draw(Abs(ax - 0.1) < 0.034 && Abs(y - 1.4 + Abs(ax - 0.1) * 0.3) < 0.004, Slot.WearLight);
                    Put(Max(Band(1.545, 1.62), Hypot(x, z + 0.01) - 0.14), 0.022, Slot.WearAccent);
                    Lump(Ell(x, y, z, 0.03, 1.535, FrontAt(1.53, v) + 0.008, 0.026, 0.034, 0.018), Slot.WearAccent);
                    break;
                }
                case Outfit.quilted:
                {
                    double row = 0.004 * Abs(Math.Sin((y - 1.1) * 40));
                    double gap = z > 0 ? 0.022 + Max(0, y - 1.42) * 0.5 - ax : -1;
                    Put(Max(vest, gap), (v.fem ? 0.007 : 0.017) + row, Slot.Wear);
                    if (fine && slot == Slot.Wear && Abs((((y - 1.1) * 40) / Math.PI) % 1) < 0.07) slot = Slot.WearDark;
                    Put(Max(vest, Abs(gap) - 0.006, front), v.fem ? 0.01 : 0.02, Slot.WearDark);
                    Put(Max(front, ax - 0.012, Band(HemLoose, 1.56)), 0.006, Slot.TopDark);
                    Put(Max(Band(1.55, 1.61), Hypot(x, z + 0.01) - 0.13), 0.018, Slot.TopDark);
                    break;
                }
                case Outfit.sweatshirt:
                    Put(Max(Band(1.565, 1.615), Hypot(x, z + 0.01) - 0.135), 0.018, Slot.TopDark);
                    Put(Band(HemLoose, HemLoose + 0.045), 0.01, Slot.TopDark);
                    Put(Max(front, Abs(x) - 0.09, Band(1.545, 1.565)), 0.006, Slot.TopDark);
                    Draw(Abs(1.545 - y - (0.03 - ax)) < 0.003 && ax < 0.03, Slot.TopStitch);
                    break;
                case Outfit.workwear:
                    Put(Max(front, ax - 0.014, Band(HemLoose, 1.57)), 0.007, Slot.TopDark);
                    for (int i = 0; i < 4; i++) Lump(Sph(x, y, z, 0, 1.5 - i * 0.1, FrontAt(1.5 - i * 0.1, v), 0.01), Slot.WearDark);
                    Put(Max(front, Abs(ax - 0.1) - 0.045, Band(1.31, 1.42)), 0.009, Slot.WearDark);
                    Put(Max(front, Abs(ax - 0.1) - 0.047, Band(1.385, 1.42)), 0.013, Slot.Top);
                    if (fine)
                    {
                        Draw(Abs(Pocket(ax > 0 ? Math.Sign(x) * 0.1 : 0, 1.365, 0.04, 0.05)) < 0.002 && y < 1.385, Slot.TopStitch);
                        for (int s = 1; s >= -1; s -= 2) Draw(Hypot(x - s * 0.1, y - 1.395) < 0.0055, Slot.WearDark);
                        Draw(Abs(x + 0.1) < 0.034 && Abs(y - 1.442) < 0.012, Slot.WearLight);
                        Draw(Abs(x + 0.1) < 0.022 && Abs(y - 1.442 - 0.003 * Math.Sin(x * 420)) < 0.0028, Slot.WearDark);
                    }
                    Put(Max(Band(1.55, 1.61), Hypot(x, z + 0.01) - 0.13), 0.018, Slot.TopDark);
                    break;
                case Outfit.medic:
                {
                    Put(Max(front, ax - 0.014, Band(HemLoose, 1.57)), 0.007, Slot.Top);
                    for (int i = 0; i < 5; i++) Lump(Sph(x, y, z, 0, 1.5 - i * 0.085, FrontAt(1.5 - i * 0.085, v), 0.009), Slot.WearDark);
                    Put(Max(front, Abs(ax - 0.1) - 0.045, Band(1.3, 1.41)), 0.009, Slot.Top);
                    Put(Max(front, Abs(ax - 0.1) - 0.047, Band(1.375, 1.41)), 0.013, Slot.TopDark);
                    if (fine)
                    {
                        Draw(Abs(ax - 0.0165) < 0.0022 && y < 1.55, Slot.TopStitch);
                        Draw(Abs(Pocket(Math.Sign(x) * 0.1, 1.355, 0.041, 0.051)) < 0.0022 && y < 1.375, Slot.TopStitch);
                        for (int s = 1; s >= -1; s -= 2) Draw(Hypot(x - s * 0.1, y - 1.388) < 0.0055, Slot.WearDark);
                        if (z < 0 && Abs(y - 1.5) < 0.0022) slot = Slot.TopStitch;
                    }
                    Put(Max(Abs(z) - 0.036, 0.1 - ax, 1.5 - y), 0.012, Slot.Wear);
                    if (fine && slot == Slot.Wear && (Abs(ax - 0.155) < 0.005 || Abs(ax - 0.175) < 0.005)) slot = Slot.WearAccent;
                    Put(Max(front, Abs(x + 0.1) - 0.056, Band(1.425, 1.465)), 0.012, Slot.Wear);
                    if (fine) Draw(Lettered(ems, x + 0.1, y - 1.445, 0.0068, 0.0066), Slot.WearLight);
                    Put(Max(front, Abs(x - 0.1) - 0.027, y - 1.488, 1.418 - y + Abs(x - 0.1) * 0.9), 0.014, Slot.WearAccent);
                    if (fine) Draw(SixArms(x - 0.1, y - 1.46, 0.017), Slot.Wear);
                    if (fine && z < 0)
                    {
                        if (Lettered(medic, -x, y - 1.385, 0.0145, 0.0205)) slot = Slot.Wear;
                        else if (Lettered(leave, -x, y - 1.47, 0.0068, 0.0078)) slot = Slot.Wear;
                        else if (ax < 0.138 && Abs(y - 1.315) < 0.006) slot = Slot.WearAccent;
                    }
                    Put(Max(Band(1.55, 1.61), Hypot(x, z + 0.01) - 0.13), 0.018, Slot.TopDark);
                    double tube = y > 1.4 ? Abs(ax - 0.062 * Min(1, (y - 1.4) / 0.1)) : ax;
                    Put(Max(front, tube - 0.0085, Band(1.29, 1.6)), 0.024, Slot.WearDark);
                    Lump(Ell(x, y, z, 0, 1.275, FrontAt(1.275, v) + 0.012, 0.024, 0.026, 0.014), Slot.WearLight);
                    Draw(Hypot(x, y - 1.275) < 0.011, Slot.WearDark);
                    break;
                }
                case Outfit.polo:
                    Put(Max(front, ax - 0.014, Band(1.44, 1.6)), 0.007, Slot.TopDark);
                    for (int i = 0; i < 3; i++) Lump(Sph(x, y, z, 0, 1.56 - i * 0.045, FrontAt(1.56 - i * 0.045, v), 0.011), Slot.WearLight);
                    Put(Max(Band(1.55, 1.62), Hypot(x, z + 0.01) - 0.13), 0.02, Slot.TopRing);
                    Draw(Hypot(x - 0.1, (y - 1.42) * 0.8) < 0.009, Slot.WearLight);
                    break;
                case Outfit.hoodie:
                    Lump(Ell(x, y, z, 0, 1.58, -0.11, 0.15, 0.06, 0.07), Slot.TopDark);
                    Put(Max(front, ax - 0.12, Band(1.1, 1.21)), 0.012, Slot.TopDark);
                    Put(Max(front, Abs(ax - 0.035) - 0.006, Band(1.42, 1.575)), 0.01, Slot.WearLight);
                    Draw(Abs(ax - 0.112 + (y - 1.12) * 0.35) < 0.003 && y > 1.11 && y < 1.205, Slot.TopStitch);
                    Draw(ax < 0.085 && Abs(y - 1.203) < 0.002, Slot.TopStitch);
                    break;
                case Outfit.robe:
                {
                    double edge = x - (1.6 - y) * 0.32 + 0.03;
                    Put(Max(front, Abs(edge) - 0.016, 1.15 - y), 0.01, Slot.TopDark);
                    if (fine)
                    {
                        Draw(edge > 0.02 && Abs(edge - 0.03) < 0.0025 && y > 1.15, Slot.TopStitch);
                        Draw(Abs(Pocket(0.11, 1.38, 0.036, 0.036)) < 0.0028, Slot.TopDark);
                    }
                    Put(Band(1.1, 1.15), 0.016, Slot.TopDark);
                    Lump(Ell(x, y, z, 0.1, 1.12, 0.14 + 0.02 * v.belly, 0.04, 0.03, 0.03), Slot.TopDark);
                    break;
                }
                case Outfit.judge:
                {
                    double vee = (ax - 0.014 - Max(0, y - 1.385) * 0.62) * 0.85;
                    double neck = Hypot(x, z + 0.01);
                    bool shirtHere = z > 0 && vee < 0 && y > 1.36;
                    Put(Max(front, vee - 0.02, 1.34 - y), 0.004, Slot.WearLight);
                    Put(Max(Band(1.545, 1.625), neck - 0.135), 0.02, Slot.WearLight);
                    double collar = d;
                    double yoke = 1.475 - y;
                    double fall = Min(1, Max(0, yoke / 0.26));
                    double fold = FoldAt(Math.Atan2(x, z), GownFolds);
                    double gown = Max(1.03 - y, y - 1.6, shirtHere ? -vee : -1, y > 1.5 ? 0.112 - neck : -1);
                    double deep = 0.003 + 0.006 * fall;
                    Put(gown, 0.012 + 0.031 * fall + deep * fold * Min(1, Max(0, yoke / 0.05)), Slot.Top);
                    Put(Max(gown, front, vee - 0.022), 0.017, Slot.Top);
                    if (shirtHere) slot = Slot.WearLight;
                    else if (d < collar || y < 1.5)
                    {
                        slot = Slot.Top;
                        if (fine)
                        {
                            if (yoke > 0.004 && fold < -0.6) slot = Slot.TopRing;
                            if (Abs(yoke) < 0.0024 && (z < 0 || vee > 0.03)) slot = Slot.TopStitch;
                            if (z > 0 && ((ax < 0.0026 && y < 1.36) || Abs(vee - 0.024) < 0.0024)) slot = Slot.TopStitch;
                        }
                    }
                    if (v.fem)
                        for (int i = 0; i < lace.Length; i += 3)
                        {
                            double top = lace[i], end = lace[i + 1];
                            double k = Min(1, Max(0, (top - y) / (top - end)));
                            double frill = Math.Cos(x * 260);
                            double edge = end - 0.006 * frill + 0.25 * ax - y;
                            double tier = Max(front, ax - lace[i + 2] * (0.45 + 0.55 * k), y - top, edge);
                            Put(tier, 0.024 + 0.02 * k + 0.0025 * frill, Slot.WearLight);
                            Draw(tier < 0 && (edge > -0.0055 || (Abs(edge + 0.016) < 0.003 && frill > 0.3)), Slot.WearAccent);
                        }
                    else
                    {
                        double tie = Max(front, ax - 0.018 - Max(0, 1.53 - y) * 0.06, Band(1.362, 1.57), vee - 0.004);
                        Put(tie, 0.013, Slot.WearAccent);
                        Put(Max(front, ax - 0.02, Band(1.525, 1.565)), 0.021, Slot.WearAccent);
                        double point = Max(Max(front, 0.014 + (1.58 - y) * 0.5 - ax, ax - 0.085), Max(1.5 + (0.085 - ax) * 0.2 - y, y - 1.6));
                        Put(point, 0.022, Slot.WearLight);
                        Draw(point < 0 && point > -0.004, Slot.WearDark);
                    }
                    break;
                }
                case Outfit.tank:
                    if (z > 0)
                        for (int i = 0; i < stains.Length; i += 3)
                            if (slot != Slot.Skin && Hypot(x - stains[i], y - stains[i + 1]) + Vnoise(x * 60, y * 60, 0) * 0.012 < stains[i + 2]) slot = Slot.WearDark;
                    break;
            }
            return d;
        }
    }
}
