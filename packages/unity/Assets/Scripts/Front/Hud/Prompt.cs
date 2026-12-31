using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// A key and what it does. No key: only words.
    public readonly struct PromptItem
    {
        public readonly string Key, Text;
        public PromptItem(string key, string text) => (Key, Text) = (key, text);
    }

    /// The one look for a prompt a player must read to play: key caps and white text on a dark plate, never grey on black and
    /// never under 16 px at 100 percent (packages/client/src/hud/prompt.ts).
    public static class Prompt
    {
        static readonly Regex Between = new Regex(@"\s{3,}"), Pair = new Regex(@"^(\S{1,9}) {2}(.+)\z");
        /// "F  Open door   G  Peek   V  Kick", as the rules say it, in pairs.
        public static List<PromptItem> ParsePrompt(string s) => Between.Split(s).Where(p => p != "").Select(p =>
        {
            var m = Pair.Match(p);
            return m.Success ? new PromptItem(m.Groups[1].Value, m.Groups[2].Value) : new PromptItem(null, p);
        }).ToList();

        /// The plate with `cx, cy` its centre (or left middle); gives its width. `size`: before the player's text size. `pulse`, 0 to 1: a
        /// slow glow on its edge. `ring`, 0 to 1: a ring round the first key that runs down.
        public static double DrawPrompt(Pen pen, IReadOnlyList<PromptItem> items, double cx, double cy, double size = 18, string align = "center", double? pulse = null, double? ring = null, string color = null)
        {
            if (items.Count == 0) return 0;
            size = Scale.Fs(Math.Max(16, size));
            var pad = Js.Round(size * 0.55);
            var gap = Js.Round(size * 1.1);
            var capH = Js.Round(size * 1.35);
            var keyFont = $"700 {Js.Str(Js.Round(size * 0.85))}px {Draw.Display}";
            var textFont = $"700 {Js.Str(size)}px {Draw.Display}";
            var parts = new List<(string key, string text, double kw, double tw)>();
            double wide = 0;
            foreach (var it in items)
            {
                var has = !string.IsNullOrEmpty(it.Key);
                pen.Font = keyFont;
                var kw = has ? Math.Max(capH, pen.MeasureText(it.Key) + size * 0.7) : 0;
                pen.Font = textFont;
                var tw = pen.MeasureText(it.Text);
                parts.Add((has ? it.Key : null, it.Text, kw, tw));
                wide += kw + (has ? size * 0.45 : 0) + tw;
            }
            var width = wide + gap * (parts.Count - 1) + pad * 2;
            var height = capH + pad;
            var x0 = align == "left" ? cx : cx - width / 2;
            var y0 = cy - height / 2;
            pen.Save();
            pen.FillStyle = "rgba(8,10,14,.82)";
            pen.BeginPath();
            pen.RoundRect(x0, y0, width, height, Js.Round(size * 0.35));
            pen.Fill();
            if (pulse is { } glow)
            {
                pen.StrokeStyle = $"rgba(255,211,77,{Js.Str(0.35 + 0.55 * glow)})";
                pen.LineWidth = 2 + 2 * glow;
                pen.Stroke();
            }
            var x = x0 + pad;
            pen.TextBaseline = "middle";
            for (var i = 0; i < parts.Count; i++)
            {
                var (key, text, kw, tw) = parts[i];
                if (key != null)
                {
                    pen.FillStyle = "#f2f2ee";
                    pen.BeginPath();
                    pen.RoundRect(x, cy - capH / 2, kw, capH, Js.Round(size * 0.22));
                    pen.Fill();
                    pen.Font = keyFont;
                    pen.TextAlign = "center";
                    pen.FillStyle = "#0b0d10";
                    pen.FillText(key, x + kw / 2, cy + 1);
                    if (i == 0 && ring is { } left)
                    {
                        pen.StrokeStyle = "rgba(255,211,77,.95)";
                        pen.LineWidth = Math.Max(2, size * 0.14);
                        pen.BeginPath();
                        pen.Arc(x + kw / 2, cy, Math.Max(kw, capH) / 2 + size * 0.35, -Math.PI / 2, -Math.PI / 2 + Math.Max(0, Math.Min(1, left)) * Math.PI * 2);
                        pen.Stroke();
                    }
                    x += kw + size * 0.45;
                }
                pen.Font = textFont;
                pen.TextAlign = "left";
                pen.FillStyle = color ?? "#ffffff";
                pen.FillText(text, x, cy + 1);
                x += tw + gap;
            }
            pen.Restore();
            return width;
        }
        /// One key and what it does.
        public static double DrawPrompt(Pen pen, string key, string text, double cx, double cy, double size = 18, string align = "center", double? pulse = null, double? ring = null, string color = null) =>
            DrawPrompt(pen, new[] { new PromptItem(key, text) }, cx, cy, size, align, pulse, ring, color);
    }
}
