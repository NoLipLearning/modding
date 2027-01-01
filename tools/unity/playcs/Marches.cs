using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Sim;

/// "Hot Air", the march in inflatable suits (Rules/Sim/Protest.cs): a whole round played by somebody who goes for the fans.
/// `dotnet run -c Release -- march 8` (a seed; odd ones have two officers), "march saved" (co-op copies, spraying the front);
/// "march tell" says what happened when. Run them side by side.
static partial class Program
{
    static World March(PaidLeave.Replay.CallBook book, double seed, int officers = 1)
    {
        var incident = Horde.HordeIncident(book.Incident(Horde.HORDE_INCIDENT));
        var w = WorldRules.CreateWorld(book.Level(incident.level), incident, Protest.Opts(new WorldOpts { seed = seed, driverMode = "comply", twists = "random", handsOn = true }));
        for (var i = 1; i < officers; i++) WorldRules.AddOfficer(w, "Friend " + i);
        return w;
    }

    /// Gets dressed, walks round behind the nearest one and sprays into the fan. `front`: sprays them in the face only.
    static PlayerInput MarchInput(World w, int who, bool front = false)
    {
        var o = w.officers[who];
        var i = new PlayerInput { move = new XZ(), yaw = o.yaw, pitch = o.pitch };
        if (o.gear == null || o.gear.Count < Protest.GEAR.Length) { i.interact = w.tick % 8 < 4; return i; }
        if (o.weapon != 3) { i.weapon = 3; return i; }
        Civilian best = null;
        var near = double.PositiveInfinity;
        foreach (var c in w.civilians)
        {
            var s = c.suit;
            if (s == null || c.state == "gone" || s.bare || s.hurt || s.act is "fill" or "fly" or "out" or "shed" or "leave") continue;
            var d = SharedMath.Dist2d(c.pos, o.pos) + (Protest.Covered(w, c) ? 6 : 0) + ((w.civilians.IndexOf(c) + who) % w.officers.Count == 0 ? 0 : 4);
            if (d < near) (near, best) = (d, c);
        }
        if (best == null) return i;
        var f = new XZ { x = Math.Sin(best.yaw), z = Math.Cos(best.yaw) };
        var side = front ? 1 : -1;
        double tx = best.pos.x + f.x * 1.5 * side - o.pos.x, tz = best.pos.z + f.z * 1.5 * side - o.pos.z;
        // Round them, not through them.
        double bx = best.pos.x - o.pos.x, bz = best.pos.z - o.pos.z, bd = Math.Max(0.1, Math.Sqrt(bx * bx + bz * bz));
        var at = front ? new Vec3 { x = best.pos.x, y = best.pos.y + 1.1, z = best.pos.z } : Protest.Fan(best);
        if (best.state == "down") at.y = best.pos.y + 0.3;
        var eye = Player.EyeOf(o);
        double ax = at.x - eye.x, ay = at.y - eye.y, az = at.z - eye.z;
        i.yaw = Math.Atan2(-ax, -az);
        i.pitch = Math.Atan2(ay, Math.Sqrt(ax * ax + az * az));
        var l = Math.Sqrt(tx * tx + tz * tz);
        if (l > 0.25)
        {
            (tx, tz) = (tx / l, tz / l);
            if (bd < 1.6 && tx * bx + tz * bz > 0) (tx, tz) = (tx + -bz / bd * 1.2, tz + bx / bd * 1.2);
            double fx = -Math.Sin(i.yaw), fz = -Math.Cos(i.yaw);
            i.move = new XZ { x = tx * -fz + tz * fx, z = tx * fx + tz * fz };
            i.sprint = bd > 5;
        }
        i.fire = bd < 2.3;
        i.aim = i.fire;
        return i;
    }
    static void StepAll(World w, bool front = false) => WorldRules.StepAll(w, Enumerable.Range(0, w.officers.Count).Select(n => MarchInput(w, n, front)).ToList());
    static string Everybody(World w) => string.Join(";", w.civilians.Select(c => $"{c.id},{c.state},{c.pos.x:R},{c.pos.z:R},{c.yaw:R},{c.suit?.act},{c.suit?.sick:R}"));

    static string world_downs(Officer o) => $"{o.hp:0} {o.away}";
    static int Marches(PaidLeave.Replay.CallBook book, string only)
    {
        var bad = 0;
        void Check(bool ok, string what) { if (!ok) bad++; Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {what}"); }
        if (only == "odd")
        {
            // A taser, a shove and a grab for the gun, each on somebody in a suit who stands right there.
            foreach (var what in new[] { "taser", "shove", "gun", "bare" })
            {
                var w = March(book, 3);
                while (w.t < (what == "bare" ? 37 : 9)) WorldRules.Step(w, what == "bare" ? new PlayerInput { move = new XZ(), yaw = 1.5 } : MarchInput(w, 0));
                var c = w.civilians.First(x => x.suit != null && x.state != "gone" && x.suit.act == "walk");
                var o = w.officer;
                var (from, downs, acts) = (w.events.Count, 0, new HashSet<string>());
                for (var k = 0; k < 360; k++)
                {
                    if (k < 40) { c.suit.to = null; c.suit.until = w.t + 1; o.pos = new Vec3 { x = c.pos.x + Math.Sin(c.yaw) * 1.1, y = c.pos.y, z = c.pos.z + Math.Cos(c.yaw) * 1.1 }; }
                    double x = c.pos.x - o.pos.x, z = c.pos.z - o.pos.z;
                    var i = new PlayerInput { move = new XZ(), yaw = Math.Atan2(-x, -z), pitch = -0.15 };
                    if (what == "taser") { i.weapon = 2; i.fire = k % 30 == 20 && k < 40; }
                    if (what == "shove") { i.weapon = 0; i.shove = k % 30 == 20 && k < 40; }
                    if (what == "gun") { i.weapon = 1; i.aim = true; i.fire = k % 20 == 10; }
                    if (what == "bare" && k == 20) { c.suit.dose = 1; c.suit.end = "burst"; c.suit.act = "fill"; c.suit.at = w.t; }
                    if (what == "bare" && k > 21 && c.suit?.act == "fill") { c.suit.end = "burst"; o.pos = new Vec3 { x = c.pos.x + 1, y = c.pos.y, z = c.pos.z }; }
                    WorldRules.Step(w, i);
                    if (c.state == "down") downs++;
                    if (c.suit != null) acts.Add(c.suit.act);
                }
                var seen = w.events.Skip(from).GroupBy(e => e.type).Select(g => $"{g.Key} {g.Count()}");
                Console.WriteLine($"     {what}: on the ground {downs / 30.0:0.0} s, {string.Join(",", acts)}, now {c.state}/{c.suit?.act}; {string.Join(", ", seen)}");
                if (what != "bare") Check(w.events.Skip(from).All(e => e.type != "shot") && c.suit?.hurt != true, $"{what}: nobody is shot, nobody is hurt");
                if (what is "taser" or "shove") Check(w.events.Skip(from).Any(e => e.type == what || e.type == "fist" || e.type == "stumble"), $"{what} happens");
                if (what is "taser") Check(downs > 0 && c.state != "down", "tased: falls over and gets up again");
                if (what == "bare") Check(o.hp < 100, "without the mask a burst suit is no fun");
            }
            return bad;
        }
        foreach (var (seed, n) in only == "saved" ? new (double, int)[0] : int.TryParse(only, out var one) ? new[] { ((double)one, one % 2 + 1) } : new[] { (7.0, 1) })
        {
            var w = March(book, seed, n);
            var times = new List<double>();
            var told = 0;
            double deep = 0, most = 0, wide = 0;
            var ways = new Dictionary<string, int>();
            while (!w.mission.ended && w.t < 420)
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
            if (!w.mission.ended) foreach (var c in w.civilians.Where(c => c.suit != null && c.state != "gone")) { var o = w.officer; Console.WriteLine($"     stuck {c.id} {c.suit.kind} {c.suit.role} {c.state} {c.suit.act} {c.suit.way} at {c.pos.x:0.0},{c.pos.z:0.0} since {c.suit.at:0} behind {c.suit.behind} dose {c.suit.dose:0.00} covered {Protest.Covered(w, c)}; officer {o.pos.x:0.0},{o.pos.z:0.0} pepper {o.pepper} weapon {o.weapon} alive {o.alive} down {world_downs(o)}"); }
            var late = times.Skip(100).OrderBy(x => x).ToList();
            Console.WriteLine($"     seed {seed}, {n} playing: {w.t:0} s, waves {w.horde.wave}, done {w.horde.downed}, at most {most} up, left behind {w.litter?.Count ?? 0}; {string.Join(" ", ways.Select(k => k.Key + " " + k.Value))}; a step {late.Average():0.00} ms, slowest 1 in 100 {late[late.Count * 99 / 100]:0.00}");
            Check(w.mission.ended && w.horde.wave == Protest.LAST && w.officers.Exists(o => o.alive), $"the march is over and the officers are still there ({w.mission.endReason})");
            Check(!w.civilians.Any(c => c.suit != null && c.state != "gone"), $"the street is empty ({w.civilians.Count(c => c.suit != null && c.state != "gone")} left)");
            Check(w.litter?.Any(l => l.item.StartsWith("limp:")) == true && w.litter.Any(l => l.item.StartsWith("placard")), "suits and signs stay behind");
            Check(ways.GetValueOrDefault("sick") is > 1 and < 40, $"some throw up ({ways.GetValueOrDefault("sick")})");
            foreach (var k in new[] { "fly", "waddle", "roll", "shed" }) Check(ways.ContainsKey(k), k);
            Check(!double.IsNaN(deep), "nobody is nowhere");
        }
        if (only != "saved") return bad;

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
