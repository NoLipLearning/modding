using System;
using System.IO;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using PaidLeave;
using SkiaSharp;

/// The player of ../net/Net.cs with a screen for the menus: `shot(file)` keeps what is on it as a picture.
public static partial class Program
{
    static MenuSheet menu;
    static Painter shown;
    static string clip = "";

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
        hosts.SetProperty("menu", menu);
        js.AddHostObject("clip", new Func<string>(() => clip));
        js.AddHostObject("sharp", new Action<double>(n => menu.Size = (float)n));
        js.AddHostObject("painted", new Func<string>(() => $"{menu.Painted} painted, the last in {menu.Took:0.0} ms"));
        js.AddHostObject("shot", new Action<string>(file =>
        {
            shown = menu.Turn(true) ?? shown;
            using var bmp = SKImage.FromPixelCopy(new SKImageInfo(shown.Wide, shown.High, SKColorType.Rgba8888, SKAlphaType.Premul), shown.Dots, shown.Wide * 4);
            using var png = bmp.Encode(SKEncodedImageFormat.Png, 100);
            File.WriteAllBytes(file, png.ToArray());
        }));
    }

    static partial void Each(V8ScriptEngine js, double now)
    {
        if (menu.Picked() is { } text) ((dynamic)js.Global.GetProperty("game")).picked(text);
        shown = menu.Turn() ?? shown;
    }
}
