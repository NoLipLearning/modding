// From packages/sim/src/search.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Search
    {
        internal static readonly List<string> KNIVES = new List<string> {
            "a folding knife",
            "a butterfly knife, \"for fruit\"",
            "a box cutter, no box",
        };

        internal static readonly List<string> DRUGS = new List<string> {
            "a baggie of white powder (\"it's baby formula\")",
            "six pre-rolled joints in a sunglasses case",
            "a pill bottle with someone else's name on it",
            "a sandwich bag of mushrooms (not the pizza kind)",
        };

        internal static readonly List<string> CASH = new List<string> {
            "$2,300 in small bills",
            "a roll of twenties held with a hair tie",
            "$41 and a casino chip",
        };

        internal static readonly List<string> JUNK = new List<string> {
            "a Bitcoin seed phrase on a napkin",
            "three phones, all \"mine\"",
            "a parking ticket from 2019",
            "a half-eaten corn dog",
            "a library card (overdue)",
            "a vape shaped like a USB stick",
            "a business card: \"Sovereign Citizen, Esq.\"",
            "a fortune cookie fortune: \"You will be searched\"",
            "a TV remote, no explanation",
            "a coupon for 10% off bail bonds",
        };

        /// <summary>Rolls what is in his pockets. `gun` is the gun already in his waistband (found for sure).</summary>
        public static List<IPersonnelEntry> RollFinds(World world, bool gun)
        {
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x5ea7c4), 0));
            var wanted = StopRules.WANTED.Contains(StopRules.RecordOf(world));
            var mood = world.driver.temper?.start ?? "calm";
            var shady = (wanted ? 0.35 : 0) + (mood == "hostile"
                ? 0.25
                : mood == "nervous" ? 0.2 : mood == "drunk" ? 0.15 : 0);
            var @out = new List<IPersonnelEntry>();
            if (gun) @out.Add(new PersonnelEntry { kind = "gun", text = "a loaded pistol in the waistband" });
            if (rng.Next() < 0.08 + shady * 0.6)
                @out.Add(new PersonnelEntry { kind = "knife", text = rng.Pick(KNIVES) });
            if (rng.Next() < 0.12 + shady) @out.Add(new PersonnelEntry { kind = "drugs", text = rng.Pick(DRUGS) });
            if (rng.Next() < 0.05 + shady * 0.4) @out.Add(new PersonnelEntry { kind = "cash", text = rng.Pick(CASH) });
            // Everyone has something stupid in their pockets.
            if (rng.Next() < 0.75) @out.Add(new PersonnelEntry { kind = "junk", text = rng.Pick(JUNK) });
            return @out;
        }

        /// <summary>What the officer says out loud about it.</summary>
        public static string FindsLine(List<IPersonnelEntry> finds)
        {
            bool Has(string k) => finds.Exists(f => f.kind == k);
            if (Has("gun")) return "Gun! He's got a gun in his waistband. I've got it.";
            if (Has("knife") && Has("drugs")) return "Knife, and... yeah, that is not oregano.";
            if (Has("knife")) return "Blade in the pocket. Taking that.";
            if (Has("drugs")) return "No weapons. But we're going to talk about what's in this baggie.";
            return "He's clear. No weapons.";
        }
    }
}
