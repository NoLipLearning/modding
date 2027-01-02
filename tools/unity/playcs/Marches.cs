using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Sim;

/// "Hot Air", the march in inflatable suits (Rules/Sim/Protest.cs): a whole round played by somebody who goes for the fans.
/// `dotnet run -c Release -- march 8` (a seed; odd ones have two officers), "march saved" (co-op copies, spraying the front);
/// "march steps" says what a step of the rules costs in the biggest crowd (the same one as the film hot-air:full), without drawing it;
/// "march print" gives the whole march as one number, to show that something made quicker plays out just the same;
/// "march tell" says what happened when. Run them side by side.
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

    static string world_downs(Officer o) => $"{o.hp:0} {o.away}";
    static int Steps(PaidLeave.Replay.CallBook book)
    {
        // (The first march only warms up.)
        foreach (var seed in new[] { 12.0, 12, 1, 2 })
        {
            var (w, all, last, first) = (March(book, seed), false, new List<(double ms, double kb, double t)>(), seed == 12 && !warm);
            while (w.t < 50)
            {
                w.officer.gear ??= new List<string>(Protest.GEAR);
                w.officer.pepper = 60;
                if (w.horde.wave == 1 && !all) (all, w.horde.toSpawn) = (true, Protest.POOL);
                w.horde.protest.broke = -1;
                var i = PaidLeave.Core.MarchBot.Input(w, 0);
                var (swept, had, s) = (GC.CollectionCount(0), GC.GetAllocatedBytesForCurrentThread(), Stopwatch.StartNew());
                WorldRules.Step(w, i);
                var ms = s.Elapsed.TotalMilliseconds;
                if (GC.CollectionCount(0) == swept) last.Add((ms, (GC.GetAllocatedBytesForCurrentThread() - had) / 1024.0, w.t));
            }
            warm = true;
            if (first) continue;
            Console.WriteLine($"     seed {seed}: ms a step (slowest), KB of new memory (most)");
            foreach (var g in last.GroupBy(x => (int)(x.t / 5)))
                Console.WriteLine($"     {g.Key * 5,3} s  {g.Average(x => x.ms):0.00} ({g.Max(x => x.ms):0.0})  {g.Average(x => x.kb):0} ({g.Max(x => x.kb):0})");
            Console.WriteLine("     slowest: " + string.Join(", ", last.OrderByDescending(x => x.ms).Take(8).Select(x => $"{x.ms:0.0} ms at {x.t:0.00}")));
        }
        return 0;
    }
    static bool warm;

    /// "march shift": the march as one call of a Patrol Shift: dispatch sends you there, you drive up, get dressed, and go on with the shift.
    static int InShift(PaidLeave.Replay.CallBook book)
    {
        var bad = 0;
        void Check(bool ok, string what) { if (!ok) bad++; Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {what}"); }
        var street = book.Incident(Horde.HORDE_INCIDENT);
        var march = Protest.Call(street);
        var calls = book.Incidents.FindAll(i => i.tutorial == null && i.@case == null).Append(march).ToList();
        // How often, in whole shifts that only take the radio's offers.
        var (with, twice, first) = (0, 0, 0);
        for (var n = 0; n < 12; n++)
        {
            var s = ShiftRules.CreateShift(book.Level("neighborhood"), new ShiftOpts { seed = 100 + n, incidents = calls, names = new List<string> { "Unit 12" }, driverMode = "random", twists = "random" });
            while (!s.ended && s.t < 900) { ShiftRules.StepShift(s, new List<PlayerInput> { new PlayerInput { move = new XZ(), yaw = 0 } }); }
            var k = s.calls.FindIndex(c => c.incidentId == Protest.CALL);
            if (k >= 0) with++;
            if (k == 0) first++;
            if (s.calls.Count(c => c.incidentId == Protest.CALL) > 1) twice++;
        }
        Check(with is >= 2 and <= 9 && twice == 0 && first == 0, $"{with} of 12 shifts have one, never twice ({twice}), never as the first call ({first})");
        foreach (var (seed, players) in new[] { (3.0, 1), (4.0, 2), (5.0, 2) })
        {
            var s = ShiftRules.CreateShift(book.Level("neighborhood"), new ShiftOpts { seed = seed, incidents = new List<IIncident> { march }, names = Enumerable.Range(0, players).Select(i => "Unit " + (12 + i)).ToList(), driverMode = "random", twists = "random", early = true, time = "day" });
            s.patrol.opts.handsOn = true;
            Shift copy = null;
            double began = -1, dressed = -1, there = -1, over = -1, far = 0, hp = 0;
            var (bare, same, early) = (0.0, true, 0.0);
            void Step(Shift x)
            {
                var c = ShiftRules.PendingCall(x);
                if (x.call == null)
                {
                    // (Put down a little way off, as if they had driven.)
                    if (c?.state == "enRoute" && x.t > c.acceptedAt + 12) foreach (var (o, i) in x.patrol.officers.Select((o, i) => (o, i))) 
                    {
                        o.pos = new Vec3 { x = c.at.x + 13 + i * 9, y = 0, z = c.at.z };
                        // (One of them in the car, at speed.)
                        if (seed != 5 || i != 0) continue;
                        var car = x.patrol.cars[0];
                        (car.pos, car.yaw, car.speed, car.seats[0]) = (new Vec3(o.pos), Math.PI / 2, 12, 0);
                        o.seated = true;
                    }
                    ShiftRules.StepShift(x, x.patrol.officers.Select(o => new PlayerInput { move = new XZ(), yaw = o.yaw, answer = c?.state == "offered" }).ToList());
                }
                else ShiftRules.StepShift(x, x.call.officers.Select((_, i) => PaidLeave.Core.MarchBot.Input(x.call, i)).ToList());
            }
            while (s.t < 700 && over < 0)
            {
                var before = s.call;
                var was = before?.officers.Select(o => new Vec3(o.pos)).ToList();
                Step(s);
                if (copy != null) Step(copy);
                if (s.call is { } w)
                {
                    if (began < 0) began = s.t;
                    if (was != null) for (var i = 0; i < was.Count; i++) far = Math.Max(far, SharedMath.Dist2d(was[i], w.officers[i].pos));
                    if (dressed < 0 && w.officers.TrueForAll(o => o.gear?.Count == Protest.GEAR.Length)) dressed = s.t;
                    var here = w.civilians.Count(x => x.suit != null && x.state != "gone" && !x.suit.coming);
                    if (Interactions.CanClear(w) && (here > 0 || w.horde.wave < w.horde.protest.last)) early += Types.DT;
                    if (there < 0 && here >= 5) there = s.t;
                    if (there >= 0 && w.horde.wave < w.horde.protest.last && here == 0) bare += Types.DT;
                    if (copy == null && s.t > began + 40) copy = ShiftSnapshotRules.RestoreShift(book.Level("neighborhood"), new List<IIncident> { march }, ShiftSnapshotRules.ShiftSnapshot(s));
                    if (copy?.call != null && s.t < began + 70) same &= Everybody(copy.call) == Everybody(w);
                }
                else if (before != null)
                {
                    over = s.t;
                    Console.WriteLine("     " + string.Join(", ", before.events.Where(e => e.type is "hordeWave" or "end" || e.type == "radio" && e.text.StartsWith("Dispatch")).Select(e => $"{e.t:0} {e.type} {e.wave}{(e.cleared == true ? " cleared" : "")}{(e.text == null ? "" : e.text.Substring(10, 14))}")));
                }
            }
            var call = s.calls[0];
            Console.WriteLine($"     {players} playing: \"{s.radio.Find(l => l.who == "dispatch").text}\" then \"{call.brief}\"");
            Console.WriteLine($"     there after {there - began:0} s, dressed after {dressed - began:0} s, over after {over - began:0} s: {call.result?.outcome}, {call.result?.grade} {call.result?.score:0}; cars {s.patrol.cars.Count}");
            Check(over > 0 && call.state == "done" && over - began is > 60 and < 330, "it comes to an end by itself, in one to five minutes");
            Check(far < 1.2, $"nobody is pulled there from down the road ({far:0.0} m in one step at most)");
            Check(bare < 4, $"the street is never empty in the middle of it ({bare:0.0} s)");
            Check(early == 0, $"nobody is asked to call the street clear while they are on it ({early:0.0} s)");
            Check(there - began < 25, "the crowd is there soon");
            Check(same && copy != null, "a friend's copy of the shift shows the same march");
            Check(s.patrol.officers.TrueForAll(o => o.pepper <= 5 && o.weapon == 0 && o.gear == null && o.alive), "afterwards they are as they were");
            Check(!s.ended, "and the shift goes on");
        }
        return bad;
    }
    static int Marches(PaidLeave.Replay.CallBook book, string only)
    {
        var bad = 0;
        void Check(bool ok, string what) { if (!ok) bad++; Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {what}"); }
        if (only == "steps") return Steps(book);
        if (only == "shift") return InShift(book);
        if (only == "print")
        {
            // The whole march as one number for each of some seeds, bodies and all: a change that is only meant to be quicker leaves them as they are.
            foreach (var n in new[] { 1, 2, 3, 8, 12 })
            {
                var w = March(book, n, n % 2 + 1);
                ulong h = 14695981039346656037;
                void Add(double x) => h = (h ^ (ulong)BitConverter.DoubleToInt64Bits(x)) * 1099511628211;
                while (!w.mission.ended && w.t < 240)
                {
                    StepAll(w);
                    foreach (var c in w.civilians) { Add(c.pos.x); Add(c.pos.y); Add(c.pos.z); Add(c.yaw); }
                    if (w.bodies != null) foreach (var (_, lying) in w.bodies.Entries()) foreach (var x in lying.rd.pos) Add(x);
                }
                Console.WriteLine($"     march {n}: {h:x16} ({w.events.Count} events)");
            }
            return 0;
        }
        if (only == "odd")
        {
            // A taser, a shove and a grab for the gun, each on somebody in a suit who stands right there.
            foreach (var what in new[] { "taser", "shove", "gun", "bare" })
            {
                var w = March(book, 3);
                while (w.t < (what == "bare" ? 37 : 9)) WorldRules.Step(w, what == "bare" ? new PlayerInput { move = new XZ(), yaw = 1.5 } : PaidLeave.Core.MarchBot.Input(w, 0));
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
            double high = 0, deep = 0, most = 0, wide = 0, close = 0, looks = 0, row = 0, inside = 0, lined = 0;
            var stood = new Dictionary<string, int>();
            var (ways, who) = (new Dictionary<string, int>(), new Dictionary<string, int>());
            var (slideFrom, slid) = (new Dictionary<string, Vec3>(), new List<double>());
            var there = new Dictionary<string, Vec3>();
            var (mixed, longest, gone) = (0, 0, 0);
            var (popped, vanished, came, wait, since) = (0, 0, 0, 0.0, -1.0);
            while (!w.mission.ended && w.t < 480)
            {
                var s = Stopwatch.StartNew();
                StepAll(w);
                times.Add(s.Elapsed.TotalMilliseconds);
                // Nobody comes out of thin air or goes up in it while an officer could see it.
                if (w.events.Skip(told).Any(e => e.type == "hordeWave" && e.cleared != true)) since = w.t;
                foreach (var c in w.civilians)
                {
                    var now = c.suit != null && c.state != "gone";
                    if (now && !there.ContainsKey(c.id)) { came++; if (Protest.Seen(w, c.pos, c.suit.size)) { popped++; Console.WriteLine($"     {c.id} appeared at {w.t:0.0} s, {c.pos.x:0.0},{c.pos.z:0.0}"); } }
                    if (!now && there.TryGetValue(c.id, out var last) && Protest.Seen(w, last)) { vanished++; Console.WriteLine($"     {c.id} vanished at {w.t:0.0} s, {last.x:0.0},{last.z:0.0}"); }
                    if (now) there[c.id] = new Vec3(c.pos); else there.Remove(c.id);
                    if (now && since >= 0 && !c.suit.coming) { wait = Math.Max(wait, w.t - since); since = -1; }
                }
                // Somebody took the can: it never lasts, and nobody else has it then.
                var robbed = w.officers.Count(o => Protest.ThiefOf(w, o) != null);
                if (robbed > 1 || w.officers.Exists(o => Protest.ThiefOf(w, o) != null && o.weapon == 3)) mixed++;
                longest = Math.Max(longest, gone = robbed > 0 ? gone + 1 : 0);
                for (; told < w.events.Count; told++)
                {
                    var e = w.events[told];
                    if (e.type == "suit") ways[e.phase] = ways.GetValueOrDefault(e.phase) + 1;
                    if (only == "tell" && e.type is "suit" or "radio" or "hordeWave" or "riotGear" or "officerDown" or "end" or "civSay" or "speak" && e.phase is not ("fan" or "drip" or "boing"))
                        if (only == "tell") Console.WriteLine($"{e.t,6:0.0} {e.type} {e.id} {e.kind} {e.phase} {e.text} {(e.type == "hordeWave" ? e.wave + (e.cleared == true ? " cleared" : " comes") : "")}");
                }
                foreach (var c in w.civilians)
                {
                    if (c.suit?.glide != null && !slideFrom.ContainsKey(c.id)) slideFrom[c.id] = new Vec3(c.pos);
                    else if (c.suit?.glide == null && slideFrom.Remove(c.id, out var at)) slid.Add(Math.Sqrt(Math.Pow(c.pos.x - at.x, 2) + Math.Pow(c.pos.z - at.z, 2)));
                }
                foreach (var c in w.civilians) row = Math.Max(row, c.suit?.tips ?? 0);
                var up = w.civilians.Where(c => c.suit != null && c.state != "gone" && c.state != "down").ToList();
                most = Math.Max(most, up.Count);
                looks++;
                var by = up.Find(c => c.suit.act is not ("fly" or "press") && w.rising?[c.id] == null && w.officers.Any(o => o.alive && Math.Sqrt(Math.Pow(c.pos.x - o.pos.x, 2) + Math.Pow(c.pos.z - o.pos.z, 2)) < 0.65 * Protest.Room(c)));
                if (by != null) { close++; var k = by.suit.act + (by.suit.fit >= 0 ? " coughing" : "") + (by.suit.bare ? " bare" : "") + (CarHit.Reeling(w, by.id) ? " reeling" : ""); who[k] = who.GetValueOrDefault(k) + 1; }
                if (up.Exists(c => c.suit.act == "squeeze")) lined++;
                // Standing in the middle of somebody who lies there.
                foreach (var l in w.civilians)
                {
                    if (l.suit == null || l.state != "down" || !(w.bodies?[l.id]?.rd is { } rd)) continue;
                    int hd = (int)RagdollBody.P.head * 3, fl = (int)RagdollBody.P.footL * 3, fr = (int)RagdollBody.P.footR * 3;
                    double hx = rd.pos[hd], hz = rd.pos[hd + 2], fx = (rd.pos[fl] + rd.pos[fr]) / 2 - hx, fz = (rd.pos[fl + 2] + rd.pos[fr + 2]) / 2 - hz;
                    foreach (var c in up)
                    {
                        if (c.suit.act is "fly" or "loose" || w.rising?[c.id] != null) continue;
                        var k = Math.Clamp(((c.pos.x - hx) * fx + (c.pos.z - hz) * fz) / Math.Max(1e-4, fx * fx + fz * fz), 0, 1);

                        if (Math.Sqrt(Math.Pow(c.pos.x - hx - fx * k, 2) + Math.Pow(c.pos.z - hz - fz * k, 2)) < (l.suit.size + c.suit.size) * 0.18)
                        {
                            inside++;
                            var k2 = $"{c.suit.act} in {l.suit.act}{(CarHit.Reeling(w, c.id) ? " reeling" : "")}";
                            stood[k2] = stood.GetValueOrDefault(k2) + 1;
                        }
                    }
                }
                // (Flying counts as down.)
                foreach (var c in w.civilians) if (c.suit?.act == "fly") high = Math.Max(high, c.pos.y);
                if (w.tick % 15 == 0) foreach (var c in up)
                {
                    if (double.IsNaN(c.pos.x + c.pos.y + c.yaw) || c.pose.Any(double.IsNaN)) deep = double.NaN;
                    wide = Math.Max(wide, Math.Sqrt(Math.Pow(c.pos.x - w.horde.center.x, 2) + Math.Pow(c.pos.z - w.horde.center.z, 2)));
                }
            }
            if (!w.mission.ended) foreach (var c in w.civilians.Where(c => c.suit != null && c.state != "gone")) { var o = w.officer; Console.WriteLine($"     stuck {c.id} {c.suit.kind} {c.suit.role} {c.state} {c.suit.act} {c.suit.way}{(c.suit.coming ? " coming" : "")} at {c.pos.x:0.0},{c.pos.z:0.0} since {c.suit.at:0} behind {c.suit.behind} dose {c.suit.dose:0.00} covered {Protest.Covered(w, c)}; officer {o.pos.x:0.0},{o.pos.z:0.0} pepper {o.pepper} weapon {o.weapon} alive {o.alive} down {world_downs(o)}"); }
            var late = times.Skip(100).OrderBy(x => x).ToList();
            Console.WriteLine($"     seed {seed}, {n} playing: {w.t:0} s, waves {w.horde.wave}, done {w.horde.downed}, at most {most} up, left behind {w.litter?.Count ?? 0}; {string.Join(" ", ways.Select(k => k.Key + " " + k.Value))}; a step {late.Average():0.00} ms, slowest 1 in 100 {late[late.Count * 99 / 100]:0.00}");
            Check(w.mission.ended && w.horde.wave == Protest.LAST && w.officers.Exists(o => o.alive), $"the march is over and the officers are still there ({w.mission.endReason})");
            Check(!w.civilians.Any(c => c.suit != null && c.state != "gone"), $"the street is empty ({w.civilians.Count(c => c.suit != null && c.state != "gone")} left)");
            Check(w.litter?.Any(l => l.item.StartsWith("limp:")) == true && w.litter.Any(l => l.item.StartsWith("placard")), "suits and signs stay behind");
            Check(ways.GetValueOrDefault("sick") is > 8 and < 80, $"some throw up ({ways.GetValueOrDefault("sick")})");
            Check(popped == 0 && vanished == 0, $"nobody appears or vanishes in plain view ({came} came, {popped} appeared, {vanished} vanished)");
            Check(wait < 25, $"a wave is there soon ({wait:0.0} s at most till the first one is at the crossing)");
            Check(ways.GetValueOrDefault("snatch") is >= 1 and < 9 && ways.GetValueOrDefault("giveback") == ways.GetValueOrDefault("snatch") && mixed == 0 && longest < 16 * 30, $"somebody runs off with the can, and it comes back every time ({ways.GetValueOrDefault("snatch")} times, {longest / 30.0:0.0} s at most)");
            // (Two bots who spray everybody who lines up get none: that is playing well.)
            Check(ways.GetValueOrDefault("squash") is var squashed && squashed < 12 && (squashed > 0 || lined > 60), $"belly sandwiches ({ways.GetValueOrDefault("squash")}, lining up for {lined / 30:0} s)");
            Check(ways.GetValueOrDefault("gush") == 1 && ways.GetValueOrDefault("glide") is >= 3 and < 60, $"the hydrant goes off once and they slide ({ways.GetValueOrDefault("glide")} slides, {ways.GetValueOrDefault("wash")} windows washed), {slid.DefaultIfEmpty(0).Average():0.0} m each, {slid.DefaultIfEmpty(0).Max():0.0} at most");
            Check(ways.GetValueOrDefault("boxdown") is >= 1 and < 8 && ways.GetValueOrDefault("beat0") >= 1, $"they line up and dance ({ways.GetValueOrDefault("boxdown")} times)");
            Check(ways.GetValueOrDefault("loose") == 1 && ways.GetValueOrDefault("thud") >= 6, $"the parade balloon breaks loose ({ways.GetValueOrDefault("thud")} bounces, {ways.GetValueOrDefault("flung")} sent flying)");
            foreach (var k in new[] { "fly", "waddle", "roll", "shed", "coughfit", "hurl", "slip", "tight", "ball" }) Check(ways.ContainsKey(k), k);
            Check(row > 1, $"they go over like dominoes ({row} in a row)");
            Check(high is > 2 and < 6, $"who flies leaves the ground ({high:0.0} m up)");
            Check(!double.IsNaN(deep), "nobody is nowhere");
            Check(inside / Math.Max(1, looks) < 0.05, $"nobody stands in somebody who lies there ({inside / Math.Max(1, looks) * 100:0.0}% of the time{string.Concat(stood.Select(k => $", {k.Key} {k.Value}"))})");
            Check(close / looks < 0.01, $"no suit stands in the bodycam ({close / looks * 100:0.0}% of the time{string.Concat(who.Select(k => $", {k.Key} {k.Value}"))})");
        }
        if (only != "saved") return bad;

        // From the front it only ever runs off.
        // (Unless they slip in it, or cough themselves off their feet: lying down every side is the wrong side.)
        var q = March(book, 5);
        var (fell, full) = (new Dictionary<string, double>(), 0);
        while (q.t < 45)
        {
            StepAll(q, true);
            foreach (var c in q.civilians)
            {
                if (c.state == "down") fell[c.id] = q.t;
                if (c.suit?.act == "fill" && c.suit.at == q.t && !fell.ContainsKey(c.id)) full++;
            }
        }
        Check(q.events.Any(e => e.type == "suit" && e.phase == "drip"), "spray on the front runs off");
        Check(full == 0, $"nobody who is on their feet fills up from the front ({full})");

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
