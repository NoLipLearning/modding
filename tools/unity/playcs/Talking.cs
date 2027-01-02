using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using Newtonsoft.Json.Linq;
using S = PaidLeave.GameSound;
using Sim = PaidLeave.Sim;

/// Is what people say heard when it should be? Plays calls through the whole game with somebody who walks up and talks, recordings as long as the
/// real ones that take a moment to read, and sets what the rules said next to what was heard.
///   ALONE=ontime node tools/unity/playcs/whole.mjs       the check: nobody's first words are lost to a murmur, and dispatch says what the call is before the talk has begun (a minute)
///   ALONE=talk:0/4 node tools/unity/playcs/whole.mjs     every fourth call (talk:bar-fight: that one); TOLD=1: every line; LATE=0.1: seconds to read a recording; SECONDS=75
static partial class Sweep
{
    /// Recordings take their real time to read by the game's clock, however fast the check runs.
    public sealed class SlowShelf
    {
        readonly Dictionary<string, double> length = new();
        readonly List<(double due, ManualResetEventSlim go)> open = new();
        readonly double late = double.Parse(Environment.GetEnvironmentVariable("LATE") ?? "0.1");
        double now;
        int inside;
        public SlowShelf(string made)
        {
            ThreadPool.SetMinThreads(300, 300);
            foreach (var (k, v) in (JObject)JObject.Parse(File.ReadAllText(made + "/cast.json"))["seconds"]) length["cast/" + k] = (double)v;
            foreach (var (k, v) in (JObject)JObject.Parse(File.ReadAllText(made + "/trim.json"))["clips"]) length[k] = (double)v[1];
        }
        public double Of(string bare) => length.TryGetValue(bare, out var s) && s > 0 ? s : 1.5;
        public void Read()
        {
            var go = new ManualResetEventSlim();
            lock (open) open.Add((now + late, go));
            Interlocked.Increment(ref inside);
            go.Wait();
            Interlocked.Decrement(ref inside);
        }
        /// The end of a picture: whoever asked has got as far as reading, and what is due comes in.
        public void Turn(double seconds)
        {
            Thread.Sleep(1);
            now = seconds;
            var due = 0;
            lock (open) foreach (var o in open.Where(o => o.due <= now).ToList()) { o.go.Set(); open.Remove(o); due++; }
            if (due > 0) Thread.Sleep(3);
        }
    }
    public static SlowShelf Slow;

    /// Walks up to whoever the call is about, keeps facing them, and says something about a second and a half after there is something to say.
    sealed class Talker
    {
        readonly Random dice;
        double offered = -1, asked;
        Sim.Vec3 next;
        int n;
        public int Picks;
        public Talker(int seed) => dice = new Random(seed);
        public void Play(Sim.World w, Sim.PlayerInput i)
        {
            var (me, him) = (w.officer.pos, w.driver.pos);
            i.yaw = Math.Atan2(me.x - him.x, me.z - him.z);
            i.pitch = 0;
            var window = w.driver.state == "in_car" ? w.site?.points?["driverStand"] : null;
            var to = window != null ? new Sim.Vec3 { x = window.x + 0.5, y = me.y, z = window.z } : him;
            if (Math.Sqrt(Math.Pow(to.x - me.x, 2) + Math.Pow(to.z - me.z, 2)) > (window != null ? 0.5 : 1.9))
            {
                if (next == null || n++ % 6 == 0) next = window != null ? to : Sim.Nav.FindPath(w.level, me, him)?.FirstOrDefault() ?? him;
                i.yaw = Math.Atan2(me.x - next.x, me.z - next.z);
                i.move = new Sim.XZ { x = 0, z = 1 };
            }
            if (n % 90 == 1) i.interact = true;
            var open = Sim.SceneRules.SceneChoices(w);
            if (open.Count == 0) offered = -1;
            else if (offered < 0) offered = w.t;
            else if (w.t - offered > 1.5) { i.ask = open[dice.Next(open.Count)].id; offered = w.t; Picks++; }
            if (open.Count == 0 && w.t - asked > 9 && w.floor?.waiting.Count == 0)
            {
                asked = w.t;
                var some = Sim.Menu.QuickLines(w).FindAll(l => l != "hands");
                if (some.Count > 0) { var l = some[dice.Next(some.Count)]; if (Sim.Commands.COMMANDS[l] != null) i.command = l; else i.ask = l; }
            }
        }
    }

    /// "doesn't keep up": the two faults that were in nearly every call.
    public static void OnTime(Kit k)
    {
        foreach (var call in new[] { "case-karaoke-night", "drunk-disorderly", "robbery-in-progress", "welfare-check", "bar-fight" })
        {
            var (murmured, late, briefing) = Talk(k, call, 40);
            k.Want(murmured + late == 0, $"{call}: every line with a recording is heard from its first word ({murmured} murmured, {late} began late)");
            k.Want(briefing < 3, $"{call}: dispatch says what the call is when the rules say so, not over the talk ({briefing:0.0} s late)");
        }
    }

    /// Of the last call: lines heard as a murmur though there is a recording, lines that lost their first words, and how long after its time the briefing came.
    public static (int murmured, int late, double briefing) Talk(Kit k, string which, double length = 0)
    {
        var sum = (murmured: 0, late: 0, briefing: 0.0);
        bool Recorded(Sim.World w, Sim.SimEvent e) => k.App.Sounds.Engine.Clips.Soon(e.text, Sim.DialogueFloor.VoiceOf(e), Sim.SharedVoiceCast.SpeakerSlot(w.incident.id, e, w.driver.personality?.id));
        var told = Environment.GetEnvironmentVariable("TOLD") != null;
        var most = double.Parse(Environment.GetEnvironmentVariable("SECONDS") ?? "75");
        if (length > 0) most = length;
        var all = k.App.Files.Book.Incidents.Select(i => i.id).Concat(k.App.Files.Book.Real.Select(i => i.id)).Distinct().ToList();
        if (which.Split('/') is { Length: 2 } p) all = all.Where((_, n) => n % int.Parse(p[1]) == int.Parse(p[0])).ToList();
        else all = which.Split(',').ToList();
        k.App.Sounds.Wake();
        foreach (var call in all)
        {
            var ledger = k.App.Sounds.Engine.Ledger;
            var seen = new HashSet<S.Ledger.Entry>(ledger.Entries);
            var w = Begin(k, call, Seed);
            var bot = new Talker((int)Seed);
            k.App.Play.TestInput = i => bot.Play(k.App.Play.World, i);
            var heard = new List<(double t, S.Ledger.Entry e)>();
            var t0 = w.t;
            while (w.t - t0 < most && k.App.Desk.Mode == "play" && !w.mission.ended)
            {
                k.Turn(0.1, null);
                foreach (var e in ledger.Entries) if (e.kind is "clip" or "mumble" && seen.Add(e)) heard.Add((e.game ?? w.t, e));
            }
            k.App.Play.TestInput = null;
            var all_ = heard.ToList();
            var said = w.events.Where(e => e.type is "speak" or "cmd" or "ask" or "radio" && !string.IsNullOrEmpty(e.text) && e.dur != null).ToList();
            int unrecorded = 0, none = 0, late = 0, lost = 0, cut = 0, stale = 0, tail = 0;
            var gaps = new List<double>();
            double worst = 0;
            var notes = new List<string>();
            foreach (var e in said)
            {
                var key = S.VoiceCast.LineKey(e.text);
                // Dispatch may come later; whoever stands there is heard now or not at all ("Okay." is said more than once).
                var news = e.type == "radio" && e.from == null;
                var mine = heard.Where(h => h.e.key == key && h.t >= e.t - 0.1 && h.t < e.t + (news ? 60 : e.dur + 0.3)).ToList();
                var clip = mine.FirstOrDefault(h => h.e.kind == "clip");
                var murmur = mine.FirstOrDefault(h => h.e.kind == "mumble");
                if (clip.e != null) heard.Remove(clip);
                string how;
                if (clip.e == null && murmur.e != null)
                {
                    (how, none) = (Recorded(w, e) ? "MURMUR" : "MURMUR, NO RECORDING", none + 1);
                    if (Recorded(w, e)) sum.murmured++; else unrecorded++;
                }
                else if (clip.e == null) (how, lost) = ("NOT HEARD", lost + 1);
                else
                {
                    var by = clip.t - e.t;
                    worst = Math.Max(worst, by);
                    if (e.type == "radio" && e.from == null) { how = by > 2 ? $"DISPATCH {by:0.0} s LATE" : "ok"; if (by > 2) stale++; }
                    else if (murmur.e != null && murmur.t < clip.t) { how = $"first words lost ({by:0.00} s)"; late++; sum.late++; }
                    else if (by > 0.15) how = $"voice {by:0.00} s late";
                    else how = "ok";
                    var end = clip.t + clip.e.seconds;
                    var c = w.events.FirstOrDefault(x => x.type == "cutOff" && x.t > clip.t && x.t < end - 0.15);
                    // The next one at the scene stops it, unless it is said over it on purpose.
                    var on = said.FirstOrDefault(x => x != e && x.t > e.t && (x.type == "radio" && x.from == null) == (e.type == "radio" && e.from == null));
                    if (c == null && e.type != "radio" && on != null && on.over != true && on.t < end - 0.2) { how += $", its last {end - on.t:0.0} s lost"; tail++; }
                    if (on != null && e.type != "radio" && on.type != "radio" && on.t - e.t - (e.dur ?? 0) is var gap && e.who == "officer" != (on.who == "officer") && e.who == "officer") gaps.Add(gap);
                    if (c != null) { how += $", cut off at {(c.t - clip.t) / clip.e.seconds * 100:0}%"; cut++; }
                }
                if (told || how != "ok") notes.Add($"       {e.t,6:0.0} {e.dur,4:0.0} {e.type} {e.who ?? ""}{e.civ} \"{e.text}\" {how}");
            }
            Console.WriteLine($"TALK {call}: {said.Count} lines, {bot.Picks} choices, {none} murmured ({unrecorded} without a recording), {late} began late, {lost} not heard, {cut} cut off, {tail} ends lost, {stale} dispatch late (worst {worst:0.0} s), answers after {(gaps.Count == 0 ? 0 : gaps.OrderBy(g => g).ElementAt(gaps.Count / 2)):0.0} s (longest {gaps.DefaultIfEmpty().Max():0.0}), {w.t - t0:0} s {w.mission.endReason}");
            var first = Sim.MissionRules.FillLine(w, w.incident.dispatch.FirstOrDefault()?.text ?? "");
            if (w.events.Find(e => e.type == "radio" && e.text == first && e.heard != true) is { } told0)
                sum.briefing = all_.Where(h => h.e.key == S.VoiceCast.LineKey(first) && h.e.kind == "clip").Select(h => h.t - told0.t).DefaultIfEmpty(99).First();
            foreach (var n in notes) Console.WriteLine(n);
            // What came out of the speakers, in order.
            if (told) foreach (var (t, e) in all_) Console.WriteLine($"       HEARD {t,6:0.00} {e.seconds,4:0.0} {e.kind} {e.speaker} \"{e.text}\"");
        }
        return sum;
    }
}
