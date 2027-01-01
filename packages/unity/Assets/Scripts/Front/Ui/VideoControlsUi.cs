using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    public interface IVideoActions
    {
        void TogglePlay();
        void Back();
        void Next();
        void SeekFraction(double f);
        /// Jump to a time in the footage (timeline markers and chapters).
        void SeekTo(double t);
        void ToggleRecord();
        void Exit();
        void Again();
        /// Switch the camera: a co-op officer's bodycam ("0", "1"...) or, in single player, "auto" / "body" / "dash".
        void Camera(string id);
        /// Mark the clip's start and end at the current time, and share the marked range as a clip.
        void MarkIn();
        void MarkOut();
        void Share();
    }
    public sealed class VideoUiState
    {
        /// intro, dispatch, play or outro
        public string Phase = "intro";
        public double T, Duration;
        public bool Paused, Recording, CanRecord;
        /// The camera picker's choices (fewer than two: no picker).
        public IReadOnlyList<(string id, string label)> Views = Array.Empty<(string, string)>();
        public string View = "";
    }

    /// Clickable controls under the incident video (keys are shortcuts, never the only way). Markers are `{ t, kind, label }`,
    /// chapters `{ name, t }`, as packages/director gives them.
    public sealed class VideoControlsUi
    {
        public static readonly IReadOnlyDictionary<string, string> KindColor = new Dictionary<string, string>
        {
            ["command"] = "#6fb7ff", ["reveal"] = "#ffd34d", ["shot"] = "#ff3b30", ["force"] = "#ff8f2e", ["aid"] = "#5fbf7a", ["camOff"] = "#b48cff",
        };
        public static readonly IReadOnlyDictionary<string, string> KindName = new Dictionary<string, string>
        {
            ["command"] = "Command", ["reveal"] = "Reveal", ["shot"] = "Shot", ["force"] = "Use of force", ["aid"] = "Aid", ["camOff"] = "Camera off",
        };

        readonly IVideoActions a;
        readonly El root, play, back, next, scrub, range, wrap, ticks, tip, chaptersEl, time, record, markIn, markOut, share, exit, again, toReview, camSel;
        IReadOnlyList<Json> chapters = Array.Empty<Json>();
        List<El> chapterBtns = new List<El>();
        double duration = 1;
        bool dragging;
        string lastPhase = "", lastCams = "";
        int lastChapter = -1;

        static El Btn(string label, Action onClick, string cls = "")
        {
            var b = Doc.Create("button");
            b.Type = "button";
            b.TextContent = label;
            if (cls != "") b.ClassName = cls;
            b.On("click", onClick);
            return b;
        }
        public VideoControlsUi(IVideoActions actions)
        {
            a = actions;
            root = Doc.ById("videoUi");
            play = Btn("Pause", a.TogglePlay);
            back = Btn("Back 5s", a.Back);
            next = Btn("Next highlight", a.Next);
            scrub = Doc.Create("input");
            scrub.Type = "range";
            scrub.Id = "videoScrub";
            scrub.Min = "0";
            scrub.Max = "1000";
            scrub.Value = "0";
            scrub.SetAttribute("aria-label", "Video position");
            scrub.On("pointerdown", () => dragging = true);
            scrub.On("pointerup", () => dragging = false);
            scrub.On("input", () => a.SeekFraction(Js.Num(scrub.Value) / 1000));
            range = Doc.El("div", "clipRange");
            range.Hidden = true;
            wrap = Doc.El("div", "scrubWrap");
            ticks = Doc.El("div", "ticks");
            tip = Doc.El("div", "tickTip");
            tip.Hidden = true;
            wrap.Append(scrub, ticks, range, tip);
            chaptersEl = Doc.El("div", "chapters");
            chaptersEl.SetAttribute("aria-label", "Chapters");
            time = Doc.El("span", "time");
            record = Btn("Record video", a.ToggleRecord);
            markIn = Btn("Mark in", a.MarkIn);
            markOut = Btn("Mark out", a.MarkOut);
            share = Btn("Share clip", a.Share);
            share.Id = "clipRangeBtn";
            exit = Btn("Exit", a.Exit);
            again = Btn("Watch again", a.Again);
            toReview = Btn("Back to review", a.Exit, "primary");
            camSel = Doc.Create("select");
            camSel.Id = "bodycamSel";
            camSel.SetAttribute("aria-label", "Camera angle");
            camSel.On("change", () => a.Camera(camSel.Value));
        }

        string Along(double t) => $"calc(8px + (100% - 16px) * {Js.Str(Math.Min(1, Math.Max(0, t / duration)))})";
        static string Of(IReadOnlyDictionary<string, string> all, string kind) => all.TryGetValue(kind, out var v) ? v : "undefined";

        /// Draws the colored event ticks on the scrub bar and the chapter buttons.
        public void SetTimeline(double total, IReadOnlyList<Json> markers, IReadOnlyList<Json> chs)
        {
            duration = Math.Max(total, 0.001);
            chapters = chs;
            ticks.ReplaceChildren(markers.Select(m =>
            {
                var (t, kind) = (m["t"].Number, m["kind"].Text);
                var b = Doc.Create("button");
                b.Type = "button";
                b.ClassName = "tick " + kind;
                b.Style["left"] = Along(t);
                b.Style["background"] = Of(KindColor, kind);
                var text = $"{Doc.Mmss(t)} {Of(KindName, kind)}: {m["label"].Say()}";
                b.SetAttribute("aria-label", text);
                void Show()
                {
                    tip.TextContent = text;
                    tip.Style["left"] = Along(t);
                    tip.Hidden = false;
                }
                b.On("mouseenter", Show);
                b.On("focus", Show);
                b.On("mouseleave", () => tip.Hidden = true);
                b.On("blur", () => tip.Hidden = true);
                b.On("click", () => a.SeekTo(Math.Max(0, t - 0.8)));
                return (Node)b;
            }).ToArray());
            chapterBtns = chs.Select(c => Btn(c["name"].Text, () => a.SeekTo(c["t"].Number), "chapter")).ToList();
            chaptersEl.ReplaceChildren(chapterBtns.ToArray<Node>());
            lastChapter = -1;
        }
        /// Shows the marked clip range on the scrub bar and in the buttons.
        public void SetMarks(double? from, double? to)
        {
            markIn.TextContent = from is { } f ? "In " + Doc.Mmss(f) : "Mark in";
            markOut.TextContent = to is { } t ? "Out " + Doc.Mmss(t) : "Mark out";
            var x = from ?? to ?? 0;
            var y = to ?? from ?? 0;
            range.Hidden = from == null && to == null;
            range.Style["left"] = Along(Math.Min(x, y));
            range.Style["width"] = from != null && to != null ? $"calc({Along(Math.Abs(y - x))} - 8px)" : "3px";
        }
        public void Show() => root.Hidden = false;
        /// Where the buttons are on the page; nothing wide or high while they are hidden.
        public Place Place => root.GetBoundingClientRect();
        public void Hide()
        {
            root.Hidden = true;
            lastPhase = "";
        }
        public void Update(VideoUiState s)
        {
            var cams = string.Join("|", s.Views.Select(v => $"{v.id}:{v.label}"));
            if (s.Phase != lastPhase || cams != lastCams)
            {
                (lastPhase, lastCams) = (s.Phase, cams);
                camSel.ReplaceChildren(s.Views.Select(v => (Node)Doc.Option(v.label, v.id)).ToArray());
                if (s.Phase == "outro") root.ReplaceChildren(again, toReview);
                else
                {
                    var all = new List<Node>();
                    if (chapters.Count > 1) all.Add(chaptersEl);
                    all.AddRange(new Node[] { play, back, next, wrap, time, markIn, markOut, share });
                    if (s.Views.Count > 1) all.Add(camSel);
                    if (s.CanRecord) all.Add(record);
                    all.Add(exit);
                    root.ReplaceChildren(all.ToArray());
                }
            }
            if (Doc.ActiveElement != camSel) camSel.Value = s.View;
            var ci = ChapterAt(chapters, s.Phase == "play" ? s.T : 0);
            if (ci != lastChapter)
            {
                lastChapter = ci;
                for (var i = 0; i < chapterBtns.Count; i++) chapterBtns[i].ClassList.Toggle("current", i == ci);
            }
            play.TextContent = s.Paused ? "Play" : "Pause";
            record.TextContent = s.Recording ? "Stop recording" : "Record video";
            if (!dragging && Doc.ActiveElement != scrub) scrub.Value = Js.Str(Js.Round(s.T / Math.Max(s.Duration, 0.001) * 1000));
            time.TextContent = $"{Doc.Mmss(s.T)} / {Doc.Mmss(s.Duration)}";
        }
        /// packages/director timeline.ts `chapterAt`: the chapter playing at this time.
        public static int ChapterAt(IReadOnlyList<Json> chapters, double t)
        {
            var k = 0;
            for (var i = 0; i < chapters.Count; i++) if (chapters[i]["t"].Number <= t) k = i;
            return k;
        }
    }
}
