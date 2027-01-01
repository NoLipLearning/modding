// From packages/sim/src/dialogue/guessFace.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DialogueGuessFace
    {
        /// <summary>A face for a line nobody wrote one for, from its words. Strongest first; undefined for plain talk.</summary>
        internal static readonly List<(Regex, string)> SAID = new List<(Regex, string)> {
            (Js.Re(@"\b(don't shoot|don't kill|oh my god|oh god)\b", "i"), "terrified"),
            (Js.Re(@"\b(ow|aah|that hurts|my (leg|arm|eyes|wrist|back))\b", "i"), "hurt"),
            (Js.Re(@"\b(bless you|thank you|thanks|appreciate)\b", "i"), "grateful"),
            (Js.Re(@"\b(ha|haha|funny|hilarious)\b", "i"), "amused"),
            (Js.Re(@"\b(get off|back off|shut up|get out|leave me alone|screw you)\b", "i"), "snarling"),
            (Js.Re(@"\b(sorry|my bad|my fault|embarrassing)\b", "i"), "sheepish"),
            (Js.Re(@"\b(please|i'm begging|come on, man)\b", "i"), "pleading"),
            (
                Js.Re(@"\b(are you serious|seriously|are you kidding|you're kidding|unbelievable|excuse me)\b", "i"),
                "disbelief"
            ),
            (Js.Re(@"\b(lawyer|sue|my rights|badge number|supervisor)\b", "i"), "defiant"),
            (Js.Re(@"\b(i swear|honest|i didn't|wasn't me|never touched)\b", "i"), "innocent"),
            (Js.Re(@"\b(liar|lying|he started|she started|his fault|her fault|ask him|ask her)\b", "i"), "judgmental"),
            (Js.Re(@"\b(disgusting|gross|smells?|stinks?|puke)\b", "i"), "disgusted"),
            (Js.Re(@"\b(oh no|wait, wait|hey, hey|whoa|watch out)\b", "i"), "alarmed"),
            (Js.Re(@"\b(tired|all night|long day|whatever|fine\b)", "i"), "resigned"),
            (Js.Re(@"\b(i think|i guess|let me think|what was it|i don't remember)\b", "i"), "remembering"),
            (Js.Re(@"\b(yeah, right|sure you|oh, great|good for you)\b", "i"), "sarcastic"),
            (Js.Re(@"^(huh|what|wait)\b.*\?", "i"), "confused"),
        };

        public static string GuessFace(string text)
        {
            foreach (var (words, face) in SAID) if (words.IsMatch(text)) return face;
            if (Js.Re(@"!$", "").IsMatch(text) && text.Length > 6) return "yelling";
            if (Js.Re(@"\?$", "").IsMatch(text)) return "skeptical";
            return null;
        }

        /// <summary>Plain talk still isn't said with a blank face: it's said in the mood they came with.</summary>
        internal static readonly Table<List<string>> PLAIN = new Table<List<string>> {
            ["nervous"] = new List<string> { "sheepish", "dreading", "forcedSmile" },
            ["hostile"] = new List<string> { "stubborn", "irritated", "resentful" },
            ["drunk"] = new List<string> { "spacedOut", "goofy", "confused" },
            ["calm"] = new List<string> { "skeptical", "resigned", "deadpan" },
        };

        public static string PlainFace(string text, string temper = "calm")
        {
            var faces = PLAIN[temper] ?? PLAIN["calm"];
            return faces[(int)((double)text.Length % faces.Count)];
        }
    }
}
