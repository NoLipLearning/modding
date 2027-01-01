using System;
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
        var sheet = new MenuSheet(_ => { }, () => "") { File = f => File.Exists(Path.Combine(site, f)) ? File.ReadAllBytes(Path.Combine(site, f)) : null, Downloads = made };
        Pen.Wide = sheet.Wide;
        Pen.Forget();
        var to = new PageSheet(sheet);
        (Doc.Host, Painting.Host) = (to, to);
        Doc.Open(Json.Parse(File.ReadAllText(made + "/page.json")));
        PageWindow.Open();
        PageWindow.Size(1280, 720);

        var flecks = new Flecks();
        var effects = new EffectsLent(flecks, new Billows(flecks));
        var card = new SoundCard(made, 48000, null);
        int drawn = 0, display = 0;
        answers["screen.Render"] = a => { drawn++; ((PaidLeave.Three.Scene)a[0]).UpdateMatrixWorld(); effects.Drawn(); return null; };
        answers["screen.Draw"] = a => { drawn++; ((IViews)a[0]).scene.UpdateMatrixWorld(); effects.Drawn(); return null; };
        answers["room.Room"] = _ => Make<ICoopRoom>("coop");
        answers["room.Voice"] = _ => Make<IRoomVoice>("voice");
        answers["coop.Me"] = _ => -1;
        answers["reports.Build"] = _ => "check 2027";
        answers["reports.System"] = _ => "a check";
        var watch = Stopwatch.StartNew();
        var app = new App(new AppParts
        {
            Content = content, Effects = effects, Screen = Make<IAppScreen>("screen"), Sound = card, Store = store, Tapes = new Tapes(card.Mixer, made + "/films"),
            VideoTapes = Make<PaidLeave.Replay.ITapes>("tapes"), Display = (o, w, fresh) => display++, Keep = (p, n) => true,
            Model = f => File.Exists(site + "/models/" + f) ? File.ReadAllBytes(site + "/models/" + f) : Directory.GetFiles(site + "/models", Path.GetFileName(f), SearchOption.AllDirectories).Select(File.ReadAllBytes).FirstOrDefault(),
            Talk = new Talker(), Room = _ => Make<IAppRoom>("room"), Reports = _ => Make<IReports>("reports"), Quit = () => { }, Wrong = Wrong,
        });
        Want(true, $"everything is made, in {watch.Elapsed.TotalSeconds:0.0} s");

        var clock = 0.0;
        double worst = 0, sum = 0;
        var loud = 0f;
        var n2 = 0;
        void Turn(double seconds, Func<bool> until = null)
        {
            for (var i = 0; i < seconds * 30 && until?.Invoke() != true; i++)
            {
                clock += 1000 / 30.0;
                Clock.Ring(clock);
                var t = Stopwatch.StartNew();
                try { app.Frame(1 / 30.0, clock); } catch (Exception e) { Wrong(e); }
                PageWindow.Paint(clock / 1000, new Sheet { Width = 1280, Height = 720 });
                var ms = t.Elapsed.TotalMilliseconds;
                (sum, n2, worst) = (sum + ms, n2 + 1, Math.Max(worst, ms));
                var heard = new float[3200];
                card.Mixer.Fill(heard, 2);
                foreach (var v in heard) loud = Math.Max(loud, Math.Abs(v));
            }
        }
        void Told(string what) { Console.WriteLine($"     {what}: {drawn} pictures of the street, {display} of the display, {sum / Math.Max(1, n2):0.0} ms each, worst {worst:0}, loudest {loud:0.00}"); Want(loud > 0.01 || what == "the title screen", "it is heard"); (drawn, display, sum, n2, worst, loud) = (0, 0, 0, 0, 0, 0); }
        bool Shows(string id) => Doc.ById(id) is { } e && e.GetBoundingClientRect().W > 0;

        Turn(3);
        Want(app.Desk.Mode == "menu" && Shows("menu"), "the title screen is there");
        Told("the title screen");
        // ALONE=1: as a film in Unity starts it, past the start button.
        if (Environment.GetEnvironmentVariable("ALONE") != null)
        {
            app.Alone("traffic-stop", 12);
            Turn(15);
            Told("a call by itself");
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
        Turn(20);
        Want(app.Desk.Mode == "video", $"its incident video plays ({app.Desk.Mode})");
        Told("the video");
        app.Video.Videos.Exit();
        Turn(0.5);
        Press("menu");
        Turn(1);
        Want(app.Desk.Mode == "menu", "back at the title screen");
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
