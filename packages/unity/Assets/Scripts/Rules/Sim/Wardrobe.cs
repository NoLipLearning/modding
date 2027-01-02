// From packages/sim/src/wardrobe.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// What the people in each call wear, dressed by hand (Eric, Dec 23): who somebody is should show before
    /// they speak, and nobody in a call may match anybody else. It goes over the look in the call's own file,
    /// which came from a shared set of bystanders, so the same olive top used to turn up in six calls.
    /// People are named as scripts name them (`driver`, `extra1`, a bystander's id). The suspect is dressed in
    /// the call's file, because dispatch describes him.
    /// </summary>
    public sealed partial class Wear
    {
        public double? top;
        public double? bottom;
        public double? hair;
        public string outfit;
        public string build;
        public string hat;
        public bool? glasses;
        public string hairdo;
        public bool? old;
        public bool? barefoot;
    }

    public static class Wardrobe
    {
        public static readonly Table<Table<Wear>> WARDROBE = new Table<Table<Wear>> {
            ["domestic-3b"] = new Table<Wear> {
                ["kara"] = new Wear { outfit = "tank", top = 0x2fa39a, bottom = 0x2b3552, hairdo = "long" },
                ["neighbor"] = new Wear {
                    outfit = "robe",
                    top = 0xe39ab4,
                    bottom = 0x8a7a8a,
                    hairdo = "bun",
                    glasses = true,
                },
                ["mom"] = new Wear {
                    outfit = "cardigan",
                    top = 0xc7922e,
                    bottom = 0x4a2f3a,
                    hairdo = "set",
                    old = true,
                },
            },
            ["gas-station-armed"] = new Table<Wear> {
                ["pizza"] = new Wear {
                    outfit = "polo",
                    top = 0xf2c230,
                    bottom = 0x2a3f66,
                    hat = "cap",
                    hairdo = "short",
                },
            },
            ["shoplifter"] = new Table<Wear> {
                ["extra1"] = new Wear { outfit = "biker", top = 0x26221f, bottom = 0x31445e },
                ["clerk"] = new Wear { outfit = "apron", top = 0x2f8a55, bottom = 0x24262c, hairdo = "bun" },
                ["shopper"] = new Wear { outfit = "cardigan", top = 0xb0568a, bottom = 0xb8a888, hairdo = "bob" },
                ["streamer"] = new Wear { outfit = "tank", top = 0x35b5e0, bottom = 0xe4e0d8, hairdo = "long" },
            },
            ["person-in-crisis"] = new Table<Wear> {
                ["jogger"] = new Wear { outfit = "jogger", top = 0xe0592f, bottom = 0x24262c },
            },
            ["bar-fight"] = new Table<Wear> {
                ["otherMan"] = new Wear { outfit = "western", top = 0x3f6fb5, bottom = 0x6a5238, hairdo = "short" },
                ["bartender"] = new Wear { outfit = "bartender", top = 0xe8e6e0, bottom = 0x18181c, hairdo = "buzz" },
                ["patron"] = new Wear { outfit = "tank", top = 0xe08a2c, bottom = 0x3a3226, hairdo = "bob" },
                ["patron2"] = new Wear { outfit = "sweatshirt", top = 0x8a3fa0, bottom = 0x6b7f9a, hairdo = "curly" },
                ["lawyer"] = new Wear {
                    outfit = "suit",
                    top = 0x7c8390,
                    bottom = 0x7c8390,
                    glasses = true,
                    hairdo = "crop",
                },
            },
            ["barricaded-man"] = new Table<Wear> {
                ["sister"] = new Wear {
                    outfit = "cardigan",
                    top = 0xc9d13e,
                    bottom = 0x2f4a6a,
                    hairdo = "curly",
                    glasses = true,
                },
            },
            ["noise-complaint"] = new Table<Wear> {
                ["kara"] = new Wear { outfit = "tank", top = 0xffb020, bottom = 0x2f8f9a, hairdo = "curly" },
                ["neighbor"] = new Wear { outfit = "robe", top = 0x8fb7a0, bottom = 0x5a6a60, hairdo = "bun" },
                ["mom"] = new Wear {
                    outfit = "quilted",
                    top = 0x35507a,
                    bottom = 0x3e2723,
                    hairdo = "bald",
                    old = true,
                },
            },
            ["drunk-disorderly"] = new Table<Wear> {
                ["otherMan"] = new Wear { outfit = "suit", top = 0x4d7fb8, bottom = 0x4d7fb8, hairdo = "crop" },
                ["bartender"] = new Wear { outfit = "bartender", top = 0xb9b4a8, bottom = 0x18181c, hairdo = "bun" },
                ["patron"] = new Wear { outfit = "polo", top = 0xe0a03a, bottom = 0x5a5140, hairdo = "bald" },
                ["patron2"] = new Wear { outfit = "cardigan", top = 0xfbf8f2, bottom = 0xf4efe6, hairdo = "long" },
            },
            ["alley-prowler"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "robe", top = 0x6f9ad0, bottom = 0xc8c0b0, hairdo = "short" },
                ["pizza"] = new Wear { outfit = "hivis", top = 0xd98a2b, bottom = 0x4a5a3a, hat = "beanie" },
            },
            ["pump-dispute"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "workwear", top = 0x2f9a5a, bottom = 0x2b2f3a, hairdo = "bun" },
                ["pizza"] = new Wear { outfit = "tank", top = 0xe8e2d2, bottom = 0x35507a, hat = "cap" },
                ["waiting"] = new Wear { outfit = "suit", top = 0x9a5fc0, bottom = 0x4a3a5a, hairdo = "bob" },
            },
            ["park-streaker"] = new Table<Wear> {
                ["jogger"] = new Wear { outfit = "jogger", top = 0xe0592f, bottom = 0x24262c },
            },
            ["hedge-feud"] = new Table<Wear> {
                ["sister"] = new Wear {
                    outfit = "cardigan",
                    top = 0xf09ab0,
                    bottom = 0x4a5a7a,
                    hairdo = "set",
                    glasses = true,
                    old = true,
                },
            },
            ["gamer-welfare"] = new Table<Wear> {
                ["roommate"] = new Wear { outfit = "tank", top = 0xc9c15a, bottom = 0x8a4a3a, hairdo = "buzz" },
            },
            ["free-refill"] = new Table<Wear> {
                ["otherMan"] = new Wear { outfit = "quilted", top = 0x3f74b0, bottom = 0x4a4e56, hat = "cap" },
                ["bartender"] = new Wear { outfit = "apron", top = 0xf2a0c0, bottom = 0x3a3a44, hairdo = "bun" },
            },
            ["donut-heist"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "apron", top = 0x7fb8a8, bottom = 0x2b2d33, hairdo = "bun" },
                ["pizza"] = new Wear { outfit = "polo", top = 0xe0382e, bottom = 0x2a3f66, hat = "cap" },
            },
            ["checkout-time"] = new Table<Wear> {
                ["sister"] = new Wear { outfit = "cardigan", top = 0x7a4ab0, bottom = 0x2a2c34, glasses = true },
            },
            ["room-four"] = new Table<Wear> {
                ["grandson"] = new Wear {
                    outfit = "hoodie",
                    top = 0xd8b83a,
                    bottom = 0x3a4a5a,
                    hat = "beanie",
                    glasses = true,
                },
            },
            ["motel-noise"] = new Table<Wear> {
                ["neighbor"] = new Wear { outfit = "robe", top = 0x9ad0c0, bottom = 0x5a7a7a, hairdo = "curly" },
                ["mom"] = new Wear {
                    outfit = "polo",
                    top = 0x3a5aa0,
                    bottom = 0xb8a070,
                    hairdo = "bald",
                    glasses = true,
                },
            },
            ["report-an-officer"] = new Table<Wear> {
                ["neighbor"] = new Wear { outfit = "workwear", top = 0x2f4a78, bottom = 0x23304a, hairdo = "crop" },
            },
            ["evidence-return"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "workwear", top = 0x2f4a78, bottom = 0x23304a, hairdo = "buzz" },
                ["shopper"] = new Wear { outfit = "jogger", top = 0xf07030, bottom = 0x3a3a44, hat = "hardhat" },
            },
            ["end-of-the-pier"] = new Table<Wear> {
                ["jogger"] = new Wear { outfit = "quilted", top = 0xd98a20, bottom = 0x2f4058, hat = "cap", old = true },
            },
            ["grill-incident"] = new Table<Wear> {
                ["otherMan"] = new Wear { outfit = "tank", top = 0xe8e2d2, bottom = 0x4a6a9a, hat = "cap" },
                ["bartender"] = new Wear {
                    outfit = "polo",
                    top = 0x2fa090,
                    bottom = 0xc8b48a,
                    hat = "visor",
                    hairdo = "bob",
                },
                ["patron"] = new Wear {
                    outfit = "robe",
                    top = 0xb04a4a,
                    bottom = 0x5a5a60,
                    hairdo = "bald",
                    old = true,
                },
                ["patron2"] = new Wear { outfit = "western", top = 0x8a5fc0, bottom = 0x3a3226, hairdo = "short" },
            },
            ["bake-sale"] = new Table<Wear> {
                ["clerk"] = new Wear {
                    outfit = "apron",
                    top = 0xf0b8c8,
                    bottom = 0x6a4a5a,
                    hairdo = "set",
                    glasses = true,
                    old = true,
                },
                ["pizza"] = new Wear { outfit = "suit", top = 0x9a7a4a, bottom = 0x9a7a4a, hairdo = "bald" },
            },
            ["unit-13"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "western", top = 0xc03a2a, bottom = 0x3a4a6a, hairdo = "short" },
                ["pizza"] = new Wear { outfit = "cardigan", top = 0xe0c050, bottom = 0x3a3a44, hairdo = "bun" },
            },
            ["flamingo-violation"] = new Table<Wear> {
                ["sister"] = new Wear {
                    outfit = "suit",
                    top = 0xe890a8,
                    bottom = 0xe890a8,
                    hairdo = "set",
                    glasses = true,
                    old = true,
                },
            },
            ["case-mailbox-bandit"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "apron", top = 0x2f8a55, bottom = 0x24262c, hairdo = "short" },
                ["shopper"] = new Wear { outfit = "hivis", top = 0xe08a30, bottom = 0x3a4a6a, hairdo = "bald" },
                ["streamer"] = new Wear { outfit = "tank", top = 0x35b5e0, bottom = 0xe4e0d8, hairdo = "long" },
            },
            ["case-karaoke-night"] = new Table<Wear> {
                ["otherMan"] = new Wear { outfit = "tee", top = 0x3f8fd0, bottom = 0x6a5238, hairdo = "curly" },
                ["bartender"] = new Wear { outfit = "bartender", top = 0xe8e6e0, bottom = 0x18181c, hairdo = "buzz" },
                ["patron"] = new Wear { outfit = "western", top = 0xc8642c, bottom = 0x3a3226, hat = "cap" },
                ["patron2"] = new Wear { outfit = "cardigan", top = 0x9a3fa8, bottom = 0x5a4a6a, hairdo = "curly" },
                ["lawyer"] = new Wear {
                    outfit = "suit",
                    top = 0x7c8390,
                    bottom = 0x7c8390,
                    glasses = true,
                    hairdo = "crop",
                },
            },
            ["case-hoa-standoff"] = new Table<Wear> {
                ["sister"] = new Wear {
                    outfit = "cardigan",
                    top = 0xc9d13e,
                    bottom = 0x2f4a6a,
                    hairdo = "curly",
                    glasses = true,
                },
            },
            ["case-duck-pond-accords"] = new Table<Wear> {
                ["jogger"] = new Wear {
                    outfit = "suit",
                    top = 0x8a3f4a,
                    bottom = 0x8a3f4a,
                    hairdo = "crop",
                    glasses = true,
                },
            },
            ["case-pump-three"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "workwear", top = 0x2f9a9a, bottom = 0x2b2f3a, hairdo = "short" },
                ["pizza"] = new Wear { outfit = "hivis", top = 0xe0702c, bottom = 0x35507a, hat = "beanie" },
            },
            ["case-captains-father"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "robe", top = 0x6f9ad0, bottom = 0xc8c0b0, hairdo = "short" },
            },
            ["case-union-party"] = new Table<Wear> {
                ["kara"] = new Wear { outfit = "tank", top = 0xffb020, bottom = 0x2f8f9a, hairdo = "long" },
                ["neighbor"] = new Wear { outfit = "robe", top = 0x8fb7a0, bottom = 0x5a6a60, hairdo = "bun" },
                ["mom"] = new Wear { outfit = "suit", top = 0x5a4a3a, bottom = 0x5a4a3a, hairdo = "bald", old = true },
                ["dutch"] = new Wear { outfit = "western", top = 0x3f74c0, bottom = 0x4a3d2c, hairdo = "short" },
            },
            ["case-last-cruller"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "apron", top = 0xe88ab0, bottom = 0x2b2d33, hairdo = "bun" },
            },
            ["case-do-not-disturb"] = new Table<Wear> {
                ["sister"] = new Wear { outfit = "cardigan", top = 0x7a4ab0, bottom = 0x2a2c34, glasses = true },
            },
            ["case-bake-sale-cartel"] = new Table<Wear> {
                ["clerk"] = new Wear {
                    outfit = "apron",
                    top = 0xf0c84a,
                    bottom = 0x7a4a5a,
                    hairdo = "set",
                    old = true,
                },
                ["pizza"] = new Wear { outfit = "suit", top = 0xa03a5a, bottom = 0x3a3a44, hairdo = "crop" },
            },
            ["case-complaint-unit-12"] = new Table<Wear> {
                ["neighbor"] = new Wear { outfit = "workwear", top = 0x2f4a78, bottom = 0x23304a, hairdo = "bun" },
            },
            ["robbery-in-progress"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "apron", top = 0x3aa08a, bottom = 0x2b2d33, hairdo = "bob" },
            },
            ["birch-produce"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "apron", top = 0x5a9a3a, bottom = 0x4a3d2c, hairdo = "curly" },
                ["pizza"] = new Wear { outfit = "quilted", top = 0x3f6fa8, bottom = 0x3a3a44, hat = "cap" },
            },
            ["spin-cycle"] = new Table<Wear> {
                ["clerk"] = new Wear { outfit = "tee", top = 0xe8b83a, bottom = 0x4a4e6a, hairdo = "bun" },
                ["pizza"] = new Wear { outfit = "robe", top = 0xd86a8a, bottom = 0x6a5a6a, hairdo = "curly" },
            },
            ["cartel-shootout"] = new Table<Wear> {
                ["extra1"] = new Wear {
                    outfit = "polo",
                    top = 0xe88a90,
                    bottom = 0xc8b48a,
                    hat = "visor",
                    glasses = false,
                },
                ["extra2"] = new Wear { outfit = "western", top = 0x2f9a9a, bottom = 0x4a3d2c, hairdo = "short" },
                ["extra3"] = new Wear { outfit = "jogger", top = 0xd8b030, bottom = 0x5a4a20, hairdo = "buzz" },
                ["hoa"] = new Wear {
                    outfit = "cardigan",
                    top = 0xc8a0e0,
                    bottom = 0xd8d0c0,
                    hairdo = "set",
                    old = true,
                },
                ["lawyer"] = new Wear {
                    outfit = "suit",
                    top = 0x9aa0a8,
                    bottom = 0x9aa0a8,
                    glasses = true,
                    hairdo = "crop",
                },
            },
            ["bank-heist"] = new Table<Wear> {
                ["extra1"] = new Wear {
                    outfit = "biker",
                    top = 0x1a1a1a,
                    bottom = 0x2a2a2a,
                    hairdo = "buzz",
                    hat = "skiMask",
                },
                ["extra2"] = new Wear {
                    outfit = "hoodie",
                    top = 0x1c3060,
                    bottom = 0x2c2c2c,
                    hairdo = "buzz",
                    hat = "skiMask",
                },
                ["ride"] = new Wear { outfit = "polo", top = 0x3a7ab8, bottom = 0x3a3a44, hat = "cap" },
                ["teller"] = new Wear { outfit = "cardigan", top = 0xe8a0b8, bottom = 0x2b2d33, hairdo = "long" },
                ["manager"] = new Wear {
                    outfit = "suit",
                    top = 0x2f7a80,
                    bottom = 0x2f7a80,
                    hairdo = "bun",
                    glasses = true,
                },
                ["customer"] = new Wear {
                    outfit = "quilted",
                    top = 0x9a5ab0,
                    bottom = 0x8a8478,
                    hairdo = "set",
                    old = true,
                },
            },
        };

        /// <summary>The people who can wander into any call (`content/incidents/walk-ons.json`).</summary>
        public static readonly Table<Wear> WALK_ON_WARDROBE = new Table<Wear> {
            ["delivery"] = new Wear { outfit = "polo", top = 0x8a5a2c, bottom = 0x5a3a20, hat = "cap" },
            ["podcaster"] = new Wear {
                outfit = "cardigan",
                top = 0x4aa0a0,
                bottom = 0x2d3138,
                glasses = true,
                hairdo = "bob",
            },
            ["appMom"] = new Wear { outfit = "quilted", top = 0xd85a80, bottom = 0x2b3552, hairdo = "bob" },
            ["sovereign"] = new Wear { outfit = "western", top = 0x9a2f2f, bottom = 0x4a3d2c, hairdo = "long" },
            ["detector"] = new Wear {
                outfit = "workwear",
                top = 0xb09a62,
                bottom = 0x7a6a48,
                hat = "visor",
                glasses = true,
            },
            ["candidate"] = new Wear { outfit = "suit", top = 0x2a4a9a, bottom = 0x2a4a9a, hairdo = "crop" },
            ["tourist"] = new Wear { outfit = "polo", top = 0xff8a50, bottom = 0xd8c8a0, hat = "visor" },
            ["hoaPresident"] = new Wear {
                outfit = "polo",
                top = 0xa8d0e8,
                bottom = 0xc8b48a,
                hat = "visor",
                glasses = true,
            },
            ["cryptoBro"] = new Wear { outfit = "quilted", top = 0x5a4ae0, bottom = 0xc8c0b0, hairdo = "crop" },
            ["conspiracyUncle"] = new Wear {
                outfit = "hoodie",
                top = 0x5a6a30,
                bottom = 0x4a4636,
                hairdo = "bald",
                old = true,
            },
            ["influencer"] = new Wear { outfit = "tank", top = 0xf0f0a0, bottom = 0xf0f0f0, hairdo = "curly" },
            ["manager"] = new Wear {
                outfit = "cardigan",
                top = 0xd0b0a0,
                bottom = 0x5a5048,
                hairdo = "short",
                glasses = true,
            },
            ["stoner"] = new Wear { outfit = "hoodie", top = 0x6ab04a, bottom = 0x5a4a6a, hat = "beanie" },
            ["gymGuy"] = new Wear {
                outfit = "tank",
                top = 0x30d080,
                bottom = 0x24262c,
                hairdo = "buzz",
                build = "stocky",
            },
            ["nosyNeighbor"] = new Wear {
                outfit = "robe",
                top = 0xb088d0,
                bottom = 0x8a7a8a,
                hairdo = "set",
                old = true,
            },
            ["unionRep"] = new Wear { outfit = "suit", top = 0x4a2a30, bottom = 0x4a2a30, hairdo = "bun" },
        };

        /// <summary>Clear tops for somebody rolled from the seed who would match a person already on the call.</summary>
        internal static readonly List<double> SPARE = new List<double> {
            0xe0592f,
            0x2fa39a,
            0xf2c230,
            0x3f74c0,
            0xe88ab0,
            0x5a9a3a,
            0x8a4ab0,
            0xe8e2d2,
            0x8a3a2a,
            0x2d3138,
        };

        /// <summary>How far apart two colours look, near enough: black to white is about 760.</summary>
        public static double Apart(double a, double b)
        {
            var r = Js.Shr(a, 16) - Js.Shr(b, 16);
            var g = Js.And32(Js.Shr(a, 8), 255) - Js.And32(Js.Shr(b, 8), 255);
            var c = Js.And32(a, 255) - Js.And32(b, 255);
            var m = (Js.Shr(a, 16) + Js.Shr(b, 16)) / 512;
            return Math.Sqrt((2 + m) * r * r + 4 * g * g + (3 - m) * c * c);
        }

        /// <summary>Closer than this and two tops read as the same one across a street.</summary>
        public const double SAME = 95;

        /// <summary>Two tops a player would call the same: the same colour, or the same hue a shade lighter (a pale green beside a mint one).</summary>
        public static bool Alike(double a, double b)
        {
            if (Apart(a, b) < SAME) return true;
            static (double hue, double strong, double light) Of(double c)
            {
                double r = Js.Shr(c, 16), g = Js.And32(Js.Shr(c, 8), 255), l = Js.And32(c, 255);
                double hi = Math.Max(r, Math.Max(g, l)), lo = Math.Min(r, Math.Min(g, l)), d = hi - lo;
                var hue = d == 0 ? 0 : hi == r ? (g - l) / d : hi == g ? 2 + (l - r) / d : 4 + (r - g) / d;
                return (hue * 60, d, 0.3 * r + 0.59 * g + 0.11 * l);
            }
            var (p, q) = (Of(a), Of(b));
            if (p.strong < 45 || q.strong < 45) return false;
            var turn = Math.Abs(p.hue - q.hue) % 360;
            // Navy and sky blue, or bottle green and lime, are two colours to everybody.
            double dark = Math.Min(p.light, q.light), pale = Math.Max(p.light, q.light);
            return Math.Min(turn, 360 - turn) < 20 && pale - dark < 75 && !(dark < 70 && pale > 100);
        }

        /// <summary>Colours for a crowd: each of them reads as its own across a street.</summary>
        internal static readonly List<double> MANY = new List<double> {
            0xe0592f, 0x2fa39a, 0xf2c230, 0x3f74c0, 0xe88ab0, 0x5a9a3a, 0x8a4ab0, 0xe8e2d2, 0x8a3a2a, 0x2d3138, 0x1f3f7a, 0xa8d8f0, 0xb8b4a8,
            0x1f5a3a, 0xd02030, 0xb8d860, 0x8a7a52, 0xc8408a, 0x7f8f9a, 0xd89a6a, 0x5a2a5a, 0xc0a8e0, 0x0fa0d8, 0x9a6a1f,
        };
        /// <summary>A colour nobody in `worn` has, beginning with number `n`. Null: they have them all.</summary>
        internal static double? Fresh(List<double> worn, double n)
        {
            for (var k = 0; k < MANY.Count; k++)
            {
                var c = MANY[(int)((n + k) % MANY.Count)];
                if (!worn.Exists(w => Alike(c, w))) return c;
            }
            return null;
        }

        /// <summary>Gives a rolled person another top if theirs is taken: the spare furthest from everybody else's.</summary>
        public static void OwnTop(ILook look, List<double> taken)
        {
            double Gap(double c) =>
                Js.Min(new List<double> { double.PositiveInfinity, Js.Spread(taken.ConvertAll(t => Apart(c, t))) });
            if (Gap(look.top) >= SAME) return;
            var was = look.top;
            look.top = SPARE.Reduce(look.top, (best, c) => Gap(c) > Gap(best) ? c : best);
            if (look.bottom == was) look.bottom = look.top;
        }
    }
}
