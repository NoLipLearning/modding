using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json.Linq;
using PaidLeave;

namespace PaidLeave
{
    /// In place of the encoder of a Mac or Windows: writes down when its pictures came.
    public class FilmFile : IDisposable
    {
        public int Wide, High, Fps, Rate, PictureBits, SoundBits, Pictures;
        public bool HasSound;
        public string Path;
        public static int Made, Slow;
        FileStream to;
        public void Begin() { Interlocked.Increment(ref Made); to = File.Create(Path); }
        public void Picture(byte[] bgra, double at) { Pictures++; to.WriteByte(1); }
        public void Sound(float[] pairs, int n, double at) { }
        public void Finish() { Thread.Sleep(Slow); to.Dispose(); }
        public void Dispose() => to?.Dispose();
        public static FilmFile Make() => new();
    }
    public sealed class Mixer { public double Rate = 48000; public Action<float[], float[]> Taped; }
    public sealed partial class Tapes
    {
        readonly Dictionary<int, int> clips = new();
        bool Clipping => false;
        void End(int id, bool keep) { }
    }
}

static class Program
{
    static int bad;
    static void Must(bool ok, string what) { Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {what}"); if (!ok) bad++; }

    static readonly List<(string path, string kind, byte[] body)> came = new();
    static (int status, string body) answer = (200, "{\"ok\":true,\"issue\":12}");
    static int wait;

    static int Main(string[] args)
    {
        var port = new Random().Next(20000, 40000);
        var server = new HttpListener();
        server.Prefixes.Add($"http://127.0.0.1:{port}/");
        server.Start();
        new Thread(() =>
        {
            while (server.IsListening)
                try
                {
                    var c = server.GetContext();
                    using var all = new MemoryStream();
                    c.Request.InputStream.CopyTo(all);
                    lock (came) came.Add((c.Request.RawUrl, c.Request.ContentType, all.ToArray()));
                    Thread.Sleep(wait);
                    c.Response.StatusCode = answer.status;
                    c.Response.Close(Encoding.UTF8.GetBytes(answer.body), false);
                }
                catch (Exception) { }
        }) { IsBackground = true }.Start();

        var store = new Store(Path.Combine(args[1], "saves"));
        store.Set("ci-beta-id", "abcdefgh1234");
        var posts = new Posts(true);
        using var reports = new Reports(true, "Test OS, Test card");
        var folder = Path.Combine(args[1], "films");
        // A period of two seconds in place of twenty, and a file of a whole call is one second.
        var tapes = new Tapes(new Mixer(), folder) { Period = 2, Part = 1 };
        using var js = new V8ScriptEngine();
        js.Execute($"globalThis.hosts = {{}}; globalThis.host = {{ Log() {{}} }}; globalThis.document = {{ querySelector: () => null }}; globalThis.server = 'http://127.0.0.1:{port}/report'; globalThis.at = {{ search: '?server=ws://127.0.0.1:{port}/ws', protocol: 'http:', host: 'x' }};");
        var hosts = (ScriptObject)js.Global.GetProperty("hosts");
        hosts.SetProperty("reports", reports);
        hosts.SetProperty("desk", new Desk(posts, store, "Test OS, Test card"));
        hosts.SetProperty("tapes", tapes);
        js.Execute(File.ReadAllText(args[0]));
        var page = (ScriptObject)js.Global.GetProperty("page");
        var clock = Stopwatch.StartNew();
        string Run(double s, Action each = null)
        {
            for (var to = clock.Elapsed.TotalSeconds + s; clock.Elapsed.TotalSeconds < to; Thread.Sleep(15))
            {
                each?.Invoke();
                if (tapes.Wants() is { } w) tapes.Seen(w, tapes.Sheet());
                page.InvokeMethod("tick", clock.Elapsed.TotalSeconds);
            }
            return (string)page.InvokeMethod("said");
        }
        string[] Bodies() { lock (came) { var all = came.Select(c => Encoding.UTF8.GetString(c.body)).ToArray(); came.Clear(); return all; } }

        // ---- Reports and numbers ----
        var theirs = ((string)page.InvokeMethod("theirs")).Split('\n');
        page.InvokeMethod("ours");
        var waiting = Run(1.5);
        var ours = Bodies();
        Must(ours.Length == theirs.Length && ours.OrderBy(x => x).SequenceEqual(theirs.OrderBy(x => x)), $"the server gets the same {theirs.Length} reports and batches of numbers, letter for letter");
        if (bad > 0) Console.WriteLine($"  C#:\n{string.Join("\n", ours)}\n  TypeScript:\n{string.Join("\n", theirs)}");
        Must(waiting == "waiting 1\nwaiting 0", "with the numbers turned off nothing is counted, and what waited is dropped");
        var n = 0;
        foreach (var (status, body) in new[] { (200, "{\"ok\":true,\"issue\":12}"), (200, "{\"ok\":true}"), (200, "{\"ok\":true,\"issue\":null}"), (503, "{\"ok\":false,\"reason\":\"Reports are not set up on this server yet.\"}"), (502, "<html>"), (200, "{\"ok\":false}"), (429, "{\"ok\":true}") })
        {
            answer = (status, body);
            page.InvokeMethod("ask", ++n);
            var a = Run(0.35);
            page.InvokeMethod("asked", n, status, body);
            var b = Run(0.02);
            Must(a != "" && a == b, $"the same is made of the answer {status} {body}");
            if (a != b) Console.WriteLine($"  C# {a}\n  TypeScript {b}");
        }
        answer = (200, "{\"ok\":true,\"issue\":12}");
        Bodies();
        store.Remove("ci-beta-id");
        new Desk(posts, store, "").Count("http://127.0.0.1:1/stats", "{}", true);
        var fresh = new Desk(posts, store, "");
        fresh.Count("", "{\"type\":\"session\"}", true);
        fresh.Flush($"http://127.0.0.1:{port}/stats", true);
        Must(Regex.IsMatch(store.Get("ci-beta-id") ?? "", "^[a-z0-9]{12}$"), "a new player gets a made-up name, and keeps it");
        posts.Dispose();
        Must(Bodies().Length == 1, "the last numbers still leave when the game ends");
        Must(Desk.FileName("mp4", new DateTime(2026, 12, 19, 0, 42, 7)) == "paid-leave-bug-2026-12-19-004207.mp4", "the name of the file");

        // ---- The last seconds ----
        int Files() => Directory.Exists(folder) ? Directory.GetFiles(folder).Length : 0;
        double Secs(string s) => double.Parse(Regex.Match(s, "\"seconds\":([0-9.]+)").Groups[1].Value);
        page.InvokeMethod("begin");
        void Play() => page.InvokeMethod("play", true, false);
        void Pause() => page.InvokeMethod("play", true, true);
        var takes = 0;
        foreach (var at in new[] { 0.6, 1.5, 3.3, 5.2 })
        {
            FilmFile.Made = 0;
            Run(at, Play);
            var files = Files();
            page.InvokeMethod("take");
            var got = Secs(Run(0.3, Pause));
            Must(at < 1 ? Math.Abs(got - at) < 0.1 : got > 0.9 && got < 2.1, $"after {at} s of play the film has {got} s of them (between half of 2 and 2)");
            Must(FilmFile.Made <= 2 + Math.Ceiling(at) && files - takes++ <= 2, $"   made of {FilmFile.Made} films, of which {files} on the disk");
            page.InvokeMethod("play", false, false);
            Run(0.1);
        }
        Must(!(bool)page.InvokeMethod("recording") && tapes.Rolling == 0, "after the call nothing runs any more");
        page.InvokeMethod("take");
        Must(Run(0.1) == "clip null", "   and there is nothing to send");
        Run(0.7, Play);
        Run(1.5, Pause);
        page.InvokeMethod("take");
        Must(Math.Abs(Secs(Run(0.2, Pause)) - 0.7) < 0.12, "a pause does not count");
        page.InvokeMethod("play", false, false);

        // ---- A whole call ----
        void Rate() => page.InvokeMethod("rate", false);
        Run(2.4, Rate);
        Run(0.5, () => page.InvokeMethod("rate", true));
        FilmFile.Slow = 300;
        page.InvokeMethod("takeCall");
        var parts = Regex.Matches(Run(0.6), "\"seconds\":([0-9.]+)").Select(m => double.Parse(m.Groups[1].Value)).ToArray();
        Must(parts.Length == 3 && Math.Abs(parts.Sum() - 2.4) < 0.15 && parts[2] < 0.6, $"a long call comes in several films, in order, without the pause ({string.Join(" ", parts)})");
        FilmFile.Slow = 0;
        page.InvokeMethod("takeCall");
        Must(Run(0.1) == "call []", "   once");
        var had = Files();
        Run(1.4, Rate);
        page.InvokeMethod("stopCall");
        Run(0.2);
        Must(Files() == had, "one that was left halfway is thrown away");

        // ---- Sentry ----
        Must(!(bool)page.InvokeMethod("hosted"), "without an address nothing is told of crashes");
        reports.Crash("x: y", "");
        Run(0.2);
        Must(Bodies().Length == 0, "   and none is sent");
        reports.Start($"http://key@127.0.0.1:{port}/1", "unity-x");
        Must((bool)page.InvokeMethod("hosted"), "with one they are");
        page.InvokeMethod("watch");
        Run(2.2);
        for (var i = 0; i < 2; i++) reports.Crash("TypeError: a", "at " + Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) + "/x.js");
        Run(0.3);
        var crash = Bodies();
        var e = JObject.Parse(crash[0].Split('\n')[2]);
        Must(crash.Length == 1 && (string)e["tags"]["call"] == "traffic-stop" && (string)e["tags"]["seed"] == "7" && (int)e["extra"]["fps"] == 60, "a crash is told once, with the call and the seed");
        Must(!crash[0].Contains("ABCD") && (string)e["extra"]["stack"] == "at ~/x.js", "   and without the room or the player's folder");
        Run(1.2, Play);
        page.InvokeMethod("film");
        Must(Run(0.6, Pause) == "film true", "the film arrives");
        byte[] whole; lock (came) { whole = came.Single().body; came.Clear(); }
        var gz = Enumerable.Range(0, whole.Length - 2).Last(i => whole[i] == 0x1f && whole[i + 1] == 0x8b && whole[i + 2] == 8);
        using (var open = new StreamReader(new GZipStream(new MemoryStream(whole, gz, whole.Length - gz), CompressionMode.Decompress)))
            Must(open.ReadToEnd() == "{\"a\":\"é\",\"b\":[1,2]}", "   with what everybody did in it, squeezed");
        page.InvokeMethod("play", false, false);

        // A slow line: the time belongs to whoever sends.
        wait = 1500;
        File.WriteAllText(Path.Combine(folder, "a.mp4"), "x");
        int Came(double s) { var id = reports.Film("w", Path.Combine(folder, "a.mp4"), "a.mp4", "{}", "", "", s); int t; while ((t = reports.Took(id)) == 0) Thread.Sleep(20); return t; }
        Must(Came(0.5) == 2 && Came(5) == 1, "a slow line gets the time it was given");
        tapes.Dispose();
        store.Dispose();
        server.Stop();
        Console.WriteLine(bad == 0 ? "All as it should be." : $"{bad} BAD");
        return bad;
    }
}
