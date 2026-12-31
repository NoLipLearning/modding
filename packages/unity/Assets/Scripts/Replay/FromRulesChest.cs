using System.Text.RegularExpressions;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// What the officer carries, as far as the video has to know (`DEFAULT_EQUIPMENT` in sim/src/equipment.ts). Goes when the
    /// rules are in C#.
    public sealed class ChestKit
    {
        public int pistolRounds = 15, sprayBursts = 5;
        public double pistolReload = 1.6, pistolReady = 1.3, taserReload = 2, taserReady = 1.8, taserRange = 9, tasedFor = 5.5, sprayRange = 3.4, sprayCone = 0.32;
        /// How wide the fire extinguisher's powder goes (sim/src/extinguisher.ts).
        public double powderCone = 0.24;
    }

    /// Who says a line and in which voice (sim/src/dialogue/floor.ts, sim/src/backup.ts, shared/src/voiceCast.ts). Goes with the rules as well.
    public static class FromRulesVoices
    {
        public const string BackupName = "Unit 14";

        public static string VoiceOf(Ev e)
        {
            if (e.type == "radio") return string.IsNullOrEmpty(e.OtherText("from")) ? "dispatch" : "civilian";
            if (e.type == "cmd" || e.type == "ask") return "officer";
            return e.who == "driver" || e.who == "civilian" || e.who == "medic" || e.who == "dispatch" ? e.who : "officer";
        }

        const string Blank = "[\\t\\n\\v\\f\\r \\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000\\ufeff]+";
        /// Whose lines these are, for the cast; null: nobody's in particular.
        public static string SpeakerSlot(string incident, Ev e, string personality)
        {
            if (e.type == "radio")
            {
                var from = e.OtherText("from");
                return string.IsNullOrEmpty(from) ? "dispatch" : Regex.Replace(from.ToLowerInvariant(), Blank, "");
            }
            if (e.type != "speak") return null;
            if (e.who == "driver")
            {
                var si = e.si ?? 0;
                return $"{incident}/{(si != 0 ? "extra" + si : "driver")}{(si == 0 && !string.IsNullOrEmpty(personality) ? "#" + personality : "")}";
            }
            if (e.who == "civilian") return string.IsNullOrEmpty(e.civ) ? null : $"{incident}/{e.civ}";
            return e.who == "medic" || e.who == "dispatch" ? e.who : null;
        }

        /// About how long a line takes to say (client/src/audio/speech.ts).
        public static double LineSeconds(string text) => 0.6 + Regex.Split(text, Blank).Length / 2.6;
    }
}
