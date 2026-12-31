using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using PaidLeave;

/// What Stage.cs would do with a picture; here nobody looks at it.
public sealed class Host
{
    readonly string assets;
    byte[] file;
    public Host(string at) => assets = at;
    public object Bytes(string name)
    {
        var at = Path.Combine(assets, Path.GetFileName(name));
        if (!File.Exists(at)) at = Path.Combine(assets, "street", Path.GetFileName(name));
        file = File.Exists(at) ? File.ReadAllBytes(at) : null;
        return file == null ? null : new { length = file.Length };
    }
    public void Fill(string name, ITypedArray<byte> to) => to.Write(file, 0, (ulong)file.Length, 0);
    public void Shape(int id, int kind, object at, object n, object uv, object c, int cSize, object index, object bone, object weight, object rest) { }
    public void Parts(int id, string json) { }
    public void Paint(int id, string json) { }
    public void Picture(int id, int w, int h, object orders, string json) { }
    public void Pixels(int id, object data) { }
    public void Dress(int id, object edge, object cloth, object paint, object mask) { }
    public void Sky(string json) { }
    public void Lips(int id, string job, object pcm, double hz) { }
    public void Face(double x, double y, double wide, double high, double square) { }
    public void Log(string s) => Console.WriteLine("# " + s.Replace("\n", " | "));
}

/// One player in the engine Unity uses, without Unity: 60 pictures a second, and told what to do line by line.
/// In: a number, a tab and a bit of JavaScript. Out: the same number, a tab and its answer.
///   net.dll <generated> <assets> [draw]         a player; `draw` also hands over the 3D, `slow`: 30 pictures, `saves=folder`: keeps saves there
///   net.dll <generated> <assets> again <again.js> <folder>   plays recorded calls again: does this computer count the same?
///   net.dll <generated> <assets> game [at=?server=..]       the whole browser game (game.js) instead of only co-op; for ../menus
///   net.dll store                              the saves on disk, with the plug pulled (StoreCheck.cs)
public static partial class Program
{
    /// For ../menus: what else JavaScript finds in `hosts` before the game loads, and what happens after each picture.
    static partial void Before(ScriptObject hosts, V8ScriptEngine js);
    static partial void Each(V8ScriptEngine js, double now);

    static readonly Stopwatch watch = Stopwatch.StartNew();
    static double Now => watch.Elapsed.TotalSeconds;

    public static int Main(string[] a)
    {
        // By itself Windows uses the letters of an old console here, which has no "→".
        var utf8 = new System.Text.UTF8Encoding(false);
        Console.SetOut(new StreamWriter(Console.OpenStandardOutput(), utf8) { AutoFlush = true });
        Console.SetIn(new StreamReader(Console.OpenStandardInput(), utf8));
        if (a[0] == "store") return StoreCheck.Run(a);
        using var js = new V8ScriptEngine();
        using var net = new Sockets();
        js.AddHostObject("host", new Host(a[1]));
        js.Execute("globalThis.hosts = {}");
        ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("net", net);
        var saves = a.FirstOrDefault(x => x.StartsWith("saves="));
        using var store = saves == null ? null : new Store(saves["saves=".Length..]);
        if (store != null) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("store", store);
        Before((ScriptObject)js.Global.GetProperty("hosts"), js);
        var game = a.Contains("game");
        var at = a.FirstOrDefault(x => x.StartsWith("at="));
        if (at != null) js.Execute($"globalThis.at = {{ search: '{at[3..]}' }}");
        var script = game ? "game.js" : "coop.js";
        js.Execute(script, File.ReadAllText(Path.Combine(a[0], script)));
        if (game) js.Execute("game.begin()");
        dynamic coop = js.Global.GetProperty("coop"), stage = js.Global.GetProperty("stage"), play = js.Global.GetProperty("play");
        if (a.Length > 2 && a[2] == "again")
        {
            var play1 = (ScriptObject)js.Evaluate(File.ReadAllText(a[3]));
            var off = 0;
            foreach (var f in Directory.GetFiles(a[4], "*.json").OrderBy(x => x))
            {
                var from = Now;
                var said = (string)play1.Invoke(false, File.ReadAllText(f));
                if (!said.StartsWith("ok")) off++;
                Console.WriteLine($"{said} ({Now - from:0.0} s)");
            }
            Console.WriteLine($"{off} different");
            return off;
        }
        var draw = a.Contains("draw");
        var pace = a.Contains("slow") ? 30.0 : 60.0;
        var asked = new ConcurrentQueue<string>();
        var gone = false;
        new Thread(() =>
        {
            for (string s; (s = Console.ReadLine()) != null;) asked.Enqueue(s);
            gone = true;
        }) { IsBackground = true }.Start();
        Console.WriteLine($"0\tready {watch.ElapsedMilliseconds}");
        var took = new List<double>();
        js.AddHostObject("times", new Func<string>(() =>
        {
            if (took.Count == 0) return "";
            var t = took.OrderBy(x => x).ToList();
            took.Clear();
            return $"{t.Count} pictures, middle {t[t.Count / 2]:0.0} ms, slowest 1% {t[(int)(t.Count * 0.99)]:0.0}, worst {t[^1]:0}";
        }));
        for (double was = Now; !gone;)
        {
            while (asked.TryDequeue(out var s))
            {
                var cut = s.IndexOf('\t');
                object said;
                try { said = js.Evaluate(s[(cut + 1)..]); }
                catch (ScriptEngineException e) { said = "FELL OVER " + e.ErrorDetails.Replace("\n", " | "); }
                Console.WriteLine($"{s[..cut]}\t{(said is Undefined or VoidResult ? "" : said)}");
            }
            var now = Now;
            try
            {
                if (game) stage.draw(now, now - was);
                else if (!(bool)coop.on()) coop.wait(now);
                else if (draw) stage.draw(now, now - was);
                else play.frame(now, now - was);
                Each(js, now);
            }
            catch (ScriptEngineException e) { Console.WriteLine("# FELL OVER " + e.ErrorDetails.Replace("\n", " | ")); }
            took.Add((Now - now) * 1000);
            was = now;
            var left = 1 / pace - (Now - now);
            if (left > 0) Thread.Sleep((int)Math.Ceiling(left * 1000));
        }
        return 0;
    }
}
