using System;
using System.Collections.Generic;

namespace PaidLeave.Talk
{
    /// A line the officer said with the player's own voice, at game time `t`.
    public sealed class Said
    {
        public string id, heard;
        public double t;
        public Clip clip;
    }

    /// The player's own voice for this call (mic/store.ts), kept in memory only: never written to disk or sent
    /// anywhere. The live game and the bodycam replay both play from here. It is emptied at the start
    /// of the next call, or by "Delete my voice".
    public sealed class VoiceStore
    {
        (string id, Clip clip, string heard, double at)? pending;
        readonly List<Said> said = new List<Said>();

        /// `real` (the player's own), `game` (the officer's) or `muted`.
        public string ReplayVoice { get; set; } = "real";

        /// A line the mic heard and the officer is about to say with the player's voice.
        public void Stage(string id, Clip clip, string heard, double nowMs) => pending = (id, clip, heard, nowMs);

        /// The officer's line for `id` is starting at game time `t`: hands over the staged voice (once), and
        /// keeps it for the replay. A staged voice that is over 4 s old is not used, since the order never went out.
        public Said Claim(string id, double t, double nowMs)
        {
            if (!(pending is { } p) || p.id != id || nowMs - p.at > 4000) return null;
            pending = null;
            var s = new Said { id = id, t = t, clip = p.clip, heard = p.heard };
            said.Add(s);
            if (said.Count > 60) said.RemoveAt(0);
            return s;
        }

        /// The player's voice for a recorded line, or null (the replay asks with the event's time).
        public Said VoiceFor(string id, double t) => said.Find(s => s.id == id && Math.Abs(s.t - t) < 0.02);

        public int SaidCount => said.Count;

        /// New call: yesterday's voice is not carried over.
        public void NewCall()
        {
            pending = null;
            said.Clear();
        }
        /// "Delete my voice".
        public void DeleteAll() => NewCall();
    }
}
