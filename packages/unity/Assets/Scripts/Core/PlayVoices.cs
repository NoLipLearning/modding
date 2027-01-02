using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using PaidLeave.Sim;
using F = PaidLeave.Front;
using S = PaidLeave.GameSound;
using V3 = PaidLeave.GameSound.V3;

namespace PaidLeave.Core
{
    // Who says what, how it is heard, and the captions under it.
    public sealed partial class Play
    {
        static readonly string[] ShotVoices = { "shot_gasp", "shot_cry", "pain_deep_man", "pain_high_voice" };
        static readonly string[] HitVoices = { "hit_grunt_light", "hit_grunt_heavy", "hit_yelp_sharp", "punch_taken" };

        bool SceneIsTalking => d.sound?.Speech.Talking == true;
        /// Grunts, gasps and whimpers wait their turn: they never play on top of a spoken line.
        void QuietVoice(string[] names, V3? at, double loud, double delay = 0, long? pick = null)
        {
            if (!SceneIsTalking) Sfx?.Voice(names, at, loud, delay, pick);
        }

        // ---- Lines ----

        /// The caption of the line being said on each channel, so a cut-off can end it mid-sentence. `slot`: the speaker's voice, so their
        /// own pain can cut the line off.
        sealed class Saying { public F.Caption c; public double from; public string full, slot; }
        Saying sayingVoice, sayingRadio;

        /// Those who speak from somewhere: they are heard from where they have got to (`at` is their own place, which moves).
        readonly List<(S.Speaker who, Vec3 at, double until)> speakers = new List<(S.Speaker who, Vec3 at, double until)>();
        S.Speaker From(Vec3 at)
        {
            if (at == null) return null;
            var who = new S.Speaker { At = P(at) };
            speakers.Add((who, at, (world?.t ?? 0) + 15));
            return who;
        }
        void MoveSpeakers(double t)
        {
            for (var i = speakers.Count - 1; i >= 0; i--)
            {
                if (speakers[i].until < t || speakers[i].until > t + 15) speakers.RemoveAt(i);
                else speakers[i].who.At = P(speakers[i].at);
            }
        }

        /// Puts a line in the queue; without sound it is as long as it takes to read. `then` hears when it starts, or null when it never does.
        void Say(string text, string voice, bool urgent = false, double volume = 1, Vec3 from = null, string slot = null, Action<S.Spoken> then = null, Action<S.Spoken> again = null, Func<bool> gone = null, bool answer = false, Func<string> fresh = null)
        {
            if (d.sound != null) d.sound.Speech.Say(text, voice, urgent, volume, From(from), slot, then, again, gone, answer, fresh);
            else then?.Invoke(new S.Spoken { Seconds = S.CaptionTime.LineSeconds(text) });
        }
        void SayCaption(string who, string text, string voice, string slot = null) => Say(text, voice, slot: slot, then: s => ShowCaption(who, text, s));

        /// Says a line of the rules. They have already decided when it starts and how long it lasts (`dur`), so it plays now; an event from an
        /// older recording without a length takes its turn in the queue the old way.
        /// `again`, dispatch only: the line was talked over as it began (null), and starts again (what plays). `gone`: no longer true. `as`: whose voice, when the event alone doesn't say.
        void Voiced(SimEvent e, string voice, Action<S.Spoken> then, double volume = 1, Vec3 from = null, bool urgent = false, Action<S.Spoken> again = null, string @as = null, Func<bool> gone = null, bool answer = false, Func<string> fresh = null)
        {
            var slot = voice == "officer" ? null : @as ?? SharedVoiceCast.SpeakerSlot(world?.incident.id ?? "", e, world?.driver.personality?.id);
            // What was said is the rules' schedule, the same on every player's computer. A radio line that waits its turn below counts too:
            // whether it waits depends on this computer's own sound.
            if (e.dur != null)
            {
                spokenLog.Add((Js.Round(e.t * 1000) / 1000, e.text));
                if (spokenLog.Count > 400) spokenLog.RemoveAt(0);
            }
            // Dispatch always takes a turn in the queue: at once when nobody is talking, and again when talked over.
            if (e.dur == null || voice == "dispatch" || e.type == "radio" && SceneIsTalking)
            {
                Say(e.text, voice, urgent, volume, from, slot, then, again, gone, answer, fresh);
                return;
            }
            if (d.sound != null)
            {
                if (e.type == "speak" && e.over == true) d.sound.Speech.TalkOver();
                var checkin = e.type == "ask" ? e.id.StartsWith("check:", StringComparison.Ordinal) : e.type == "speak" && e.checkin == true;
                d.sound.Speech.OnCue(e.text, voice, e.dur.Value, volume, From(from), e.rate ?? 1, slot, checkin, e.type == "ask" || e.type == "cmd" && e.group == "talk", null, How(e));
            }
            then(new S.Spoken { Seconds = e.dur.Value });
        }

        static readonly Regex Mood = new Regex(@"^\([^)]*\)\s*"), Stop1 = new Regex(@"[.,!?]+$");
        /// Someone cut in: the voice stops and the caption breaks off where the speaker had got to.
        void CutOff(World w, bool radio)
        {
            d.sound?.Speech.Cut(radio);
            var s = radio ? sayingRadio : sayingVoice;
            if (s == null || s.c.Until <= w.t) return;
            // A mood tag in front ("(won't look at you) ") is not spoken: it stays whole, the words are cut.
            var tag = Mood.Match(s.full).Value;
            var words = s.full.Substring(tag.Length).Split(' ');
            var part = Math.Min(1, (w.t - s.from) / Math.Max(0.5, s.c.Until - S.CaptionTime.Tail - s.from));
            var kept = Math.Max(1, (int)Math.Floor(words.Length * part));
            if (kept < words.Length) s.c.Text = tag + Stop1.Replace(string.Join(" ", words.Take(kept)), "") + "\u2014";
            s.c.Until = w.t + 0.5;
            // What is left is shown whole, and the voice stopped here.
            s.c.From = s.c.Spoken = null;
            if (radio) sayingRadio = null;
            else sayingVoice = null;
        }

        /// Shows a caption as its line starts playing, for as long as it is spoken; a dropped line (`spoken` null) shows none. `channel`:
        /// "voice" at the scene, "radio" for dispatch, null for what the rules did not time.
        void ShowCaption(string who, string text, S.Spoken spoken, string channel = null, string slot = null)
        {
            if (world == null || spoken == null || NoRadio && channel == "radio") return;
            var w = world;
            var c = new F.Caption(who, text, w.t + S.CaptionTime.ForClip(spoken.Seconds));
            if (channel != null)
            {
                // A line the game timed: the caption follows its voice.
                (c.From, c.Spoken) = (w.t, w.t + spoken.Seconds);
                var now = new Saying { c = c, from = w.t, full = text, slot = slot };
                if (channel == "radio") sayingRadio = now;
                else sayingVoice = now;
            }
            AddCaption(c);
        }
        void AddCaption(F.Caption c)
        {
            // Dispatch has a strip of its own: quick talk at the scene doesn't push it out.
            if (c.Who == "DISPATCH") captions.RemoveAll(o => o.Who == "DISPATCH" && o.Until <= world.t);
            captions.Add(c);
            if (captions.Count(o => o.Who != "DISPATCH") > 3) captions.RemoveAt(captions.FindIndex(o => o.Who != "DISPATCH"));
        }

        /// Dispatch on the radio. Talked over as it begins, the line and its caption go, and both come again later. Whoever has arrived while it
        /// waited is no longer "en route".
        void DispatchSays(SimEvent e, bool urgent = false)
        {
            // (A march is never quiet: dispatch waits only for the chant that is on.)
            var text = e.text;
            // What the call is about, the rules have said at the right moment, and the talk waits for it. Waiting for quiet here as well it came up to
            // 16 s later, over people who were in the middle of it. Once the talk has begun it is no news any more.
            var briefing = world?.incident.dispatch.At(0) is { } first && text == MissionRules.FillLine(world, first.text);
            Voiced(e, "dispatch", s => ShowCaption("DISPATCH", text, s, "radio"), 1, null, urgent, s =>
            {
                captions.RemoveAll(c => c.Who == "DISPATCH" && c.Text == text);
                if (s != null) ShowCaption("DISPATCH", text, s, "radio");
            }, gone: () => world != null && (DialogueFloor.Arrived(world, text) || briefing && SceneRules.SceneBegun(world)), answer: briefing || DialogueFloor.Answers(text) || world != null && Protest.On(world), fresh: () => text = world == null ? text : Backup.TimeLeft(world, text));
        }

        /// Space: the radio line being read out (and any waiting behind it) is cut off and its strip goes away.
        bool SkipDispatch()
        {
            var w = world;
            if (w == null || !captions.Exists(c => c.Who == "DISPATCH" && c.Until > w.t)) return false;
            d.sound?.Speech.SkipRadio();
            foreach (var c in captions) if (c.Who == "DISPATCH" && c.Until > w.t) c.Until = w.t;
            return true;
        }

        static readonly Regex Noise = new Regex(@"\*[^*]*\*"), Dots = new Regex(@"\.{3}"), Gap = new Regex(@"\s+"), Letter = new Regex("[a-z]", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        /// A town secret going off: the caption shows the whole line; only the words (not the *sounds*) are voiced, from the secret's spot, or
        /// from the officer when the officer says it. `mate` names a teammate who found it.
        void VoiceSecret(World w, string id, string who, string text, (string name, double vol, Vec3 at)? mate = null)
        {
            var at = SharedSecrets.TOWN_SECRETS.Find(x => x.id == id)?.at;
            var spot = at != null ? new Vec3 { x = at.x, y = 1.4, z = at.z } : null;
            var words = Gap.Replace(Dots.Replace(Noise.Replace(text, " "), " "), " ").Trim();
            if (text.Contains("HORN")) Sfx?.Horn(mate is { } m ? P(m.at) : (V3?)null);
            var mine = who == "YOU";
            var dist = spot != null ? FarFlat(spot.x, spot.z, w.officer.pos.x, w.officer.pos.z) : 0;
            var vol = mate?.vol ?? (mine ? 1 : Math.Min(1, 6 / Math.Max(6, dist)));
            var name = mine && mate != null ? mate.Value.name : who;
            if (Letter.IsMatch(words)) Say(words, mine ? "officer" : "civilian", false, vol, mine ? mate?.at : spot, null, s => ShowCaption(name, text, s));
            else ShowCaption(name, text, new S.Spoken { Seconds = Math.Max(2.5, text.Length * 0.06) });
        }

        /// One line of the shift's radio: dispatch with the squelch and its voice, your own replies in your voice, and things you notice as a
        /// caption only (audio/shiftRadio.ts).
        void VoiceShiftLine(ShiftLine l, Vec3 ear)
        {
            if (d.sound == null)
            {
                Say(l.text, "dispatch", then: s => ShowCaption(l.who == "you" ? "YOU" : (l.name ?? l.who).ToUpperInvariant(), l.text, s));
                return;
            }
            Moments.ShiftLine(new S.Moments.RadioLine { who = l.who, text = l.text, name = l.name, slot = l.slot, at = PlaySounds.Spot(l.at) }, (who, text, s) => ShowCaption(who, text, s), P(ear));
        }

        // ---- Whose event it is, and where they stand ----

        /// True for yours (another player's, or the AI backup officer's, is false).
        bool Mine(SimEvent e) => (e.oi ?? 0) == Me;
        string MateName(SimEvent e) => world?.officers.At(e.oi ?? 0) is { } o ? Recorder.OfficerName(o, e.oi ?? 0) : "Officer";
        static Vec3 At(Vec3 p, double y) => new Vec3 { x = p.x, y = y, z = p.z };
        static Vec3 MatePos(World w, SimEvent e) => At((w.officers.At(e.oi ?? 0) ?? w.officer).pos, 1.3);
        /// The suspect an event is about (an extra when it is tagged with one).
        static Driver SuspectOf(World w, SimEvent e) => Js.Truthy(e.si) ? Suspects.SuspectAt(w, e.si.Value) ?? w.driver : w.driver;
        static Sim.Hit Shot(SimEvent e) => e.type == "shot" ? e.hit as Sim.Hit : null;
        /// Who an event hurts: for a shot, the person it hit (not the one who fired).
        static double? HurtSi(SimEvent e) => Shot(e) is { kind: "driver" } h ? h.si ?? e.si : e.si;
        static Driver Hurt(World w, SimEvent e) => HurtSi(e) is { } si && si != 0 ? Suspects.SuspectAt(w, si) ?? w.driver : w.driver;
        static V3 DriverAt(World w, SimEvent e) => P(SuspectOf(w, e).pos, 0.9);
        /// Where a punch comes from: nowhere for your own arm.
        V3? SwungFrom(World w, SimEvent e)
        {
            Vec3 p;
            if (e.by as string == "officer") p = Mine(e) ? null : w.officers.At(e.oi ?? 0)?.pos;
            else p = (e.from is string id && id != "" ? w.civilians.Find(x => x.id == id)?.pos : null) ?? SuspectOf(w, e).pos;
            return p == null ? (V3?)null : P(p, p.y + 1.2);
        }
        /// An event's wounds and blood, on the body they belong to.
        void Wound(SimEvent e)
        {
            var h = Shot(e) is { kind: "civilian" } hit ? d.views.BodyHit(hit) : (Js.Truthy(e.si) ? Of(d.views.Extras, e.si.Value - 1) : null) ?? d.views.Driver;
            if (h != null) d.gore?.ApplyEvent(e, h);
        }
        /// A cast suspect may use only their own reaction. The original sound stays for uncast voices.
        void Reaction(World w, SimEvent e, string cue, Action<long> legacy, bool quiet = true)
        {
            if (quiet && SceneIsTalking) return;
            var slot = SharedVoiceCast.SuspectSlot(w.incident.id, HurtSi(e) ?? 0, w.driver.personality?.id);
            // Pain cuts their own words off: a line and a scream from one mouth never play together.
            if (!quiet && sayingVoice is { } s && s.slot == slot && s.c.Until > w.t) CutOff(w, false);
            if (d.sound == null) return;
            // Heard from where they are: softer far off (a scream carries further than talk), dull through a wall.
            var at = P(Hurt(w, e).pos, 0.9);
            var far = FarFlat(at.x, at.z, w.officer.pos.x, w.officer.pos.z);
            var occ = d.sound.Acoustics.At("reaction:" + slot, at);
            var vol = 0.9 * Math.Min(1, 10 / Math.Max(10, far)) * occ.Gain;
            if (!d.sound.Clips.Reaction(slot, cue, at, vol, occ.Cutoff)) legacy(S.VoiceTone.Pick(SharedVoiceCast.BodySlot(slot)));
        }
    }
}
