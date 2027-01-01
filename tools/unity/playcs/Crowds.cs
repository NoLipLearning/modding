using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Sim;

/// Crowds (Rules/Sim/Mobs.cs): what one costs, and whether it behaves. `dotnet run -c Release -- crowd`; "crowd cost" only measures.
static partial class Program
{
    const string CrowdCall = "bar-fight";

    static World Crowd(PaidLeave.Replay.CallBook book, int n, double seed = 7, string mood = "protest")
    {
        var incident = book.Incident(CrowdCall);
        var w0 = WorldRules.CreateWorld(book.Level(incident.level), incident, new WorldOpts { seed = seed, driverMode = "comply", twists = "asHappened" });
        var o = w0.officer.pos;
        return WorldRules.CreateWorld(book.Level(incident.level), incident, new WorldOpts
        {
            seed = seed, driverMode = "comply", twists = "asHappened",
            mobs = n == 0 ? null : new List<MobPlan> { new MobPlan { id = "test", n = n, at = new XZ { x = o.x, z = o.z - 9 }, r = 9, mood = mood } },
        });
    }

    static PlayerInput Idle(World w) => new PlayerInput { move = new XZ(), yaw = w.officer.yaw, pitch = w.officer.pitch };

    /// The officer walks about in it, and shoots now and then.
    static PlayerInput CrowdInput(World w, bool quiet)
    {
        var i = Idle(w);
        i.yaw = w.t * 0.5;
        i.move = new XZ { x = 0, z = w.tick / 60 % 3 == 0 ? 1 : 0 };
        if (!quiet) { i.weapon = 1; i.aim = true; i.fire = w.tick % 240 == 200; }
        return i;
    }

    /// "crowd calls 0/4": every call that gets a crowd, a quarter of them: who is there and where, and the chaos bot plays two minutes of it.
    static int CrowdCalls(PaidLeave.Replay.CallBook book, string part)
    {
        var bad = 0;
        var (k, of) = (int.Parse(part.Split('/')[0]), int.Parse(part.Split('/')[1]));
        foreach (var id in Gather.Calls.Where((_, i) => i % of == k))
        {
            var incident = book.Incident(id);
            if (incident == null) { bad++; Console.WriteLine($"BAD  there is no call {id}"); continue; }
            var level = book.Level(incident.level ?? "neighborhood");
            if (incident.level == null && WorldRules.MatchingSites(level, incident).Count == 0) { Console.WriteLine($"     {id}: no place for it on the map"); continue; }
            World Make(double seed, bool crowds) => WorldRules.CreateWorld(level, incident, new WorldOpts { seed = seed, driverMode = "random", twists = "random", crowds = crowds ? true : (bool?)null });
            var w = Make(7, true);
            var mobs = w.civilians.Where(c => c.mob != null).ToList();
            var asked = Mobs.Of(w.opts)?.Sum(p => p.n) ?? 0;
            var road = mobs.Count(c => Gather.OnRoad(w.level, c.pos));
            var near = mobs.Count == 0 ? 0 : mobs.Min(c => Math.Sqrt(Math.Pow(c.pos.x - w.driver.pos.x, 2) + Math.Pow(c.pos.z - w.driver.pos.z, 2)));
            var inside = mobs.Count(c => SharedInterior.RoomAt(w.level, c.pos.x, c.pos.z) != null);
            // The same bot on both: whatever goes wrong only with the crowd is the crowd's doing.
            string Play(bool crowds)
            {
                var world = Make(7, crowds);
                var bot = PaidLeave.Sim.Chaos.ChaosBot(7);
                var said = new SortedSet<string>();
                for (var t = 0; t < 30 * 60 && !WorldRules.IsFinished(world); t++)
                {
                    WorldRules.Step(world, bot(world, 0));
                    if (t % 30 == 0) foreach (var s in PaidLeave.Sim.Chaos.Sanity(world)) said.Add(s[0]);
                }
                return string.Join(", ", said);
            }
            string Try(bool crowds) { try { return Play(crowds); } catch (Exception e) { return e.GetType().Name + " " + e.Message + e.StackTrace.Split('\n')[0]; } }
            var (with, without) = (Try(true), Try(false));
            var ok = mobs.Count >= asked * 0.7 && asked > 0 && road == 0 && with == without;
            if (!ok) bad++;
            if (Environment.GetEnvironmentVariable("WHERE") != null) Console.WriteLine($"{id} officer {w.officer.pos.x:0},{w.officer.pos.z:0} suspect {w.driver.pos.x:0},{w.driver.pos.z:0} " + string.Join(" ", Mobs.Of(w.opts).Select(p => $"{p.at.x:0},{p.at.z:0}")));
            Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {id}: {mobs.Count} of {asked}, {inside} inside, {road} on the road, nearest {near:0.0} m, in {string.Join(" ", Mobs.Of(w.opts)?.Select(p => p.id + " " + p.n) ?? new string[0])}{(with != without ? $"; with: {with}; without: {without}" : "")}");
        }
        return bad > 0 ? 1 : 0;
    }

    static int Crowds(PaidLeave.Replay.CallBook book, string only, string part = "0/1")
    {
        if (only == "calls") return CrowdCalls(book, part);
        if (only == "where") { foreach (var seed in new[] { 7.0, 12 }) { var o = Crowd(book, 0, seed).officer; Console.WriteLine($"{o.pos.x:0.0} {o.pos.y:0.0} {o.pos.z:0.0} yaw {o.yaw:0.00}"); } return 0; }
        var bad = 0;
        void Check(bool ok, string what) { if (!ok) bad++; Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {what}"); }

        if (only == "film")
        {
            // The recording for the incident video: everybody of the crowd is in it, and what it weighs.
            foreach (var n in new[] { 0, 60 })
            {
                var w = Crowd(book, n);
                var before = GC.GetTotalMemory(true);
                for (var k = 0; k < 1800; k++) WorldRules.Step(w, CrowdInput(w, k < 900));
                var weighs = (GC.GetTotalMemory(true) - before) / 1048576.0;
                var r = Recorder.ToRecording(w);
                var seen = Mobs.Filmed(book.IncidentOf(r.incidentId), r.civilians.ConvertAll(c => (c.id, c.name))).civilians;
                Check(seen.Count(c => Mobs.Is(c.id)) == w.civilians.Count(c => c.mob != null) && r.frames[^1].civilians.Count == r.civilians.Count, $"a video has the whole crowd in it ({r.civilians.Count} of {w.civilians.Count}); a minute of it weighs {weighs:0} MB");
                GC.KeepAlive(w);
            }
            return bad > 0 ? 1 : 0;
        }
        if (only != "check") foreach (var quiet in new[] { true, false })
            foreach (var n in new[] { 0, 0, 20, 40, 60, 100 })
            {
                var w = Crowd(book, n);
                var (times, sweeps) = (new List<double>(), new List<double>());
                var made = GC.GetAllocatedBytesForCurrentThread();
                for (var k = 0; k < 900; k++)
                {
                    var swept = GC.CollectionCount(0);
                    var t = Stopwatch.StartNew();
                    WorldRules.Step(w, CrowdInput(w, quiet));
                    // The memory being swept is .NET's own affair, and counted apart.
                    if (GC.CollectionCount(0) != swept) { sweeps.Add(t.Elapsed.TotalMilliseconds); continue; }
                    times.Add(t.Elapsed.TotalMilliseconds);
                }
                made = GC.GetAllocatedBytesForCurrentThread() - made;
                var late = times.Skip(100).OrderBy(x => x).ToList();
                Console.WriteLine($"{(quiet ? "quiet" : "shots")} {n,3} asked, {w.civilians.Count(c => c.mob != null),3} there: a step {late.Average():0.00} ms, slowest 1 in 100 {late[late.Count * 99 / 100]:0.00}, slowest {late[^1]:0.0}, swept {sweeps.Count} times up to {sweeps.DefaultIfEmpty().Max():0} ms, new memory {made / 900 / 1024} KB a step; down {w.civilians.Count(c => c.state == "down")}, trips {w.mobs?.trips}, shots {w.events.Count(e => e.type == "shot")}");
            }
        if (only == "cost") return 0;

        // Saved and restored half way, it goes on exactly the same.
        var a = Crowd(book, 60);
        for (var k = 0; k < 400; k++) WorldRules.Step(a, CrowdInput(a, false));
        var inc = book.Incident(CrowdCall);
        var b = SnapshotRules.Restore(book.Level(inc.level), inc, SnapshotRules.Snapshot(a));
        Check(b.incident.civilians.Count == a.incident.civilians.Count, "a restored game has the same people in its cast");
        for (var k = 0; k < 400; k++) { WorldRules.Step(a, CrowdInput(a, false)); WorldRules.Step(b, CrowdInput(b, false)); }
        string All(World w) => string.Join(";", w.civilians.Select(c => $"{c.id},{c.state},{c.pos.x:R},{c.pos.z:R},{c.yaw:R}"));
        Check(All(a) == All(b), "two computers show the same crowd 13 s later");

        // Nobody is left standing in somebody else, in a wall or in a doorway.
        var q = Crowd(book, 60);
        bool Door(World w, Civilian c) => w.level.doors?.Any(d => SharedMath.Dist2d(d.hinge, c.pos) < 1) == true;
        for (var k = 0; k < 300; k++) WorldRules.Step(q, CrowdInput(q, true));
        var up = q.civilians.Where(c => c.mob != null && c.state != "down").ToList();
        var inside = up.Sum(c => up.Count(o => o != c && SharedMath.Dist2d(o.pos, c.pos) < 0.35)) / 2;
        Check(inside == 0, $"nobody stands in somebody else ({inside} pairs)");
        Check(!up.Any(c => Door(q, c)), $"nobody stands in a doorway ({up.Count(c => Door(q, c))})");

        // A shot: most of them run, some fall over each other, and the same people get up and come back.
        var s = Crowd(book, 60);
        for (var k = 0; k < 60; k++) WorldRules.Step(s, CrowdInput(s, true));
        Mobs.Scare(s, s.officer.pos.x, s.officer.pos.z, 30);
        int ran = 0, fell = 0;
        for (var k = 0; k < 150; k++)
        {
            WorldRules.Step(s, CrowdInput(s, true));
            ran = Math.Max(ran, s.civilians.Count(c => c.mob?.act == "flee"));
            fell = Math.Max(fell, s.civilians.Count(c => c.mob != null && c.state == "down"));
        }
        Check(ran >= 30, $"a shot sends most of sixty running ({ran})");
        Check(fell >= 2 && fell <= 30, $"some fall over each other ({fell} on the ground at once, {s.mobs.trips} trips)");
        for (var k = 0; k < 900; k++) WorldRules.Step(s, CrowdInput(s, true));
        var lying = s.civilians.Where(c => c.mob != null && c.state == "down").Select(c => $"{c.id} {c.t:0.0} s, hp {c.hp:0}").ToList();
        Check(!s.civilians.Any(c => c.mob != null && c.state == "down" && c.t > 12), $"half a minute later nobody is still lying there ({string.Join("; ", lying)})");

        // Right through the middle: the officer is never stuck.
        var p = Crowd(book, 100);
        var from = new Vec3(p.officer.pos);
        for (var k = 0; k < 240; k++)
        {
            var i = Idle(p);
            (i.yaw, i.move) = (0, new XZ { x = 0, z = 1 });
            WorldRules.Step(p, i);
        }
        var far = SharedMath.Dist2d(from, p.officer.pos);
        Check(far > 12, $"an officer walks straight through a hundred people ({far:0.0} m in 8 s)");
        return bad;
    }
}
