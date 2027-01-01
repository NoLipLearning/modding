using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using PaidLeave;
using SkiaSharp;

/// The player of ../net/Net.cs with a screen for the menus: `shot(file)` keeps what is on it as a picture.
public static partial class Program
{
    static MenuSheet menu;
    static Listener ears;
    static SoundCard sound;
    static double heard;
    static Painter shown;
    static string clip = "";
    /// In place of FilmsUnity.cs: every film stands still at the same moment, which is a picture in the folder FILMS.
    static readonly Dictionary<int, (string file, bool plays, bool told)> rolls = new();
    static readonly HudSheet display = new(1);
    static string rolling = "[]";
    /// Not one of the films will open.
    static bool broken;

    static void Rolling(string all)
    {
        rolling = all;
        var now = JsonDocument.Parse(all).RootElement.EnumerateArray().ToDictionary(f => f.GetProperty("roll").GetInt32());
        foreach (var id in rolls.Keys.Where(id => !now.ContainsKey(id)).ToList()) rolls.Remove(id);
        foreach (var (id, f) in now)
        {
            var plays = f.GetProperty("plays").GetBoolean();
            var name = Path.GetFileNameWithoutExtension(f.GetProperty("file").GetString());
            rolls[id] = (name, plays, plays && rolls.TryGetValue(id, out var r) && r.told);
        }
    }

    static SKBitmap Behind(SKImage page)
    {
        var both = new SKBitmap(new SKImageInfo(page.Width, page.Height, SKColorType.Rgba8888, SKAlphaType.Premul));
        using var c = new SKCanvas(both);
        c.Clear();
        foreach (var p in JsonDocument.Parse(menu.Where).RootElement.EnumerateArray())
        {
            if (!rolls.TryGetValue(p[0].GetInt32(), out var r)) continue;
            SKRect Four(int i) => SKRect.Create((float)p[i].GetDouble() * page.Width, (float)p[i + 1].GetDouble() * page.Height, (float)p[i + 2].GetDouble() * page.Width, (float)p[i + 3].GetDouble() * page.Height);
            using var film = SKImage.FromEncodedData(Path.Combine(Environment.GetEnvironmentVariable("FILMS"), r.file + ".png"));
            var at = Four(1);
            var k = Math.Max(at.Width / film.Width, at.Height / film.Height);
            c.Save();
            c.ClipRect(Four(5));
            c.DrawImage(film, SKRect.Create(at.MidX - film.Width * k / 2, at.MidY - film.Height * k / 2, film.Width * k, film.Height * k), new SKSamplingOptions(SKFilterMode.Linear));
            c.Restore();
        }
        c.DrawImage(page, 0, 0);
        return both;
    }

    static partial void Before(ScriptObject hosts, V8ScriptEngine js)
    {
        foreach (var f in Directory.GetFiles(Environment.GetEnvironmentVariable("FONTS"), "*.ttf"))
        {
            var n = Path.GetFileNameWithoutExtension(f);
            var cut = n.LastIndexOf('-');
            Letters.Add(n[..cut] switch { "barlow-condensed" => "Barlow Condensed", "barlow" => "Barlow", _ => "IBM Plex Mono" }, int.Parse(n[(cut + 1)..]), File.ReadAllBytes(f));
        }
        // The pictures come from the browser game's own folder, and what is saved goes to the folder for the check.
        var site = Environment.GetEnvironmentVariable("SITE");
        var made = Environment.GetEnvironmentVariable("DOWNLOADS");
        menu = new MenuSheet(s => clip = s, () => clip)
        {
            File = f => File.Exists(Path.Combine(site, f)) ? File.ReadAllBytes(Path.Combine(site, f)) : null,
            Downloads = made,
            Ask = () => Path.Combine(made, "picked.json"),
        };
        if (Environment.GetEnvironmentVariable("FILMS") != null) (menu.Rolls, menu.Rolling) = (true, Rolling);
        hosts.SetProperty("menu", menu);
        hosts.SetProperty("hud", display);
        Native(hosts, js);
        // As `--native-hud` does it (HudUnity.Native).
        js.AddHostObject("nativeHud", new Action(() =>
        {
            PaidLeave.Front.Pen.Wide = display.Wide;
            PaidLeave.Front.Pen.Forget();
            hosts.SetProperty("display", new PaidLeave.Front.PlayDisplay(display.Take, menu.Below));
        }));
        // Unity's own mixer, with nobody listening and no recordings: only what the game makes itself.
        sound = new SoundCard(made, 48000, null);
        sound.Mixer.Log = s => Console.WriteLine("FELL OVER sound: " + s);
        hosts.SetProperty("sound", sound);
        js.AddHostObject("tear", new Action(() => broken = true));
        js.AddHostObject("films", new Func<string>(() => rolling));
        if (Environment.GetEnvironmentVariable("SIDE") is { } code)
        {
            var side = new Side(File.ReadAllText(code));
            hosts.SetProperty("side", side);
            js.AddHostObject("fault", new Func<string>(() => side.Fault));
        }
        var mic = new SpokenTo();
        ears = new Listener(mic, Environment.GetEnvironmentVariable("LISTENER"));
        hosts.SetProperty("mic", ears);
        js.AddHostObject("mic", mic);
        js.AddHostObject("clip", new Func<string>(() => clip));
        js.AddHostObject("sharp", new Action<double>(n => menu.Size = (float)n));
        js.AddHostObject("painted", new Func<string>(() => $"{menu.Painted} painted, the last in {menu.Took:0.0} ms"));
        js.AddHostObject("heap", new Func<string>(() => $"{js.GetRuntimeHeapInfo().UsedHeapSize / 1e6:0} MB of JavaScript, {Environment.WorkingSet / 1e6:0} MB in all"));
        js.AddHostObject("shot", new Action<string>(file =>
        {
            shown = menu.Turn(true) ?? shown;
            // Without a page on the screen Unity's display is what there is to see (HudUnity.cs).
            if (!(doors != null ? PaidLeave.Front.PageWindow.Painted : (bool)((dynamic)js.Global.GetProperty("game")).shows())) shown = display.Turn(true) ?? shown;
            using var bmp = SKImage.FromPixelCopy(new SKImageInfo(shown.Wide, shown.High, SKColorType.Rgba8888, SKAlphaType.Premul), shown.Dots, shown.Wide * 4);
            using var both = Behind(bmp);
            using var png = both.Encode(SKEncodedImageFormat.Png, 100);
            File.WriteAllBytes(file, png.ToArray());
        }));
    }

    static partial void Each(V8ScriptEngine js, double now)
    {
        var due = (int)Math.Min(4800, (now - heard) * 48000);
        heard = now;
        if (due > 0) sound.Mixer.Fill(new float[due * 2], 2);
        if (doors != null) NativeTurn(now);
        if (menu.Picked() is { } text) ((dynamic)js.Global.GetProperty("game")).picked(text);
        foreach (var (id, r) in rolls.ToList())
            if (r.plays && !r.told)
            {
                rolls[id] = (r.file, true, true);
                ((dynamic)js.Global.GetProperty("game")).roll(id, broken ? "error" : "playing");
            }
        shown = menu.Turn() ?? shown;
    }
}

/// In place of MicUnity.cs: a microphone that hears a file, 48,000 samples a second, as fast as somebody says it.
public sealed class SpokenTo : IMic
{
    readonly System.Diagnostics.Stopwatch watch = new();
    float[] now = Array.Empty<float>();
    long gone, from;
    public string State => !on ? "asking" : answer;
    public string answer = "on";
    public bool on;
    public int Rate => 48000;
    public int opened;
    public void Open() { on = true; opened++; watch.Restart(); (gone, from, now) = (0, 0, Array.Empty<float>()); }
    public void Close() { on = false; watch.Stop(); }
    public void say(string file)
    {
        var b = File.ReadAllBytes(file);
        var pcm = new float[b.Length / 4];
        Buffer.BlockCopy(b, 0, pcm, 0, pcm.Length * 4);
        (now, from) = (pcm, gone);
    }
    public int Read(float[] to)
    {
        if (!on) return 0;
        var n = (int)Math.Min(to.Length, (long)(watch.Elapsed.TotalSeconds * Rate) - gone);
        for (var i = 0; i < n; i++, gone++) to[i] = gone - from < now.Length ? now[gone - from] : 0;
        return n;
    }
}
