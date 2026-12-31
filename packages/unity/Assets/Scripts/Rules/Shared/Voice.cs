// From packages/shared/src/voice.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class SharedVoice
    {
        /// <summary>Who speaks a line; each has its own AI voice and its own folder of clips.</summary>
        public static readonly List<string> VOICE_IDS = new List<string> {
            "dispatch",
            "officer",
            "driver",
            "civilian",
            "narrator",
            "medic",
        };

        /// <summary>Lower case, punctuation gone, single spaces: "GET OUT!" and "Get out." are the same line.</summary>
        public static string NormalizeLine(string text) =>
            text.ToLowerInvariant().Replace1(Js.Re(@"[’']", "g"), "").Replace1(Js.Re(@"[^a-z0-9]+", "g"), " ").Trim();

        /// <summary>
        /// The file name (without extension) of a spoken line: its first words, so a person can find it,
        /// plus a short hash of the whole line so two lines never share a file.
        /// E.g. "Show me your hands!" → "show-me-your-hands-1a2b3c".
        /// </summary>
        public static string LineKey(string text)
        {
            var n = NormalizeLine(text);
            var h = 2166136261d;
            for (int i = 0; i < n.Length; i++) h = Js.Imul(Js.Xor32(h, n.CodeAt(i)), 16777619);
            var slug = Js.Or(n.SplitBy(" ").Slice(0, 6).Join("-").Slice(0, 40).Replace1(Js.Re(@"-+$", ""), ""), "line");
            return $"{slug}-{Js.ToRadix(Js.Ushr(h, 0), 16).PadLeft(8, '0').Slice(0, 6)}";
        }

        /// <summary>The file name of take `n` of a line said more than once in a scene: "now-1a2b3c-t2". The first is the line's own.</summary>
        public static string TakeKey(string key, double n = 1) => n > 1 ? $"{key}-t{Js.Str(n)}" : key;

        /// <summary>
        /// How long a line with no recorded clip is taken to last: its words at a talking pace, plus a
        /// breath. The sim schedules by this until the line is voiced and the length table has the real one.
        /// </summary>
        public static double EstimateLineSeconds(string text)
        {
            double words = text.Trim().SplitBy(Js.Re(@"\s+", "")).FindAll(x => Js.Truthy(x)).Count;
            return Js.Round(Math.Max(0.9, words / 2.7 + 0.35) * 100) / 100;
        }
    }
}
