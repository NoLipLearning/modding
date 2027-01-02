using PaidLeave.Front;
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    public sealed partial class VideoPlayer
    {
        /// The shot whose blood waits until the round gets there, in the reconstruction.
        Ev delayImpact;
        readonly List<Ev> pendingImpact = new List<Ev>();
        int impactSteps;

        Ev DelayedShot(Freeze hold, double at)
        {
            var shot = hold?.orbit?.shot;
            if (shot == null || rec == null) return null;
            return rec.frames[Frames.Index(rec.frames, at)].atShot != null || BulletCam.At(shot, BulletCam.Launch, hold.hold) != null ? shot : null;
        }

        void ImpactEffects(Ev e, bool live)
        {
            switch (e.type)
            {
                case "shot": case "down": case "fall": case "settled": case "aid": case "drip":
                case "critterHit": case "carThump": case "carGlass": case "k9Hit": case "beanbag": scene.Wound(e, live); break;
                case "taser": if (!scene.HasWires) scene.Wound(e, live); break;
                case "spray": if (!scene.HasMist) scene.Wound(e, live); break;
            }
            foreach (var p in FromRules.PelletShots(e)) scene.Wound(p, live);
            if (e.type == "shot" || e.type == "brawlHit" || e.type == "punch" || e.type == "beanbag") scene.Jolt(e);
            scene.AnimalHit(e);
        }

        // ---- Where somebody is at a moment, chest high; nowhere for the one wearing the camera ----

        static V3? ChestHigh(V3? p) => p == null ? (V3?)null : new V3(p.Value.x, p.Value.y + 1, p.Value.z);
        V3? SuspectAt(Ev e)
        {
            var f = Frames.At(rec.frames, e.t);
            if (f == null) return null;
            return ChestHigh((e.si > 0 ? Extra(f, e.si.Value) : f.driver)?.pos);
        }
        V3? OfficerAt(Ev e)
        {
            var oi = e.oi ?? 0;
            if (oi == camIdx) return null;
            var f = Frames.At(rec.frames, e.t);
            if (f == null) return null;
            return ChestHigh((oi != 0 ? Other(f, oi) : f.officer)?.pos);
        }
        V3? PersonAt(string id, double at)
        {
            var f = Frames.At(rec.frames, at);
            if (f == null) return null;
            bool Is(string kind) => id.StartsWith(kind, StringComparison.Ordinal);
            var colon = id.IndexOf(':');
            var tail = colon < 0 ? "" : id.Substring(colon + 1).Split(':')[0];
            var n = int.TryParse(tail, out var k) ? k : -1;
            if (Is("medic:")) return ChestHigh(f.ems?.medics.Where((m, i) => (m.i ?? i) == n).FirstOrDefault()?.pos);
            if (Is("fire:") && f.fireCrew?.men.Find(m => m.i == n) is FireCrew.Man man) return new V3(man.x, (man.y ?? 0) + 1, man.z);
            if (id == "k9:handler") return ChestHigh(f.k9?.handler.pos);
            if (Is("walker:")) { if (n >= 0) return f.walkers != null && n < f.walkers.Count ? ChestHigh(f.walkers[n]?.pos) : null; }
            var c = rec.civilians?.FindIndex(x => x.id == id) ?? -1;
            return c >= 0 && f.civilians != null && c < f.civilians.Count ? ChestHigh(f.civilians[c].pos) : null;
        }

        // ---- Voices ----

        /// The player's own recorded words for an order or a question, when he said it into the microphone.
        object OwnVoice(Ev e) =>
            e.type == "cmd" || e.type == "ask" && e.Flag("spoken") ? sound.OwnWords(e.type == "ask" ? "ask:" + e.id : e.id, e.t) : null;
        /// The voices leave out what the player said himself.
        public bool Skips(Ev e) => OwnVoice(e) != null && sound.OwnVoice != "game";
        /// Where the speaker of a line is and how loud from there; no place for the one wearing the camera.
        public (V3? at, double volume) Place(Ev e, string voice)
        {
            var mate = (e.oi ?? 0) != camIdx;
            var f = Frames.At(rec.frames, e.t);
            V3? at;
            if (voice == "officer" || e.type == "cmd" || e.type == "ask") at = OfficerAt(e);
            else if (e.type != "speak") at = null;
            else if (e.who == "driver") at = SuspectAt(e);
            else if (e.who == "medic") at = ChestHigh(f?.ems?.medics.FirstOrDefault()?.pos);
            else if (e.who == "officer") at = OfficerAt(e);
            else at = FromRules.IsPhoneVoice(e.civ) ? SuspectAt(e) : PersonAt(e.civ ?? "", e.t);
            if (at == null || f == null) return (null, 1);
            var ear = CamOf(f).pos;
            var near = mate && (voice == "officer" || e.type != "speak" || e.who == "officer") ? 8 : 6;
            return (at, Math.Min(1, near / Math.Max(near, Num.Hypot(at.Value.x - ear.x, at.Value.z - ear.z))));
        }

        // ---- What happens ----

        /// What an event leaves on the lens of the bodycam on show.
        void Worn(Ev e)
        {
            if ((e.oi ?? 0) != camIdx) return;
            if (e.type == "officerHit" || e.type == "critterBite") lastHit = e.t;
            else if (e.type == "soaked" && e.Other("man") == null) wetAt = e.t;
        }

        string OfficerName(Ev e)
        {
            var oi = e.oi ?? 0;
            return rec?.officers != null && oi < rec.officers.Count ? rec.officers[oi].ToUpperInvariant() : "OFFICER";
        }
        /// A caption stays up as long as its line took to say (older recordings have no length: a guess).
        static double HeldFor(Ev e, double guess) => e.dur != null ? e.dur.Value + 0.6 : guess;
        void Caption(string who, string text, double until) => captions.Add(new Caption(who, text, until));

        void Words(Ev e)
        {
            if (e.type == "cmd" || e.type == "ask") Caption(OfficerName(e), e.text, e.t + HeldFor(e, 2.6));
            else if (e.type == "speak")
            {
                string who;
                if (e.who == "driver") who = ((e.si > 0 ? rec.extras != null && e.si <= rec.extras.Count ? rec.extras[e.si.Value - 1].label : null : rec.suspect) ?? "Driver").ToUpperInvariant();
                else if (e.who == "civilian") who = ((FromRules.IsPhoneVoice(e.civ) ? "On the phone" : rec.civilians?.Find(c => c.id == e.civ)?.name) ?? "BYSTANDER").ToUpperInvariant();
                else if (e.who == "medic") who = "MEDIC";
                else who = OfficerName(e);
                Caption(who, string.IsNullOrEmpty(e.tag) ? e.text : $"({e.tag}) {e.text}", e.t + HeldFor(e, 2.6));
            }
            else if (e.type == "radio") Caption(e.OtherText("from") ?? "DISPATCH", e.text, (voices.HeardAt(e) ?? e.t) + HeldFor(e, 4.5));
            else if (e.type == "yell" && e.Flag("words") && !captions.Exists(c => c.Until > e.t))
                Caption(FromRules.YellerName((int)e.OtherNumber("man")), e.OtherText("words"), e.t + e.dur.Value + 0.3);
            if (captions.Count > 2) captions.RemoveAt(0);
        }

        void ApplyEvent(Ev e, bool live)
        {
            Words(e);
            Worn(e);
            if (delayImpact != null && e.t == delayImpact.t) pendingImpact.Add(e);
            else ImpactEffects(e, live);
            scene.OfficerAct(e);
            tools.Event(e, live, camIdx);
            if (!live) return;
            sound.FireEvent(e, scene.CameraPos, rec.incidentId);
            sound.FleetEvent(e, (e.oi ?? 0) == camIdx);
            sound.FpvEvent(e, camIdx);
            sound.SwarmEvent(e);
            Hear(e);
            sound.Small(e, OfficerAt(e));
        }

        void Bang(V3? at, bool long_)
        {
            sound.Shot(at);
            if (long_) sound.Boom(at);
        }

        void Hear(Ev e)
        {
            switch (e.type)
            {
                case "shot":
                    if (e.by == "officer" && (e.oi ?? 0) != camIdx && scene.HasOfficer(e.oi ?? 0))
                    {
                        var tip = scene.OfficerGunTip(e.oi ?? 0);
                        scene.Flash(tip, 1, e);
                        Bang(tip, e.Flag("gun"));
                    }
                    else if (e.by == "officer")
                    {
                        scene.Flash(scene.ChestMuzzle(), 0, e);
                        Bang(null, e.Flag("gun"));
                    }
                    else
                    {
                        var tip = scene.SuspectGunTip(e.si ?? 0);
                        scene.Flash(tip, 1, e);
                        Bang(tip, e.Flag("gun"));
                    }
                    return;
                case "beanbag":
                {
                    var at = OfficerAt(e);
                    scene.Flash(at ?? scene.ChestMuzzle(), 0, null);
                    sound.Shot(at);
                    sound.Boom(at);
                    if (e.id != null) sound.Thud(PersonAt(e.id, e.t));
                    return;
                }
                case "taser": sound.Taser(); return;
                case "spray": sound.Spray(); return;
                case "extinguisher": if (e.OtherText("phase") == "puff") sound.Extinguisher(); return;
                case "brawlHit": sound.Punch(PersonAt(e.id, e.t)); return;
                case "radio": if (voices.HeardAt(e) == null) sound.Radio(Math.Min(1.2, e.text.Length * 0.06)); return;
                case "cmd": case "ask":
                {
                    // Your own voice, as you said it on the call (or the game voice, or silence: the player's pick).
                    var own = OwnVoice(e);
                    if (own != null && sound.OwnVoice == "real") sound.SayOwn(e.text, own, tape != null);
                    return;
                }
                case "crash": case "rammed": sound.Crash(e.pos.Value.At(1)); return;
                case "emsBoom": sound.EmsBoom(e); return;
                case "carGlass": sound.CarGlass(e.Place("p")); return;
                case "carHit":
                {
                    var at = e.Place("at").Value.At(0.8);
                    var hit = e.OtherText("kind") == "hit";
                    sound.Thud(at);
                    if (hit) sound.Kick(at);
                    if (hit && !e.Flag("dead") && e.who != "officer:" + camIdx) sound.Squeal(at);
                    return;
                }
                case "carThump": sound.Kick(e.Place("at")); sound.Thud(e.Place("at")); return;
                case "door":
                {
                    var dr = call.doors.Find(x => x.id == e.id);
                    var at = dr?.hinge.At(1);
                    var how = e.OtherText("how");
                    if (how == "kick") sound.Kick(at);
                    else if (how == "slam" || how == "wedge" || how == "creak") sound.StickyDoor(at, how);
                    else sound.Door(at, dr?.kind ?? "door", e.Flag("open"), how == "peek");
                    return;
                }
                case "cuffed": sound.Cuff(SuspectAt(e)); return;
                case "camOff": sound.CamOff(); return;
                case "scene": sound.SceneSound(e); return;
                case "tased":
                    if (!sound.Scream(FromRules.SuspectSlot(rec.incidentId, e.si ?? 0, Frames.At(rec.frames, e.t)?.driver.personality), SuspectAt(e))) sound.TasedScream(SuspectAt(e), 1.6);
                    return;
                case "takedown": sound.Thud(SuspectAt(e)); return;
                case "shove": if (e.Flag("hit")) sound.Thud(SuspectAt(e)); return;
                case "pulled": sound.Thud(PersonAt(e.id, e.t)); return;
                case "punch":
                {
                    string from = e.OtherText("from"), target = e.OtherText("target");
                    sound.Fist(e, e.by == "officer" ? OfficerAt(e) : !string.IsNullOrEmpty(from) ? PersonAt(from, e.t) : SuspectAt(e),
                        !string.IsNullOrEmpty(target) && target != "driver" ? PersonAt(target, e.t) : SuspectAt(e));
                    return;
                }
                case "stab": if (e.Flag("hit")) sound.Thud(OfficerAt(e)); return;
                case "officerHit": if (e.by == "fist") sound.Punch(OfficerAt(e)); else sound.Thud(OfficerAt(e)); return;
                case "civilianHit":
                {
                    var at = PersonAt(e.id, e.t);
                    var weapon = e.OtherText("weapon");
                    if (at != null && weapon != "spray" && weapon != "taser") sound.Thud(at);
                    if (at != null && e.Flag("dead")) sound.LastBreath(at.Value, e.id);
                    return;
                }
                case "carCrash": sound.CarCrash(e.Place("at")?.At(0.8), e.OtherNumber("speed")); return;
                case "spiked": sound.Tyre(e.pos.Value.At(0.3)); return;
                case "suit":
                {
                    var big = e.OtherText("big") != null ? 2 : 1;
                    sound.Suit(e.OtherText("phase"), e.Place("at")?.At(big), big, e.id);
                    return;
                }
                case "riotGear": sound.Suit("gear", OfficerAt(e), 1, "gear"); return;
                case "stripLaid": sound.Strip(e.Place("a").Value.At(0.1)); return;
                default:
                    if (e.type.StartsWith("critter", StringComparison.Ordinal) || e.type == "k9Hit") sound.Animal(e);
                    return;
            }
        }

        void ApplyUpTo(double t1, bool live)
        {
            if (rec == null) return;
            while (ei < rec.events.Count && rec.events[ei].t <= t1)
            {
                // A jump: the time between what happened goes by too, or a pool of blood would start again from nothing.
                if (!live) Passes(rec.events[ei].t);
                ApplyEvent(rec.events[ei++], live);
            }
            if (!live) Passes(t1);
        }
        /// How far a jump has got.
        double passed;
        void Passes(double to)
        {
            if (to > passed) scene.SkipGore(to - passed);
            passed = Math.Max(passed, to);
        }
    }
}
