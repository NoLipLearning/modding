using System;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// Arms and legs, sleeves, trouser legs and shoes (anatomy.ts). x grows outward.
    public sealed partial class Anatomy
    {
        /// How much thicker an officer's arms are than anybody else's (Eric, Jan 2): theirs from outside, and the player's own. Never longer:
        /// every grip is made for the length. 1 is the old game, for the tools that compare with it.
        public static double OfficerArms = 1.18;
        /// At the wrist only half of that, so the glove still fits.
        public static double OfficerWrists => 1 + (OfficerArms - 1) / 2;
        /// The player's own sleeves go further: so close to the lens, the same 18% is hardly seen. The cuffs stay
        /// as they were: wider ones swallow the watch and run into each other on the pistol.
        public static double OwnArms = 1.36;

        double Shoulder(double x, double y, double z, Variant v)
        {
            double k = v.vest ? OfficerArms : 1, arm = Cone(x, y, z, 0, -0.055, 0, 0, -0.3, 0, 0.072 * k, 0.064 * k);
            if (v.bare)
            {
                slot = LimbSkin(cutsUpper, x, y, z);
                return arm;
            }
            bool gown = v.wear == Outfit.judge;
            double sleeve = gown
                ? Cone(x, y, z, 0, -0.025, 0, 0, -0.3, 0, 0.083, 0.081) - 0.003 * Math.Sin(Math.Atan2(x, z) * 8) * Min(1, Max(0, (-0.02 - y) / 0.06))
                : v.longSleeves
                    ? Cone(x, y, z, 0, -0.025, 0, 0, -0.3, 0, 0.08 * k, 0.071 * k)
                    : Cone(x, y, z, 0, -0.03, 0, 0, -0.17, 0, 0.076, 0.071);
            bool none = !v.longSleeves && (v.neckline == Neckline.tank || (v.neckline == Neckline.off && y > -0.075));
            if (!none && sleeve <= arm)
            {
                slot = !v.longSleeves && y < -0.15 ? Slot.TopDark : Slot.Top;
                if (!fine) return sleeve;
                if (gown && y < -0.02 && Math.Sin(Math.Atan2(x, z) * 8) < -0.8) slot = Slot.TopRing;
                if (v.wear == Outfit.quilted)
                {
                    if (y > -0.03) Plaid(x, z);
                    else Plaid(Math.Atan2(x, z) * 0.075, y * 0.8);
                }
                if (v.wear == Outfit.medic)
                {
                    double px = (Math.Atan2(x, z) - Math.PI / 2) * 0.112, py = (y + 0.125) * 0.72;
                    double r = Hypot(px, py);
                    if (r < 0.0665) slot = Slot.WearAccent;
                    if (r < 0.059) slot = SixArms(px, py, 0.047) ? Slot.WearLight : Slot.Wear;
                }
                if (!v.longSleeves)
                {
                    if (v.wear != Outfit.polo) slot = Twin(y + 0.146, Math.Atan2(x, z) * 0.07, 0.004) ? Slot.TopStitch : Slot.Top;
                    else if (Abs(y + 0.158) < 0.003) slot = Slot.WearLight;
                }
                return sleeve;
            }
            slot = Slot.Skin;
            return arm;
        }

        const double BellY = -0.238, Cuff = 0.026;
        /// A judge's sleeve: a wide hollow bell that stops short of the hand, with the shirt's white cuff in it.
        double Bell(double x, double y, double z)
        {
            double a = Math.Atan2(x, z);
            double down = Min(1, Max(0, y / BellY));
            double ripple = Math.Sin(a * 6 + 0.8);
            double cloth = Max(Cone(x, y, z, 0, 0, 0, 0.004, -0.26, -0.004, 0.077, 0.099) - 0.003 * down * ripple, BellY - y);
            double inside = Cone(x, y, z, 0.004, BellY - 0.02, -0.004, 0.002, BellY + 0.05, 0, 0.086, 0.05);
            double bell = Max(cloth, -inside);
            double cuff = Cone(x, y, z, 0, -0.1, 0.003, 0, -0.255 - Cuff, 0.009, 0.062, 0.057);
            if (bell <= cuff)
            {
                slot = y < BellY + 0.012 ? Slot.TopRing : Slot.Top;
                if (fine && ripple < -0.75) slot = Slot.TopRing;
                return bell;
            }
            slot = y < BellY ? Slot.WearLight : Slot.TopRing;
            return cuff;
        }

        double Elbow(double x, double y, double z, Variant v)
        {
            double k = v.vest ? OfficerArms : 1, wrist = v.vest ? OfficerWrists : 1;
            double fore = Cone(x, y, z, 0, 0.0, 0, 0, -0.29, 0.01, 0.063 * k, 0.05 * wrist);
            if (v.bare)
            {
                slot = LimbSkin(cutsFore, x, y, z);
                return fore;
            }
            if (v.wear == Outfit.judge)
            {
                double bell = Bell(x, y, z);
                if (bell <= fore) return bell;
                slot = Slot.Skin;
                return fore;
            }
            if (v.longSleeves)
            {
                double cy = y + Cuff;
                double sleeve = Cone(x, y, z, 0, 0.0, 0, 0, -0.255 - Cuff, 0.009, 0.069 * k, 0.058 * wrist);
                if (sleeve <= fore)
                {
                    slot = v.wear == Outfit.turnout && cy < -0.15 && cy > -0.2 ? Slot.Wear : cy < -0.222 ? Slot.TopDark : Slot.Top;
                    if (fine)
                    {
                        double a = Math.Atan2(x, z) * 0.065;
                        if (v.wear == Outfit.suit)
                        {
                            slot = cy < -0.247 ? Slot.WearLight : Slot.Top;
                            if (Hypot(a - 0.1, (cy + 0.247) % 0.02 + 0.01) < 0.0058 && cy < -0.18 && cy > -0.244) slot = Slot.WearDark;
                        }
                        else if (v.wear == Outfit.turnout && cy < -0.166 && cy > -0.184) slot = Slot.WearLight;
                        else if (v.vest || v.wear == Outfit.western || v.wear == Outfit.workwear || v.wear == Outfit.medic || v.wear == Outfit.quilted)
                        {
                            if (Hypot(a - 0.1, cy + 0.238) < 0.0065) slot = Slot.WearLight;
                            else if (Abs(a - 0.116) < 0.002 && cy < -0.17) slot = Slot.TopStitch;
                        }
                        else if (v.wear == Outfit.robe && Abs(cy + 0.212) < 0.0025) slot = Slot.TopStitch;
                        if (v.wear == Outfit.quilted && cy > -0.222) Plaid(a, y * 0.8);
                    }
                    return sleeve;
                }
            }
            slot = Slot.Skin;
            return fore;
        }

        const double HandK = 1.18;
        double Hand(double x, double y, double z)
        {
            double qx = 0.268 + x / HandK, qy = y / HandK + 0.93, qz = z / HandK + 0.03;
            double palm = Rbox(qx, qy, qz, 0.268, 0.872, 0.04, 0.022, 0.048, 0.043, 0.016);
            double fingers = Rbox(qx, qy, qz, 0.265, 0.808, 0.044, 0.019, 0.036, 0.04, 0.017);
            double thumb = Cone(qx, qy, qz, 0.25, 0.89, 0.072, 0.24, 0.838, 0.098, 0.015, 0.013);
            slot = Slot.Hand;
            return Min(Smin(palm, fingers, 0.012), Smin(palm, thumb, 0.012)) * HandK;
        }

        // ---- legs

        /// The outer seam with its thread, the crease pressed into good trousers, and the big pocket on work ones.
        void LegSeams(double x, double y, double z, bool vest, Outfit wear)
        {
            double a = Math.Atan2(x, z) * 0.09;
            double side = a - 0.141;
            slot = Abs(side) < 0.0022 ? Slot.BottomSeam : Slot.Bottom;
            if (wear == Outfit.robe) return;
            if (wear == Outfit.jogger)
            {
                if (Abs(Abs(side) - 0.011) < 0.004) slot = Slot.WearLight;
            }
            else if (wear == Outfit.suit || wear == Outfit.judge || wear == Outfit.bartender)
            {
                if (Abs(a) < 0.0026) slot = Slot.BottomSeam;
            }
            else if (Twin(side + 0.008, y, 0.0045)) slot = Slot.Stitch;
            if (vest || wear == Outfit.workwear || wear == Outfit.medic || wear == Outfit.hivis)
            {
                double box = Max(Abs(side) - 0.05, y + 0.2, -0.38 - y);
                if (Abs(box) < 0.0032 || (box < 0 && Abs(y + 0.25) < 0.0032)) slot = Slot.BottomSeam;
                else if (box < 0 && Abs(y + 0.258) < 0.0025) slot = Slot.Stitch;
                else if (box < 0 && Hypot(side, (y + 0.235) * 0.6) < 0.006) slot = Slot.Stitch;
            }
        }

        const double Shorts = -0.24;
        double Thigh(double x, double y, double z, Variant v)
        {
            double d = Cone(x, y, z, 0, 0, 0, 0, -0.45, 0.012, 0.097, 0.076);
            if (v.bare)
            {
                slot = LimbSkin(cutsThigh, x, y, z);
                return d;
            }
            if (v.noTrousers)
            {
                double thigh = Cone(x, y, z, 0, 0, 0, 0, -0.45, 0.004, 0.086, 0.062);
                double shorts = Max(Cone(x, y, z, 0, 0, 0, 0, -0.3, 0.004, 0.097, 0.092), Shorts - y);
                slot = shorts < thigh ? (y < Shorts + 0.022 ? Slot.BottomSeam : Slot.Bottom) : Slot.Skin;
                return Min(shorts, thigh);
            }
            slot = x > 0.02 && Abs(z) < 0.006 ? Slot.BottomSeam : Slot.Bottom;
            if (fine) LegSeams(x, y, z, v.vest, v.wear);
            return d;
        }

        const double SoleY = -0.501, LegW = 1.85, LegH = 0.58, HemY = 0.098, ShoeK = 1.17;

        /// Half width at the heel and at the ball, where the ball is, toe height, how far the sole sticks out, how thick it is.
        readonly struct Last
        {
            public readonly double heel, ball, at, toe, welt, sole;
            public Last(double heel, double ball, double at, double toe, double welt, double sole) =>
                (this.heel, this.ball, this.at, this.toe, this.welt, this.sole) = (heel, ball, at, toe, welt, sole);
        }
        static readonly Last[] lasts =
        {
            default,
            new(0.084, 0.098, 0.158, 0.056, 0.012, 0.034), // sneaker
            new(0.088, 0.1, 0.165, 0.062, 0.022, 0.036), // boot
            new(0.076, 0.084, 0.172, 0.044, 0.02, 0.03), // dress
            new(0.072, 0.082, 0.155, 0.04, 0.002, 0.014), // flat
            new(0.088, 0.104, 0.15, 0.062, 0.012, 0.024), // slipper
            new(0.074, 0.09, 0.13, 0.044, 0, 0), // bare
            new(0.08, 0.092, 0.152, 0.05, 0, 0), // sock
            new(0.09, 0.106, 0.174, 0.044, 0.006, 0.036), // sandal
            new(0.088, 0.106, 0.174, 0.044, 0.004, 0.028), // flipflop
        };

        /// A bare foot on a slab, held on by straps that follow the foot.
        double Strapped(double x, double h, double z, Footwear kind)
        {
            ref readonly var l = ref lasts[(int)kind];
            double foot = Max(Shoe(x, h - l.sole, z, Footwear.bare), l.sole - 0.004 - h);
            double bend = x + 0.01 * Max(0, z / 0.2);
            double slab = Max(Cone(bend, 0, z, 0, 0, -0.035, 0, 0, l.at, l.heel, l.ball) - l.welt, h - l.sole, -h);
            double band;
            if (kind == Footwear.sandal)
            {
                double wrap = Abs(h - 0.098 - 0.25 * z);
                band = Min(Abs(z - 0.142) - 0.026, Abs(z - 0.045 + 0.3 * (h - 0.1)) - 0.019);
                band = Min(band, Max(wrap - 0.013, z - 0.03));
            }
            else
            {
                double along = Min(1, Max(0, (0.205 - z) / 0.15));
                band = Max(Abs(x + 0.024 - (x < -0.024 ? -0.066 : 0.112) * along) - 0.013, 0.05 - z, z - 0.212);
            }
            double strap = Max(foot - 0.011, band, l.sole - 0.01 - h);
            double d = Min(foot, slab, strap);
            slot = d == strap ? Slot.Strap : d == slab ? Slot.Slab : Slot.Skin;
            return d;
        }

        /// How far another colour of the shoe is from here (less than nothing: inside it), for a clean edge.
        void Mark(double d, int s)
        {
            if (d >= over) return;
            over = d;
            near = s;
        }

        /// One shoe as drawn: `h` above the ground, z forward. The left foot; the inside of it is at -x.
        double Shoe(double x, double h, double z, Footwear kind)
        {
            if (kind == Footwear.sandal || kind == Footwear.flipflop) return Strapped(x, h, z, kind);
            ref readonly var l = ref lasts[(int)kind];
            double ax = Abs(x);
            double bend = x + 0.01 * Max(0, z / 0.2);
            double plan = Cone(bend, 0, z, 0, 0, -0.035, 0, 0, l.at, l.heel, l.ball);
            double toe = Ell(bend, h, z, 0, l.toe * 0.72, l.at + 0.008, l.ball - 0.002, l.toe, l.ball);
            double heel = Ell(x, h, z, 0, 0.05, -0.034, l.heel - 0.003, 0.068, l.heel - 0.004);
            double instep = Cone(x, h, z, 0, l.toe + 0.052, -0.012, 0, l.toe * 0.8, l.at, 0.066, l.toe * 0.62);
            double upper = Smin(Smin(toe, instep, 0.035), heel, 0.04);
            if (kind != Footwear.flat && kind != Footwear.slipper) upper = Smin(upper, Cone(x, h, z, 0, 0.07, -0.024, 0, 0.16, -0.022, 0.074, 0.076), 0.025);
            if (kind == Footwear.boot) upper = Smin(upper, Ell(bend, h, z, 0, 0.036, l.at + 0.006, l.ball - 0.004, 0.056, l.ball - 0.002), 0.02);
            if (kind == Footwear.slipper) upper += 0.003 * Math.Sin(x * 130) * Math.Sin(h * 130) * Math.Sin(z * 130);
            if (kind == Footwear.bare)
            {
                double toes = Min(
                    Min(Ell(x, h, z, -0.054, 0.034, l.at + 0.098, 0.036, 0.036, 0.05), Ell(x, h, z, 0.004, 0.027, l.at + 0.1, 0.026, 0.028, 0.042)),
                    Min(Ell(x, h, z, 0.048, 0.025, l.at + 0.084, 0.024, 0.026, 0.04), Ell(x, h, z, 0.086, 0.024, l.at + 0.054, 0.022, 0.025, 0.036)));
                upper = Smin(upper, toes, 0.004);
            }
            upper = Max(upper, -h);
            if (l.sole == 0)
            {
                slot = kind == Footwear.sock ? Slot.Strap : Slot.Skin;
                return upper;
            }
            double sole = Max(plan - l.welt, h - l.sole, -h);
            skin = 0;
            over = sole < upper ? sole - upper : sole;
            near = Slot.Sole;
            if (sole < upper)
            {
                slot = Slot.Sole;
                return sole;
            }
            slot = Slot.Shoe;
            bool top = h > l.toe * 0.8;
            if (kind == Footwear.sneaker || kind == Footwear.boot)
                Mark(Max(Max(l.toe * 0.8 - h, 0.03 - z, z - 0.156), Max(ax - (kind == Footwear.boot ? 0.04 : 0.05), Abs((z - 0.03) % 0.042 - 0.011) - 0.011)), Slot.Lace);
            if (kind == Footwear.sneaker) Mark(Max(l.at + 0.052 - z, h - 0.062), Slot.Sole);
            if (kind == Footwear.flat) Mark(Max(0.05 - h, z - 0.13), Slot.Skin);
            if (kind == Footwear.sneaker)
            {
                if (z > l.at + 0.052 && h < 0.062) slot = Slot.Sole;
                else if (top && z > 0.03 && z < 0.156 && ax < 0.05 && (z - 0.03) % 0.042 < 0.022) slot = Slot.Lace;
            }
            else if (kind == Footwear.boot)
            {
                if (top && z > 0.03 && z < 0.156 && ax < 0.04 && (z - 0.03) % 0.042 < 0.02) slot = Slot.Lace;
            }
            else if (kind == Footwear.flat && h > 0.05 && z < 0.13) slot = Slot.Skin;
            return upper;
        }

        double Knee(double x, double y, double z, Variant v, int side)
        {
            double h = (y - SoleY) * LegH;
            const double hem = SoleY + HemY / LegH;
            double leg = Cone(x, y, z, 0, 0, 0.004, 0, -0.415, -0.008, 0.0665, 0.0635);
            double cuff = Max(Cone(x, y, z, 0, hem + 0.012, -0.004, 0, hem + 0.05, -0.006, 0.068, 0.064), hem - y);
            double shin = Max(Smin(leg, cuff, 0.012), hem - y);
            double foot = 1e9;
            if (h < 0.2) foot = Shoe(x * LegW / ShoeK, h / ShoeK, z * LegW / ShoeK, v.Foot(side)) * ShoeK / 1.3;
            int shoe = slot;
            if (v.bare)
            {
                slot = foot < leg ? shoe : LimbSkin(cutsShin, x, y, z);
                return Smin(foot, Max(leg, 0.06 / LegH + SoleY - y), 0.02);
            }
            if (v.noTrousers)
            {
                double calf = Smin(Cone(x, y, z, 0, 0, 0.004, 0, -0.415, 0, 0.054, 0.036), Ell(x, y, z, 0, -0.15, -0.014, 0.05, 0.13, 0.05), 0.02);
                slot = foot < calf ? shoe : Slot.Skin;
                return Min(foot, calf);
            }
            if (foot < shin)
            {
                slot = shoe;
                return foot;
            }
            slot = v.wear == Outfit.turnout && y > hem + 0.07 && y < hem + 0.16 ? Slot.Wear : y < hem + 0.045 ? Slot.BottomHem : Slot.Bottom;
            if (!fine) return shin;
            if (slot != Slot.Wear)
            {
                LegSeams(x, y - 0.45, z, false, v.wear == Outfit.workwear || v.wear == Outfit.medic || v.wear == Outfit.hivis ? Outfit.tee : v.wear);
                if (v.wear != Outfit.suit && v.wear != Outfit.judge && v.wear != Outfit.robe && Abs(y - hem - 0.05) < 0.0035) slot = Slot.Stitch;
            }
            if (v.wear == Outfit.turnout && y > hem + 0.1 && y < hem + 0.13) slot = Slot.WearLight;
            return shin;
        }
    }
}
