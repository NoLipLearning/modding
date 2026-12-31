using System;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Sculpting
{
    /// The materials of a body (`Slot` in palette.ts).
    public static class Slot
    {
        public const int Skin = 0, Top = 1, TopDark = 2, TopRing = 3, Bottom = 4, BottomSeam = 5, BottomHem = 6, Hair = 7, HairDim = 8,
            Shoe = 9, Sole = 10, Lace = 11, EyeWhite = 12, Iris = 13, Pupil = 14, Lid = 15, Lip = 16, LipLine = 17, Belt = 18, Buckle = 19,
            Vest = 20, Hand = 21, Hat = 22, Flesh = 23, FleshB = 24, FleshDark = 25, Rim = 26, RimDark = 27, Brow = 28, Mouth = 29,
            Bone = 30, BoneDark = 31, Wear = 32, WearDark = 33, WearLight = 34, WearAccent = 35, Nose = 36, Strap = 37, Slab = 38,
            Stitch = 39, TopStitch = 40;
        public const int Count = 41;
    }

    // Named as in the browser game: the names are in the keys a part is found by. `none`: it says nothing.
    // `other`: a new one the C# has no lines for; like the browser's `default`, it is a plain tee.
#pragma warning disable IDE1006
    public enum Outfit { none, tee, apron, bartender, tank, jogger, polo, hoodie, robe, suit, hivis, biker, cardigan, western, workwear, sweatshirt, quilted, turnout, medic, judge, other }
    public enum HairStyle { @short, @long, buzz, cap, bald, bun, curly, set, crop, bob, other }
    public enum Neckline { none, v, scoop, square, blouse, tank, off, crew }
    public enum Footwear { none, sneaker, boot, dress, flat, slipper, bare, sock, sandal, flipflop }
    public enum BigKind { none, brick, pear, egg, moon, spade, horse }
    public enum Cover { none, crown, band }
#pragma warning restore IDE1006

    /// What somebody looks like, as the game says it (`SculptColors` in palette.ts).
    public sealed class Look
    {
        public int skin, top, bottom, hair;
        public bool vest, gloves, strapped, barefoot, bare, old, big, woman;
        /// Worn over the body like a hat, so it changes none of its shapes (`Dressed`).
        public bool glasses;
        public Outfit outfit;
        public string outfitName, build, hat, hairdo;
        public Footwear left, right;

        public Look Copy() => (Look)MemberwiseClone();
        public static Look Read(string json) => Read(JObject.Parse(json));
        public static Look Read(JObject o)
        {
            var feet = o["feet"] as JObject;
            var name = (string)o["outfit"];
            return new Look
            {
                skin = (int)o["skin"], top = (int)o["top"], bottom = (int)o["bottom"], hair = (int)o["hair"],
                vest = Yes(o, "vest"), gloves = Yes(o, "gloves"), strapped = Yes(o, "strapped"), barefoot = Yes(o, "barefoot"),
                bare = Yes(o, "bare"), old = Yes(o, "old"), big = Yes(o, "big"), glasses = Yes(o, "glasses"), woman = (string)o["sex"] == "f",
                outfitName = name, outfit = Named(name, Outfit.none, Outfit.other),
                build = Some(o, "build"), hat = Some(o, "hat"), hairdo = Some(o, "hairdo"),
                left = Named((string)feet?["L"], Footwear.none, Footwear.sneaker), right = Named((string)feet?["R"], Footwear.none, Footwear.sneaker),
            };
        }
        internal static bool Yes(JObject o, string key) => o[key] is JToken t && t.Type == JTokenType.Boolean && (bool)t;
        static string Some(JObject o, string key) => string.IsNullOrEmpty((string)o[key]) ? null : (string)o[key];
        internal static T Named<T>(string name, T missing, T unknown) where T : struct =>
            string.IsNullOrEmpty(name) ? missing : Enum.TryParse(name, out T t) ? t : unknown;

        /// One look always gets the same hair and beard (`lookSeed` in body.ts).
        public uint Seed => Hash(skin, outfit == Outfit.medic ? 0x26375a : top, bottom, hair);
        /// Its colours (`looksHash` in palette.ts).
        public uint Colours => Hash(skin, top, bottom, hair);
        static uint Hash(int a, int b, int c, int d)
        {
            unchecked
            {
                uint h = 2166136261;
                h = (h ^ (uint)a) * 16777619;
                h = (h ^ (uint)b) * 16777619;
                h = (h ^ (uint)c) * 16777619;
                return (h ^ (uint)d) * 16777619;
            }
        }
        /// Blue trousers are jeans, unless what goes with them says otherwise.
        public bool Jeans => !vest && outfit != Outfit.none && outfit != Outfit.suit && outfit != Outfit.bartender && outfit != Outfit.robe &&
            outfit != Outfit.jogger && outfit != Outfit.turnout && outfit != Outfit.medic && outfit != Outfit.judge && bottom != top &&
            (bottom & 255) > ((bottom >> 16) & 255) * 1.15;
    }

    /// What of a look changes somebody's shape (`Variant` in anatomy.ts, `variantFor` in body.ts).
    public sealed class Variant
    {
        public bool vest, longSleeves, beard, stache, fem, loose, old, bare, noTrousers;
        public HairStyle hair;
        public string hairName, wearName;
        public Cover under;
        /// `bust`: -1 when nothing is said, which is a medium one.
        public int belly, shirt, bust = -1;
        public Neckline neckline;
        public Outfit wear;
        public Footwear shoe, shoeL, shoeR;
        public BigKind big;

        public static Variant Read(string json)
        {
            var o = JObject.Parse(json);
            return new Variant
            {
                vest = Look.Yes(o, "vest"), longSleeves = Look.Yes(o, "longSleeves"), beard = Look.Yes(o, "beard"), stache = Look.Yes(o, "stache"),
                fem = Look.Yes(o, "fem"), loose = Look.Yes(o, "loose"), old = Look.Yes(o, "old"), bare = Look.Yes(o, "bare"),
                noTrousers = Look.Yes(o, "noTrousers"),
                hairName = (string)o["hair"], hair = Look.Named((string)o["hair"], HairStyle.other, HairStyle.other),
                wearName = (string)o["wear"] ?? "", wear = Look.Named((string)o["wear"], Outfit.none, Outfit.other),
                under = Look.Named((string)o["under"], Cover.none, Cover.none),
                belly = (int?)o["belly"] ?? 0, shirt = (int?)o["shirt"] ?? 0, bust = (int?)o["bust"] ?? -1,
                neckline = Look.Named((string)o["neckline"], Neckline.none, Neckline.none),
                shoe = Look.Named((string)o["shoe"], Footwear.none, Footwear.sneaker),
                shoeL = Look.Named((string)o["shoeL"], Footwear.none, Footwear.sneaker),
                shoeR = Look.Named((string)o["shoeR"], Footwear.none, Footwear.sneaker),
                big = Look.Named((string)o["big"], BigKind.none, BigKind.none),
            };
        }

        static readonly HairStyle[] officers = { HairStyle.buzz, HairStyle.buzz, HairStyle.@short, HairStyle.cap, HairStyle.cap };
        static readonly HairStyle[] women = { HairStyle.@long, HairStyle.@long, HairStyle.bun, HairStyle.@long, HairStyle.@long, HairStyle.@long, HairStyle.bun, HairStyle.@long };
        static readonly HairStyle[] men = { HairStyle.@short, HairStyle.@long, HairStyle.buzz, HairStyle.cap, HairStyle.bald, HairStyle.bun, HairStyle.curly, HairStyle.@short };
        static readonly Neckline[] round = { Neckline.crew };
        static readonly int[] heavy = { 1, 2, 2 }, slim = { 0, 0, 1, 2 }, average = { 0, 1, 1, 2 }, shirts = { 0, 0, 1, 2 };

        static Neckline[] Cuts(Outfit o)
        {
            switch (o)
            {
                case Outfit.none:
                case Outfit.tee: return new[] { Neckline.v, Neckline.scoop, Neckline.square, Neckline.blouse, Neckline.tank, Neckline.off, Neckline.v, Neckline.scoop, Neckline.crew };
                case Outfit.tank: return new[] { Neckline.tank };
                case Outfit.jogger: return new[] { Neckline.v, Neckline.scoop };
                case Outfit.biker: return new[] { Neckline.tank, Neckline.v, Neckline.scoop };
                case Outfit.cardigan: return new[] { Neckline.scoop, Neckline.v, Neckline.square };
                case Outfit.hivis: return new[] { Neckline.v, Neckline.crew, Neckline.scoop };
                case Outfit.apron: return new[] { Neckline.scoop, Neckline.crew, Neckline.square };
                default: return round;
            }
        }
        static bool Long(Outfit o) => o == Outfit.hoodie || o == Outfit.suit || o == Outfit.cardigan || o == Outfit.robe || o == Outfit.jogger ||
            o == Outfit.western || o == Outfit.workwear || o == Outfit.sweatshirt || o == Outfit.quilted || o == Outfit.turnout || o == Outfit.medic || o == Outfit.judge;
        static bool Tucked(Outfit o) => o == Outfit.suit || o == Outfit.polo || o == Outfit.western || o == Outfit.workwear || o == Outfit.bartender ||
            o == Outfit.apron || o == Outfit.medic;

        static Footwear ShoeFor(Look c)
        {
            if (c.barefoot || c.bare) return Footwear.bare;
            if (c.vest) return Footwear.boot;
            switch (c.outfit)
            {
                case Outfit.western:
                case Outfit.workwear:
                case Outfit.biker:
                case Outfit.hivis:
                case Outfit.turnout:
                case Outfit.medic: return Footwear.boot;
                case Outfit.suit:
                case Outfit.judge:
                case Outfit.bartender:
                case Outfit.cardigan: return c.woman ? Footwear.flat : Footwear.dress;
                case Outfit.robe: return Footwear.slipper;
                default: return Footwear.sneaker;
            }
        }
        static BigKind Kind(Look c, bool fem, uint seed)
        {
            BigKind[] list = c.vest ? new[] { BigKind.brick, BigKind.horse }
                : c.outfit == Outfit.apron && !fem ? new[] { BigKind.brick }
                : fem ? c.old ? new[] { BigKind.spade, BigKind.pear } : new[] { BigKind.spade, BigKind.moon, BigKind.egg, BigKind.pear }
                : c.build == "heavy" ? new[] { BigKind.pear, BigKind.moon, BigKind.brick }
                : new[] { BigKind.horse, BigKind.egg, BigKind.pear, BigKind.spade, BigKind.moon };
            return list[((seed >> 6) ^ (seed >> 19)) % (uint)list.Length];
        }

        public static Variant For(Look c)
        {
            var seed = c.Seed;
            T Pick<T>(T[] list, int salt) => list[((seed >> salt) ^ (seed >> 3)) % (uint)list.Length];
            var officer = c.vest;
            var fem = !officer && c.woman;
            var hair = officer ? Pick(officers, 5) : fem ? Pick(women, 2) : Pick(men, 2);
            // (JavaScript shifts this one with its sign.)
            bool Third(int by, int of) => ((int)seed >> by) % of == 0;
            var beard = c.hairdo == null && !officer && !fem && Third(3, 3) && hair != HairStyle.cap;
            var outfit = c.outfit == Outfit.none ? Outfit.tee : c.outfit;
            var cut = fem ? Pick(Cuts(outfit), 13) : Neckline.crew;
            var neckline = cut == Neckline.crew || (c.old && (cut == Neckline.tank || cut == Neckline.off)) ? Neckline.none : cut;
            var bust = Pick(c.build == "heavy" ? heavy : c.build == "slim" ? slim : average, 17);
            var big = c.big ? Kind(c, fem, seed) : BigKind.none;
            var masked = c.hat == "skiMask" && !officer;
            string style = masked ? c.hairdo == "bald" ? "bald" : "buzz"
                : c.hairdo ?? (c.hat != null && hair == HairStyle.cap ? "short" : hair.ToString());
            var v = new Variant
            {
                vest = officer,
                longSleeves = officer || Long(outfit),
                hairName = style,
                under = c.hat != null ? c.hat == "visor" || c.hat == "headlamp" ? Cover.band : Cover.crown : c.strapped ? Cover.band : Cover.none,
                beard = beard && !masked,
                stache = !masked && c.hairdo == null && !fem && !beard && Third(7, officer ? 3 : 6),
                belly = c.build == null ? Pick(average, 9) : c.build == "slim" ? 0 : c.build == "heavy" ? 2 : 1,
                shirt = officer ? 0 : outfit == Outfit.hoodie || outfit == Outfit.jogger ? 2 : outfit == Outfit.tee ? Pick(shirts, 11) : 0,
                fem = fem,
                bust = fem ? bust : -1,
                neckline = neckline,
                loose = !(officer || c.bare || outfit == Outfit.judge || (Tucked(outfit) && !(fem && c.old && outfit != Outfit.western)) ||
                    (neckline != Neckline.none && (neckline == Neckline.blouse || (seed >> 21) % 2 != 0))),
                old = c.old && !officer,
                wear = officer ? Outfit.none : outfit,
                wearName = officer ? "" : c.outfitName ?? "tee",
                shoe = ShoeFor(c),
                shoeL = c.left,
                shoeR = c.right,
                big = big,
                bare = c.bare,
                noTrousers = !c.bare && c.bottom == c.skin && !officer,
            };
            // The man at the grill.
            if (big != BigKind.none && outfit == Outfit.apron && !fem && !officer) { v.hairName = "bald"; v.beard = true; v.belly = 2; }
            v.hair = Look.Named(v.hairName, HairStyle.other, HairStyle.other);
            return v;
        }

        /// What is on a foot: the call's sock or sandal, or their own shoe.
        public Footwear Foot(int side)
        {
            var own = side == 1 ? shoeL : shoeR;
            return own != Footwear.none ? own : shoe != Footwear.none ? shoe : Footwear.sneaker;
        }
    }
}
