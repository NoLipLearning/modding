using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using PaidLeave;

/// Runs today's play.ts in the JavaScript engine Unity uses, without Unity, with the fixed script of
/// packages/unity/build/check.mjs. See check.mjs beside this file.
public sealed class Host
{
    readonly string assets;
    byte[] file;
    public readonly SortedDictionary<string, int> said = new();
    public Host(string at) => assets = at;
    public object Bytes(string name)
    {
        var at = Path.Combine(assets, Path.GetFileName(name));
        if (!File.Exists(at)) at = Path.Combine(assets, "street", Path.GetFileName(name));
        file = File.Exists(at) ? File.ReadAllBytes(at) : null;
        if (file == null) Log("missing file " + name);
        return file == null ? null : new { length = file.Length };
    }
    public void Fill(string name, ITypedArray<byte> to) => to.Write(file, 0, (ulong)file.Length, 0);
    /// The 3D picture, as Stage.cs gets it. Here it is only counted.
    public int shapes, pictures;
    public void Shape(int id, int kind, object at, object n, object uv, object c, int cSize, object index, object bone, object weight, object rest) => shapes++;
    public void Parts(int id, string json) { }
    public void Paint(int id, string json) { }
    public void Picture(int id, int w, int h, object orders, string json) => pictures++;
    public void Pixels(int id, object data) { }
    public void Lips(int id, string job, object pcm, double hz) { }
    public void Log(string s) => said[s] = said.GetValueOrDefault(s) + 1;
}

public static class Program
{
    static readonly CultureNeutral json = new();
    sealed class CultureNeutral { public string Press(int t)
    {
        var p = new StringBuilder("{\"yaw\":3.0,\"pitch\":0");
        if (t > 60 && t < 180) p.Append(",\"move\":{\"x\":0,\"z\":1}");
        if (t == 300) p.Append(",\"line\":\"out\"");
        if (t == 600) p.Append(",\"line\":\"hands\"");
        if (t == 700) p.Append(",\"weapon\":2");
        if (t > 750 && t % 150 == 0) p.Append(",\"fire\":true");
        return p.Append('}').ToString();
    } }

    static ScriptObject play, stage;
    static readonly Stopwatch watch = Stopwatch.StartNew();
    static double now, from;
    const double Tick = 1.0 / 30;
    static readonly List<double> ms = new();
    static bool draw;

    static Recorder hud;

    static bool Picture(double dt)
    {
        from = watch.Elapsed.TotalMilliseconds;
        if (draw) stage.InvokeMethod("draw", now += dt, dt);
        else play.InvokeMethod("frame", now += dt, dt);
        ms.Add(watch.Elapsed.TotalMilliseconds - from);
        hud?.Shown();
        return (bool)play.InvokeMethod("over");
    }

    static string Times()
    {
        var first = ms[0];
        var rest = ms.Skip(1).OrderBy(x => x).ToList();
        ms.Clear();
        return $"first picture {first:0} ms, then middle {rest[rest.Count / 2]:0.00}, slowest 1% {rest[(int)(rest.Count * 0.99)]:0.0}, worst {rest[^1]:0}, over 16 ms: {rest.Count(x => x > 16)} of {rest.Count}";
    }

    /// play.dll <generated> <assets> script <pictures a tick> [draw]     the fixed script, all four drivers
    /// add: hud <fonts> <out> <size> <every>            also paints the display and keeps every so many pictures; below 0, it paints only those
    /// play.dll <generated> <assets> keys <seconds> <out.json> [call]    every call, somebody mashing real keys
    public static void Main(string[] a)
    {
        using var js = new V8ScriptEngine();
        var host = new Host(a[1]);
        js.AddHostObject("host", host);
        js.Execute("play.js", File.ReadAllText(Path.Combine(a[0], "play.js")));
        (play, stage) = ((ScriptObject)js.Global.GetProperty("play"), (ScriptObject)js.Global.GetProperty("stage"));
        var at = Array.IndexOf(a, "hud");
        if (at > 0)
        {
            foreach (var f in Directory.GetFiles(a[at + 1], "*.ttf"))
            {
                var name = Path.GetFileNameWithoutExtension(f);
                var cut = name.LastIndexOf('-');
                Letters.Add(name[..cut] switch { "barlow-condensed" => "Barlow Condensed", "ibm-plex-mono" => "IBM Plex Mono", _ => "Barlow" }, int.Parse(name[(cut + 1)..]), File.ReadAllBytes(f));
            }
            hud = new Recorder(a[at + 2], float.Parse(a[at + 3]), int.Parse(a[at + 4]));
            js.Execute("globalThis.hosts = {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("hud", hud);
            a = a[..at];
        }
        play.InvokeMethod("load", File.ReadAllText(Path.Combine(a[0], "content.json")));
        Console.WriteLine($"# loaded in {watch.ElapsedMilliseconds} ms");
        if (a[2] == "keys") Keys(double.Parse(a[3]), a[4], a.Length > 5 ? a[5] : null);
        else Script(int.Parse(a[3]), a.Contains("draw"));
        hud?.Done();
        if (draw) Console.WriteLine($"# handed over {host.shapes} shapes and {host.pictures} painted pictures");
        foreach (var (s, n) in host.said) Console.WriteLine($"# {n}x {s[..Math.Min(600, s.Length)]}");
    }

    static void Script(int per, bool all)
    {
        draw = all;
        foreach (var seed in new[] { 7, 8, 11, 12 })
        {
            from = watch.Elapsed.TotalMilliseconds;
            play.InvokeMethod("start", "traffic-stop", seed);
            var open = watch.Elapsed.TotalMilliseconds - from;
            for (var t = 0; t < 1800; t++)
            {
                play.InvokeMethod("press", json.Press(t));
                for (var i = 0; i < per; i++) Picture(Tick / per);
            }
            Console.WriteLine($"{seed} {play.InvokeMethod("hash")}  opened {open:0} ms, {Times()}");
        }
    }

    static readonly string[] Codes = { "KeyW", "KeyW", "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "KeyF", "KeyF", "KeyQ", "KeyQ", "KeyQ", "KeyG", "KeyE", "KeyR", "KeyC", "KeyL", "KeyT", "KeyV", "KeyB", "KeyH", "KeyJ", "KeyK", "KeyM", "KeyN", "KeyP", "KeyX", "KeyY", "KeyZ", "Space", "Digit1", "Digit2", "Digit3", "Digit4", "Tab" };

    /// Every call, played by somebody who hits everything. Pictures come at an uneven pace, as they really do.
    static void Keys(double seconds, string to, string only)
    {
        var lines = new List<string>();
        foreach (var call in ((string)play.InvokeMethod("calls")).Split(','))
        {
            if (only != null && only != call) continue;
            var dice = new Random(call.Length * 31 + call[0]);
            var seed = dice.Next(1, 500);
            var fell = "";
            try
            {
                play.InvokeMethod("start", call, seed);
                var down = new Dictionary<string, double>();
                var over = false;
                for (double t = 0; t < seconds && !over;)
                {
                    var dt = dice.Next(6, 25) / 1000.0;
                    t += dt;
                    if (dice.NextDouble() < 0.06) { var k = Codes[dice.Next(Codes.Length)]; if (down.TryAdd(k, t + dice.NextDouble() * dice.NextDouble() * 2.5)) play.InvokeMethod("key", k, true); }
                    foreach (var k in down.Where(x => x.Value < t).Select(x => x.Key).ToList()) { down.Remove(k); play.InvokeMethod("key", k, false); }
                    if (dice.NextDouble() < 0.3) play.InvokeMethod("move", dice.Next(-60, 61), dice.Next(-12, 13));
                    if (dice.NextDouble() < 0.02) { play.InvokeMethod("button", 0, true); play.InvokeMethod("button", 0, false); }
                    if (dice.NextDouble() < 0.02) play.InvokeMethod("scroll", dice.Next(2) * 2 - 1);
                    if (dice.NextDouble() < 0.01) play.InvokeMethod("button", 2, dice.Next(2) == 0);
                    over = Picture(dt);
                }
                foreach (var k in down.Keys) play.InvokeMethod("key", k, false);
            }
            catch (ScriptEngineException e) { fell = e.ErrorDetails; }
            Console.WriteLine($"{call} {seed} {play.InvokeMethod("hash")} {(fell == "" ? Times() : "FELL OVER " + fell)}");
            ms.Clear();
            lines.Add($"{{\"call\":\"{call}\",\"seed\":{seed},\"fell\":{(fell == "" ? "false" : "true")},\"hash\":\"{play.InvokeMethod("hash")}\",\"log\":{play.InvokeMethod("log")}}}");
        }
        File.WriteAllText(to, "[" + string.Join(",\n", lines) + "]");
    }
}

/// The display, painted as in Unity, with every so many pictures kept for hud.mjs to paint again in a browser.
public sealed class Recorder
{
    readonly HudSheet display;
    readonly string to;
    readonly int every;
    readonly List<double> took = new();
    readonly Dictionary<(string, string), double> widths = new();
    int n, kept;

    public Recorder(string to, float size, int every)
    {
        Directory.CreateDirectory(to);
        (this.to, this.every, display) = (to, every, new HudSheet(size));
    }

    public double Wide(string font, string text) => widths[(font, text)] = display.Wide(font, text);

    readonly List<string> words = new();
    double[] orders;
    public void Picture(ITypedArray<double> o, string more, bool fresh)
    {
        if (fresh) words.Clear();
        if (more.Length > 0) words.AddRange(more.Split('\u0001'));
        display.Take(orders = o.ToArray(), more, fresh);
    }

    public void Shown()
    {
        var keep = n++ % Math.Abs(every) == 0;
        if (!keep && every < 0) return;
        var was = display.Painted;
        var p = display.Turn(true);
        if (display.Painted > was) took.Add(display.Took);
        if (!keep || p == null) return;
        File.WriteAllText($"{to}/{kept}.json", System.Text.Json.JsonSerializer.Serialize(new { w = p.Wide, h = p.High, size = display.Size, orders, words }));
        var dots = new byte[p.Wide * p.High * 4];
        System.Runtime.InteropServices.Marshal.Copy(p.Dots, dots, 0, dots.Length);
        File.WriteAllBytes($"{to}/{kept}.dots", dots);
        kept++;
    }

    public void Done()
    {
        took.Sort();
        Console.WriteLine($"# display: {display.Came} pictures, {display.Painted} painted; middle {took[took.Count / 2]:0.00} ms, slowest 1% {took[(int)(took.Count * 0.99)]:0.0}, worst {took[^1]:0.0}; {kept} kept");
        File.WriteAllText($"{to}/widths.json", System.Text.Json.JsonSerializer.Serialize(widths.Select(x => new object[] { x.Key.Item1, x.Key.Item2, x.Value })));
    }
}
