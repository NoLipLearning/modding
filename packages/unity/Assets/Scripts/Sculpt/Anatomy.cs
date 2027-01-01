using System;
using System.Collections.Generic;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// The sculpted anatomy: how far a spot is from each part of a body, and what is there (anatomy.ts, which says why each
    /// number is what it is; hatLine.ts). One thread uses one of these: a sample leaves its slot and edges behind in it.
    public sealed partial class Anatomy
    {
        /// Slot of the last sample.
        public int slot;
        /// How far that spot is from the hair, beard or neckline there, and from the skin: their edge is where they meet.
        public double over = 1, skin = 1;
        /// On a shoe: which of its other colours that nearest edge belongs to.
        public int near;
        /// On while the clothes' picture is made: threads and edges too thin for the sculpt show then.
        public bool fine;

        // ---- head
        const double HeadK = 1.22, HeadUp = 0.013, HeadCentre = 1.82 + HeadUp - 1.65;
        const double EyeX = 0.042, EyeY = 1.7;

        // ---- under a hat (hatLine.ts)
        static double Pressed(Cover cover, double y, double z)
        {
            double h = y - 0.262 - 0.11 * (z - 0.13);
            double past = cover == Cover.crown ? -0.006 - h : Abs(h - 0.012) - 0.018;
            double swell = cover == Cover.band && h > 0.012 ? 0.45 : 0.8;
            return 0.01 + swell * Max(0, past);
        }

        double Head(double x, double y, double z, Variant v)
        {
            double mx = x / HeadK, my = 1.7 + (y - 1.82 - HeadUp) / HeadK, mz = -0.004 + (z - 0.01) / HeadK;
            double ax = Abs(mx);
            bool f = v.fem;
            double head = Smin(
                Ell(mx, my, mz, 0, 1.7, -0.004, 0.098, 0.112, 0.106),
                f ? Ell(mx, my, mz, 0, 1.628, 0.024, 0.066, 0.054, 0.076) : Ell(mx, my, mz, 0, 1.618, 0.026, 0.078, 0.06, 0.082),
                0.045);
            head = f
                ? Smin(head, Cone(mx, my, mz, 0, 1.698, 0.098, 0, 1.662, 0.118, 0.011, 0.017), 0.014)
                : Smin(head, Cone(mx, my, mz, 0, 1.702, 0.098, 0, 1.65, 0.128, 0.015, 0.026), 0.016);
            if (!f)
            {
                head = Smin(head, Cone(ax, my, mz, 0.01, 1.742, 0.096, 0.05, 1.74, 0.088, 0.016, 0.013), 0.016);
                head = Smin(head, Cone(ax, my, mz, 0.05, 1.74, 0.088, 0.075, 1.738, 0.058, 0.013, 0.006), 0.012);
            }
            double skull = head; // what a hat sits on: no cheeks, no ears
            head = Smin(head, Sph(ax, my, mz, 0.052, 1.662, 0.082, 0.024), 0.02);
            if (v.old)
            {
                head = Smin(head, Sph(ax, my, mz, 0.058, 1.622, 0.052, 0.032), 0.02);
                head = Smin(head, Ell(mx, my, mz, 0, 1.588, 0.02, 0.05, 0.03, 0.055), 0.03);
                head = Smin(head, Sph(mx, my, mz, 0, 1.66, 0.118, 0.022), 0.012);
            }
            if (!(f && v.hair == HairStyle.@long)) head = Smin(head, Ell(ax, my, mz, 0.1, 1.682, -0.006, 0.016, 0.033, 0.024), 0.008);

            double hair = 1e9;
            double past = 1.758 - ax * ax * 7 - my;
            double cut = Min(past, Max(past - 0.06, mz - 0.045), Max(past - 0.12, mz + 0.02));
            if (v.hair == HairStyle.@short || v.hair == HairStyle.@long || v.hair == HairStyle.bun)
                hair = Max(Ell(mx, my, mz, 0, 1.732, -0.016, 0.111, 0.116, 0.123), cut);
            else if (v.hair == HairStyle.buzz) hair = Max(Ell(mx, my, mz, 0, 1.708, -0.006, 0.103, 0.118, 0.113), cut);
            else if (v.hair == HairStyle.curly) hair = Max(Ell(mx, my, mz, 0, 1.742, -0.02, 0.124, 0.124, 0.128), cut);
            if (v.hair == HairStyle.curly && f)
            {
                double knobs = 0.007 * Math.Sin(mx * 95) * Math.Sin(my * 95) * Math.Sin(mz * 95 + 1);
                double puff = Ell(mx, my, mz, 0, 1.735, -0.03, 0.138, 0.13, 0.13) + knobs;
                double open = Max(Ell(mx, my, mz, 0, 1.672, 0.115, 0.096, 0.096, 0.13), -(mz - 0.005));
                hair = Max(puff, -open);
            }
            if (v.hair == HairStyle.set)
            {
                double waves = 0.0045 * Math.Sin(my * 120 + ax * 40) * Math.Cos(mx * 70) * (mz > -0.12 ? 1 : 0.6);
                double puff = Ell(mx, my, mz, 0, 1.752, -0.022, 0.122, 0.112, 0.12) + waves;
                double open = Max(Ell(mx, my, mz, 0, 1.672, 0.11, 0.094, 0.098, 0.13), -(mz - 0.012));
                hair = Max(puff, -open, 1.655 - my);
            }
            else if (v.hair == HairStyle.crop)
            {
                hair = Max(Ell(mx, my, mz, 0, 1.728, -0.016, 0.109, 0.112, 0.119), cut);
                hair = Smin(hair, Ell(mx, my, mz, -0.03, 1.79, 0.062, 0.062, 0.022, 0.04), 0.02);
                hair = Min(hair, Max(Ell(ax, my, mz, 0.094, 1.7, 0.03, 0.014, 0.035, 0.022), 1.672 - my));
            }
            else if (v.hair == HairStyle.bob)
            {
                hair = Max(Ell(mx, my, mz, 0, 1.732, -0.016, 0.114, 0.114, 0.123), cut);
                double sides = Ell(mx, my, mz, 0, 1.672, -0.012, 0.13, 0.115, 0.112);
                double face = Max(ax - 0.088, -(mz - 0.0), my - 1.77);
                hair = Min(hair, Max(sides, -face, 1.612 - my, mz - 0.062));
                hair = Smin(hair, Ell(mx, my, mz, 0.022, 1.786, 0.046, 0.06, 0.03, 0.05), 0.02);
            }
            if (v.hair == HairStyle.@short) hair = Smin(hair, Ell(mx, my, mz, 0.022, 1.806, 0.058, 0.062, 0.03, 0.05), 0.02);
            if (v.hair == HairStyle.@long && f)
            {
                double fall = Ell(mx, my, mz, 0, 1.63, -0.03, 0.128, 0.175, 0.112);
                double face = mz - 0.04;
                double chin = Max(ax - 0.072, -0.045 - mz, my - 1.672);
                hair = Min(hair, Max(fall, face, -chin));
            }
            else if (v.hair == HairStyle.@long) hair = Min(hair, Ell(mx, my, mz, 0, 1.655, -0.072, 0.1, 0.092, 0.05));
            var hatted = v.under != Cover.none;
            if (v.hair == HairStyle.bun)
                hair = f
                    ? Smin(hair, hatted ? Sph(mx, my, mz, 0, 1.655, -0.125, 0.052) : Sph(mx, my, mz, 0, 1.79, -0.135, 0.062), 0.02)
                    : hatted
                        ? Smin(hair, Sph(mx, my, mz, 0, 1.662, -0.118, 0.036), 0.012)
                        : Min(hair, Sph(mx, my, mz, 0, 1.79, -0.125, 0.05));
            if (hatted) hair = -Smin(-hair, Pressed(v.under, y - 1.65, z) / HeadK - skull, 0.012);
            double hat = 1e9;
            if (v.hair == HairStyle.cap)
                hat = Min(Max(Ell(mx, my, mz, 0, 1.724, -0.01, 0.11, 0.118, 0.122), -(my - 1.748)), Rbox(mx, my, mz, 0, 1.752, 0.12, 0.068, 0.005, 0.06, 0.004));
            double beard = 1e9;
            if (v.beard)
                beard = Max(
                    Min(Ell(ax, my, mz, 0, 1.598, 0.047, 0.082, 0.056, 0.072), Cone(ax, my, mz, 0.004, 1.634, 0.106, 0.036, 1.629, 0.096, 0.01, 0.008)),
                    -Ell(ax, my, mz, 0, 1.606, 0.1, 0.034, 0.016, 0.04));
            else if (v.stache) beard = Cone(ax, my, mz, 0.004, 1.634, 0.107, 0.04, 1.627, 0.096, 0.011, 0.009);
            double neck = Cone(x, y, z, 0, 1.622, 0.008, 0, 1.78, 0, 0.052, 0.062);

            double dHead = head * HeadK;
            double bare = Smin(dHead, neck, 0.02);
            double dHair = hair * HeadK, dHat = hat * HeadK, dBeard = beard * HeadK;
            over = Min(dHair, dHat, dBeard);
            skin = bare;
            double d = Min(bare, over);
            if (d > 0.05)
            {
                slot = Slot.Skin;
                return d;
            }
            if (dHat <= dHair && dHat <= dBeard && dHat < bare) slot = Slot.Hat;
            else if (dHair < bare && dHair <= dBeard) slot = mz > 0.06 && my < 1.74 ? Slot.HairDim : Slot.Hair;
            else if (dBeard < bare) slot = Slot.Hair;
            else if (neck < dHead) slot = y > 1.6 || (z < -0.004 && Hypot(x, z - 0.008) > 0.03) ? Slot.Skin : Slot.Flesh;
            else
            {
                slot = Slot.Skin;
                if (mz > 0.06)
                {
                    double ex = ax - EyeX - 0.004, ey = my - EyeY + 0.002;
                    double e = (ex * ex) / (0.0175 * 0.0175) + (ey * ey) / (0.024 * 0.024);
                    double browY = 1.75 - (0.07 - ax) * 0.08;
                    if (e < 1) slot = Slot.Pupil;
                    else if (Abs(my - browY) < 0.009 && ax > 0.018 && ax < 0.078) slot = Slot.Brow;
                    else if (mz > 0.07 && ax < 0.036 && Abs(my - (1.608 + ax * ax * 4)) < 0.0095) slot = Slot.Mouth;
                }
            }
            return d;
        }

        // ---- bare skin, cut by glass

        /// Cuts, five numbers each: where (across the skin, height), half its length, how it slants, how far it has run down.
        static readonly double[]
            cutsFront = { -0.1, 1.46, 0.05, 0.5, 0.2, 0.07, 1.36, 0.06, -0.35, 0.24, -0.04, 1.22, 0.045, 0.2, 0.14, 0.14, 1.24, 0.03, 0.8, 0.13 },
            cutsBack = { 0.08, 1.45, 0.06, 0.4, 0.22, -0.09, 1.3, 0.045, -0.5, 0.16 },
            cutsHips = { 0.13, 1.02, 0.03, 0.4, 0.12 },
            cutsUpper = { 0.03, -0.12, 0.035, 0.6, 0.14, -0.1, -0.2, 0.03, -0.4, 0.1 },
            cutsFore = { 0.02, -0.06, 0.04, -0.5, 0.2, 0.09, -0.12, 0.035, 0.5, 0.15, -0.09, -0.16, 0.03, 0.3, 0.12 },
            cutsThigh = { 0.03, -0.14, 0.05, 0.4, 0.24, -0.12, -0.26, 0.03, -0.3, 0.14 },
            cutsShin = { 0.02, -0.08, 0.04, 0.3, 0.28, 0.1, -0.16, 0.03, -0.5, 0.18 };

        static int SkinAt(double[] cuts, double u, double y)
        {
            for (int i = 0; i < cuts.Length; i += 5)
            {
                double cy = cuts[i + 1], half = cuts[i + 2], run = cuts[i + 4];
                double du = u - cuts[i];
                if (Abs(du) < half && Abs(y - cy - du * cuts[i + 3]) < 0.011) return Slot.Wear;
                double down = cy - y;
                if (down > 0 && down < run && Abs(du - 0.007 * Math.Sin(y * 38)) < 0.013 - 0.006 * (down / run)) return Slot.Wear;
                if (Hypot(du, (y - cy + 0.03) * 0.8) + Vnoise(u * 45, y * 45, 1) * 0.03 < half * 0.95) return Slot.WearDark;
            }
            return Slot.Skin;
        }
        static int LimbSkin(double[] cuts, double x, double y, double z) => SkinAt(cuts, Math.Atan2(x, z) * 0.07, y);

        // ---- threads and checks

        /// Is `d` (from the middle of a seam) on one of its two rows of stitches? `along` breaks them into threads.
        static bool Twin(double d, double along, double gap = 0.006) =>
            Abs(Abs(d) - gap) < 0.0022 && Abs((along * 62) % 1 + 1) % 1 < 0.72;

        void Plaid(double u, double w)
        {
            double a = (u * 17 + 50) % 1, b = (w * 17 + 50) % 1;
            if (Abs(a - 0.75) < 0.035 || Abs(b - 0.75) < 0.035) slot = Slot.WearLight;
            else if (a < 0.4 || b < 0.4) slot = Slot.TopDark;
            if (a < 0.4 && b < 0.4) slot = Slot.TopStitch;
        }

        // ---- torso and pelvis

        const double HemTucked = 1.045, HemLoose = 0.99;
        const double TrunkToHips = 1.36 / 1.5, BeltY = 1.06;

        /// A rounded oval outline (half sizes `hx`, `hz`).
        static double Oval(double x, double z, double hx, double hz)
        {
            double r = hz * 0.94;
            double qx = Abs(x) - hx + r, qz = Abs(z) - hz + r;
            return Hypot(Max(qx, 0), Max(qz, 0)) + Min(Max(qx, qz), 0) - r;
        }
        static void WaistHalf(double y, Variant v, out double wide, out double deep)
        {
            int b = v.belly;
            double down = Min(1, Max(0, (1.17 - y) / 0.13));
            double flare = down * down * (3 - 2 * down);
            bool girl = v.fem && !v.old;
            wide = 0.168 + 0.014 * b - (girl ? 0.028 : 0) + (girl ? 0.018 : 0.004) * flare;
            deep = 0.106 + 0.026 * b - 0.006 * b * flare;
        }

        /// A woman's chest by size, then an older woman's: distance from the middle, height, depth, roundness.
        static readonly double[] bust = { 0.082, 1.36, 0.066, 0.076, 0.084, 1.352, 0.08, 0.081, 0.086, 1.344, 0.094, 0.086, 0.082, 1.3, 0.076, 0.084 };

        /// The bare trunk (shirt surface), without anything worn over it.
        static double Trunk(double x, double y, double z, Variant v)
        {
            double ax = Abs(x);
            int b = v.belly;
            WaistHalf(y, v, out double wx, out double wz);
            double hem = v.loose ? HemLoose : HemTucked;
            double hang = v.loose ? 0.017 * Min(1, Max(0, (1.16 - y) / 0.1)) : 0;
            double waist = Max(Oval(x, z - 0.012 * b, wx, wz) - hang, hem - y, y - 1.3);
            double t = Smin(Rbox(x, y, z, 0, 1.44, 0, v.fem ? 0.212 : 0.234, 0.15, 0.128, 0.09), waist, 0.08);
            if (v.loose && y < 1.12)
            {
                double k = TrunkToHips;
                double past = HipShape(ax * k, BeltY + (y - 1.061) * 0.9, z * k, v, Oval(x, z - 0.012 * b, wx, wz) * k) / k - 0.018;
                t = Smin(t, Max(past, hem - y, y - 1.1), 0.03);
            }
            t = Smin(t, Cone(ax, y, z, 0.035, 1.575, -0.015, 0.215, 1.55, -0.01, 0.062, 0.056), 0.06);
            if (v.old) t = Smin(t, Ell(x, y, z, 0, 1.5, -0.085, 0.15, 0.1, 0.075), 0.06);
            if (v.fem)
            {
                int at = (v.old ? 3 : v.bust < 0 ? 1 : v.bust) * 4;
                double bx = bust[at], by = bust[at + 1], bz = bust[at + 2], r = bust[at + 3];
                double left = Cone(x, y, z, bx * 0.8, by + 0.11, 0.055, bx, by, bz + 0.01 * b, 0.055, r);
                double right = Cone(-x, y, z, bx * 0.8, by + 0.11, 0.055, bx, by, bz + 0.01 * b, 0.055, r);
                t = Smin(t, Smin(left, right, 0.07), 0.07);
            }
            return t;
        }

        static double FrontBack(double z, double at, double front, double back) => Min(Max(front, at - z), Max(back, z - at));

        /// The neck opening of a woman's top: negative inside it, else the distance to its edge.
        static double Opening(double ax, double y, double z, Neckline cut)
        {
            switch (cut)
            {
                case Neckline.v: return FrontBack(z, -0.03, Max((ax - 0.012 - (y - 1.425) * 0.72) * 0.81, 1.42 - y), 1.565 - y);
                case Neckline.blouse: return FrontBack(z, -0.03, Max((ax - 0.008 - (y - 1.45) * 0.62) * 0.85, 1.445 - y), 1.58 - y);
                case Neckline.scoop: return FrontBack(z, -0.03, (Hypot(ax / 0.125, (y - 1.6) / 0.165) - 1) * 0.125, 1.56 - y);
                case Neckline.square: return FrontBack(z, -0.03, Max(ax - 0.118, 1.462 - y), 1.55 - y);
                case Neckline.tank:
                    return Min(FrontBack(z, -0.02, (Hypot(ax / 0.105, (y - 1.6) / 0.15) - 1) * 0.105, 1.53 - y), Max(0.158 + Max(0, 1.5 - y) * 0.9 - ax, 1.4 - y));
                default: return 1.468 + (z < 0 ? 0.02 : 0) - y; // off the shoulder
            }
        }

        /// The shirt itself, with the neckline cut out of it.
        double Shirt(double x, double y, double z, Variant v, double t)
        {
            double ax = Abs(x);
            var cut = v.neckline;
            if (cut != Neckline.none)
            {
                double o = Opening(ax, y, z, cut);
                over = -o;
                skin = 0;
                if (o < 0)
                {
                    slot = Slot.Skin;
                    return t + Min(0.008, -o);
                }
                double wide = cut == Neckline.blouse ? 0.036 : cut == Neckline.off ? 0.045 : 0.018;
                double thick = cut == Neckline.blouse ? 0.013 : cut == Neckline.off ? 0.012 : 0.007;
                if (o < wide)
                {
                    slot = Slot.TopDark;
                    return t - thick - (cut == Neckline.off ? 0.005 * Math.Sin(Math.Atan2(x, z) * 26) : 0);
                }
                if (cut == Neckline.blouse && z > 0 && ax < 0.011)
                {
                    slot = Slot.TopDark;
                    return t - 0.004;
                }
            }
            double hem = v.loose ? HemLoose : HemTucked;
            if (cut == Neckline.none && y > 1.585 && ax < 0.078) slot = Slot.TopRing;
            else if (v.shirt == 1 && Math.Floor((y + 1) * 14) % 2 == 0 && y > 1.1 && y < 1.55) slot = Slot.TopRing;
            else if (v.shirt == 2 && v.wear != Outfit.hoodie && z > 0 && ax < 0.008 && y < 1.585) slot = Slot.TopDark;
            else if (v.loose && y < hem + (v.shirt == 2 ? 0.05 : 0.02)) slot = v.shirt == 2 ? Slot.TopDark : Slot.TopRing;
            else if (!v.vest && Abs(ax - 0.205) < 0.006 && y < 1.5 && Abs(z) < 0.04) slot = Slot.TopRing;
            else slot = Slot.Top;
            if (fine && !v.vest)
            {
                bool stitched = v.wear != Outfit.turnout && v.wear != Outfit.robe && v.wear != Outfit.judge;
                if (stitched && v.loose && v.shirt != 2 && Twin(y - hem - 0.026, x, 0.004)) slot = Slot.TopStitch;
                else if (v.shirt == 2 && v.wear != Outfit.hoodie && z > 0 && ax < 0.011 && y < 1.585)
                    slot = ax < 0.004 && Math.Floor(y * 130) % 2 != 0 ? Slot.WearLight : Slot.TopDark;
                else if (v.wear == Outfit.quilted) Plaid(x, y);
            }
            return t;
        }

        double Spine(double x, double y, double z, Variant v)
        {
            double t = Trunk(x, y, z, v);
            if (v.bare)
            {
                slot = SkinAt(z > 0 ? cutsFront : cutsBack, x, y);
                return t + 0.02 * Max(0, Min(1, (1.12 - y) / 0.07));
            }
            if (v.vest)
            {
                double plate = Rbox(x, y, 0, 0, 1.41, 0, 0.243, 0.19, 1, 0.075);
                double belly = plate < 0 ? t - 0.016 * Min(1, 0.3 - plate / 0.012) : 1;
                double vd = Min(Rbox(x, y, z, 0, 1.41, 0, 0.243, 0.19, 0.14, 0.075), belly);
                if (vd < t)
                {
                    slot = Slot.Vest;
                    if (fine)
                    {
                        double row = (y - 1.235) % 0.042;
                        bool web = y > 1.235 && y < 1.4 && Abs(x) < 0.18 && row < 0.02;
                        if (web && (row < 0.0035 || row > 0.0165 || Abs(Abs(x) % 0.045 - 0.0225) < 0.0022)) slot = Slot.WearDark;
                        if (Abs(Rbox(x, y, 0, 0, 1.4, 0, 0.196, 0.172, 1, 0.05)) < 0.0028) slot = Slot.WearDark;
                    }
                    return vd;
                }
                if (fine && z > 0)
                {
                    double s = Shirt(x, y, z, v, t);
                    if (Abs(Abs(x) - 0.017) < 0.0018) slot = Slot.TopStitch;
                    if (Hypot(x, (y + 0.02) % 0.062 - 0.03) < 0.006) slot = Slot.WearLight;
                    return s;
                }
            }
            double tuck = v.loose || z < 0 ? 0 : 0.015 * Max(0, Min(1, (1.115 - y) / 0.06));
            double d = Shirt(x, y, z, v, tuck != 0 ? Trunk(x, y, z + tuck, v) : t);
            return v.wear != Outfit.none && v.wear != Outfit.tee ? WearOver(x, y, z, v, t, d) : d;
        }

        /// One round hip over each leg, a seat behind, and the waist (`round`) blended into them.
        static double HipShape(double ax, double y, double z, Variant v, double round)
        {
            double girl = v.fem ? 0.012 : 0;
            double pelvis = Ell(ax, y, z, 0.082 + girl * 0.4, 0.925, 0.002, 0.099 + girl, 0.13, 0.1);
            pelvis = Smin(pelvis, Ell(ax, y, z, 0.06, 0.95, -0.036, 0.085 + girl, 0.085, 0.076 + girl), 0.03);
            return Smin(pelvis, Max(round, 0.96 - y, y - 1.085), 0.07);
        }

        /// Trousers: the front fly and pockets, and behind the yoke and two patch pockets, all sewn in thread.
        void Trousers(double x, double y, double z, Variant v)
        {
            slot = Slot.Bottom;
            if (!fine) return;
            if (v.wear == Outfit.robe || v.wear == Outfit.judge)
            {
                if (y > 0.94) slot = Slot.Top;
                return;
            }
            double ax = Abs(x);
            if (z > 0)
            {
                double fly = y > 0.945 ? Abs(x - 0.022) : Abs(Hypot(x, y - 0.945) - 0.022) + (x < 0 ? 1 : 0);
                double mouth = Hypot((ax - 0.19) / 0.085, (y - 1.055) / 0.075) - 1;
                if (ax < 0.0018 && y < 1.045) slot = Slot.BottomSeam;
                else if (fly < 0.0022) slot = Slot.Stitch;
                else if (Abs(mouth) < 0.03) slot = Slot.BottomSeam;
                else if (Abs(mouth - 0.1) < 0.025) slot = Slot.Stitch;
            }
            else
            {
                double patch = Max(Abs(ax - 0.085) - 0.042, y - 1.0, 0.915 + Abs(ax - 0.085) * 0.35 - y);
                if (ax < 0.002) slot = Slot.BottomSeam;
                else if (Abs(patch) < 0.0025) slot = Slot.BottomSeam;
                else if (Abs(patch + 0.007) < 0.0019) slot = Slot.Stitch;
                else if (Abs(y - 1.022 + (0.1 - ax) * 0.12) < 0.0022) slot = Slot.Stitch;
            }
        }

        double Hips(double x, double y, double z, Variant v)
        {
            double ax = Abs(x);
            int b = v.belly;
            WaistHalf(1.05 + (y - BeltY) / 0.9 + 0.011, v, out double wx, out double wz);
            double waistZ = wz * TrunkToHips;
            double round = Oval(x, z - 0.011 * b, wx * TrunkToHips, waistZ);
            double pelvis = HipShape(ax, y, z, v, round);
            if (v.loose) pelvis += 0.03 * Min(1, Max(0, (y - 0.965) / 0.045));
            if (v.bare)
            {
                slot = SkinAt(cutsHips, x, y);
                return pelvis;
            }
            if (v.loose)
            {
                Trousers(x, y, z, v);
                return pelvis;
            }
            if (v.wear == Outfit.western)
            {
                double plate = Ell(x, y, z, 0, BeltY, waistZ + 0.014 + 0.011 * b, 0.052, 0.036, 0.016);
                if (plate < pelvis)
                {
                    slot = Slot.Buckle;
                    return plate;
                }
            }
            double half = v.vest ? 0.026 : 0.017;
            double belt = Max(Min(round, pelvis) - 0.01 - 0.003 * b, Abs(y - BeltY) - half);
            if (belt < pelvis)
            {
                bool mid = z > 0.06 && ax < 0.021;
                slot = mid ? Slot.Buckle : Slot.Belt;
                if (fine && !v.vest)
                {
                    if (mid && ax < 0.013 && Abs(y - BeltY) < 0.009 && Abs(y - BeltY) > 0.0022) slot = Slot.Belt;
                    else if (!mid && (Abs(ax - 0.095) < 0.007 || (z < 0 && ax < 0.007))) slot = Slot.Bottom;
                }
                return belt;
            }
            Trousers(x, y, z, v);
            return pelvis;
        }
    }
}
