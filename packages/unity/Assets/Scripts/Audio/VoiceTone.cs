using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.GameSound
{
    /// Who on a call is a man and who is a woman, how high each speaks, and how loud a line is by its words. Today's game:
    /// audio/voiceTone.ts and voicePick.ts.
    public sealed class VoiceTone
    {
        readonly VoiceCast cast;
        readonly Dictionary<string, bool> women = new Dictionary<string, bool>();
        readonly Dictionary<long, bool> byPick = new Dictionary<long, bool>();
        /// The twelve of the fire department, in order: who is a woman.
        static readonly bool[] Crew = { false, false, true, true, false, false, false, true, false, false, true, false };

        public VoiceTone(VoiceCast cast) { this.cast = cast; Clear(); }

        /// `sex`: "f" is a woman, anything else a man.
        public void Tell(string slot, string sex) { women[slot] = byPick[Pick(slot)] = sex == "f"; }
        public void Clear()
        {
            women.Clear();
            byPick.Clear();
            for (var i = 0; i < Crew.Length; i++) Tell(FireSlot(i), Crew[i] ? "f" : "m");
            Tell("dale", "m"); // the partner is a man who borrows the bystander's voice
        }
        public static string FireSlot(int man) => "fire/" + man.ToString(System.Globalization.CultureInfo.InvariantCulture);
        /// Everybody on a call: the main suspect, the others, and the bystanders by their names.
        public void Tell(string incident, string driver, IReadOnlyList<string> extras, IReadOnlyList<(string id, string sex)> civilians)
        {
            Clear();
            Tell(VoiceCast.Suspect(incident), driver);
            for (var i = 0; i < extras.Count; i++) Tell(VoiceCast.Suspect(incident, i + 1), extras[i]);
            foreach (var c in civilians) Tell(incident + "/" + c.id, c.sex);
        }

        /// A steady number for one person, which chooses the recorded yelp, scream or groan they make.
        public static long Pick(string slot)
        {
            var h = 0x811c9dc5u;
            foreach (var c in slot) h = unchecked((h ^ c) * 0x01000193u);
            return h;
        }
        /// How fast, and so how high, one person's yelps play.
        internal static double Rate(long? pick) => pick == null ? 1 : 0.84 + (pick.Value >> 11) % 33 / 100.0;

        /// A man's line for a woman: about three semitones up. A woman's for a man: two and a half down.
        const double Up = 1.2, Down = 0.86;
        internal double Of(string slot, string voice)
        {
            if (string.IsNullOrEmpty(slot) || !women.TryGetValue(VoiceCast.Body(slot), out var woman)) return 1;
            if (woman && (voice == "driver" || voice == "officer" || voice == "medic" || voice == "narrator")) return Up;
            return !woman && voice == "civilian" ? Down : 1;
        }
        /// An actor's own take: as recorded, unless the body on this call is of the other sex.
        internal double OfCast(string slot)
        {
            var actor = cast.Actor(slot);
            if (actor == null || !women.TryGetValue(VoiceCast.Body(slot), out var woman)) return 1;
            var voiced = cast.sexes.TryGetValue(actor, out var s) && s == "f";
            return woman == voiced ? 1 : woman ? Up : Down;
        }
        internal bool Woman(long? pick) => pick != null && byPick.TryGetValue(pick.Value, out var w) && w;

        /// A man's pain sound and the woman's set that goes for it.
        internal static readonly Dictionary<string, string> Hers = new Dictionary<string, string>
        {
            ["shot_gasp"] = "w_shot", ["shot_cry"] = "w_shot", ["pain_deep_man"] = "w_shot", ["pain_high_voice"] = "w_yelp",
            ["hit_grunt_light"] = "w_grunt", ["hit_grunt_heavy"] = "w_grunt", ["hit_yelp_sharp"] = "w_yelp", ["punch_taken"] = "w_grunt",
            ["punch_effort"] = "w_grunt", ["resist_grunt"] = "w_grunt", ["dying_groan"] = "w_dying", ["winded_gasp"] = "w_gasp",
            ["fear_gasp"] = "w_gasp", ["fear_squeal"] = "w_scream", ["surrender_wail"] = "w_scream", ["dog_bitten_scream"] = "w_scream",
            ["taser_scream_long"] = "w_taser_scream", ["taser_scream_short"] = "w_taser_scream", ["taser_mama"] = "w_taser_scream",
        };
        /// A man's recording for a woman who has no sound of her own for it.
        internal const double HerPitch = 1.35;

        internal const double Talk = 0.55, Shout = 1.4, Scream = 2.2;
        const RegexOptions Any = RegexOptions.ECMAScript;
        static readonly Regex Hurt = new Regex(@"\b(ow+|a+h+|argh|help|oh,? (my )?god|jesus|don't shoot|get (it )?off|please)\b", Any);
        static readonly Regex Friendly = new Regex(@"(^|[.!?] )(thanks|thank you|hello|have a (good|nice|great)|good (morning|evening|night|luck)|nice to|happy (birthday|new)|merry|congrat\w*|welcome|(man|boy), it's|you're welcome)\b", Any);
        static readonly Regex Aah = new Regex(@"^aa+h\b", Any);
        static readonly Regex Parts = new Regex(@"[^.!?]+[.!?-]*", RegexOptions.CultureInvariant);

        /// How loud a line is by its words. Recordings are all equally loud, so talk is the same for everybody and only a shout
        /// or a scream stands out.
        public static double Effort(string text)
        {
            int letters = 0, small = 0;
            foreach (var c in text) if (c >= 'a' && c <= 'z') { letters++; small++; } else if (c >= 'A' && c <= 'Z') letters++;
            var low = text.ToLowerInvariant();
            if (Aah.IsMatch(low) || letters >= 6 && small == 0) return Scream;
            var parts = Parts.Matches(text);
            var shouted = parts.Cast<Match>().Count(p => p.Value.Contains("!"));
            if (shouted == 0) return Talk;
            var hurt = Hurt.IsMatch(low);
            if (!hurt && Friendly.IsMatch(low)) return Talk;
            if (hurt && shouted == parts.Count && shouted > 1 && text.Length < 14 * shouted) return Scream;
            return shouted * 2 >= parts.Count ? Shout : Talk;
        }
        /// The same for whoever says it: a radio and a narrator never shout.
        public static double Loudness(string text, string voice) => voice == "dispatch" || voice == "narrator" ? Talk : Effort(text);

        /// The gain that brings the player's own voice to the level of the recordings. Only the moments with a voice in them count.
        public static double Mic(float[] pcm, double rate)
        {
            var n = (int)Math.Max(1, V3.Round(rate / 20));
            var power = new List<double>();
            for (var i = 0; i + n <= pcm.Length; i += n)
            {
                double e = 0;
                for (var j = i; j < i + n; j++) e += (double)pcm[j] * pcm[j];
                power.Add(e / n);
            }
            var top = power.Count == 0 ? 0 : power.Max();
            if (top == 0) return 1;
            double sum = 0;
            var voiced = 0;
            foreach (var p in power) if (p > top / 100) { sum += p; voiced++; }
            return Math.Min(12, Math.Pow(10, -15.7 / 20) / Math.Sqrt(sum / voiced));
        }
    }
}
