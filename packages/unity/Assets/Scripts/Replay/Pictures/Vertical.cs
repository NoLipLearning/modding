using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using PaidLeave.Front;

namespace PaidLeave.Replay
{
    using Pen = PaidLeave.Front.Pen;
    using Sheet = PaidLeave.Front.Sheet;

    /// The vertical (9:16) share clip for TikTok, Shorts and Reels (video/vertical.ts): the whole 16:9 frame across the middle,
    /// a blurred, darkened copy of it filling the rest, a title above and the department line below.
    public static class Vertical
    {
        /// The vertical canvas size for a source this tall: 1080x1920 from 1080p up, else 720x1280.
        public static (int w, int h) VerticalSize(double srcHeight) => srcHeight >= 1080 ? (1080, 1920) : (720, 1280);

        /// Where the 16:9 frame sits on the vertical canvas: full width, a little above the middle.
        public static (double x, double y, double w, double h) FrameRect(double w, double h, double srcW, double srcH)
        {
            var fh = Js.Round(w * srcH / srcW);
            return (0, Js.Round(h * 0.42 - fh / 2), w, fh);
        }

        static readonly Regex Gaps = new Regex(FromHud.Space + "+"), LastWord = new Regex(@"[^A-Za-z0-9_]*[A-Za-z0-9_]*\z");

        /// Word-wraps `text` into at most `maxLines` lines that fit `width` with the current font.
        public static List<string> WrapLines(Pen ctx, string text, double width, int maxLines)
        {
            var lines = new List<string>();
            var cur = "";
            foreach (var word in Gaps.Split(text).Where(w => w != ""))
            {
                var next = cur != "" ? $"{cur} {word}" : word;
                if (ctx.MeasureText(next) <= width || cur == "") cur = next;
                else
                {
                    lines.Add(cur);
                    cur = word;
                    if (lines.Count == maxLines) break;
                }
            }
            if (lines.Count < maxLines && cur != "") lines.Add(cur);
            else if (cur != "" && lines.Count == maxLines)
            {
                var last = lines[maxLines - 1];
                lines[maxLines - 1] = last.Length > 3 ? LastWord.Replace(last, "", 1) + "…" : last;
            }
            return lines;
        }

        /// Draws one vertical frame from the landscape `src` sheet. The pen's own sheet is as large as `VerticalSize` says.
        public static void DrawVertical(Pen ctx, Sheet src, string title, string footer)
        {
            double w = ctx.Sheet.Width, h = ctx.Sheet.Height;
            ctx.Save();
            ctx.FillStyle = "#05070a";
            ctx.FillRect(0, 0, w, h);
            // Background: the same frame scaled to cover, blurred and dimmed.
            var cover = Math.Max(w / src.Width, h / src.Height);
            var cw = src.Width * cover;
            var ch = src.Height * cover;
            ctx.Filter = $"blur({Js.Str(Js.Round(w / 40))}px) brightness(0.4)";
            FromHud.DrawImage(ctx, src, (w - cw) / 2, (h - ch) / 2, cw, ch);
            ctx.Filter = "none";
            ctx.FillStyle = "rgba(0, 0, 0, 0.35)";
            ctx.FillRect(0, 0, w, h);
            // The whole bodycam frame, edge to edge.
            var r = FrameRect(w, h, src.Width, src.Height);
            FromHud.DrawImage(ctx, src, r.x, r.y, r.w, r.h);
            ctx.FillStyle = "rgba(255, 255, 255, 0.85)";
            ctx.FillRect(0, r.y - 3, w, 3);
            ctx.FillRect(0, r.y + r.h, w, 3);
            // Title above, department line below.
            var pad = Js.Round(w * 0.07);
            var big = Js.Round(w * 0.075);
            ctx.TextAlign = "center";
            ctx.TextBaseline = "alphabetic";
            ctx.FillStyle = "#f2a33a";
            ctx.Font = $"600 {Js.Str(Js.Round(w * 0.032))}px ui-monospace, Menlo, Consolas, monospace";
            ctx.FillText("PAID LEAVE PD · BODYCAM", w / 2, r.y - big * 3.2);
            ctx.FillStyle = "#ffffff";
            ctx.Font = $"800 {Js.Str(big)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
            var lines = WrapLines(ctx, FromHud.Upper(title), w - pad * 2, 2);
            var top = r.y - big * 0.8 - (lines.Count - 1) * big * 1.1;
            for (var i = 0; i < lines.Count; i++) ctx.FillText(lines[i], w / 2, top + i * big * 1.1);
            ctx.FillStyle = "rgba(255, 255, 255, 0.8)";
            ctx.Font = $"500 {Js.Str(Js.Round(w * 0.036))}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
            var foot = WrapLines(ctx, footer, w - pad * 2, 3);
            var fy = r.y + r.h + big * 1.4;
            for (var i = 0; i < foot.Count; i++) ctx.FillText(foot[i], w / 2, fy + i * w * 0.05);
            ctx.Restore();
        }
    }
}
