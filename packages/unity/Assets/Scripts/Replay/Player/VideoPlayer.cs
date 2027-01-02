using PaidLeave.Front;
using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// Plays the incident video (client/src/video/player.ts). Timing comes only from the plan's holds and the clock; the
    /// narrator talks along and never holds it up. VideoPlayer.Events.cs: what happens on the way.
    /// VideoPlayer.Render.cs: the picture. VideoPlayer.Clips.cs: clips, the reel and the shift's best moments.
    public sealed partial class VideoPlayer
    {
        public const int ClipFps = 30;
        const double Step = 1.0 / 30;

        readonly IVideoRules rules;
        readonly IVideoScene scene;
        readonly IVideoSound sound;
        readonly IVideoPage page;
        readonly IChestReplay tools;
        readonly IReplayVoices voices;
        readonly HeardLines heardLines;
        readonly CameraRig rig = new CameraRig();

        /// `voices` asks `Place` and `Skips` back, so it is made here from the maker given.
        public VideoPlayer(IVideoRules rules, IVideoScene scene, IVideoSound sound, IVideoPage page, IVideoPicture picture,
            IChestReplay tools, Func<VideoPlayer, IReplayVoices> voices, HeardLines heardLines, Func<SceneThing, ICutaway> cutaways = null)
        {
            this.rules = rules; this.scene = scene; this.sound = sound; this.page = page; this.picture = picture;
            this.tools = tools; this.heardLines = heardLines;
            this.voices = voices(this);
            this.cutaways = cutaways ?? (street => new Cutaway(street));
            tumble = new TumbleCam(scene.GroundY);
        }

        double wetAt = -99;
        Recording rec;
        JObject review;
        Plan plan;
        VideoCall call;
        /// intro, dispatch, play or outro.
        string phase = "intro";
        double phaseT, t;
        Freeze frozen;
        /// How long the footage has stood still at `frozen`.
        double frozenEl;
        /// The next freeze, line of the narrator, line of the dispatcher and event.
        int fi, vi, di, ei;
        bool paused;
        int seekId;
        int? lastHostSeek;
        /// The last jump cut: how much was skipped, and the footage time it landed on.
        (double by, double at)? jumped;
        double orbitT;
        readonly List<Caption> captions = new List<Caption>();
        double lastHit = -99;
        bool active;
        /// Rendering a clip: steady normal speed, no buttons.
        bool clipMode;
        /// The moment being shown or saved, when the footage is one of the shift's best.
        ReelPart part;
        /// The bodycam only: no buttons, no dashcam, no director's cut to another camera.
        bool Bare => clipMode || show != null;
        double Pace(double at) => part != null ? FromRules.BestSpeed(part.slow, at) : clipMode ? 1 : plan != null ? FromRules.SpeedAt(plan, at) : 1;
        double? markIn, markOut;
        /// Whose bodycam is on show (co-op recordings have one per officer).
        int camIdx;
        /// Co-op: the director's cut goes to whichever officer's bodycam shows it best, and stays on the viewer's own
        /// (`ownCam`) while nothing happens. Picking one bodycam by hand turns it off.
        bool autoCam;
        int ownCam;
        Officer CamOf(Frame f) => camIdx == 0 ? f.officer : Other(f, camIdx) ?? f.officer;
        static Officer Other(Frame f, int oi) => f.others != null && oi >= 1 && oi <= f.others.Count ? f.others[oi - 1] : null;
        static Suspect Extra(Frame f, int si) => f.extras != null && si >= 1 && si <= f.extras.Count ? f.extras[si - 1] : null;
        /// The patrol car's windshield cam, when the scene has a patrol car (single player only).
        (V3 pos, double yaw)? dash;
        /// Single player: "auto" (the director's cut), "body" or "dash".
        string angle = "auto";
        List<VideoView> views = new List<VideoView>();
        /// Counts `Start`, so a clip in the making can tell a new video began.
        int runs;
        /// The narrator talks until then, on the wall clock: people are turned down under him.
        double narrating;

        static bool Within(double[] w, double t) => t >= w[0] && t < w[1];
        bool DashActive => !Bare && dash != null && (angle == "dash" || angle == "auto" && plan?.dashCuts != null && plan.dashCuts.Exists(c => Within(c, t)));
        /// The director's cut is on the K9's own camera right now.
        bool DogActive => !Bare && plan?.dogCut != null && Within(plan.dogCut, t) && ((rec?.officers?.Count ?? 1) > 1 ? autoCam : angle == "auto");

        // ---- Buttons and keys ----

        public void TogglePlay() => paused = !paused;
        public void Back() => Seek(Math.Max(0, t - 5));
        public void SeekFraction(double f) { if (plan != null) Seek(f * plan.duration); }
        public void ToggleRecord() { if (page.Recording) page.StopRecording(); else page.StartRecording(); }
        public void Again() { if (rec != null && review != null) Start(rec, review, camIdx); }
        public void MarkIn()
        {
            markIn = t;
            if (markOut <= t) markOut = null;
            page.SetMarks(markIn, markOut);
        }
        public void MarkOut()
        {
            markOut = t;
            if (markIn >= t) markIn = null;
            page.SetMarks(markIn, markOut);
        }
        /// Shares the marked range; with no marks, the 20 seconds from just before now.
        public void ShareMarked()
        {
            var a = markIn ?? Math.Max(0, t - 8);
            page.Share(a, markOut ?? Math.Min(rec?.duration ?? t, a + 20));
        }

        /// A key by its browser name ("Space", "KeyC", "Digit1"). True: the page must not use it as well.
        public bool Key(string code, bool ctrl = false, bool meta = false, bool alt = false)
        {
            if (!active) return false;
            if (show != null)
            {
                if (code != "Space" && code != "Enter" && code != "Escape") return false;
                SkipShow();
                return true;
            }
            if (code == "Space") { paused = !paused; return true; }
            if (code == "ArrowRight") Next();
            else if (code == "ArrowLeft") Back();
            else if (code == "KeyC" && !ctrl && !meta && !alt) ShareMarked();
            else if (code == "Escape") Exit();
            else if (code.Length == 6 && code.StartsWith("Digit", StringComparison.Ordinal) && code[5] >= '1' && code[5] <= '5') SetCamera(code[5] - '1');
            return false;
        }
        /// The mouse went down anywhere on the page.
        public void Pointer() { if (active && show != null) SkipShow(); }

        // ---- Which camera ----

        public void SetView(string id)
        {
            if (rec?.officers != null && id == "auto") { autoCam = true; FollowCut(); }
            else if (rec?.officers != null) { if (int.TryParse(id, out var i)) SetCamera(i); }
            else if (dash != null && (id == "auto" || id == "body" || id == "dash")) angle = id;
        }

        /// The viewer picks one officer's bodycam (co-op recordings) and stays on it.
        public void SetCamera(int i)
        {
            if (rec?.officers != null && i >= 0 && i < rec.officers.Count) autoCam = false;
            SwitchCam(i);
        }

        /// The director's cut: whose bodycam the plan wants right now.
        void FollowCut()
        {
            if (!autoCam || rec == null || plan == null || phase != "play") return;
            var shot = frozen?.orbit?.shot;
            SwitchCam(shot != null ? shot.oi ?? 0 : FromRules.CamAt(plan.camCuts, t, ownCam));
        }

        /// Switches to another officer's bodycam, keeping the place in the video.
        void SwitchCam(int i)
        {
            if (rec == null || i < 0 || i >= (rec.officers?.Count ?? 1) || i == camIdx) return;
            camIdx = i;
            scene.SetTeammates((IReadOnlyList<string>)rec.officers ?? new string[0], camIdx);
            // The red edge, the wet lens and the fallen camera belong to the officer who wears it.
            fallen = null;
            lastHit = wetAt = -99;
            for (var k = 0; k < ei; k++) Worn(rec.events[k]);
            SettleRig();
        }

        /// Re-settles the camera on the last two seconds before `t`.
        void SettleRig()
        {
            if (rec == null) return;
            var from = Math.Max(0, t - 2);
            var f0 = Frames.At(rec.frames, from);
            if (f0 != null) rig.Reset(CamOf(f0));
            for (var s = from + Step; s <= t; s += Step) MoveRig(s, Step);
        }
        void MoveRig(double at, double dt)
        {
            var f = Frames.At(rec.frames, at);
            if (f != null) rig.Update(CamOf(f), dt, 1, Ride.Of(f, CamOf(f)));
        }

        /// Red edge after the officer is hit, fading over about 1.7 s of video time.
        public double Damage => Math.Min(1, Math.Max(0, 1 - (t - lastHit) * 0.6));

        // ---- The narrator ----

        void Narrate(string text, bool urgent = false)
        {
            var run = seekId;
            sound.Narrate(text, urgent, s => { if (s != null && run == seekId) narrating = sound.Now + s.Value; });
        }
        void Hush()
        {
            sound.StopSpeech();
            voices.Stop();
            narrating = 0;
        }

        // ---- Moving about in the video ----

        /// Jumps to time `to`: rebuilds blood and tools from the events up to there and re-settles the camera.
        public void Seek(double to, Freeze hold = null)
        {
            if (rec == null || plan == null) return;
            pendingImpact.Clear();
            seekId++;
            t = Math.Max(0, Math.Min(plan.duration, to));
            jumped = null;
            phase = "play";
            phaseT = 0;
            frozen = null;
            lastHit = wetAt = -99;
            scene.ResetGore();
            tools.Reset();
            captions.Clear();
            ei = 0;
            impactSteps = 0;
            delayImpact = DelayedShot(hold, t);
            passed = 0;
            ApplyUpTo(t, false);
            delayImpact = null;
            fi = plan.freezes.FindIndex(f => f.t > t + 1e-6);
            if (fi < 0) fi = plan.freezes.Count;
            vi = plan.voiceovers.FindIndex(v => v.t > t);
            if (vi < 0) vi = plan.voiceovers.Count;
            SettleRig();
            Hush();
        }

        /// The highlight cut jumps over a quiet stretch: no sounds or captions from it, what the narrator had to say about
        /// it left out, and a "time skip" card on screen for a moment.
        void JumpCut(double to)
        {
            jumped = (to - t, to);
            passed = t;
            ApplyUpTo(to, false);
            t = to;
            while (vi < plan.voiceovers.Count && plan.voiceovers[vi].t <= t) vi++;
            while (fi < plan.freezes.Count && plan.freezes[fi].t < t) fi++;
            SettleRig();
        }

        /// Leaves the title card for the dispatch call, or straight for the footage when there was none.
        /// `skipped`: the viewer pressed past it, so the narrator stops; otherwise he carries on over the footage.
        void LeaveIntro(bool skipped = false)
        {
            phase = plan.dispatch != null ? "dispatch" : "play";
            phaseT = 0;
            di = 0;
            if (skipped || plan.dispatch != null) Hush();
        }

        public void Next()
        {
            if (plan == null) return;
            if (phase == "intro") { LeaveIntro(true); return; }
            if (phase == "dispatch") { phase = "play"; phaseT = 0; Hush(); return; }
            if (phase != "play") return;
            if (frozen != null) { frozen = null; Hush(); return; }
            if (fi >= plan.freezes.Count) { Seek(plan.duration); return; }
            var nf = plan.freezes[fi];
            // Land 1.2 s before the highlight, or right on it when we're already closer than that.
            Seek(nf.t - 1.2 > t ? nf.t - 1.2 : Math.Max(t, nf.t - 0.02));
        }

        public void Exit()
        {
            if (show != null) { EndShow(); return; }
            page.StopRecording();
            sound.MusicStop();
            Hush();
            picture.Bullet(null);
            active = false;
            page.HideButtons();
            scene.HideOfficer();
            page.Exit();
        }

        /// Plays a recording; on a co-op call, from bodycam `startCam` (your own). `quiet`: only sets the scene up for a clip.
        public void Start(Recording r, JObject rv, int startCam = 0, bool quiet = false)
        {
            runs++;
            sound.MusicStop();
            part = null;
            picture.Bullet(null);
            pendingImpact.Clear();
            rec = r;
            camIdx = r.officers != null && startCam < r.officers.Count ? startCam : 0;
            scene.SetTeammates((IReadOnlyList<string>)r.officers ?? new string[0], r.officers != null ? camIdx : -1);
            review = rv;
            call = rules.Open(r);
            tools.SetLevel(call);
            secShots.Clear();
            outs.Clear();
            fallen = null;
            var car = r.officers != null ? null : call.props.Find(p => p.id == "patrol");
            dash = car != null ? (car.pos, car.rotY ?? 0) : ((V3, double)?)null;
            angle = "auto";
            ownCam = camIdx;
            seekId = 0;
            lastHostSeek = null;
            autoCam = r.officers != null && r.officers.Count > 1;
            views = ViewsOf(r);
            sound.ResetReactions();
            scene.Cast(r, call);
            // Lines heard in recent videos of this call are left out where another fits.
            var heard = r.officers?.Count > 0 ? new List<string>() : heardLines.HeardFor(r.incidentId);
            PaidLeave.Front.CamDay.Of(call.intro);
            plan = rules.BuildPlan(r, rv, page.FaceBlur ? call.intro + " " + Overlay.FaceObscured : call.intro, heard, call);
            if (!quiet) heardLines.RememberHeard(r.incidentId, plan);
            voices.Load(r);
            page.SetTimeline(plan);
            phase = "intro";
            phaseT = t = 0;
            frozen = null;
            fi = vi = ei = di = 0;
            paused = false;
            captions.Clear();
            lastHit = -99;
            markIn = markOut = null;
            page.SetMarks(null, null);
            scene.ResetGore();
            tools.Reset();
            if (r.frames.Count > 0) rig.Reset(CamOf(r.frames[0]));
            active = !quiet;
            if (quiet) return;
            page.ShowButtons();
            Narrate(plan.intro.text, true);
        }

        List<VideoView> ViewsOf(Recording r)
        {
            VideoView V(string id, string label) => new VideoView { id = id, label = label };
            var all = new List<VideoView>();
            if (r.officers != null ? r.officers.Count > 1 : dash != null) all.Add(V("auto", "Director's cut"));
            if (all.Count == 0) return all;
            if (r.officers != null) all.AddRange(r.officers.Select((n, i) => V(i.ToString(), $"Bodycam {i + 1}: {n}")));
            else { all.Add(V("body", "Bodycam")); all.Add(V("dash", "Dashcam")); }
            return all;
        }

        // ---- Watching together: clocks and numbers only, every player already has the recording ----

        public WatchState Watch() => new WatchState
        {
            on = true, t = t, paused = paused, seekId = seekId, directorCam = ownCam,
            phase = phase == "dispatch" ? "intro" : phase, dispatch = phase == "dispatch",
            holdIndex = frozen != null ? fi - 1 : -1, elapsed = frozen != null ? frozenEl : phase == "play" ? 0 : phaseT,
        };

        static bool Finite(double x) => !double.IsNaN(x) && !double.IsInfinity(x);
        public void FollowWatch(WatchState s)
        {
            if (plan == null || rec == null || !s.on || !Finite(s.t)) return;
            var target = s.dispatch == true && plan.dispatch != null ? "dispatch" : s.phase ?? "play";
            if (target != "intro" && target != "dispatch" && target != "play" && target != "outro") return;
            if (s.directorCam >= 0 && s.directorCam < (rec.officers?.Count ?? 0)) ownCam = s.directorCam.Value;
            var elapsed = s.elapsed != null && Finite(s.elapsed.Value) ? Math.Max(0, s.elapsed.Value) : 0;
            var scrub = lastHostSeek != null && s.seekId != lastHostSeek;
            lastHostSeek = s.seekId;
            var tolerance = s.paused || scrub || paused != s.paused ? 0.000001 : 0.14;
            paused = s.paused;
            if (target != "play")
            {
                var changed = phase != target;
                if (changed) { Seek(target == "outro" ? plan.duration : 0); phase = target; }
                if (changed || s.elapsed != null && Math.Abs(phaseT - elapsed) > tolerance)
                {
                    phaseT = elapsed;
                    if (target == "dispatch") di = plan.dispatch.lines.Count(l => l.at < phaseT);
                }
                return;
            }
            var i = s.holdIndex ?? -1;
            var hold = i >= 0 && i < plan.freezes.Count ? plan.freezes[i] : null;
            if (hold != null && Math.Abs(hold.t - s.t) < 0.001)
            {
                var changed = frozen != hold;
                var rewind = hold.orbit != null && frozen != null && frozenEl - elapsed > Math.Min(tolerance, 0.05);
                if (changed || rewind || phase != "play" || Math.Abs(t - hold.t) > 0.000001) Seek(hold.t, hold);
                var crossesCut = hold.orbit != null && frozen != null && frozenEl >= 1.5 != elapsed >= 1.5;
                var maxDrift = hold.orbit != null ? Math.Min(tolerance, 0.05) : tolerance;
                if (changed || frozen == null || crossesCut || Math.Abs(frozenEl - elapsed) > maxDrift)
                {
                    fi = i + 1;
                    frozen = hold;
                    frozenEl = Math.Min(hold.hold, elapsed);
                    orbitT = hold.orbit != null ? frozenEl : 0;
                    cutAt = -1;
                    if (changed && !paused && elapsed < 0.2) Narrate(hold.text, true);
                }
            }
            else if (phase != "play" || Math.Abs(t - s.t) > tolerance || s.holdIndex == -1 && frozen != null || scrub) Seek(s.t);
        }

        // ---- The clock ----

        /// Goes on by `dt` real seconds.
        public void Tick(double dt)
        {
            if (plan == null || rec == null) return;
            if (show != null) { TickShow(show, dt); return; }
            if (!paused) Advance(dt);
            var on = active && !paused && phase == "play" && frozen == null && !FromRules.DarkAt(rec.events, t);
            var speed = FromRules.SpeedAt(plan, t);
            voices.Update(t, on, speed >= 1 && speed <= 1.5, sound.Now < narrating);
        }

        void Advance(double dt)
        {
            phaseT += dt;
            if (phase == "intro")
            {
                if (phaseT >= plan.intro.hold) LeaveIntro();
                return;
            }
            if (phase == "dispatch")
            {
                var lines = plan.dispatch?.lines ?? new List<Plan.Said>();
                while (di < lines.Count && phaseT >= lines[di].at) sound.Dispatch(lines[di++].text);
                if (phaseT >= (plan.dispatch?.hold ?? 0)) { phase = "play"; phaseT = 0; }
                return;
            }
            if (phase != "play") return;
            if (frozen != null) { Hold(dt); return; }
            if (pendingImpact.Count > 0)
            {
                foreach (var e in pendingImpact) ImpactEffects(e, true);
                pendingImpact.Clear();
            }
            var skip = FromRules.SkipAt(plan, t);
            if (skip != null) { JumpCut(skip[1]); return; }
            if (fi >= plan.freezes.Count && t < plan.duration - 0.5 && NothingToSee) { JumpCut(plan.duration - 0.01); return; }
            var t1 = Math.Min(plan.duration, t + dt * FromRules.SpeedAt(plan, t));
            var nf = fi < plan.freezes.Count ? plan.freezes[fi] : null;
            if (nf != null && t1 >= nf.t) t1 = nf.t;
            delayImpact = nf != null && nf.t == t1 ? DelayedShot(nf, t1) : null;
            ApplyUpTo(t1, true);
            delayImpact = null;
            var prev = t;
            t = t1;
            MoveRig(t, t - prev);
            while (vi < plan.voiceovers.Count && plan.voiceovers[vi].t <= t) Narrate(plan.voiceovers[vi++].text);
            if (nf != null && t >= nf.t)
            {
                fi++;
                frozen = nf;
                frozenEl = orbitT = 0;
                impactSteps = 0;
                Narrate(nf.text, true);
            }
            else if (t >= plan.duration - 1e-6)
            {
                phase = "outro";
                phaseT = 0;
                Narrate(plan.outro.text, true);
            }
        }

        /// The footage stands still.
        void Hold(double dt)
        {
            frozenEl += dt;
            if (frozen.orbit != null)
            {
                var prev = orbitT;
                orbitT += dt;
                double h = frozen.hold, contact = BulletCam.Launch + BulletCam.Contact * (h - BulletCam.Launch);
                bool launched = prev < BulletCam.Launch && orbitT >= BulletCam.Launch, hit = prev < contact && orbitT >= contact;
                if ((launched || hit) && BulletCam.At(frozen.orbit.shot, orbitT, h) != null)
                {
                    if (launched) sound.Whiz();
                    if (hit) sound.Thud(null);
                }
            }
            if (frozenEl >= frozen.hold) frozen = null;
        }

        public void SetPaused(bool p) => paused = p;
        /// Shows or hides the buttons (hidden while a clip renders).
        public void Chrome(bool on) { if (on) page.ShowButtons(); else page.HideButtons(); }

        // ---- For checks ----

        public string Phase => phase;
        public double Time => t;
        public bool Paused => paused;
        public int Cam => camIdx;
        public bool AutoCam => autoCam;
        public string Angle => angle;
        public string Frozen => frozen?.label;
        public Plan ThePlan => plan;
        /// The longest the video can take to its end card, in real seconds.
        public double MaxRunSeconds => plan == null ? 0 : plan.intro.hold + (plan.dispatch?.hold ?? 0) + plan.freezes.Aggregate(0.0, (s, f) => s + f.hold) + plan.duration + FromRules.SlowExtra(plan);
    }
}
