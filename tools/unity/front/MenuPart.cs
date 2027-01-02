using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The menu, the pause screen and the notes on the title screen (parts/menu.mjs).
static class MenuPart
{
    /// A microphone that says what it is told to, when it is told to.
    sealed class Mic : IMicCapture
    {
        public UiPlay P;
        public readonly List<Action<bool>> Asked = new List<Action<bool>>();
        public string State { get; set; } = "idle";
        public double Level { get; set; }
        public void Open(Action<bool> then)
        {
            P.Hear("open");
            Asked.Add(then);
        }
        public void Begin() => P.Hear("begin");
        public void Decay(double dt) => Level *= 1 - dt;
        public void Close() => P.Hear("close");
    }

    public static string Run(string text)
    {
        var p = new UiPlay(text);
        var (calls, cases, others) = (p.Data["calls"].Items, p.Data["cases"].Items, p.Data["others"].Items);
        MenuUi menu = null;
        PauseUi pause = null;
        Mic mic = null;
        var reports = new List<Action<bool, string>>();
        QualityPreset auto = null;
        string picked = null, voice = "real";
        var open = 0;
        string Word(Json j) => j.IsText ? j.Text : null;
        p.Own["fresh"] = a =>
        {
            Kept.Set(Settings.Key, a[0].Text);
            if (a[2].Number == 2) Kept.Set(WelcomeUi.WhatsNewKey, "2026-12-05");
            mic = new Mic { P = p };
            reports.Clear();
            (auto, picked, open, voice) = (QualityPreset.Of("medium"), null, 0, "real");
            var s = Settings.Load();
            UiScaleUi.Measured = false;
            var rescale = UiScaleUi.Bind(s);
            Action Change(string who) => () =>
            {
                p.Hear("change", who);
                s.Save();
                rescale();
            };
            menu = MenuUi.Bind(s, calls, new MenuUi.Hooks
            {
                OnChange = Change("menu"), OnStart = () => p.Hear("start"), OnQuickStart = id => p.Hear("quick", id), OnRideAlong = () => p.Hear("ride"),
                OnShift = () => p.Hear("shift"), HoverTick = () => p.Hear("tick"), Click = () => p.Hear("click"),
                Graphics = () => s.Quality == "custom" ? s.Custom : s.Quality == "auto" ? auto : QualityPreset.Of(s.Quality),
                Mic = new MicUi.Hooks { CreateCapture = () => mic, ReplayVoice = () => voice, SetReplayVoice = v => voice = v, DeleteAll = () => p.Hear("forget") },
                Coop = !a[4].IsTrue ? null : new MenuUi.CoopCases
                {
                    Cases = cases, Others = others, Get = () => picked, Open = id => cases.ToList().FindIndex(c => c["id"].Text == id) < open,
                    Set = id =>
                    {
                        p.Hear("case", id);
                        picked = id;
                    },
                },
            });
            pause = PauseUi.Bind(s, Change("pause"), new PauseUi.Hooks
            {
                Resume = () => p.Hear("resume"), Restart = same => p.Hear("restart", same), Quit = () => p.Hear("quit"), Skip = () => p.Hear("skip"), OpenBug = () => p.Hear("clip"),
                Report = (words, then) =>
                {
                    p.Hear("report", words);
                    reports.Add(then);
                },
            });
            WelcomeUi.Bind(a[1].Text, a[2].Number != 0,
                a[3].IsList ? new WelcomeUi.Caps { WebGl2 = a[3].Items[0].IsTrue, Recorder = a[3].Items[1].IsTrue, Mic = a[3].Items[2].IsTrue } : null);
            return null;
        };
        p.State = () => Json.List(new Json[] { menu.Screen, menu.Visible, pause.Visible, pause.Alone, UiScaleUi.Now });
        void Own(string name, Action<IReadOnlyList<Json>> f) => p.Own[name] = a =>
        {
            f(a);
            return null;
        };
        Own("show", a => menu.Show(Word(a[0])));
        Own("hide", a => menu.Hide());
        Own("go", a => menu.Go(a[0].Text));
        Own("rode", a => menu.SetRideAlongDone(a[0].IsTrue));
        Own("first", a => menu.SetFirstShift(a[0].IsTrue));
        Own("auto", a =>
        {
            auto = QualityPreset.Of(a[0].Text == "mix" ? "low" : a[0].Text).Copy();
            if (a[0].Text == "mix") auto.Bloom = true;
        });
        Own("open", a => open = (int)a[0].Number);
        Own("pause", a => pause.Show(new PauseUi.Kind
        {
            Coop = a[0]["coop"].IsTrue, Host = a[0]["host"].IsTrue, Shift = a[0]["shift"].IsTrue, Tutorial = a[0]["tutorial"].IsTrue, Daily = a[0]["daily"]?.Text,
        }));
        Own("unpause", a => pause.Hide());
        Own("bug", a => pause.OpenBug(Word(a[0]) ?? ""));
        Own("bugAlone", a => pause.OpenBugAlone(Word(a[0]) ?? ""));
        Own("sent", a =>
        {
            if (reports.Count == 0) return;
            var then = reports[0];
            reports.RemoveAt(0);
            var how = a[0].Text;
            Clock.Soon(() => then(how == "ok", how == "ok" ? "Sent. Thank you!" : how == "no" ? null : "Too big."));
        });
        Own("mic", a =>
        {
            (mic.State, mic.Level) = (a[0].Text, a[1].Number);
            foreach (var then in mic.Asked) Clock.Soon(() => then(mic.State == "ready"));
            mic.Asked.Clear();
        });
        p.Own["scale"] = a => UiScaleUi.MenuScale(new Settings { TextAuto = a[0].IsTrue, TextScale = a[1].Number }, a[2].Number, a[3].Number);
        p.Own["stamp"] = a => WelcomeUi.StampText(a[0].Text);
        return p.Run();
    }
}
