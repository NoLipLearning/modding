using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using PaidLeave.Front;

namespace PaidLeave.Replay
{
    using Pen = PaidLeave.Front.Pen;
    using Sheet = PaidLeave.Front.Sheet;

    /// What the video's words need of the HUD: parts of hud/draw.ts, hud/scale.ts, audio/captionTime.ts and the page size of
    /// render/renderer.ts, as private copies. When PaidLeave.Front.Draw and Scale are there, this file goes and the video
    /// asks them. Not copied, because only live play uses it: the radio strip, the wheel's tip, the names of speakers.
    public static class FromHud
    {
        // ---- render/renderer.ts ----

        /// The page everything is placed on.
        public const double W = 1280, H = 720;
        /// Dots of the canvas for each step of that page.
        public static double Out = 1;

        // ---- hud/scale.ts ----

        /// Settings > Text size: 1, 1.25 or 1.5.
        public static double TextScale = 1;
        public static double Fs(double px) => Js.Round(px * TextScale);

        // ---- What JavaScript does with text ----

        /// `s.slice(from)`
        public static string Tail(string s, int from) => from >= s.Length ? "" : s.Substring(from);
        /// `s.toUpperCase()`: C#'s own leaves the German sharp s alone.
        public static string Upper(string s) => s.ToUpperInvariant().Replace("ß", "SS");
        /// `\s`: C#'s own knows one sign more and one less.
        public const string Space = @"[\s\uFEFF-[\x85]]";

        // ---- What the pen has no name for yet ----

        /// `ctx.drawImage(from, ...)`
        public static void DrawImage(Pen ctx, Sheet from, params double[] a)
        {
            var all = new double[a.Length + 1];
            all[0] = from.Id;
            a.CopyTo(all, 1);
            ctx.Put(Order.drawImage, all);
        }

        // ---- hud/draw.ts ----

        public const string Display = "\"Barlow Condensed\",Arial,sans-serif", Mono = "\"IBM Plex Mono\",monospace";
        /// `Math.random`, for the static as the camera cuts out.
        public static Func<double> Random = new Random().NextDouble;

        /// `from` and `spoken` are there for a line the game timed: when its voice started and when it stops.
        public sealed class Caption
        {
            public string who, text;
            public double until;
            public double? from, spoken;
        }

        public static void Txt(Pen ctx, string s, double x, double y, double size, string color, string align = "left", string font = Mono, string weight = "600")
        {
            size = Fs(size);
            ctx.Font = $"{weight} {Js.Str(size)}px {font}";
            ctx.TextAlign = align;
            ctx.LineWidth = Math.Max(2, size / 6);
            ctx.StrokeStyle = "rgba(0,0,0,.85)";
            ctx.StrokeText(s, x, y);
            ctx.FillStyle = color;
            ctx.FillText(s, x, y);
        }

        static bool Blink(double t) => Math.Floor(t * 1.4) % 2 == 0;

        /// Burned-in camera overlay: timestamp, fictional device ID, unit (on a co-op call, the officer's name).
        public static void DrawBodycamOverlay(Pen ctx, double t, string clock = null, string unit = null, bool rec = true)
        {
            Txt(ctx, FromRules.ClockStr(t, true, clock), W - 34, 46, 22, "#f4f4f4", "right", Display, "700");
            Txt(ctx, "CI-CAM X1  ·  SN 0412-HC", W - 34, 72, 15, "#e8e8e8", "right", Display);
            Txt(ctx, unit ?? "UNIT 12", W - 34, 94, 15, "#e8e8e8", "right", Display);
            // The recording light blinks until the camera is switched off.
            if (rec && Blink(t)) Txt(ctx, "● REC", W - 34, 118, 16, "#ff4a40", "right", Display, "700");
        }

        static Sheet lowCanvas;
        /// The small sheet `LowRes` goes through, for whoever paints the sheets; null until it was used.
        public static Sheet LowCanvas => lowCanvas;
        /// Dashcam look: the picture re-sampled at low resolution, with faint scanlines.
        public static void LowRes(Pen ctx)
        {
            const double lw = 480, lh = 270;
            lowCanvas ??= new Sheet(ctx.Sheet.Book) { Height = lh };
            // Setting its size empties it: a sheet keeps every order, and this one is filled anew for every picture.
            lowCanvas.Width = lw;
            DrawImage(lowCanvas.Pen, ctx.Sheet, 0, 0, ctx.Sheet.Width, ctx.Sheet.Height, 0, 0, lw, lh);
            ctx.Save();
            ctx.Filter = "grayscale(0.55) contrast(0.9)";
            DrawImage(ctx, lowCanvas, 0, 0, lw, lh, 0, 0, W, H);
            ctx.Restore();
            ctx.FillStyle = "rgba(0,0,0,.14)";
            for (var y = 0; y < H; y += 4) ctx.FillRect(0, y, W, 1);
        }

        static readonly Regex Stamp = new Regex("([0-9]+)-([0-9]+)-([0-9]+) T([0-9:]+)Z");
        static string DateAndTime(double t, string clock)
        {
            var m = Stamp.Match(FromRules.ClockStr(t, true, clock)).Groups;
            return $"{m[2].Value}/{m[3].Value}/{m[1].Value}  {m[4].Value}";
        }

        /// Dashcam overlay: its own date and time stamp and unit tag, unlike the bodycam's.
        public static void DrawDashcamOverlay(Pen ctx, double t, string clock = null, string unit = "UNIT 12")
        {
            Txt(ctx, DateAndTime(t, clock), W - 34, 46, 20, "#ffffff", "right", Mono, "700");
            Txt(ctx, $"DASHCAM {unit}", W - 34, 72, 15, "#ffffff", "right", Mono, "700");
            Txt(ctx, "FRONT · 0 MPH", W - 34, 94, 13, "#d8d8d8", "right", Mono);
            if (Blink(t)) Txt(ctx, "● REC", W - 34, 146, 16, "#ff4a40", "right", Mono, "700");
        }

        /// The K9's bodycam: the officers' stamp, with his unit and name.
        public static void DrawDogcamOverlay(Pen ctx, double t, string clock = null) => DrawBodycamOverlay(ctx, t, clock, "K9 UNIT 9  /  SGT. BISCUIT");

        /// A shop's security camera: its stamp top right, the camera number and the shop's name.
        public static void DrawSecurityOverlay(Pen ctx, double t, string clock, string tag)
        {
            Txt(ctx, $"CAM 02  {tag}", W - 34, 46, 18, "#ffffff", "right", Mono, "700");
            Txt(ctx, DateAndTime(t, clock), W - 34, 70, 16, "#e0e0e0", "right", Mono);
            Txt(ctx, "SECURITY · NO AUDIO", W - 34, 92, 13, "#d0d0d0", "right", Mono);
        }

        /// One or two frames of digital garbage as the camera cuts out.
        public static void DrawStatic(Pen ctx)
        {
            ctx.FillStyle = "#050505";
            ctx.FillRect(0, 0, W, H);
            for (double y = 0; y < H;)
            {
                var h = 4 + Random() * 26;
                var g = Js.Str(Math.Floor(40 + Random() * 190));
                ctx.FillStyle = $"rgba({g},{g},{g},{Js.Str(0.25 + Random() * 0.6)})";
                ctx.FillRect(Random() * 60 - 30, y, W, h * 0.6);
                y += h;
            }
        }

        /// The bodycam is dark mid-call: switched off by the officer, or the call skips ahead and `later` says to when and
        /// where ("10:02 AM, Quarry Road").
        public static void DrawCameraOff(Pen ctx, string later = null)
        {
            ctx.FillStyle = "#050505";
            ctx.FillRect(0, 0, W, H);
            if (!string.IsNullOrEmpty(later))
            {
                var at = later.IndexOf(", ", StringComparison.Ordinal);
                Txt(ctx, at < 0 ? later : later.Substring(0, at), W / 2, H / 2 - 4, 54, "#ffffff", "center");
                Txt(ctx, at < 0 ? "" : later.Substring(at + 2), W / 2, H / 2 + 34, 24, "rgba(255,255,255,0.7)", "center");
                return;
            }
            Txt(ctx, "NO VIDEO", W / 2, H / 2 - 8, 26, "rgba(255,255,255,0.55)", "center");
            Txt(ctx, "Camera switched off by the officer", W / 2, H / 2 + 20, 15, "rgba(255,255,255,0.35)", "center");
        }

        public static List<string> WrapLines(Pen ctx, string s, double maxW, double size)
        {
            ctx.Font = $"600 {Js.Str(size)}px \"Barlow\",sans-serif";
            var lines = new List<string>();
            var cur = "";
            foreach (var word in s.Split(' '))
            {
                var t = cur != "" ? $"{cur} {word}" : word;
                if (ctx.MeasureText(t) > maxW && cur != "")
                {
                    lines.Add(cur);
                    cur = word;
                }
                else cur = t;
            }
            if (cur != "") lines.Add(cur);
            return lines;
        }

        static string CaptionColor(string who)
        {
            switch (who)
            {
                case "DRIVER": case "SUSPECT": return "#ffe08a";
                case "DISPATCH": return "#9fd0ff";
                case "YOU": return "#ffffff";
                case "NOTICE": case "SGT. DOZER": return "#ffd34d";
                // Bystanders and anyone else named in a caption.
                default: return "#c9ecc0";
            }
        }

        /// At most this many people's lines show at once (the newest); older ones have been read.
        const int MaxCaptions = 3;

        /// Subtitles along the bottom, like a film: the newest few lines on one soft dark panel, the speaker's name in their
        /// colour and the words in white, older lines dimmed. Gives the top of the panel.
        public static double DrawCaptions(Pen ctx, IReadOnlyList<Caption> list, double now, double bottom = H - 40, double px = 22)
        {
            var active = list.Where(c => c.until > now).ToList();
            if (active.Count > MaxCaptions) active.RemoveRange(0, active.Count - MaxCaptions);
            if (active.Count == 0) return bottom;
            var gap = Js.Round(px * 0.38);
            var lineH = px + gap;
            var maxW = Math.Min(820, W * 0.62);
            var size = Js.Str(px);
            ctx.Font = $"600 {size}px \"Barlow\",sans-serif";
            // Each caption as wrapped rows; the name only on its first row.
            var rows = new List<(string name, string text, string color, double alpha)>();
            for (var i = 0; i < active.Count; i++)
            {
                var c = active[i];
                var name = $"{c.who}: ";
                var timed = c.from != null && c.spoken != null;
                var text = timed ? CaptionShown(c.text, now - c.from.Value, c.spoken.Value - c.from.Value) : c.text;
                var lines = WrapLines(ctx, $"{name}{text}", maxW, px);
                // Bright while it is being said; what was said before stays a moment, dimmed.
                var alpha = timed ? (CaptionLive(c.spoken.Value, now) ? 1 : 0.6) : i == active.Count - 1 ? 1 : 0.72;
                var color = CaptionColor(c.who);
                for (var j = 0; j < lines.Count; j++) rows.Add(j == 0 ? (name, Tail(lines[j], name.Length), color, alpha) : ("", lines[j], color, alpha));
            }
            var widths = rows.Select(r =>
            {
                ctx.Font = $"700 {size}px \"Barlow\",sans-serif";
                var nw = ctx.MeasureText(r.name);
                ctx.Font = $"500 {size}px \"Barlow\",sans-serif";
                return nw + ctx.MeasureText(r.text);
            }).ToList();
            var panelW = widths.Max() + px * 1.4;
            var top = bottom - rows.Count * lineH - gap;
            ctx.FillStyle = "rgba(0,0,0,.5)";
            ctx.BeginPath();
            ctx.RoundRect(W / 2 - panelW / 2, top, panelW, bottom - top + gap, px * 0.4);
            ctx.Fill();
            ctx.TextAlign = "left";
            for (var i = 0; i < rows.Count; i++)
            {
                var r = rows[i];
                var y = top + gap + (i + 1) * lineH - gap * 1.2;
                var x = W / 2 - widths[i] / 2;
                ctx.GlobalAlpha = r.alpha;
                if (r.name != "")
                {
                    ctx.Font = $"700 {size}px \"Barlow\",sans-serif";
                    ctx.FillStyle = r.color;
                    ctx.FillText(r.name, x, y);
                    x += ctx.MeasureText(r.name);
                }
                ctx.Font = $"500 {size}px \"Barlow\",sans-serif";
                ctx.FillStyle = "#f4f4f0";
                ctx.FillText(r.text, x, y);
            }
            ctx.GlobalAlpha = 1;
            return top;
        }

        // ---- audio/captionTime.ts ----

        /// A caption counts as "being said" until this long after its voice stops; then it is dimmed history.
        public const double CaptionSync = 0.2;
        /// Lines shorter than this come up whole: there is no time to read them a phrase at a time.
        public const double PhraseMinSeconds = 2.5;
        static readonly Regex Breath = new Regex(@"(?<=[.!?,;:\u2014])" + Space + "+");

        /// Splits a line where a speaker would breathe: after a sentence, a comma, a dash.
        public static List<string> PhrasesOf(string text) => Breath.Split(text).Where(p => p != "").ToList();

        /// The part of a timed line on screen `at` seconds into its `seconds` of voice: phrase by phrase, as the voice gets there.
        public static string CaptionShown(string text, double at, double seconds)
        {
            var parts = PhrasesOf(text);
            if (parts.Count < 2 || seconds < PhraseMinSeconds || at >= seconds) return text;
            double total = parts.Sum(p => p.Length), before = 0;
            var shown = 0;
            foreach (var p in parts)
            {
                if (before / total * seconds > at + CaptionSync / 2) break;
                shown++;
                before += p.Length;
            }
            return string.Join(" ", parts.Take(Math.Max(1, shown)));
        }
        /// Is the caption's voice on (or was it a moment ago)? Then it is drawn bright.
        public static bool CaptionLive(double spokenUntil, double now) => now <= spokenUntil + CaptionSync;
    }
}
