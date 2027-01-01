using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using PaidLeave.Front;
using UnityEngine;

namespace PaidLeave
{
    /// `--menu-walk=<folder>`: somebody who goes through the menus alone, in the real game: title, settings, career, a call from its card,
    /// pause, leave, a call to its review and its video. Then the game closes and starts once more, to see that a changed setting and
    /// the career stayed. With `--native-menus` it is the C# page, without it today's, by the same mouse and keys. It leaves pictures and `walk.txt` with what worked and how long the pictures of each part took. Its save is a
    /// new one of its own; the player's is never opened.
    public sealed class MenuWalkUnity
    {
        readonly V8ScriptEngine js;
        readonly bool native;
        readonly string folder, saves, had;
        readonly List<string> told = new();
        /// Since the last part: whole pictures, and what the game itself had to do in each, in milliseconds.
        readonly List<float> whole = new(), own = new();
        bool bad;

        /// `saves`: the folder of its own save. `had`: what the career said before the game was closed; null on the first time through.
        public MenuWalkUnity(V8ScriptEngine js, bool native, string folder, string saves, string had)
        {
            (this.js, this.native, this.folder, this.saves, this.had) = (js, native, Path.GetFullPath(folder), saves, had == null ? null : Uri.UnescapeDataString(had));
            Directory.CreateDirectory(this.folder);
            Application.logMessageReceived += Heard;
        }

        /// Somebody who has played before, in a folder of their own.
        public static string Saves()
        {
            var at = Path.Combine(Application.temporaryCachePath, "walk " + Guid.NewGuid());
            Directory.CreateDirectory(at);
            File.WriteAllText(Path.Combine(at, "ci-save-v3.txt"),
                "{\"version\":3,\"career\":{\"calls\":7,\"shifts\":2,\"arrests\":3,\"xp\":1234,\"days\":2,\"lastDay\":\"2026-12-01\"},\"tutorials\":{\"rideAlong\":true}}\n");
            return at;
        }

        /// Once a picture, from `Game.Update`.
        public void Picture(double ms)
        {
            whole.Add(Time.unscaledDeltaTime * 1000);
            own.Add((float)ms);
        }

        void Heard(string text, string at, LogType kind)
        {
            if (kind != LogType.Error && kind != LogType.Exception && kind != LogType.Assert) return;
            bad = true;
            if (told.Count < 200) told.Add("ERROR " + text);
        }
        void Say(bool ok, string what)
        {
            bad |= !ok;
            told.Add((ok ? "ok   " : "BAD  ") + what);
            Debug.Log("WALK " + told[told.Count - 1]);
        }
        void Cost(string part)
        {
            if (whole.Count == 0) return;
            static string Of(List<float> all)
            {
                var s = all.OrderBy(x => x).ToList();
                return string.Format(CultureInfo.InvariantCulture, "middle {0:0.00} ms, slowest 1% {1:0.00}, worst {2:0.0}", s[s.Count / 2], s[(int)(s.Count * 0.99f)], s[s.Count - 1]);
            }
            told.Add($"     {part}: {whole.Count} pictures; whole: {Of(whole)}; the game's own work: {Of(own)}; C# memory {GC.GetTotalMemory(false) / 1048576} MB");
            whole.Clear();
            own.Clear();
        }

        ScriptObject Door => (ScriptObject)js.Global.GetProperty("game");
        /// Where it is on the page, or null while it does not show.
        Rect? Where(string sel)
        {
            if (native)
            {
                if (!(Doc.Query(sel) is { } e)) return null;
                var b = e.GetBoundingClientRect();
                return b.W > 0 && b.H > 0 ? new Rect((float)b.X, (float)b.Y, (float)b.W, (float)b.H) : (Rect?)null;
            }
            var at = (string)js.Evaluate("((e) => { const b = e && e.getBoundingClientRect(); return b && b.width > 0 && b.height > 0 ? [b.left, b.top, b.width, b.height].join() : ''; })(document.querySelector('" + sel + "'))");
            if (at == "") return null;
            var n = at.Split(',').Select(x => float.Parse(x, CultureInfo.InvariantCulture)).ToArray();
            return new Rect(n[0], n[1], n[2], n[3]);
        }
        /// How high the page is, in its own units.
        double High => native ? PageWindow.Top.H : Convert.ToDouble(js.Evaluate("innerHeight"));

        void Move(double x, double y)
        {
            if (native) PageWindow.Move(x, y);
            else Door.InvokeMethod("move", x, y, 0, 0);
        }
        void Wheel(double by)
        {
            if (native) PageWindow.Wheel(by);
            else Door.InvokeMethod("wheel", by);
        }
        void Key(string code, bool down)
        {
            if (native) PageWindow.Key(code, down);
            else Door.InvokeMethod("key", code, down, js.Evaluate("({ shift: false, ctrl: false, repeat: false })"));
        }
        void Press(bool down)
        {
            if (native) PageWindow.Button(0, down);
            else Door.InvokeMethod("button", 0, down);
        }

        /// Waits for what `so` says, at most `seconds`; `Passed` says whether it came.
        bool Passed;
        IEnumerator Until(string what, Func<bool> so, float seconds = 30)
        {
            var end = Time.unscaledTime + seconds;
            while (!(Passed = so()) && Time.unscaledTime < end) yield return null;
            if (!Passed) Say(false, "waited in vain for " + what);
        }
        IEnumerator Click(string sel)
        {
            yield return Until(sel, () => Where(sel) != null);
            if (!Passed) yield break;
            for (var n = 0; n < 60 && Where(sel) is { } r && (r.y < 0 || r.yMax > High); n++)
            {
                Move(r.center.x, High / 2);
                Wheel(r.y < 0 ? -60 : 60);
                yield return null;
            }
            if (!(Where(sel) is { } at)) yield break;
            // All in one go: the real mouse is asked again in the next picture.
            Move(at.center.x, at.center.y);
            Press(true);
            Press(false);
            yield return new WaitForSecondsRealtime(0.1f);
        }
        IEnumerator Shot(string name)
        {
            // The page is painted beside the game and comes a picture or two later.
            for (var i = 0; i < 4; i++) yield return null;
            ScreenCapture.CaptureScreenshot(Path.Combine(folder, name + ".png"));
            for (var i = 0; i < 3; i++) yield return null;
        }
        string World(string what) => Convert.ToString(js.Evaluate("((w) => " + what + ")(game.test.app().host.world())"), CultureInfo.InvariantCulture);
        double CallTime => double.TryParse(World("w ? w.t : -1"), NumberStyles.Float, CultureInfo.InvariantCulture, out var t) ? t : -1;

        bool Ticked(string sel) => native ? Doc.Query(sel).Checked : (bool)js.Evaluate("document.querySelector('" + sel + "').checked");
        string Words(string sel) => native ? Doc.Query(sel).TextContent : (string)js.Evaluate("document.querySelector('" + sel + "').textContent");
        const string Title = "section[data-screen=home] ", Options = "section[data-screen=settings] ", Career = "section[data-screen=personnel] ", Box = "#invertChk";

        IEnumerator OpenSettings()
        {
            yield return Click(Title + "[data-go=settings]");
            yield return Click(Options + "[data-tab=all]");
            yield return Until("the setting", () => Where(Box) != null);
        }

        string career;
        /// Closed and started once more: is everything still there?
        IEnumerator Stayed()
        {
            Say(Words("#rankLine") == had, "after a restart the career is the same: " + Words("#rankLine"));
            yield return OpenSettings();
            Say(Passed && Ticked(Box), "and the changed setting too");
            yield return Shot("9 settings after restart");
            End();
        }
        void End()
        {
            Application.logMessageReceived -= Heard;
            if (had != null || bad) told.Add(bad ? "SOMETHING IS BAD" : "ALL GOOD");
            else career = Words("#rankLine");
            File.AppendAllLines(Path.Combine(folder, "walk.txt"), told);
            Debug.Log("WALK " + told[told.Count - 1]);
            Application.Quit();
        }
        /// The first time through went well: once more, with the same save. Called when that is on the disk.
        public void StartAgain()
        {
            if (career == null) return;
            var all = Environment.GetCommandLineArgs();
            var next = new System.Diagnostics.ProcessStartInfo(System.Diagnostics.Process.GetCurrentProcess().MainModule.FileName) { UseShellExecute = false };
            for (var i = 1; i < all.Length; i++) next.ArgumentList.Add(all[i]);
            next.ArgumentList.Add("--walk-again=" + saves);
            next.ArgumentList.Add("--walk-career=" + Uri.EscapeDataString(career));
            System.Diagnostics.Process.Start(next);
        }

        IEnumerator Call(string card)
        {
            yield return Click("#pickBtn");
            if (Where("#startBtn") == null) yield return Click("section[data-screen=real] .pickTabs [data-go=calls]");
            yield return Click("#missionList [data-mission=traffic-stop]");
            if (card != null) yield return Shot(card);
            yield return Click("#startBtn");
            yield return Until("the call", () => CallTime > 0.2 && Where("#menu") == null);
        }

        public IEnumerator Go()
        {
            if (had == null) File.Delete(Path.Combine(folder, "walk.txt"));
            yield return Until("the title screen", () => Where("#pickBtn") != null, 60);
            if (had != null)
            {
                yield return new WaitForSecondsRealtime(1);
                yield return Stayed();
                yield break;
            }
            yield return new WaitForSecondsRealtime(1);
            Cost("opening");
            yield return new WaitForSecondsRealtime(2);
            yield return Shot("1 title");
            Cost("title");
            Say(Passed, native ? "the title screen, in C#" : "the title screen, today's");

            yield return OpenSettings();
            var was = Passed && Ticked(Box);
            yield return Click(Box);
            Say(Passed && !was && Ticked(Box), "the settings open, and one is changed");
            yield return Shot("1b settings");
            yield return Click(Options + ".back");
            yield return Click("#personnelBtn");
            yield return Until("the career", () => Where("#persTitle") != null);
            yield return Shot("1c career");
            Say(Passed && Words("#persBody").Length > 0, "the career opens");
            yield return Click(Career + ".back");
            yield return Until("the title screen", () => Where("#pickBtn") != null);
            Cost("settings and career");

            yield return Call("2 card");
            Say(Passed, "a call started from its card");
            Cost("starting");
            yield return Until("ten seconds of play", () => CallTime >= 10);
            yield return Shot("3 playing");
            Cost("playing");
            Key("Escape", true);
            Key("Escape", false);
            yield return Until("the pause screen", () => Where("#pauseTitle") != null);
            yield return Shot("4 pause");
            var t = CallTime;
            yield return new WaitForSecondsRealtime(1);
            Say(t == CallTime, "paused, and the call stands still");
            Cost("paused");
            yield return Click("#pauseQuit");
            if (Where("#pauseYes") != null) yield return Click("#pauseYes");
            yield return Until("the title screen again", () => Where("#pickBtn") != null);
            yield return Shot("5 title again");
            Say(Passed && Where("#pause") == null, "left, and back at the title screen");

            yield return Call(null);
            yield return Until("five seconds", () => CallTime >= 5);
            World("void (w.mission.ended = true, w.mission.endAt = w.t)");
            yield return Until("the review", () => Where("#menuBtn") != null, 60);
            yield return new WaitForSecondsRealtime(1);
            yield return Shot("6 review");
            Say(Passed, "a finished call has its review");
            Cost("review");
            yield return Click("#watchBtn");
            yield return Until("the video", () => Where("#review") == null);
            yield return new WaitForSecondsRealtime(6);
            yield return Shot("7 video");
            Cost("video");
            Key("Escape", true);
            Key("Escape", false);
            yield return Until("the review again", () => Where("#menuBtn") != null);
            Say(Passed, "the video opened, and closed to the review");
            yield return Click("#menuBtn");
            yield return Until("the title screen at the end", () => Where("#pickBtn") != null);
            yield return Shot("8 end");
            Say(Passed, "and back to the title screen");

            End();
        }
    }
}
