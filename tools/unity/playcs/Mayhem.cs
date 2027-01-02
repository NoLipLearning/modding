// The wilder falls and crashes (Rules/Sim/Mayhem.cs): the scenes of Core/Staged.cs with the switch off and on, with the real town and people.
// dotnet run -c Release -- chaos [skittles|sidewalk|chairs|tumbles:1]
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.GameSound;
using PaidLeave.People;
using PaidLeave.Sim;
using F = PaidLeave.Front;

static partial class Program
{
    static readonly Dictionary<string, string> before = new();

    const string MENUS = "route9";

    /// What was knocked away is in nobody's way, somebody who joins has it too, and the picture was told of each.
    static IEnumerable<string> Knocked(World w, Measured real, Level level, IIncident call, bool on, string name)
    {
        var boxes = SharedInterior.LevelGeometry(w.level).colliders;
        foreach (var t in real.things)
            if (t[7] == 18 && !boxes.Exists(b => Math.Abs(b.center.x - t[0]) < 0.1 && Math.Abs(b.center.z - t[2]) < 0.1)) yield return $"a table nobody can see, at {t[0]:0.0},{t[2]:0.0}";
        if (!on) { if (w.knocked != null) yield return "things were knocked away with the switch off"; yield break; }
        if (name is not ("skittles" or "cuffs" or "tasers") && !name.Contains(':') && !(w.knocked?.Count >= 2)) { yield return "nothing was knocked away"; yield break; }
        if (w.knocked == null) yield break;
        var g = SharedInterior.LevelGeometry(w.level);
        bool Blocks(World x, double i)
        {
            var b = g.colliders[(int)i];
            var now = StopCar.GeometryNow(x);
            return now.solids.Count != g.solids.Count || now.colliders.Count != g.colliders.Count
                || now.solids.Exists(s => s.minX < b.center.x && s.maxX > b.center.x && s.minZ < b.center.z && s.maxZ > b.center.z && s.maxX - s.minX < 3);
        }
        var late = SnapshotRules.Restore(level, call, SnapshotRules.Snapshot(w));
        foreach (var i in w.knocked)
        {
            if (Blocks(w, i)) yield return $"box {i} is knocked away and still in the way";
            if (Blocks(late, i)) yield return $"box {i} is in the way of somebody who joined later";
        }
        if (w.knocked.Distinct().Count() != w.knocked.Count) yield return "something was knocked away twice";
        var told = real.kicked.Distinct().Count();
        if (told < w.knocked.Count) yield return $"{w.knocked.Count} things knocked away, the picture was told of {told}";
    }

    /// So many runs of people thrown at chairs and tables. SEATS=<n> for more: each has others, from other sides.
    static readonly int SEATS = int.TryParse(Environment.GetEnvironmentVariable("SEATS"), out var n) ? n : 3;

    static readonly double SLOW = double.TryParse(Environment.GetEnvironmentVariable("SLOW"), out var ms) ? ms : 0;

    static int Chaos(PaidLeave.Replay.CallBook book, string content, string only)
    {
        if (!PhysX()) { Console.WriteLine("PhysX is not built yet: sh tools/unity/physx/build.sh"); return 1; }
        Poser.On = true;
        var bad = 0;
        foreach (var name in Staged.Names.Concat(Enumerable.Range(1, 4).Select(i => "tumbles:" + i)).Concat(Enumerable.Range(1, SEATS).Select(i => "seats:" + i)).Concat(Enumerable.Range(1, SEATS).SelectMany(i => new[] { "shots:" + i, "tases:" + i })).Concat(new[] { "panes:1", "panes:2", "doors:1", "doors:2" }))
        foreach (var on in name.Contains(':') ? new[] { true } : name == "chairs" ? new[] { false, true, true } : new[] { false, true })
        {
            if (only != null && only != name && only != name.Split(':')[0]) continue;
            if (!on && Environment.GetEnvironmentVariable("ONLY") == "on") continue;
            Mayhem.On = on;
            Scuffle.On = on && name == "cuffs";
            // CRUMPLE=1: with the harder car crashes, as in the game.
            Smash.On = Environment.GetEnvironmentVariable("CRUMPLE") == "1";
            answers.Clear();
            Play play = null;
            // WAV=<folder with sfx/*.ogg>: what is heard goes into <scene>-on.raw there (48 kHz, stereo, 32-bit floats).
            var wav = Environment.GetEnvironmentVariable("WAV");
            var card = wav == null ? null : new PaidLeave.SoundCard(wav, 48000, null) { Patient = true };
            var live = card == null ? null : new LiveSounds(card, () => new F.Settings(), () => play?.World, () => null, new Random(1).NextDouble);
            live?.Engine.Sfx.Begin(card.Now());
            var heard = new List<float>();
            var part = new float[1600];
            var sound = live?.Engine ?? new Engine(new Quiet(), new Random(1).NextDouble, new Desk.Numbers(1, 0));
            var clock = 0.0;
            var deps = new PlayDeps
            {
                renderer = Make<IPlayRenderer>("renderer"), settings = new F.Settings(), hints = new Learned(), sound = sound,
                random = new Random(2).NextDouble, now = () => clock, show = (o, t, anew) => { },
            };
            var flecks = new PaidLeave.Flecks();
            var effects = new EffectsLent(flecks, new PaidLeave.Billows(flecks));
            effects.Install();
            var limp = new LimpPhysics(new PaidLeave.Limp { wild = Mayhem.On });
            var real = new Measured(limp);
            var falls = effects.Lent.falls = new Ragdolls(() => play?.World, real, true);
            var sunk = new Sunk(real);
            var rules = new Sunk(real);
            var ticks = 0;
            var arms = new OwnArms();
            PaidLeave.Town.Loose.level = id => SharedLevel.LoadLevel(Json.Read(File.ReadAllText(System.IO.Path.Combine(content, "levels", id + ".json"))));
            // Everything about the level afresh: what gives way is worked out once for each.
            var fresh = PaidLeave.Replay.CallBook.Read(Directory.GetFiles($"{content}/levels", "*.json").OrderBy(f => f, StringComparer.Ordinal).Select(File.ReadAllText), new[] { Staged.Call, "ride-along" }.Select(x => File.ReadAllText($"{content}/incidents/{x}.json")).ToArray(), Array.Empty<string>());
            var call = fresh.Incident(Staged.Call);
            // As in the game: first the street behind the menus, then the place of the call.
            var views = new PaidLeave.Core.Views(fresh.Level(MENUS), 8, new PeopleMaker(), sound.Mouths, () => play?.World, effects.Lent);
            views.SetLevel(fresh.Level(call.level));
            var gore = new Gore(views.scene, () => 1, () => views.level.root, () => views.camera.GetWorldPosition(new PaidLeave.Three.Vector3()), () => effects.Solids, flecks);
            PlayLinks.Connect(deps, views, new PaidLeave.Views.ChestRig(views.camera), gore, new PaidLeave.Views.TaserWires(views.scene), new PaidLeave.Views.SprayMist(views.scene, views.camera, effects.Mist), deps.renderer);
            HoldsLink.Install(() => play?.World);
            play = new Play(deps);
            var w = WorldRules.CreateWorld(fresh.Level(call.level), call, new WorldOpts { seed = 12, driverMode = "random", twists = "none", handsOn = true, time = "day" });
            play.Start(w);
            // FRONT=1: the chairs from straight ahead.
            Staged.Begin(play, name == "chairs" && Environment.GetEnvironmentVariable("FRONT") != null ? "chairs:front" : name);
            var high = new Dictionary<string, double>();
            var far = new Dictionary<string, double>();
            var from = new Dictionary<string, (double, double)>();
            var seen = 0;
            var chairs = new HashSet<double>();
            for (var n = 0; n < 60 * 10; n++)
            {
                clock += 1000 / 60.0;
                if (live != null) live.Begin(clock); else sound.Tick(clock);
                var began = System.Diagnostics.Stopwatch.GetTimestamp();
                play.Frame(1 / 60.0);
                // SLOW=<ms>: every picture that took longer, and what the heap did.
                if (SLOW > 0 && System.Diagnostics.Stopwatch.GetElapsedTime(began).TotalMilliseconds is var took && took > SLOW) Console.WriteLine($"    SLOW {n / 60.0:0.00} s: {took:0} ms, {GC.CollectionCount(0)} small and {GC.CollectionCount(2)} full clean-ups so far");
                if (live == null) sound.Settle();
                else { live.End(); card.Mixer.Fill(part, 2); heard.AddRange(part); }
                // SHOTS=<folder>, and TIMES=2,2.1,2.2 to choose: what the film's camera sees, for shots.mjs to draw.
                if (on && Environment.GetEnvironmentVariable("SHOTS") is { } shots && Array.Exists((Environment.GetEnvironmentVariable("TIMES") ?? "2,2.5,3,3.5,4,4.5,5,6").Split(','), x => (int)Math.Round(double.Parse(x, System.Globalization.CultureInfo.InvariantCulture) * 60) == n))
                {
                    // WATCH=<id>[@degrees]: from 2.5 m away, at that many degrees round them, while they lie and get up.
                    if (Environment.GetEnvironmentVariable("WATCH")?.Split('@') is { } watch && w.bodies?[watch[0]]?.rd.pos is { } lies)
                    {
                        var there = new Vec3 { x = lies[6], y = lies[7] - 0.2, z = lies[8] };
                        var turned = double.Parse(watch.ElementAtOrDefault(1) ?? "0") * Math.PI / 180;
                        var eye = new PaidLeave.Three.Object3D();
                        eye.position.Set(there.x + Math.Sin(turned) * 2, there.y + 1.6, there.z + Math.Cos(turned) * 2);
                        // A camera looks the other way from everything else.
                        eye.LookAt(new PaidLeave.Three.Vector3(there.x + Math.Sin(turned) * 4, there.y + 2.8, there.z + Math.Cos(turned) * 4));
                        Shots.Write(System.IO.Path.Combine(shots, $"{name}-{n / 60.0:00.00}.tri"), views.scene, eye, 50, new(there.x, 0, there.z), 6);
                    }
                    else
                        Shots.Write(System.IO.Path.Combine(shots, $"{name}-{n / 60.0:00.00}.tri"), views.scene, views.camera, views.camera.fov, name == "chairs" ? new(-22.4, 0, -19.5) : name == "cuffs" ? views.camera.GetWorldPosition(new()) : name is "skittles" or "tasers" ? new(0, 0, 27) : name.Contains(':') ? views.camera.GetWorldPosition(new()) : new(-76, 0, -75), name == "chairs" ? 4 : 15);
                }
                if (w.frames.Count > ticks) { ticks = w.frames.Count; sunk.Look(w, falls); rules.Look(w, null); }
                var drawn = (List<PaidLeave.People.IPerson>)views.GetType().GetField("walkers", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance).GetValue(views);
                for (var i = 0; i < drawn.Count; i++) arms.Look(w, "walker:" + i, drawn[i]);
                for (; seen < w.events.Count; seen++)
                {
                    var e = w.events[seen];
                    if (e.type == "carHit") Console.WriteLine($"    {e.t:0.00} {e.by} {e.kind} {e.who} {(e.at is { } p ? $"{p.x:0.0},{p.z:0.0}" : "")}");
                    if (e.type is "coneHit" or "messHit" or "carCrash") Console.WriteLine($"    {e.t:0.00} {e.type} {(e.pos is Vec3 p ? $"{p.x:0.0},{p.z:0.0}" : "")}");
                }
                foreach (var (id, b) in (w.bodies ?? new Table<Fallen>()).Entries())
                {
                    var o = (int)RagdollBody.P.pelvis * 3;
                    if (!from.ContainsKey(id)) from[id] = (b.rd.pos[o], b.rd.pos[o + 2]);
                    high[id] = Math.Max(high.GetValueOrDefault(id), b.rd.pos[o + 1]);
                    // The row of chairs by the wall: which of them a flying body went into.
                    if (name == "chairs")
                        for (var j = 0; j < (int)b.rd.pos.Length / 3; j++)
                            foreach (var c in new[] { -24, -23.35, -22.7, -22.05, -21.4, -20.75 })
                                if (V8.Hypot(b.rd.pos[j * 3] - c, b.rd.pos[j * 3 + 2] + 18.4) < 0.3 && b.rd.pos[j * 3 + 1] < 0.95) chairs.Add(c);
                    far[id] = V8.Hypot(b.rd.pos[o] - from[id].Item1, b.rd.pos[o + 2] - from[id].Item2);
                }
                if (w.cars.Count > 0 && n % 60 == 0 && n > 0) Console.Write($" car {w.cars.Last().pos.x:0.0},{w.cars.Last().pos.z:0.0} at {w.cars.Last().speed:0.0};");
            }
            if (live != null)
                File.WriteAllBytes(System.IO.Path.Combine(wav, $"{name}-{(on ? "on" : "off")}.raw"), heard.SelectMany(BitConverter.GetBytes).ToArray());
            Console.WriteLine();
            // Lying still on the ground (or, thrown at furniture, on a table or over a market stall of 1.1 m), or up again: nobody in the air.
            var floats = (w.bodies ?? new Table<Fallen>()).Entries().Where(x => x.Item2.rd.pos[(int)RagdollBody.P.pelvis * 3 + 1] > (name == "chairs" ? 0.8 : name.Contains(':') ? 1.35 : 0.45) && (x.Item2.rd.sleeping || name == "chairs")).Select(x => x.Item1).ToList();
            var wrong = floats.Count > 0 || (on ? far.Count < 2 && name != "sidewalk" || name == "sidewalk" && (w.toppled?.Count ?? 0) < 3 : w.toppled != null);
            // Shot again and again where he lies he slides; a shotgun used to throw him 2.5 m up, past the windows.
            if (on && name.StartsWith("shots:")) foreach (var h in high.Where(h => h.Value > 1.6)) { wrong = true; Console.WriteLine($"    {h.Key} flew {h.Value:0.0} m up"); }
            if (name == "chairs") { Console.WriteLine($"    chairs hit: {chairs.Count} of 6"); wrong |= on && chairs.Count < 2; }
            foreach (var why in Knocked(w, real, fresh.Level(call.level), call, on, name)) { wrong = true; Console.WriteLine("    " + why); }
            if (on)
            {
                // The same call once more: in co-op both players' copies must have knocked over the same things.
                var list = string.Join(" ", w.knocked ?? new());
                if (before.TryGetValue(name, out var was) && was != list) { wrong = true; Console.WriteLine($"    another run knocked over something else: {was} / {list}"); }
                before[name] = list;
            }
            // Five seconds after the last hit everybody is drawn where the rules have him, for rounds, cuffs and medics to find.
            var hit = w.events.FindLast(e => e.type == "carHit");
            var apart = sunk.Apart(w, falls);
            if (on && name == "chairs")
            {
                // The next call in the same town, with things of its own by the road: the chairs are still there to be landed on.
                var (chairs0, town, seeds) = (real.things.Count, fresh.Level(call.level), 0);
                foreach (var site in town.sites.FindAll(s => s.adds != null && s.kinds.Contains("roadside")))
                {
                    var w2 = WorldRules.CreateWorld(town, fresh.Incident("ride-along"), new WorldOpts { siteDef = site, seed = 30 + seeds++, driverMode = "random", twists = "none", time = "day" });
                    views.SetLevel(w2.level);
                    play.Start(w2);
                    for (var n = 0; n < 6; n++) { clock += 1000 / 60.0; sound.Tick(clock); play.Frame(1 / 60.0); sound.Settle(); }
                    if (site.adds.colliders?.Find(c => !real.room.Exists(r => Math.Abs(r.at.X - c.center.x) < 1 && Math.Abs(r.at.Z - c.center.z) < 1) && !real.cars.Chunk(5).Any(r => r.Length == 5 && Math.Abs(r[1] - c.center.x) < 1 && Math.Abs(r[3] - c.center.z) < 1)) is { } air) { wrong = true; Console.WriteLine($"    the next call, at {site.id}: one falls right through its {air.tag} at {air.center.x:0.0},{air.center.z:0.0}"); }
                    if (real.things.Count < chairs0) { wrong = true; Console.WriteLine($"    the next call, at {site.id}, has {real.things.Count} things to knock over, not {chairs0}"); }
                }
            }
            // (Shot again where they lie until the seventh second: some are still on their way.)
            if (hit != null && !name.StartsWith("shots:") && w.t > hit.t + 5 && apart.Count > 0) { wrong = true; Console.WriteLine("    drawn elsewhere than the rules have them: " + string.Join(", ", apart)); }
            if (on && sunk.Bad(name.Contains(':'))) wrong = true;
            // One step of the falls that takes this long is a hitch everybody feels (a search for a chair's way out took 530).
            if (on && System.Text.RegularExpressions.Regex.Match(limp.Told, @"a picture, worst ([\d.]+)") is { Success: true } slow && double.Parse(slow.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture) > 250) wrong = true;
            // Nearly on hands and knees, and a hand still on his own back: a slow swing round may show for a moment (without `ArmsRound` it is 200 to 440).
            if (Mayhem.Apart && arms.Late > 45) { wrong = true; Console.WriteLine($"    people who are nearly up have a hand on their own back in {arms.Late} pictures"); }
            Console.WriteLine("    how deep: " + sunk.Said());
            Console.WriteLine("    the rules' own bodies: " + rules.Said());
            Console.WriteLine("    own arms: " + arms.Said());
            Console.WriteLine("    " + limp.Told);
            if (wrong) bad++;
            Console.WriteLine($"{(wrong ? "BAD " : "ok  ")}{name}, {(on ? "wild" : "as it is")}: {far.Count} people went down, highest {string.Join(" ", high.Select(h => $"{h.Key} {h.Value:0.0}/{far[h.Key]:0.0}"))} (m up/away); {w.toppled?.Count ?? 0} street things run over, {w.knocked?.Count ?? 0} knocked out of the way; Unity got {real.things.Count} things ({real.heavy} big), {real.thrown.Count} bodies, {real.woken} wakes, {real.shapes.Count} car shapes; floating: {string.Join(", ", floats)}");
        }
        Mayhem.On = Smash.On = false;
        return bad;
    }
}
