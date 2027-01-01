using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

namespace PaidLeave.Replay
{
    /// The buttons under the incident video, on the C# page: hands what the player does to the video, and what the video says to
    /// the buttons. Whoever is the video's `IVideoPage` passes its `ShowButtons`, `SetTimeline` and so on to this.
    public sealed class VideoBar : IVideoActions
    {
        /// The video is made after its page, so it comes in here before the first press.
        public VideoPlayer Player;
        readonly VideoControlsUi ui;
        public VideoBar() => ui = new VideoControlsUi(this);

        public void Show() => ui.Show();
        public void Hide() => ui.Hide();
        /// Where the buttons begin, on the 1280x720 page: the words of the video stay above it. The page is the whole window, the
        /// picture 16 to 9 in the middle of it.
        public double Top
        {
            get
            {
                var r = ui.Place;
                if (r.H <= 0) return Draw.H;
                var dots = Math.Min(Css.View.W / Draw.W, Css.View.H / Draw.H);
                return dots > 0 ? Math.Min(Draw.H, (r.Y - (Css.View.H - Draw.H * dots) / 2) / dots) : Draw.H;
            }
        }
        public void SetMarks(double? from, double? to) => ui.SetMarks(from, to);
        public void SetTimeline(Plan plan) => ui.SetTimeline(plan.duration, Of(plan, "markers"), Of(plan, "chapters"));
        static IReadOnlyList<PaidLeave.Front.Json> Of(Plan plan, string what) =>
            plan.Other(what) is { } all ? PaidLeave.Front.Json.Parse(all.ToString()).Items : new List<PaidLeave.Front.Json>();
        public void Update(VideoButtons s) => ui.Update(new VideoUiState
        {
            Phase = s.phase, T = s.t, Duration = s.duration, Paused = s.paused, Recording = s.recording, CanRecord = s.canRecord,
            Views = s.views.Select(v => (v.id, v.label)).ToList(), View = s.view,
        });

        void IVideoActions.TogglePlay() => Player.TogglePlay();
        void IVideoActions.Back() => Player.Back();
        void IVideoActions.Next() => Player.Next();
        void IVideoActions.SeekFraction(double f) => Player.SeekFraction(f);
        void IVideoActions.SeekTo(double t) => Player.Seek(t);
        void IVideoActions.ToggleRecord() => Player.ToggleRecord();
        void IVideoActions.Exit() => Player.Exit();
        void IVideoActions.Again() => Player.Again();
        void IVideoActions.Camera(string id) => Player.SetView(id);
        void IVideoActions.MarkIn() => Player.MarkIn();
        void IVideoActions.MarkOut() => Player.MarkOut();
        void IVideoActions.Share() => Player.ShareMarked();
    }
}
