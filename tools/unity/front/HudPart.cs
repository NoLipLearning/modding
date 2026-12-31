using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The display of a call, tied together (parts/hud.mjs).
static class HudPart
{
    static void Mark(Pen p, string s, double x, double y, double size) => Draw.Txt(p, s, x, y, size, "#abcdef", "center");


    public static string Run(string text)
    {
        double Fs(double px) => Scale.Fs(px);
        Hud.DrawSwarmHud = p => Mark(p, "SWARM", 640, 60, 20);
        Hud.DrawWheel = p =>
        {
            p.Save();
            p.BeginPath();
            p.Arc(640, 360, Fs(240), 0, 6);
            p.Fill();
            double[] x = { 1, 0.5, -0.5, -1, -0.5, 0.5 }, y = { 0, 0.87, 0.87, 0, -0.87, -0.87 };
            for (var i = 0; i < 6; i++) Mark(p, $"Slice {i} of it", 640 + Fs(160) * x[i], 360 + Fs(160) * y[i], 18);
            p.Restore();
        };
        Hud.DrawWheelTip = (p, key, top) => Draw.WheelTip(p, $"{key} and let go", Fs(240), top);
        Hud.DrawGear = (p, key) => Mark(p, $"Gear {key}", 640, 360, 20);
        Hud.DrawGearTip = (p, key, top) => Draw.WheelTip(p, $"{key} and pick", Fs(200), top);
        Hud.DrawHint = (p, y) => Mark(p, "A hint", 640, y, 17);
        Hud.DrawQuick = (p, bottom, key, up, faces, left) =>
        {
            for (var i = 0; i < 3; i++) Mark(p, $"{key} {i} {(up ? "true" : "false")} {faces.Count} {(left ? "true" : "false")}", left ? 800 : 700, bottom - Fs(24) * i, 16);
        };
        long chance = 1;
        Clock.Random = () => (chance = chance * 16807 % 2147483647) / 2147483647.0;
        return Json.List(Json.Parse(text).Items.Select(q =>
        {
            var a = q.Items;
            if (a[0].Text == "hud")
            {
                var (facts, state) = (HudFacts.Read(a[1]), HudState.Read(a[2]));
                Scale.SetTextScale(a[3].Number);
                Locker.RankNow = (int)a[4].Number;
                chance = 1;
                return Json.Object(("all", HudTold.Draw(p => Hud.DrawPlayHud(p, facts, state))), ("left", Scale.TextScale()));
            }
            var (line, keys, at) = (a[1].Text, HudState.KeyMap(a[2]), a[3].Items);
            Scale.SetTextScale(a[8].Number);
            double wide = 0;
            var all = HudTold.Draw(p => wide = Prompt.DrawPrompt(p, Prompt.ParsePrompt(line), at[0].Number, at[1].Number, at[2].Number, a[4].Text, HudTold.Maybe(a[5]), HudTold.Maybe(a[6]), a[7].Text));
            Json Lines(IEnumerable<string> l) => Json.List(l.Select(x => (Json)x));
            var n = seen++;
            return Json.Object(("wide", wide), ("all", all), ("with", Hud.WithKeys(line, keys)), ("fill", Tutorial.FillKeys(a[9].Text, keys)), ("mdt", Lines(ShiftHud.MdtLines(a[10].Text))),
                ("help", Lines(Hud.HelpLines(keys, n % 2 == 0))));
        })).ToString();
    }
    static int seen;
}
