using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using PaidLeave;
using PaidLeave.Core;
using PaidLeave.Front;
using Json = PaidLeave.Front.Json;
using Sim = PaidLeave.Sim;

/// A menu that keeps up and a mouse that obeys (Eric, Jan 2: "the game menu seems very laggy", the mouse "seems to not respond" in the drone): ALONE=menu.
static partial class Sweep
{
    /// Hands everything on to the painter, and keeps what it takes to paint the same picture again from nothing.
    sealed class Twice : IPainter
    {
        readonly IPainter to;
        readonly List<string> words = new();
        readonly Dictionary<int, (double[], string, double)> arts = new();
        double[] orders;
        (int, double[], string) board;
        (int, string) places;
        public Twice(IPainter to) => this.to = to;
        public string Paper => to.Paper;
        public void Picture(double[] o, string more, bool fresh)
        {
            if (fresh) words.Clear();
            if (more.Length > 0) words.AddRange(more.Split('\u0001'));
            orders = o;
            to.Picture(o, more, fresh);
        }
        public void Under(int id, double[] o, string w) { board = (id, o, w); to.Under(id, o, w); }
        public void Art(int id, double[] o, string w, double size) { if (o == null) arts.Remove(id); else arts[id] = (o, w, size); to.Art(id, o, w, size); }
        public void Places(int id, string all) { places = (id, all); to.Places(id, all); }
        public void All(MenuSheet on)
        {
            on.Board(board.Item1, board.Item2, board.Item3);
            foreach (var (id, a) in arts) on.Below(id, a.Item1, a.Item2.Split('\u0001'), a.Item3);
            on.Take(orders, string.Join("\u0001", words), true);
        }
    }

    static byte[] Dots(Painter p)
    {
        var to = new byte[p.Wide * p.High * 4];
        Marshal.Copy(p.Dots, to, 0, to.Length);
        return to;
    }

    // Films that play at once.
    static readonly HashSet<int> playing = new();
    static readonly List<int> news = new();
    static Twice twice;
    /// Before the page is opened.
    public static IPainter Smooth(MenuSheet sheet, IPainter to)
    {
        sheet.Rolls = true;
        sheet.Rolling = all => { foreach (var f in Json.Parse(all).Items) if (f["plays"].ToString() == "true" && playing.Add((int)f["roll"].Number)) news.Add((int)f["roll"].Number); };
        return twice = new Twice(to);
    }

    /// The menus have the size they have in a browser on the same screen, and everything fits (Eric, Jan 2: "fix menu ratio"). ALONE=ratio;
    /// with SHOTS a picture of each.
    public static bool? went;
    public static void Ratio(Kit k, MenuSheet sheet)
    {
        // (As it was before: DOTS=2.75.)
        foreach (var (w, h, dpi, mac, dots) in new[] { (3024, 1718, 255.0, true, 2.0), (3024, 1900, 255.0, true, 2.0), (2560, 1600, 227.0, true, 2.0), (1920, 1080, 96.0, false, 1.0), (1920, 1080, 168.0, false, 1.6363636), (3840, 2160, 144.0, false, 1.0), (1280, 720, 96.0, false, 1.0) })
        {
            var was = Environment.GetEnvironmentVariable("DOTS") is { } set && mac ? double.Parse(set) : PageWindow.Dots(w, h, dpi, mac);
            k.Want(Math.Abs(was - dots) < 0.01, $"{w}x{h} at {dpi} dots an inch{(mac ? " on a Mac" : "")}: {was:0.##} dots for a step of the page, a browser has {dots:0.##}");
            PageWindow.Size(w / was, h / was, was);
            sheet.Size = (float)was;
            foreach (var page in new[] { "home", "real", "settings" })
            {
                if (page != "home") Doc.QueryAll($"[data-go={page}]").First().Click();
                k.Shot($"{page}-{w}x{h}-{dpi:0}");
                var (W, H) = (w / was, h / was);
                var all = Doc.QueryAll("#menu button, #menu h1, #menu h2").Select(b => (b, r: b.GetBoundingClientRect())).Where(b => b.r.W > 0).ToList();
                var off = all.Where(b => b.r.X < -0.5 || b.r.X + b.r.W > W + 0.5 || page == "home" && (b.r.Y < -0.5 || b.r.Y + b.r.H > H + 0.5)).Select(b => b.b.TextContent.Trim()).ToList();
                k.Want(all.Count > 2 && off.Count == 0, $"{w}x{h}, {page}: all {all.Count} buttons and titles are on the screen{(off.Count > 0 ? ", but not " + string.Join(" / ", off.Take(6)) : "")}");
                if (page != "home") Doc.QueryAll(".back").First(b => b.GetBoundingClientRect().W > 0).Click();
            }
        }
        var pick = Doc.ById("fullSel");
        k.Want(FullScreenUi.Wanted && pick?.Value == "full", "the game begins on the whole screen");
        pick.Value = "window";
        pick.Tell("change");
        k.Want(!FullScreenUi.Wanted && went == false, "and the settings can put it in a window");
        FullScreenUi.Turned(true);
        k.Want(FullScreenUi.Wanted && pick.Value == "full", "and hear of it when the player turns it in another way");
    }

    public static void Menu(Kit k, MenuSheet sheet, Func<int> drawn, Func<bool> covered)
    {
        // The size of his Mac, full screen.
        const double Sharp = 2.75;
        PageWindow.Size(3024 / Sharp, 1718 / Sharp, Sharp);
        sheet.Size = (float)Sharp;
        Painter shown = null;
        double part = 0, took = 0;
        void Turn(int pictures = 1)
        {
            for (var i = 0; i < pictures; i++)
            {
                k.Turn(0.03, null);
                Film.TellAll();
                foreach (var n in news) Film.Heard(n, "playing");
                news.Clear();
                Painter.Other = _ => null;
                if (sheet.Turn(true) is { } p) (shown, part, took) = (p, p.Part, sheet.Took);
            }
        }
        /// The same picture painted in the plain way: how many dots differ, and by how much at most.
        void Same(string what)
        {
            var mine = Dots(shown);
            using var other = new MenuSheet(_ => { }, () => "") { File = sheet.File, Size = (float)Sharp };
            Painter.Other = _ => null;
            Painter.Plain = true;
            twice.All(other);
            var (plain, slow) = (Dots(other.Turn(true)), other.Took);
            Painter.Plain = false;
            int far = 0, most = 0;
            for (var i = 0; i < mine.Length; i++) { var d = Math.Abs(mine[i] - plain[i]); if (d > most) most = d; if (d > 4) far++; }
            if (far > 400 && Environment.GetEnvironmentVariable("SHOTS") is { } shots)
            {
                // Where.
                var at = new SortedDictionary<(int, int), (int n, int most)>();
                for (var i = 0; i < mine.Length; i++)
                {
                    var d = Math.Abs(mine[i] - plain[i]);
                    if (d <= 4) continue;
                    var key = (i / 4 / shown.Wide / 64, i / 4 % shown.Wide / 64);
                    at.TryGetValue(key, out var has);
                    at[key] = (has.n + 1, Math.Max(has.most, d));
                }
                Console.WriteLine("off at (row, column of 64 dots): " + string.Join("  ", at.OrderByDescending(a => a.Value.n).Take(40).Select(a => $"{a.Key} {a.Value.n}x{a.Value.most}")));
            }
            k.Want(far < mine.Length / 100000, $"{what}: the same as painted from nothing ({far} dots off, at most by {most}); {part:P0} of the sheet painted, {took:0} ms instead of {slow:0}");
        }

        Turn(40);
        k.Want(k.App.Menus.FilmCovers, "a film plays behind the title screen");
        var was = drawn();
        Turn(20);
        k.Want(covered() && drawn() == was, "the street behind it is not drawn");
        Same("the title screen");

        // (The film has only just been hung behind it, and there are two sheets, one shown and one painted on: both have to have seen that once.)
        foreach (var at in Doc.QueryAll("#menu button").Select(b => b.GetBoundingClientRect()).Where(r => r.W > 0).Skip(1).Take(2).ToList())
        {
            PageWindow.Move(at.X + at.W / 2, at.Y + at.H / 2);
            Turn(2);
        }
        // Up and down the buttons.
        var parts = new List<double>();
        var times = new List<double>();
        var n = 0;
        foreach (var b in Doc.QueryAll("#menu button, #menu [data-go]").Where(b => b.GetBoundingClientRect().W > 0).Take(8).ToList())
        {
            var at = b.GetBoundingClientRect();
            PageWindow.Move(at.X + at.W / 2, at.Y + at.H / 2);
            part = -1;
            Turn(2);
            if (part < 0) continue;
            parts.Add(part);
            times.Add(took);
            if (n++ % 3 == 1) Same("the mouse on \"" + b.TextContent.Trim().Split('\n')[0] + "\"");
        }
        k.Want(parts.Count > 3 && parts.Max() < 0.5, $"a button under the mouse paints a part of the sheet: {string.Join(", ", parts.Select(p => p.ToString("P0")))} ({string.Join(", ", times.Select(t => t.ToString("0")))} ms)");
        Doc.QueryAll("[data-go=settings]").First().Click();
        Turn(3);
        Same("the settings");
        PageWindow.Move(500, 300);
        PageWindow.Wheel(300);
        Turn(3);
        Same("the settings, further down");
        k.App.Desk.Start(Call("traffic-stop", Seed));
        k.App.Desk.Mode = "play";
        Turn(3);
        k.Want(!covered(), "in a call the street is drawn again");

        // ---- The mouse ----
        // Unity tells a Mac's in quarters of a point, whatever the screen: as far as a browser has it.
        k.Want(PageWindow.Came(10, -5, true) == (40, 20) && PageWindow.Came(40, -20, false) == (40, 20), "the same way of the mouse counts the same on a Mac and on a PC");
        k.App.Alone("real-drone-shoplifters", Seed);
        k.App.Play.TestInput = Rough.Of(k.App.Play, Seed);
        bool Flies() => k.App.Play.World?.fpv?.phase == "fly";
        // (The tour before it flies itself.)
        for (var i = 0; i < 120 && !Flies(); i++) k.Turn(1, null);
        k.App.Play.TestInput = null;
        k.App.Play.Input.Resume();
        k.Turn(0.5, null);
        double Heading()
        {
            var e = k.App.Views.camera.matrixWorld.elements;
            return Math.Atan2(e[8], e[10]);
        }
        foreach (var sens in new[] { 1.0, 2.0 })
        {
            k.App.Menus.Settings.Sens = sens;
            k.Turn(0.5, null);
            var from = Heading();
            PageWindow.Held = () => true;
            PageWindow.Move(0, 0, 200);
            k.Turn(0.03, null);
            k.App.Views.camera.UpdateMatrixWorld();
            var by = Sim.SharedMath.WrapAngle(from - Heading());
            k.Want(Flies() && Math.Abs(by - 0.44 * sens) < 0.05, $"in the drone the very next picture is turned as far as the mouse says, sensitivity {sens} ({by:0.00} of {0.44 * sens:0.00}; {k.App.Play.World.fpv?.phase}{(k.App.Play.Input.Paused ? ", paused" : "")})");
            k.Turn(1, null);
            var flies = Sim.SharedMath.WrapAngle(k.App.Play.World.fpv.yaw - Heading());
            k.Want(Math.Abs(flies) < 0.05, $"and the drone comes after it ({flies:0.00})");
        }
    }
}
