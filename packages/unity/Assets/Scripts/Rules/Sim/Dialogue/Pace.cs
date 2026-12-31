// From packages/sim/src/dialogue/pace.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// How soon the next line of a scene comes when the script doesn't say (Eric, Dec 24: the talk "flows"
    /// like a machine). Every reply used to start a third of a second after the last one; in a real police video
    /// 6 in 100 do, and 44 in 100 start before the other person has finished. So quick answers come quickly,
    /// awkward ones hang, and people who are worked up talk over each other. Worked out from the words alone
    /// (no luck used up), so everyone in co-op hears the same pauses.
    /// </summary>
    public sealed partial class PaceLine
    {
        public string who;
        public string text;
        public string acting;
    }

    public sealed partial class IsPacedCall
    {
        public object real;
    }

    public static class DialoguePace
    {
        /// <summary>Every ordinary call. The Real Calls keep the timing measured from their own video.</summary>
        public static bool IsPaced(IIsPacedCall call) => !Js.Truthy(call.real);

        /// <summary>Nobody talks over a man who is thinking of killing himself.</summary>
        public static readonly List<string> GENTLE = new List<string> { "person-in-crisis" };

        /// <summary>The most two lines may be heard at once: enough to sound like a row, short enough to follow.</summary>
        public const double MOST_OVER = 0.55;

        /// <summary>The longest anybody hangs before a line without the script asking for it.</summary>
        public const double LONGEST_HANG = 1.5;

        internal static readonly Regex AWKWARD = Js.Re(@"caught|sheepish|embarrass|guilty|asham|confus|evasive|regret|remember|thinking|nervous|resigned", "i");

        /// <summary>Making it up as he goes: the slowest answers of all, so a slow one is a clue (Eric, Dec 25).</summary>
        internal static readonly Regex MAKING_IT_UP = Js.Re(@"evasive|\blying\b", "i");

        internal static readonly Regex HEDGE = Js.Re(@"^(uh|um|well|i mean|i guess|like,|so,|okay, so)\b", "i");

        internal static readonly JsSet<string> RADIO = new JsSet<string>(new List<string> { "dispatch", "unit14" });

        /// <summary>0 to 1, always the same for the same two lines.</summary>
        internal static double Luck(string a, string b)
        {
            var h = 2166136261d;
            foreach (var c in Js.Chars(a + "|" + b)) h = Js.Imul(Js.Xor32(h, c.CodeAt(0)), 16777619);
            h = Js.Xor32(h, Js.Ushr(h, 15));
            return Js.Ushr(Js.Imul(h, 2246822507d), 0) % 1000 / 1000;
        }

        /// <summary>Seconds of quiet between two lines; below zero, the next one starts before this one has ended.</summary>
        public static double PaceGap(PaceLine last, PaceLine next, double lastSecs)
        {
            if (RADIO.Has(last.who) || RADIO.Has(next.who)) return 0.35;
            var r = Luck(last.text, next.text);
            double words = next.text.SplitBy(Js.Re(@"\s+", "")).Count;
            bool Loud(string t) => Js.Re(@"![""')]?$", "").IsMatch(t);
            // Never over more than a third of either line, or a short one would be lost under the other.
            double Over(double s) =>
                -Math.Min(
                    Math.Min(Math.Min(s, MOST_OVER), lastSecs * 0.3),
                    SharedVoice.EstimateLineSeconds(next.text) * 0.35
                );
            // His own next thought: he takes a breath first.
            if (last.who == next.who) return 0.4 + r * 0.6;
            if (Js.Re(@"-[""')]?$", "").IsMatch(last.text)) return 0.02;
            var asked = Js.Re(@"\?[""')]?$", "").IsMatch(last.text);
            if (Loud(next.text) && next.who != "officer")
            {
                // A row between two people: they don't wait for each other. To the officer they wait a little more.
                if (last.who != "officer") return Over(0.25 + r * 0.3);
                return asked ? 0.02 + r * 0.15 : Over(0.12 + r * 0.2);
            }
            if (asked)
            {
                if (MAKING_IT_UP.IsMatch(next.acting?.SplitBy(",").At(0) ?? "")) return LONGEST_HANG - r * 0.3;
                if (AWKWARD.IsMatch(next.acting?.SplitBy(",").At(0) ?? "") || HEDGE.IsMatch(next.text))
                    return Math.Min(LONGEST_HANG, 0.75 + r * 0.7);
                if (words <= 2) return r < 0.3 ? Over(0.1 + r * 0.3) : 0.03 + r * 0.2;
                return 0.08 + r * r * 0.8;
            }
            // The flat answer to somebody shouting lands after a beat.
            if (Loud(last.text) && !Loud(next.text)) return next.who == "officer" ? 0.1 + r * 0.4 : 0.5 + r * 0.5;
            // Everybody else: mostly right on the end of the last line, now and then before it or well after.
            if (r < 0.22) return Over(0.1 + r);
            return r > 0.88 ? 0.7 + r * 0.4 : (r - 0.22) * 0.75;
        }
    }
}
