using System;
using System.IO;
using System.Linq;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using PaidLeave;
using PaidLeave.Front;

/// The menus in C# on the script's play, as `--native-menus` has them in Unity (Game.cs, PageUnity.cs). With NATIVE set, for native.mjs.
/// JavaScript finds the player's hands here as `player`.
public static partial class Program
{
    static ScriptDoors doors;
    static DisplayUnder under;
    static bool opened;

    static bool Native(ScriptObject hosts, V8ScriptEngine js)
    {
        if (Environment.GetEnvironmentVariable("NATIVE") is not { Length: > 0 } hud) return false;
        var args = Environment.GetCommandLineArgs();
        AddressUi.Search = args.FirstOrDefault(a => a.StartsWith("at="))?[3..] ?? "";
        Kept.Use((Store)hosts.GetProperty("store"));
        Clock.Fault = e => Console.WriteLine("# FELL OVER " + e.ToString().Replace("\n", " | "));
        Pen.Wide = menu.Wide;
        Pen.Forget();
        var to = new PageSheet(menu);
        (Doc.Host, Painting.Host) = (to, to);
        Doc.Open(Json.Parse(File.ReadAllText(Path.Combine(args[1], "page.json"))));
        PageWindow.Open();
        PageWindow.Size(1280, 720);
        under = new DisplayUnder(display);
        hosts.SetProperty("hud", under);
        if (hud == "hud") hosts.SetProperty("display", new PlayDisplay(under.Take, (id, orders, words, size) => { }));
        ScriptObject Door() => (ScriptObject)js.Global.GetProperty("game");
        doors = new ScriptDoors(text => (string)Door().InvokeMethod("menus", text), (what, a, b, c) => (bool)Door().InvokeMethod("hand", what, a, b, c));
        hosts.SetProperty("menu", new MenuHelp(menu));
        hosts.SetProperty("menus", doors);
        js.AddHostObject("player", new Hands());
        return true;
    }

    static void NativeTurn(double now)
    {
        if (!opened)
        {
            opened = true;
            Clock.Ring(now * 1000);
            doors.Open(null);
        }
        PageWindow.Paint(now, under.Below);
        if (!PageWindow.Painted) under.Show();
        // Before the next picture, as PageUnity.Input does it.
        Clock.Ring(now * 1000);
    }

    /// Only ever called between two pictures, and never from inside the script's own turn.
    public sealed class Hands
    {
        double turns, letters, read, took;
        public string Where(string sel) => PageWindow.Where(sel);
        public bool Seen(string sel) => Doc.Query(sel)?.GetBoundingClientRect() is { W: > 0, H: > 0 };
        public string Text(string sel) => Doc.Query(sel)?.TextContent ?? "";
        public bool Painted => PageWindow.Painted;
        public void Move(double x, double y) => PageWindow.Move(x, y);
        public void Wheel(double by) => PageWindow.Wheel(by);
        public void Button(int n, bool down) => PageWindow.Button(n, down);
        public void Key(string code, bool down) => PageWindow.Key(code, down);
        /// What the one text a picture cost since the last time this was asked.
        public string Cost()
        {
            var n = Math.Max(1, doors.Turns - turns);
            var s = $"{n} pictures, {(doors.Written - letters) / n:0} letters each; C# takes {(doors.Read - read) / n * 1000:0} us to read one, {(doors.Took - took) / n * 1000:0} us with the menus' own turn";
            (turns, letters, read, took) = (doors.Turns, doors.Written, doors.Read, doors.Took);
            return s;
        }
    }
}
