using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The display of a call, tied together (parts/hud.mjs).
static class HudPart
{
    static void Mark(Pen p, string s, double x, double y, double size) => Draw.Txt(p, s, x, y, size, "#abcdef", "center");

    static HudState State(Json s)
    {
        bool Is(string name) => s[name].IsTrue();
        var (off, fpv, lens, mic, voice, way) = (s["camOff"], s["fpv"], s["lens"], s["mic"], s["voice"], s["waypoint"]);
        var state = new HudState
        {
            Captions = HudTold.Captions(s["captions"]), ShowHelp = Is("showHelp"), ShowNotes = Is("showNotes"), Paused = Is("paused"), CueHints = Is("cueHints"),
            Wheel = Is("wheel"), WheelOpen = Is("wheelOpen"), GearOpen = Is("gearOpen"), Dark = Is("dark"), FlyIn = Is("flyIn"), Swarm = Is("swarm"), Hint = Is("hint"),
            Watching = HudTold.Text(s["watching"]), Outline = HudTold.Box(s["outline"]),
        };
        if (s["hits"] is { } hits) state.Hits = hits.Items.Select(m => new HitMark { X = m["x"].Number, Z = m["z"].Number, Age = m["age"].Number }).ToList();
        if (s["captionPx"] is { } px) state.CaptionPx = px.Number;
        if (s["keys"] is { } keys) state.Keys = KeyMap(keys);
        if (s["faces"] is { } faces) state.Faces = faces.Items.Select(HudTold.Box).ToList();
        if (off != null) state.CamOff = new HudState.Off { Black = off["black"].IsTrue, Glitch = off["glitch"].IsTrue, Rec = off["rec"].IsTrue };
        if (lens != null) state.Lens = new Lens(lens["fov"].Number, lens["fx"].Number);
        if (way != null)
        {
            var (wp, spot) = (way["wp"], way["spot"]);
            state.Waypoint = new HudState.Way
            {
                Wp = new Waypoint(HudTold.Place(wp["pos"]), wp["label"].Text), Spot = new WaypointSpot(spot["x"].Number, spot["y"].Number, spot["edge"].IsTrue),
                Side = way["side"].Number, Dist = way["dist"].Number,
            };
        }
        if (fpv != null)
            state.Fpv = new HudState.Drone
            {
                F = FpvFacts.Read(fpv["f"]), Since = fpv["since"].Number,
                Marks = fpv["marks"].Items.Select(m => new FpvMark { Name = m["name"].Text, Bag = m["bag"].Number, Dist = m["dist"].Number, X = m["x"].Number, Y = m["y"].Number }).ToList(),
                Mates = fpv["mates"].Items.Select(m => new FpvMate { Name = m["name"].Text, X = m["x"].Number, Y = m["y"].Number }).ToList(),
            };
        if (voice != null)
            state.Voice = new HudState.Voices
            {
                Listening = voice["listening"].IsTrue, Blocked = voice["blocked"].IsTrue, Heard = HudTold.Text(voice["heard"]?["text"]), Ok = voice["heard"]?["ok"].IsTrue ?? false,
            };
        if (mic != null)
            state.Mic = new MicHud
            {
                Problem = HudTold.Text(mic["problem"]), Loading = mic["loading"] != null, Thinking = mic["thinking"].IsTrue, Holding = mic["holding"].IsTrue, Level = mic["level"].Number,
                Text = mic["text"].Text, What = mic["what"].IsTrue, Quiet = mic["quiet"].IsTrue, Reported = mic["reported"].IsTrue, Chip = HudTold.Text(mic["chip"]),
                Menu = mic["menu"].IsObject ? mic["menu"]["labels"].Items.Select(l => l.Text).ToList() : null, Sel = mic["menu"].IsObject ? (int)mic["menu"]["sel"].Number : 0,
            };
        return state;
    }
    static bool IsTrue(this Json j) => j is { IsTrue: true };
    static Dictionary<string, string> KeyMap(Json j) => Keys.Actions.ToDictionary(a => a.action, a => j[a.action].Text);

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
                var (facts, state) = (HudFacts.Read(a[1]), State(a[2]));
                Scale.SetTextScale(a[3].Number);
                Locker.RankNow = (int)a[4].Number;
                chance = 1;
                return Json.Object(("all", HudTold.Draw(p => Hud.DrawPlayHud(p, facts, state))), ("left", Scale.TextScale()));
            }
            var (line, keys, at) = (a[1].Text, KeyMap(a[2]), a[3].Items);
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
