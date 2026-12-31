using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// The step of the ride-along that is up now (bridge/front/tutorial.ts).
    public sealed class TutorialFacts
    {
        public double N, Total;
        /// `Caption` still has `{talk}` in it, not the player's key.
        public string Id, Caption;
        /// Holding Backspace does the step for you.
        public bool Skips;
        public static TutorialFacts Read(Json j) => !HudRead.Has(j) ? null : new TutorialFacts
        {
            N = j.Num("n"), Total = j.Num("total"), Id = j.Str("id"), Caption = j.Str("caption"), Skips = j.Flag("skips"),
        };
    }

    /// The step panel, upper middle: who is talking, what to do, and how far through you are (packages/client/src/hud/tutorial.ts).
    public static class Tutorial
    {
        /// The Sergeant's name on captions.
        public const string Sergeant = "SGT. DOZER";

        static readonly Regex Word = new Regex(@"\{([A-Za-z0-9_]+)\}");
        /// Turns `{talk}` and the like into the player's own keys; `{move}` is the four walking keys.
        public static string FillKeys(string text, IReadOnlyDictionary<string, string> k)
        {
            var walk = new[] { "forward", "left", "back", "right" }.Select(a => Keys.Label(k[a])).ToArray();
            var move = string.Join(walk.All(s => s.Length == 1) ? "" : "/", walk);
            return Word.Replace(text, m => m.Groups[1].Value == "move" ? move : k.TryGetValue(m.Groups[1].Value, out var code) ? Keys.Label(code) : m.Value);
        }

        /// Room left of an open wheel, and between the controls list and the objectives.
        const double BesideWheel = 360, BesideHelp = 400;

        /// It steps aside for whatever else is up: under a tall radio line, left of an open wheel, right of the controls list.
        public static void DrawTutorial(Pen pen, TutorialFacts s, IReadOnlyDictionary<string, string> k, bool wheel = false, bool help = false)
        {
            if (s == null) return;
            var helpEdge = 24 + Math.Min(Draw.HelpW, Scale.Fs(475)) + 16;
            var maxW = Math.Min(wheel ? BesideWheel : help ? BesideHelp : Draw.W - 80, Scale.Fs(560));
            pen.Font = $"700 {Js.Str(Scale.Fs(24))}px {Draw.Display}";
            var lines = Draw.WrapLines(pen, FillKeys(s.Caption, k), maxW - 40, Scale.Fs(24));
            var h = Scale.Fs(54) + lines.Count * Scale.Fs(28) + Scale.Fs(26);
            var x = wheel ? 24 : Math.Max(Draw.W / 2 - maxW / 2, help ? helpEdge : 0);
            // With big text the objectives need that room too, so the step goes under them.
            var y = Math.Max(150, (Draw.RadioStrip()?.Bottom ?? 0) + 12) + (help && Scale.TextScale() > 1 ? Scale.Fs(100) : 0);
            pen.FillStyle = "rgba(0,0,0,.62)";
            pen.BeginPath();
            pen.RoundRect(x, y, maxW, h, 8);
            pen.Fill();
            pen.FillStyle = "#ffd34d";
            pen.FillRect(x, y + 6, 4, h - 12);
            Draw.Txt(pen, $"{Sergeant} · RIDE-ALONG {Js.Str(s.N + 1)}/{Js.Str(s.Total)}", x + 20, y + Scale.Fs(24), 16, "#ffd34d", "left", Draw.Display, "700");
            for (var i = 0; i < lines.Count; i++) Draw.Txt(pen, lines[i], x + 20, y + Scale.Fs(54) + i * Scale.Fs(28), 24, "#ffffff", "left", Draw.Display, "700");
            if (s.Skips) Draw.Txt(pen, "Hold Backspace to skip this step", x + 20, y + h - Scale.Fs(14), 16, "#c9d1d9", "left", Draw.Display, "600");
        }
    }
}
