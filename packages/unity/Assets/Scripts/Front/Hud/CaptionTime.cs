using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// How long a caption stays up, from how long its voice line really lasts (packages/client/src/audio/captionTime.ts).
    public static class CaptionTime
    {
        public const double CaptionTail = 0.6;

        static readonly Regex Space = new Regex(@"\s+");
        static double Words(string text) => Space.Split(text.Trim()).Count(w => w != "");

        /// Until the real length is known: words at 2.6 a second plus 0.8 s, at least 1.8 s.
        public static double EstimateCaptionSeconds(string text) => Math.Max(1.8, Words(text) / 2.6 + 0.8);
        /// The longest a caption may stay when its voice never says it is done.
        public static double SpeechSafetyCap(string text) => Words(text) / 2.3 + 1.5;
        public static double ClipCaptionSeconds(double seconds) => seconds + CaptionTail;

        /// A caption counts as "being said" until this long after its voice stops; then it is dimmed.
        public const double CaptionSync = 0.2;
        /// Lines shorter than this come up whole.
        public const double PhraseMinSeconds = 2.5;

        static readonly Regex Breath = new Regex("(?<=[.!?,;:\u2014])\\s+");
        /// Splits a line where a speaker would breathe: after a sentence, a comma, a dash.
        public static List<string> PhrasesOf(string text)
        {
            // Asked for in every picture a caption is up.
            if (phrases.TryGetValue(text, out var had)) return had;
            if (phrases.Count > 200) phrases.Clear();
            return phrases[text] = Breath.Split(text).Where(p => p != "").ToList();
        }
        static readonly Dictionary<string, List<string>> phrases = new Dictionary<string, List<string>>();

        /// The part of a timed line on screen `at` seconds into its `seconds` of voice: phrase by phrase, by its share of the letters.
        public static string CaptionShown(string text, double at, double seconds)
        {
            var parts = PhrasesOf(text);
            if (parts.Count < 2 || seconds < PhraseMinSeconds || at >= seconds) return text;
            double total = parts.Sum(p => p.Length), before = 0;
            var shown = 0;
            foreach (var p in parts)
            {
                if (before / total * seconds > at + CaptionSync / 2) break;
                shown++;
                before += p.Length;
            }
            return string.Join(" ", parts.Take(Math.Max(1, shown)));
        }
        /// Is the caption's voice on? It is drawn bright then.
        public static bool CaptionLive(double spokenUntil, double now) => now <= spokenUntil + CaptionSync;
    }
}
