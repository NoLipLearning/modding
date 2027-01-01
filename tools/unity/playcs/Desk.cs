using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.Front;
using PaidLeave.Online;
using PaidLeave.Replay;
using Scene = PaidLeave.Three.Scene;
using PerspectiveCamera = PaidLeave.Three.PerspectiveCamera;
using Json = PaidLeave.Front.Json;
using Sim = PaidLeave.Sim;

/// Calls and shifts from their start to what the menus hear at the end (Core/CallDesk.cs), played by the chaos bot of the tests.
static partial class Program
{
    static int faults;
    static void Want(bool ok, string what)
    {
        if (!ok) faults++;
        Console.WriteLine($"{(ok ? "ok  " : "WRONG")} {what}");
    }

    static bool There(Json j) => j != null && j.Is != Json.Kind.Null;

    static int AtTheDesk(string content)
    {
        var watch = Stopwatch.StartNew();
        var files = new GameFiles(content, null, false);
        Console.WriteLine($"content read in {watch.ElapsedMilliseconds} ms: {files.Contents.Calls.Count} calls, {files.Contents.Cases.Count} cases, {files.Contents.Real.Count} real, {files.Contents.Levels.Names.Count()} levels, {files.ShiftCalls.Count} for a shift");
        Want(Sim.Json.Write(files.Equipment) == Sim.Json.Write(Sim.EquipmentRules.DEFAULT_EQUIPMENT), "equipment as the rules have it");
        Want(Sim.Json.Write(files.Ragdoll("floppy")) == Sim.Json.Write(Sim.RagdollStyles.DEFAULT_RAGDOLL_STYLE), "ragdoll as the rules have it");

        var clock = 0.0;
        var camera = new PerspectiveCamera(74, 16 / 9.0, 0.05, 400);
        var play = new Play(new PlayDeps { views = Views(new Scene(), camera), settings = new Settings(), now = () => clock });
        // As Replay/Player/Videos.cs keeps the footage.
        var kept = new List<Sim.Recording>();
        Json Keep(Sim.Recording r, Sim.Review v)
        {
            if (!kept.Contains(r)) kept.Add(r);
            return Json.Object(("film", kept.IndexOf(r)), ("incidentId", r.incidentId), ("seed", r.seed), ("duration", r.duration));
        }
        Json call = null, shift = null;
        var turns = 0;
        var events = new SortedDictionary<string, int>();
        CallDesk desk = null;
        answers["screens.Turn"] = a =>
        {
            turns++;
            foreach (var e in ((PlayState)a[0]).Events) events[e["type"].Text] = events.GetValueOrDefault(e["type"].Text) + 1;
            return null;
        };
        answers["screens.CallFinished"] = a => { call = (Json)a[0]; desk.Stop(); desk.Mode = "review"; return null; };
        answers["screens.ShiftFinished"] = a => { shift = (Json)a[0]; desk.Stop(); desk.Mode = "review"; return null; };
        var screens = Make<IScreens>("screens");
        desk = new CallDesk(play, Make<IViews>("stage", ("camera", camera)), files, Make<IDeskPicture>("picture"), () => screens, Keep, kept.Clear);

        // Plays on until it is over, or for so many seconds.
        void Run(double seconds, double seed)
        {
            desk.Mode = "play";
            var bot = Sim.Chaos.ChaosBot(seed);
            play.Autopilot = (s, w) =>
            {
                // The bot never finds its way across town: it is put down where dispatch sends it.
                var to = s != null && s.call == null ? s.calls.Find(c => c.state == "enRoute") : null;
                if (to != null)
                {
                    (w.officer.seated, w.officer.pos) = (null, new Sim.Vec3(to.at));
                    return Sim.WorldRules.EmptyInput(w);
                }
                return bot(w, 0);
            };
            for (var i = 0; i < seconds * 10 && desk.Mode == "play"; i++)
            {
                clock += 100;
                play.Advance(0.1);
                desk.Frame(0.1, clock);
            }
        }
        string Line(Json j) => string.Join(", ", j.Names.Select(n => j[n].IsObject || j[n].IsList ? $"{n}({j[n].Names.Count() + j[n].Items.Count})" : $"{n} {(j[n].ToString().Length > 40 ? "..." : j[n].ToString())}"));

        Want(desk.Now.World == 0 && !desk.Now.Over, "nothing is on at first");
        desk.ShowLevel("traffic-stop", true);

        foreach (var (name, options) in new[]
        {
            ("a traffic stop", Json.Object(("mission", "traffic-stop"), ("seed", 7), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy"))),
            ("a traffic stop on foot, as the level editor starts it, with a partner, a car and traffic", Json.Object(("mission", "traffic-stop"), ("seed", 3), ("driverMode", "fight"), ("twists", "random"), ("ragdoll", "ridiculous"),
                ("levelId", "route9"), ("car", true), ("traffic", true), ("officers", Json.List(new Json[] { "Partner" })))),
        })
        {
            call = null;
            desk.Start(options);
            var at = desk.Now;
            Want(at.World != 0 && at.Shift == 0 && at.Call == options["mission"].Text && !at.Over, $"{name} is on");
            desk.Mode = "play";
            desk.Pause();
            desk.Frame(0.1, clock);
            Want(desk.Now.Paused, "it can be paused");
            desk.Resume();
            Want(!desk.Now.Paused, "and goes on");
            Run(900, 7);
            Want(call != null, "it came to its end");
            if (call == null) { desk.Stop(); continue; }
            Console.WriteLine($"     {Line(call)}");
            Want(call["review"]["grade"].Text != null && call["review"]["headline"]["headline"].Text != null, $"grade {call["review"]["grade"].Text}: {call["review"]["headline"]["headline"].Text}");
            Want(kept.Count == 1 && call["recording"]["duration"].Number > 0 && call["best"]["end"].Number > call["best"]["start"].Number, "with its footage and best moment");
            Want(desk.Now.World == 0, "nothing is on after it");
        }

        call = null;
        desk.Start(Json.Object(("mission", "bar-fight"), ("seed", 5), ("driverMode", "comply"), ("twists", "random"), ("ragdoll", "floppy"), ("horde", true), ("bigJump", false)));
        Run(30, 5);
        Want(desk.Now.Horde != null, $"the horde is on: {desk.Now.Horde}");
        Want(HordeFacts.Read(desk.Now.Horde)?.Officers.Length >= 1, "and its display can read that");
        desk.Stop();

        var time = desk.StartShift(Json.Object(("seed", 4), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy"), ("length", 900), ("early", true), ("mods", Json.List(new Json[] { "rain" }))));
        Want(desk.Now.Shift != 0 && desk.Now.OnPatrolMap && !desk.Now.ShiftOnCall, $"a {time} shift is on");
        watch.Restart();
        Run(2400, 4);
        Want(shift != null, $"it came to its end ({watch.Elapsed.TotalSeconds:0} s here)");
        if (shift != null)
        {
            Console.WriteLine($"     {Line(shift)}");
            foreach (var c in shift["calls"].Items) Console.WriteLine($"     {Line(c)}");
            Want(shift["calls"].Items.Any(c => There(c["recording"]) && There(c["review"]) && There(c["headline"])), "with a call that has footage and a review");
            Want(shift["best"].Items.Count > 0 || There(shift["talk"]), $"and {shift["best"].Items.Count} best moments: {string.Join(", ", shift["best"].Items.Select(b => b["label"]))}");
        }

        shift = null;
        desk.StartShift(Json.Object(("seed", 4), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy"), ("tutorial", "ride-along"), ("time", "dusk")));
        Want(desk.Now.ShiftTutorial, "the ride-along is on");
        desk.Stop();

        // What the co-op room does with it.
        var level = files.Book.LevelOf("route9");
        var one = new SimWorld(Sim.WorldRules.CreateWorld(level, files.Book.IncidentOf("traffic-stop"), new Sim.WorldOpts { seed = 9, driverMode = "random", twists = "random" }));
        Sim.WorldRules.AddOfficer(one.Of, "Friend");
        IRoomPlay room = desk;
        Want(room.Showing == null, "the room shows nothing yet");
        room.Start(one, new Coop(new CoopHooks(), new SimRules(files.Book), null, null, null, () => ""), 0);
        Want(room.Showing == one.Of && desk.Now.Coop && desk.Now.Officers.Count == 2 && !room.Done, "a co-op call is on");
        desk.Stop();
        Want(room.Showing == null && !desk.Now.Coop, "and gone again");

        desk.SetTryOut(files.Contents.Levels["route9"]);
        Want(files.Book.Level("route9") == files.Book.TryOut && files.Book.TryOut != null, "a level of the editor is played in place of its file");
        desk.SetTryOut(null);
        Want(files.Book.Level("route9") == level, "until it is not");
        Console.WriteLine($"{turns} turns of the menus, told: {string.Join(", ", events.Select(e => $"{e.Key} {e.Value}"))}");
        Console.WriteLine(faults == 0 ? "all as it should be" : $"{faults} wrong");
        return faults;
    }
}
