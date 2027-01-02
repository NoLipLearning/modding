using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using PaidLeave;
using PaidLeave.Core;
using PaidLeave.Front;
using PaidLeave.Talk;
using Json = PaidLeave.Front.Json;
using Sim = PaidLeave.Sim;
using S = PaidLeave.GameSound;

/// The whole game as Unity starts it with `--csharp` (Core/App.cs), from the title screen through a call to its review, its video and a shift.
/// Only the screen, the microphone, the line to the server and the encoder are stand-ins. whole.mjs makes what it needs.
static partial class Program
{
    sealed class DeafMic : IMicrophone
    {
        public string State => "none";
        public int Rate => 48000;
        public void Open() { }
        public void Close() { }
        public int Read(float[] to) => 0;
    }
    /// The web page that the last link went to.
    static string browsed = "";
    /// A film with nothing in it.
    sealed class NoFilm : PaidLeave.FilmFile
    {
        public override void Begin() => File.WriteAllBytes(Path, new byte[4000]);
        public override void Picture(byte[] bgra, double at) { }
        public override void Sound(float[] pairs, int n, double at) { }
        public override void Finish() { }
        public override void Dispose() { }
    }
    sealed class Talker : IAppTalk
    {
        public MicSound Sound { get; } = new MicSound(new DeafMic());
        public VoiceStore Voices { get; } = new VoiceStore();
        readonly Timers timers = new Timers(() => 0, () => 0);
        public Mic MakeMic(MicDeps deps)
        {
            deps.timers = timers;
            (deps.getItem, deps.setItem) = (_ => null, (_, _) => { });
            return new Mic(deps, new Capture(Sound));
        }
        public VoiceCommands MakeVoice(Action<Heard> heard) => new VoiceCommands(heard, () => null, timers);
        public void Begin() { }
    }

    /// `made`: page.json, fonts and room for the saves. `content`: the repository's.
    static int Whole(string content, string made, string site)
    {
        // Unity fills fixed tables much earlier than .NET does. So all of them at once, with nothing said but how the lines are read.
        PaidLeave.Sim.Content.Read = path => File.ReadAllText(Path.Combine(content, path));
        foreach (var t in new[] { typeof(App).Assembly, typeof(PaidLeave.Sim.Content).Assembly }.Distinct().SelectMany(a => a.GetTypes()).Where(t => !t.ContainsGenericParameters))
            try { System.Runtime.CompilerServices.RuntimeHelpers.RunClassConstructor(t.TypeHandle); }
            catch (Exception e) { Want(false, $"the fixed tables of {t.Name}: {e.InnerException?.Message}"); }
        foreach (var f in Directory.GetFiles(made + "/fonts", "*.ttf"))
        {
            var n = Path.GetFileNameWithoutExtension(f);
            var cut = n.LastIndexOf('-');
            Letters.Add(n[..cut] switch { "barlow-condensed" => "Barlow Condensed", "barlow" => "Barlow", _ => "IBM Plex Mono" }, int.Parse(n[(cut + 1)..]), File.ReadAllBytes(f));
        }
        using var store = new Store(made + "/saves");
        Kept.Use(store);
        void Wrong(Exception e) { faults++; if (faults < 12) Console.WriteLine("WRONG " + e); }
        Clock.Fault = Wrong;
        // What was asked for and is not there. The recordings are not read here: one that exists is a second and a half of a tone.
        var missing = new SortedSet<string>();
        byte[] Missed(string f) { lock (missing) missing.Add(f); return null; }
        var sheet = new MenuSheet(_ => { }, () => "") { File = f => File.Exists(Path.Combine(site, f)) ? File.ReadAllBytes(Path.Combine(site, f)) : Missed("picture " + f), Downloads = made };
        Pen.Wide = sheet.Wide;
        PaidLeave.Three.Pen.Wide = sheet.Wide;
        Pen.Forget();
        var to = new PageSheet(sheet);
        (Doc.Host, Painting.Host) = (to, Environment.GetEnvironmentVariable("ALONE") == "menu" ? Sweep.Smooth(sheet, to) : to);
        Doc.Open(Json.Parse(File.ReadAllText(made + "/page.json")));
        PageWindow.Open();
        PageWindow.Size(1280, 720);

        var flecks = new Flecks();
        var effects = new EffectsLent(flecks, new Billows(flecks));
        var card = new SoundCard(made, 48000, File.ReadAllBytes(Path.Combine(content, "..", "packages/unity/build/hrtf.wav")));
        if (File.Exists(made + "/recordings.txt"))
        {
            var there = File.ReadAllLines(made + "/recordings.txt").ToHashSet();
            var tone = Enumerable.Range(0, 36000).Select(i => (float)(0.3 * Math.Sin(i * 0.03))).ToArray();
            // ALONE=talk or ontime: as long as the real ones, and it takes a moment to read them.
            if (Environment.GetEnvironmentVariable("ALONE") is { } slow && (slow.StartsWith("talk") || slow == "ontime")) Sweep.Slow = new Sweep.SlowShelf(made);
            card.Shelf.Open = f =>
            {
                Sweep.Unpacked.AddOrUpdate(f, 1, (_, n) => n + 1);
                var bare = f.StartsWith("voice/") ? f[6..] : f;
                if (there.Contains(bare[..bare.LastIndexOf('.')]))
                {
                    if (Sweep.Slow == null) return (new[] { tone }, 24000);
                    Sweep.Slow.Read();
                    var n = (int)(Sweep.Slow.Of(bare[..bare.LastIndexOf('.')]) * 48000);
                    return (new[] { Enumerable.Range(0, n).Select(i => (float)(0.3 * Math.Sin(i * 0.015))).ToArray() }, 48000);
                }
                Missed("recording " + f);
                return null;
            };
        }
        // ALONE=waste: the same as ALONE=speed in three calls, and how much new memory a picture may take (Painted.cs).
        var waste = Environment.GetEnvironmentVariable("ALONE") == "waste";
        var speed = waste || Environment.GetEnvironmentVariable("ALONE") == "speed";
        int drawn = 0, display = 0;
        double[] last = Array.Empty<double>();
        // What the last drawing of the display came with.
        var (words, orders, afresh) = ("", 0, false);
        var flickers = new Flickers();
        PaidLeave.Replay.PostParams lens = null;
        var faded = 0.0;
        answers["screen.Render"] = a => { drawn++; faded = ((PaidLeave.Replay.PostParams)a[2]).fade; flickers.Seen((PaidLeave.Three.Scene)a[0], ((PaidLeave.Replay.PostParams)a[2]).flash, (double)a[3]); ((PaidLeave.Three.Scene)a[0]).UpdateMatrixWorld(); effects.Drawn(); return null; };
        // ORBIT=<folder>: pictures of the video's circling view (Orbit.cs).
        var circling = Environment.GetEnvironmentVariable("ORBIT");
        answers["screen.Draw"] = a =>
        {
            drawn++;
            lens = (PaidLeave.Replay.PostParams)a[1];
            flickers.Seen(((IViews)a[0]).scene, ((PaidLeave.Replay.PostParams)a[1]).flash, (double)a[2]);
            ((IViews)a[0]).scene.UpdateMatrixWorld();
            if (circling != null && ((PaidLeave.Replay.PostParams)a[1]).recon) Orbit.Look((IViews)a[0], (double)a[2], circling, (Environment.GetEnvironmentVariable("ALONE") ?? "").Replace("calls:", ""));
            effects.Drawn();
            return null;
        };
        var behindFilm = false;
        answers["screen.set_Covered"] = a => { behindFilm = (bool)a[0]; return null; };
        answers["room.Room"] = _ => Make<ICoopRoom>("coop");
        answers["room.Voice"] = _ => Make<IRoomVoice>("voice");
        answers["coop.Me"] = _ => -1;
        answers["reports.Build"] = _ => "check 2027";
        answers["reports.System"] = _ => "a check";
        // A call of the player's own, and a file that is none.
        Directory.CreateDirectory(made + "/calls");
        var mine = Json.Parse(File.ReadAllText(content + "/incidents/traffic-stop.json"));
        mine["id"] = "my-stop";
        File.WriteAllText(made + "/calls/mine.json", mine.ToString());
        File.WriteAllText(made + "/calls/broken.json", "{ no");
        // As the game starts: with the harder car crashes (OLD_CRASHES=1: without).
        // The wilder falls, as in the game.
        PaidLeave.Sim.Mayhem.On = Environment.GetEnvironmentVariable("OLD_FALLS") == null;
        PaidLeave.Sim.Smash.On = Environment.GetEnvironmentVariable("OLD_CRASHES") == null;
        // And with the fight over the handcuffs (OLD_CUFFS=1: without).
        PaidLeave.Sim.Scuffle.On = Environment.GetEnvironmentVariable("OLD_CUFFS") == null;
        var real = (Environment.GetEnvironmentVariable("ALONE") ?? "") is { } part0 && (part0.StartsWith("modes") || part0 is "buttons" or "room" or "reported");
        answers["voice.Trouble"] = _ => "";
        // A camera that writes down what it was asked and always has its film at once.
        var films = new Queue<string>();
        var film = 0;
        string Film(object id) { var f = $"{made}/films/clip-{id}.mp4"; File.WriteAllBytes(f, new byte[4000]); films.Enqueue($"{{\"id\":{id},\"path\":\"{f}\",\"size\":4000,\"seconds\":6}}"); return f; }
        // A link opens the browser.
        Doc.Browse = web => { browsed = web; };
        if (real)
        {
            PaidLeave.FilmFile.Other = () => new NoFilm();
            answers["tapes.Can"] = answers["tapes.Room"] = _ => true;
            answers["tapes.Start"] = answers["tapes.Reel"] = _ => ++film;
            answers["tapes.Stop"] = a => Film(a[0]);
            answers["tapes.End"] = a => (bool)a[1] ? Film(a[0]) : null;
            answers["tapes.Take"] = _ => films.Count > 0 ? films.Dequeue() : null;
        }
        LanCheck.RealRoom ours = null;
        var watch = Stopwatch.StartNew();
        // Those who fall lie as Unity has them (its own physics, ../physx), and not only as the rules do. OWN=1: as the rules do.
        var unity = Environment.GetEnvironmentVariable("ALONE") is "fallen" or "runners" && Environment.GetEnvironmentVariable("OWN") == null && Program.PhysX() ? new PaidLeave.Core.Measured(new PaidLeave.People.LimpPhysics(new PaidLeave.Limp { wild = PaidLeave.Sim.Mayhem.On })) : null;
        var app = new App(new AppParts
        {
            Limp = unity,
            Say = s => Console.WriteLine("     " + s), Aside = (Environment.GetEnvironmentVariable("ALONE") ?? "") is "stops" or "loading" || Environment.GetEnvironmentVariable("CARD") != null,
            // The whole crowd, as in a film.
            CrowdRoom = double.TryParse(Environment.GetEnvironmentVariable("ROOM"), out var room) ? room : 1, Content = content, Calls = made + "/calls", OpenCalls = () => { }, Effects = effects, Screen = Make<IAppScreen>("screen"), Sound = card, Store = store, Tapes = new Tapes(card.Mixer, made + "/films"),
            VideoTapes = Make<PaidLeave.Replay.ITapes>("tapes"), Display = (o, w, fresh) => { display++; if (speed) Painted.All.Add((o, w, fresh)); if (fresh) words = w; else if (!speed) words += w; (orders, afresh, last) = (o.Length, afresh || fresh, o); }, Keep = (p, n) => true,
            Model = f => File.Exists(site + "/models/" + f) ? File.ReadAllBytes(site + "/models/" + f) : Directory.GetFiles(site + "/models", Path.GetFileName(f), SearchOption.AllDirectories).Select(File.ReadAllBytes).FirstOrDefault() ?? Missed("model " + f),
            Talk = new Talker(), Room = a => real ? ours = new LanCheck.RealRoom(a, Make<IRoomVoice>("voice"), Wrong) : Make<IAppRoom>("room"), Reports = _ => Make<IReports>("reports"), Quit = () => { }, Full = on => Sweep.went = on, Wrong = Wrong,
        });
        Want(true, $"everything is made, in {watch.Elapsed.TotalSeconds:0.0} s");
        // The rules are made ready beside the game, as in Unity (Core/Beforehand.cs). A speed test here runs faster than the clock, so it waits for them.
        PaidLeave.Core.Beforehand.Begin();
        if (speed)
        {
            while (!PaidLeave.Core.Beforehand.Done) System.Threading.Thread.Sleep(20);
            Want(PaidLeave.Core.Beforehand.Made > 1000, $"{PaidLeave.Core.Beforehand.Made} pieces of the rules are ready after {watch.Elapsed.TotalSeconds:0.0} s");
        }
        Want(app.Files.Contents.Community?.Count == 2, $"the calls folder: {string.Join(", ", app.Files.Contents.Community?.Select(c => c.ToString().Length > 160 ? c.ToString()[..160] : c.ToString()) ?? Array.Empty<string>())}");

        // How often the officer's own hands had hold of somebody, and any of them that is nowhere.
        int cuffing = 0, hauling = 0;
        IReadOnlyList<PaidLeave.People.HandPose> Seen(IReadOnlyList<PaidLeave.People.HandPose> all, ref int n)
        {
            if (all == null) return null;
            n++;
            foreach (var h in all)
                if (!(Math.Abs(h.x) + Math.Abs(h.y) + Math.Abs(h.z) < 20) || h.q.Concat(h.fingers).Any(double.IsNaN)) Wrong(new Exception($"a hand at {h.x} {h.y} {h.z}"));
            return all;
        }
        var (hands, haul) = (PaidLeave.People.Holds.hands, PaidLeave.People.Holds.haul);
        PaidLeave.People.Holds.hands = (oi, cam) => Seen(hands(oi, cam), ref cuffing);
        PaidLeave.People.Holds.haul = (oi, cam) => Seen(haul(oi, cam), ref hauling);

        var clock = 0.0;
        double worst = 0, sum = 0;
        var each = new List<double>();
        var loud = 0f;
        var n2 = 0;
        // The display under the page, for a picture of both.
        Sheet Under()
        {
            var on = new Sheet(new Book()) { Width = 1280, Height = 720 };
            if (app.Desk.Mode != "video" && !words.Contains("GOING 10-8") || Environment.GetEnvironmentVariable("SHOTS") == null) return on;
            on.Book.Empty();
            on.Book.List.AddRange(words.Split('\u0001'));
            on.Orders.Clear();
            on.Orders.AddRange(last);
            return on;
        }
        // A speed test lists every picture that took longer (ms): SLOW_FROM.
        var slowFrom = double.Parse(Environment.GetEnvironmentVariable("SLOW_FROM") ?? "33");
        // RATE: so many pictures a second in a speed test.
        PaidLeave.Core.Glances.On = Environment.GetEnvironmentVariable("ALL_POSED") == null;
        var rate = double.Parse(Environment.GetEnvironmentVariable("RATE") ?? "30");
        // STILL=1: the speakers never ask for anything, as when a Mac has slept or the headphones went.
        var mute = false;
        void Turn(double seconds, Func<bool> until = null)
        {
            for (var i = 0; i < seconds * rate && until?.Invoke() != true; i++)
            {
                clock += 1000 / rate;
                Clock.Ring(clock);
                var t = Stopwatch.StartNew();
                try { using (PaidLeave.Core.Timed.Of("the rest of a picture")) app.Frame(1 / rate, clock); PaidLeave.Core.Timed.Next(); } catch (Exception e) { Wrong(e); }
                PageWindow.Paint(clock / 1000, Under());
                var ms = t.Elapsed.TotalMilliseconds;
                if (PaidLeave.Core.Timed.On && ms > slowFrom) Console.WriteLine($"     picture {n2 + 1}: {ms:0} ms; {PaidLeave.Core.Timed.Last}");
                (sum, n2, worst) = (sum + ms, n2 + 1, Math.Max(worst, ms));
                if (speed) each.Add(ms);
                var heard = new float[3200];
                // Unity mixes on a thread of its own, but whoever starts a sound waits for it.
                using (PaidLeave.Core.Timed.Of("mixing the sound (beside the game)")) if (!mute) card.Mixer.Fill(heard, 2);
                Sweep.Slow?.Turn(clock / 1000);
                foreach (var v in heard) loud = Math.Max(loud, Math.Abs(v));
            }
        }
        void Told(string what) { Console.WriteLine($"     {what}: {drawn} pictures of the street, {display} of the display, {sum / Math.Max(1, n2):0.0} ms each, worst {worst:0}, loudest {loud:0.00}"); Want(loud > 0.01 || what == "the title screen", "it is heard"); (drawn, display, sum, n2, worst, loud) = (0, 0, 0, 0, 0, 0); }
        bool Shows(string id) => Doc.ById(id) is { } e && e.GetBoundingClientRect().W > 0;

        Turn(3);
        Want(app.Desk.Mode == "menu" && Shows("menu"), "the title screen is there");
        Told("the title screen");
        var folder = Environment.GetEnvironmentVariable("SHOTS") ?? made;
        Directory.CreateDirectory(folder);
        Painter shown = null;
        void Shot(string name)
        {
            Turn(0.5);
            for (var i = 0; i < 10; i++) { Turn(0.05); if (sheet.Turn(true) is { } now) shown = now; }
            using var image = SkiaSharp.SKImage.FromPixelCopy(new SkiaSharp.SKImageInfo(shown.Wide, shown.High, SkiaSharp.SKColorType.Rgba8888, SkiaSharp.SKAlphaType.Premul), shown.Dots, shown.Wide * 4);
            using var png = image.Encode(SkiaSharp.SKEncodedImageFormat.Png, 100);
            File.WriteAllBytes($"{folder}/{name}.png", png.ToArray());
        }
        // ALONE=calls:0/4, buttons, modes, room: Sweep.cs.
        var alone = Environment.GetEnvironmentVariable("ALONE") ?? "";
        if (alone.StartsWith("calls:") || alone.StartsWith("talk:") || alone == "ontime" || alone.StartsWith("modes") || alone is "buttons" or "room" or "fixed" or "reported" or "still" or "menu" or "ratio")
        {
            double Row(string text)
            {
                var book = words.Split('\u0001');
                for (var k = 0; k < last.Length; k += 2 + (int)last[k + 1]) if (last[k] == (int)Order.fillText && book[(int)last[k + 2]].StartsWith(text)) return last[k + 4];
                return -1;
            }
            double Lowest(string font)
            {
                var (book, now, low) = (words.Split('\u0001'), "", 0.0);
                for (var k = 0; k < last.Length; k += 2 + (int)last[k + 1])
                {
                    if (last[k] == (int)Order.font) now = book[(int)last[k + 2]];
                    if (last[k] == (int)Order.fillText && now.StartsWith(font)) low = Math.Max(low, last[k + 4]);
                }
                return low;
            }
            bool Edged(string text)
            {
                var book = words.Split('\u0001');
                for (var k = 0; k < last.Length; k += 2 + (int)last[k + 1]) if (last[k] == (int)Order.strokeText && book[(int)last[k + 2]] == text) return true;
                return false;
            }
            var kit = new Sweep.Kit { Lens = () => lens, Row = Row, Lowest = Lowest, Edged = Edged, Shot = Shot, App = app, Made = made, Site = site, Content = content, Want = Want, Turn = Turn, Faults = () => faults, Films = () => film, Missing = missing, Display = () => words, Browsed = () => browsed };
            Sweep.Listen(kit);
            if (alone == "buttons") Sweep.Buttons(kit);
            else if (alone.StartsWith("modes")) Sweep.Modes(kit, alone.Length > 6 ? alone[6..] : "");
            else if (alone == "room") Sweep.Room(kit, ours);
            else if (alone == "fixed") Sweep.Fixed(kit);
            else if (alone == "reported") Sweep.Reported(kit);
            else if (alone == "still") Sweep.Still(kit);
            else if (alone == "ontime") Sweep.OnTime(kit);
            else if (alone.StartsWith("talk:")) Sweep.Talk(kit, alone[5..]);
            else if (alone == "ratio") Sweep.Ratio(kit, sheet);
            else if (alone == "menu") Sweep.Menu(kit, sheet, () => drawn, () => behindFilm);
            else
            {
                var part = alone[6..].Split('/');
                if (part.Length == 2) Sweep.Calls(kit, int.Parse(part[0]), int.Parse(part[1]));
                else Sweep.Calls(kit, 0, 1, alone[6..]);
            }
            Sweep.Done(kit);
            return faults;
        }
        // ALONE=pages: a picture of each page of the menu, and of the horde's first wave, in the folder SHOTS names.
        if (alone == "pages")
        {
            Shot("first");
            if (Doc.ById("browserSaveNo") is { } no) { no.Click(); Shot("first-answered"); }
            foreach (var page in new[] { "settings", "locker", "credits" }) { Doc.QueryAll($"[data-go={page}]").First().Click(); Shot(page); if (page != "settings") { PageWindow.Move(640, 400); PageWindow.Wheel(5000); Shot(page + "-below"); } Doc.QueryAll(".back").First(b => b.GetBoundingClientRect().W > 0).Click(); }
            Doc.QueryAll("[data-go=settings]").First().Click();
            Doc.ById("setTabAll")?.Click();
            foreach (var id in new[] { "micListenerSel", "gfxScale", "captionSel" })
                if (Doc.ById(id) is { } row)
                {
                    if (row.Closest("details") is { } fold) fold.Open = true;
                    Turn(0.1);
                    PageWindow.Move(640, 400); PageWindow.Wheel(row.GetBoundingClientRect().Y - 300);
                    Shot("settings-" + id);
                }
            Doc.ById("menu").Hidden = true;
            app.Desk.Start(Json.Object(("mission", "bar-fight"), ("seed", 5), ("driverMode", "comply"), ("twists", "random"), ("ragdoll", "floppy"), ("horde", true)));
            app.Desk.Mode = "play"; app.Play.Input.Resume();
            Turn(8, () => Doc.QueryAll("*").Any(e => e.Children.Count() == 0 && e.TextContent == "WAVE 1"));
            Shot("horde");
            return faults;
        }
        // ALONE=lan: hosting co-op on this computer, in real time (about a minute).
        if (Environment.GetEnvironmentVariable("ALONE") == "lan")
        {
            LanCheck.Run(app.Files, Want);
            Want(faults == 0, $"{faults} faults in all");
            return faults;
        }
        // Few people, as in the game. CROWDS=1: as `--crowds`.
        PaidLeave.Sim.Gather.On = Environment.GetEnvironmentVariable("CROWDS") == "1";
        // ALONE=runners: a shot goes off, and everybody runs. Are those on their feet in each other, as they are drawn (arms too)? CALL=..., WHO=1: who and when; SEED=13: another crowd.
        if (Environment.GetEnvironmentVariable("ALONE") == "runners")
        {
            PaidLeave.Sim.Gather.On = true;
            static (double x, double y, double z) At(PaidLeave.Three.Object3D o, double up = 0) { var v = new PaidLeave.Three.Vector3(0, up, 0).ApplyMatrix4(o.matrixWorld); return (v.x, v.y, v.z); }
            List<((double x, double y, double z) a, (double x, double y, double z) b, double r, string what)> Rods(PaidLeave.People.Bones b)
            {
                var rods = new List<((double, double, double), (double, double, double), double, string)> { (At(b.hips), At(b.neck), 0.16, "trunk"), (At(b.neck, 0.14), At(b.neck, 0.26), 0.19, "head") };
                foreach (var (hip, knee) in new[] { (PaidLeave.People.Joint.HipL, PaidLeave.People.Joint.KneeL), (PaidLeave.People.Joint.HipR, PaidLeave.People.Joint.KneeR) })
                {
                    var shin = b.Rest(PaidLeave.People.Joint.Hips).y + b.Rest(hip).y + b.Rest(knee).y - 0.06;
                    rods.Add((At(b[hip]), At(b[knee]), 0.08, "leg"));
                    rods.Add((At(b[knee]), At(b[knee], -shin), 0.06, "leg"));
                }
                foreach (var (arm, elbow) in new[] { (PaidLeave.People.Joint.ShoulderL, PaidLeave.People.Joint.ElbowL), (PaidLeave.People.Joint.ShoulderR, PaidLeave.People.Joint.ElbowR) })
                {
                    rods.Add((At(b[arm]), At(b[elbow]), 0.05, "arm"));
                    rods.Add((At(b[elbow]), At(b[elbow], -0.2), 0.05, "arm"));
                }
                return rods;
            }
            var jogs = new Dictionary<string, int>();
            int held = 0, pairs = 0, trips = 0, overAll = 0, overThem = 0, inWalls = 0, onTheSpot = 0, flashes = 0, crouched = 0, among = 0, wades = 0, rose = 0;
            static double In(PaidLeave.Sim.Vec3 c, PaidLeave.Sim.Vec3 half, double x, double y, double z) => Math.Min(half.x - Math.Abs(x - c.x), Math.Min(half.y - Math.Abs(y - c.y), half.z - Math.Abs(z - c.z)));
            static bool Cross(double cx, double cz, double hx, double hz, double ax, double az, double bx, double bz)
            {
                for (var g = 0; g <= 12; g++) if (Math.Abs(ax + (bx - ax) * g / 12 - cx) < hx + 0.02 && Math.Abs(az + (bz - az) * g / 12 - cz) < hz + 0.02) return true;
                return false;
            }
            var who = Environment.GetEnvironmentVariable("WHO") != null;
            foreach (var call in (Environment.GetEnvironmentVariable("CALL") ?? "look:bank-heist:close,look:park-streaker:close,look:case-influencer-hostage:close,crowd:60:side").Split(','))
            {
                var runs = new Dictionary<string, (int last, int n)>();
                var by = new SortedDictionary<string, int>();
                int across = 0, walls = 0, still = 0;
                var lain = new Dictionary<string, int>();
                var past = new Dictionary<string, List<(double x, double z)>>();
                var heads = new Dictionary<string, (double a, double b)>();
                int over = 0, longest = 0; double most = 0; var mostBy = "";
                app.Alone(call, int.Parse(Environment.GetEnvironmentVariable("SEED") ?? "12"));
                Turn(5.5);
                var (posed, there, pics) = (PaidLeave.Core.Glances.All, app.Play.World.civilians.Count(c => c.mob != null), 0);
                for (var k = 0; k < double.Parse(Environment.GetEnvironmentVariable("SECONDS_LONG") ?? "12") * 30; k++)
                {
                    Turn(1 / rate);
                    pics++;
                    app.Views.scene.UpdateMatrixWorld(true);
                    var w = app.Play.World;
                    // Up for one picture and down again: somebody's pose flashes.
                    for (var i = 0; i < w.civilians.Count; i++)
                    {
                        var bones = app.Views.civilians[i].Bones;
                        if (!bones.root.visible) continue;
                        var id = w.civilians[i].id;
                        var y = At(bones[PaidLeave.People.Joint.ShoulderL]).y;
                        if (heads.TryGetValue(id, out var h) && Math.Abs(h.b - h.a) > 0.25 && Math.Abs(h.b - y) > 0.25 && Math.Abs(h.a - y) < 0.15)
                        {
                            flashes++;
                            if (who) Console.WriteLine($"     {call} {w.t:0.00} {id} {w.civilians[i].state} flashes, shoulder at {h.a:0.00} {h.b:0.00} {y:0.00}");
                        }
                        heads[id] = (heads.ContainsKey(id) ? heads[id].b : y, y);
                    }
                    // Those who lie there, half a second after they fell: does a leg go through them, and are they in a wall or through a pane?
                    var g0 = PaidLeave.Sim.SharedInterior.LevelGeometry(w.level);
                    foreach (var c in w.civilians) lain[c.id] = c.state == "down" ? lain.GetValueOrDefault(c.id) + 1 : 0;
                    var down = w.civilians.Select((c, i) => (c, h: app.Views.civilians[i])).Where(q => q.h.Bones.root.visible && lain[q.c.id] > 0).Select(q => (q.c, rods: Rods(q.h.Bones))).ToList();
                    foreach (var d in down)
                    {
                        var through = d.rods.Any(l => g0.glass.Any(p => l.a.y > p.center.y - p.half.y && l.b.y > p.center.y - p.half.y && Cross(p.center.x, p.center.z, p.half.x, p.half.z, l.a.x, l.a.z, l.b.x, l.b.z))
                            || g0.colliders.Any(b => b.half.y > 0.2 && Math.Abs(b.center.x - l.a.x) < b.half.x + 2 && Math.Abs(b.center.z - l.a.z) < b.half.z + 2 && In(b.center, b.half, (l.a.x + l.b.x) / 2, (l.a.y + l.b.y) / 2, (l.a.z + l.b.z) / 2) > 0.03));
                        for (var i = 0; !through && i < (w.level.doors?.Count ?? 0); i++)
                        {
                            var door = w.level.doors[i];
                            if (w.doors[i].off != null || Math.Abs(door.hinge.x - d.c.pos.x) > 3 || Math.Abs(door.hinge.z - d.c.pos.z) > 3) continue;
                            var panel = PaidLeave.Sim.Doors.DoorSegment(door, w.doors[i].angle);
                            // A limb crosses a door if its two ends are on either side of it.
                            static double Side((double x, double z) p, (double x, double z) q, double x, double z) => (q.x - p.x) * (z - p.z) - (q.z - p.z) * (x - p.x);
                            var (p, q) = ((panel[0].x, panel[0].z), (panel[1].x, panel[1].z));
                            through = d.rods.Any(l => Side(p, q, l.a.x, l.a.z) * Side(p, q, l.b.x, l.b.z) < 0 && Side((l.a.x, l.a.z), (l.b.x, l.b.z), p.Item1, p.Item2) * Side((l.a.x, l.a.z), (l.b.x, l.b.z), q.Item1, q.Item2) < 0);
                        }
                        // (Who stands with a hand at a door takes two pictures to get it away from there.)
                        if (!through || lain[d.c.id] < 4) continue;
                        walls++;
                        if (who) Console.WriteLine($"     {call} {w.t:0.00} {d.c.id} hp {d.c.hp} by {string.Join(" ", w.events.Where(e => e.type == "civilianHit" && e.id == d.c.id).Select(e => e.by + "/" + e.weapon))} lies in a wall or a window, {d.c.pos.x:0.00} {d.c.pos.z:0.00}; " + string.Join(", ", g0.colliders.Where(b => b.half.y > 0.2 && Math.Abs(b.center.x - d.c.pos.x) < b.half.x + 1.5 && Math.Abs(b.center.z - d.c.pos.z) < b.half.z + 1.5).Select(b => $"{b.center.x:0.0} {b.center.y:0.0} {b.center.z:0.0} half {b.half.x:0.00} {b.half.y:0.00} {b.half.z:0.00}")));
                    }
                    foreach (var c in w.civilians)
                    {
                        if (c.mob == null) continue;
                        if (Environment.GetEnvironmentVariable("WHO") is { } one && (one == "all" || one == c.id)) Console.WriteLine($"     . {w.t:0.00} {c.id} {c.state} {c.mob.act} {c.pos.x:0.00} {c.pos.z:0.00} yaw {c.yaw:0.0} bend {c.mob.bend:0.0} stuck {c.mob.stuck:0.00} stride {c.stride?.amt:0.00} lying {lain[c.id]} rising {(w.rising?[c.id] is { } up0 ? $"{up0.x:0.00} {up0.z:0.00}" : "")} body {w.bodies?[c.id]?.rd != null} up {w.bodies?[c.id]?.upAt:0.00}{(w.bodies?[c.id]?.rd is { } r0 ? $" head {r0.pos[(int)PaidLeave.Sim.RagdollBody.P.head * 3]:0.00} {r0.pos[(int)PaidLeave.Sim.RagdollBody.P.head * 3 + 2]:0.00} hips {r0.pos[(int)PaidLeave.Sim.RagdollBody.P.pelvis * 3]:0.00} {r0.pos[(int)PaidLeave.Sim.RagdollBody.P.pelvis * 3 + 2]:0.00}" : "")}");
                        if (!past.TryGetValue(c.id, out var way)) past[c.id] = way = new();
                        if (c.mob.act != "flee" || c.state != "idle" || PaidLeave.Sim.RisingRules.RisingNow(w, c.id) != null || PaidLeave.Sim.CarHit.Reeling(w, c.id)) { way.Clear(); continue; }
                        way.Add((c.pos.x, c.pos.z));
                        // Legs going for half a second, and hardly anywhere.
                        if (way.Count <= 15) continue;
                        var was = way[^16];
                        if (Math.Sqrt(Math.Pow(was.x - c.pos.x, 2) + Math.Pow(was.z - c.pos.z, 2)) > 0.25) continue;
                        held++;
                        if (c.stride == null) continue;
                        still++;
                        jogs[call + " " + c.id] = jogs.GetValueOrDefault(call + " " + c.id) + 1;
                        if (who) Console.WriteLine($"     {call} {w.t:0.00} {c.id} runs on the spot, {c.pos.x:0.00} {c.pos.z:0.00}");
                    }
                    var up = w.civilians.Select((c, i) => (c, h: app.Views.civilians[i])).Where(q => q.h.Bones.root.visible && q.c.state is not ("gone" or "down") && PaidLeave.Sim.RisingRules.RisingNow(w, q.c.id) == null && !(w.bodies?[q.c.id]?.rd != null)).Select(q => (q.c, rods: Rods(q.h.Bones))).ToList();
                    // How far two people are inside each other, in all their rods.
                    static (double inside, string what) Deep(List<((double x, double y, double z) a, (double x, double y, double z) b, double r, string what)> one, List<((double x, double y, double z) a, (double x, double y, double z) b, double r, string what)> two)
                    {
                        var (inside, what) = (0.0, "");
                        foreach (var l in one)
                            foreach (var b in two)
                                for (var g = 0; g <= 5; g++)
                                    for (var n = 0; n <= 5; n++)
                                    {
                                        double u = g / 5.0, v = n / 5.0;
                                        var d = l.r + b.r - PaidLeave.Sim.V8.Hypot(l.a.x + (l.b.x - l.a.x) * u - b.a.x - (b.b.x - b.a.x) * v, l.a.y + (l.b.y - l.a.y) * u - b.a.y - (b.b.y - b.a.y) * v, l.a.z + (l.b.z - l.a.z) * u - b.a.z - (b.b.z - b.a.z) * v);
                                        if (d > inside) (inside, what) = (d, $"{l.what} in {b.what}");
                                    }
                        return (inside, what);
                    }
                    static bool By(PaidLeave.Sim.Civilian c, PaidLeave.Sim.Civilian o) => Math.Abs(c.pos.x - o.pos.x) < 2 && Math.Abs(c.pos.z - o.pos.z) < 2;
                    // Somebody who wades through a heap of them, between two bodies at once.
                    foreach (var (c, _) in up)
                    {
                        if (c.mob?.act != "flee") continue;
                        var at = down.Where(d => lain[d.c.id] > 6 && By(c, d.c) && d.rods.Any(l => Enumerable.Range(0, 6).Any(g => PaidLeave.Sim.V8.Hypot(l.a.x + (l.b.x - l.a.x) * g / 5 - c.pos.x, l.a.z + (l.b.z - l.a.z) * g / 5 - c.pos.z) < 0.65))).Select(d => d.c.id).ToList();
                        if (at.Count < 2) continue;
                        wades++;
                        if (who) Console.WriteLine($"     {call} {w.t:0.00} {c.id} wades among {string.Join(" ", at)}");
                    }
                    // Somebody who crouches in the middle of those who lie there.
                    foreach (var (c, rods) in up)
                        if (c.mob?.act == "duck" || c.state is "kneel" or "cower")
                        {
                            // Between two of them counts as well: from any side it looks like inside.
                            var close = down.Where(d => lain[d.c.id] > 6 && By(c, d.c) && d.rods.Any(l => Enumerable.Range(0, 6).Any(g => PaidLeave.Sim.V8.Hypot(l.a.x + (l.b.x - l.a.x) * g / 5 - c.pos.x, l.a.z + (l.b.z - l.a.z) * g / 5 - c.pos.z) < 0.7))).Select(d => d.c.id).ToList();
                            if (close.Count > 1)
                            {
                                among++;
                                if (who) Console.WriteLine($"     {call} {w.t:0.00} {c.id} crouches among {string.Join(" ", close)}");
                            }
                            foreach (var d in down)
                            {
                                if (lain[d.c.id] <= 6 || !By(c, d.c)) continue;
                                var (inside, what) = Deep(rods, d.rods);
                                if (inside < 0.08) continue;
                                crouched++;
                                if (who) Console.WriteLine($"     {call} {w.t:0.00} {c.id} crouches in {d.c.id}, {what} {inside:0.00}; lying {d.c.pos.x:0.00} {d.c.pos.z:0.00}, crouching {c.pos.x:0.00} {c.pos.z:0.00}");
                            }
                        }
                    // Those who are getting up, in somebody else who is up or getting up.
                    // (On the ground they are at it as soon as they push themselves up.)
                    var rising = w.civilians.Select((c, i) => (c, h: app.Views.civilians[i])).Where(q => q.h.Bones.root.visible && (q.c.state == "down" ? w.bodies?[q.c.id]?.upAt is { } at && w.t >= at - 0.6 : q.c.state != "gone" && PaidLeave.Sim.RisingRules.RisingNow(w, q.c.id) != null)).Select(q => (q.c, rods: Rods(q.h.Bones))).ToList();
                    for (var i = 0; i < rising.Count; i++)
                        foreach (var o in rising.Skip(i + 1).Concat(up).Concat(down.Where(d => lain[d.c.id] > 15 && !rising.Exists(q => q.c == d.c))))
                        {
                            if (!By(rising[i].c, o.c)) continue;
                            var (inside, what) = Deep(rising[i].rods, o.rods);
                            // (Two heads with a cap and hair on are wider than a head.)
                            if (rising[i].rods.Find(l => l.what == "head") is var h1 && o.rods.Find(l => l.what == "head") is var h2 && 0.48 - PaidLeave.Sim.V8.Hypot(h1.b.x - h2.b.x, h1.b.y - h2.b.y, h1.b.z - h2.b.z) is var caps && caps + 0.08 > inside) (inside, what) = (caps + 0.08, "cap in cap");
                            if (inside < 0.08) continue;
                            rose++;
                            if (who) Console.WriteLine($"     {call} {w.t:0.00} {rising[i].c.id} gets up in {o.c.id} ({o.c.mob?.act}), {what} {inside:0.00}; apart {Math.Sqrt(Math.Pow(rising[i].c.pos.x - o.c.pos.x, 2) + Math.Pow(rising[i].c.pos.z - o.c.pos.z, 2)):0.00}");
                        }
                    foreach (var (c, rods) in up)
                        foreach (var d in down)
                        {
                            if (lain[d.c.id] <= 6 || Math.Abs(c.pos.x - d.c.pos.x) > 2 || Math.Abs(c.pos.z - d.c.pos.z) > 2) continue;
                            var inside = 0.0;
                            foreach (var l in rods.Where(x => x.what == "leg"))
                                foreach (var b in d.rods)
                                    for (var g = 0; g <= 5; g++)
                                        for (var n = 0; n <= 5; n++)
                                        {
                                            double u = g / 5.0, v = n / 5.0;
                                            // (Shoulders are wider than a trunk.)
                                            inside = Math.Max(inside, l.r + b.r + (b.what == "trunk" ? 0.07 : 0) - PaidLeave.Sim.V8.Hypot(l.a.x + (l.b.x - l.a.x) * u - b.a.x - (b.b.x - b.a.x) * v, l.a.y + (l.b.y - l.a.y) * u - b.a.y - (b.b.y - b.a.y) * v, l.a.z + (l.b.z - l.a.z) * u - b.a.z - (b.b.z - b.a.z) * v));
                                        }
                            if (inside < 0.05) continue;
                            across++;
                            if (who) Console.WriteLine($"     {call} {w.t:0.00} {c.id} {c.mob?.act ?? c.state} walks in {d.c.id}, {inside:0.00}");
                        }
                    for (var i = 0; i < up.Count; i++)
                        for (var j = i + 1; j < up.Count; j++)
                        {
                            var (c, o) = (up[i].c, up[j].c);
                            if (Math.Abs(c.pos.x - o.pos.x) > 1.6 || Math.Abs(c.pos.z - o.pos.z) > 1.6) continue;
                            pairs++;
                            double inside = 0; var what = "";
                            foreach (var p in up[i].rods)
                                foreach (var q in up[j].rods)
                                {
                                    var least = 9.0;
                                    for (var g = 0; g <= 4; g++)
                                        for (var n = 0; n <= 4; n++)
                                        {
                                            double u = g / 4.0, v = n / 4.0;
                                            least = Math.Min(least, PaidLeave.Sim.V8.Hypot(p.a.x + (p.b.x - p.a.x) * u - q.a.x - (q.b.x - q.a.x) * v, p.a.y + (p.b.y - p.a.y) * u - q.a.y - (q.b.y - q.a.y) * v, p.a.z + (p.b.z - p.a.z) * u - q.a.z - (q.b.z - q.a.z) * v));
                                        }
                                    if (p.r + q.r - least > inside) (inside, what) = (p.r + q.r - least, string.CompareOrdinal(p.what, q.what) < 0 ? $"{p.what} in {q.what}" : $"{q.what} in {p.what}");
                                }
                            if (inside < 0.05) continue;
                            over++;
                            by[what] = by.GetValueOrDefault(what) + 1;
                            var id = c.id + " " + o.id;
                            var run = runs.GetValueOrDefault(id);
                            runs[id] = run = (k, k - run.last <= 1 ? run.n + 1 : 1);
                            longest = Math.Max(longest, run.n);
                            if (inside > most) (most, mostBy) = (inside, $"{id} {what} at {w.t:0.0}");
                            if (Environment.GetEnvironmentVariable("WHO") != null) Console.WriteLine($"     {call} {w.t:0.00} {id} {c.mob?.act ?? c.state} {o.mob?.act ?? o.state} {what} {inside:0.00}; apart {Math.Sqrt(Math.Pow(c.pos.x - o.pos.x, 2) + Math.Pow(c.pos.z - o.pos.z, 2)):0.00}");
                        }
                }
                if (Environment.GetEnvironmentVariable("WHO") != null) foreach (var c in app.Play.World.civilians) if (c.state is not ("idle" or "gone") || c.mob?.act == "duck") Console.WriteLine($"     at the end {c.id} {c.state} {c.mob?.act} wedged {c.mob?.wedged} {c.pos.x:0.00} {c.pos.z:0.00}");
                trips += (int)app.Play.World.mobs.trips;
                // What a crowd costs: only some of them are worked out anew for a picture (Core/Glances.cs). These films look through a narrower lens
                // (52 degrees) than the bodycam, and whoever looks nearer through it is worked out more often.
                var share = (PaidLeave.Core.Glances.All - posed) / (double)pics;
                Want(share < 12 + 0.15 * there, $"{call}: {share:0.0} of {there} people worked out in a picture");
                Console.WriteLine($"     {call}: {over} times in {runs.Count} pairs, the longest {longest} pictures, deepest {most:0.00} m ({mostBy}), trips {app.Play.World.mobs.trips}; " + string.Join(", ", by.Select(x => $"{x.Key} {x.Value}")));
                Console.WriteLine($"     {call}: legs through the fallen {across}, fallen in a wall or window {walls}, running on the spot {still}");
                overAll += over;
                (overThem, inWalls, onTheSpot) = (overThem + across, inWalls + walls, onTheSpot + still);
            }
            Want(overAll < 40, $"those who run from a shot don't run into each other ({overAll} times of {pairs}, {trips} trips)");
            Want(overThem < 20, $"nor walk through those who fell ({overThem} times)");
            Want(inWalls == 0, $"nobody falls into a wall or through a window ({inWalls} times)");
            if (Environment.GetEnvironmentVariable("CALL") == null) Want(trips >= 40, $"enough of them fall over each other to be funny ({trips} in four scenes)");
            Want(flashes == 0, $"nobody's pose flashes for one picture ({flashes} times)");
            // Everybody needs a third of a second to see that there is a wall. Nobody needs longer, or runs at it again and again.
            var jogger = jogs.OrderByDescending(x => x.Value).FirstOrDefault();
            Want(jogger.Value < 16 && onTheSpot < 80, $"nobody runs on the spot for long ({onTheSpot} pictures in all, the longest {jogger.Value}: {jogger.Key})");
            Want(held < 150, $"nor stands stuck while they want to get away ({held} times, at a wall, a post or a closed door)");
            Want(crouched < 20 && among < 20, $"nobody crouches inside somebody who lies there ({crouched} times), nor between two of them ({among} times)");
            Want(wades < 10, $"nor runs through a heap of them ({wades} times)");
            Want(rose < 10, $"nobody gets up inside somebody else ({rose} times)");
            return faults;
        }
        // ALONE=fallen: sixty people run from a shot, and some go down. Do the drawn legs of those who run go through those who lie there, and do
        // these lie in each other? Measured on the joints as they are drawn, not by the places in the rules. SEED=12 alone, WHO=1: names and times.
        if (Environment.GetEnvironmentVariable("ALONE") == "fallen")
        {
            PaidLeave.Sim.Gather.On = true;
            // Of those who lie there what is really in the way: trunk, head, thighs and shins, with how thick they are (m).
            List<(PaidLeave.Three.Vector3 a, PaidLeave.Three.Vector3 b, double r)> Rods(PaidLeave.People.Bones b)
            {
                PaidLeave.Three.Vector3 At(PaidLeave.Three.Object3D o, double up = 0) => new PaidLeave.Three.Vector3(0, up, 0).ApplyMatrix4(o.matrixWorld);
                var rods = new List<(PaidLeave.Three.Vector3, PaidLeave.Three.Vector3, double)> { (At(b.hips), At(b.neck), 0.17), (At(b.neck, 0.12), At(b.neck, 0.28), 0.17) };
                foreach (var (hip, knee) in new[] { (PaidLeave.People.Joint.HipL, PaidLeave.People.Joint.KneeL), (PaidLeave.People.Joint.HipR, PaidLeave.People.Joint.KneeR) })
                {
                    var shin = b.Rest(PaidLeave.People.Joint.Hips).y + b.Rest(hip).y + b.Rest(knee).y - 0.06;
                    rods.Add((At(b[hip]), At(b[knee]), 0.09));
                    rods.Add((At(b[knee]), At(b[knee], -shin), 0.07));
                }
                return rods;
            }
            static double Apart((PaidLeave.Three.Vector3 a, PaidLeave.Three.Vector3 b, double r) p, (PaidLeave.Three.Vector3 a, PaidLeave.Three.Vector3 b, double r) q)
            {
                var least = 9.0;
                // Seven spots along each are close enough for limbs this short.
                for (var i = 0; i <= 6; i++)
                    for (var j = 0; j <= 6; j++)
                    {
                        double k = i / 6.0, n = j / 6.0, x = p.a.x + (p.b.x - p.a.x) * k - q.a.x - (q.b.x - q.a.x) * n, y = p.a.y + (p.b.y - p.a.y) * k - q.a.y - (q.b.y - q.a.y) * n, z = p.a.z + (p.b.z - p.a.z) * k - q.a.z - (q.b.z - q.a.z) * n;
                        least = Math.Min(least, Math.Sqrt(x * x + y * y + z * z));
                    }
                return least - p.r - q.r;
            }
            int through = 0, into = 0, lay = 0;
            double deepest = 0, deep = 0;
            foreach (var seed in Environment.GetEnvironmentVariable("SEED") is { } one ? new[] { int.Parse(one) } : new[] { 12, 1, 2, 3 })
            {
                app.Alone("crowd:60:side", seed);
                Turn(6);
                var sunk = unity == null ? null : new PaidLeave.Core.Sunk(unity);
                var looked = 0;
                var since = new Dictionary<string, int>();
                for (var k = 0; k < double.Parse(Environment.GetEnvironmentVariable("SECONDS_LONG") ?? "12") * 30; k++)
                {
                    Turn(1 / rate);
                    app.Views.scene.UpdateMatrixWorld(true);
                    var w = app.Play.World;
                    var all = w.civilians.Select((c, i) => (c, h: app.Views.civilians[i])).Where(q => q.h.Bones.root.visible && q.c.state != "gone").ToList();
                    foreach (var (c, _) in all) since[c.id] = c.state == "down" ? since.GetValueOrDefault(c.id) + 1 : 0;
                    // Half a second to land.
                    var down = all.Where(q => since[q.c.id] > 15).Select(q => (q.c, rods: Rods(q.h.Bones))).ToList();
                    lay += down.Count;
                    if (sunk != null && w.frames.Count > looked) { looked = w.frames.Count; sunk.Look(w, app.Views.Falls); }
                    foreach (var (c, h) in all.Where(q => q.c.state != "down" && PaidLeave.Sim.RisingRules.RisingNow(w, q.c.id) == null))
                    {
                        var legs = Rods(h.Bones).Skip(2).ToList();
                        foreach (var d in down)
                        {
                            if (Math.Abs(d.c.pos.x - c.pos.x) > 3 || Math.Abs(d.c.pos.z - c.pos.z) > 3) continue;
                            var inside = -legs.Min(l => d.rods.Min(r => Apart(l, r)));
                            if (inside < 0.04) continue;
                            (through, deepest) = (through + 1, Math.Max(deepest, inside));
                            if (Environment.GetEnvironmentVariable("WHO") != null) Console.WriteLine($"     {seed} {w.t:0.0} {c.id} {c.mob?.act ?? "-"} in {d.c.id} by {inside:0.00}; at {c.pos.x:0.00} {c.pos.z:0.00}");
                        }
                    }
                    for (var i = 0; i < down.Count; i++)
                        for (var j = i + 1; j < down.Count; j++)
                        {
                            var inside = -down[i].rods.Min(a => down[j].rods.Min(b => Apart(a, b)));
                            if (inside < 0.06) continue;
                            (into, deep) = (into + 1, Math.Max(deep, inside));
                            if (Environment.GetEnvironmentVariable("WHO") != null && k % 10 == 0) Console.WriteLine($"     {seed} {w.t:0.0} {down[i].c.id} lies in {down[j].c.id} by {inside:0.00}");
                        }
                }
                if (sunk != null) Console.WriteLine($"     {seed}: {sunk.Said()}");
            }
            Console.WriteLine(unity != null ? "     as Unity's physics has them" : "     as the rules have them");
            Want(lay > 500 && through < lay / 300, $"no drawn leg goes through somebody on the ground ({through} times in {lay}, deepest {deepest:0.00} m)");
            Want(into < lay / 300, $"and those on the ground don't lie in each other ({into} times in {lay}, deepest {deep:0.00} m)");
            return faults;
        }
        // ALONE=speed: what a picture costs in two calls, in time and in new memory (what Unity has to sweep up again).
        if (speed)
        {
            var kept = new Counted();
            answers["screen.Render"] = a => { kept.Draw((PaidLeave.Three.Scene)a[0], (PaidLeave.Three.PerspectiveCamera)a[1]); effects.Drawn(); return null; };
            answers["screen.Draw"] = a => { kept.Draw(((IViews)a[0]).scene, ((IViews)a[0]).camera); effects.Drawn(); return null; };
            var asked = Environment.GetEnvironmentVariable("CALL") ?? (waste ? "gas-station-armed,grill-incident,bar-fight" : "traffic-stop,bar-fight");
            // CALL=all: every call there is, and a list of them with the slowest first.
            var every = asked == "all" ? app.Files.Book.Incidents.Select(i => i.id).Concat(app.Files.Book.Real.Select(i => i.id)).Distinct() : asked.Split(',');
            var table = new List<(double ms, string line)>();
            foreach (var call in every)
            {
                app.Alone(call, 12);
                kept.by.Clear();
                kept.missing = 0;
                // BOT=1: the chaos bot plays it, and shoots at drones, so that something happens. SKIP=70: so many seconds go by first.
                if (double.TryParse(Environment.GetEnvironmentVariable("SKIP"), out var skip)) { app.Play.TestInput = null; app.Play.Advance(skip); }
                if (waste || Environment.GetEnvironmentVariable("BOT") != null) app.Play.TestInput = PaidLeave.Core.Rough.Of(app.Play, 12);
                // START=1: from the very first picture on.
                // CARD=1: behind the loading card first, as a player has it, and from the moment it is gone.
                if (Environment.GetEnvironmentVariable("CARD") != null)
                    while (app.Waiting) { Turn(1 / 60.0); System.Threading.Thread.Sleep(10); }
                else if (Environment.GetEnvironmentVariable("START") == null && Environment.GetEnvironmentVariable("SHOTS") == null) Turn(6);
                (kept.all, kept.triangles, kept.drawn) = (0, 0, 0);
                (sum, n2, worst) = (0, 0, 0);
                each.Clear();
                Sweep.Unpacked.Clear();
                var (bytes, sweeps) = (GC.GetAllocatedBytesForCurrentThread(), GC.CollectionCount(0));
                // SHOTS=folder TIMES=2,5.5: pictures at those seconds, for shots.mjs, in place of the speed.
                if (Environment.GetEnvironmentVariable("SHOTS") is { } shots)
                {
                    Directory.CreateDirectory(shots);
                    foreach (var at in (Environment.GetEnvironmentVariable("TIMES") ?? "8").Split(',').Select(double.Parse))
                    {
                        Turn(60, () => app.Play.World.t >= at);
                        var eye = app.Views.camera;
                        Shots.Write($"{shots}/{call.Replace(':', '-')}-{at:00.0}.tri", app.Views.scene, eye, eye.fov, eye.position, 30);
                    }
                    continue;
                }
                Console.WriteLine($"SPEED {call}");
                mute = Environment.GetEnvironmentVariable("STILL") != null;
                PaidLeave.Core.Timed.Memory = GC.GetAllocatedBytesForCurrentThread;
                PaidLeave.Core.Timed.Begin();
                var (most, all, pics) = (new Counted.Load(), new Counted.Load(), 0);
                var posed = PaidLeave.Core.Glances.All;
                Counted.Load seen = null;
                Turn(double.Parse(Environment.GetEnvironmentVariable("SECONDS_LONG") ?? (waste ? "12" : "20")), () =>
                {
                    var l = kept.load;
                    if (l == seen) return app.Desk.Mode != "play";
                    seen = l; pics++;
                    foreach (var f in typeof(Counted.Load).GetFields())
                    {
                        var v = (long)f.GetValue(l);
                        f.SetValue(all, (long)f.GetValue(all) + v);
                        f.SetValue(most, Math.Max((long)f.GetValue(most), v));
                    }
                    return app.Desk.Mode != "play";
                });
                pics = Math.Max(1, pics);
                var news = (GC.GetAllocatedBytesForCurrentThread() - bytes) / 1024.0 / n2;
                Console.WriteLine($"     {Sweep.Unpacked.Values.Sum()} recordings unpacked, {Sweep.Unpacked.Values.Sum(n => n - 1)} of them not for the first time");
                Console.WriteLine($"     {(PaidLeave.Core.Glances.All - posed) / (double)pics:0.0} people of the crowd posed in a picture, {app.Views.civilians.Count} there");
                Console.WriteLine($"     until {app.Play.World.t:0} s, {app.Desk.Mode}");
                Console.WriteLine($"     for Unity, a picture (most): {string.Join(", ", typeof(Counted.Load).GetFields().Select(f => $"{f.Name} {(long)f.GetValue(all) / pics} ({f.GetValue(most)})"))}");
                foreach (var (who, n) in kept.by.OrderByDescending(x => x.Value.loose).Take(6).Concat(kept.by.OrderByDescending(x => x.Value.corners).Take(5))) Console.WriteLine($"       {who}: {n.loose / pics:0.0} loose, {n.corners / pics:0} corners sent a picture");
                Console.WriteLine($"     {call}: {sum / n2:0.00} ms a picture, worst {worst:0}, {(GC.GetAllocatedBytesForCurrentThread() - bytes) / 1024.0 / n2:0} KB of new memory each, swept {GC.CollectionCount(0) - sweeps} times");
                Console.WriteLine($"     {kept.all / kept.drawn} pieces drawn, {kept.triangles / kept.drawn / 1000} thousand triangles; {kept}");
                Want(kept.missing == 0, $"{call}: {kept.missing} things drawn that were let go of");
                // BODY=1: what somebody of the crowd is made of.
                if (Environment.GetEnvironmentVariable("BODY") != null)
                    foreach (var h in new[] { 4, 12, 20, 25, 31, 37, 44, 50, 60 }.Where(k => k < app.Views.civilians.Count).Select(k => app.Views.civilians[k]))
                    {
                        var parts = new List<string>();
                        long total = 0;
                        h.Bones.root.Traverse(o =>
                        {
                            if (o is not PaidLeave.Three.Mesh m) return;
                            var c = ((m.geometry.instead ?? m.geometry).index?.count ?? m.geometry.GetAttribute("position")?.count ?? 0) / 3;
                            if (m.visible) total += c;
                            parts.Add($"{m.parent?.name}/{m.name}{(m.visible ? "" : "(off)")}{(m.castShadow ? "" : "(no shadow)")} {c}");
                        });
                        Console.WriteLine($"     BODY {total} at {h.Bones.root.position.DistanceTo(app.Views.camera.position):0.0} m: " + string.Join(", ", parts));
                    }
                // DRAWS=1: which things are drawn in the last picture, by what they hang from.
                if (Environment.GetEnvironmentVariable("DRAWS") != null)
                {
                    var (by, hang) = (new Dictionary<string, (int n, long corners, int shadows)>(), new List<string>());
                    void Look(PaidLeave.Three.Object3D o, string who)
                    {
                        if (!o.visible) return;
                        if (app.Views.civilians.Any(h => h.Bones.root == o)) who = "somebody";
                        else if (o.name != "") who = who.StartsWith("somebody") ? "somebody " + o.name.Split(':')[0..Math.Min(2, o.name.Split(':').Length)].Aggregate((x, y) => x + ":" + y) : o.name;
                        if (o is PaidLeave.Three.Mesh m && m.material is not { visible: false })
                        {
                            var g = m.geometry.instead ?? m.geometry;
                            by.TryGetValue(who, out var was);
                            by[who] = (was.n + 1, was.corners + (g.index?.count ?? g.GetAttribute("position")?.count ?? 0), was.shadows + (m.castShadow ? 1 : 0));
                        }
                        foreach (var c in o.children) Look(c, who);
                    }
                    Look(app.Views.scene, "");
                    foreach (var (who, n) in by.OrderByDescending(x => x.Value.n).Take(40)) Console.WriteLine($"     DRAWS {n.n} ({n.shadows} with a shadow), {n.corners / 1000}k corners: {who}");
                }
                // The heaviest stretch of 60 pictures: half of them took longer than this (a memory sweep here and there doesn't count).
                var heavy = Enumerable.Range(0, Math.Max(1, each.Count / 60)).Select(i => (ms: each.Skip(i * 60).Take(60).OrderBy(x => x).ElementAtOrDefault(30), i)).Max();
                table.Add((heavy.ms, $"{sum / Math.Max(1, n2),6:0.00} ms, heaviest {heavy.ms,5:0.0} at picture {heavy.i * 60,4}, longest {worst,4:0}; loose {all.loose / pics,4} ({most.loose,4}), corners {all.looseCorners / pics / 1000,4}k ({most.looseCorners / 1000,4}k), standing {most.stands,5}, corners {most.standCorners / 1000,5}k, sent {all.sentCorners / pics,5} ({most.sentCorners / 1000,4}k)  {call}"));
                if (asked != "all") Console.Write(PaidLeave.Core.Timed.Say());
                PaidLeave.Core.Timed.On = false;
                // Time differs with the computer, memory does not.
                var (kb, far) = Painted.Measure();
                if (!waste) continue;
                Want(kb < Painted.Most, $"{call}: painting the display makes {kb:0} KB of new memory a picture, at most {Painted.Most}");
                Want(far < 4000, $"{call}: the display looks the same as painted from nothing ({far} dots off)");
                Want(news < Painted.Play, $"{call}: the game itself makes {news:0} KB of new memory a picture, at most {Painted.Play}");
            }
            foreach (var (_, line) in table.OrderByDescending(x => x.ms)) Console.WriteLine("TABLE " + line);
            if (PaidLeave.Items.Inflatable.Stitched > 0) Console.WriteLine($"     {PaidLeave.Items.Inflatable.Stitched} suits sewn, one a picture at most, the slowest {PaidLeave.Items.Inflatable.Longest:0.0} ms");
            return faults;
        }
        // ALONE=memory: calls one after the other, twice round. What Unity is given to keep must not grow with them.
        if (Environment.GetEnvironmentVariable("ALONE") == "memory")
        {
            var kept = new Counted();
            answers["screen.Render"] = a => { kept.Draw((PaidLeave.Three.Scene)a[0], (PaidLeave.Three.PerspectiveCamera)a[1]); effects.Drawn(); return null; };
            answers["screen.Draw"] = a => { kept.Draw(((IViews)a[0]).scene, ((IViews)a[0]).camera); effects.Drawn(); return null; };
            var first = 0L;
            for (var round = 0; round < 3; round++)
            {
                foreach (var call in new[] { "birch-produce", "bar-fight", "bank-heist" })
                {
                    app.Alone(call, 12);
                    Turn(4);
                    GC.Collect(); GC.WaitForPendingFinalizers();
                    Turn(4);
                    Console.WriteLine($"     {call}: {kept}; worst picture {worst:0} ms");
                    worst = 0;
                }
                if (round == 0) first = kept.bytes;
            }
            Want(kept.let > 0 && kept.missing == 0, $"{kept.let} things let go of, {kept.missing} of them still wanted");
            Want(kept.resized == 0, $"{kept.resized} pictures changed their size (Canvas.cs can not do that)");
            Want(Counted.Smaller() is var small && small.wrong == null, $"the smaller copies of a painted picture: {small.wrong ?? "right"}, {small.ms:0.0} ms for a face");
            // Unity's file of pipelines (Core/Prepared.cs): goes with a new build and when it is too large, and nothing else in the folder does.
            var temp = Directory.CreateDirectory(made + "/temp").FullName;
            var (pipes, other) = (temp + "/" + Prepared.Name, temp + "/keep.bin");
            string After(string build, int size)
            {
                File.WriteAllBytes(other, new byte[9 << 20]);
                if (size > 0) File.WriteAllBytes(pipes, new byte[size]);
                Prepared.Clear(temp, build);
                return File.Exists(other) ? File.Exists(pipes) ? "stays" : "goes" : "took something else along";
            }
            var cleared = $"{After("a", 1000)}, {After("a", 1000)}, {After("b", 1000)}, {After("b", 9 << 20)}, {After("b", 1000)}";
            Want(cleared == "goes, stays, goes, goes, stays", "old pipelines: " + cleared);
            Want(Counted.Packed() == null, $"a sheet packed away and painted on again: {Counted.Packed() ?? "the same, dot for dot"}");
            Want(kept.bytes < first * 1.15, $"after nine calls Unity keeps {kept.bytes / 1e6:0} MB, after three it was {first / 1e6:0}");
            Want(faults == 0, $"{faults} faults in all");
            return faults;
        }
        // ALONE=shift: a whole shift by the chaos bot, quickly (SEED=12, LENGTH=720 s, TIME=day, dusk or night): how long the picture is black, and what stays in memory.
        if (Environment.GetEnvironmentVariable("ALONE") == "shift")
        {
            double Of(string name, double or) => double.TryParse(Environment.GetEnvironmentVariable(name), out var v) ? v : or;
            Sim.Gather.On = Environment.GetEnvironmentVariable("CROWDS") != "0";
            app.Desk.StartShift(Json.Object(("seed", Of("SEED", 12)), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy"), ("length", Of("LENGTH", 720)), ("early", true), ("time", Environment.GetEnvironmentVariable("TIME") ?? "day")));
            app.Desk.Mode = "play";
            app.Play.Input.Resume();
            var chaos = Sim.Chaos.ChaosBot(Of("SEED", 12));
            app.Play.Autopilot = (shift, w) =>
            {
                var to = shift != null && shift.call == null ? shift.calls.Find(c => c.state == "enRoute") : null;
                if (to == null) return chaos(w, 0);
                (w.officer.seated, w.officer.pos) = (null, new Sim.Vec3(to.at));
                return Sim.WorldRules.EmptyInput(w);
            };
            // The clock on the bodycam and the sky over each call, to hold its video against.
            var asPlayed = new Dictionary<double, (string clock, string sky)>();
            var hidden = System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Instance;
            string Sky()
            {
                var whole = app.Views.GetType().GetField("whole", hidden).GetValue(app.Views);
                return ((Sim.LevelEnv)whole.GetType().GetField("env", hidden).GetValue(whole)).background?.ToString();
            }
            // Whoever is in the street, and whether it is still them after a call: made anew they held up its last picture, a black one.
            List<PaidLeave.People.IPerson> Street() => ((List<PaidLeave.People.IPerson>)app.Views.GetType().GetField("walkers", hidden).GetValue(app.Views)).ToList();
            var (street, patrolled, strangers, closed) = (new List<PaidLeave.People.IPerson>(), true, 0, 0);
            var (arrivals, elsewhere) = (0, new List<string>());
            var fresh = 0;
            var tooSoon = 0;
            var (cuts, whole, emptied) = (0, 0, new List<string>());
            int Shown() { int In(PaidLeave.Three.Object3D o) => o.visible ? 1 + o.children.Sum(In) : 0; return In(app.Views.scene); }
            List<Caption> Words() => (List<Caption>)app.Play.GetType().GetField("captions", hidden).GetValue(app.Play);
            var (stale, stamp, first, jumps) = (0, 0.0, 0.0, new List<string>());
            var (lateOnes, slowest, wrongly, nobodies, waiting, awaited, unseen) = (0, 0, 0, 0, 0, 0, 0);
            var (dark, longest, next, before, seen) = (0.0, 0.0, 0.0, GC.GetTotalAllocatedBytes(), "");
            for (var i = 0; i < Of("LENGTH", 720) * 60 && app.Desk.Mode == "play"; i++)
            {
                var s = app.Play.Shift;
                var (w, now) = (app.Play.World, s.t);
                var said = $"{w.incident.id}, ended {w.mission.ended} {w.mission.endReason}";
                var m = w.mission;
                var u = PaidLeave.Replay.CamOff.Clock(m.ended, m.endReason, m.endAt, w.t);
                if (u >= 0 && PaidLeave.Replay.CamOff.Look(u).black || Sim.SceneRules.SceneDark(w)) (dark, seen) = (dark + 1 / 30.0, said);
                else
                {
                    if (dark > 0) Console.WriteLine($"     black for {dark:0.0} s until {now:0} s: {seen}");
                    (longest, dark) = (Math.Max(longest, dark), 0);
                }
                if (now >= next)
                {
                    var all = GC.GetTotalAllocatedBytes() - before;
                    Console.WriteLine($"     {now:0} s: {GC.GetTotalMemory(true) / 1048576.0:0} MB kept, {all / 1048576.0:0} MB made and mostly let go of so far; patrol {s.patrol.frames.Count} pictures kept, this call {(s.call ?? s.patrol).frames.Count}; calls {string.Join(" ", s.calls.Select(c => c.state))}");
                    next += 120;
                }
                if (s.call != null && w == s.call && w.scene?.clock == null && app.Views.Everybody) asPlayed[w.seed] = (s.time == "night" ? w.incident.clock : PaidLeave.Core.PlayFacts.Stamp(w, s).Substring(0, 8), Sky());
                var wasOn = s.call != null;
                // A line of dispatch's that nobody gets round to, as behind a talkative scene.
                if (wasOn && i % 30 == 0) { app.Sounds.Engine.Speech.Say("Birch Market. Vendor won't pack up.", "dispatch"); app.Sounds.Engine.Speech.Say("Birch Market, 18 Market St.", "dispatch"); }
                var oldWords = Words().ToList();
                var oldWorld = app.Play.World;
                whole = Shown();
                if (!wasOn && i % 30 == 0) Words().Add(new Caption("DISPATCH", "Medic 7 is staging nearby.", app.Play.World.t + 5));
                app.Play.Advance(1 / 30.0);
                // No frame of the other world yet: the picture at the cut is the last one, whole, not the old place with nobody in it.
                if (app.Play.World != oldWorld)
                {
                    var was = drawn;
                    Turn(1 / 1000.0);
                    cuts++;
                    if (app.Play.Arriving && app.Play.Shift.call == null && app.Desk.Now.CallsDone == app.Play.Shift.calls.Count(c => c.state == "done" && c.result != null)) tooSoon++;
                    // (Not handed over again, Unity draws the town and nobody in it.)
                    if (Shown() != whole || drawn == was) emptied.Add($"{app.Play.World.incident.id} {whole} to {Shown()} things");
                }
                if (app.Play.World != oldWorld) stale += Words().Count(c => c.Text == "Medic 7 is staging nearby." || wasOn && oldWords.Contains(c));
                var stamped = PaidLeave.Core.PlayFacts.Hud(app.Play.World, app.Play.Shift, false);
                if (app.Play.World.scene?.clock == null)
                {
                    var hour = stamped.Clock.Split(':').Select(double.Parse).ToArray();
                    var at = hour[0] * 3600 + hour[1] * 60 + hour[2] + stamped.T;
                    if (at < stamp - 0.01 || stamp > 0 && at > stamp + 2 || CamDay.On(at) != (at < 86400 ? "2026-11-25" : "2026-11-26")) jumps.Add($"{stamp:0} to {at:0}, {CamDay.Text}");
                    (stamp, first) = (at, first == 0 ? at : first);
                }
                if (wasOn && app.Play.Shift.call == null)
                {
                    var queue = app.Sounds.Engine.Speech.GetType().GetField("queue", hidden).GetValue(app.Sounds.Engine.Speech);
                    foreach (var q in (System.Collections.IEnumerable)queue.GetType().GetField("queue", hidden).GetValue(queue))
                        if (((PaidLeave.GameSound.SpeechQueue.Job)q.GetType().GetField("Job", hidden).GetValue(q)).Radio) waiting++;
                }
                if (app.Play.Shift.call != null && patrolled)
                {
                    (street, patrolled) = (Street(), false);
                    // The call's first own picture.
                    app.Play.Advance(1 / 30.0);
                    Turn(1 / 1000.0);
                    if (app.Play.Cut) fresh++;
                    // Whoever was not ready in time is there a few pictures later, and out of sight until then.
                    object Mine(string name) => app.Views.GetType().GetField(name, hidden).GetValue(app.Views);
                    int Late() => ((System.Collections.ICollection)Mine("later")).Count;
                    List<PaidLeave.People.IPerson> There() => (List<PaidLeave.People.IPerson>)Mine("bystanders");
                    var asked = (List<PaidLeave.Sculpting.Look>)Mine("civLooks");
                    string Worn(PaidLeave.Sculpting.Look l) => $"{l.top} {l.bottom} {l.skin} {l.hair} {l.outfitName} {l.woman} {l.build} {l.hat}";
                    var opening = true;
                    void Dressed()
                    {
                        var gone = false;
                        for (var k = 0; k < Math.Min(asked.Count, There().Count); k++)
                            if (asked[k] is { } l && There()[k].Bones.root.visible && Worn(l) != Worn(There()[k].Look)) wrongly++;
                        // The picture lies between the last two.
                        var f = app.Play.World.frames[Math.Max(0, app.Play.World.frames.Count - 2)];
                        var officer = f.officer;
                        for (var k = 0; k < There().Count && k < f.civilians.Count; k++)
                        {
                            double dx = f.civilians[k].pos.x - officer.pos.x, dz = f.civilians[k].pos.z - officer.pos.z, far = Math.Sqrt(dx * dx + dz * dz);
                            gone |= There()[k] == Mine("nobody") && far < 24 && -Math.Sin(officer.yaw) * dx - Math.Cos(officer.yaw) * dz > far * 0.35;
                        }
                        // Only from the first picture on: whoever spins round right after it may see one of the others come.
                        if (!(opening &= gone)) return;
                        awaited++;
                        if (faded < 1) unseen++;
                    }
                    Dressed();
                    lateOnes += Late();
                    var turns = 0;
                    for (; (Late() > 0 || turns < 2) && turns < 200; turns++) { app.Play.Advance(1 / 30.0); Turn(1 / 1000.0); Dressed(); }
                    slowest = Math.Max(slowest, turns);
                    nobodies += There().Count(h => h == Mine("nobody"));
                }
                if (i % 15 == 0 || app.Play.Shift.call == null && !patrolled) Turn(1 / 1000.0);
                if (app.Play.Shift.call == null && !patrolled && app.Desk.Mode == "play")
                {
                    (patrolled, closed) = (true, closed + 1);
                    strangers += Street().Take(street.Count).Count(h => !street.Contains(h));
                }
                // The first pictures in another world are of where the officer is now, not of where he was there last.
                if (app.Play.World != oldWorld)
                    for (var k = 0; k < 4 && app.Desk.Mode == "play"; k++)
                    {
                        app.Play.Advance(1 / 30.0);
                        var (was, eye, he) = (drawn, app.Views.camera.position, app.Play.World.officer.pos);
                        Turn(1 / 1000.0);
                        if (app.Play.Cut) fresh++;
                        var off = Math.Sqrt(Math.Pow(eye.x - he.x, 2) + Math.Pow(eye.z - he.z, 2));
                        if (drawn > was && ++arrivals > 0 && off > 3) elsewhere.Add($"{app.Play.World.incident.id} {k}: {off:0} m");
                    }
            }
            Want(closed > 0 && street.Count > 0 && strangers == 0, $"after {closed} calls the same {street.Count} people are in the street, {strangers} made anew");
            Want(wrongly == 0 && unseen == 0 && nobodies == 0 && slowest < 200, $"{lateOnes} people were not ready as a call began; all there {slowest} pictures later at most, {nobodies} never, {wrongly} seen in somebody else's clothes; {awaited} first pictures with somebody missing before the officer, {unseen} of them not dark");
            Want(elsewhere.Count == 0 && arrivals > 0, $"{arrivals} pictures right after a call began or ended, {elsewhere.Count} of them from somewhere else in town: {string.Join("; ", elsewhere.Take(5))}");
            Want(emptied.Count == 0 && cuts > 1, $"{cuts} times a call began or ended, {emptied.Count} of them with a picture of the old place half empty: {string.Join("; ", emptied.Take(4))}");
            Want(app.Desk.Mode == "play" || Doc.ById("code4Toast") == null, $"when the shift ends the card about its last call is gone with the first picture of the video ({app.Desk.Mode})");
            Want(tooSoon == 0, $"{tooSoon} times the card about a call came over the last picture of it");
            Want(fresh == cuts, $"{fresh} of {cuts} first pictures of another place wait for their own display");
            Want(stale == 0, $"{stale} old texts were still up as a call began or ended");
            Want(jumps.Count == 0 && first > 0, $"the camera's clock went on without a jump from {first / 3600:0.00} h to {stamp / 3600:0.00} h; jumps: {string.Join("; ", jumps.Take(4))}");
            Want(waiting == 0, $"{waiting} radio lines of a call that is over still wait to be said");
            var finished = app.Play.Shift.calls.FindAll(c => c.recording != null && asPlayed.ContainsKey(c.recording.seed));
            app.Video.Videos.Exit();
            app.Desk.Mode = "video";
            // The best moments, one behind the other: a picture that takes long must not find the screen dark, for it stays up meanwhile.
            if (finished.Count > 1)
            {
                var reel = app.Video.Player;
                var plan = Sim.DirectorBest.PlanBest(finished.ConvertAll(c => new Sim.PlanBestRecs { events = c.recording.events, frames = c.recording.frames, duration = c.recording.duration }));
                var best = plan.ConvertAll(b => Json.Object(
                    ("rec", app.Video.Videos.Keep(finished[(int)b.index].recording, Sim.ReviewRules.ComputeReview(finished[(int)b.index].recording))), ("review", Json.Object()),
                    ("start", b.start), ("end", b.end), ("label", b.label)));
                var black = plan.ConvertAll(_ => 0);
                var (ended, held, clear) = (false, new List<string>(), 0.0);
                app.Desk.Mode = "video";
                // As a shift ends the last call's footage has only just begun to be written out: the card comes up meanwhile, in real time, and can be skipped.
                var fresher = plan.ConvertAll(b => Json.Object(("rec", app.Video.Videos.Keep(new Sim.Recording(finished[(int)b.index].recording), Sim.ReviewRules.ComputeReview(finished[(int)b.index].recording))),
                    ("review", Json.Object()), ("start", b.start), ("end", b.end), ("label", b.label)));
                var (since, skipped) = (Stopwatch.StartNew(), false);
                app.Video.Videos.PlayBest(fresher, 0, () => skipped = true);
                while (reel.Seen < 0.9 && since.ElapsedMilliseconds < 9000) { Turn(1 / 60.0); System.Threading.Thread.Sleep(8); }
                Want(since.ElapsedMilliseconds < 600, $"the card of the best moments is up after {since.ElapsedMilliseconds} ms, though the footage is still being written out");
                app.Video.Videos.Exit();
                Want(skipped, "and it can be skipped while it waits");
                since.Restart();
                app.Video.Videos.PlayBest(fresher, 0, () => ended = true);
                while (reel.Showing is { card: true } && since.ElapsedMilliseconds < 20000)
                {
                    (worst, n2) = (0, 0);
                    Turn(1 / 31.0);
                    if (worst > 120) Want(clear > 0.9, $"the card that waits for its footage: {worst:0} ms with {clear:0.00} of it to be seen meanwhile");
                    clear = reel.Seen;
                    System.Threading.Thread.Sleep(8);
                }
                Want(reel.Showing is { card: false }, $"and the footage follows by itself, {since.ElapsedMilliseconds} ms after the shift ended");
                app.Video.Videos.Exit();
                (ended, clear) = (false, 0);
                app.Video.Videos.PlayBest(best, 0, () => ended = true);
                for (var i = 0; i < 900 && !ended; i++)
                {
                    (worst, n2) = (0, 0);
                    Turn(1 / 31.0);
                    if (worst > 30) held.Add($"{i}: {worst:0} ms at {clear:0.00}");
                    if (worst > 120 && i > 0) Want(clear > 0.9, $"best moments: {worst:0} ms with {clear:0.00} of the card or the footage to be seen meanwhile");
                    clear = reel.Seen;
                    if (reel.Showing is { card: false } now)
                    {
                        var of = finished[(int)plan[now.k].index].recording;
                        var off = of.events.Find(e => e.type == "camOff");
                        if (off != null && PaidLeave.Replay.CamOff.Look(reel.Time - off.t + PaidLeave.Replay.FromRulesCameras.CamOffPress).black || Sim.SceneRules.DarkAt(of.events, reel.Time)) black[now.k]++;
                    }
                }
                for (var k = 0; k < plan.Count; k++)
                    Want(black[k] < 3, $"best moment {k + 1}, {finished[(int)plan[k].index].incidentId} {plan[k].start:0.0} to {plan[k].end:0.0} of {finished[(int)plan[k].index].recording.duration:0.0} s: {black[k]} of 30 pictures a second are black");
                Want(ended, $"the best moments of {best.Count} calls end; long pictures: {string.Join(", ", held)}");
            }
            app.Desk.Mode = "video";
            foreach (var c in finished)
            {
                var (r, was) = (c.recording, asPlayed[c.recording.seed]);
                app.Video.Videos.Start(app.Video.Videos.Keep(r, Sim.ReviewRules.ComputeReview(r)), Json.Object(), 0);
                Turn(0.2);
                if (Environment.GetEnvironmentVariable("SHOTS") != null) Shot("title-" + r.incidentId);
                Want((r.clock, Sky()) == was, $"{r.incidentId}, {app.Play.Shift.time}: the video has the clock and sky of the play: {was}, {r.clock}, {Sky()}");
                app.Video.Videos.Exit();
            }
            // What of it is footage: the rules' own, and the copy the video reads.
            long Live() => GC.GetTotalMemory(true);
            var had = Live();
            var reels = (System.Collections.IList)app.Video.Videos.GetType().GetField("kept", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance).GetValue(app.Video.Videos);
            var (frames, count) = (0, reels.Count);
            foreach (var k in reels)
            {
                frames += ((Sim.Recording)k.GetType().GetField("Of").GetValue(k)).frames.Count;
                foreach (var n in new[] { "Work", "Read" }) k.GetType().GetField(n).SetValue(k, null);
            }
            var bare = Live();
            reels.Clear();
            foreach (var c in app.Play.Shift?.calls ?? new List<Sim.ShiftCall>()) c.recording = null;
            Console.WriteLine($"     at the end {had / 1048576} MB; {count} films of {frames} pictures: the video's copies {(had - bare) / 1048576} MB, the rules' own {(bare - Live()) / 1048576} MB");
            Want(longest < 1.5, $"the picture was never black for longer than {longest:0.0} s");
            Want(faults == 0, $"{faults} faults in all");
            return faults;
        }
        // ALONE=stops: a shift to its end, and every picture that holds the game up. ALONE=loading: only how calls and shifts begin behind their card.
        if (Environment.GetEnvironmentVariable("ALONE") is "stops" or "loading")
        {
            var kept = new Counted();
            var draw = new Stopwatch();
            void Shown(PaidLeave.Three.Scene scene, PaidLeave.Three.PerspectiveCamera eye) { draw.Start(); kept.Draw(scene, eye); draw.Stop(); effects.Drawn(); }
            answers["screen.Share"] = a => { if (a.Length > 0) kept.Share = (double)a[0]; return null; };
            answers["screen.Settled"] = _ => kept.Settled;
            // Waits behind the card, in real time as a player does, until the game itself is on the display.
            void Loading(string what)
            {
                var (from, pictures, most, all) = (Stopwatch.StartNew(), 0, 0.0, new List<double>());
                var t0 = app.Play.World.t;
                while (from.Elapsed.TotalSeconds < 30)
                {
                    (worst, n2) = (0, 0);
                    Turn(1 / 60.0);
                    (pictures, most) = (pictures + 1, Math.Max(most, worst));
                    all.Add(worst);
                    if (worst > 60) Console.WriteLine($"     picture {pictures} of {what}: {worst:0} ms{(app.Views.Building ? ", while it is built" : "")}, {GC.CollectionCount(2)} big tidyings so far");
                    if (!words.Contains("GOING 10-8")) break;
                    if (Environment.GetEnvironmentVariable("SHOTS") is { } to && pictures % 20 == 0 && sheet.Turn(true) is { } p)
                    {
                        using var image = SkiaSharp.SKImage.FromPixelCopy(new SkiaSharp.SKImageInfo(p.Wide, p.High, SkiaSharp.SKColorType.Rgba8888, SkiaSharp.SKAlphaType.Premul), p.Dots, p.Wide * 4);
                        using var png = image.Encode(SkiaSharp.SKEncodedImageFormat.Png, 100);
                        File.WriteAllBytes($"{to}/loading-{what}-{pictures}.png", png.ToArray());
                    }
                    System.Threading.Thread.Sleep(Math.Max(0, 16 - (int)worst));
                }
                Want(!words.Contains("GOING 10-8"), $"{what} is there after {from.Elapsed.TotalSeconds:0.0} s, {pictures} pictures, the game's clock went on {app.Play.World.t - t0:0.00} s");
                Want(most < 700, $"{what}: the card stood still for {most:0} ms at most; longest {string.Join(" ", all.OrderByDescending(x => x).Take(6).Select(x => x.ToString("0")))}");
                Want(app.Views.Everybody, "everybody in the street has a body");
            }
            answers["screen.Render"] = a => { Shown((PaidLeave.Three.Scene)a[0], (PaidLeave.Three.PerspectiveCamera)a[1]); return null; };
            answers["screen.Draw"] = a => { Shown(((IViews)a[0]).scene, ((IViews)a[0]).camera); return null; };
            var chaos = Sim.Chaos.ChaosBot(7);
            // Somebody looks at the title screen for a few seconds, as anybody does.
            for (var wait = Stopwatch.StartNew(); wait.Elapsed.TotalSeconds < 8;) { Turn(1 / 60.0); System.Threading.Thread.Sleep(8); }
            var start = Stopwatch.StartNew();
            app.Desk.StartShift(Json.Object(("seed", 4), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy"), ("length", 600), ("early", true)));
            Console.WriteLine($"     starting: {start.Elapsed.TotalMilliseconds:0} ms");
            app.Desk.Mode = "play";
            app.Play.Input.Resume();
            Loading("a shift");
            if (Environment.GetEnvironmentVariable("ALONE") == "loading")
            {
                Turn(2);
                // And back to the title screen: its street is built while the menus go on.
                void Title(string what, double most)
                {
                    var (all, from) = (new List<double>(), Stopwatch.StartNew());
                    app.Desk.Stop();
                    app.Desk.Mode = "menu";
                    app.Desk.ShowLevel("traffic-stop", true);
                    all.Add(from.Elapsed.TotalMilliseconds);
                    var dark = 0;
                    for (var i = 0; i < 2000; i++)
                    {
                        (worst, n2) = (0, 0);
                        Turn(1 / 30.0);
                        all.Add(worst);
                        if (orders > 0) dark++;
                        else if (!app.Views.Building) break;
                        System.Threading.Thread.Sleep(Math.Max(0, 16 - (int)worst));
                    }
                    Want(!app.Views.Building && orders == 0, $"{what}: the street behind the title is there after {from.Elapsed.TotalSeconds:0.0} s, {dark} dark pictures");
                    Want(all.Max() < most, $"{what}: longest pictures {string.Join(" ", all.OrderByDescending(x => x).Take(5).Select(x => x.ToString("0")))} ms");
                }
                Title("from a shift", 500);
                Turn(1);
                app.Desk.StartShift(Json.Object(("seed", 5), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy"), ("length", 600), ("early", true)));
                app.Desk.Mode = "play";
                app.Play.Input.Resume();
                Turn(0.3);
                Want(app.Views.Building, "a second shift is still being built");
                Title("left while it was built", 500);
                // A second shift in a town that is there already: its people too are made behind the card, not all of them in the first picture of play.
                for (var again = 0; again < 2; again++)
                {
                    app.Desk.Stop();
                    app.Desk.Mode = "menu";
                    Turn(0.2);
                    app.Desk.StartShift(Json.Object(("seed", 6 + again), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy"), ("length", 600), ("early", true), ("time", "dusk")));
                    app.Desk.Mode = "play";
                    app.Play.Input.Resume();
                    Loading(again == 0 ? "a shift after that" : "one more in the same town");
                    (worst, n2) = (0, 0);
                    Turn(1);
                    Want(worst < 150, $"and then no picture of its first second takes longer than {worst:0} ms");
                }
                Want(kept.missing == 0, $"{kept.missing} things drawn that were let go of");
                foreach (var id in new[] { "bar-fight", "traffic-stop", "bank-heist" })
                {
                    app.Desk.Stop();
                    app.Desk.Mode = "menu";
                    Turn(0.5);
                    app.Alone(id, 12);
                    Loading(id);
                    Turn(1);
                }
                // Left at once, and begun anew while the place is still being built.
                app.Alone("bar-fight", 3);
                Turn(0.05);
                app.Desk.Stop();
                app.Desk.Mode = "menu";
                Turn(0.1);
                app.Alone("traffic-stop", 4);
                Turn(0.05);
                app.Alone("bar-fight", 5);
                Loading("the third of three in a row");
                Turn(1);
                Want(app.Play.World.incident.id == "bar-fight" && kept.missing == 0, $"it is the last one that plays, and {kept.missing} things drawn that were let go of");
                Want(faults == 0, $"{faults} faults in all");
                return faults;
            }
            (string, double) At() => (app.Desk.Mode, app.Play.Shift?.t ?? 0);
            void Look(int pictures)
            {
                for (var i = 0; i < pictures; i++)
                {
                    (worst, n2) = (0, 0);
                    draw.Reset();
                    var gcs = GC.CollectionCount(2);
                    Turn(1 / 30.0);
                    if (worst > 60) Console.WriteLine($"     {At()} picture {i}: {worst:0} ms, {draw.Elapsed.TotalMilliseconds:0} of it handing over, {GC.CollectionCount(2) - gcs} big tidyings; {app.Play.World?.incident.id} {app.Play.Shift?.call?.incident.id}");
                }
            }
            Look(60 * 30);
            app.Play.Autopilot = (shift, w) =>
            {
                var to = shift != null && shift.call == null ? shift.calls.Find(c => c.state == "enRoute") : null;
                if (to == null) return chaos(w, 0);
                (w.officer.seated, w.officer.pos) = (null, new Sim.Vec3(to.at));
                return Sim.WorldRules.EmptyInput(w);
            };
            Console.WriteLine("     fast forward");
            for (var i = 0; i < 2400 && app.Desk.Mode == "play"; i++) { app.Play.Advance(1); Look(3); }
            Console.WriteLine("     its best moments");
            Look(300);
            app.Video.Videos.Exit();
            Look(60);
            return faults;
        }
        // ALONE=video, or video:bar-fight: the words of an incident video stay above its buttons, in windows of several sizes. Every size leaves
        // a picture in SHOTS, when that names a folder.
        if (alone.StartsWith("video"))
        {
            var call = alone.Length > 6 ? alone[6..] : "traffic-stop";
            app.Alone(call, 12);
            var bot2 = Sim.Chaos.ChaosBot(7);
            app.Play.Autopilot = (_, w) => bot2(w, 0);
            for (var i = 0; i < 300 && app.Desk.Mode == "play"; i++) { app.Play.Advance(1); Turn(0.1); }
            Turn(1);
            var shots = Environment.GetEnvironmentVariable("SHOTS");
            Painter seen = null;
            foreach (var (w, h) in new[] { (1280, 720), (1366, 768), (1920, 1080), (2560, 1080), (1280, 960), (3840, 2160) })
            {
                PageWindow.Size(w, h);
                Turn(0.2);
                Doc.QueryAll("button").First(e => e.GetBoundingClientRect().W > 0 && e.TextContent.Contains("watch", StringComparison.OrdinalIgnoreCase)).Click();
                double least = 999, top = 0;
                var (most, lines, phases) = (0, 0, new HashSet<string>());
                for (var i = 0; i < 90 * 30 && app.Desk.Mode == "video"; i++)
                {
                    Turn(1 / 30.0);
                    var phase = app.Video.Player.Phase;
                    if (phase == "outro") break;
                    if (phase == "intro") continue;
                    top = app.Video.Page.Floor;
                    var book = words.Split('\u0001');
                    var font = "";
                    var now = 0;
                    for (var k = 0; k < last.Length; k += 2 + (int)last[k + 1])
                    {
                        if (last[k] == (int)Order.font) font = book[(int)last[k + 2]];
                        // The captions and the radio's words are the only ones in these two.
                        if (last[k] != (int)Order.fillText || !(font.StartsWith("500 22px") || font.StartsWith("500 24px"))) continue;
                        now++;
                        least = Math.Min(least, top - last[k + 4]);
                    }
                    lines += now;
                    if (shots != null && now > 0 && (phases.Add(phase) || phase == "play" && now > most))
                    {
                        if (sheet.Turn(true) is { } p) seen = p;
                        using var image = SkiaSharp.SKImage.FromPixelCopy(new SkiaSharp.SKImageInfo(seen.Wide, seen.High, SkiaSharp.SKColorType.Rgba8888, SkiaSharp.SKAlphaType.Premul), seen.Dots, seen.Wide * 4);
                        using var png = image.Encode(SkiaSharp.SKEncodedImageFormat.Png, 100);
                        File.WriteAllBytes($"{shots}/{call}-{w}x{h}-{phase}.png", png.ToArray());
                    }
                    if (phase == "play") most = Math.Max(most, now);
                }
                Want(lines > 0 && least > 5, $"{call} in {w}x{h}: {lines} lines of words, the lowest ends {least:0} above the buttons, which begin at {top:0}");
                app.Video.Videos.Exit();
                Turn(0.2);
            }
            Want(faults == 0, $"{faults} faults in all");
            return faults;
        }
        // ALONE=film CALL=bar-fight SHOTS=<folder> TIMES=19,19.2: what a film in Unity (`--film`) sees at those seconds, for shots.mjs to draw.
        if (Environment.GetEnvironmentVariable("ALONE") == "film")
        {
            app.Alone(Environment.GetEnvironmentVariable("CALL") ?? "bar-fight", 12);
            (PaidLeave.Three.Scene scene, PaidLeave.Three.PerspectiveCamera eye) seen = default;
            answers["screen.Render"] = a => { seen = ((PaidLeave.Three.Scene)a[0], (PaidLeave.Three.PerspectiveCamera)a[1]); seen.scene.UpdateMatrixWorld(); effects.Drawn(); return null; };
            var at = 0.0;
            foreach (var t in Environment.GetEnvironmentVariable("TIMES").Split(',').Select(x => double.Parse(x, System.Globalization.CultureInfo.InvariantCulture)))
            {
                for (; at < t - 0.01; at += 1 / 30.0) Turn(1 / 30.0);
                var o = app.Play.World.officer.pos;
                Shots.Write($"{Environment.GetEnvironmentVariable("SHOTS")}/film-{t:000.00}.tri", seen.scene, seen.eye, seen.eye.fov, new(o.x, 0, o.z), 7);
            }
            return faults;
        }
        // ALONE=hot-air: the march in inflatable suits, from its button in the menu to the card at the end (SHOTS: a folder for pictures).
        if (Environment.GetEnvironmentVariable("ALONE") == "hot-air")
        {
            string Hud() => Doc.ById("hotAirHud").TextContent;
            var pictures = Environment.GetEnvironmentVariable("SHOTS") != null;
            void Look(string name) { if (pictures) Shot(name); }
            Want(Doc.ById("hotAirBtn") != null, "its button is in the menu");
            Look("hot-air-menu");
            Doc.ById("hotAirBtn").Click();
            Turn(3, () => app.Play.World?.horde != null);
            Want(Sim.Protest.On(app.Play.World), "the march is there");
            Turn(1);
            Want(Hud().Contains("shin guards: press F"), "it says what to put on: " + Hud());
            Look("hot-air-gear");
            app.Play.TestInput = i =>
            {
                var b = MarchBot.Input(app.Play.World);
                (i.yaw, i.pitch, i.move, i.sprint, i.aim, i.fire, i.weapon, i.interact) = (b.yaw, b.pitch, b.move, b.sprint, b.aim, b.fire, b.weapon, b.interact);
            };
            Turn(12, () => app.Play.World.horde.wave > 0);
            Look("hot-air-part");
            // (Now and then somebody covers a fan for a while, so the second one takes this player longer: 1 time in 30 over 25 seconds.)
            var from = app.Play.World.t;
            Turn(90, () => app.Play.World.horde.downed > 1);
            Turn(0.2);
            Want(app.Play.World.horde.downed > 1 && Hud().Contains($"Popped {app.Play.World.horde.downed}"), $"it counts, {app.Play.World.t - from:0} s in, seed {app.Play.World.seed}: {Hud()}");
            Look("hot-air-count");
            Sim.MissionRules.EndMission(app.Play.World, 1, "hordeOver");
            Turn(6, () => Doc.ById("hotAirCard") != null);
            Want(Doc.ById("hotAirCard") != null, "a card at the end: " + Doc.ById("hotAirCard")?.TextContent);
            Look("hot-air-end");
            Doc.QueryAll("#hotAirCard button").First().Click();
            Turn(2);
            Want(Doc.ById("hotAirCard") == null && Sim.Protest.On(app.Play.World) && app.Play.World.t < 5, "and again is the same march");
            app.Alone("hot-air", 12);
            Turn(10);
            Want(app.Play.World.officer.gear?.Count == Sim.Protest.GEAR.Length, "a film of it dresses itself");
            // Seen from outside while they get dressed (Eric, Jan 2, #710), then through their own camera again; whoever walks off undressed as well.
            app.Alone("hot-air:suit", 12);
            Turn(3.3);
            Want(app.Play.Dressing && Hud().Contains("press F") && app.Play.DisplayReads().Length > 0, "getting dressed is seen from outside, with the key to press: " + Hud());
            Look("suit-up");
            Turn(5, () => !app.Play.Dressing);
            Want(!app.Play.Dressing && app.Play.World.officer.gear.Count == Sim.Protest.GEAR.Length && app.Play.World.t is > 6.5 and < 8.5, $"then it is the bodycam again, at {app.Play.World.t:0.0} s");
            app.Alone("hot-air", 12);
            app.Play.TestInput = i => i.move = new Sim.XZ { x = 0, z = 1 };
            Turn(0.3);
            Want(app.Play.Dressing, "it begins outside");
            Turn(2);
            Want(!app.Play.Dressing && (app.Play.World.officer.gear?.Count ?? 0) == 0, "walking off undressed is seen through the bodycam");
            Sim.Protest.SuitUp = false;
            // And as a call in the middle of a shift, to its end and on with the shift.
            app.Alone("shift:hot-air", 12);
            var street = app.Play.World;
            Want(Sim.Protest.On(street) && app.Play.Shift?.call == street, "the radio sends you there in a shift");
            var told = new List<string>();
            void Strip() { foreach (var (who, text) in app.Play.Captions()) if (who == "DISPATCH" && !told.Contains(text)) told.Add(text); }
            Turn(1.5);
            Strip();
            Want(told.Count == 1 && told[0].Contains("that's them"), "dispatch says at once what this is, and nothing of another call: " + string.Join(" / ", told));
            Look("shift-gear");
            for (var i = 0; i < 28; i++) { Turn(0.5); Strip(); }
            Want(told.Exists(x => x.Contains("fan")), "and about the fans before they are all around you");
            Look("shift-march");
            Want(street.civilians.Count(c => c.suit != null && c.state != "gone") > 8 && Hud().Length > 0, $"{street.civilians.Count(c => c.suit != null && c.state != "gone")} of them, and the same words on the screen: {Hud()}");
            Turn(300, () => app.Play.World != street);
            Turn(1);
            Want(app.Play.Shift?.call == null && app.Play.World == app.Play.Shift?.patrol, $"over after {street.t:0} s, and back on patrol");
            Look("shift-after");
            Want(Doc.ById("hotAirHud").Style["display"] == "none", "without the march's words");
            Want(app.Play.World.officer.gear == null && app.Play.World.officer.pepper <= 5, "and without the riot gear");
            Turn(20);
            app.Play.Shift.t = app.Play.Shift.length + 600;
            Turn(25, () => Doc.ById("review")?.TextContent.Contains("Protest in the road") == true);
            Want(Doc.ById("review")?.TextContent.Contains("Protest in the road") == true, "it is in the report of the shift: " + Doc.ById("review")?.TextContent);
            Look("shift-report");
            Want(faults == 0, $"{faults} faults in all");
            return faults;
        }
        // ALONE=flashes: nothing makes the whole picture flash, not shooting, not a light bar at night.
        if (alone == "flashes")
        {
            Flickers.Guns(Want);
            foreach (var wrong in new[] { "look:bank-heist:close", "nowhere" })
            {
                var said = "";
                try { app.Alone(wrong, 12); } catch (ArgumentException e) { said = e.Message; }
                Want(said.Contains(wrong) && said.Contains("bank-heist,"), $"a scene that does not exist says so: {(said.Length > 60 ? said.Substring(0, 60) : said)}...");
            }
            flickers.On = true;
            foreach (var (call, time, secs) in new[] { ("bank-heist", "day", 50.0), ("cartel-shootout", "night", 40.0), ("traffic-stop", "night", 25.0) })
            {
                app.Alone(call, 12);
                app.Play.TestInput = PaidLeave.Core.Rough.Of(app.Play, 12);
                PaidLeave.Town.TimeOfDay.SetRenderTime(time);
                flickers.Clear();
                Turn(secs);
                var shots = app.Play.World.events.Count(e => e.type == "shot");
                var tased = app.Play.World.events.Any(e => e.type == "officerHit" && e.by as string == "taser");
                Want(flickers.Most <= 3, $"{call}, {time}: {shots} shots, at most {flickers.Most} flashes in a second ({flickers.What})");
                Want(tased || flickers.Blown == 0, $"{call}: shots leave the brightness of the whole picture alone ({flickers.Blown:0.0})");
            }
            return faults;
        }
        // ALONE=horde: only that.
        if (Environment.GetEnvironmentVariable("ALONE") == "horde")
        {
            app.Alone("horde", 12);
            Turn(20);
            Want(app.Play.World.horde != null, $"the horde is there, {app.Play.World.events.Count(e => e.type == "shot")} shots");
            Told("the horde");
            Want(faults == 0, $"{faults} faults in all");
            return faults;
        }
        // ALONE=bar-fight: he goes in and up to them.
        if (Environment.GetEnvironmentVariable("ALONE") == "bar-fight")
        {
            app.Alone("bar-fight", 12);
            var near = 99.0;
            Turn(30, () =>
            {
                var w = app.Play.World;
                near = Math.Min(near, Math.Sqrt(Math.Pow(w.officer.pos.x - w.driver.pos.x, 2) + Math.Pow(w.officer.pos.z - w.driver.pos.z, 2)));
                return near < 2.2;
            });
            Want(near < 2.2, $"the officer comes up to him in the bar: {near:0.0} m, {app.Play.World.t:0} s in");
            Want(CamDay.Text == "2026-11-28", $"the camera's day is the story's: {CamDay.Text}");
            Want(faults == 0, $"{faults} faults in all");
            return faults;
        }
        // ALONE=traffic-stop: as a film in Unity starts it, past the start button.
        if (Environment.GetEnvironmentVariable("ALONE") != null)
        {
            app.Alone(Environment.GetEnvironmentVariable("ALONE"), 12);
            for (var i = 0; i < 20; i++)
            {
                Turn(1);
                var w = app.Play.World;
                double dx = w.officer.pos.x - w.driver.pos.x, dz = w.officer.pos.z - w.driver.pos.z, sin = Math.Sin(w.driver.yaw), cos = Math.Cos(w.driver.yaw);
                Console.WriteLine($"     {w.t:0} s: the driver is {w.driver.state}; the officer is {dx * sin + dz * cos:0.00} m ahead of him and {dx * cos - dz * sin:0.00} m to his left, at {w.officer.pos.y:0.00}");
            }
            Told("a call by itself");
            // Hands that take hold: a man cuffed, and (with a second officer there) one pulled out of a bar fight.
            foreach (var call in new[] { "traffic-stop", "bar-fight" })
            {
                (cuffing, hauling) = (0, 0);
                app.Desk.Start(Json.Object(("mission", call), ("seed", 12), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy")));
                app.Desk.Mode = "play";
                // Somebody beside him, or the fight is not pulled apart but broken up.
                if (call == "bar-fight")
                {
                    var w = app.Play.World;
                    w.officers.Add(new Sim.Officer(w.officer));
                    w.officer.pos = new Sim.Vec3 { x = w.driver.pos.x + 1.7, y = w.driver.pos.y, z = w.driver.pos.z + 0.4 };
                }
                var most = 0.0;
                app.Play.TestInput = i =>
                {
                    var w = app.Play.World;
                    var him = w.driver;
                    double dx = w.officer.pos.x - him.pos.x, dz = w.officer.pos.z - him.pos.z, far = Math.Sqrt(dx * dx + dz * dz);
                    most = Math.Max(most, w.officer.cuffProg);
                    (i.yaw, i.pitch) = (Math.Atan2(dx, dz), -0.4);
                    i.move = new Sim.XZ { x = 0, z = far > 1.1 ? 1 : 0 };
                    // Once he has him, at arm's length: tables and people are in the way of one who only walks straight.
                    if (call == "bar-fight" && w.pull?.held?["driver"] != null) w.officer.pos = new Sim.Vec3 { x = him.pos.x + 1.05, y = him.pos.y, z = him.pos.z };
                    if (call == "bar-fight") i.interact = w.tick % 20 == 0 && Sim.DriverPull.PullHere(w) != null;
                    else
                    {
                        i.interact = far < 1.7 && him.state is "prone" or "kneeling";
                        if (w.tick % 90 == 60) i.command = him.state == "in_car" ? "out" : "ground";
                    }
                };
                Turn(75, () => cuffing + hauling > 60);
                Console.WriteLine($"     {call}: hands on a man while cuffing him {cuffing} pictures ({most:0.00} done), while pulling him out of a fight {hauling}, {app.Play.World?.t:0} s in, he is {app.Play.World?.driver.state}");
                Want(cuffing + hauling > 20, "the officer's hands take hold");
            }
            // The car is solid, whichever side he runs at it from.
            app.Alone("traffic-stop", 12);
            for (var side = 0; side < 12; side++)
            {
                var w = app.Play.World;
                var (him, way) = (w.driver.pos, side * Math.PI / 6);
                w.officer.pos = new Sim.Vec3 { x = him.x + Math.Sin(way) * 5, y = 0, z = him.z + Math.Cos(way) * 5 };
                app.Play.TestInput = i => (i.yaw, i.move, i.sprint) = (way, new Sim.XZ { x = 0, z = 1 }, true);
                // He slides along it and past: at no time is he in it or on it.
                var bad = 0;
                for (var i = 0; i < 60; i++)
                {
                    Turn(1 / 20.0);
                    double x = w.officer.pos.x - him.x, z = w.officer.pos.z - him.z;
                    if (w.officer.pos.y > 0.05 || x > -1.6 && x < 0.75 && z > -2.7 && z < 2.4) bad++;
                }
                Want(bad == 0, $"run at from {side * 30} degrees he stays out of the car ({bad} of 60 looks in it)");
            }
            Want(faults == 0, $"{faults} faults in all");
            return faults;
        }
        Doc.ById("startBtn").Click();
        Want(app.Desk.Mode == "play" && app.Play.World != null, $"the start button starts {app.Play.World?.incident.id}");
        var bot = Sim.Chaos.ChaosBot(7);
        app.Play.Input.Resume();
        // Somebody at the keys: the play goes at its own pace, as it does for a player.
        app.Play.TestInput = i => { var b = bot(app.Play.World, 0); (i.yaw, i.pitch, i.move, i.command, i.ask, i.weapon, i.fire, i.aim) = (b.yaw, b.pitch, b.move, b.command, b.ask, b.weapon, b.fire, b.aim); };
        Turn(10);
        Want(app.Play.World.t > 5, $"ten seconds of it: the call is at {app.Play.World.t:0.0} s");
        Told("the call");
        // To its end, as fast as it goes.
        void Finish(double seconds)
        {
            app.Play.TestInput = null;
            app.Play.Autopilot = (shift, w) =>
            {
                // The bot never finds its way across town: it is put down where dispatch sends it.
                var to = shift != null && shift.call == null ? shift.calls.Find(c => c.state == "enRoute") : null;
                if (to == null) return bot(w, 0);
                (w.officer.seated, w.officer.pos) = (null, new Sim.Vec3(to.at));
                return Sim.WorldRules.EmptyInput(w);
            };
            for (var i = 0; i < seconds && app.Desk.Mode == "play"; i++) { app.Play.Advance(1); Turn(0.1); }
            app.Play.Autopilot = null;
        }
        Finish(900);
        Want(app.Desk.Mode == "review", $"it ends in {app.Desk.Mode}");
        Told("to its end");
        Turn(1);
        void Press(string what)
        {
            var b = Doc.QueryAll("button").FirstOrDefault(e => e.GetBoundingClientRect().W > 0 && e.TextContent.Contains(what, StringComparison.OrdinalIgnoreCase));
            Want(b != null, $"a button \"{what}\"{(b == null ? ", among " + string.Join(" | ", Doc.QueryAll("button").Where(e => e.GetBoundingClientRect().W > 0).Select(e => e.TextContent.Trim())) : "")}");
            b?.Click();
        }
        Press("watch");
        Turn(3);
        Want(orders > 0 && words.Contains("2026") | words.Contains("NOVEMBER", StringComparison.OrdinalIgnoreCase), $"its title card has words: {words.Replace('\u0001', ' ')[..Math.Min(160, words.Length)]}");
        Turn(17);
        Want(app.Desk.Mode == "video", $"its incident video plays ({app.Desk.Mode})");
        Told("the video");
        app.Video.Videos.Exit();
        Turn(0.5);
        Press("menu");
        Turn(1);
        Want(app.Desk.Mode == "menu", "back at the title screen");
        Want(orders == 0, "nothing of the video is left on the display");
        // A second call, and its own display comes up whole.
        afresh = false;
        app.Desk.Start(Json.Object(("mission", "bar-fight"), ("seed", 5), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy")));
        app.Desk.Mode = "play";
        app.Play.Input.Resume();
        Turn(3);
        Want(afresh && orders > 0 && app.Play.DisplayReads().Contains("2026-11-28"), $"a second call has its display, with its own day: {app.Play.DisplayReads().Split('\n').FirstOrDefault(x => x.Contains("2026"))}");
        app.Desk.StartShift(Json.Object(("seed", 4), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy"), ("length", 600), ("early", true)));
        app.Desk.Mode = "play";
        app.Play.Input.Resume();
        Turn(20);
        Told("a shift");
        Finish(2400);
        // Its best moments play by themselves, and then comes the report.
        Want(app.Desk.Mode == "video", $"its best moments play ({app.Desk.Mode})");
        Turn(5);
        app.Video.Videos.Exit();
        Turn(0.5);
        Want(app.Desk.Mode == "review", $"then its report ({app.Desk.Mode})");
        Turn(1);
        Told("to its end");
        Want(faults == 0, $"{faults} faults in all");
        app.Closing();
        return faults;
    }
}
