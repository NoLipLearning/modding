// From packages/shared/src/pronouns.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class SharedPronouns
    {
        internal static readonly Table<string> SWAP = new Table<string> {
            ["he"] = "she",
            ["he's"] = "she's",
            ["he'd"] = "she'd",
            ["he'll"] = "she'll",
            ["him"] = "her",
            ["his"] = "her",
            ["himself"] = "herself",
            ["sir"] = "ma'am",
            ["man"] = "woman",
            ["guy"] = "lady",
        };

        internal static readonly Regex WORDS = Js.Re(@"\b(he's|he'd|he'll|himself|he|him|his|sir|man|guy)\b", "gi");

        /// <summary>
        /// Most shared lines (the medic, the pat-down, the incident video, the review) were written about a man.
        /// This rewords one of them for the person it is about, so a woman is never called "he". Only pass it text
        /// where every "he" is that person: written calls already say it right.
        /// </summary>
        public static string AboutPerson(string text, string sex)
        {
            if (sex != "f") return text;
            return text.Replace1(
                WORDS,
                w =>
                {
                    var to = SWAP[w.ToLowerInvariant()];
                    return w == w.ToUpperInvariant()
                        ? to.ToUpperInvariant()
                        : Js.Re(@"^[A-Z]", "").IsMatch(w) ? to.CharAt(0).ToUpperInvariant() + to.Slice(1) : to;
                }
            );
        }

        /// <summary>First names on the calls whose suspect goes by one. Everybody else is what they are: "Shoplifter", "Man at the grill".</summary>
        internal static readonly Regex NAMES = Js.Re(@"^(?:(?:mr|mrs|ms|miss|dr)\. |(?:chad|dale|danny|delphine|dennis|gary|glenn|gordon|kevin|len|miles|ricky|ron|walter)\b)", "i");

        /// <summary>Whether a suspect's label (`roles.driver.label`) is their name.</summary>
        public static bool IsNamed(string label) => NAMES.IsMatch(label);

        /// <summary>
        /// A suspect in the middle of a sentence, from their label: "the shoplifter", but "Mr. Rudd", not "the mr. rudd".
        /// A note in brackets ("Chad (the streamer)") is for the screen, not for saying.
        /// </summary>
        public static string CalledInText(string label = "Driver")
        {
            var plain = label.Replace1(Js.Re(@"\s*\(.*\)$", ""), "");
            return IsNamed(plain) ? plain : $"the {plain.ToLowerInvariant().Replace1(Js.Re(@"^the ", ""), "")}";
        }

        /// <summary>The same at the start of a sentence.</summary>
        public static string CalledFirst(string label = null) =>
            CalledInText(label ?? "Driver").Replace1(Js.Re(@"^the ", ""), "The ");
    }
}
