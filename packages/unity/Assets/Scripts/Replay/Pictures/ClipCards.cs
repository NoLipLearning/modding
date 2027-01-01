using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;
using static PaidLeave.Front.Draw;
using static PaidLeave.Front.Scale;
using static PaidLeave.Replay.FromHud;

namespace PaidLeave.Replay
{
    using Pen = PaidLeave.Front.Pen;

    public sealed class ClipCardInfo
    {
        /// The call's name ("Traffic stop: expired plates"), and the place and time line from the briefing.
        public string title, caption, clock;
        /// Call time the clip starts at (for the camera timestamp).
        public double at;
        public bool faceBlur;
    }
    public sealed class ClipEndInfo
    {
        public Plan.Paper headline;
        public string grade, outcome;
        public double score;
        public bool faceBlur;
    }
    /// The quick card before one of the shift's best moments: which one, the call's name and its grade.
    public sealed class ReelCardInfo
    {
        public int n, of;
        public string title, grade, label;
        /// On show as the shift ends: say how to skip it.
        public bool skip;
    }
    /// The reel's last card: the shift's awards (a crew) or its totals (solo).
    public sealed class AwardsCardInfo
    {
        /// "Night shift: 4 calls".
        public string title;
        public List<Award> awards = new List<Award>();
        /// Shown instead of awards on a solo shift.
        public List<string> lines = new List<string>();
        public bool faceBlur;
        public sealed class Award { public string name, award, why; }
    }

    /// The cards of a clip to share and of the shift's best moments (video/clipCards.ts). `p`: seconds into the card.
    public static class ClipCards
    {
        /// Seconds the cards stay up.
        public const double TitleS = 1.8, EndS = 3;
        const string Barlow = "\"Barlow\",sans-serif";

        static double Fade(double p, double inS, double outS, double total) => Math.Max(0, Math.Min(Math.Min(1, p / inS), (total - p) / outS));
        static void Black(Pen ctx)
        {
            ctx.FillStyle = "#04060b";
            ctx.FillRect(0, 0, W, H);
        }
        /// The first two lines of a title, one under the other; gives how many there are.
        static int Title(Pen ctx, string title, double size, double top, double step)
        {
            var lines = WrapLines(ctx, title, W - 300, size);
            var n = Math.Min(2, lines.Count);
            for (var i = 0; i < n; i++) Txt(ctx, lines[i], W / 2, top + i * step, size, "#ffffff", "center", Display, "700");
            return n;
        }
        /// The seal and the game's name along the bottom.
        static void Foot(Pen ctx, bool faceBlur)
        {
            Overlay.DrawSeal(ctx, 120, H - 70, 28);
            Txt(ctx, "PAID LEAVE PD", 170, H - 58, 34, "#f2f2f2", "left", Display, "700");
            Txt(ctx, "A Paid Leave PD bodycam game", W - 60, H - 58, 16, "rgba(255,255,255,.6)", "right");
            if (faceBlur) Txt(ctx, Overlay.FaceObscured, W - 60, H - 36, 14, "#d8d8d8", "right", Barlow, "500");
        }

        /// Opening card: the call's name and the bodycam stamp.
        public static void DrawClipTitle(Pen ctx, ClipCardInfo c, double p)
        {
            Black(ctx);
            ctx.Save();
            ctx.GlobalAlpha = Fade(p, 0.25, 0.3, TitleS);
            Overlay.DrawSeal(ctx, W / 2, 200, 58);
            Txt(ctx, "PAID LEAVE PD", W / 2, 318, 40, "#f2f2f2", "center", Display, "700");
            // The stamp: a red-bordered tag, slightly crooked, like a sticker on an evidence bag.
            ctx.Save();
            ctx.Translate(W / 2, 372);
            ctx.Rotate(-0.03);
            ctx.StrokeStyle = "#ff5a4f";
            ctx.LineWidth = 3;
            ctx.StrokeRect(-150, -26, 300, 52);
            Txt(ctx, "● BODYCAM FOOTAGE", 0, 8, 24, "#ff7a70", "center", Display, "700");
            ctx.Restore();
            var lines = Title(ctx, c.title, 38, 462, 44);
            Txt(ctx, c.caption, W / 2, 462 + lines * 44 + 8, 18, "#cfd3da", "center", Barlow, "500");
            Txt(ctx, FromRules.ClockStr(c.at, true, c.clock), W / 2, H - 70, 15, "rgba(255,255,255,.55)", "center", Display);
            if (c.faceBlur) Txt(ctx, Overlay.FaceObscured, W / 2, H - 100, 15, "#d8d8d8", "center", Barlow, "500");
            ctx.Restore();
        }

        /// Closing card: the headline, the grade and the game's name.
        public static void DrawClipEnd(Pen ctx, ClipEndInfo c, double p)
        {
            Black(ctx);
            ctx.Save();
            ctx.GlobalAlpha = Fade(p, 0.3, 0.01, EndS);
            const double x = 120, w = W - 240, y = 70;
            ctx.Font = "700 36px Georgia,serif";
            var head = WrapLines(ctx, c.headline.headline, w - 60, 36);
            ctx.Font = "italic 22px Georgia,serif";
            var sub = WrapLines(ctx, c.headline.sub, w - 60, 22);
            var h = 96 + head.Count * 44 + sub.Count * 28;
            ctx.FillStyle = "#ece6d6";
            ctx.FillRect(x, y, w, h);
            ctx.FillStyle = "#1a1812";
            ctx.FillRect(x + 30, y + 52, w - 60, 2);
            ctx.TextAlign = "left";
            ctx.Font = "italic 700 26px Georgia,serif";
            ctx.FillText(c.headline.paper, x + 30, y + 40);
            ctx.TextAlign = "right";
            ctx.Font = "italic 15px Georgia,serif";
            ctx.FillStyle = "#5a5546";
            ctx.FillText(FromRulesPictures.PaperMotto, x + w - 30, y + 40);
            ctx.TextAlign = "left";
            ctx.FillStyle = "#1a1812";
            ctx.Font = "700 36px Georgia,serif";
            for (var i = 0; i < head.Count; i++) ctx.FillText(head[i], x + 30, y + 100 + i * 44);
            ctx.Font = "italic 22px Georgia,serif";
            ctx.FillStyle = "#3d3a30";
            for (var i = 0; i < sub.Count; i++) ctx.FillText(sub[i], x + 30, y + 104 + head.Count * 44 + i * 28 - 12);
            // Grade and outcome.
            var gy = y + h + 150;
            var good = c.grade == "S" || c.grade == "A";
            var bad = c.grade == "F" || c.grade == "D";
            Txt(ctx, c.grade, W / 2 - 150, gy, 150, bad ? "#ff8a84" : good ? "#7fd69a" : "#f2f2f2", "center", Display, "700");
            Txt(ctx, Upper(c.outcome), W / 2 - 40, gy - 62, 28, "#f2f2f2", "left", Display, "700");
            Txt(ctx, $"{Js.Str(c.score)} / 100", W / 2 - 40, gy - 24, 22, Overlay.SealGold, "left", Display);
            Foot(ctx, c.faceBlur);
            ctx.Restore();
        }

        /// How much of the words is to be seen: they come and go through black.
        public static double ReelClear(double p, double total) => Fade(p, 0.15, 0.15, total);
        public static void DrawReelCard(Pen ctx, ReelCardInfo c, double p, double total)
        {
            Black(ctx);
            ctx.Save();
            ctx.GlobalAlpha = ReelClear(p, total);
            Txt(ctx, c.of > 1 ? $"BEST MOMENTS · {c.n} OF {c.of}" : "BEST MOMENT", W / 2, 250, 26, "#ff7a70", "center", Display, "700");
            var y = 330 + Title(ctx, c.title, 40, 330, 46) * 46 + 20;
            Txt(ctx, $"{Upper(c.label)} · GRADE {c.grade}", W / 2, y, 20, Overlay.SealGold, "center", Display);
            if (c.skip) Txt(ctx, "Space: skip to the report", W / 2, H - 60, 16, "rgba(255,255,255,.6)", "center");
            ctx.Restore();
        }

        public static void DrawAwardsCard(Pen ctx, AwardsCardInfo c, double p, double total)
        {
            Black(ctx);
            ctx.Save();
            ctx.GlobalAlpha = Fade(p, 0.3, 0.01, total);
            Overlay.DrawSeal(ctx, W / 2, 110, 44);
            Txt(ctx, c.awards.Count > 0 ? "END OF SHIFT AWARDS" : "END OF SHIFT", W / 2, 200, 34, "#f2f2f2", "center", Display, "700");
            Txt(ctx, c.title, W / 2, 236, 18, "rgba(255,255,255,.6)", "center", Barlow, "500");
            double y = 300;
            foreach (var a in c.awards.Take(4))
            {
                Txt(ctx, Upper(a.award), W / 2, y, 28, Overlay.SealGold, "center", Display, "700");
                Txt(ctx, $"{a.name}: {a.why}", W / 2, y + 30, 18, "#e6e6e6", "center", Barlow, "500");
                y += 82;
            }
            foreach (var l in c.lines.Take(5))
            {
                Txt(ctx, l, W / 2, y, 24, "#e6e6e6", "center", Display);
                y += 44;
            }
            Foot(ctx, c.faceBlur);
            ctx.Restore();
        }
    }
}
