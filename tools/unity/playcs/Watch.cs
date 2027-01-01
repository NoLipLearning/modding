using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.Front;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;
using Sim = PaidLeave.Sim;
using Sounds = PaidLeave.GameSound;

/// The incident video (Replay/Player/VideoKit.cs) of a call that was just played, on the same people, cars and hands.
static partial class Program
{
    sealed class NoMemory : IVideoMemory
    {
        readonly Dictionary<string, string> all = new();
        public string Get(string name) => all.GetValueOrDefault(name);
        public void Set(string name, string text) => all[name] = text;
    }

    static void Watch(VideoNeeds n, Sim.World w, string call, Action before, Action after)
    {
        Doc.Open(Json.Parse(File.ReadAllText("obj/page.json")));
        var closed = false;
        answers["videoMenus.VideoClosed"] = _ => { closed = true; return null; };
        var screens = Make<IScreens>("videoMenus", ("Settings", new Settings()));
        int pictures = 0, blurred = 0, broken = 0;
        answers["screen.Draw"] = _ =>
        {
            pictures++;
            n.Views.scene.UpdateMatrixWorld();
            foreach (var x in n.Views.camera.matrixWorld.elements) if (double.IsNaN(x) || double.IsInfinity(x)) { broken++; break; }
            return null;
        };
        answers["screen.Blur"] = a => { if (a[0] != null) blurred++; return null; };
        n.Screen = Make<IVideoScreen>("screen");
        n.Calls = new Sounds.Calls(n.Sound, Make<Sounds.ISoundCard>("card"), null, null);
        n.Own = new PaidLeave.Talk.VoiceStore();
        n.Voices = n.Sound.Tone;
        n.Films = new Films(Make<ITapes>("tapes"));
        n.Keep = (path, name) => false;
        n.Memory = new NoMemory();
        n.Screens = () => screens;
        var kit = new VideoKit(n);

        var rec = Sim.Recorder.ToRecording(w);
        var review = Sim.ReviewRules.ComputeReview(rec);
        var clock = Stopwatch.StartNew();
        kit.Videos.Start(kit.Videos.Keep(rec, review), null, 0);
        Console.WriteLine($"  the video: {rec.duration:0.0} s of call, {kit.Player.ThePlan.freezes.Count} freezes, ready in {clock.ElapsedMilliseconds} ms");
        var most = kit.Player.MaxRunSeconds + 60;
        double sum = 0, longest = 0;
        var words = new List<string>();
        var phases = new List<string>();
        var turns = 0;
        // The last card stays until the player closes it.
        var over = 0;
        for (; turns < most * 60 && !closed && over < 300; turns++)
        {
            before();
            var t = Stopwatch.StartNew();
            kit.Page.Begin();
            kit.Videos.Turn(1 / 60.0);
            kit.Page.End();
            var ms = t.Elapsed.TotalMilliseconds;
            after();
            if (kit.Player.Phase == "outro") over++;
            sum += ms;
            longest = Math.Max(longest, ms);
            if (phases.LastOrDefault() != kit.Player.Phase) phases.Add(kit.Player.Phase);
            if (turns % 30 == 0) foreach (var x in kit.Page.Screen.Book.List) if (!Style.IsMatch(x) && !words.Contains(x)) words.Add(x);
        }
        Console.WriteLine($"  played in {turns / 60.0:0.0} s: {pictures} pictures of the street, {blurred} with a face made unreadable, {broken} with a camera nowhere, {sum / Math.Max(1, turns):0.00} ms each, the longest {longest:0.0}; {string.Join(", ", phases)}");
        Console.WriteLine("  words in it: " + string.Join(" | ", words.Take(60)));
        kit.Videos.Exit();
    }
}
