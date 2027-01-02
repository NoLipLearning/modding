using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// The day on every camera's stamp: the one the call's own story gives ("On November 28th, ..."), which the incident video reads out.
    public static class CamDay
    {
        static readonly Regex Said = new Regex(@"\b(January|February|March|April|May|June|July|August|September|October|November|December) ([0-9]{1,2})(st|nd|rd|th)\b");
        static readonly string[] Months = { "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December" };
        static string last;
        static int month = 11, day = 25;
        public static string Text => On(0);
        /// The day `s` seconds after the first midnight: a night that goes past twelve has the next day's date.
        public static string On(double s) => Day(s).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        public static string Slashes(double s) => Day(s).ToString("MM\\/dd\\/yyyy", CultureInfo.InvariantCulture);
        static DateTime Day(double s) => new DateTime(2026, month, day).AddDays(Math.Max(0, Math.Floor(s / 86400)));
        /// `intro`: what the call's video opens with. Without a day in it, it is November 25th.
        public static void Of(string intro)
        {
            if (ReferenceEquals(intro, last)) return;
            last = intro;
            var m = Said.Match(intro ?? "");
            (month, day) = m.Success ? (System.Array.IndexOf(Months, m.Groups[1].Value) + 1, int.Parse(m.Groups[2].Value)) : (11, 25);
        }
    }

    /// `From` and `Spoken` are set for a line the game timed: when its voice started and when it stops. Such a caption comes up
    /// phrase by phrase with the voice, and dims once the voice is done.
    public sealed class Caption
    {
        public string Who, Text;
        public double Until;
        public double? From, Spoken;
        public Caption(string who, string text, double until, double? from = null, double? spoken = null) =>
            (Who, Text, Until, From, Spoken) = (who, text, until, from, spoken);
    }

    /// What every part of the display is drawn with, the camera's stamps and the captions (packages/client/src/hud/draw.ts).
    public static class Draw
    {
        /// The display is this big, whatever the window is.
        public const double W = 1280, H = 720;
        public const string Display = "\"Barlow Condensed\",Arial,sans-serif";
        public const string Mono = "\"IBM Plex Mono\",monospace";

        public static void Txt(Pen pen, string s, double x, double y, double size, string color, string align = "left", string font = Mono, string weight = "600")
        {
            size = Scale.Fs(size);
            pen.Font = $"{weight} {Js.Str(size)}px {font}";
            pen.TextAlign = align;
            pen.LineWidth = Math.Max(2, size / 6);
            pen.StrokeStyle = "rgba(0,0,0,.85)";
            pen.StrokeText(s, x, y);
            pen.FillStyle = color;
            pen.FillText(s, x, y);
        }

        static double stampAt = 1;
        /// How big the camera stamp was drawn last: what sits under it keeps clear of its last line (REC).
        public static double StampScale() => stampAt;

        static readonly Regex Hours = new Regex(@"^([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}(?:\.[0-9]+)?))?\z");
        const double BaseClock = 2 * 3600 + 14 * 60 + 7;
        static double ClockBase(string clock)
        {
            var m = Hours.Match(clock ?? "");
            return m.Success ? Js.Num(m.Groups[1].Value) * 3600 + Js.Num(m.Groups[2].Value) * 60 + Js.Num(m.Groups[3].Value) : BaseClock;
        }
        static string Pad(double n) => Js.Str(n).PadLeft(2, '0');
        /// The time on a camera's stamp (packages/director/src/narration.ts `clockStr`): the call's own clock and `t` seconds.
        static (string h, string m, string s) Time(double t, string clock)
        {
            var s = Math.Floor(ClockBase(clock) + t);
            return (Pad(Math.Floor(s / 3600) % 24), Pad(Math.Floor(s / 60) % 60), Pad(s % 60));
        }
        public static string ClockStr(double t, bool full = false, string clock = null)
        {
            var (h, m, s) = Time(t, clock);
            return full ? $"{CamDay.On(ClockBase(clock) + t)} T{h}:{m}:{s}Z" : $"{(h[0] == '0' ? h.Substring(1) : h)}:{m}:{s}";
        }
        static string DayAndTime(double t, string clock)
        {
            var (h, m, s) = Time(t, clock);
            return $"{CamDay.Slashes(ClockBase(clock) + t)}  {h}:{m}:{s}";
        }

        static bool Blinks(double t) => Math.Floor(t * 1.4) % 2 == 0;

        /// The camera's stamp: time, the made-up camera's number, the unit (on a co-op call, the officer's name).
        public static void DrawBodycamOverlay(Pen pen, double t, string clock = null, string unit = null, bool rec = true)
        {
            stampAt = Scale.TextScale();
            Txt(pen, ClockStr(t, true, clock), W - 34, 46, 22, "#f4f4f4", "right", Display, "700");
            Txt(pen, "CI-CAM X1  ·  SN 0412-HC", W - 34, 72, 15, "#e8e8e8", "right", Display);
            Txt(pen, unit ?? "UNIT 12", W - 34, 94, 15, "#e8e8e8", "right", Display);
            // The recording light blinks until the camera is switched off.
            if (rec && Blinks(t)) Txt(pen, "● REC", W - 34, 118, 16, "#ff4a40", "right", Display, "700");
        }

        /// The small picture a dashcam's is made of.
        public static Sheet Low { get; private set; }
        /// Dashcam look: the picture once more at low resolution, with faint lines.
        public static void LowRes(Pen pen)
        {
            const double lw = 480, lh = 270;
            Low ??= new Sheet { Width = lw, Height = lh };
            Low.Pen.DrawImage(pen.Sheet, 0, 0, pen.Sheet.Width, pen.Sheet.Height, 0, 0, lw, lh);
            pen.Save();
            pen.Filter = "grayscale(0.55) contrast(0.9)";
            pen.DrawImage(Low, 0, 0, lw, lh, 0, 0, W, H);
            pen.Restore();
            pen.FillStyle = "rgba(0,0,0,.14)";
            for (var y = 0; y < H; y += 4) pen.FillRect(0, y, W, 1);
        }

        /// A dashcam's own date, time and unit, unlike the bodycam's.
        public static void DrawDashcamOverlay(Pen pen, double t, string clock = null, string unit = null)
        {
            Txt(pen, DayAndTime(t, clock), W - 34, 46, 20, "#ffffff", "right", Mono, "700");
            Txt(pen, $"DASHCAM {unit ?? "UNIT 12"}", W - 34, 72, 15, "#ffffff", "right", Mono, "700");
            Txt(pen, "FRONT · 0 MPH", W - 34, 94, 13, "#d8d8d8", "right");
            if (Blinks(t)) Txt(pen, "● REC", W - 34, 146, 16, "#ff4a40", "right", Mono, "700");
        }

        /// The K9's bodycam: the officers' stamp, with his unit and name.
        public static void DrawDogcamOverlay(Pen pen, double t, string clock = null) => DrawBodycamOverlay(pen, t, clock, "K9 UNIT 9  /  SGT. BISCUIT");

        /// A shop's security camera: the camera's number and the shop's name.
        public static void DrawSecurityOverlay(Pen pen, double t, string clock, string tag)
        {
            Txt(pen, $"CAM 02  {tag}", W - 34, 46, 18, "#ffffff", "right", Mono, "700");
            Txt(pen, DayAndTime(t, clock), W - 34, 70, 16, "#e0e0e0", "right");
            Txt(pen, "SECURITY · NO AUDIO", W - 34, 92, 13, "#d0d0d0", "right");
        }

        /// One or two pictures of garbage as the camera cuts out.
        public static void DrawStatic(Pen pen)
        {
            pen.FillStyle = "#050505";
            pen.FillRect(0, 0, W, H);
            for (double y = 0; y < H;)
            {
                var h = 4 + Clock.Random() * 26;
                var g = Js.Str(Math.Floor(40 + Clock.Random() * 190));
                pen.FillStyle = $"rgba({g},{g},{g},{Js.Str(0.25 + Clock.Random() * 0.6)})";
                pen.FillRect(Clock.Random() * 60 - 30, y, W, h * 0.6);
                y += h;
            }
        }

        /// The bodycam is dark in the middle of a call: only the voices. Either the officer switched it off, or the call skips ahead
        /// and `later` says to when and where ("10:02 AM, Quarry Road").
        public static void DrawCameraOff(Pen pen, string later = null)
        {
            pen.FillStyle = "#050505";
            pen.FillRect(0, 0, W, H);
            if (!string.IsNullOrEmpty(later))
            {
                var all = later.Split(new[] { ", " }, StringSplitOptions.None);
                Txt(pen, all[0], W / 2, H / 2 - 4, 54, "#ffffff", "center");
                Txt(pen, string.Join(", ", all.Skip(1)), W / 2, H / 2 + 34, 24, "rgba(255,255,255,0.7)", "center");
                return;
            }
            Txt(pen, "NO VIDEO", W / 2, H / 2 - 8, 26, "rgba(255,255,255,0.55)", "center");
            Txt(pen, "Camera switched off by the officer", W / 2, H / 2 + 20, 15, "rgba(255,255,255,0.35)", "center");
        }

        public static List<string> WrapLines(Pen pen, string s, double maxW, double size)
        {
            pen.Font = $"600 {Js.Str(size)}px \"Barlow\",sans-serif";
            var lines = new List<string>();
            var cur = "";
            foreach (var word in s.Split(' '))
            {
                var t = cur != "" ? $"{cur} {word}" : word;
                if (pen.MeasureText(t) > maxW && cur != "")
                {
                    lines.Add(cur);
                    cur = word;
                }
                else cur = t;
            }
            if (cur != "") lines.Add(cur);
            return lines;
        }

        static readonly Dictionary<string, string> CaptionColor = new Dictionary<string, string>
        {
            ["DRIVER"] = "#ffe08a", ["SUSPECT"] = "#ffe08a", ["DISPATCH"] = "#9fd0ff", ["YOU"] = "#ffffff", ["NOTICE"] = "#ffd34d", ["SGT. DOZER"] = "#ffd34d",
        };
        /// Bystanders and anyone else named in a caption.
        const string OtherColor = "#c9ecc0";

        /// Whose name a caption gets.
        public static string SpeakerName(string who, string civName = null, string suspect = "Driver") => who switch
        {
            "civilian" => (civName ?? "BYSTANDER").ToUpperInvariant(),
            "medic" => "MEDIC",
            "driver" => suspect.ToUpperInvariant(),
            "dispatch" => "DISPATCH",
            _ => "YOU",
        };

        /// The widest the controls list gets: big text stops growing just short of the crosshair.
        public const double HelpW = 600;

        public sealed class Strip { public double Left, Right, Bottom; }
        static Strip strip;
        static Box panel;
        /// Where the captions were drawn last (null: none up).
        public static Box CaptionPanel() => panel;
        /// Where the radio strip was drawn last (null: none up), so what shares the top of the screen can move clear.
        public static Strip RadioStrip() => strip;
        /// The script's own display draws the strip, and it ends here; null: none is up. Only `Bottom` is known then.
        public static void StripIs(double? bottom) => strip = bottom is { } b ? new Strip { Left = 0, Right = W, Bottom = b } : null;

        /// How to use an open wheel: under it, or above it when tall captions reach that far up and the radio leaves room there.
        /// With neither free it stays away, rather than print over words.
        public static void WheelTip(Pen pen, string text, double radius, double capTop)
        {
            var under = H / 2 + radius + 14 + Scale.Fs(16);
            var over = H / 2 - radius - 16;
            if (under + 6 < capTop) Txt(pen, text, W / 2, under, 16, "#e8e8e8", "center");
            else if (strip == null || strip.Bottom + Scale.Fs(16) < over) Txt(pen, text, W / 2, over, 16, "#e8e8e8", "center");
        }

        /// At most this many people's lines at once (the newest).
        const int MaxCaptions = 3;

        struct Row { public string name, text, color; public double alpha, width; }

        /// Subtitles along the bottom, like a film. Gives the top of their panel, so that other parts can sit above it.
        /// `radioTop`: dispatch has a strip of its own at the top (live play); `skipKey`: the key that skips it, shown there.
        public static double DrawCaptions(Pen pen, IReadOnlyList<Caption> list, double now, double bottom = H - 40, double px = 22, bool radioTop = false, string skipKey = null, double right = W)
        {
            var live = list.Where(c => c.Until > now).ToList();
            (strip, panel) = (null, null);
            if (radioTop) DrawRadio(pen, live.LastOrDefault(c => c.Who == "DISPATCH"), px, skipKey);
            var active = radioTop ? live.Where(c => c.Who != "DISPATCH").ToList() : live;
            active = active.Skip(Math.Max(0, active.Count - MaxCaptions)).ToList();
            if (active.Count == 0) return bottom;
            var gap = Js.Round(px * 0.38);
            var lineH = px + gap;
            // As wide as `right` leaves it, both sides alike, but never so narrow that it becomes a column.
            var maxW = Math.Min(Math.Min(820, W * 0.62), Math.Max(400, (right - 12 - W / 2) * 2 - px * 1.4));
            var size = Js.Str(px);
            string bold = $"700 {size}px \"Barlow\",sans-serif", thin = $"500 {size}px \"Barlow\",sans-serif";
            pen.Font = $"600 {size}px \"Barlow\",sans-serif";
            // Each caption as wrapped rows; the name only on its first row.
            var rows = new List<Row>();
            for (var i = 0; i < active.Count; i++)
            {
                var c = active[i];
                var name = $"{c.Who}: ";
                var timed = c.From.HasValue && c.Spoken.HasValue;
                var text = timed ? CaptionTime.CaptionShown(c.Text, now - c.From.Value, c.Spoken.Value - c.From.Value) : c.Text;
                var lines = WrapLines(pen, name + text, maxW, px);
                // Bright while it is being said; what was said before stays a moment, dimmed.
                var alpha = timed ? CaptionTime.CaptionLive(c.Spoken.Value, now) ? 1 : 0.6 : i == active.Count - 1 ? 1 : 0.72;
                var color = CaptionColor.TryGetValue(c.Who, out var own) ? own : OtherColor;
                for (var j = 0; j < lines.Count; j++)
                    rows.Add(new Row { name = j == 0 ? name : "", text = j == 0 ? lines[j].Substring(Math.Min(name.Length, lines[j].Length)) : lines[j], color = color, alpha = alpha });
            }
            double widest = double.NegativeInfinity;
            for (var i = 0; i < rows.Count; i++)
            {
                var r = rows[i];
                pen.Font = bold;
                r.width = pen.MeasureText(r.name);
                pen.Font = thin;
                r.width += pen.MeasureText(r.text);
                rows[i] = r;
                widest = Math.Max(widest, r.width);
            }
            var panelW = widest + px * 1.4;
            var top = bottom - rows.Count * lineH - gap;
            panel = new Box(W / 2 - panelW / 2, top, W / 2 + panelW / 2, bottom + gap);
            pen.FillStyle = "rgba(0,0,0,.5)";
            pen.BeginPath();
            pen.RoundRect(W / 2 - panelW / 2, top, panelW, bottom - top + gap, px * 0.4);
            pen.Fill();
            pen.TextAlign = "left";
            for (var i = 0; i < rows.Count; i++)
            {
                var r = rows[i];
                var y = top + gap + (i + 1) * lineH - gap * 1.2;
                var x = W / 2 - r.width / 2;
                pen.GlobalAlpha = r.alpha;
                if (r.name != "")
                {
                    pen.Font = bold;
                    pen.FillStyle = r.color;
                    pen.FillText(r.name, x, y);
                    x += pen.MeasureText(r.name);
                }
                pen.Font = thin;
                pen.FillStyle = "#f4f4f0";
                pen.FillText(r.text, x, y);
            }
            pen.GlobalAlpha = 1;
            return top;
        }

        /// The latest dispatch line, top centre, as shoulder-radio traffic.
        public static void DrawRadio(Pen pen, Caption c, double px, string skipKey = null)
        {
            if (c == null) return;
            var size = Js.Round(px * 0.8);
            var lines = WrapLines(pen, c.Text, Math.Min(620, W * 0.48), size);
            var lineH = size + Js.Round(size * 0.4);
            var body = $"500 {Js.Str(size)}px \"Barlow\",sans-serif";
            pen.Font = body;
            var wide = double.NegativeInfinity;
            foreach (var l in lines) wide = Math.Max(wide, pen.MeasureText(l) + size * 1.6);
            // Never narrower than its own heading with the skip key beside it. Both have a smallest size of their own, so they are measured.
            const string heading = "DISPATCH · RADIO";
            var skip = string.IsNullOrEmpty(skipKey) ? "" : $"{skipKey}  skip";
            var headPx = Math.Max(14, Js.Round(size * 0.62 / Scale.TextScale()));
            var skipPx = Math.Max(16, Js.Round(size * 0.62 / Scale.TextScale()));
            pen.Font = $"700 {Js.Str(Scale.Fs(headPx))}px {Mono}";
            var headW = pen.MeasureText(heading);
            pen.Font = $"600 {Js.Str(Scale.Fs(skipPx))}px {Mono}";
            var skipW = skip != "" ? pen.MeasureText(skip) + 24 : 10;
            var w = Math.Max(Math.Max(size * 17, wide), headW + 2 * skipW);
            const double top = 26;
            var h = lines.Count * lineH + size * 1.9;
            strip = new Strip { Left = W / 2 - w / 2, Right = W / 2 + w / 2, Bottom = top + h };
            pen.FillStyle = "rgba(6,14,24,.6)";
            pen.BeginPath();
            pen.RoundRect(W / 2 - w / 2, top, w, h, 6);
            pen.Fill();
            pen.FillStyle = CaptionColor["DISPATCH"];
            pen.FillRect(W / 2 - w / 2, top, 3, h);
            Txt(pen, heading, W / 2, top + size * 1.15, headPx, CaptionColor["DISPATCH"], "center", Mono, "700");
            if (skip != "") Txt(pen, skip, W / 2 + w / 2 - 10, top + size * 1.15, skipPx, "rgba(235,244,255,.9)", "right");
            pen.Font = body;
            pen.TextAlign = "center";
            pen.FillStyle = "#dceeff";
            for (var i = 0; i < lines.Count; i++) pen.FillText(lines[i], W / 2, top + size * 1.3 + (i + 1) * lineH - size * 0.2);
        }
    }
}
