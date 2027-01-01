// The harder car crashes (Rules/Sim/Smash.cs): the scenes of Core/StagedCrashes.cs, with the real town, cars and people.
// dotnet run -c Release -- crash [wall|tbone|row|ambulance|kinds|all] [off|on|both] [shots=<folder>] [at=2.1,2.3,3] [chaos]
// cam=x,y,z,x,y,z,fov looks from there to there instead.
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
    static int Crash(string content, string[] args)
    {
        string Arg(string name) => args.FirstOrDefault(a => a.StartsWith(name + "="))?.Substring(name.Length + 1);
        var names = StagedCrashes.Names.Where(n => args.Contains(n)).ToArray();
        if (names.Length == 0) names = StagedCrashes.Names;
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
            var effects = new EffectsLent(flecks, new PaidLeave.Billows(flecks));
            effects.Install();
            effects.Lent.falls = new Ragdolls(() => play?.World, new Stiff(), true);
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
            var slowest = 0.0;
            var watch = new System.Diagnostics.Stopwatch();
            for (var n = 0; n < until * 60; n++)
            {
                clock += 1000 / 60.0;
                sound.Tick(clock);
                watch.Restart();
                play.Frame(1 / 60.0);
                if (n > 30) slowest = Math.Max(slowest, watch.Elapsed.TotalMilliseconds);
                sound.Settle();
                for (; seen < w.events.Count; seen++)
                {
                    var e = w.events[seen];
                    if (e.type == "carCrash") Console.WriteLine($"    {e.t:0.00} {e.car} crashes at {e.speed:0.0} m/s, {e.at.x:0.0},{e.at.z:0.0}");
                    if (e.type == "carHit") Console.WriteLine($"    {e.t:0.00} {e.by} {e.kind} {e.who}");
                }
                if (args.Contains("path") && n % 15 == 0 && w.cars.Find(c => c.id == "staged") is { } s) Console.WriteLine($"    {w.t:0.00} at {s.pos.x:0.0},{s.pos.z:0.0} going {s.speed:0.0}");
                if (shots == null || next >= at.Length || w.t < at[next]) continue;
                Orbit.Take(views.scene, views.camera, $"{shots}/{name}-{(on ? "on" : "off")}-{next:00}");
                next++;
            }
            var mine = w.cars.Where(c => c.dents != null).ToList();
            Console.WriteLine($"{name}, {(on ? "crumple" : "as it is")}: slowest picture {slowest:0.0} ms; {string.Join("; ", mine.Select(c => $"{c.id} at {c.pos.x:0.0},{c.pos.z:0.0} turned {c.yaw * 57.3:0} going {c.speed:0.0}, dents {string.Join(" ", c.dents.Select(d => $"{d.x:0.0}/{d.z:0.0}/{d.deep:0.00}"))}"))}");
            if (mine.Count == 0 || w.cars.Any(c => double.IsNaN(c.pos.x) || c.ai == null && Math.Abs(c.speed) > 0.5 && until > 8)) { bad++; Console.WriteLine("BAD"); }
        }
        (Smash.On, Mayhem.On) = (false, false);
        return bad;
    }
}
