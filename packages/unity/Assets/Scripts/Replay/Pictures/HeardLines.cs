using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Replay
{
    /// The narration lines this player heard in recent videos of each call, so the next video of the same call picks others
    /// (video/heardLines.ts). Kept on this computer only; losing it just allows a repeat.
    public sealed class HeardLines
    {
        const string Key = "ci.heardLines";
        /// Lines kept per call: enough for five videos of the same call.
        public const int KeepLines = 60;
        /// Calls remembered (oldest forgotten first).
        const int KeepCalls = 30;

        readonly IVideoMemory kept;
        public HeardLines(IVideoMemory kept) => this.kept = kept;

        Front.Json Read()
        {
            try
            {
                var raw = kept.Get(Key);
                if (!string.IsNullOrEmpty(raw)) return Front.Json.Parse(raw) ?? Front.Json.Object();
            }
            catch (Exception) { /* Blocked: nothing was heard. */ }
            return Front.Json.Object();
        }

        /// As in the old code it throws when the word `null` was kept, which the game itself never writes.
        public List<string> HeardFor(string callId) => Known(Read())[callId]?.Items.Select(l => l.Text).ToList() ?? new List<string>();

        static Front.Json Known(Front.Json all) => all.Is == Front.Json.Kind.Null ? throw new InvalidOperationException("no lines, but null") : all;

        /// Every narrated line in a plan.
        public static List<string> PlanLines(Plan plan) =>
            plan.freezes.Select(f => f.text).Concat(plan.voiceovers.Select(v => v.text)).Concat(plan.summary)
                .Concat(plan.press ?? new List<string>()).Append(plan.outro.text).ToList();

        public void RememberHeard(string callId, Plan plan)
        {
            try
            {
                var all = Read();
                // Something else than the game's own lines is kept under this name: it stays.
                if (all.IsList) kept.Set(Key, all.ToString());
                if (!all.IsObject) return;
                var prev = all[callId];
                if (prev != null && !prev.IsList && prev.Is != Front.Json.Kind.Null) return;
                var lines = (prev?.Items.Select(l => l.Text) ?? new string[0]).Concat(PlanLines(plan)).ToList();
                // Taken out first, so it goes to the end: the newest.
                all.Remove(callId);
                all[callId] = Front.Json.List(lines.Skip(lines.Count - KeepLines).Select(l => (Front.Json)l));
                var ids = all.Names.ToList();
                foreach (var id in ids.Take(ids.Count - KeepCalls)) all.Remove(id);
                kept.Set(Key, all.ToString());
            }
            catch (Exception) { /* Full: the next video may repeat a line. */ }
        }
    }
}
