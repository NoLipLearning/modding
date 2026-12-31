using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using Newtonsoft.Json;

namespace PaidLeave.GameSound
{
    /// Which actor speaks for whom, and which lines each of them has recorded. Made by tools/voice-studio, in
    /// content/voices/cast.json. Today's game: shared/src/voiceCast.ts and voice.ts.
    public sealed class VoiceCast
    {
        public Dictionary<string, string> slots = new Dictionary<string, string>();
        /// Each take an actor has (actor/role/line) and how long it is.
        public Dictionary<string, double> seconds = new Dictionary<string, double>();
        /// Whether an actor is a man ("m") or a woman ("f").
        public Dictionary<string, string> sexes = new Dictionary<string, string>();

        public void Read(string json) { if (json != null) JsonConvert.PopulateObject(json, this); }

        /// 0 is the main suspect, 1 the first of the others.
        public static string Suspect(string incident, int si = 0, string personality = null) =>
            incident + "/" + (si > 0 ? "extra" + si.ToString(CultureInfo.InvariantCulture) : "driver") + (si == 0 && !string.IsNullOrEmpty(personality) ? "#" + personality : "");
        /// The body a slot names, without the rolled personality.
        public static string Body(string slot) { var at = slot.IndexOf('#'); return at < 0 ? slot : slot.Substring(0, at); }

        public string Actor(string slot)
        {
            if (string.IsNullOrEmpty(slot)) return null;
            if (slots.TryGetValue(slot, out var a)) return a;
            var body = Body(slot);
            if (slots.TryGetValue(body, out a)) return a;
            // The walk-ons can turn up on any call, so each has one voice under "walkon/<id>".
            var parts = body.Split('/');
            return slots.TryGetValue("walkon/" + (parts.Length > 1 ? parts[1] : "undefined"), out a) ? a : null;
        }
        /// The actor's own recording of this line, if there is one.
        public string Take(string slot, string role, string key)
        {
            // The narrator is nobody on the scene, so he comes without a slot.
            var actor = Actor(slot ?? (role == "narrator" ? role : null));
            if (actor == null || role == "officer") return null;
            var take = actor + "/" + role + "/" + key;
            return seconds.TryGetValue(take, out var s) && s != 0 ? take : null;
        }

        /// The file name of a spoken line: its first words, and a short hash of the whole of it.
        public static string LineKey(string text)
        {
            var words = new StringBuilder();
            foreach (var c in text.ToLowerInvariant())
            {
                if (c == '\u2019' || c == '\'') continue;
                if (c >= 'a' && c <= 'z' || c >= '0' && c <= '9') words.Append(c);
                else if (words.Length > 0 && words[words.Length - 1] != ' ') words.Append(' ');
            }
            var n = words.ToString().TrimEnd(' ');
            var h = 2166136261u;
            foreach (var c in n) h = unchecked((h ^ c) * 16777619u);
            var slug = string.Join("-", n.Split(' ').Take(6));
            if (slug.Length > 40) slug = slug.Substring(0, 40);
            slug = slug.TrimEnd('-');
            return (slug.Length == 0 ? "line" : slug) + "-" + h.ToString("x8", CultureInfo.InvariantCulture).Substring(0, 6);
        }
        /// Take `n` of a line that is said more than once.
        public static string TakeKey(string key, int n) => n > 1 ? key + "-t" + n.ToString(CultureInfo.InvariantCulture) : key;
    }
}
