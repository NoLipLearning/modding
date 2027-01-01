using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Sim;

/// "Hot Air", the march in inflatable suits (Rules/Sim/Protest.cs): a whole round played by somebody who goes for the fans.
/// `dotnet run -c Release -- march`; "march tell" says what happened when.
static partial class Program
{
    static World March(PaidLeave.Replay.CallBook book, double seed, int officers = 1)
    {
        var incident = book.Incident(Horde.HORDE_INCIDENT);
        var w = WorldRules.CreateWorld(book.Level(incident.level), incident, Protest.Opts(new WorldOpts { seed = seed, driverMode = "comply", twists = "random", handsOn = true }));
        for (var i = 1; i < officers; i++) WorldRules.AddOfficer(w, "Friend " + i);
        return w;
    }

    static void StepAll(World w, bool front = false) => WorldRules.StepAll(w, Enumerable.Range(0, w.officers.Count).Select(n => PaidLeave.Core.MarchBot.Input(w, n, front)).ToList());
    static string Everybody(World w) => string.Join(";", w.civilians.Select(c => $"{c.id},{c.state},{c.pos.x:R},{c.pos.z:R},{c.yaw:R},{c.suit?.act},{c.suit?.sick:R}"));

    static int Marches(PaidLeave.Replay.CallBook book, string only)
    {
        var bad = 0;
        void Check(bool ok, string what) { if (!ok) bad++; Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {what}"); }
        foreach (var (seed, n) in only == "tell" ? new[] { (7.0, 1) } : new[] { (7.0, 1), (8.0, 1), (21.0, 2) })
        {
            var w = March(book, seed, n);
            var times = new List<double>();
            var told = 0;
            double deep = 0, most = 0, wide = 0;
            var ways = new Dictionary<string, int>();
            while (!w.mission.ended && w.t < 900)
            {
                var s = Stopwatch.StartNew();
                StepAll(w);
                times.Add(s.Elapsed.TotalMilliseconds);
                for (; told < w.events.Count; told++)
                {
                    var e = w.events[told];
                    if (e.type == "suit") ways[e.phase] = ways.GetValueOrDefault(e.phase) + 1;
                    if (only == "tell" && e.type is "suit" or "radio" or "hordeWave" or "riotGear" or "officerDown" or "end" or "civSay" or "speak" && e.phase is not ("fan" or "drip" or "boing"))
                        if (only == "tell") Console.WriteLine($"{e.t,6:0.0} {e.type} {e.id} {e.kind} {e.phase} {e.text} {(e.type == "hordeWave" ? e.wave + (e.cleared == true ? " cleared" : " comes") : "")}");
                }
                var up = w.civilians.Where(c => c.suit != null && c.state != "gone" && c.state != "down").ToList();
                most = Math.Max(most, up.Count);
                if (w.tick % 15 == 0) foreach (var c in up)
                {
                    if (double.IsNaN(c.pos.x + c.pos.y + c.yaw) || c.pose.Any(double.IsNaN)) deep = double.NaN;
                    wide = Math.Max(wide, Math.Sqrt(Math.Pow(c.pos.x - w.horde.center.x, 2) + Math.Pow(c.pos.z - w.horde.center.z, 2)));
                }
            }
            var late = times.Skip(100).OrderBy(x => x).ToList();
            Console.WriteLine($"     seed {seed}, {n} playing: {w.t:0} s, waves {w.horde.wave}, done {w.horde.downed}, at most {most} up, left behind {w.litter?.Count ?? 0}; {string.Join(" ", ways.Select(k => k.Key + " " + k.Value))}; a step {late.Average():0.00} ms, slowest 1 in 100 {late[late.Count * 99 / 100]:0.00}");
            Check(w.mission.ended && w.horde.wave == Protest.LAST && w.officers.Exists(o => o.alive), $"the march is over and the officers are still there ({w.mission.endReason})");
            Check(!w.civilians.Any(c => c.suit != null && c.state != "gone"), $"the street is empty ({w.civilians.Count(c => c.suit != null && c.state != "gone")} left)");
            Check(w.litter?.Any(l => l.item.StartsWith("limp:")) == true && w.litter.Any(l => l.item.StartsWith("placard")), "suits and signs stay behind");
            Check(ways.GetValueOrDefault("sick") is > 1 and < 60, $"some throw up ({ways.GetValueOrDefault("sick")})");
            foreach (var k in new[] { "fly", "waddle", "roll", "shed" }) Check(ways.ContainsKey(k), k);
            Check(!double.IsNaN(deep), "nobody is nowhere");
        }
        if (only == "tell") return bad;

        // From the front it only ever runs off.
        var q = March(book, 5);
        while (q.t < 45) StepAll(q, true);
        Check(q.events.Any(e => e.type == "suit" && e.phase == "drip"), "spray on the front runs off");
        Check(!q.events.Any(e => e.type == "suit" && e.phase == "fill"), "nobody fills up from the front");

        // Saved and restored half way, it goes on exactly the same.
        var a = March(book, 11, 2);
        while (a.t < 60) StepAll(a);
        var b = SnapshotRules.Restore(a.level, a.incident, SnapshotRules.Snapshot(a));
        for (var k = 0; k < 900; k++) { StepAll(a); StepAll(b); }
        Check(Everybody(a) == Everybody(b), "two computers show the same march 30 s later");
        Console.WriteLine(bad == 0 ? "all good" : $"{bad} bad");
        return bad;
    }
}
