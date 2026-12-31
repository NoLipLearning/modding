using System;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// The colours of a look, three numbers for each slot, as light adds up (palette.ts).
    public static class Palette
    {
        const int White = 0xf0f0ec;
        public const int GownBlack = 0x222224;
        public static readonly int[] ApronColours = { 0x3e6a3a, 0x8a6a3a, 0xe8e4da, 0x2f4a6e };

        static int Each(Func<int, double> channel)
        {
            int C(int s) => (int)Math.Floor(channel(s) + 0.5);
            return (C(16) << 16) | (C(8) << 8) | C(0);
        }
        public static int Shade(int hex, double f) => Each(s => Max(0, Min(255, ((hex >> s) & 255) * f)));
        static int Mix(int a, int b, double t) => Each(s => ((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
        static int Tint(uint seed, int salt, params int[] list) => list[(int)(((seed >> salt) ^ salt) % list.Length)];
        static int Pick(uint h, uint salt, params int[] list) => list[(int)((unchecked((h ^ (salt * 0x9e3779b1)) * 2246822519) >> 8) % (uint)list.Length)];

        static int[] Worn(Look c, uint h)
        {
            int a;
            switch (c.outfit)
            {
                case Outfit.hivis: return new[] { 0xd8f020, 0x9aaa18, 0xc8ccd4, 0xc8ccd4 };
                case Outfit.turnout: return new[] { 0xd9ee2a, 0x1c1c20, 0xdfe4ea, 0xb98a2c };
                case Outfit.medic: return new[] { 0x1d3f7c, 0x15181f, 0xf4f4f0, 0xe0ac2c };
                case Outfit.judge: return new[] { GownBlack, 0x08080a, White, c.woman ? 0x9c9ca2 : Tint(h, 5, 0x8a1f24, 0x27406e, 0x2a2a2a) };
                case Outfit.bartender: return new[] { 0x18181c, 0x0c0c0e, White, 0xbfa458 };
                case Outfit.biker: return new[] { 0x2a1c12, 0x140e08, 0xc8c8c8, 0xc8a040 };
                case Outfit.western: return new[] { Shade(c.top, 0.42), Shade(c.top, 0.3), 0xf4efe2, 0xb8322a };
                case Outfit.quilted:
                    a = Tint(h, 3, 0x4a5238, 0x5a3a2c, 0x3c4a46);
                    return new[] { a, Shade(a, 0.7), 0xe8e4da, 0xbfa458 };
                case Outfit.workwear: return new[] { c.top, Shade(c.top, 0.72), 0xe8e4da, 0x4a3a28 };
                case Outfit.apron:
                    a = Tint(h, 3, 0x3e6a3a, 0x8a6a3a, 0xe8e4da, 0x2f4a6e);
                    return new[] { a, Shade(a, 0.75), White, White };
                case Outfit.suit: return new[] { c.top, 0x15161a, White, Tint(h, 5, 0xa02a2a, 0x2a4a8a, 0x6a2a6a, 0x2a2a2a) };
                case Outfit.tank: return new[] { c.top, Mix(Shade(c.top, 0.72), 0x8a6a3a, 0.25), White, White };
                default: return new[] { c.top, Shade(c.top, 0.7), 0xe8e4da, 0xe8e4da };
            }
        }

        /// Shoe, sole and laces.
        static (int shoe, int sole, int lace) Shoes(Look c, uint h)
        {
            const int lace = 0xe8e6de;
            if (c.vest) return (0x1a1a1e, 0x0a0a0c, 0x3a3a40);
            switch (c.outfit)
            {
                case Outfit.western: return (0x6a3a20, 0x2a170c, 0x6a3a20);
                case Outfit.workwear:
                case Outfit.hivis: return (0xa0703a, 0x3a2414, 0xd8b030);
                case Outfit.turnout: return (0x1d1d20, 0xd8b030, 0xd8b030);
                case Outfit.medic: return (0x1a1a1e, 0x0a0a0c, 0x3a3a40);
                case Outfit.judge: return (0x161616, 0x0a0a0a, lace);
                case Outfit.biker: return (0x1c1a1a, 0x0c0c0c, 0x5a5a5a);
                case Outfit.suit:
                case Outfit.bartender:
                case Outfit.cardigan:
                    return c.woman ? (Pick(h, 2, 0x8a1f2a, 0x1c1c1e, 0x3a4a6a), 0x2a1c14, lace) : (Pick(h, 2, 0x2a2220, 0x6a3418), 0x0c0806, lace);
                case Outfit.robe:
                    int fluff = Pick(h, 7, 0xf0b0c8, 0xf0f0ec, 0x7a5a3a);
                    return (fluff, Shade(fluff, 0.6), lace);
                default:
                    int shoe = Pick(h, 2, 0x26262a, 0xe2e0d8, 0xb02a2a, 0x2a4a8a, 0x3a6a4a, 0x26262a);
                    return (shoe, 0xf0eee6, shoe == 0xe2e0d8 ? 0x5a6a8a : 0xf4f2ea);
            }
        }

        /// The inside of a wound, from Slot.Flesh on.
        static int[] Wound()
        {
            if (!Gore.Shown.oldest) return new[] { 0x8e0808, 0xc41a1a, 0x220000, 0x3a0303, 0x180000 };
            switch (Gore.Shown.style)
            {
                case "wet":
                case "max": return new[] { 0x6e0202, 0x8c0606, 0x2c0000, 0x4a0202, 0x1e0000 };
                case "comic": return new[] { 0xc01010, 0xe02a2a, 0x5a0000, 0x2a0000, 0x140000 };
                default: return new[] { 0x7a0808, 0x9a1414, 0x4a0303, 0x5a0606, 0x3a0202 };
            }
        }

        public static float[] Of(Look c)
        {
            uint h = c.Colours;
            int lip = Mix(c.skin, 0x8a3a3a, 0.5);
            bool gown = c.outfit == Outfit.judge && !c.vest;
            int legs = gown ? Shade(GownBlack, 0.8) : c.outfit == Outfit.robe && !c.vest ? Shade(c.top, 0.8) : c.bottom;
            int top = gown ? GownBlack : c.top;
            var hex = new int[Slot.Count];
            hex[Slot.Skin] = c.skin;
            hex[Slot.Top] = top;
            hex[Slot.TopDark] = Shade(top, 0.8);
            hex[Slot.TopRing] = Shade(top, gown ? 0.74 : 0.78);
            hex[Slot.Bottom] = legs;
            hex[Slot.BottomSeam] = Shade(legs, 0.78);
            hex[Slot.BottomHem] = Shade(legs, 0.85);
            hex[Slot.Stitch] = c.Jeans ? Mix(c.bottom, 0xd8913c, 0.72) : Shade(gown ? legs : c.bottom, 0.6);
            hex[Slot.TopStitch] = Shade(top, gown ? 0.3 : 0.62);
            hex[Slot.Hair] = c.hair;
            hex[Slot.HairDim] = Shade(c.hair, 0.85);
            (hex[Slot.Shoe], hex[Slot.Sole], hex[Slot.Lace]) = Shoes(c, h);
            var on = c.left != Footwear.none ? c.left : c.right;
            (hex[Slot.Strap], hex[Slot.Slab]) = on == Footwear.sandal ? (0x7a4a2a, 0x3a2a1c) : on == Footwear.flipflop ? (0xe05a2a, 0x1f9a8a) : (0xf2efe6, 0xf2efe6);
            hex[Slot.EyeWhite] = 0xf4f0e6;
            hex[Slot.Iris] = Pick(h, 1, 0x2c4a6a, 0x3a2410, 0x2c5a3a, 0x3a2410);
            hex[Slot.Lid] = Shade(c.skin, 0.6);
            hex[Slot.Lip] = lip;
            hex[Slot.LipLine] = Shade(lip, 0.6);
            bool black = c.vest || c.outfit == Outfit.medic;
            hex[Slot.Belt] = black ? 0x0c0c0c : 0x2a1c12;
            hex[Slot.Buckle] = black ? 0x9a9a9a : c.outfit == Outfit.western ? 0xe6e2d4 : 0xbfa458;
            hex[Slot.Vest] = 0x121418;
            hex[Slot.Hand] = c.gloves || c.hat == "skiMask" ? 0x121212 : c.skin;
            hex[Slot.Hat] = c.vest ? Shade(c.top, 0.7) : Pick(h, 3, 0xb02a2a, 0x2a4a9a, 0x2a7a4a, 0xd8b030, 0x4a4a52);
            Wound().CopyTo(hex, Slot.Flesh);
            hex[Slot.Bone] = 0xe6dcc0;
            hex[Slot.BoneDark] = 0xc0a890;
            Worn(c, h).CopyTo(hex, Slot.Wear);
            hex[Slot.Nose] = Mix(c.skin, 0xd0432e, 0.38);
            if (c.bare)
            {
                hex[Slot.Top] = hex[Slot.TopDark] = hex[Slot.TopRing] = hex[Slot.Bottom] = hex[Slot.BottomSeam] = hex[Slot.BottomHem] = c.skin;
                hex[Slot.Wear] = 0x9c0d0d;
                hex[Slot.WearDark] = Mix(c.skin, 0x6a1210, 0.62);
            }
            if (c.barefoot || c.bare) hex[Slot.Shoe] = hex[Slot.Sole] = hex[Slot.Lace] = c.skin;
            // The face is a drawn picture; the features sculpted in stay skin.
            hex[Slot.Pupil] = hex[Slot.Brow] = hex[Slot.Mouth] = c.skin;
            var all = new float[Slot.Count * 3];
            for (int i = 0; i < Slot.Count; i++) Strong(hex[i], all, i * 3);
            return all;
        }

        static double ToLight(double c) => c < 0.04045 ? c * 0.0773993808 : Math.Pow(c * 0.9478672986 + 0.0521327014, 2.4);
        public static double ToScreen(double c) => c < 0.0031308 ? c * 12.92 : 1.055 * Math.Pow(c, 0.41666) - 0.055;

        /// `capAlbedo(saturate(colour))` in style.ts: stronger, but never so pale that a flashlight clips it.
        static void Strong(int hex, float[] to, int at)
        {
            double r = ToLight(((hex >> 16) & 255) / 255.0), g = ToLight(((hex >> 8) & 255) / 255.0), b = ToLight((hex & 255) / 255.0);
            double max = Max(r, g, b), min = Min(r, g, b), l = (min + max) / 2, h = 0, s = 0;
            if (min != max)
            {
                double range = max - min;
                s = l <= 0.5 ? range / (max + min) : range / (2 - max - min);
                h = max == r ? (g - b) / range + (g < b ? 6 : 0) : max == g ? (b - r) / range + 2 : (r - g) / range + 4;
                h /= 6;
            }
            // Greys stay grey.
            if (s >= 0.06) s = Min(1, s + 0.22);
            l = Min(1, l + 0.02);
            h = (h % 1 + 1) % 1;
            if (s == 0) r = g = b = l;
            else
            {
                double p = l <= 0.5 ? l * (1 + s) : l + s - l * s, q = 2 * l - p;
                (r, g, b) = (Hue(q, p, h + 1.0 / 3), Hue(q, p, h), Hue(q, p, h - 1.0 / 3));
            }
            double most = Max(r, g, b), k = most > 0.6 ? 0.6 / most : 1;
            (to[at], to[at + 1], to[at + 2]) = ((float)(r * k), (float)(g * k), (float)(b * k));
        }
        static double Hue(double p, double q, double t)
        {
            if (t < 0) t += 1;
            if (t > 1) t -= 1;
            if (t < 1.0 / 6) return p + (q - p) * 6 * t;
            if (t < 0.5) return q;
            return t < 2.0 / 3 ? p + (q - p) * 6 * (2.0 / 3 - t) : p;
        }
    }
}
