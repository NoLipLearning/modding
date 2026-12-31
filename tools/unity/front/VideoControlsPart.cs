using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The buttons under the incident video (parts/videoControls.mjs).
static class VideoControlsPart
{
    sealed class Heard : IVideoActions
    {
        static void Say(string s) => PressPlay.Log.Add(s);
        public void TogglePlay() => Say("togglePlay");
        public void Back() => Say("back");
        public void Next() => Say("next");
        public void SeekFraction(double f) => Say("seekFraction " + Js.Str(f));
        public void SeekTo(double t) => Say("seekTo " + Js.Str(t));
        public void ToggleRecord() => Say("toggleRecord");
        public void Exit() => Say("exit");
        public void Again() => Say("again");
        public void Camera(string id) => Say("camera " + id);
        public void MarkIn() => Say("markIn");
        public void MarkOut() => Say("markOut");
        public void Share() => Say("share");
    }
    static double? Maybe(Json j) => j.IsNumber ? j.Number : (double?)null;
    public static string Run(string text)
    {
        VideoControlsUi ui = null;
        return PressPlay.Run(text, _ => ui = new VideoControlsUi(new Heard()), new Dictionary<string, Action<IReadOnlyList<Json>>>
        {
            ["timeline"] = a => ui.SetTimeline(a[0].Number, a[1].Items, a[2].Items),
            ["marks"] = a => ui.SetMarks(Maybe(a[0]), Maybe(a[1])),
            ["show"] = _ => ui.Show(),
            ["away"] = _ => ui.Hide(),
            ["update"] = a => ui.Update(new VideoUiState
            {
                Phase = a[0]["phase"].Text, T = a[0]["t"].Number, Duration = a[0]["duration"].Number, Paused = a[0]["paused"].IsTrue, Recording = a[0]["recording"].IsTrue,
                CanRecord = a[0]["canRecord"].IsTrue, Views = a[0]["views"].Items.Select(v => (v["id"].Text, v["label"].Text)).ToList(), View = a[0]["view"].Text,
            }),
        });
    }
}
