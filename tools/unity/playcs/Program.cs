using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using PaidLeave.Core;
using PaidLeave.GameSound;
using PaidLeave.Sim;
using PaidLeave.Three;
using F = PaidLeave.Front;
using Scene = PaidLeave.Three.Scene;
using Path = System.IO.Path;

/// Plays a live call (Core/Play.cs) with the converted rules and stand-ins for whatever draws, and says what it asked of them.
/// dotnet run                      a traffic stop, 20 seconds
/// dotnet run -- bar-fight 40      another call, that long
/// dotnet run -- shift 60          a patrol shift
/// dotnet run -- cuffs             is anybody ever in the lens while he is cuffed (Cuffs.cs); a way behind it, such as kneeling: only that
/// dotnet run -- chaos             the wilder falls and crashes, off and on (Mayhem.cs)
/// dotnet run -- wrists            no limp hand folds sideways or ends up in the floor (Wrists.cs)
/// dotnet run -- hands             everybody's wrists and hands while they do ordinary things (Hands.cs)
/// dotnet run -- crowd             big crowds: what they cost and how they behave (Crowds.cs)
/// dotnet run -- unseen            is whoever is in the picture after all still moved before it is drawn, and is the save left alone while you run (LeftOut.cs)
/// dotnet run -- desk              one call and one shift from start to end, as the menus ask for them (Desk.cs)
/// node whole.mjs                  the whole game from the title screen to the video (Whole.cs)
/// dotnet run -- every 15          each call there is; "bare" behind it: with every part left out that may be
/// "real" behind it: with the real people, cars, town, hands, wires, spray and blood (Core/PlayLinks.cs) in place of stand-ins
/// "video" behind it: the same, and then the incident video of that call (Watch.cs)
static partial class Program
{
    /// Colours, fonts and the like, which come along with the words.
    static readonly System.Text.RegularExpressions.Regex Style = new(@"^(#|rgba?\(|\d+ ?\d*px|butt$|miter$|round$|source-over$|start$|center$|left$|right$|middle$|alphabetic$|none$)|\dpx ");
    static readonly SortedDictionary<string, int> asked = new();
    /// Answers for the stand-ins, by "Interface.Member"; whatever isn't here gives nothing.
    static readonly Dictionary<string, Func<object[], object>> answers = new();

    /// Fills an interface with somebody who only writes down what he was asked.
    public class StandIn : DispatchProxy
    {
        public string Name;
        public Dictionary<string, object> Has = new();
        protected override object Invoke(MethodInfo m, object[] args)
        {
            var what = m.Name.StartsWith("get_") ? m.Name[4..] : m.Name;
            if (!m.IsSpecialName) asked[$"{Name}.{what}"] = asked.GetValueOrDefault($"{Name}.{what}") + 1;
            if (Has.TryGetValue(what, out var v)) return v;
            if (answers.TryGetValue($"{Name}.{what}", out var f)) return f(args);
            return m.ReturnType.IsValueType && m.ReturnType != typeof(void) ? Activator.CreateInstance(m.ReturnType) : null;
        }
    }
    static T Make<T>(string name, params (string, object)[] has) where T : class
    {
        var o = DispatchProxy.Create<T, StandIn>();
        var s = (StandIn)(object)o;
        s.Name = name;
        foreach (var (k, v) in has) s.Has[k] = v;
        return o;
    }
    static IPlayPerson Body()
    {
        Object3D root = new Group(), head = new Group();
        head.position.Set(0, 1.55, 0);
        root.Add(head);
        return Make<IPlayPerson>("body", ("Root", root), ("Head", head), ("Tip", new Vector3(0, 1.3, 0)));
    }

    sealed class Quiet : ISoundHost
    {
        public double Rate => 48000;
        public double Late => 0;
        public int Loads;
        public void Made(int id, int channel, int whole, double rate, float[] pcm) { }
        public string Text(string path) => null;
        public void Load(int id, string path) => Loads++;
        public float[] Pcm(int id, int channel) => null;
    }
    sealed class Learned : F.IHintStore
    {
        readonly Dictionary<string, int> n = new();
        public bool Enabled => true;
        public int Uses(string id) => n.GetValueOrDefault(id);
        public void Use(string id) => n[id] = Uses(id) + 1;
    }

    static IPlayViews Views(Scene scene, PerspectiveCamera camera)
    {
        List<IPlayPerson> civilians = new(), extras = new(), mates = new();
        IPlayPerson driver = Body(), officer = Body();
        void Fill(List<IPlayPerson> to, int n) { to.Clear(); for (var i = 0; i < n; i++) to.Add(Body()); }
        answers["views.SetCivilians"] = a => { Fill(civilians, ((List<CivilianDef>)a[0])?.Count ?? 0); return null; };
        answers["views.SetExtras"] = a => { Fill(extras, ((List<ILook>)a[0])?.Count ?? 0); return null; };
        answers["views.SetTeammates"] = a =>
        {
            Fill(mates, ((IReadOnlyList<string>)a[0]).Count);
            if ((int)a[1] >= 0 && (int)a[1] < mates.Count) mates[(int)a[1]] = null;
            return null;
        };
        answers["views.People"] = _ => new[] { driver, officer }.Concat(civilians).Concat(extras).Concat(mates.Where(m => m != null));
        answers["views.BodyHit"] = _ => driver;
        return Make<IPlayViews>("views", ("Scene", scene), ("Camera", camera), ("Driver", driver), ("Officer", officer),
            ("Civilians", civilians), ("Extras", extras), ("Teammates", mates), ("Level", Make<IPlayLevel>("level", ("Root", new Group()))),
            ("SceneProps", Make<IPlaySceneProps>("props")), ("Strips", Make<IPlayStrips>("strips")), ("Flashes", Make<IPlayFlashes>("flashes")));
    }

    /// Only the people and the settings: whatever else is missing has to be skipped.
    static bool bare;
    /// What is drawn is the real thing; only the screen and Unity's own flecks are missing.
    static bool real, watch;

    static int Main(string[] args)
    {
        var content = "content";
        while (!Directory.Exists(content + "/levels")) content = "../" + content;
        if (args.Length > 0 && args[0] == "desk") return AtTheDesk(content);
        if (args.Length > 2 && args[0] == "whole") return Whole(content, args[1], args[2]);
        Content.Read = path => File.ReadAllText($"{content}/{path}");
        IEnumerable<string> All(string folder) => Directory.GetFiles($"{content}/{folder}", "*.json").OrderBy(f => f, StringComparer.Ordinal).Select(File.ReadAllText);
        var book = PaidLeave.Replay.CallBook.Read(All("levels"), All("incidents"), All("real"));
        // CRUMPLE=1: with the harder car crashes, as in the game.
        PaidLeave.Sim.Smash.On = Environment.GetEnvironmentVariable("CRUMPLE") == "1";
        if (args.Length > 0 && args[0] == "cuffs") return Cuffs(book, content, args.Length > 1 ? args[1] : null);
        if (args.Length > 0 && args[0] == "chaos") return Chaos(book, content, args.Length > 1 ? args[1] : null);
        if (args.Length > 0 && args[0] == "scuffles") return Scuffles(book, content);
        if (args.Length > 0 && args[0] == "takedowns") return Takedowns(book, content, args.Length > 1 ? args[1] : null);
        if (args.Length > 3 && args[0] == "guns" && args[1] == "shots") return MarchShots(book, content, args[3], args.Length > 4 ? double.Parse(args[4]) : 7, args.Length > 5 ? double.Parse(args[5]) : 3, true, gun: args[2]);
        if (args.Length > 0 && args[0] == "guns") return Guns(book, args.Length > 1 ? args[1] : null);
        if (args.Length > 0 && args[0] == "spray") return Sprays(book, args.Length > 1 ? args[1] : null);
        if (args.Length > 0 && args[0] == "wrists") return Wrists.Run();
        if (args.Length > 0 && args[0] == "patients") return CuffedPatients(args.Length > 1 ? args[1] : null);
        if (args.Length > 0 && args[0] == "crash") return Crash(content, args.Skip(1).ToArray());
        if (args.Length > 0 && args[0] == "hands") return EverybodysHands(book, content, args.Length > 1 ? args[1] : null);
        if (args.Length > 2 && args[0] == "march" && args[1] is "shots" or "clip" or "mess" or "pepper" or "full" or "above" or "suit" or "thief" or "squash" or "hydrant" or "dance" or "loose") return MarchShots(book, content, args[2], args.Length > 3 ? double.Parse(args[3]) : 90, args.Length > 4 ? double.Parse(args[4]) : 7, args[1] != "shots", args[1] == "full", args[1] == "above", args[1] == "mess", args[1] == "pepper", args[1] == "suit", args[1] == "thief", args[1] == "squash", args[1] == "hydrant", args[1] == "dance", args[1] == "loose");
        if (args.Length > 0 && args[0] == "crowd") return Crowds(book, args.Length > 1 ? args[1] : null, args.Length > 2 ? args[2] : "0/1");
        if (args.Length > 0 && args[0] == "unseen") return LeftOut() + Hinted();
        if (args.Length > 0 && args[0] == "march") return Marches(book, args.Length > 1 ? args[1] : null);
        var call = args.Length > 0 ? args[0] : "traffic-stop";
        var seconds = args.Length > 1 ? double.Parse(args[1]) : 20;
        bare = args.Contains("bare");
        watch = args.Contains("video");
        real = watch || args.Contains("real");
        if (call != "every") { Run(book, content, call, seconds, true); return 0; }

        var bad = 0;
        foreach (var id in Calls(book, content).Select(i => i.id).Append("shift"))
            try { Run(book, content, id, seconds, false); }
            catch (Exception e) { bad++; Console.WriteLine($"{id}: {e}"); }
        Console.WriteLine($"{bad} crashed");
        return bad;
    }

    /// Not every file in the folder is a call.
    static IEnumerable<IIncident> Calls(PaidLeave.Replay.CallBook book, string content) =>
        Directory.GetFiles(content + "/incidents", "*.json").OrderBy(f => f, StringComparer.Ordinal).Select(f => book.Incident(Path.GetFileNameWithoutExtension(f))).Where(i => i != null);

    static void Run(PaidLeave.Replay.CallBook book, string content, string call, double seconds, bool tell)
    {
        asked.Clear();
        var scene = new Scene();
        var camera = new PerspectiveCamera(74, 16 / 9.0, 0.05, 400);
        var host = new Quiet();
        var sound = new Engine(host, new Random(1).NextDouble, new Desk.Numbers(1, 0));
        sound.Wrong = e => Console.WriteLine($"{call}, in a sound: {e}");
        int drawn = 0, orders = 0;
        var words = new List<string>();
        var clock = 0.0;
        var deps = new PlayDeps
        {
            views = Views(scene, camera), renderer = Make<IPlayRenderer>("renderer"), settings = new F.Settings { Hints = true },
            hints = new Learned(), chest = Make<IPlayChest>("chest"), gore = Make<IPlayGore>("gore"), wires = Make<IPlayWires>("wires"),
            mist = Make<IPlayMist>("mist"), holds = Make<IPlayHolds>("holds"), sound = sound, random = new Random(2).NextDouble, now = () => clock,
            show = (o, text, anew) => { drawn++; orders += o.Length; if (text.Length > 0) words.AddRange(text.Split('\u0001')); },
        };
        if (bare) deps = new PlayDeps { views = deps.views, settings = deps.settings, now = deps.now };
        PaidLeave.Core.Views views = null;
        PaidLeave.Replay.VideoNeeds needs = null;
        Play play = null;
        if (real)
        {
            var flecks = new PaidLeave.Flecks();
            var effects = new EffectsLent(flecks, new PaidLeave.Billows(flecks));
            effects.Install();
            PaidLeave.Town.Loose.level = id => SharedLevel.LoadLevel(PaidLeave.Sim.Json.Read(File.ReadAllText(Path.Combine(content, "levels", id + ".json"))));
            views = new PaidLeave.Core.Views(book.Level("route9"), 8, new PaidLeave.People.PeopleMaker(), sound.Mouths, () => play?.World, effects.Lent);
            var chest = new PaidLeave.Views.ChestRig(views.camera);
            var wires = new PaidLeave.Views.TaserWires(views.scene);
            var mist = new PaidLeave.Views.SprayMist(views.scene, views.camera, effects.Mist);
            var gore = new PaidLeave.People.Gore(views.scene, () => 1, () => views.level.root, () => views.camera.GetWorldPosition(new Vector3()),
                () => effects.Solids, flecks);
            answers["renderer.Render"] = _ => { views.scene.UpdateMatrixWorld(); effects.Drawn(); return null; };
            PlayLinks.Connect(deps, views, chest, gore, wires, mist, deps.renderer);
            needs = new PaidLeave.Replay.VideoNeeds { Views = views, Gore = gore, Chest = chest, Wires = wires, Mist = mist, Book = book, Sound = sound };
        }
        play = new Play(deps);

        if (call == "shift")
        {
            var shift = ShiftRules.CreateShift(book.Level("route9"), new ShiftOpts
            {
                seed = 3, driverMode = "random", twists = "random", length = 600, names = new List<string> { "Unit 12" },
                incidents = Calls(book, content).Where(i => i.tutorial == null && i.@case == null).ToList(),
            });
            play.StartShift(shift);
        }
        else
        {
            var incident = book.Incident(call);
            play.Start(WorldRules.CreateWorld(book.Level(incident.level), incident, new WorldOpts { seed = 7, driverMode = "fight", twists = "random" }));
        }

        // Walks up to the suspect and stops two metres away; talks on the way, and near the end every tool has its turn.
        var todo = new List<(double at, Action<PlayerInput> what)>
        {
            (2, i => i.command = "hands"), (4, i => i.ask = "why"), (6, i => i.command = "license"), (8.5, i => i.command = "out"),
            (10, i => i.weapon = 3), (11, i => i.fire = true), (12, i => i.weapon = 2), (13.5, i => i.fire = true), (15, i => i.weapon = 1),
            (16.5, i => i.fire = true), (17, i => i.fire = true), (17.5, i => i.fire = true), (18.5, i => i.reload = true),
        };
        play.TestInput = i =>
        {
            var w = play.World;
            double dx = w.driver.pos.x - w.officer.pos.x, dz = w.driver.pos.z - w.officer.pos.z, far = Math.Sqrt(dx * dx + dz * dz);
            i.yaw = Math.Atan2(-dx, -dz);
            i.pitch = Math.Atan2(-0.1, Math.Max(far, 0.5));
            i.move = new XZ { x = 0, z = far > 2 ? 1 : 0 };
            i.aim = w.t > 10;
            if (play.Shift != null) i.answer = w.tick % 30 == 0;
            while (todo.Count > 0 && w.t >= todo[0].at) { todo[0].what(i); todo.RemoveAt(0); }
        };

        var heard = new List<string>();
        var captions = new List<string>();
        double most = 0, sum = 0;
        int frames = 0, events = 0;
        var kinds = new SortedDictionary<string, int>();
        var over = false;
        World last = null;
        for (; frames < seconds * 60 && !over; frames++)
        {
            clock += 1000 / 60.0;
            sound.Sfx.Log.Clear();
            sound.Tick(clock);
            var t = Stopwatch.StartNew();
            over = play.Frame(1 / 60.0);
            var ms = t.Elapsed.TotalMilliseconds;
            if (frames > 60) { sum += ms; most = Math.Max(most, ms); }
            sound.Settle();
            heard.AddRange(sound.Sfx.Log);
            foreach (var (who, text) in play.Captions())
            {
                var line = $"{who}: {text}";
                if (!captions.Contains(line)) captions.Add(line);
            }
            if (play.World != last) (last, events) = (play.World, 0);
            for (; events < last.events.Count; events++) { var k = $"{last.events[events].type}"; kinds[k] = kinds.GetValueOrDefault(k) + 1; }
        }
        play.Stop();

        Console.WriteLine($"{call}: {frames} pictures{(over ? ", over" : "")}, {captions.Count} captions, {heard.Count} sounds, {host.Loads} recordings, display drawn {drawn}x ({orders} numbers, {words.Count} words); a picture took {sum / Math.Max(1, frames - 61):0.00} ms, the longest {most:0.0}");
        if (real)
        {
            int things = 0, broken = 0;
            views.scene.Traverse(o => { things++; foreach (var n in o.matrixWorld.elements) if (double.IsNaN(n) || double.IsInfinity(n)) { broken++; break; } });
            Console.WriteLine($"  the real picture: {views.People().Count(p => p != null)} bodies, {things} things in the scene, {broken} with a place that is no number");
        }
        if (watch) Watch(needs, last, call, () => { clock += 1000 / 60.0; sound.Sfx.Log.Clear(); sound.Tick(clock); }, sound.Settle);
        if (!tell) return;
        string List(IEnumerable<KeyValuePair<string, int>> all) => string.Join(", ", all.Select(x => $"{x.Key} {x.Value}"));
        Console.WriteLine("\nevents: " + List(kinds));
        Console.WriteLine("\ncaptions:\n  " + string.Join("\n  ", captions));
        Console.WriteLine("\nsounds: " + List(heard.GroupBy(x => x).Select(g => new KeyValuePair<string, int>(g.Key, g.Count()))));
        Console.WriteLine("\nwords on the display: " + string.Join(" | ", words.Distinct().Where(x => !Style.IsMatch(x)).Take(60)));
        Console.WriteLine("\nasked: " + List(asked));
    }
}
