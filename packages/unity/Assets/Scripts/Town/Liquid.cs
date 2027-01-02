using System;
using System.Collections.Generic;
using PaidLeave.Three;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    public static partial class Liquid
    {
        /// What every liquid in the game looks like: one deep, solid, glossy toon colour lying flat on the ground
        /// with a round lumpy edge, thrown about as flecks and splashes of the same stuff. LiquidColors set the look;
        /// water (and whatever is spilled next) is the same recipe in another colour. No foam, no white rims and
        /// nothing see-through: a new liquid is a new line in `LIQUID`, not a new material. Only Unity's water is different: a thin wet film the
        /// road shows through (Water.shader) and clear drops (Billow.shader), because solid it was taken for black pebbles in a pool of ink.
        public static readonly Liquids LIQUID = new Liquids {
            // `pool`: lying on the ground. `air`: flying, a shade brighter, as it has the light behind it.
            blood = new LiquidColors { pool = 0x3a0000, air = 0x6a0202 }, water = new LiquidColors { pool = 0x0e394f, air = 0x226a8c },
            // What a bank puts in a bag of money it would like back. Hot pink, so nobody takes it for blood.
            dye = new LiquidColors { pool = 0xc4187a, air = 0xf0409a } };
        public static MeshToonMaterial LiquidMaterial(Color color, bool smooth = false)
        {
            return ToonUnique(new ToonOpts { color = color, raw = true, smooth = smooth, roughness = 0.18, metalness = 0.05, polygonOffset = true, polygonOffsetFactor = -2 });
        }
        /// A scrambled whole number from a few numbers, the same every time.
        internal static uint Hash32(params double[] n)
        {
            unchecked
            {
                var h = 2166136261u;
                foreach (var v in n)
                {
                    h = (h ^ (uint)Js.Int(Js.Round(v * 1000))) * 16777619u;
                    h ^= h >> 15;
                }
                return h;
            }
        }
        /// Splashes: blobs with a lumpy rim (perfect circles read as dots, not liquid). `spiky` is the comic look.
        public static List<BufferGeometry> SplashBlobs(bool spiky = false)
        {
            return new List<double> { 0, 1, 2, 3 }.Map<double, BufferGeometry>(v =>
                {
                    var g = new CircleGeometry(1, 22);
                    var a = g.attributes["position"];
                    for (var i = 1; i < a.count; i++)
                    {
                        double lump = Hash32(v, i) % 1000 / 1000.0;
                        double k = spiky ? i % 2 != 0 ? 1.15 + lump * 0.5 : 0.5 : 0.62 + lump * 0.55;
                        a.SetXY(i, a.GetX(i) * k, a.GetY(i) * k);
                    }
                    // Close the rim on itself.
                    a.SetXY(a.count - 1, a.GetX(1), a.GetY(1));
                    return g;
            });
        }
        /// A flung streak: a drop with a long thin tail behind it (the tail points back along +x).
        public static BufferGeometry SplashStreak()
        {
            var g = new CircleGeometry(1, 18);
            var p = g.attributes["position"];
            for (var i = 1; i < p.count; i++)
            {
                double x = p.GetX(i);
                if (x > 0)
                    p.SetXY(i, x * 4.5, p.GetY(i) * (1 - x) * (1 - x));
            }
            return g;
        }
    }

    public sealed class LiquidColors
    {
        public double pool;
        public double air;
    }

    public sealed class Liquids
    {
        /// `pool`: lying on the ground. `air`: flying, a shade brighter, as it has the light behind it.
        public LiquidColors blood;
        public LiquidColors water;
        /// What a bank puts in a bag of money it would like back. Hot pink, so nobody takes it for blood.
        public LiquidColors dye;
    }

}
