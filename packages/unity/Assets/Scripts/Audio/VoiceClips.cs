using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace PaidLeave.GameSound
{
    /// How a line is said this time: which recording of it, and how loud.
    public sealed class Delivery { public int? take; public double? loud; }

    /// A recorded line that is playing.
    public sealed class Playing
    {
        public double Seconds;
        /// Ends it at once. A fade would play part of the old word under the next speaker.
        public Action Stop;
        /// Turns it down, or back up to 1: somebody talks over the footage.
        public Action<double> Level;
    }

    /// Recorded voice lines. `voice/index.json` lists every one there is; they are read in as they are needed, and a line whose
    /// recording isn't in yet is a murmur. Today's game: audio/clips.ts.
    public sealed class VoiceClips
    {
        readonly Engine all;
        Dictionary<string, string> index = new Dictionary<string, string>();
        /// Where the voice is in a file, how long it lasts, and the gain that evens it out with the speaker's other lines (for an
        /// actor's own takes in two lists: `castTrim` without the gain, `castLevels`).
        Dictionary<string, double[]> trims = new Dictionary<string, double[]>(), castTrim = new Dictionary<string, double[]>();
        Dictionary<string, double> castLevels = new Dictionary<string, double>();
        // All the people of a call fit in: a drone flight alone has 190 lines, 68 MB. With less room they push each other out and are read
        // in again without end. What is really in memory has a limit of its own (`Shelf.Room`).
        readonly ClipCache clips = new ClipCache(actors: 80 * 1024 * 1024);
        readonly List<Source> playing = new List<Source>();

        public VoiceClips(Engine all) => this.all = all;
        Wires W => all.Sfx.W;

        internal void Begin()
        {
            all.Lips.Warm();
            all.Cast.Read(all.Host.Text("voice/cast.json"));
            Read("voice/trim.json", ref trims, "clips");
            Read("voice/castLevels.json", ref castLevels);
            Read("voice/castTrim.json", ref castTrim);
            Read("voice/index.json", ref index, "clips");
            var ids = new Queue<string>(ClipCache.Turns(ClipCache.Startup(index)));
            void Work() { if (ids.Count > 0) Load(ids.Dequeue(), Work); }
            for (var i = 0; i < 3; i++) Work();
        }
        void Read<T>(string path, ref T to, string part = null) where T : class
        {
            var text = all.Host.Text(path);
            if (text == null) return;
            JToken all_ = JObject.Parse(text);
            to = (part == null ? all_ : all_[part])?.ToObject<T>() ?? to;
        }

        string FileFor(string id)
        {
            if (!id.StartsWith("cast/", StringComparison.Ordinal)) return index.TryGetValue(id, out var f) ? f : null;
            return all.Cast.seconds.TryGetValue(id.Substring(5), out var s) && s != 0 ? id + ".m4a" : null;
        }
        readonly Dictionary<string, string> keys = new Dictionary<string, string>();
        /// The same few lines are asked for again and again while somebody may say them.
        string KeyOf(string text)
        {
            if (keys.TryGetValue(text, out var key)) return key;
            if (keys.Count > 2000) keys.Clear();
            return keys[text] = VoiceCast.LineKey(text);
        }
        /// `reaction`: a sound without words (scream, gasp) in place of the text.
        string IdOf(string text, string voice, string slot, string reaction, int take)
        {
            var key = reaction ?? KeyOf(text);
            var kind = reaction != null ? "reaction" : voice;
            var first = all.Cast.Take(slot, kind, key);
            // A take nobody has recorded yet: the nearest calmer one plays (the rules time it the same way).
            for (var n = take; n > 1; n--)
            {
                var again = VoiceCast.TakeKey(key, n);
                var own = all.Cast.Take(slot, kind, again);
                if (own != null) return "cast/" + own;
                if (first == null && reaction == null && index.ContainsKey(voice + "/" + again)) return voice + "/" + again;
            }
            return first != null ? "cast/" + first : voice + "/" + key;
        }

        /// The next take of a person's sound: each one in turn, so the same scream never comes twice in a row.
        readonly Dictionary<string, long> turns = new Dictionary<string, long>();
        int NextReaction(string slot, string cue)
        {
            var takes = 1;
            while (all.Cast.Take(slot, "reaction", VoiceCast.TakeKey(cue, takes + 1)) != null) takes++;
            var key = slot + "/" + cue;
            var turn = turns.TryGetValue(key, out var t) ? t : VoiceTone.Pick(slot);
            turns[key] = turn + 1;
            return (int)(turn % takes) + 1;
        }

        // ---- Reading them in ----
        readonly Dictionary<string, List<Action>> waiting = new Dictionary<string, List<Action>>();
        readonly Dictionary<string, double> retryAfter = new Dictionary<string, double>();

        /// Reads a line's recording ahead of time. False: there is none. Else `then` hears whether it can play.
        public bool Soon(string text, string voice, string slot = null, Delivery how = null, Action<bool> then = null)
        {
            var id = IdOf(text, voice, slot, null, how?.take ?? 1);
            if (W.Desk == null || FileFor(id) == null) return false;
            if (clips.Has(id)) { if (then != null) all.Soon(() => then(true)); }
            else Load(id, then == null ? (Action)null : () => then(clips.Has(id)));
            return true;
        }
        void Load(string id, Action done)
        {
            if (retryAfter.TryGetValue(id, out var again) && again > all.Ms) { if (done != null) all.Soon(done); return; }
            if (waiting.TryGetValue(id, out var others)) { if (done != null) others.Add(done); return; }
            var file = FileFor(id);
            if (W.Desk == null || file == null || clips.Has(id)) { if (done != null) all.Soon(done); return; }
            var after = waiting[id] = new List<Action>();
            if (done != null) after.Add(done);
            all.Load("voice/" + file, c =>
            {
                if (c != null) clips.Set(id, c);
                if (clips.Has(id)) retryAfter.Remove(id);
                else retryAfter[id] = all.Ms + 30000;
                waiting.Remove(id);
                foreach (var f in after) all.Soon(f);
            });
        }
        /// Tells when every recording asked for so far is in, or can't be; after `most` milliseconds at the latest.
        public void Settled(Action done, double most = 4000)
        {
            if (waiting.Count == 0) { all.Soon(done); return; }
            var left = waiting.Count;
            var over = false;
            void Over() { if (over) return; over = true; all.After(0, done); }
            foreach (var w in waiting.Values) w.Add(() => { if (--left == 0) Over(); });
            all.After(most, Over);
        }

        /// How many recordings of lines are still on their way.
        public int Reading => waiting.Count;
        public (int listed, int ready, long bytes) Stats => (index.Count + all.Cast.seconds.Count, clips.Count, clips.Used);
        /// The recording is in and would play.
        public bool Has(string text, string voice, string slot = null) => W.Desk != null && clips.Has(IdOf(text, voice, slot, null, 1));
        /// How many recorded lines are playing: the car's radio dips under any of them.
        public int Count => playing.Count;

        // ---- Who is louder than whom ----
        /// How far the officer's own voice drops while somebody at the scene is heard as well.
        const double OfficerUnder = 0.8;
        /// The shoulder radio is louder by itself, and dispatch was measured lower for it. A person's own takes are all measured for
        /// the open air, so the sergeant's come down by the same 12.3 dB here.
        const double CastOnRadio = 0.24;
        readonly Dictionary<Gain, double> radioGains = new Dictionary<Gain, double>(), officerGains = new Dictionary<Gain, double>();
        double radioDuck = 1;
        /// People at the scene (not the officer, not the radio) who are talking.
        int sceneVoices;
        void BalanceOfficer(double at)
        {
            foreach (var g in officerGains) g.Key.Level.Toward(g.Value * (sceneVoices > 0 ? OfficerUnder : 1), at, 0.03);
        }
        /// Turns dispatch down (1: as usual) while somebody at the scene speaks. It goes on.
        internal void DuckRadio(double k)
        {
            radioDuck = k;
            foreach (var g in radioGains) g.Key.Level.Value = g.Value * k;
        }

        /// Puts a voice where its speaker stands. Only the direction: how loud it is from there is already worked out.
        static Node Placed(Desk d, V3? at, Node to)
        {
            if (!(at is { } p)) return to;
            var place = d.Panner();
            place.Heads = true;
            place.Fade = Fade.Linear;
            place.Rolloff = 0;
            place.X.Value = p.x;
            place.Y.Value = p.y == 0 ? 1.5 : p.y;
            place.Z.Value = p.z;
            place.To(d.Gain(Sfx.PlacedMakeUp)).To(to);
            return place;
        }

        double ear, earAt;
        /// What comes out of the speakers right now: the sound card's clock moves in jumps and runs ahead of the ear, so it is evened
        /// out and the way to the speakers taken off. A clip's tape stands still at the moment being drawn.
        double Heard(Desk d)
        {
            if (d.Offline) return d.Now;
            var now = all.Wall;
            var s = d.Now - d.Late;
            var guess = ear + now - earAt;
            ear = Math.Abs(guess - s) < 0.08 ? guess + (s - guess) * 0.08 : s;
            earAt = now;
            return ear;
        }

        /// The low-pass wide open: nothing in the way.
        const double Open = 20000;
        readonly Dictionary<string, Source> speaking = new Dictionary<string, Source>();
        sealed class Cry { public Action Stop; }
        readonly Dictionary<string, Cry> cries = new Dictionary<string, Cry>();
        int epoch;

        static double Muffled(double? cutoff) => cutoff == null || cutoff == 0 ? Open : cutoff.Value;

        /// Plays the recording of a line. Null: there is none ready, and the caller falls back to a murmur. Dispatch goes through the
        /// shoulder radio, everybody else through the bodycam's mic.
        /// `muffle`: for a voice in the world, the low-pass it is heard through (0: clear); left out, the officer's own voice is dry.
        /// `rate`: how fast it is said. `at`: where the speaker stands. `skip`: seconds of the line that are gone already.
        /// `within`: the most time it has; one that would run longer is said a little quicker, never cut short.
        public Playing Play(string text, string voice, double volume, double? muffle = null, double rate = 1, Speaker at = null, double skip = 0, string slot = null, string reaction = null, Delivery how = null, double within = double.PositiveInfinity)
        {
            var w = W;
            var d = w.Desk;
            if (all.Sfx.Graph == null) return null;
            var take = how?.take ?? 1;
            var id = IdOf(text, voice, slot, reaction, take);
            // Said again it is the next, angrier recording: read in now, or it would start as a murmur.
            var next = IdOf(text, voice, slot, reaction, take + 1);
            if (next != id && !clips.Has(next)) Load(next, null);
            var clip = clips.Get(id);
            if (clip == null)
            {
                if (FileFor(id) != null) Load(id, null);
                return null;
            }
            // New dialogue always wins over a cry that is still playing or on its way.
            var actor = all.Cast.Actor(slot);
            var actorSlot = actor != null && reaction == null ? slot : null;
            if (actorSlot != null && cries.TryGetValue(actorSlot, out var cry)) { cry.Stop?.Invoke(); cries.Remove(actorSlot); }
            var src = d.Source();
            if (actorSlot != null) speaking[actorSlot] = src;
            src.Clip = clip;
            var gain = d.Gain();
            // Only the part of the file with the voice in it, as loud as the speaker's other lines.
            bool radio = voice == "dispatch", officer = voice == "officer", cast = id.StartsWith("cast/", StringComparison.Ordinal);
            double from = 0, length = clip.Seconds, level = 1;
            if (trims.TryGetValue(id, out var trim)) (from, length, level) = (trim[0], trim[1], trim[2]);
            else if (cast)
            {
                if (castTrim.TryGetValue(id.Substring(5), out trim)) (from, length) = (trim[0], trim[1]);
                level = (castLevels.TryGetValue(id.Substring(5), out var l) ? l : 1) * (radio ? CastOnRadio : 1);
            }
            var person = !radio && !officer && voice != "narrator";
            // A yelp or a scream with no words stands out like the recorded ones in sfx/; a gasp is no louder than talk.
            var loud = how?.loud ?? (reaction != null ? reaction == "gasp" ? VoiceTone.Talk : 1 : VoiceTone.Loudness(text, voice));
            // The ceiling is for the volume asked for: a soft take still gets all the gain it was measured to need.
            var full = Math.Max(0, Math.Min(1.5 * loud * Math.Max(1, level), volume * level * loud * w.Volumes.voice));
            gain.Level.Value = radio ? full * radioDuck : officer && sceneVoices > 0 ? full * OfficerUnder : full;
            // A man's take said by a woman (or the other way round) is played higher (or lower).
            if (cast) rate *= all.Tone.OfCast(slot);
            else if (reaction == null) rate *= all.Tone.Of(slot, voice);
            var whole = Math.Min(length, clip.Seconds);
            rate = Math.Max(rate, whole / within);
            src.Speed.Value = rate;
            // The officer's own voice stays dry; everybody else sits in the echo of the place.
            Node bus = radio ? w.Radio : officer && muffle == null ? w.Dry : w.Bus;
            V3 Ears() => new V3(at.At.x, at.At.y == 0 ? 1.5 : at.At.y, at.At.z);
            var spot = !radio && at != null ? all.Acoustics.At("clip", Ears()) : (Heard?)null;
            var dest = radio ? bus : Placed(d, spot?.At ?? at?.At, bus);
            Action unfollow = null;
            if (muffle != null && muffle != 0 || spot != null)
            {
                var lp = Sfx.Band(d, Pass.Low, Muffled(muffle));
                src.To(lp).To(gain);
                if (spot is { } was && muffle != null)
                {
                    var left = d.Gain();
                    gain.To(left).To(dest);
                    unfollow = all.Acoustics.Follow(() =>
                    {
                        var h = all.Acoustics.At("clip", Ears());
                        var t = d.Now;
                        lp.Pitch.Toward(Muffled(h.Cutoff), t, 0.12);
                        left.Level.Toward(h.Gain / was.Gain, t, 0.12);
                        if (!(dest is Panner place)) return;
                        place.X.Toward(h.At.x, t, 0.12);
                        place.Z.Toward(h.At.z, t, 0.12);
                    });
                }
                else gain.To(dest);
            }
            else src.To(gain).To(dest);
            if (radio) radioGains[gain] = full;
            if (officer) officerGains[gain] = full;
            if (person)
            {
                sceneVoices++;
                BalanceOfficer(d.Now);
            }
            var late = Math.Max(0, Math.Min(skip * rate, length - 0.05));
            var mouth = slot ?? (officer ? Mouths.Officer : null);
            // A scream has no words to go by.
            var shut = !string.IsNullOrEmpty(mouth) && full > 0
                ? all.Mouths.Start(mouth, () => Heard(d), clip.Pcm(0), clip.Rate, from + late, length - late, rate, text, reaction != null ? null : id, late, d.Now)
                : null;
            src.Over = () =>
            {
                unfollow?.Invoke();
                shut?.Invoke();
                if (actorSlot != null && speaking.TryGetValue(actorSlot, out var s) && s == src) speaking.Remove(actorSlot);
                playing.Remove(src);
                radioGains.Remove(gain);
                officerGains.Remove(gain);
                if (!person) return;
                sceneVoices = Math.Max(0, sceneVoices - 1);
                BalanceOfficer(d.Now);
            };
            playing.Add(src);
            src.Start(0, Math.Min(from + late, clip.Seconds), Math.Max(0.05, length - late));
            var seconds = (whole - late) / rate;
            all.Ledger.Note(new Ledger.Entry
            {
                kind = reaction != null ? "sample" : "clip", slot = slot, actor = actor, speaker = reaction ?? voice, text = text,
                key = VoiceCast.LineKey(text), bus = radio ? "radio" : bus == w.Dry ? "dry" : "sfx", gain = gain.Level.Value, at = at?.At,
                muffled = muffle != null && muffle != 0, seconds = seconds,
            });
            all.Sfx.NoteOnly("clip:" + id);
            return new Playing
            {
                Seconds = seconds,
                Level = k =>
                {
                    if (radio) radioGains[gain] = full * k;
                    if (officer) officerGains[gain] = full * k;
                    gain.Level.Toward(full * k * (radio ? radioDuck : officer && sceneVoices > 0 ? OfficerUnder : 1), d.Now, 0.08);
                },
                Stop = () =>
                {
                    shut?.Invoke();
                    gain.Level.Cancel(d.Now);
                    gain.Level.Set(0, d.Now);
                    src.Stop();
                },
            };
        }

        public void ResetReactions()
        {
            epoch++;
            speaking.Clear();
            foreach (var c in cries.Values.ToList()) c.Stop?.Invoke();
            cries.Clear();
            all.Mouths.Clear();
        }
        /// An actor's own scream or gasp. True for anybody with an actor, even while they speak: a general sound could change who
        /// they are. False: they have none, and one of the recorded ones for everybody plays.
        public bool Reaction(string slot, string cue, V3? at = null, double volume = 0.9, double? muffle = null)
        {
            if (all.Cast.Actor(slot) == null) return false;
            if (speaking.ContainsKey(slot)) return true;
            var how = new Delivery { take = NextReaction(slot, cue) };
            var id = IdOf("", "driver", slot, cue, how.take.Value);
            if (FileFor(id) == null) return false;
            var (was, began) = (epoch, all.Ms);
            if (cries.TryGetValue(slot, out var before)) before.Stop?.Invoke();
            var mine = cries[slot] = new Cry();
            // A clip waits for it, however long that takes.
            var patient = all.Sfx.OnTape;
            var start = all.Sfx.SameSound(() =>
            {
                if (was != epoch || !cries.TryGetValue(slot, out var c) || c != mine) return;
                if (!patient && all.Ms - began > 250) return;
                var p = Play(cue, "driver", volume, muffle, 1, at, 0, slot, cue, how);
                mine.Stop = p?.Stop;
                if (p != null) all.After(p.Seconds * 1000 + 50, () => { if (cries.TryGetValue(slot, out var c2) && c2 == mine) cries.Remove(slot); });
            });
            if (clips.Has(id)) start();
            else Load(id, start);
            return true;
        }

        /// A line with no recording yet: a low murmur for as long as it lasts, so the caption has a voice under it. `text` is only
        /// for the ledger and for how loud it is.
        internal Action Mumble(string voice, double seconds, double volume, V3? at, string text, bool muffled)
        {
            var d = W.Desk;
            if (all.Sfx.Graph == null || seconds <= 0) return null;
            var len = (int)Math.Max(1, Math.Floor(d.Rate * Math.Min(seconds, 12)));
            var clip = d.Clip(1, len, d.Rate);
            var pcm = clip.Pcm(0);
            // Syllables: bursts of soft noise about five a second, a little uneven. The same line always murmurs the same way.
            var seed = unchecked((uint)(ulong)(len * 2654435761L));
            double Rnd() => (seed = unchecked(seed * 1664525u + 1013904223u)) / 4294967296.0;
            double phase = 0, speed = 5;
            for (var i = 0; i < len; i++)
            {
                phase += speed / d.Rate;
                if (phase >= 1)
                {
                    phase -= 1;
                    speed = 3.6 + Rnd() * 3;
                }
                var s = Math.Sin(Math.PI * phase);
                pcm[i] = (float)((Rnd() * 2 - 1) * (s * s * (phase < 0.85 ? 1 : 0.2)));
            }
            var own = voice == "officer" && at == null;
            var src = d.Source();
            src.Clip = clip;
            var band = Sfx.Band(d, Pass.Band, voice == "civilian" ? 420 : voice == "officer" ? 260 : 310);
            band.Q.Value = 2.2;
            var gain = d.Gain();
            // It stays under a real voice, and a shout is still a shout.
            gain.Level.Value = Math.Max(0, Math.Min(1, volume * W.Volumes.voice)) * 0.9 * VoiceTone.Loudness(text, voice);
            src.To(band).To(gain);
            gain.To(Placed(d, at, own ? W.Dry : W.Bus));
            playing.Add(src);
            src.Over = () => playing.Remove(src);
            src.Start();
            all.Ledger.Note(new Ledger.Entry
            {
                kind = "mumble", speaker = voice, text = text, key = text.Length > 0 ? VoiceCast.LineKey(text) : null, bus = own ? "dry" : "sfx",
                gain = gain.Level.Value, at = at, muffled = muffled, seconds = Math.Min(seconds, 12),
            });
            all.Sfx.NoteOnly("mumble:" + voice);
            return () => { gain.Level.Set(0, d.Now); src.Stop(); };
        }

        internal void Stop()
        {
            ResetReactions();
            foreach (var s in playing) s.Stop();
            playing.Clear();
            officerGains.Clear();
            sceneVoices = 0;
        }

        /// The player's own recorded voice as the officer's line: thin and a little squashed like the bodycam's mic, dry, and as loud
        /// as the game's officer would say `text`.
        public Playing Pcm(float[] pcm, double rate, double volume, string text)
        {
            var d = W.Desk;
            if (all.Sfx.Graph == null || pcm.Length == 0) return null;
            var clip = d.Clip(1, pcm.Length, rate);
            pcm.CopyTo(clip.Pcm(0), 0);
            var src = d.Source();
            src.Clip = clip;
            var hp = Sfx.Band(d, Pass.High, 280);
            var lp = Sfx.Band(d, Pass.Low, 3600);
            var gain = d.Gain();
            gain.Level.Value = volume * W.Volumes.voice * VoiceTone.Mic(pcm, rate) * VoiceTone.Loudness(text, "officer");
            src.To(hp).To(lp).To(gain).To(W.Dry);
            playing.Add(src);
            src.Over = () => playing.Remove(src);
            src.Start();
            return new Playing { Seconds = clip.Seconds, Level = k => { }, Stop = () => { gain.Level.Set(0, d.Now); src.Stop(); } };
        }
    }
}
