using System;
using System.Linq;
using PaidLeave.Front;

/// The stamps, the captions, the radio and the drone's picture (parts/draw.mjs).
static class DrawPart
{
    public static string Run(string text)
    {
        var q = Json.Parse(text);
        var next = 0;
        Clock.Random = () => q["randoms"].Items[next++].Number;
        var seen = q["steps"].Items.Select(step =>
        {
            var a = step.Items;
            Json gave = Json.Null;
            Scale.SetTextScale(a[1].Number);
            var all = HudTold.Draw(p =>
            {
                double N(int i) => a[i + 2].Number;
                string S(int i) => a[i + 2].Text;
                switch (a[0].Text)
                {
                    case "bodycam": Draw.DrawBodycamOverlay(p, N(0), S(1), S(2), a[5].IsTrue); break;
                    case "dashcam": Draw.DrawDashcamOverlay(p, N(0), S(1), S(2)); break;
                    case "dogcam": Draw.DrawDogcamOverlay(p, N(0), S(1)); break;
                    case "security": Draw.DrawSecurityOverlay(p, N(0), S(1), S(2)); break;
                    case "static": Draw.DrawStatic(p); break;
                    case "low": Draw.LowRes(p); break;
                    case "off": Draw.DrawCameraOff(p, S(0)); break;
                    case "captions": gave = Draw.DrawCaptions(p, HudTold.Captions(a[2]), N(1), N(2), N(3), a[6].IsTrue, S(5)); break;
                    case "tip": Draw.WheelTip(p, S(0), N(1), N(2)); break;
                    case "wrap": gave = Json.List(Draw.WrapLines(p, S(0), N(1), N(2)).Select(l => (Json)l)); break;
                    case "fpv": FpvHud.DrawFpvHud(p, FpvFacts.Read(a[2]), N(1), a[4].IsTrue, Help(a[5])); break;
                    case "keys": FpvHud.DrawFpvKeys(p, N(0), S(1), S(2)); break;
                    default: throw new ArgumentException(a[0].Text);
                }
            });
            var s = Draw.RadioStrip();
            return Json.Object(("all", HudTold.Named(all, "low")), ("gave", gave),
                ("strip", s == null ? Json.Null : Json.Object(("left", s.Left), ("right", s.Right), ("bottom", s.Bottom))), ("stamp", Draw.StampScale()));
        }).ToList();
        var said = q["texts"].Items.Select((j, i) =>
        {
            var t = j.Text;
            return Json.List(new Json[]
            {
                CaptionTime.EstimateCaptionSeconds(t), CaptionTime.SpeechSafetyCap(t), CaptionTime.ClipCaptionSeconds(i),
                Json.List(CaptionTime.PhrasesOf(t).Select(p => (Json)p)), CaptionTime.CaptionShown(t, i / 20.0, 9), CaptionTime.CaptionLive(i, i + 0.19 + i % 2 * 0.02),
            });
        });
        var names = new[] { "civilian", "medic", "driver", "dispatch", "officer" }.SelectMany(w => new Json[] { Draw.SpeakerName(w), Draw.SpeakerName(w, "Nana", "Bear") });
        return Json.Object(("seen", Json.List(seen)), ("said", Json.List(said)), ("names", Json.List(names)), ("low", HudTold.Named(Told.Drawing(Draw.Low), "big"))).ToString();
    }

    public static FpvHelp Help(Json j) => j.IsObject == false ? null : new FpvHelp
    {
        Marks = j["marks"].Items.Select(Mark).ToList(),
        Mates = j["mates"].Items.Select(m => new FpvMate { Name = m["name"].Text, X = m["x"].Number, Y = m["y"].Number }).ToList(),
        One = j["names"].Items[0].Text, Two = j["names"].Items[1].Text, Up = j["up"].Text, Go = j["go"].Text, Title = j["title"]?.Text, Sub = j["sub"]?.Text,
    };
    static FpvMark Mark(Json m) => new FpvMark
    {
        Name = m["name"].Text, Bag = m["bag"].Number, X = m["x"].Number, Y = m["y"].Number, Dist = m["dist"].Number,
        Edge = (int)(HudTold.Maybe(m["edge"]) ?? 0), Netted = m["netted"] is { IsTrue: true },
    };
}
