using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.Json;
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
    public void Dress(int id, object edge, object cloth, object paint, object mask) { }
    public void Face(double x, double y, double wide, double high, double square) { }
    public void Sky(string json) { }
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

    static V8ScriptEngine js;
    static ScriptObject play, stage;
    static readonly Stopwatch watch = Stopwatch.StartNew();
    static double now, from;
    const double Tick = 1.0 / 30;
    static readonly List<double> ms = new();
    static bool draw;

    /// SLOW=100 says which pictures took longer than that (in ms), and WHY=file keeps what the engine was busy with: `why.mjs <file>` reads it.
    static readonly double slow = double.Parse(Environment.GetEnvironmentVariable("SLOW") ?? "0");
    static readonly List<double[]> spans = new();
    static double began;
    static readonly string why = Environment.GetEnvironmentVariable("WHY");
    static Recorder hud;
    static SoundCheck sound;

    static bool Picture(double dt)
    {
        // three.js numbers its things with the same dice: a thing less would change everything after it.
        if (effects != null) js.Invoke("shake", ++shown);
        from = watch.Elapsed.TotalMilliseconds;
        if (draw) stage.InvokeMethod("draw", now += dt, dt);
        else play.InvokeMethod("frame", now += dt, dt);
        ms.Add(watch.Elapsed.TotalMilliseconds - from);
        if (slow > 0 && ms[^1] > slow) Console.WriteLine($"# {ms[^1]:0} ms: picture {ms.Count}");
        if (slow > 0 && ms[^1] > slow) spans.Add(new[] { ms.Count, from - began, ms[^1] });
        if (draw && effects != null && ms.Count % 10 == 0) Sum();
        hud?.Shown();
        sound?.Shown(dt);
        return (bool)play.InvokeMethod("over");
    }

    /// EFFECTS=on: water on the ground, hits and the rest of fire, and every other `ViewPass` that needs no Unity, as Game.cs has them.
    /// EFFECTS=none: only the dice, so nearly all is worked out as in the browser. EFFECTS=long: as `on`, with --old-calls. EFFECTS=old: only the others, by the long way, as it was before. The dice of the pictures are fixed then,
    /// and a sum over all that is handed over to be drawn says whether two runs drew the same.
    static readonly string effects = Environment.GetEnvironmentVariable("EFFECTS");
    static int shown;
    static ulong sum = 14695981039346656037;
    static void Effects(ScriptObject hosts)
    {
        if (effects == null) return;
        js.Execute("{ let dice = 7; Math.random = () => ((dice = (dice * 48271) % 2147483647) / 2147483647); globalThis.shake = (n) => void (dice = 7 + n); }");
        if (effects == "none") return;
        hosts.SetProperty("tasers", new Tasers());
        hosts.SetProperty("falls", new Falls());
        hosts.SetProperty("ground", new GroundEffects());
        hosts.SetProperty("stride", new Stride());
        hosts.SetProperty("animals", new AnimalMotion());
        hosts.SetProperty("breakables", new Breakables());
        hosts.SetProperty("microFX", new SmallEffects());
        hosts.SetProperty("balance", new BalanceHost());
        hosts.SetProperty("grip", new GripHost());
        hosts.SetProperty("faceMotion", new FaceHost());
        if (effects == "on") hosts.SetProperty("quick", new QuickCalls());
        if (effects == "old") return;
        hosts.SetProperty("water", new WaterHost());
        hosts.SetProperty("hits", new HitHost());
        hosts.SetProperty("fireFX", new FireHost());
    }
    static void Sum()
    {
        var all = ((ITypedArray<float>)stage.InvokeMethod("out")).ToArray();
        foreach (var x in System.Runtime.InteropServices.MemoryMarshal.Cast<float, uint>(all)) sum = (sum ^ x) * 1099511628211;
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
    /// add, last: sound <folder of recordings> <public folder of the browser game> <heads file> <out>    also mixes the sound
    /// play.dll <generated> <assets> calls <folder> <call> ...           what calls.mjs wrote down, played again
    /// play.dll <generated> <assets> keys <seconds> <out.json> [call]    every call, somebody mashing real keys
    public static void Main(string[] a)
    {
        js = new V8ScriptEngine();
        var host = new Host(a[1]);
        js.AddHostObject("host", host);
        // CARS=0 leaves the cars as the browser has them.
        js.Execute("globalThis.hosts ??= {}");
        var cars = Environment.GetEnvironmentVariable("CARS") == "0" ? null : new Cars();
        if (cars != null) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("cars", cars);
        var crumple = cars == null ? null : new Crumple();
        if (crumple != null) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("crumple", crumple);
        Effects((ScriptObject)js.Global.GetProperty("hosts"));
        js.Execute("play.js", File.ReadAllText(Path.Combine(a[0], "play.js")));
        (play, stage) = ((ScriptObject)js.Global.GetProperty("play"), (ScriptObject)js.Global.GetProperty("stage"));
        var at = Array.IndexOf(a, "sound");
        if (at > 0)
        {
            sound = new SoundCheck(a[at + 1], a[at + 2], a[at + 3], a[at + 4]);
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("sound", sound.Card);
            // NATIVE=1 makes the sounds in C#, NATIVE=town only the town's own noises.
            if (Environment.GetEnvironmentVariable("NATIVE") is { Length: > 0 } native)
            {
                var dice = 7L;
                var audio = new NativeSound(sound.Card, native != "town", () => (dice = dice * 48271 % 2147483647) / 2147483647.0);
                audio.Engine.Wrong = e => Console.WriteLine("# WRONG " + e);
                audio.Calls.Asked = name => sound.Asked[name] = sound.Asked.GetValueOrDefault(name) + 1;
                ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("audio", audio);
            }
            a = a[..at];
        }
        at = Array.IndexOf(a, "hud");
        if (at > 0)
        {
            foreach (var f in Directory.GetFiles(a[at + 1], "*.ttf"))
            {
                var name = Path.GetFileNameWithoutExtension(f);
                var cut = name.LastIndexOf('-');
                Letters.Add(name[..cut] switch { "barlow-condensed" => "Barlow Condensed", "ibm-plex-mono" => "IBM Plex Mono", _ => "Barlow" }, int.Parse(name[(cut + 1)..]), File.ReadAllBytes(f));
            }
            hud = new Recorder(a[at + 2], float.Parse(a[at + 3]), int.Parse(a[at + 4]));
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("hud", hud);
            a = a[..at];
        }
        at = Array.IndexOf(a, "video");
        if (at > 0) (film, a) = (a[at + 1], a[..at]);
        play.InvokeMethod("load", File.ReadAllText(Path.Combine(a[0], "content.json")));
        Console.WriteLine($"# loaded in {watch.ElapsedMilliseconds} ms");
        if (why != null) { began = watch.Elapsed.TotalMilliseconds; js.BeginCpuProfile("play", V8CpuProfileFlags.EnableSampleCollection); }
        if (a[2] == "keys") Keys(double.Parse(a[3]), a[4], a.Length > 5 ? a[5] : null);
        else if (a[2] == "calls") Calls(a[3], a[4..]);
        else Script(int.Parse(a[3]), a.Contains("draw"));
        if (film != null) Film(film);
        if (why != null) File.WriteAllText(why, $"{{\"slow\":{JsonSerializer.Serialize(spans)},\"profile\":{js.EndCpuProfile("play").ToJson()}}}");
        hud?.Done();
        sound?.Done();
        if (cars != null) Console.WriteLine("# " + cars.Told + "; " + crumple.Told);
        if (draw) Console.WriteLine($"# handed over {host.shapes} shapes and {host.pictures} painted pictures");
        foreach (var (s, n) in host.said) if (!s.StartsWith("missing file") && !s.StartsWith("asset not loaded")) Console.WriteLine($"# {n}x {s[..Math.Min(600, s.Length)]}");
    }

    static string film;
    /// Watches the video of the call that was just played, as `video.mjs` asks for it in <folder>/job.json.
    static void Film(string to)
    {
        var video = (ScriptObject)js.Global.GetProperty("video");
        var job = JsonDocument.Parse(File.ReadAllText(to + "/job.json")).RootElement;
        File.WriteAllText(to + "/recording.json", (string)video.InvokeMethod("recording"));
        js.Execute("play.settings('{\"faceBlur\":" + job.GetProperty("blur").GetRawText() + "}'); let dice = 7; Math.random = () => ((dice = (dice * 48271) % 2147483647) / 2147483647)");
        ms.Clear();
        video.InvokeMethod("note"); // what was heard before
        from = watch.Elapsed.TotalMilliseconds;
        if (!(bool)video.InvokeMethod("watch")) throw new Exception("no video");
        var open = watch.Elapsed.TotalMilliseconds - from;
        var notes = new List<string>();
        double dt = job.GetProperty("dt").GetDouble(), spent = 0;
        var (n, every, gone, faces) = (job.GetProperty("n").GetInt32(), job.GetProperty("every").GetInt32(), 0, 0);
        for (var i = 0; i < n; i++)
        {
            foreach (var d in job.GetProperty("doing").EnumerateArray().Where(d => d.GetProperty("at").GetInt32() == i))
            {
                if (d.TryGetProperty("seek", out var v)) video.InvokeMethod("seek", v.GetDouble());
                if (d.TryGetProperty("view", out v)) video.InvokeMethod("view", v.GetString());
                if (d.TryGetProperty("key", out v)) { play.InvokeMethod("key", v.GetString(), true); play.InvokeMethod("key", v.GetString(), false); }
                if (d.TryGetProperty("mouse", out v)) video.InvokeMethod("mouse", v[0].GetDouble(), v[1].GetDouble(), v[2].GetBoolean());
            }
            Picture(dt);
            if (!(bool)video.InvokeMethod("on")) break;
            if (((ITypedArray<double>)video.InvokeMethod("hidden")).Length > 0) gone++;
            if (((ITypedArray<double>)video.InvokeMethod("face")).Length > 0) faces++;
            notes.Add((string)video.InvokeMethod("note"));
            if (every > 0 && i % every == 0) hud?.Save($"{to}/ours{i}.png");
        }
        File.WriteAllText(to + "/ours.json", "[" + string.Join(",\n", notes) + "]");
        Console.WriteLine($"# video: opened in {open:0} ms, {Times()}; walls taken away in {gone} pictures, a face blurred in {faces}");
    }

    static void Script(int per, bool all)
    {
        draw = all;
        foreach (var seed in sound == null && film == null ? new[] { 7, 8, 11, 12 } : new[] { 7 })
        {
            from = watch.Elapsed.TotalMilliseconds;
            play.InvokeMethod("start", "traffic-stop", seed);
            var open = watch.Elapsed.TotalMilliseconds - from;
            for (var t = 0; t < 1800; t++)
            {
                play.InvokeMethod("press", json.Press(t));
                for (var i = 0; i < per; i++) Picture(Tick / per);
            }
            Console.WriteLine($"{seed} {play.InvokeMethod("hash")}  opened {open:0} ms, {Times()}{(effects == null ? "" : $", drawn {sum:x}")}");
        }
    }

    /// What calls.mjs wrote down, played again: the same presses, and the same state at every one of its pictures.
    static void Calls(string from, string[] ids)
    {
        foreach (var id in ids)
        {
            var told = JsonDocument.Parse(File.ReadAllText($"{from}/{id}.json")).RootElement;
            var seed = told.GetProperty("seed").GetInt32();
            var hashes = told.GetProperty("moments").EnumerateArray().ToDictionary(m => m.GetProperty("tick").GetInt32(), m => m.GetProperty("hash").GetString());
            if (id == "horde") play.InvokeMethod("horde", seed); else play.InvokeMethod("start", id, seed);
            var (t, off) = (0, new List<int>());
            foreach (var press in told.GetProperty("press").EnumerateArray())
            {
                play.InvokeMethod("press", press.GetString());
                Picture(Tick);
                if (hashes.TryGetValue(++t, out var h) && h != (string)play.InvokeMethod("hash")) off.Add(t);
            }
            Console.WriteLine($"{id} {(off.Count == 0 ? "same" : "DIFFERENT at " + string.Join(", ", off))}  {t} ticks, {Times()}");
        }
    }

    static readonly string[] Codes = { "KeyW", "KeyW", "KeyW", "KeyA", "KeyS", "KeyD", "ShiftLeft", "KeyF", "KeyF", "KeyQ", "KeyQ", "KeyQ", "KeyG", "KeyE", "KeyR", "KeyC", "KeyL", "KeyT", "KeyV", "KeyB", "KeyH", "KeyJ", "KeyK", "KeyM", "KeyN", "KeyP", "KeyX", "KeyY", "KeyZ", "Space", "Digit1", "Digit2", "Digit3", "Digit4", "Tab" };

    /// Every call, played by somebody who hits everything. Pictures come at an uneven pace, as they really do.
    static void Keys(double seconds, string to, string only)
    {
        var lines = new List<string>();
        draw = effects != null;
        // The Real Calls and the horde only when they are asked for by name.
        foreach (var call in only != null ? new[] { only } : ((string)play.InvokeMethod("calls")).Split(','))
        {
            var dice = new Random(call.Length * 31 + call[0]);
            var seed = dice.Next(1, 500);
            var fell = "";
            try
            {
                if (call == "horde") play.InvokeMethod("horde", seed);
                else play.InvokeMethod("start", call, seed);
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
            Console.WriteLine($"{call} {seed} {play.InvokeMethod("hash")} {(fell == "" ? Times() : "FELL OVER " + fell)}{(effects == null ? "" : $", drawn {sum:x}")}{sound?.Say()}");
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

    /// The display as it is now, over the grey the comparison uses.
    public void Save(string file)
    {
        last = display.Turn(true) ?? last;
        using var on = new SkiaSharp.SKBitmap(new SkiaSharp.SKImageInfo(last.Wide, last.High, SkiaSharp.SKColorType.Rgba8888, SkiaSharp.SKAlphaType.Premul));
        using var dots = new SkiaSharp.SKBitmap();
        dots.InstallPixels(on.Info, last.Dots, on.RowBytes);
        using (var c = new SkiaSharp.SKCanvas(on)) { c.Clear(new SkiaSharp.SKColor(92, 104, 88)); c.DrawBitmap(dots, 0, 0); }
        using var f = File.Create(file);
        on.Encode(f, SkiaSharp.SKEncodedImageFormat.Png, 100);
    }
    Painter last;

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
        // 0: only what `Save` asks for.
        if (every == 0) return;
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
        if (took.Count == 0) return;
        took.Sort();
        Console.WriteLine($"# display: {display.Came} pictures, {display.Painted} painted; middle {took[took.Count / 2]:0.00} ms, slowest 1% {took[(int)(took.Count * 0.99)]:0.0}, worst {took[^1]:0.0}; {kept} kept");
        File.WriteAllText($"{to}/widths.json", System.Text.Json.JsonSerializer.Serialize(widths.Select(x => new object[] { x.Key.Item1, x.Key.Item2, x.Value })));
    }
}

/// The sound, mixed as in Unity and by the clock of the pictures, with everything a browser needs to mix it again.
public sealed class SoundCheck
{
    public readonly SoundCard Card;
    readonly string to;
    readonly BinaryWriter orders, wave;
    readonly List<double> took = new();
    double due, spent;
    long made;
    readonly HashSet<int> kept = new();

    public SoundCheck(string folder, string pub, string heads, string to)
    {
        if (to != "") Directory.CreateDirectory((this.to = to) + "/pcm");
        Card = new SoundCard(folder, 48000, File.ReadAllBytes(heads)) { Patient = Environment.GetEnvironmentVariable("SLOW") == null };
        Card.Warm.Wait();
        Card.Mixer.Log = s => Console.WriteLine("# " + s);
        Console.WriteLine($"# directions and tones ready");
        // Only the recordings that are really played are turned into Ogg files, the way sounds.mjs does it.
        var read = Card.Shelf.Open;
        var from = JsonSerializer.Deserialize<Dictionary<string, JsonElement[]>>(File.ReadAllText(folder + "/from.json"));
        Card.Shelf.Open = path =>
        {
            var key = Path.ChangeExtension(path.StartsWith("voice/") ? path[6..] : path, ".ogg");
            var file = Path.Combine(folder, key);
            if (!File.Exists(file) && from.TryGetValue(key, out var f))
            {
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                var cut = f[1].GetDouble() > 0 ? $"-ss {f[1]} " : "";
                if (f[2].GetDouble() > 0) cut += $"-t {f[2].GetDouble() + 0.05} ";
                var part = $"{file}.{Environment.ProcessId}.{Environment.CurrentManagedThreadId}.part";
                using var p = Process.Start("ffmpeg", $"-v error -y -threads 1 {cut}-i \"{pub}/{f[0]}\" -vn -ac 1 -c:a libvorbis -q:a 5 -f ogg \"{part}\"");
                p.WaitForExit();
                File.Move(part, file, true);
            }
            return read(path);
        };
        if (to == "") return;
        orders = new BinaryWriter(File.Create(to + "/orders.bin"));
        wave = new BinaryWriter(File.Create(to + "/unity.f32"));
        Card.Heard = Keep;
    }

    // Beside each batch, the sample it counts from; a sound that is given to a part is kept as it is.
    void Keep(double[] o)
    {
        orders.Write((double)((made + Mixer.N - 1) / Mixer.N * Mixer.N));
        orders.Write((double)o.Length);
        foreach (var v in o) orders.Write(v);
        lock (kept) for (var i = 0; i < o.Length;) i += Length(o, i);
    }

    int Length(double[] o, int i)
    {
        switch ((int)o[i])
        {
            case 6:
                var id = (int)o[i + 2];
                if (kept.Add(id) && Card.Shelf.Get(id) is { } c)
                {
                    using var f = new BinaryWriter(File.Create($"{to}/pcm/{id}"));
                    f.Write((float)c.Rate); f.Write((float)c.Wide);
                    for (var n = 0; n < c.Wide; n++) foreach (var v in Card.Shelf.Pcm(id, n)) f.Write(v);
                }
                return 3;
            case 4: case 12: case 13: return 2;
            case 1: case 2: case 5: case 8: case 10: return 3;
            case 3: case 25: case 30: return 4;
            case 7: case 9: case 19: case 20: case 21: case 22: return 5;
            case 23: return 6;
            case 11: return 3 + (int)o[i + 2];
            case 24: return 7 + (int)o[i + 6];
            default: throw new Exception("no order " + o[i]);
        }
    }

    public void Shown(double dt)
    {
        due += dt * 48000;
        var some = new float[((long)due - made) * 2];
        made += some.Length / 2;
        var t = Stopwatch.GetTimestamp();
        Card.Mixer.Fill(some, 2);
        var ms = (Stopwatch.GetTimestamp() - t) * 1000.0 / Stopwatch.Frequency;
        took.Add(ms / dt / 10);
        spent += ms;
        if (wave != null) foreach (var v in some) wave.Write(v);
        most = Math.Max(most, Card.Mixer.Going);
        parts = Math.Max(parts, Card.Mixer.Parts);
    }
    int most, parts;
    /// What the game asked C# for, how many times.
    public readonly SortedDictionary<string, int> Asked = new(StringComparer.Ordinal);
    public string Say() => $"; {Card.Mixer.Parts} parts, {Card.Mixer.Going} sounds going, {Card.Shelf.Count} held ({Card.Shelf.Held >> 20} MB), mixed at up to {took.TakeLast(1200).Max():0}%";

    public void Done()
    {
        orders?.Dispose();
        wave?.Dispose();
        if (Asked.Count > 0) Console.WriteLine("# asked " + string.Join(" ", Asked.Select(a => a.Key + ":" + a.Value)));
        took.Sort();
        Console.WriteLine($"# sound: {made / 48000.0:0} s mixed in {spent / 1000:0.0} s ({spent / made * 4800:0.0}% of one processor; the slowest 1% of the pictures {took[(int)(took.Count * 0.99)]:0}%, worst {took[^1]:0}%); at most {most} sounds and {parts} parts at once, {Card.Mixer.Parts} parts and {Card.Shelf.Count} sounds held at the end ({Card.Shelf.Held >> 20} MB of recordings)");
    }
}
