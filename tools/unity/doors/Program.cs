using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading;
using Newtonsoft.Json.Linq;
using PaidLeave;
using PaidLeave.Core;
using Clock = PaidLeave.Front.Clock;
using Json = PaidLeave.Front.Json;

namespace PaidLeave
{
    /// In place of the encoder of a Mac or Windows.
    public class FilmFile : IDisposable
    {
        public int Wide, High, Fps, Rate, PictureBits, SoundBits;
        public bool HasSound;
        public string Path;
        public static int Slow;
        public static bool Breaks;
        FileStream to;
        public void Begin() => to = File.Create(Path);
        public void Picture(byte[] bgra, double at) { if (Breaks) throw new IOException("the disk is full"); to.WriteByte(1); }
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
    /// What TapesUnity.cs does.
    sealed class Room : PaidLeave.Replay.ITapes
    {
        readonly Tapes to;
        public Room(Tapes to) => this.to = to;
        public bool Can => true;
        public int Start(int fps, int p, int s, bool sound) => to.Start(fps, p, s, sound);
        public void Stop(int id) => to.Stop(id);
        int PaidLeave.Replay.ITapes.Reel(int wide, int high, int fps, int bits, int tall) => throw new NotSupportedException();
        bool PaidLeave.Replay.ITapes.Room(int id) => true;
        public void Picture(int id, double at, bool scene, double[] o, string[] w, double[] m, string[] mw) => throw new NotSupportedException();
        public void End(int id, bool keep) => throw new NotSupportedException();
        public string Take() => to.Take();
        public void Forget(string path) => to.Forget(path);
    }

    static int bad;
    static void Must(bool ok, string what) { Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {what}"); if (!ok) bad++; }

    static int Main(string[] args)
    {
        var came = new List<(string path, byte[] body)>();
        var (status, answer, wait) = (200, "{\"ok\":true,\"issue\":12}", 0);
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
                    lock (came) came.Add((c.Request.RawUrl, all.ToArray()));
                    Thread.Sleep(wait);
                    c.Response.StatusCode = status;
                    c.Response.Close(Encoding.UTF8.GetBytes(answer), false);
                }
                catch (Exception) { }
        }) { IsBackground = true }.Start();
        (string path, byte[] body)[] Came() { lock (came) { var all = came.ToArray(); came.Clear(); return all; } }

        PaidLeave.Online.Server.Online = $"http://127.0.0.1:{port}/";
        using var store = new Store(Path.Combine(args[0], "saves"));
        store.Set("ci-beta-id", "abcdefgh1234");
        using var posts = new Posts(true);
        using var away = new Reports(true, "Test OS");
        var folder = Path.Combine(args[0], "films");
        var tapes = new Tapes(new Mixer(), folder) { Period = 2, Part = 1 };
        var films = new PaidLeave.Replay.Films(new Room(tapes));
        var wrong = new List<string>();
        var film = new FilmDoor(tapes, films, () => true, wrong.Add);
        var gone = false;
        var door = new ReportDoor(new Desk(posts, store, "Test OS"), away, "abc 2027-01-01", "Unity on Test OS", rec => gone ? null : "{\"whole\":" + rec["film"] + "}", new Outbox(store));
        Clock.Fault = e => Must(false, "nothing goes wrong: " + e);

        var clock = Stopwatch.StartNew();
        var ahead = 0.0;
        void Run(double s, Action each = null)
        {
            for (var to = clock.Elapsed.TotalSeconds + s; clock.Elapsed.TotalSeconds < to; Thread.Sleep(15))
            {
                films.Hear();
                Clock.Ring(clock.Elapsed.TotalMilliseconds + ahead);
                each?.Invoke();
                if (tapes.Wants() is { } w) tapes.Seen(w, tapes.Sheet());
            }
        }
        int Files() => Directory.Exists(folder) ? Directory.GetFiles(folder).Length : 0;

        // ---- The last seconds ----
        void Play() => film.Tick(15, true, false);
        void Pause() => film.Tick(15, true, true);
        PaidLeave.Core.FilmFile got = null;
        var times = 0;
        void Take() { got = null; film.Take(f => { got = f; times++; }); }
        Take();
        Run(0.1);
        Must(times == 1 && got == null && !film.Recording, "before a call there is no film, and that is said");
        Run(0.3, Pause);
        Must(!film.Recording, "a call that starts paused is not filmed yet");
        Run(3.3, Play);
        Must(film.Recording, "a call is filmed");
        Run(0.5, Pause);
        Take();
        Must(got == null, "the film comes later");
        Run(0.3, Pause);
        Must(got != null && got.Ext == "mp4" && got.Seconds > 0.9 && got.Seconds < 2.1 && got.Bytes > 0 && File.Exists(got.Path), $"   with its last seconds ({got?.Seconds})");
        film.Tick(15, false, false);
        Must(!film.Recording && tapes.Rolling == 0, "after the call nothing runs");

        // ---- Whole calls ----
        IReadOnlyList<PaidLeave.Core.FilmFile> all = null;
        Run(2.4, () => film.CallTick(15, false));
        Run(0.4, () => film.CallTick(15, true));
        film.CallTake(x => all = x);
        Run(0.4);
        Must(all?.Count == 3 && Math.Abs(all.Sum(f => f.Seconds) - 2.4) < 0.2 && all[2].Seconds < 0.7, $"a whole call comes in parts, in order, without the pause ({string.Join(" ", all?.Select(f => f.Seconds) ?? new double[0])})");
        all = null;
        film.CallTake(x => all = x);
        Must(all == null, "nobody hears before it is asked to the end");
        Run(0.1);
        Must(all?.Count == 0, "   and without a film the list is empty");
        var had = Files();
        Run(1.3, () => film.CallTick(15, false));
        film.CallStop();
        Run(0.2);
        Must(Files() == had, "a call that was left is thrown away");
        Run(0.4, () => film.CallTick(15, false));
        film.CallTake(x => all = x);
        Run(0.2);
        Must(all.Count == 1, "the next call is filmed again");

        // ---- What goes wrong ----
        PaidLeave.FilmFile.Breaks = true;
        Run(0.4, Play);
        Take();
        Run(0.3, Pause);
        Must(got == null && wrong.Count == 1 && wrong[0].Contains("disk is full"), "a film that failed is none, and the log says why");
        film.Tick(15, false, false);
        PaidLeave.FilmFile.Breaks = false;
        Run(0.4, Play);
        PaidLeave.FilmFile.Slow = 500;
        times = 0;
        had = Files();
        Take();
        ahead = 21000;
        Run(0.1, Pause);
        Must(times == 1 && got == null, "after twenty seconds nobody waits any longer");
        Run(0.8, Pause);
        Must(times == 1 && Files() <= had, "   and when it comes after all it is thrown away");
        PaidLeave.FilmFile.Slow = 0;
        film.Tick(15, false, false);
        for (var i = 0; i < 20; i++)
        {
            Run(0.08, () => film.CallTick(15, false));
            film.CallTake(x => all = x);
            Run(0.06);
        }
        Must(Files() == 16 && File.Exists(all[0].Path), $"sixteen films stay on the disk, the newest too ({Files()})");

        // ---- Reports ----
        Json said = null;
        door.Send("bug", "It broke", Json.Object(("call", "traffic-stop"), ("browser", "x")), r => said = r);
        Run(0.4);
        var one = Came().Single();
        Must(one.path == "/report" && Encoding.UTF8.GetString(one.body) == "{\"kind\":\"bug\",\"text\":\"It broke\",\"context\":{\"call\":\"traffic-stop\",\"browser\":\"Unity on Test OS\"}}", "a report arrives");
        Must(said["ok"].IsTrue && said["issue"].Number == 12, "   and the number of its issue comes back");
        (status, answer) = (503, "{\"ok\":false,\"reason\":\"Not set up.\"}");
        door.Send("rating", "x", null, r => said = r);
        Run(0.4);
        Must(said["ok"].IsFalse && said["reason"].Text == "Not set up.", "the server's no comes back with its reason");
        // Eric's seventh report in ten minutes was refused, and his words were gone (Jan 2).
        Came();
        int Waiting() => new Outbox(store).Count;
        Must(Waiting() == 0, "a report that arrived is not kept, nor a score");
        door.Computer = () => Json.Object(("battery", "4 %"));
        (status, answer) = (429, "{\"ok\":false,\"reason\":\"Too many.\"}");
        door.Send("bug", "The seventh \u201cone\u201d", Json.Object(("call", "traffic-stop")), r => said = r);
        Run(0.4);
        Must(said["ok"].IsFalse && said["kept"].IsTrue && Waiting() == 1, "a report the server refuses for now is kept");
        PaidLeave.Online.Server.Online = "http://127.0.0.1:1/";
        door.Send("bug", "No line", Json.Object(("call", "bar-fight")), r => said = r);
        Run(0.6);
        Must(said["kept"].IsTrue && Waiting() == 2, "   and one without a line to the server");
        PaidLeave.Online.Server.Online = $"http://127.0.0.1:{port}/";
        (status, answer) = (400, "{\"ok\":false,\"reason\":\"Not a report.\"}");
        door.Send("bug", "Never", Json.Object(("call", "x")), r => said = r);
        Run(0.4);
        Must(said["ok"].IsFalse && !said["kept"].IsTrue && Waiting() == 2, "one it will never take is not");
        Must(store.Flush(), "they are on the disk");
        using (var copy = new Store(Path.Combine(args[0], "saves")))
            Must(new Outbox(copy).Count == 2, "   and there when the game starts again");
        Came();
        // The next time the game starts.
        var next = new ReportDoor(new Desk(posts, store, "Test OS"), away, "abc 2027-01-01", "Unity on Test OS", _ => null, new Outbox(store));
        (status, answer) = (429, "{}");
        next.Resend(100, 700);
        Run(0.5);
        Must(Came().Length == 1 && Waiting() == 2, "still refused: asked once, and both stay");
        (status, answer) = (200, "{\"ok\":true,\"issue\":13}");
        Run(3.2);
        var late = Came().Select(c => JObject.Parse(Encoding.UTF8.GetString(c.body))).ToArray();
        Must(late.Length == 2 && Waiting() == 0, $"then both go out by themselves ({late.Length})");
        Must((string)late[0]["text"] == "The seventh \u201cone\u201d" && (string)late[0]["context"]["battery"] == "4 %" && ((string)late[0]["context"]["sentLater"]).StartsWith("written 20") && (string)late[1]["text"] == "No line", "   word for word, in order, and saying when they were written");
        Run(1.6);
        Must(Came().Length == 0, "   once");
        door.Computer = null;
        (status, answer) = (200, "{}");
        door.Count(Json.Object(("type", "session")), true);
        door.Count(Json.Object(("type", "fun"), ("score", 3)), false);
        door.Flush(true);
        Run(0.3);
        one = Came().Single();
        Must(one.path == "/stats" && Encoding.UTF8.GetString(one.body) == "{\"id\":\"abcdefgh1234\",\"events\":[{\"type\":\"session\"}]}", "only numbers the player shares are sent");

        // ---- Films and crashes ----
        string id = "-";
        void Send(double ms) => door.SendFilm("Look", all[0], "a.mp4", Json.Object(("call", "x"), ("seed", Json.Null)), Json.Object(("film", 3)), "x-replay.json.gz", ms, x => id = x);
        Must(!door.Sends, "without an address no film can be sent");
        Send(1000);
        Run(0.1);
        Must(id == null && Came().Length == 0, "   and none is");
        away.Start($"http://key@127.0.0.1:{port}/1", "unity-x");
        Must(door.Sends, "with one it can");
        Send(2000);
        Run(0.5);
        var body = Came().Single().body;
        var text = Encoding.UTF8.GetString(body);
        var tags = (JObject)JObject.Parse(text.Split('\n')[2])["tags"];
        Must(id?.Length == 32 && (string)tags["clip"] == "a.mp4" && (string)tags["call"] == "x" && !tags.ContainsKey("seed"), "the film arrives, with what it is about");
        var gz = Enumerable.Range(0, body.Length - 2).Last(i => body[i] == 0x1f && body[i + 1] == 0x8b && body[i + 2] == 8);
        using (var open = new StreamReader(new GZipStream(new MemoryStream(body, gz, body.Length - gz), CompressionMode.Decompress)))
            Must(open.ReadToEnd() == "{\"whole\":3}", "   and with the whole recording");
        gone = true;
        Send(2000);
        Run(0.5);
        Must(id != null && !Encoding.UTF8.GetString(Came().Single().body).Contains("replay.json"), "a recording that is gone does not stop the film");
        wait = 1500;
        id = "-";
        Send(400);
        Run(1);
        Must(id == null, "one that takes too long counts as not sent");
        Run(1);
        wait = 0;
        Came();
        door.Watch(() => Json.Object(("call", "bar-fight"), ("coop", "room ABCD")));
        Run(2.2);
        away.Crash("Error: a", "");
        Run(0.3);
        text = Encoding.UTF8.GetString(Came().Single().body);
        Must(text.Contains("bar-fight") && !text.Contains("ABCD"), "a crash says which call, and not which room");

        // ---- The log ----
        Must(door.LogTail() == null, "no log yet");
        var me = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        for (var i = 0; i < 50; i++) door.Log($"{i} {me}/saves {new string('x', 600)}");
        var lines = door.LogTail().Split('\n');
        Must(lines.Length == 40 && lines[39].StartsWith("49 ~/saves") && lines.All(l => l.Length == 500 && !l.Contains(me + "/")), "the last forty lines, without the player's folder");

        tapes.Dispose();
        server.Stop();
        Console.WriteLine(bad == 0 ? "All as it should be." : $"{bad} BAD");
        return bad;
    }
}
