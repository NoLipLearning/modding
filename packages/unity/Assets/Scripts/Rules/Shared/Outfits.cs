// From packages/shared/src/outfits.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class SharedOutfits
    {
        /// <summary>
        /// What people wear (character plan C8): four builds, twelve outfits and the small things that can
        /// come off (hats, glasses). The rules roll them from the run's seed so both co-op players and the
        /// replay see the same person; the client draws them.
        /// </summary>
        /// <summary>Body builds: widths, belly and head only. Height stays the same for everyone.</summary>
        public static readonly List<string> BUILDS = new List<string> { "slim", "average", "heavy", "stocky" };

        /// <summary>Man or woman: sets the body shape, the voice and the grunts (Eric, Dec 20).</summary>
        public static readonly List<string> SEXES = new List<string> { "m", "f" };

        /// <summary>Outfits: a set of add-on shapes plus a colour scheme. `tee` (plain tee and jeans) is the default.</summary>
        public static readonly List<string> OUTFITS = new List<string> {
            "tee",
            "apron",
            "bartender",
            "tank",
            "jogger",
            "polo",
            "hoodie",
            "robe",
            "suit",
            "hivis",
            "biker",
            "cardigan",
            "western",
            "workwear",
            "sweatshirt",
            "quilted",
            "turnout",
            "medic",
            "judge",
        };

        /// <summary>A hairstyle a call can ask for; otherwise it comes from the person's colours.</summary>
        public static readonly List<string> HAIRDOS = new List<string> {
            "short",
            "long",
            "buzz",
            "bald",
            "bun",
            "curly",
            "set",
            "crop",
            "bob",
        };

        /// <summary>Hats that come off on a head hit.</summary>
        public static readonly List<string> HATS = new List<string> {
            "cap",
            "visor",
            "beanie",
            "hardhat",
            "headlamp",
            "fireHelmet",
            "chiefHelmet",
            "santa",
            "skiMask",
        };

        /// <summary>How dispatch says it ("red cap", "a bathrobe"), for descriptions.</summary>
        public static readonly Table<string> OUTFIT_WORDS = new Table<string> {
            ["tee"] = "T-shirt and jeans",
            ["apron"] = "work apron",
            ["bartender"] = "white shirt and black vest",
            ["tank"] = "stained tank top",
            ["jogger"] = "running gear",
            ["polo"] = "polo shirt",
            ["hoodie"] = "hoodie",
            ["robe"] = "bathrobe and slippers",
            ["suit"] = "suit",
            ["hivis"] = "hi-vis vest",
            ["biker"] = "leather biker vest",
            ["cardigan"] = "cardigan",
            ["western"] = "western shirt and a big belt buckle",
            ["workwear"] = "tan work clothes",
            ["sweatshirt"] = "old sweatshirt",
            ["quilted"] = "quilted vest over a work shirt",
            ["turnout"] = "firefighter gear",
            ["medic"] = "white medic uniform",
            ["judge"] = "black judge's robe",
        };

        public static readonly Table<string> HAT_WORDS = new Table<string> {
            ["cap"] = "cap",
            ["visor"] = "visor",
            ["beanie"] = "beanie",
            ["hardhat"] = "hard hat",
            ["santa"] = "Santa hat",
            ["skiMask"] = "ski mask",
            ["headlamp"] = "headlamp",
            ["fireHelmet"] = "fire helmet",
            ["chiefHelmet"] = "white fire helmet",
        };
    }
}
