using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.GameSound
{
    /// Everybody's lines: the ones the game times itself, and the ones that wait their turn (dispatch, the tutorial, the video's
    /// narrator). There is one voice at a time. Today's game: audio/speech.ts. The browser's own robot voice, a developer
    /// setting there, does not exist here.
    public sealed class Speech
    {
        /// Dispatch waits for this much quiet at the scene (s), so it does not start in the breath before a reply.
        const double RadioQuiet = 1;
        /// How loud the radio stays while the officer talks over it.
        const double Duck = 0.35;
        /// A recording that arrives later than this share of its line is left out: the murmur goes on.
        const double LateJoin = 0.5;
        /// A recording that isn't read yet is waited for this long (s) before the murmur begins, and is then heard from its first word. Most are in
        /// after a tenth of a second: the murmur ate the first words, and of "Okay." there was nothing left.
        const double Patience = 0.35;

        readonly Engine all;
        readonly SpeechQueue queue;
        VoiceClips Clips => all.Clips;
        public Speech(Engine all)
        {
            this.all = all;
            queue = new SpeechQueue(() => all.Wall, (s, f) => all.After(s * 1000, f), all.Soon);
        }

        void NoRecording(string text, string voice, string slot) => all.Ledger.Note(new Ledger.Entry
        {
            kind = "mumble", speaker = voice, text = text, key = VoiceCast.LineKey(text), slot = slot, actor = all.Cast.Actor(slot), gain = 0,
        });
        /// Radio static in place of a line without a recording; how long it lasts.
        double Static(string text)
        {
            var s = CaptionTime.LineSeconds(text);
            all.Sfx.Radio(Math.Min(1.2, s));
            return s;
        }
        /// A voice behind a wall or a shut door is quieter (and dull, if it is a recording).
        (double volume, double? cutoff) Through(string voice, Speaker from, double volume)
        {
            if (from == null) return (volume, null);
            var f = from.At;
            var h = all.Acoustics.At("say:" + voice, new V3(f.x, 1.5, f.z));
            return (volume * h.Gain, h.Cutoff);
        }
        double TakeSeconds(string take) => all.Cast.seconds.TryGetValue(take, out var s) ? s : 0;

        /// Puts a line in the queue. `then` is told when it starts, with how long it sounds, or null when it never does. `urgent`
        /// cuts in on the line that is playing. `from`: where the speaker stands. Dispatch keys the radio up as it starts and down as
        /// it ends; when people talk over a line that has only just begun it is said again at the next quiet moment: `again` is told null as it is cut
        /// off, and what plays when it comes back. `gone`: it is no longer true, so it isn't said.
        public void Say(string text, string voice, bool urgent = false, double volume = 1, Speaker from = null, string slot = null, Action<Spoken> then = null, Action<Spoken> again = null, Func<bool> gone = null, bool answer = false, Func<string> fresh = null)
        {
            var radio = voice == "dispatch";
            var take = all.Cast.Take(slot, voice, VoiceCast.LineKey(text));
            var loading = !Clips.Has(text, voice, slot) && Clips.Soon(text, voice, slot);
            Action stopNow = null;
            var cut = false;
            queue.Add(new SpeechQueue.Job
            {
                Radio = radio, Who = slot ?? voice, Text = text, Urgent = urgent, Answer = answer, Then = then,
                Quiet = radio ? RadioQuiet : 0,
                Again = radio ? again ?? (s => { }) : null, Gone = gone,
                Play = () =>
                {
                    StopAsides();
                    cut = false;
                    // It may have waited until its words were no longer right ("about twenty seconds out").
                    if (fresh?.Invoke() is { } right && right != text)
                    {
                        text = right;
                        take = all.Cast.Take(slot, voice, VoiceCast.LineKey(text));
                        loading = !Clips.Has(text, voice, slot) && Clips.Soon(text, voice, slot);
                    }
                    if (voice == "officer") Clips.DuckRadio(Duck);
                    var (vol, cutoff) = Through(voice, from, volume);
                    var c = Clips.Play(text, voice, vol, cutoff, 1, from, 0, slot);
                    if (c != null)
                    {
                        stopNow = c.Stop;
                        if (radio) all.Sfx.RadioBed(true);
                        return new Spoken { Seconds = c.Seconds };
                    }
                    if (take != null || loading)
                    {
                        var seconds = take != null ? TakeSeconds(take) : CaptionTime.LineSeconds(text);
                        var called = false;
                        var began = all.Ms;
                        // Room for a recording that comes in a moment late and is still said from its first word.
                        loading = true;
                        if (radio) all.Sfx.RadioBed(true);
                        stopNow = () => called = true;
                        Clips.Soon(text, voice, slot, null, ok =>
                        {
                            var gone = (all.Ms - began) / 1000;
                            if (!ok || called || gone > seconds * LateJoin) return;
                            var late = Clips.Play(text, voice, vol, cutoff, 1, from, gone <= Patience ? 0 : gone, slot);
                            if (late != null) stopNow = late.Stop;
                        });
                        return new Spoken { Seconds = seconds + Patience };
                    }
                    all.Ledger.Note(new Ledger.Entry { kind = "mumble", speaker = voice, text = text, key = VoiceCast.LineKey(text), bus = radio ? "radio" : "sfx" });
                    return new Spoken { Seconds = Static(text) };
                },
                Stop = () => { cut = true; stopNow?.Invoke(); },
                Done = () =>
                {
                    if (radio) all.Sfx.RadioBed(false, !cut);
                    if (loading) stopNow?.Invoke();
                    if (voice == "officer") Clips.DuckRadio(1);
                },
            });
        }

        // ---- Lines the game times ----
        sealed class Cue { public Action Stop, Done; }
        /// The one being said on the radio and the one at the scene, so they can be cut off.
        Cue onRadio, onScene;
        Cue On(bool radio) => radio ? onRadio : onScene;
        void Set(bool radio, Cue c) { if (radio) onRadio = c; else onScene = c; }
        /// Lines at the scene that go on sounding while somebody talks over them.
        readonly List<Action> under = new List<Action>();
        /// The next line at the scene is said over the one playing now, which goes on to its end.
        public void TalkOver()
        {
            if (onScene == null) return;
            under.Add(onScene.Stop);
            onScene = null;
        }

        /// A line the rules have timed (they decide who has the floor and for how long, the same for every player): it starts now and
        /// lasts `seconds`. Nothing waits or drops. At the scene a line with no recording is a murmur under its caption.
        /// `rate`: how fast it is said. `mic`: the player said it themselves.
        public void OnCue(string text, string voice, double seconds, double volume = 1, Speaker from = null, double rate = 1, string slot = null, bool captionOnly = false, bool awaitingReply = false, (float[] pcm, double rate)? mic = null, Delivery how = null)
        {
            var radio = voice == "dispatch";
            queue.Reserve(seconds + (awaitingReply ? 1.65 : SpeechQueue.VoiceGap));
            On(!radio)?.Stop();
            StopAsides();
            // The rules gave this line the floor, so whatever still sounds (a recording that ran longer than it was given) stops
            // instead of turning both lines into mush.
            On(radio)?.Stop();

            var (vol, cutoff) = Through(voice, from, volume);
            if (voice == "officer") Clips.DuckRadio(Duck);
            Action stop = () => { };
            var me = new Cue();
            // A man who says a line recorded by a woman is played lower and so slower: he may run into the breath after the line,
            // and no further, so his last word is never cut off.
            Playing Recording(double skip, double waited = 0) => Clips.Play(text, voice, vol, cutoff, rate, from, skip, slot, null, how, Math.Max(0.2, seconds + SpeechQueue.VoiceGap - waited));
            var c = (mic is { } m ? Clips.Pcm(m.pcm, m.rate, vol, text) : null) ?? Recording(0);
            var actor = all.Cast.Actor(slot);
            var until = Math.Max(seconds, c?.Seconds ?? 0);
            var began = all.Wall;
            if (c != null) stop = c.Stop;
            else if (!radio || actor != null)
            {
                Action mumble = null;
                var joined = false;
                void Murmur(double left)
                {
                    mumble = actor != null || captionOnly ? null : Clips.Mumble(voice, left, vol, from?.At, text, cutoff != null && cutoff != 0);
                    if (mumble != null) stop = mumble;
                    var mouth = slot ?? (voice == "officer" ? Mouths.Officer : null);
                    if (string.IsNullOrEmpty(mouth)) return;
                    var quiet = stop;
                    var still = all.Mouths.Mime(mouth, text, left, () => all.Wall);
                    stop = () => { quiet(); still(); };
                }
                // The recording may only not be read yet. In within a moment it is heard whole; later, while the line still has a while to run, the
                // real voice takes over from the murmur, where the line has got to.
                var coming = Clips.Soon(text, voice, slot, how, ok =>
                {
                    var gone = all.Wall - began;
                    if (!ok || On(radio) != me || gone > Math.Max(Patience, seconds * LateJoin)) return;
                    var whole = gone <= Patience && mumble == null;
                    var late = Recording(whole ? 0 : gone, gone);
                    if (late == null) return;
                    joined = true;
                    mumble?.Invoke();
                    stop = late.Stop;
                    until = Math.Max(until, gone + late.Seconds);
                });
                if (!coming)
                {
                    if (captionOnly && all.Cast.Take(slot, voice, VoiceCast.LineKey(text)) == null) NoRecording(text, voice, slot);
                    Murmur(seconds);
                }
                else all.After(Patience * 1000, () => { if (!joined && On(radio) == me && seconds > Patience) Murmur(seconds - Patience); });
            }
            else
            {
                all.Ledger.Note(new Ledger.Entry { kind = "mumble", speaker = voice, text = text, key = VoiceCast.LineKey(text), bus = "radio", seconds = seconds });
                Static(text);
            }
            var over = false;
            me.Done = () =>
            {
                if (over) return;
                over = true;
                if (On(radio) == me) Set(radio, null);
                if (voice == "officer") Clips.DuckRadio(1);
            };
            me.Stop = () => { stop(); me.Done(); };
            Set(radio, me);
            void End()
            {
                if (over) return;
                var left = until - (all.Wall - began);
                if (left > 0.005) all.After(left * 1000, End);
                else me.Stop();
            }
            all.After(until * 1000, End);
        }
        /// What the player says into the microphone.
        public void Mic(string text, float[] pcm, double rate) => OnCue(text, "officer", pcm.Length / rate, mic: (pcm, rate));

        // ---- A word in a quiet gap ("Uh huh.") ----
        readonly Dictionary<string, Action> asides = new Dictionary<string, Action>();
        void StopAsides()
        {
            foreach (var a in asides.Values.ToList()) a();
            asides.Clear();
        }
        /// Holds nobody up and only plays when there is a recording. False: it is not said.
        public bool Aside(string text, string voice, double volume = 1, Speaker from = null, string slot = null)
        {
            if (Talking) return false;
            StopAsides();
            var (vol, cutoff) = Through(voice, from, volume);
            var c = Clips.Play(text, voice, vol, cutoff, 1, from, 0, slot);
            if (c != null) { asides[voice] = c.Stop; return true; }
            if (all.Cast.Actor(slot) == null) return false;
            var began = all.Ms;
            var called = false;
            if (!Clips.Soon(text, voice, slot, null, ok =>
            {
                if (!ok || called || all.Ms - began > 180) return;
                var late = Clips.Play(text, voice, vol, cutoff, 1, from, 0, slot);
                if (late != null) asides[voice] = late.Stop;
            })) return false;
            asides[voice] = () => called = true;
            return true;
        }

        /// Stops the timed line on the radio or at the scene in the middle of a word: somebody cut in.
        public void Cut(bool radio)
        {
            if (radio) queue.CutRadio();
            else
            {
                foreach (var s in under) s();
                under.Clear();
            }
            On(radio)?.Stop();
        }
        /// A call begins: of the lines dispatch had not got round to only those are said that `keep` names.
        public void ForgetRadio(Predicate<string> keep) => queue.ForgetRadio(keep);
        /// Cuts off dispatch and what waits behind it; the people at the scene carry on.
        public void SkipRadio()
        {
            queue.Clear(true);
            Cut(true);
            Clips.DuckRadio(1);
        }
        public void Stop()
        {
            queue.Clear();
            Cut(true);
            Cut(false);
            Clips.Stop();
            StopAsides();
            Clips.DuckRadio(1);
        }
        /// Somebody is in the middle of a line.
        public bool Talking => onScene != null || onRadio != null || queue.Busy;
    }
}
