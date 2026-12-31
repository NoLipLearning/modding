using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// One line of a recording, at its moment of the footage.
    public sealed class ReplayLine
    {
        /// Footage time it sounds from and to. A radio line waits for a quiet moment, as it does on the call.
        public double from, to;
        /// Somebody cut in, or it was over for the speaker: it stops at `to`, mid-word.
        public bool cut;
        public Ev e;
        /// Whose kind of voice (driver, officer, dispatch...), and which one of them; null: no one in particular.
        public string voice, slot;
        public bool radio;
    }

    /// A line that is sounding.
    public interface IReplayClip
    {
        void Stop();
        /// How loud, against what it was started with.
        void Level(double k);
    }

    /// The recorded voices (client/src/audio/clips.ts).
    public interface IReplaySound
    {
        /// `playClip`; null while the clip is not there. `muffle`: the low-pass where he stands, 0 clear, null for the officer's own
        /// dry voice. `skip`: seconds of the line already gone. `how`: the event, for its take and loudness. `within`: the most time it has.
        IReplayClip Play(string text, string voice, double volume, double? muffle, double rate, V3? at, double skip, string slot, Ev how, double within);
        /// `clipSoon`: load it, it is wanted in a moment. Asked again every picture until then.
        void Fetch(string text, string voice, string slot, Ev how);
    }

    /// What people said on the call, heard again in the incident video (client/src/video/replayVoices.ts). A line belongs to its
    /// moment of the footage: a pause, a freeze frame or a jump stops it, and it is picked up again where the footage has got to.
    public sealed class ReplayVoices : IReplayVoices
    {
        /// The radio keeps out of talk at the scene, but not for longer than this (seconds): then it is old news.
        public const double RadioWait = 8;
        /// How loud people are while the narrator talks over the footage.
        public const double UnderNarrator = 0.3;
        /// The breath between two lines (client/src/audio/speechQueue.ts).
        public const double VoiceGap = 0.25;
        /// Lines are fetched this far ahead (seconds of footage).
        const double Ahead = 8;
        /// Not worth joining a line with less than this left (seconds).
        const double Tail = 0.3;

        static bool Yes(JToken v) => v != null && v.Type == JTokenType.Boolean && (bool)v;
        static bool IsLine(Ev e) => e.type == "cmd" || e.type == "ask" || e.type == "speak" || e.type == "radio" && !Yes(e.Other("heard"));

        /// Who an event silences: a suspect tased, shot dead or knocked out, or a bystander killed. Null: nobody.
        static Func<ReplayLine, bool> Silenced(Ev e, out bool forGood)
        {
            Func<ReplayLine, bool> Suspect(int? si) => l => l.e.type == "speak" && l.e.who == "driver" && (l.e.si ?? 0) == (si ?? 0);
            forGood = false;
            if (e.type == "tased") return Suspect(e.si);
            if (e.type == "down")
            {
                forGood = Yes(e.Other("dead"));
                return Suspect(e.si);
            }
            if (e.type == "shot" && e.Other("hit") is JObject hit && (string)hit["kind"] == "driver") return Suspect((int?)hit["si"] ?? e.si);
            if (e.type == "civilianHit" && Yes(e.Other("dead")))
            {
                forGood = true;
                return l => l.e.type == "speak" && l.e.who == "civilian" && l.e.civ == e.id;
            }
            return null;
        }

        /// Every line of a recording with the footage time it is heard, one person at a time unless they talked over each other.
        public static List<ReplayLine> Lines(Recording rec)
        {
            var who = rec.frames.Count > 0 ? rec.frames[0].driver.personality : null;
            List<ReplayLine> talk = new List<ReplayLine>(), radio = new List<ReplayLine>();
            var gone = new List<Func<ReplayLine, bool>>();
            void Stop(List<ReplayLine> list, double t, Func<ReplayLine, bool> which = null)
            {
                foreach (var l in list) if (l.to > t && (which == null || which(l))) (l.to, l.cut) = (t, true);
            }
            foreach (var e in rec.events)
            {
                if (e.type == "cutOff") Stop(Yes(e.Other("radio")) ? radio : talk, e.t);
                var hush = Silenced(e, out var forGood);
                if (hush != null)
                {
                    Stop(talk, e.t, hush);
                    if (forGood) gone.Add(hush);
                }
                if (!IsLine(e) || string.IsNullOrEmpty(e.text)) continue;
                var voice = FromRulesVoices.VoiceOf(e);
                // Unit 14 has a voice of his own; a friend's officer sounds like any officer.
                var oi = e.oi ?? 0;
                var ai = e.type == "speak" && voice == "officer" && oi > 0 && rec.officers != null && oi < rec.officers.Count && rec.officers[oi] == FromRulesVoices.BackupName;
                var slot = ai ? "unit14" : voice == "officer" ? null : FromRulesVoices.SpeakerSlot(rec.incidentId, e, who);
                if (ai) voice = "civilian";
                var line = new ReplayLine
                {
                    from = e.t, to = e.t + (e.dur ?? FromRulesVoices.LineSeconds(e.text)), e = e,
                    voice = voice, slot = string.IsNullOrEmpty(slot) ? null : slot, radio = voice == "dispatch",
                };
                if (gone.Exists(g => g(line))) continue;
                if (line.radio) { radio.Add(line); continue; }
                if (!(e.type == "speak" && Yes(e.Other("over")))) Stop(talk, e.t);
                talk.Add(line);
            }
            var heard = new List<ReplayLine>();
            double free = 0;
            foreach (var l in radio)
            {
                var wide = l.to - l.from;
                var at = Math.Max(l.from, free);
                foreach (var o in talk) if (o.from < at + wide && o.to > at) at = o.to + VoiceGap;
                if (at - l.from > RadioWait || wide <= 0) continue;
                heard.Add(new ReplayLine { from = at, to = at + wide, cut = l.cut, e = l.e, voice = l.voice, slot = l.slot, radio = true });
                free = at + wide + VoiceGap;
            }
            return talk.Where(l => l.to - l.from > 0.05).Concat(heard).OrderBy(l => l.from).ToList();
        }

        readonly IReplaySound sound;
        readonly Func<ReplayLine, (V3? at, double volume)> place;
        readonly Func<Ev, bool> skip;
        List<ReplayLine> lines = new List<ReplayLine>();
        readonly Dictionary<Ev, double> at = new Dictionary<Ev, double>();
        /// What sounds now, in the order it began.
        readonly List<(ReplayLine line, IReplayClip clip)> on = new List<(ReplayLine, IReplayClip)>();
        /// Lines already started at this pass of the footage: a clip that ended a touch early is not begun again.
        readonly HashSet<ReplayLine> said = new HashSet<ReplayLine>();
        double last = -1;
        bool quiet;

        /// `place`: where the speaker is and how loud from there; no place for the one wearing the camera.
        /// `skip`: lines something else says (the player's own microphone), or that the player wants silent.
        public ReplayVoices(IReplaySound sound, Func<ReplayLine, (V3? at, double volume)> place, Func<Ev, bool> skip) =>
            (this.sound, this.place, this.skip) = (sound, place, skip);

        public void Load(Recording rec)
        {
            Stop();
            lines = Lines(rec);
            at.Clear();
            foreach (var l in lines) at[l.e] = l.from;
            last = -1;
        }

        /// When a line is heard (a radio line may wait), or null when it is not.
        public double? HeardAt(Ev e) => at.TryGetValue(e, out var t) ? t : (double?)null;

        void Drop(Func<ReplayLine, bool> which)
        {
            for (var i = 0; i < on.Count; i++)
            {
                if (!which(on[i].line)) continue;
                on[i].clip.Stop();
                on.RemoveAt(i--);
            }
        }

        /// Call every picture. `running`: the footage is running with its sound. `steady`: at about normal speed, so a line may
        /// start. `under`: the narrator is talking.
        public void Update(double t, bool running, bool steady, bool under)
        {
            if (!running || t < last || t - last > 1) Stop();
            last = t;
            if (under != quiet)
            {
                quiet = under;
                foreach (var s in on) s.clip.Level(under ? UnderNarrator : 1);
            }
            foreach (var l in lines)
            {
                if (l.from > t + Ahead) break;
                if (l.to <= t || skip(l.e)) continue;
                if (l.from > t)
                {
                    sound.Fetch(l.e.text, l.voice, l.slot, l.e);
                    continue;
                }
                if (!running || !steady || said.Contains(l) || l.to - t < Tail) continue;
                // Whoever spoke before has had his time, even if the computer ran behind.
                Drop(o => o.to <= t + 0.01 && o.radio == l.radio);
                var (spot, volume) = place(l);
                var c = sound.Play(l.e.text, l.voice, volume, l.voice == "officer" && spot == null ? (double?)null : 0, l.e.rate ?? 1, l.radio ? null : spot,
                    t - l.from, l.slot, l.e, (l.cut ? l.e.dur ?? double.PositiveInfinity : l.to - l.from) + VoiceGap);
                // Not here yet: it is on its way, and joins the line where it has got to.
                if (c == null) continue;
                if (under) c.Level(UnderNarrator);
                said.Add(l);
                on.Add((l, c));
            }
            Drop(l => t >= l.to + (l.cut ? 0 : VoiceGap));
        }

        public void Stop()
        {
            foreach (var s in on) s.clip.Stop();
            on.Clear();
            said.Clear();
        }
    }
}
