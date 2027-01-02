// The harder car crashes (Rules/Sim/Smash.cs): the scenes of Core/StagedCrashes.cs, with the real town, cars and people.
// dotnet run -c Release -- crash [wall|tbone|row|ambulance|kinds|all] [off|on|both] [shots=<folder>] [at=2.1,2.3,3] [chaos]
// cam=x,y,z,x,y,z,fov looks from there to there instead.
// With `sound=<folder with sfx/index.json and its .ogg>` instead: single crashes and a row of them as .wav there, how loud they are, and with
// the switch off.
// With `shots` it draws what stands in the scene at those moments (Orbit.cs), without Unity.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.GameSound;
using PaidLeave.People;
using PaidLeave.Sim;
using F = PaidLeave.Front;

static partial class Program
{
    /// A shift in which the patrol car rams whatever drives about, for two and a half minutes, and then a minute of peace: do the cars of the
    /// town drive on, and does the same seed give the same town? Rules only. (Scene name `town`.)
    static int Town(string content, int? only)
    {
        var book = PaidLeave.Replay.CallBook.Read(Directory.GetFiles($"{content}/levels", "*.json").OrderBy(f => f, StringComparer.Ordinal).Select(File.ReadAllText), Calls2(content), Array.Empty<string>());
        (string say, double went, int shunts, string end) Go(int seed, bool on, bool joins = false)
        {
            var shift = ShiftRules.CreateShift(book.Level("neighborhood"), new ShiftOpts { seed = seed, incidents = new List<IIncident> { book.Incident(Staged.Call) }, freeRoam = true });
            var w = shift.patrol;
            var mine = w.cars[0];
            (mine.seats[0], w.officer.seated) = (0, true);
            var rng = new Random(seed);
            var went = new Dictionary<string, double>();
            int shunts = 0, crashes = 0, thrown = 0, seen = 0;
            Vehicle aim = null;
            for (var n = 0; n < 210 * 30; n++)
            {
                // A friend joins in the middle of a crash: they get the shift as text, and from there on their own copy has to go the same way.
                if (joins && n > 600 && w.cars.Exists(c => c.shunt is { } s && s.still == null))
                {
                    joins = false;
                    shift = ShiftSnapshotRules.RestoreShift(shift.level, shift.opts.incidents, Json.Read<ShiftSnapshot>(Json.Write(ShiftSnapshotRules.ShiftSnapshot(shift))));
                    (w, aim) = (shift.patrol, aim == null ? null : shift.patrol.cars.Find(c => c.id == aim.id));
                    mine = w.cars[0];
                }
                var ram = n < 150 * 30;
                if (ram && n % 240 == 0)
                {
                    // Behind, beside or in front of one that drives, pointed at it.
                    var there = w.cars.FindAll(c => c.ai != null && c.ambulance != true);
                    aim = there.Count > 0 ? there[rng.Next(there.Count)] : null;
                    for (var k = 0; aim != null && k < 24; k++)
                    {
                        var a = rng.NextDouble() * 6.283;
                        mine.pos = new Vec3 { x = aim.pos.x - Math.Sin(a) * 16, y = 0, z = aim.pos.z - Math.Cos(a) * 16 };
                        (mine.yaw, mine.speed, mine.drift, mine.shunt) = (a, 0, null, null);
                        if (!VehicleRules.CarBlocked(w, mine)) break;
                    }
                    mine.speed = 17;
                }
                var to = aim == null ? 0 : Math.Atan2(aim.pos.x - mine.pos.x, aim.pos.z - mine.pos.z);
                if (ram && aim != null && mine.speed > 10) mine.yaw = to;
                var was = w.cars.ToDictionary(c => c.id, c => (c.pos.x, c.pos.z));
                var held = w.cars.Count(c => c.shunt != null);
                ShiftRules.StepShift(shift, new List<PlayerInput> { new PlayerInput { yaw = mine.yaw, move = new XZ { x = 0, z = ram ? 1 : 0 } } });
                shunts += Math.Max(0, w.cars.Count(c => c.shunt != null) - held);
                for (; seen < w.events.Count; seen++) { if (w.events[seen].type == "carCrash") crashes++; if (w.events[seen].type == "carHit") thrown++; }
                if (!ram) foreach (var c in w.cars) if (c.ai != null && was.TryGetValue(c.id, out var p)) went[c.id] = went.GetValueOrDefault(c.id) + Math.Min(2, Math.Sqrt((c.pos.x - p.x) * (c.pos.x - p.x) + (c.pos.z - p.z) * (c.pos.z - p.z)));
            }
            var stuck = went.Count(p => p.Value < 20);
            return ($"{crashes} crashes, {shunts} shoved, {thrown} people hit; in the last minute {went.Count} cars drove {(went.Count == 0 ? 0 : went.Values.Average()):0} m each, {stuck} under 20 m", went.Count == 0 ? 0 : went.Values.Average(), shunts, string.Join(" ", w.cars.Select(c => $"{c.pos.x:R},{c.pos.z:R},{c.yaw:R}")));
        }
        var bad = 0;
        foreach (var seed in only is { } one ? new[] { one } : new[] { 3, 8, 21 })
        {
            Smash.On = false;
            var off = Go(seed, false);
            Smash.On = true;
            var on = Go(seed, true);
            var again = Go(seed, true, true);
            Smash.On = false;
            Console.WriteLine($"town {seed}, as it is: {off.say}\ntown {seed}, crumple:  {on.say}");
            if (on.end != again.end) { bad++; Console.WriteLine("BAD: not the same for a friend who joined in a crash"); }
            if (on.shunts == 0 || on.went < off.went * 0.6) { bad++; Console.WriteLine("BAD: nobody was shoved, or the town came to a stop"); }
        }
        return bad;
    }
    static string Arg0(string[] args, string name) => args.FirstOrDefault(a => a.StartsWith(name + "="))?.Substring(name.Length + 1);
    static IEnumerable<string> Calls2(string content) => new[] { File.ReadAllText($"{content}/incidents/{Staged.Call}.json") };

    static int Crash(string content, string[] args)
    {
        if (args.Contains("town")) return Town(content, Arg0(args, "seed") is { } s0 ? int.Parse(s0) : (int?)null);
        string Arg(string name) => args.FirstOrDefault(a => a.StartsWith(name + "="))?.Substring(name.Length + 1);
        var names = StagedCrashes.Names.Where(n => args.Contains(n)).ToArray();
        if (names.Length == 0) names = StagedCrashes.Names;
        if (Arg("sound") is { } sounds) return CrashSounds(sounds);
        if (!PhysX()) { Console.WriteLine("PhysX is not built yet: sh tools/unity/physx/build.sh"); return 1; }
        var shots = Arg("shots");
        var at = (Arg("at") ?? "3,8").Split(',').Select(s => double.Parse(s, CultureInfo.InvariantCulture)).ToArray();
        var until = Arg("until") is { } u ? double.Parse(u, CultureInfo.InvariantCulture) : shots != null ? at.Max() + 0.1 : 9;
        if (shots != null) Directory.CreateDirectory(shots);
        PaidLeave.People.Poser.On = true;
        var bad = 0;
        foreach (var name in names)
        foreach (var on in args.Contains("on") ? new[] { true } : args.Contains("off") ? new[] { false } : new[] { false, true })
        {
            Smash.On = on;
            Mayhem.On = args.Contains("chaos") && on;
            answers.Clear();
            var sound = new Engine(new Quiet(), new Random(1).NextDouble, new Desk.Numbers(1, 0));
            var clock = 0.0;
            var deps = new PlayDeps
            {
                renderer = Make<IPlayRenderer>("renderer"), settings = new F.Settings(), hints = new Learned(), sound = sound,
                random = new Random(2).NextDouble, now = () => clock, show = (o, t, anew) => { },
            };
            Play play = null;
            var flecks = new PaidLeave.Flecks();
            var billows = new PaidLeave.Billows(flecks);
            var effects = new EffectsLent(flecks, billows);
            effects.Install();
            // People fall as in Unity, and how deep they get into cars and each other is measured.
            var real = new Measured(new LimpPhysics(new PaidLeave.Limp { wild = Mayhem.On }));
            var falls = effects.Lent.falls = new Ragdolls(() => play?.World, real, true);
            var sunk = new Sunk(real);
            var looked = 0;
            PaidLeave.Town.Loose.level = id => SharedLevel.LoadLevel(Json.Read(File.ReadAllText(Path.Combine(content, "levels", id + ".json"))));
            var fresh = PaidLeave.Replay.CallBook.Read(Directory.GetFiles($"{content}/levels", "*.json").OrderBy(f => f, StringComparer.Ordinal).Select(File.ReadAllText), new[] { File.ReadAllText($"{content}/incidents/{Staged.Call}.json") }, Array.Empty<string>());
            var call = fresh.Incident(Staged.Call);
            var views = new PaidLeave.Core.Views(fresh.Level(call.level), 8, new PeopleMaker(), sound.Mouths, () => play?.World, effects.Lent);
            var gore = new PaidLeave.People.Gore(views.scene, () => 1, () => views.level.root, () => views.camera.GetWorldPosition(new PaidLeave.Three.Vector3()), () => effects.Solids, flecks);
            PlayLinks.Connect(deps, views, new PaidLeave.Views.ChestRig(views.camera), gore, new PaidLeave.Views.TaserWires(views.scene), new PaidLeave.Views.SprayMist(views.scene, views.camera, effects.Mist), deps.renderer);
            play = new Play(deps);
            var w = WorldRules.CreateWorld(fresh.Level(call.level), call, new WorldOpts { seed = 12, driverMode = "random", twists = "none", time = "day" });
            play.Start(w);
            StagedCrashes.Begin(play, name);
            if (Arg("cam") is { } cam)
            {
                var n = cam.Split(',').Select(v => double.Parse(v, CultureInfo.InvariantCulture)).ToArray();
                play.Outside = _ => (new Vec3 { x = n[0], y = n[1], z = n[2] }, new Vec3 { x = n[3], y = n[4], z = n[5] }, n[6]);
            }
            var seen = 0;
            var next = 0;
            var sparks = 0;
            var lumps = 0;
            var slowest = 0.0;
            var inside = 0.0;
            string moving = null;
            const double RESTS = 6;
            var tick = w.tick;
            var watch = new System.Diagnostics.Stopwatch();
            for (var n = 0; n < until * 60; n++)
            {
                clock += 1000 / 60.0;
                sound.Tick(clock);
                watch.Restart();
                play.Frame(1 / 60.0);
                if (n > 30) slowest = Math.Max(slowest, watch.Elapsed.TotalMilliseconds);
                sound.Settle();
                if (w.frames.Count > looked) { looked = w.frames.Count; sunk.Look(w, falls); }
                // Nobody who is on their feet stands in a car.
                if (w.tick != tick)
                {
                    tick = w.tick;
                    foreach (var p in CarHit.OnFoot(w))
                    foreach (var c in w.cars)
                    {
                        var deep = CarHit.CAR_HIT.person - OffCar(c, p.pos);
                        inside = Math.Max(inside, deep);
                        if (deep > 0.1 || args.Contains("near") && OffCar(c, p.pos) < 2) Console.WriteLine($"    {w.t:0.00} {p.id} {(deep > 0.1 ? "is in" : "is by")} {c.id}: {OffCar(c, p.pos):0.00} m off it, at {p.pos.x:0.0},{p.pos.z:0.0}, {(CarHit.Reeling(w, p.id) ? "reeling" : "")} the car {(c.shunt != null ? "shoved" : "")} {c.speed:0.0} m/s");
                    }
                }
                // What came off a car lies still in the end.
                foreach (var loose in views.Restless)
                {
                    if (w.t > RESTS) moving = $"{w.t:0.0} {loose}";
                    if (args.Contains("loose") && n % 15 == 0) Console.WriteLine($"    {w.t:0.00} {loose}");
                }
                (sparks, lumps) = (Math.Max(sparks, flecks.Glowing), Math.Max(lumps, flecks.Count));
                for (; seen < w.events.Count; seen++)
                {
                    var e = w.events[seen];
                    if (e.type == "carCrash") Console.WriteLine($"    {e.t:0.00} {e.car} crashes at {e.speed:0.0} m/s, {e.at.x:0.0},{e.at.z:0.0}");
                    if (e.type == "carHit") Console.WriteLine($"    {e.t:0.00} {e.by} {e.kind} {e.who}");
                }
                if (args.Contains("path") && n % 15 == 0 && w.cars.Find(c => c.id == "staged") is { } s) Console.WriteLine($"    {w.t:0.00} at {s.pos.x:0.0},{s.pos.z:0.0} going {s.speed:0.0}");
                if (shots == null || next >= at.Length || w.t < at[next]) continue;
                Orbit.Take(views.scene, views.camera, $"{shots}/{name}-{(on ? "on" : "off")}-{next:00}", flecks, billows);
                next++;
            }
            if (on)
            {
                var deep = sunk.Bad(false);
                Console.WriteLine($"{(deep ? "BAD " : "ok  ")}{name}, limp bodies: {sunk.Said()}");
                if (deep) bad++;
            }
            if (inside > 0.1) { bad++; Console.WriteLine($"BAD  {name}: somebody on their feet is {inside:0.00} m in a car"); }
            if (moving != null) { bad++; Console.WriteLine($"BAD  {name}: still not at rest at {moving}"); }
            var mine = w.cars.Where(c => c.dents != null).ToList();
            Console.WriteLine($"{name}, {(on ? "crumple" : "as it is")}: slowest picture {slowest:0.0} ms; {string.Join("; ", mine.Select(c => $"{c.id} at {c.pos.x:0.0},{c.pos.z:0.0} turned {c.yaw * 57.3:0} going {c.speed:0.0}, dents {string.Join(" ", c.dents.Select(d => $"{d.x:0.0}/{d.z:0.0}/{d.deep:0.00}"))}"))}");
            if (views.Crashes is { } fx)
            {
                // Hard hits leave broken windows, and a deep one in front steams to the end.
                var boils = mine.Any(c => c.dents.Any(d => d.z >= (c.half?.z ?? 2.4) - 0.05 && d.deep > 0.52));
                var fine = fx.Bursts > 0 && sparks > 0 && fx.Panes > 0 && (fx.Puffed > 0 || !boils);
                Console.WriteLine($"{(fine ? "ok  " : "BAD ")}{name}: {fx.Bursts} bursts, at most {sparks} sparks at once, {fx.Scrapes} scrapes, {fx.Panes} windows broken, {fx.Puffed} puffs of steam, {lumps} bits lie about");
                if (!fine) bad++;
                // The same frames again, as the film shows them: from the start, the same things happen.
                var (bursts, panes) = (fx.Bursts, fx.Panes);
                foreach (var f in w.frames) views.ApplyFrame(f);
                var alike = fx.Bursts == bursts * 2 && fx.Panes == panes * 2;
                Console.WriteLine($"{(alike ? "ok  " : "BAD ")}{name} in the film: {fx.Bursts - bursts} bursts, {fx.Panes - panes} windows broken");
                if (!alike) bad++;
            }
            else if (on) { bad++; Console.WriteLine("BAD  nothing flies"); }
            if (mine.Count == 0 || w.cars.Any(c => double.IsNaN(c.pos.x) || c.ai == null && Math.Abs(c.speed) > 0.5 && until > 8)) { bad++; Console.WriteLine("BAD"); }
        }
        (Smash.On, Mayhem.On) = (false, false);
        return bad;
    }

    /// How far somebody stands from a car's side (m), 0 inside it.
    static double OffCar(Vehicle car, Vec3 at)
    {
        var half = car.half ?? VehicleRules.CAR_HALF;
        double s = Math.Sin(car.yaw), c = Math.Cos(car.yaw), dx = at.x - car.pos.x, dz = at.z - car.pos.z;
        double x = Math.Max(0, Math.Abs(dx * c - dz * s) - half.x), z = Math.Max(0, Math.Abs(dx * s + dz * c) - half.z);
        return Math.Sqrt(x * x + z * z);
    }

    static int CrashSounds(string folder)
    {
        var was = new Dictionary<string, double>();
        var bad = 0;
        foreach (var on in new[] { false, true })
        foreach (var (name, hits) in new (string, (double at, double speed)[])[]
        {
            ("7", new[] { (0.1, 7.0) }), ("12", new[] { (0.1, 12.0) }), ("18", new[] { (0.1, 18.0) }), ("row", new[] { (0.1, 16.1), (0.16, 14.4), (0.26, 7.4) }),
            ("pile", Enumerable.Range(0, 10).Select(i => (0.1 + i * 0.05, 15.0)).ToArray()),
        })
        {
            Smash.On = on;
            var card = new PaidLeave.SoundCard(folder, 48000, null) { Patient = true };
            var live = new LiveSounds(card, () => new F.Settings(), () => null, () => null, new Random(1).NextDouble);
            live.Engine.Sfx.Begin(card.Now());
            var heard = new List<float>();
            var part = new float[1600];
            var next = 0;
            // (A moment first for the recordings to be read.)
            for (var n = -60; n < 60 * 5; n++)
            {
                live.Begin((n + 60) * 1000 / 60.0);
                if (n < 0) System.Threading.Thread.Sleep(5);
                for (; next < hits.Length && n / 60.0 >= hits[next].at; next++) live.Engine.Sfx.CarCrash(new PaidLeave.GameSound.V3(0, 0.8, -6), hits[next].speed);
                live.End();
                card.Mixer.Fill(part, 2);
                if (n >= 0) heard.AddRange(part);
            }
            var peak = heard.Max(Math.Abs);
            // The loudest 0.4 s, and the whole.
            double Loud(int from, int many) => Math.Sqrt(heard.Skip(from).Take(many).Sum(v => (double)v * v) / many);
            var most = Enumerable.Range(0, 20).Max(i => Loud(i * 9600, 38400));
            double Db(double v) => 20 * Math.Log10(Math.Max(1e-6, v));
            var key = $"{name}{(on ? "-on" : "-off")}";
            if (!on) was[name] = Db(most);
            var fine = !on || Db(most) - was[name] is > 5 and < 18 && peak < 1;
            if (!fine) bad++;
            Console.WriteLine($"{(fine ? "ok  " : "BAD ")}{key,-9} peak {Db(peak):0.0} dB, loudest 0.4 s {Db(most):0.0} dB, all 5 s {Db(Loud(0, heard.Count)):0.0} dB{(on ? $", {Db(most) - was[name]:+0.0;-0.0} dB" : "")}");
            using var to = new BinaryWriter(File.Create($"{folder}/crash-{key}.wav"));
            var bytes = heard.Count * 2;
            to.Write("RIFF".ToCharArray()); to.Write(36 + bytes); to.Write("WAVEfmt ".ToCharArray()); to.Write(16); to.Write((short)1); to.Write((short)2);
            to.Write(48000); to.Write(192000); to.Write((short)4); to.Write((short)16); to.Write("data".ToCharArray()); to.Write(bytes);
            foreach (var v in heard) to.Write((short)(Math.Clamp(v, -1, 1) * 32767));
        }
        Smash.On = false;
        return bad;
    }
}
