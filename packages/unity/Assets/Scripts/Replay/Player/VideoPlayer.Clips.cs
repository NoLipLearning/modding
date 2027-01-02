using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace PaidLeave.Replay
{
    public sealed partial class VideoPlayer
    {
        /// The end of a shift: its best moments on show, one after the other, each behind a short card.
        sealed class Show { public IReadOnlyList<ReelPart> parts; public int k; public double el, age, seen; public bool open, ready; public Action done; }
        Show show;
        int showCam;
        /// The sound of the clip being made, if it gets any.
        IClipTape tape;

        string FooterOf(Newtonsoft.Json.Linq.JObject rv) => rules.HeadlineFor(rv).headline;

        // ---- Making a file ----

        /// One file in the making: who may stop it, and how far it is.
        sealed class Job
        {
            public ClipOptions o;
            public IFilmWriter film;
            public int mine, idx, total;
            public string title, footer;
        }
        bool Stopped(Job j) => j.o.signal.IsCancellationRequested || runs != j.mine;
        void Check(Job j) { if (Stopped(j)) throw new OperationCanceledException("Clip cancelled"); }

        /// The picture on show is the file's next frame.
        async Task Push(Job j)
        {
            Check(j);
            if (j.o.format == "vertical") page.Upright(j.title, j.footer);
            await j.film.Frame(j.idx++);
            j.o.progress?.Invoke((double)j.idx / j.total);
            if (j.o.background) await page.Breathe(true);
            else if (j.idx % 2 == 0) await page.Breathe(false);
            Check(j);
        }

        /// Draws one frame of footage and puts what it sounds like on the tape.
        async Task ClipFrame(Job j, Action draw)
        {
            if (tape == null) { draw(); return; }
            await tape.To((double)j.idx / j.o.fps);
            // Somebody pressed Watch meanwhile: the scene and the voices are his now.
            Check(j);
            tape.Run(() =>
            {
                draw();
                voices.Update(t, !FromRules.DarkAt(rec.events, t), Pace(t) == 1, false);
            });
            await tape.Settled();
        }
        /// The footage of a clip is over: people stop talking, and a last bang rings out under the card.
        void ClipQuiet()
        {
            tape?.Run(() => { voices.Stop(); sound.MusicStop(); sound.StopSpeech(); });
            tape?.Footage(false);
        }
        async Task<ClipResult> FinishClip(Job j)
        {
            object track = null;
            if (tape != null) try { track = await tape.Finish(); } catch (Exception) { /* A clip without sound is better than none. */ }
            var f = await j.film.Finish(track);
            return new ClipResult { blob = f.blob, ext = f.ext, seconds = (double)j.total / j.o.fps };
        }
        /// `mine`: nothing else has started playing since, so what is still sounding is the clip's.
        void DropTape(IClipTape own, bool mine)
        {
            own?.Cancel();
            if (own == null || tape != own) return;
            if (mine) ClipQuiet();
            tape = null;
        }

        /// The clip loop's step: footage moves on by `dt` at normal speed, with the sounds and flashes of its events.
        void ClipStep(double dt)
        {
            if (rec == null) return;
            var t1 = Math.Min(rec.duration, t + dt);
            ApplyUpTo(t1, true);
            var prev = t;
            t = t1;
            MoveRig(t, t - prev);
        }

        /// Where the video was before something was made out of it.
        struct Bookmark { public double t, phaseT; public string phase; public bool paused, active; }
        Bookmark Here() => new Bookmark { t = t, phase = phase, phaseT = phaseT, paused = paused, active = active };
        void BackTo(Bookmark s)
        {
            if (s.phase == "play") Seek(s.t);
            else { phase = s.phase; phaseT = s.phaseT; }
            paused = s.paused || s.phase == "play";
        }

        /// One frame of the footage as a picture, with the bars a tall clip has: what the player gets when the video itself
        /// could not be made.
        public async Task<object> MakeStill(double at, string format = "vertical")
        {
            if (rec == null || plan == null || review == null) throw new InvalidOperationException("No recording to picture.");
            var was = Here();
            clipMode = true;
            sound.SetSilenced(true);
            try
            {
                Seek(Math.Max(0, Math.Min(at, rec.duration)));
                Render(1.0 / ClipFps);
                var file = await page.Still(format, call.title, format == "vertical" ? FooterOf(review) : null);
                return file ?? throw new InvalidOperationException("The picture could not be saved.");
            }
            finally
            {
                clipMode = false;
                sound.SetSilenced(false);
                if (was.active) BackTo(was);
            }
        }

        async Task<IFilmWriter> Film(ClipOptions o) =>
            await page.Film(o.format, o.fps) ?? throw new InvalidOperationException("No video can be made here.");
        IClipTape Silence(Job j)
        {
            clipMode = true;
            sound.SetSilenced(true);
            Hush();
            sound.MusicStop();
            return tape = j.film.TakesSound ? sound.Tape((double)j.total / j.o.fps) : null;
        }
        async Task Footage(Job j, double start, int frames, Func<double> step)
        {
            Seek(start);
            if (tape != null)
            {
                await tape.To((double)j.idx / j.o.fps);
                tape.Footage(true);
            }
            for (var i = 0; i < frames; i++)
            {
                var first = i == 0;
                await ClipFrame(j, () =>
                {
                    if (!first) ClipStep(step());
                    Render(1.0 / j.o.fps);
                });
                await Push(j);
            }
            ClipQuiet();
        }

        /// Makes a file of a stretch of the footage, in call seconds: a title card, the footage at a steady rate with the
        /// bodycam's words and the captions, and the end card with the headline and grade. Frames go by their number, so how
        /// long one takes to draw never changes the result. Cancelled: OperationCanceledException.
        public async Task<ClipResult> MakeClip(double from, double to, ClipOptions o = null)
        {
            if (rec == null || plan == null || review == null) throw new InvalidOperationException("No recording to clip.");
            o = o ?? new ClipOptions();
            double fps = o.fps, start = Math.Max(0, Math.Min(from, rec.duration)), end = Math.Max(start + 1 / fps, Math.Min(to, rec.duration));
            var film = await Film(o);
            var was = Here();
            int nTitle = (int)Num.Round(ClipCards.TitleS * fps), nClip = Math.Max(1, (int)Num.Round((end - start) * fps)), nEnd = (int)Num.Round(ClipCards.EndS * fps);
            var blur = page.FaceBlur;
            var headline = rules.HeadlineFor(review);
            var endCard = new ClipEndInfo { headline = headline, grade = (string)review["grade"], score = (double)review["score"], outcome = (string)review["outcome"], faceBlur = blur };
            var j = new Job { o = o, film = film, mine = runs, total = nTitle + nClip + nEnd, title = call.title, footer = headline.headline };
            paused = false;
            var own = Silence(j);
            try
            {
                var clock = FromRules.CallClock(plan.clockJumps ?? new List<Plan.Jump>(), start, plan.clock);
                for (var i = 0; i < nTitle; i++)
                {
                    picture.TitleCard(new ClipCardInfo { title = call.title, caption = call.caption, clock = string.IsNullOrEmpty(clock) ? null : clock, at = start, faceBlur = blur }, i / fps);
                    await Push(j);
                }
                await Footage(j, start, nClip, () => 1 / fps);
                for (var i = 0; i < nEnd; i++)
                {
                    picture.EndCard(endCard, i / fps);
                    await Push(j);
                }
                return await FinishClip(j);
            }
            catch
            {
                film.Cancel();
                throw;
            }
            finally
            {
                DropTape(own, runs == j.mine);
                clipMode = false;
                sound.SetSilenced(false);
                if (was.active && runs == j.mine) BackTo(was);
            }
        }

        /// The shift's best moments as one file: each after a short card, then the awards card. Drawn off the clock like a
        /// clip. The video is left on the last call (only the shift report is up).
        public async Task<ClipResult> MakeReel(IReadOnlyList<ReelPart> parts, AwardsCardInfo awards, ClipOptions o = null)
        {
            if (parts.Count == 0) throw new InvalidOperationException("No calls to put in the reel.");
            o = o ?? new ClipOptions();
            double fps = o.fps;
            var film = await Film(o);
            int nCard = (int)Num.Round(FromRules.ReelCardS * fps), nAwards = (int)Num.Round(FromRules.ReelAwardsS * fps);
            var lens = parts.Select(p => Math.Max(1, (int)Num.Round(FromRules.BestSeconds(p.start, p.end, p.slow) * fps))).ToList();
            const string Us = "Paid Leave PD";
            var j = new Job { o = o, film = film, mine = runs, total = nAwards + lens.Sum(n => n + nCard), title = awards.title, footer = Us };
            var own = Silence(j);
            try
            {
                for (var k = 0; k < parts.Count; k++)
                {
                    var p = parts[k];
                    OpenPart(p, o.startCam);
                    j.mine = runs;
                    paused = false;
                    (j.title, j.footer) = (call.title, FooterOf(p.review));
                    for (var i = 0; i < nCard; i++)
                    {
                        picture.ReelCard(CardOf(parts, k), i / fps, FromRules.ReelCardS);
                        await Push(j);
                    }
                    await Footage(j, p.start, lens[k], () => Pace(t) / fps);
                }
                (j.title, j.footer) = (awards.title, Us);
                for (var i = 0; i < nAwards; i++)
                {
                    picture.AwardsCard(awards, i / fps, FromRules.ReelAwardsS);
                    await Push(j);
                }
                return await FinishClip(j);
            }
            catch
            {
                film.Cancel();
                throw;
            }
            finally
            {
                DropTape(own, runs == j.mine);
                clipMode = false;
                part = null;
                sound.SetSilenced(false);
                picture.Bullet(null);
                active = false;
            }
        }

        // ---- The best moments, as the shift ends ----

        /// Sets the scene for one of the best moments; the footage waits behind its card.
        void OpenPart(ReelPart p, int ownView)
        {
            Start(p.rec, p.review, p.cam ?? ownView, true);
            if (p.cam != null) autoCam = false;
            part = p;
        }
        ReelCardInfo CardOf(IReadOnlyList<ReelPart> parts, int k, bool skip = false) => new ReelCardInfo
        {
            n = k + 1, of = parts.Count, title = parts[k].title ?? call.title, grade = (string)parts[k].review["grade"], label = parts[k].label, skip = skip,
        };

        /// Your three best moments. `done` is called once, however it ends.
        public void PlayBest(IReadOnlyList<ReelPart> parts, int ownView, Action done)
        {
            if (parts.Count == 0) { done(); return; }
            Hush();
            showCam = ownView;
            show = new Show { parts = parts, done = done };
            Begin(show, 0);
            page.HideButtons();
        }
        /// One of them begins: its card first, and behind it the rest, so that the screen is not black for as long as that takes.
        void Begin(Show s, int k)
        {
            (s.k, s.el, s.seen, s.ready, s.open) = (k, 0, 0, false, !ReadyBehindCards);
            if (s.open) OpenPart(s.parts[k], showCam);
            active = true;
        }
        /// A key held over from the last call must not skip it.
        void SkipShow() { if (show != null && show.age > 0.8) EndShow(); }
        void EndShow()
        {
            var s = show;
            show = null;
            part = null;
            picture.Bullet(null);
            active = false;
            sound.MusicStop();
            Hush();
            scene.HideOfficer();
            s?.done();
        }
        /// The first picture of a moment takes long: everybody in it is made and handed to whoever draws. Done while its card is fully up, or
        /// the screen stays black for as long as it takes, as the card fades out just before. Off: as the old game does it.
        public bool ReadyBehindCards;
        /// Draws the card, and behind it, once, the footage it is about.
        void RenderCard(Show s)
        {
            var full = s.seen > 0 && ClipCards.ReelClear(s.seen, FromRules.ReelCardS) >= 1;
            if (!s.open)
            {
                // The footage of the last call may still be on its way.
                if (full && s.parts[s.k].Ready)
                {
                    OpenPart(s.parts[s.k], showCam);
                    (s.open, active) = (true, true);
                }
            }
            else if (ReadyBehindCards && !s.ready && full)
            {
                Seek(s.parts[s.k].start);
                (s.ready, paused) = (true, true);
                RenderFootage(0);
                paused = false;
            }
            s.seen = s.el;
            picture.ReelCard(CardOf(s.parts, s.k, true), s.el, FromRules.ReelCardS);
        }
        void TickShow(Show s, double dt)
        {
            var p = s.parts[s.k];
            s.age += dt;
            if (s.el < FromRules.ReelCardS)
            {
                // A picture that took long must not eat the card up.
                s.el += ReadyBehindCards ? Math.Min(dt, 0.05) : dt;
                // It stays up until everything behind it is there.
                if (ReadyBehindCards && !s.ready) s.el = Math.Min(s.el, FromRules.ReelCardS / 2);
                if (s.el >= FromRules.ReelCardS && !s.ready) Seek(p.start);
                return;
            }
            ClipStep(dt * Pace(t));
            voices.Update(t, !FromRules.DarkAt(p.rec.events, t), Pace(t) == 1, false);
            if (t < Math.Min(p.end, p.rec.duration) - 1e-6) return;
            Hush();
            if (s.k + 1 >= s.parts.Count) { EndShow(); return; }
            Begin(s, s.k + 1);
        }

        /// How much of the best moments there is to see now: the card comes and goes through black. For checks.
        public double Seen => show == null || show.el >= FromRules.ReelCardS ? 1 : ClipCards.ReelClear(show.el, FromRules.ReelCardS);
        /// The best moments are on: which one, of how many, whether its card is up, and how fast it plays right now.
        public (int k, int of, bool card, double speed)? Showing => show == null ? ((int, int, bool, double)?)null : (show.k, show.parts.Count, show.el < FromRules.ReelCardS, Pace(t));
    }

}
