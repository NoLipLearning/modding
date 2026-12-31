using System;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.GameSound
{
    /// How long a caption stays up and how much of it shows, from how long its voice really lasts. Today: audio/captionTime.ts.
    public static class CaptionTime
    {
        /// How long it stays after its voice.
        public const double Tail = 0.6;
        /// It counts as being said until this long after its voice stops; then it is dimmed history.
        public const double Sync = 0.2;
        /// Lines shorter than this come up whole: there is no time to read them a phrase at a time.
        public const double PhraseMin = 2.5;

        static readonly Regex Gap = new Regex(@"\s+", RegexOptions.CultureInvariant);
        static readonly Regex Breath = new Regex(@"(?<=[.!?,;:\u2014])\s+", RegexOptions.CultureInvariant);
        static int Words(string text) => Gap.Split(text.Trim()).Count(w => w.Length > 0);

        /// A guess until the real length is known.
        public static double Estimate(string text) => Math.Max(1.8, Words(text) / 2.6 + 0.8);
        /// The caption of a recording of `seconds`.
        public static double ForClip(double seconds) => seconds + Tail;
        /// About how long a line takes to say.
        public static double LineSeconds(string text) => 0.6 + Gap.Split(text).Length / 2.6;
        /// Split where a speaker would breathe: after a sentence, a comma, a dash.
        public static string[] Phrases(string text) => Breath.Split(text).Where(p => p.Length > 0).ToArray();

        /// What is on the screen `at` seconds into a line of `seconds`: phrase by phrase, each as the voice reaches it by its
        /// share of the letters.
        public static string Shown(string text, double at, double seconds)
        {
            var parts = Phrases(text);
            if (parts.Length < 2 || seconds < PhraseMin || at >= seconds) return text;
            double total = parts.Sum(p => p.Length), before = 0;
            var shown = 0;
            foreach (var p in parts)
            {
                if (before / total * seconds > at + Sync / 2) break;
                shown++;
                before += p.Length;
            }
            return string.Join(" ", parts.Take(Math.Max(1, shown)));
        }
        /// Its voice is on: it is drawn bright.
        public static bool Live(double spokenUntil, double now) => now <= spokenUntil + Sync;
    }
}
