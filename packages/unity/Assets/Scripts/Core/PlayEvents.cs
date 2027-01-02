using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using PaidLeave.Sim;
using PaidLeave.Three;
using F = PaidLeave.Front;
using S = PaidLeave.GameSound;
using V3 = PaidLeave.GameSound.V3;

namespace PaidLeave.Core
{
    // What happened in the call, one event after the other: heard, seen and felt.
    public sealed partial class Play
    {
        /// What he throws at the grill: a pale green nobody would put on a brisket.
        const int Powder = 0xa8f0c0;
        /// What comes out of a fire extinguisher: pale, dry, and gone sooner than spray.
        const int Dry = 0xeef0ee;

        // Everything `OnMateEvent` has its own case for.
        static readonly HashSet<string> Own = new HashSet<string>
        {
            "cmd", "ask", "shot", "taser", "beanbag", "spray", "extinguisher", "officerHit", "reload", "dryFire", "speak", "secret",
        };

        void NewEvents(World w)
        {
            for (; seen < w.events.Count; seen++)
            {
                var e = w.events[seen];
                using var timed = Timed.On ? Timed.Of("event: " + e.type) : default;
                var officers = (e.type != "speak" || e.who as string == "officer") && (e.type != "shot" || e.by as string == "officer");
                if (!Mine(e) && Own.Contains(e.type) && officers) OnMateEvent(w, e);
                else OnEvent(w, e);
            }
            Landings(w);
        }

        void Kick(double pitch, double yaw) => Input.Kick(pitch, yaw);
        /// A shove of the camera, scaled by the comfort setting: up by `pitch`, and up to half of `yaw` either way.
        void Shake(double pitch, double yaw) => Input.Kick(pitch * d.settings.CamFx, FromMid() * yaw * d.settings.CamFx);
        void OfficerHurts(double loud, double delay) => Sfx?.Voice(new[] { "officer_hurt" }, null, loud, delay);
        void HitFrom(ISimEventAtOrVec3OrXZ at) => hitMarks.Add(new F.HitMark { X = at.x, Z = at.z });
        Vector3 Muzzle() => d.chest != null ? V(d.chest.MuzzleWorld()) : d.views.Camera.position;

        /// The same for a film from outside, where I am somebody in the picture and not two hands before the lens.
        Vector3 MyCan() => OutsideMe && Outside != null && d.views.Officer?.Tip() is { } tip ? tip : Muzzle();

        static Vector3 Three(PaidLeave.Replay.V3 v) => new Vector3(v.x, v.y, v.z);

        /// The middle of the head of whoever this spot is on, as it moves; null when it is nobody's.
        Func<Vector3> HeadAt(Vector3 at)
        {
            Object3D near = null;
            var best = 0.7;
            foreach (var p in d.views.People())
            {
                if (p?.Head == null || !p.Root.visible || p == d.views.Officer) continue;
                var far = p.Head.LocalToWorld(new Vector3(0, 0.17, 0.02)).Sub(at).Length();
                if (far < best) (near, best) = (p.Head, far);
            }
            return near == null ? null : () => near.LocalToWorld(new Vector3(0, 0.17, 0.02));
        }

        void SprayFrom(Vector3 nozzle, SimEvent e, World w, Func<Vector3> held = null)
        {
            if (d.mist == null) return;
            var eye = V((Vec3)e.a);
            static PaidLeave.Replay.V3 R(Vector3 v) => new PaidLeave.Replay.V3(v.x, v.y, v.z);
            var s = PaidLeave.Replay.Stream.Spray(R(nozzle), R(eye), R(V(e.b)), Js.Truthy(e.hit), e.big != null, SharedTerrain.HeightAt(w.level, e.b.x, e.b.z), held == null ? null : () => R(held()));
            // It goes for the face, wherever that goes meanwhile: aimed past its edge it would lie across their hat and end in the air behind it.
            if (s.hit && e.big == null && HeadAt(V(e.b)) is { } head)
            {
                // (A head is a little thicker than the rest of what it may land on.)
                s.onto = from => { var h = head(); var back = new Vector3(from.x - h.x, from.y - h.y, from.z - h.z); var l = back.Length(); return l > 0.3 ? R(h.AddScaledVector(back, 0.07 / l)) : R(h); };
                s.to = s.onto(s.nozzle);
            }
            d.mist.Squirt(s, w.equipment.pepper.range, w.equipment.pepper.cone);
        }
        /// A puff of it, out to where it ends.
        void Puff(Vector3 nozzle, SimEvent e)
        {
            if (d.mist == null || !(e.a is Vec3 a) || e.b == null) return;
            var eye = V(a);
            var to = V(e.b).Sub(eye);
            d.mist.Fired(nozzle, eye, to, to.Length(), ExtinguisherRules.EXTINGUISHER.cone, Dry, 0.1);
        }
        /// A round that landed in a suspect: he is hit, and cries out. A body already dead (or killed by this very shot, whose groan is the
        /// 'down' event) stays quiet.
        void ShotLands(World w, SimEvent e)
        {
            // Somebody in uniform who is down already says nothing about it (`officerHit` does the rest).
            if (Shot(e) is { kind: "civilian" } cop && cop.id.StartsWith("officer:", StringComparison.Ordinal)) Sfx?.Thud(P(cop.p));
            if (!(Shot(e) is { kind: "driver" } hit)) return;
            Sfx?.Thud(P(hit.p));
            if (Hurt(w, e).hp > 0) Reaction(w, e, "yelp", pick => Sfx.Voice(ShotVoices, P(hit.p), 0.95, 0.1, pick), false);
        }
        void Wounds(SimEvent e)
        {
            Wound(e);
            d.views.Jolt(e);
            foreach (var p in PlayCams.PelletShots(e)) Wound(p);
        }

        /// A teammate's event: heard where they are, captioned with their name.
        void OnMateEvent(World w, SimEvent e)
        {
            // Their arms, and whose lips move.
            d.views.OfficerAct(e);
            var place = MatePos(w, e);
            var at = P(place);
            var vol = Math.Min(1, 8 / Math.Max(8, FarFlat(at.x, at.z, w.officer.pos.x, w.officer.pos.z)));
            switch (e.type)
            {
                case "cmd": case "ask": case "speak":
                    // Unit 14 is his own man with his own voice; a friend's officer sounds like any officer.
                    var name = MateName(e).ToUpperInvariant();
                    if (e.type == "speak" && w.officers.At(e.oi ?? 0)?.ai != null) Voiced(e, "civilian", s => ShowCaption(name, e.text, s, "voice"), vol, place, @as: "unit14");
                    else Voiced(e, "officer", s => ShowCaption(name, e.text, s, "voice"), vol, place);
                    break;
                case "shot":
                    var mz = Of(d.views.Teammates, e.oi ?? 0)?.Tip() ?? V(at);
                    d.views.Flashes?.Flash(mz, 1, e);
                    Sfx?.Shot(PlaySounds.P(mz));
                    if (!string.IsNullOrEmpty(e.gun)) Sfx?.Boom(PlaySounds.P(mz));
                    ShotLands(w, e);
                    Wounds(e);
                    break;
                case "taser":
                    Sfx?.Taser(at);
                    tasers.Fired(w, e);
                    break;
                case "beanbag":
                    d.views.Flashes?.Flash(V(at), 0);
                    Sfx?.Shot(at);
                    Sfx?.Boom(at);
                    BagLands(w, e);
                    break;
                case "spray":
                    Sfx?.Spray(at);
                    Stung(w, e);
                    // Out of the can in their hand.
                    Vector3 Can() => Of(d.views.Teammates, e.oi ?? 0)?.Tip() ?? V(MatePos(w, e));
                    SprayFrom(Can(), e, w, Can);
                    break;
                case "extinguisher":
                    if (e.phase != "puff") break;
                    Sfx?.Extinguisher(at);
                    Puff(V(at), e);
                    break;
                case "officerHit":
                    if (e.by as string == "fist") Sfx?.Punch(at);
                    else Sfx?.Thud(at);
                    Sfx?.Voice(new[] { "officer_hurt" }, at, 0.9, 0.1);
                    break;
                case "reload": case "dryFire": break; // too quiet to hear across the scene
                case "secret":
                    VoiceSecret(w, e.id, e.who as string, e.text, (MateName(e).ToUpperInvariant(), vol, place));
                    break;
            }
        }

        static readonly Regex Alarming = new Regex("shots? fired|officer down", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        readonly S.Happening happening = new S.Happening();
        string MeId => "officer:" + Me;

        void OnEvent(World w, SimEvent e)
        {
            // Partners' bodies punch, shove and reach from the same events.
            d.views.OfficerAct(e);
            var mine = Mine(e);
            // Our own hands doing the job the event says (trunk, strip, pat-down...).
            if (mine && PlayGestures.EventGesture(e) is { } does) StartGesture(does, e.t);
            if (e.type == "officerUp" && e.by is double by && by == Me && e.backup != true && e.self != true) StartGesture("revive", e.t);
            var me = P(w.officer.pos);
            if (d.sound != null)
            {
                var h = PlaySounds.Heard(e, happening);
                scenery.Fire(h, me, w.incident.id);
                scenery.Fleet(h, mine);
                scenery.Fpv(h, Me);
                scenery.Swarm(h);
                Moments.Boom(h);
                Moments.Small(h, mine ? (V3?)null : P(MatePos(w, e)));
            }
            double Far(double x, double z) => FarFlat(x, z, me.x, me.z);
            Civilian Civ(string id) => w.civilians.Find(x => x.id == id);
            switch (e.type)
            {
                case "soaked":
                    if (e.man == null && mine) wetAt = e.t;
                    break;
                case "emsShock":
                    // Your hand was on him.
                    if (e.got.Contains(MeId)) Shake(0.08, 0.16);
                    break;
                case "emsBoom":
                {
                    // Felt from a street away.
                    var k = Math.Max(0, 1 - Far(e.at.x, e.at.z) / 45);
                    if (k * d.settings.CamFx > 0) Shake(0.07 * k, 0.12 * k);
                    break;
                }
                case "hose":
                    // It has you: the view goes with it.
                    if (mine && (e.phase == "drag" || e.phase == "flung")) Shake(0.09, 0.2);
                    break;
                case "yell":
                    // A word or two of it at a time, and never over what somebody in the call is saying.
                    if (!string.IsNullOrEmpty(e.words) && captions.Count == 0 && Far(e.at.x, e.at.z) < 25)
                        captions.Add(new F.Caption(S.Scenery.Yeller((int)(e.man ?? 0)), e.words, e.t + (e.dur ?? 0) + 0.3));
                    break;
                case "radio":
                    // Dispatch said this on the drive over.
                    if (e.heard == true) break;
                    if (e.from is string from && from != "")
                        Voiced(e, "civilian", s =>
                        {
                            // Key up when the voice starts, which may be after somebody has finished talking.
                            if (s != null) Sfx?.Radio(Math.Min(6, s.Seconds));
                            ShowCaption(from, e.text, s, "voice");
                        });
                    else
                    {
                        // The caption of the line it breaks off goes with it.
                        if (e.urgent == true) CutOff(w, true);
                        DispatchSays(e, e.urgent == true || Alarming.IsMatch(e.text));
                    }
                    break;
                case "cutOff":
                    CutOff(w, e.radio == true);
                    break;
                case "react": React(w, e, mine); break;
                case "tutorial":
                {
                    var text = F.Tutorial.FillKeys(e.text, keyMap);
                    SayCaption(F.Tutorial.Sergeant, text, "dispatch", "dozer");
                    break;
                }
                case "cmd":
                {
                    if (mine && (e.group == "radio" ? "radio" : PlayGestures.CommandGesture(e.id)) is { } g) StartGesture(g, e.t);
                    // Only the repeated, louder (all-caps) order may cut in on someone else's line. Dispatch stops reading out a plate when
                    // there is shooting.
                    if (e.id == "shotsFired") CutOff(w, true);
                    var clip = mine ? d.said?.Claim(e.id, e.t, now())?.clip : null;
                    if (clip != null)
                    {
                        d.sound?.Speech.Mic(e.text, clip.samples, clip.rate);
                        ShowCaption("YOU", e.text, new S.Spoken { Seconds = clip.samples.Length / clip.rate }, "voice");
                        break;
                    }
                    Voiced(e, "officer", s => ShowCaption("YOU", e.text, s, "voice"), 1, null, e.text == e.text.ToUpperInvariant());
                    break;
                }
                case "ask":
                    if (e.spoken == true) d.said?.Claim("ask:" + e.id, e.t, now());
                    else Voiced(e, "officer", s => ShowCaption("YOU", e.text, s, "voice"));
                    break;
                case "speak": Speak(w, e); break;
                case "secret":
                    VoiceSecret(w, e.id, e.who as string, e.text);
                    break;
                case "mood":
                    // The officer's read of the person: a caption only, so a line being spoken never drops it. Not in the middle of a written
                    // scene, where it reads as a line of the officer's own.
                    if (!Js.Truthy(e.si) && !(w.scene != null && w.scene.on >= 0) && !captions.Exists(c => c.Text == e.text)) ShowCaption("YOU", e.text, new S.Spoken { Seconds = 3.2 });
                    if (e.why == "gun") Reaction(w, e, "gasp", p => QuietVoice(new[] { "fear_gasp", "fear_nervous_laugh" }, DriverAt(w, e), 0.8, 0.3, p));
                    break;
                case "stab":
                    if (Js.Truthy(e.hit)) Sfx?.Thud();
                    else Sfx?.Whiz();
                    break;
                case "brawlHit":
                    if ((e.id == "driver" ? w.driver.pos : Civ(e.id)?.pos) is { } hitAt) Sfx?.Punch(P(hitAt, 1.5));
                    d.views.Jolt(e);
                    break;
                case "civilianHit": CivilianHit(w, e); break;
                case "shot": OnShot(w, e); break;
                case "taser":
                    Sfx?.Taser();
                    tasers.Fired(w, e);
                    break;
                case "beanbag":
                    d.views.Flashes?.Flash(Muzzle(), 0, PlayCams.BagShot(e));
                    Sfx?.Shot();
                    // As big a bang and as big a shove as the other shotgun's: it is one.
                    Sfx?.Boom();
                    Kick(0.07 + chance() * 0.03, FromMid() * 0.05);
                    BagLands(w, e);
                    if (Js.Truthy(e.hit) || e.id != null)
                    {
                        Sfx?.HitConfirm();
                        Shake(0.012, 0.02);
                    }
                    break;
                case "carGlass":
                    Sfx?.CarGlass(P(e.p));
                    d.gore?.ApplyEvent(e, d.views.Driver);
                    break;
                case "limbOff":
                    Sfx?.Thud(P(e.pos));
                    break;
                case "trip":
                {
                    var at = new V3(e.at.x, PlaySounds.Height(e.at), e.at.z);
                    if (e.phase == "hit")
                    {
                        Sfx?.Powder();
                        if (mine) Kick(0.05 * d.settings.CamFx, 0.04 * d.settings.CamFx);
                    }
                    else if (e.to is Vec3 to)
                    {
                        Sfx?.Tell(at);
                        var way = V(to).Sub(V(at));
                        d.mist?.Fired(V(at), V(at), way, way.Length() + 0.25, 0.2, Powder);
                    }
                    break;
                }
                case "spray":
                    Sfx?.Spray();
                    d.chest?.SprayPressed();
                    Stung(w, e);
                    SprayFrom(MyCan(), e, w, MyCan);
                    break;
                case "extinguisher":
                    if (e.phase == "puff")
                    {
                        Sfx?.Extinguisher();
                        Puff(Muzzle(), e);
                    }
                    else if (e.phase == "take") Sfx?.Thud(me);
                    break;
                case "officerHit":
                    damage = 1;
                    if (e.at != null) HitFrom(e.at);
                    d.chest?.Rattle(1);
                    // Being tased flinches harder and blows the picture out for a moment (a blur-ish flash).
                    if (e.by as string == "taser")
                    {
                        flash.Start(1.6);
                        d.chest?.Rattle(1);
                    }
                    if (e.by as string == "fist") Sfx?.Punch();
                    else Sfx?.Thud();
                    // Shot by your own partner: your recorded "you shot me!" line (Eric's Dec 13 session) instead of a grunt.
                    if (e.ff == null || Sfx?.Voice(new[] { "partner_shot_me" }, null, 0.95, 0.1) != true) OfficerHurts(0.9, 0.1);
                    // The hit shake is a comfort setting; the hit itself still shows.
                    Shake(0.05 + chance() * 0.07, 0.2);
                    break;
                case "k9":
                {
                    var dog = w.k9 != null ? P(w.k9.dog.pos, 0.5) : (V3?)null;
                    if (e.result == "alert" || e.result == "bark") QuietVoice(new[] { "dog_bark" }, dog, 0.9, 0.2);
                    else if (e.result == "grab") QuietVoice(new[] { "dog_growl" }, dog, 1, 0.1);
                    else if (e.result == "arrived" || e.result == "sent") QuietVoice(new[] { "dog_bark" }, dog, 0.9, 0.3);
                    break;
                }
                case "shooter":
                    if (e.phase == "surrender") Reaction(w, e, "gasp", p => QuietVoice(new[] { "surrender_wail", "surrender_sob" }, DriverAt(w, e), 0.9, 0.1, p));
                    else if (e.phase == "flee") Reaction(w, e, "gasp", p => QuietVoice(new[] { "fear_squeal", "fear_gasp" }, DriverAt(w, e), 0.9, 0.1, p));
                    break;
                // Raccoons: each event is heard and seen the same for everybody; only the one bitten feels it.
                case "critterHit": case "k9Hit":
                    Moments?.Raccoon(happening);
                    d.views.AnimalHit(e);
                    d.gore?.ApplyEvent(e, d.views.Driver);
                    if (mine && e.by as string != "car" && !(e.type == "k9Hit" && e.from as string == "driver")) Sfx?.HitConfirm();
                    break;
                case "swarmHit":
                    d.views.AnimalHit(e);
                    if (mine) Sfx?.HitConfirm();
                    break;
                case "swarmBoom":
                {
                    d.views.AnimalHit(e);
                    // The whole roof feels a close one.
                    var far = V8.Hypot(e.at.x - me.x, PlaySounds.Height(e.at) - 1, e.at.z - me.z);
                    var k = Math.Max(0, 1 - far / 26) * (e.what == "scrap" ? 0.3 : 1);
                    if (k * d.settings.CamFx > 0) Shake(0.035 * k, 0.06 * k);
                    break;
                }
                case "swarmHurt":
                    if (!mine) break;
                    damage = 0.8;
                    HitFrom(e.at);
                    d.chest?.Rattle(1);
                    OfficerHurts(0.8, 0.8);
                    break;
                case "critterFood": case "critterWave":
                    Moments?.Raccoon(happening);
                    break;
                case "critterOn":
                    if (!mine) break;
                    d.chest?.Rattle(1);
                    OfficerHurts(0.9, 0.8);
                    break;
                case "critterOff":
                    // Your arm goes out for it; the one it was on feels it go.
                    if (mine) shoveAt = e.t;
                    if (e.who is double off && off == Me) d.chest?.Rattle(0.8);
                    break;
                case "splat":
                    if (!mine) break;
                    d.chest?.Rattle(0.6);
                    OfficerHurts(0.9, 0.8);
                    break;
                case "wiped":
                {
                    if (mine) shoveAt = e.t;
                    var who = e.who as double?;
                    if (who == Me) d.chest?.Rattle(0.4);
                    Sfx?.Squish(P((w.officers.At(who ?? -1) ?? w.officer).pos));
                    break;
                }
                case "heave":
                    if (mine) shoveAt = e.t;
                    break;
                case "critterBite":
                    Moments?.Raccoon(happening);
                    if (!mine) break;
                    damage = 0.7;
                    HitFrom(e.at);
                    d.chest?.Rattle(0.5);
                    OfficerHurts(0.8, 0.8);
                    Shake(0.03, 0.08);
                    break;
                case "camOff":
                    Sfx?.CamOff();
                    break;
                case "scene":
                    if (e.cue == "place" && e.yaw is { } yaw) Input.Face(yaw);
                    Moments?.Scene(happening, DriverAt(w, e));
                    break;
                case "punch": Punch(w, e, mine); break;
                case "suit":
                {
                    var big = Civ(e.id)?.suit?.size ?? 1;
                    var at = (Vec3)e.at;
                    Sfx?.Suit(e.phase, P(at, at.y + big), big, PaidLeave.GameSound.VoiceTone.Pick("suit/" + e.id));
                    if (d.mist != null)
                        foreach (var p in PaidLeave.Views.SuitPuffs.Of(e.phase, new PaidLeave.Replay.V3(at.x, at.y, at.z), e.ry ?? 0, big))
                            d.mist.Fired(Three(p.from), Three(p.from), Three(p.way), p.range, p.cone, PaidLeave.Views.SuitPuffs.INK, p.thick);
                    if (d.mist != null)
                    {
                        var wet = PaidLeave.Views.SuitPuffs.Wet(e.phase, new PaidLeave.Replay.V3(at.x, at.y, at.z), e.ry ?? 0, big, SharedTerrain.HeightAt(w.level, at.x, at.z));
                        for (var n = 0; n < wet.Count; n++)
                        {
                            var s = wet[n];
                            // They turn and stagger while it comes, and it comes out of their fan (or the can they took) all the same.
                            if (e.phase is "hurl" or "squirt" && Civ(e.id) is { } ill)
                            {
                                var k = n;
                                PaidLeave.Replay.Stream Now() => PaidLeave.Views.SuitPuffs.Wet(e.phase, new PaidLeave.Replay.V3(ill.pos.x, ill.pos.y, ill.pos.z), ill.yaw, big, SharedTerrain.HeightAt(w.level, ill.pos.x, ill.pos.z))[k];
                                (s.held, s.onto) = (() => Now().nozzle, _ => Now().to);
                            }
                            d.mist.Squirt(s);
                        }
                    }
                    break;
                }
                case "riotGear": Sfx?.Suit("gear", mine ? (V3?)null : P(MatePos(w, e))); break;
                case "hordeSpawn":
                    // A cleared body comes back as a new rioter, wounds and all mended.
                    if (d.gore != null && d.views.BodyHit(new Sim.Hit
                    {
                        kind = "civilian", id = e.id, zone = "torso", part = 0, local = new Vec3(), p = new Vec3(), n = new Vec3 { y = 1 },
                    }) is { } again) d.gore.Mend(again);
                    break;
                case "hordeShot":
                    Sfx?.Shot(Civ(e.id) is { } shooter ? P(shooter.pos, 1.4) : (V3?)null);
                    if (!Js.Truthy(e.hit)) Sfx?.Whiz();
                    break;
                case "tell":
                {
                    // Plan 16 N3: the warning before a danger. (The suspect's fist already has its own grunt.)
                    var who = e.who as string;
                    if (who == null || who == "driver" && e.kind as string == "swing") break;
                    var c = who == "civilian" ? Civ(e.civ) : null;
                    Sfx?.Tell(c != null ? P(c.pos, 1.2) : who == "driver" ? DriverAt(w, e) : (V3?)null);
                    break;
                }
                case "grab":
                case "scuffle":
                    // The fight for the gun (Dec 18): every yank wrenches the view, a shot in the scuffle is deafening, and winning or losing
                    // lands with a thud.
                    if (mine) Grab(w, e);
                    break;
                case "pulled":
                    // Hauling a man out of a fight: your own arm goes out for him, and you hear him come.
                    if (mine)
                    {
                        if (d.holds?.HasHaul != true) shoveAt = e.t;
                        Kick(0.03 * d.settings.CamFx, 0);
                    }
                    Sfx?.Thud(P(Civ(e.id)?.pos ?? w.driver.pos));
                    break;
                case "shove":
                    if (mine) shoveAt = e.t;
                    if (!Js.Truthy(e.hit)) break;
                    Sfx?.Thud(DriverAt(w, e));
                    if (SuspectOf(w, e).hp > 0) Reaction(w, e, "yelp", p => QuietVoice(HitVoices, DriverAt(w, e), 0.9, 0.05, p));
                    break;
                case "streetCuffs":
                    Sfx?.Cuff(new V3(e.at.x, 1, e.at.z));
                    break;
                case "cuffed":
                    Sfx?.Cuff(DriverAt(w, e));
                    if (SuspectOf(w, e).hp > 0)
                        Reaction(w, e, "gasp", p =>
                            QuietVoice(RagdollControl.CuffTantrum(w) ? new[] { "cuffed_spin_wheee", "cuffed_tantrum" } : new[] { "cuffed_sigh" }, DriverAt(w, e), 0.9, 0.4, p));
                    break;
                case "reload":
                    Sfx?.Reload();
                    break;
                case "dryFire":
                    Sfx?.Click();
                    d.chest?.DryFire();
                    if (w.officer.weapon == 3) d.chest?.SprayPressed();
                    break;
                case "takedown":
                    Sfx?.Thud(DriverAt(w, e));
                    if (SuspectOf(w, e).hp > 0) Reaction(w, e, "gasp", p => QuietVoice(e.ok == true ? new[] { "winded_gasp" } : new[] { "resist_grunt" }, DriverAt(w, e), 0.9, 0.1, p));
                    break;
                case "tased":
                    // A dead body twitches on the wire but makes no sound (ChatGPT's bug list, Dec 19).
                    if (Hurt(w, e).hp > 0) Reaction(w, e, "scream", p => Sfx.TasedScream(DriverAt(w, e), pick: p), false);
                    break;
                case "door": OnDoor(w, e, mine); break;
                case "doorLocked":
                    Sfx?.Locked(w.level.doors?.Find(x => x.id == e.id) is { } shut ? P(shut.hinge, 1) : (V3?)null);
                    break;
                case "carEnter": case "carExit":
                    Sfx?.Door(mine ? P(w.officer.pos, 1) : P(MatePos(w, e)), false, e.type == "carExit", false);
                    break;
                case "carLights":
                    Sfx?.Click();
                    break;
                case "carHonk": case "roadRage":
                {
                    // Plan 16 N7: a horn from where that car is. A driver in a rage leans on it for its few seconds.
                    if (e.type == "roadRage") rageUntil[e.id] = w.t + 4;
                    if (w.cars.Find(x => x.id == e.id) is { } car)
                        Sfx?.TrafficHorn(P(car.pos, 1.2), e.type == "roadRage" || rageUntil.TryGetValue(e.id, out var until) && until > w.t);
                    break;
                }
                case "carCrash":
                {
                    var at = e.at != null ? new V3(e.at.x, 0.8, e.at.z) : P(w.officer.pos, 0.8);
                    Sfx?.CarCrash(at, e.speed ?? 12);
                    // A car crash shoves the camera (a comfort setting scales it) and flashes the lens.
                    var inside = !(e.car is string of) || of == "" || w.cars.Find(c => c.id == of)?.seats.Contains(Me) == true;
                    var felt = S.Moments.CrashFelt(at, me, inside);
                    if (felt == 0) break;
                    Shake(0.06 * felt, 0.12 * felt);
                    d.chest?.Rattle(felt);
                    break;
                }
                case "carHit": CarHit(w, e); break;
                case "carThump":
                {
                    // Onto the hood, off the windshield: sheet metal, and them.
                    var at = new V3(e.at.x, PlaySounds.Height(e.at), e.at.z);
                    Sfx?.Kick(at);
                    Sfx?.Thud(at);
                    if (e.speed > 6) Sfx?.Crash(at);
                    d.gore?.ApplyEvent(e, d.views.Driver);
                    if (e.dead != true && Math.Abs(w.t - lastOof) > 1 && e.who as string != MeId)
                    {
                        lastOof = w.t;
                        QuietVoice(new[] { "hit_yelp_sharp", "pain_high_voice" }, at, 0.8, 0.3);
                    }
                    break;
                }
                case "spiked":
                    Sfx?.Tyre(P(e.pos, 0.3));
                    break;
                case "stripLaid":
                    Sfx?.Strip(P((Vec3)e.a, 0.1));
                    break;
                case "rammed": case "crash":
                {
                    Sfx?.Crash(P(e.pos, 1));
                    if (e.type == "crash") Sfx?.Alarm(P(e.pos, 2.5));
                    // The nearer the crash, the harder the camera shakes.
                    var near = 1 / (1 + Far(e.pos.x, e.pos.z) * 0.15);
                    Shake(0.05 * near, 0.1 * near);
                    d.chest?.Rattle(near);
                    break;
                }
                case "down":
                    // A suspect or officer going down: the dying groan, or the wind knocked out of them. Someone dead is cut off mid-word
                    // (their groan below is the last sound they make).
                    if (e.dead == true) CutOff(w, false);
                    Reaction(w, e, "gasp", p => Sfx.Voice(e.dead == true ? new[] { "dying_groan" } : new[] { "winded_gasp" }, PlaySounds.Spot(e.pos), 0.9, 0.2, p), false);
                    goto case "fall";
                case "fall": case "settled": case "aid": case "drip":
                    // The med-bag hands are a first-person scene: only for the player who pressed it. A partner's aid used to play it on
                    // everyone's screen and put their gun away for seconds.
                    if (e.type != "aid" || mine) Wound(e);
                    if (e.type == "aid") AddCaption(new F.Caption(mine ? "YOU" : MateName(e).ToUpperInvariant(), "Med bag! I need a med bag over here!", w.t + 2.5));
                    break;
            }
        }

        // ---- The longer ones ----

        void React(World w, SimEvent e, bool mine)
        {
            // Mid-question reactions are visual. Let the officer finish speaking.
            var cop = e.who as string == "officer";
            var from = !cop ? SuspectOf(w, e).pos : mine ? null : MatePos(w, e);
            var far = from != null ? FarFlat(from.x, from.z, w.officer.pos.x, w.officer.pos.z) : 0;
            if (cop) d.sound?.Speech.Aside(e.text, "officer", Math.Min(1, 6 / Math.Max(6, far)), From(from), SharedVoiceCast.SpeakerSlot(w.incident.id, e, w.driver.personality?.id));
            reactLog.Add((Js.Round(e.t * 1000) / 1000, e.text));
            if (reactLog.Count > 100) reactLog.RemoveAt(0);
            var who = !cop ? F.Draw.SpeakerName("driver", null, w.incident.roles.driver.label ?? "Driver") : mine ? "YOU" : MateName(e).ToUpperInvariant();
            AddCaption(new F.Caption(who, e.text, w.t + (e.dur ?? 0) + 0.4));
        }

        void Speak(World w, SimEvent e)
        {
            var who = e.who as string;
            if (who == "dispatch")
            {
                DispatchSays(e);
                return;
            }
            var civ = who == "civilian" ? w.civilians.Find(c => c.id == e.civ) : null;
            var medic = who == "medic" ? w.ems?.medics.Find(m => !m.gone && m.down == null) ?? w.ems?.medics.Find(m => !m.gone) : null;
            // The dead don't talk: a line that was already on its way when they went down is dropped.
            if (who == "driver" && SuspectOf(w, e).hp <= 0 || civ != null && civ.hp <= 0) return;
            var phone = who == "civilian" && SharedScene.IsPhoneVoice(e.civ);
            var from = who == "driver" ? SuspectOf(w, e).pos : phone ? w.driver.pos : civ?.pos ?? medic?.pos;
            var label = Js.Truthy(e.si) ? SuspectOf(w, e).extra?.label : w.incident.roles.driver.label;
            var name = F.Draw.SpeakerName(who, phone ? "On the phone" : civ?.name, label ?? "Driver");
            var text = !string.IsNullOrEmpty(e.tag) ? $"({e.tag}) {e.text}" : e.text;
            var slot = who == "driver" ? SharedVoiceCast.SuspectSlot(w.incident.id, e.si ?? 0, w.driver.personality?.id) : null;
            void Then(S.Spoken s) => ShowCaption(name, text, s, "voice", slot);
            if (from != null)
            {
                var far = FarFlat(from.x, from.z, w.officer.pos.x, w.officer.pos.z);
                Voiced(e, medic != null ? "medic" : civ != null || phone ? "civilian" : "driver", Then, Math.Min(1, 6 / Math.Max(6, far)), from);
            }
            else Voiced(e, who == "medic" || who == "civilian" || who == "driver" ? who : "officer", Then);
        }

        void CivilianHit(World w, SimEvent e)
        {
            var civ = w.civilians.Find(x => x.id == e.id);
            // Bystanders have words for it. Everybody else screams.
            var other = civ != null ? null
                : w.walkers.At(Raycast.WalkerIndex(e.id))?.pos ?? w.ems?.medics.At(PlaySounds.Numbered(e.id, "medic:"))?.pos
                ?? (e.weapon == "pistol" ? w.fireCrew?.men.At(PlaySounds.Numbered(e.id, "fire:"))?.pos : null) ?? (e.id == "k9:handler" ? w.k9?.handler?.pos : null);
            var pos = civ?.pos ?? other;
            if (pos == null) return;
            var at = P(pos, 1);
            if (e.weapon != "spray" && e.weapon != "taser") Sfx?.Thud(at);
            if (e.dead == true) Moments?.LastBreath(at, S.VoiceTone.Pick(e.id));
            else if (other != null) Sfx?.Voice(ShotVoices, at, 0.95, 0.1, S.VoiceTone.Pick(e.id));
        }

        /// A suspect with a face full of it yelps at once; the words come when he finds them. (Anybody else cries out with `civilianHit`.)
        void Stung(World w, SimEvent e)
        {
            if (e.id == "driver" && Hurt(w, e).hp > 0) Reaction(w, e, "yelp", pick => Sfx.Voice(ShotVoices, DriverAt(w, e), 0.95, 0.1, pick), false);
        }

        /// Where a beanbag ends: a thump, the body it hit is shoved, and the bag drops off it.
        void BagLands(World w, SimEvent e)
        {
            if (Js.Truthy(e.hit) || e.id != null) Sfx?.Thud(P(e.b));
            // (His words come a beat later; anybody else cries out with `civilianHit`.)
            if (e.id == "driver" && Hurt(w, e).hp > 0) Reaction(w, e, "yelp", pick => Sfx.Voice(ShotVoices, P(e.b), 0.95, 0.1, pick), false);
            d.views.Jolt(e);
            d.gore?.ApplyEvent(e, d.views.Driver);
        }

        void OnShot(World w, SimEvent e)
        {
            var gun = !string.IsNullOrEmpty(e.gun);
            var (ours, hit) = (e.by as string == "officer", Shot(e));
            if (ours)
            {
                d.views.Flashes?.Flash(Muzzle(), 0, e);
                d.chest?.Shot(w.officer.pos.y);
                Sfx?.Shot();
                if (gun)
                {
                    // A bigger bang and a bigger shove than the pistol's; the shotgun's is the biggest.
                    Sfx?.Boom();
                    var k = e.gun == "shotgun" ? 1 : 0.6;
                    Kick((0.07 + chance() * 0.03) * k, FromMid() * 0.05 * k);
                }
                else Kick(0.032 + chance() * 0.018, FromMid() * 0.024);
            }
            else
            {
                // Whoever fired it: the first suspect or one of the others.
                var body = Of(d.views.Extras, (e.si ?? 0) - 1) ?? d.views.Driver;
                var mz = body?.Tip() ?? V(DriverAt(w, e));
                d.views.Flashes?.Flash(mz, 1, e);
                Sfx?.Shot(PlaySounds.P(mz));
                if (gun) Sfx?.Boom(PlaySounds.P(mz));
                if (hit?.kind != "officer")
                {
                    Sfx?.Whiz();
                    d.chest?.Rattle(0.6);
                }
            }
            ShotLands(w, e);
            if (ours && hit != null && hit.kind != "officer")
            {
                // Hit feel: a landed shot gets a crack and a small extra camera kick. (Here only: the rules never pause, so
                // co-op stays in sync.)
                Sfx?.HitConfirm();
                Shake(0.012, 0.02);
            }
            Wounds(e);
        }

        void Punch(World w, SimEvent e, bool mine)
        {
            var ours = e.by as string == "officer";
            // Our own hook is drawn from the chest camera; a fist that lands is heard, and felt.
            if (ours && mine && e.phase == "windup") fistAt = (e.t, e.hand, e.kind as string);
            if (!ours && e.phase == "windup") Reaction(w, e, "gasp", p => QuietVoice(new[] { "punch_effort" }, DriverAt(w, e), 0.9, 0, p));
            Moments?.Fist(happening, SwungFrom(w, e), PlaySounds.PunchedAt(w, e, SuspectOf(w, e).pos));
            d.views.Jolt(e);
            if (e.phase != "land" || !Js.Truthy(e.hit) || !ours) return;
            if (mine)
            {
                var hard = Combo.Weight(e.kind as string) * d.settings.CamFx;
                Kick(0.03 * hard, (e.hand == "L" ? -1 : 1) * 0.045 * hard);
                if (e.kind as string == "haymaker") Shake(0.02, 0.12);
                d.chest?.Rattle(e.kind as string == "jab" ? 0.3 : 0.55);
            }
            // Only the suspect grunts here: a bystander has words for it (`civSay`), and it isn't his face.
            if (e.target == "driver" && SuspectOf(w, e).hp > 0) Reaction(w, e, "yelp", p => QuietVoice(HitVoices, DriverAt(w, e), 0.9, 0.05, p));
        }

        void Grab(World w, SimEvent e)
        {
            if (e.phase == "yank")
            {
                yankAt = e.t;
                yankSide = chance() < 0.5 ? -1 : 1;
                Sfx?.Thud();
                d.chest?.Rattle(0.6);
                Kick(0.02 * d.settings.CamFx, yankSide * 0.06 * d.settings.CamFx);
            }
            else if (e.phase == "bang")
            {
                var o = w.officer.pos;
                d.views.Flashes?.Flash(Muzzle(), 0, e.dir != null ? e : null);
                d.chest?.Shot(o.y);
                Sfx?.Shot();
                Sfx?.Thud(new V3(o.x + (e.dir?.x ?? 0) * 0.6, 0.4, o.z + (e.dir?.z ?? 0) * 0.6));
                d.chest?.Rattle(1);
                Shake(0.06, 0.1);
            }
            else if (e.phase == "win" || e.phase == "lose" || e.phase == "freed")
            {
                Sfx?.Thud();
                Kick(0.04 * d.settings.CamFx, 0);
            }
        }

        void OnDoor(World w, SimEvent e, bool mine)
        {
            var door = w.level.doors?.Find(x => x.id == e.id);
            if (door == null) return;
            var at = P(door.hinge, 1);
            if (e.how == "kick") Sfx?.Kick(at);
            else if (e.how == "slam" || e.how == "wedge" || e.how == "creak") Sfx?.StickyDoor(at, e.how);
            else Sfx?.Door(at, door.kind == "gate", e.open == true, e.how == "peek");
            if (mine && FarFlat(at.x, at.z, w.officer.pos.x, w.officer.pos.z) < 3 && e.how != "peek" && e.how != "slam" && e.how != "creak")
                StartGesture(e.how == "kick" || e.how == "wedge" ? "kick" : e.open == true ? "doorPush" : "doorPull", e.t);
        }

        double lastBang = -9;
        readonly Dictionary<string, double> flying = new Dictionary<string, double>();

        /// With `Mayhem.On`: metal is heard and dust is seen when a car runs into somebody, not only them.
        void Bang(World w, SimEvent e)
        {
            if (w.cars.Find(c => c.id == e.car as string) == null || e.speed < 5 || w.t - lastBang < 0.25) return;
            lastBang = w.t;
            d.gore?.ApplyEvent(e, d.views.Driver);
            Sfx?.BodyHit(new V3(e.at.x, 0.8, e.at.z), (double)e.speed);
        }

        /// With `Mayhem.On`: whoever comes down out of the air is heard, and the dust flies.
        void Landings(World w)
        {
            if (!Sim.Mayhem.On) return;
            if (w.bodies == null) { flying.Clear(); return; }
            foreach (var (id, b) in w.bodies.Entries())
            {
                var o = (int)RagdollBody.P.pelvis * 3;
                double x = b.rd.pos[o], z = b.rd.pos[o + 2], high = b.rd.pos[o + 1] - SharedTerrain.HeightAt(w.level, x, z);
                if (high > 0.75) flying[id] = Math.Max(high, flying.TryGetValue(id, out var had) ? had : 0);
                else if (high < 0.38 && flying.TryGetValue(id, out var from))
                {
                    flying.Remove(id);
                    if (from < 1) continue;
                    var at = new V3(x, 0.2, z);
                    Sfx?.BodyHit(at, 5 + from * 2, false);
                    d.gore?.ApplyEvent(new SimEvent { t = w.t, type = "bodyLands", who = id, at = new Vec3 { x = x, y = 0, z = z } }, d.views.Driver);
                }
            }
        }

        void CarHit(World w, SimEvent e)
        {
            var at = new V3(e.at.x, 0.8, e.at.z);
            if (e.kind as string == "tap")
            {
                Sfx?.Thud(at);
                QuietVoice(new[] { "fear_gasp" }, at, 0.8, 0.3);
            }
            else
            {
                Sfx?.Kick(at);
                Sfx?.Thud(at);
                if (e.dead != true && e.who as string != MeId) Sfx?.Voice(new[] { "fear_squeal", "hit_yelp_sharp", "pain_high_voice" }, at, 1, 0.3);
                else if (e.dead == true) Sfx?.Crash(at);
                if (Sim.Mayhem.On) Bang(w, e);
            }
            // Whoever is behind the wheel feels it through the car.
            if (w.cars.Find(c => c.id == e.car as string)?.seats.Contains(Me) != true) return;
            var k = Math.Min(1, (e.speed ?? 0) / 12);
            Shake(0.07 * k, 0.12 * k);
            d.chest?.Rattle(Math.Min(1, (e.speed ?? 0) / 9));
        }
    }
}
