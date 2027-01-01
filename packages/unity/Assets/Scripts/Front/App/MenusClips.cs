using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Core;

namespace PaidLeave.Front
{
    using FilmFile = PaidLeave.Core.FilmFile;
    /// Share clip and the shift's reel: made out of sight, then kept with the player's downloads.
    public sealed partial class Menus
    {
        const string NotSaved = "The file could not be saved to your Downloads.";

        /// The best-moment clip that is made behind the review while the player reads it, so Share clip can hand it over at once.
        sealed class Prep
        {
            public string Key;
            public ClipJob Job;
            public Later<(FilmFile film, string why)> Done;
            public Action<double> OnProgress;
        }
        ClipUi clipPanel;
        ClipJob clipRun;
        Prep prep;
        int prepTimer;
        /// One clip is kept at a time.
        (string key, FilmFile film)? clipReady;

        partial void BindClips() => clipPanel = new ClipUi();

        /// The stretch of the call a clip shows: the marked range, or the best moment.
        static (double start, double end) ClipRange(Json call, (double start, double end)? range)
        {
            var (start, end) = range ?? (call["best"]["start"].Number, call["best"]["end"].Number);
            if (end - start < 2) end = Math.Min(call["recording"]["duration"].Number, start + 8);
            if (end - start > 30) end = start + 30;
            return (start, end);
        }
        static string ClipKey(Json rec, (double start, double end) r, string format) =>
            $"{rec["incidentId"].Say()}:{rec["seed"].Say()}:{rec["duration"].Say()}:{Js.Str(r.start)}:{Js.Str(r.end)}:{format}";
        Later<(FilmFile film, string why)> Making(ClipJob job, Action<ClipJob> start) => new Later<(FilmFile, string)>(give =>
        {
            job.Then = (film, why) => give((film, why));
            start(job);
        });

        partial void StopPrep()
        {
            Clock.Clear(prepTimer);
            prepTimer = 0;
            prep?.Job.Cancel();
            prep = null;
            makingClip = false;
        }
        /// Call when a call's review comes up. Off under `?test`.
        partial void SchedulePrep()
        {
            StopPrep();
            if (AddressUi.Has("test")) return;
            prepTimer = Clock.SetTimeout(() =>
            {
                prepTimer = 0;
                PrepClip();
            }, 1200);
        }
        void PrepClip()
        {
            if (prep != null || clipRun != null || Mode != "review" || lastShift != null || lastCall == null || lastReview == null) return;
            if (d.Videos.CannotClip() != null) return;
            var rec = lastCall["recording"];
            var format = ClipFormatUi.Now;
            var range = ClipRange(lastCall, null);
            var key = ClipKey(rec, range, format);
            if (clipReady?.key == key) return;
            d.Videos.Start(rec, lastReview, Officer, true);
            var me = new Prep { Key = key, Job = new ClipJob() };
            prep = me;
            makingClip = true;
            me.Job.Progress = p => me.OnProgress?.Invoke(p);
            me.Done = Making(me.Job, job => d.Videos.MakeClip(range.start, range.end, format, true, job));
            me.Done.Then(made =>
            {
                if (prep != me) return;
                prep = null;
                makingClip = false;
                if (made.film == null) return;
                clipReady = (key, made.film);
                // The best moment loops under the news card while the player reads.
                if (Mode == "review") ReviewUi.ShowAutoReplay(made.film.Path);
            });
        }

        partial void ShareClip((double start, double end)? marked)
        {
            if (clipRun != null || Mode != "review" && Mode != "video" || lastCall == null || lastReview == null) return;
            var (from, review, rec) = (Mode, lastReview, lastCall["recording"]);
            void Back()
            {
                clipPanel.Hide();
                clipRun = null;
                if (from == "review")
                {
                    Reading();
                    ReviewUi.Reveal();
                }
                else
                {
                    Mode = "video";
                    d.Videos.Buttons(true);
                }
            }
            var bad = d.Videos.CannotClip();
            Mode = "clip";
            if (from == "review") ReviewUi.Hide();
            else d.Videos.Buttons(false);
            if (bad != null)
            {
                clipPanel.Done(bad, false, Back);
                return;
            }
            var range = ClipRange(lastCall, marked);
            var format = ClipFormatUi.Now;
            var key = ClipKey(rec, range, format);
            void Copy() => ClipUi.CopyText(HeadlineText(review), _ => { });

            void Made(FilmFile film)
            {
                clipReady = (key, film);
                var name = $"paid-leave-pd-{rec["incidentId"].Text}-{(format == "vertical" ? "vertical" : "clip")}.{film.Ext}";
                var ok = Download(film, name);
                clipPanel.Done(ok ? $"Saved {name} ({Js.Fixed(film.Seconds, 0)} s, {Mb(film)} MB). Post it anywhere." : NotSaved, ok, Back,
                    new ClipUi.More { Copy = Copy, Share = d.Videos.ShareSheet(film, name, review["headline"]["headline"].Text) });
                clipRun = null;
            }
            void Failed(string why)
            {
                clipRun = null;
                // Say so plainly, and offer the moment as a picture instead.
                clipPanel.Done($"The video clip could not be made on this device ({why}).", false, Back, new ClipUi.More
                {
                    Still = () => new Later<(FilmFile film, string why)>(give => d.Videos.MakeStill((range.start + range.end) / 2, format, (f, no) => give((f, no)))).Then(png =>
                    {
                        if (png.film == null)
                        {
                            clipPanel.Done("The picture did not work either: " + png.why, false, Back);
                            return;
                        }
                        var pic = $"paid-leave-pd-{rec["incidentId"].Text}.png";
                        var ok = Download(png.film, pic);
                        clipPanel.Done(ok ? $"Saved {pic}: the moment as a picture, headline included." : NotSaved, ok, Back,
                            new ClipUi.More { Copy = Copy, Title = ok ? "Picture saved" : "No picture" });
                    }),
                });
            }

            // Already made, or being made, behind the review: use that one.
            var ready = clipReady?.key == key ? clipReady.Value.film : null;
            var making = ready == null && prep?.Key == key ? prep : null;
            if (making == null) StopPrep();
            if (from == "review" && ready == null && making == null) d.Videos.Start(rec, review, Officer, true);
            var job = clipRun = making?.Job ?? new ClipJob();
            if (ready != null)
            {
                Made(ready);
                return;
            }
            clipPanel.Progress(0, job.Cancel);
            Later<(FilmFile film, string why)> done;
            if (making != null)
            {
                making.OnProgress = p => clipPanel.Progress(p, job.Cancel);
                done = making.Done;
            }
            else
            {
                job.Progress = p => clipPanel.Progress(p, job.Cancel);
                done = Making(job, j => d.Videos.MakeClip(range.start, range.end, format, false, j));
            }
            done.Then(made => Ended(made, Made, Failed, Back));
        }
        /// A film; or why not; or, when it was called off, neither.
        static void Ended((FilmFile film, string why) made, Action<FilmFile> yes, Action<string> no, Action off)
        {
            if (made.film != null) yes(made.film);
            else if (made.why != null) no(made.why);
            else off();
        }

        /// The shift's best moments, then the awards card, as one file.
        partial void ShareReel()
        {
            var shift = lastShift;
            if (clipRun != null || Mode != "review" || shift == null) return;
            var filmed = shift["calls"].Items.Count(c => c["recording"].Yes());
            if (filmed == 0) return;
            void Back()
            {
                clipPanel.Hide();
                clipRun = null;
                Reading();
                ReviewUi.Reveal();
            }
            StopPrep();
            Mode = "clip";
            ReviewUi.Hide();
            if (d.Videos.CannotClip() is { } bad)
            {
                clipPanel.Done(bad, false, Back);
                return;
            }
            var parts = BestParts(shift);
            var awards = shift["awards"];
            var card = Json.Object(("title", $"{filmed} call{(filmed == 1 ? "" : "s")} · Paid Leave PD"), ("awards", awards),
                ("lines", Texts(awards.Each().Count > 0 ? Array.Empty<string>() : parts.Select(p => $"{TitleOf(p["rec"]["incidentId"].Text)}: {p["review"]["grade"].Text}"))), ("faceBlur", Settings.FaceBlur));
            var format = ClipFormatUi.Now;
            var job = clipRun = new ClipJob();
            clipPanel.Progress(0, job.Cancel);
            job.Progress = p => clipPanel.Progress(p, job.Cancel);
            Making(job, j => d.Videos.MakeReel(parts, card, format, Officer, j)).Then(made => Ended(made, film =>
            {
                var name = $"paid-leave-pd-shift-{(format == "vertical" ? "vertical" : "reel")}.{film.Ext}";
                var ok = Download(film, name);
                clipPanel.Done(ok ? $"Saved {name} ({Js.Fixed(film.Seconds, 0)} s, {Mb(film)} MB): your {parts.Count} best moment{(parts.Count == 1 ? "" : "s")}." : NotSaved, ok, Back,
                    new ClipUi.More { Share = d.Videos.ShareSheet(film, name, "My shift at the Paid Leave PD") });
                clipRun = null;
            }, why =>
            {
                clipRun = null;
                clipPanel.Done($"The shift reel could not be made on this device ({why}).", false, Back);
            }, Back));
        }
    }
}
