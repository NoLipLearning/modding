// The fight over the handcuffs (Rules/Sim/Scuffle.cs), by the rules alone and as it is drawn.
// SHOTS=<folder> TIMES=0.5,1 (seconds after it starts): what the officer sees, for shots.mjs to draw.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.Sim;
using PaidLeave.GameSound;
using PaidLeave.Three;
using F = PaidLeave.Front;

static partial class Program
{
    static int Scuffles(PaidLeave.Replay.CallBook book, string content)
    {
        // As the game is: the wilder falls only with CHAOS=1.
        Mayhem.On = Environment.GetEnvironmentVariable("CHAOS") == "1";
        Smash.On = Scuffle.On = true;
        PaidLeave.People.Poser.On = true;
        var bad = 0;
        void Say(bool ok, string what) { if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "BAD ") + what); }

        // An incident video jumps back by minutes while he lies there: his shins must still be somewhere.
        {
            var (feet, sane) = (new PaidLeave.People.Steps(), true);
            foreach (var dt in new[] { 0.033, -92.2, 0.033, 300, 0, -0.5, 0.033 })
                foreach (var (high, pitch) in new[] { (0.05, 1.5), (0.4, 0.0) })
                {
                    var bend = feet.Through(0, high, pitch, dt);
                    sane &= bend >= 0 && bend <= 0.9;
                }
            Say(sane, "the knees stay whole when a video jumps to another moment");
        }

        // 1. The rules: who taps wins, who only holds the key loses, and a world put back half way goes on the same.
        var call = book.Incident("traffic-stop");
        World Made(int seed, string mode) => WorldRules.CreateWorld(book.Level(call.level), call, new WorldOpts { seed = seed, driverMode = mode, twists = "none", handsOn = true, time = "day" });
        void Stand(World w, string way)
        {
            var (o, d) = (w.officer, w.driver);
            o.pos = new Vec3 { x = 4.5, y = SharedTerrain.HeightAt(w.level, 4.5, -6), z = -6 };
            d.pos = new Vec3 { x = 4.5, y = o.pos.y, z = -6.9 };
            (d.compliance, d.stayKneel, d.handsBehind, d.state, d.t) = (95, way == "kneeling", true, way, 0);
            (d.ragdoll, d.ragdolled) = (null, false);
        }
        PlayerInput Keys(World w, double perSecond, bool slam)
        {
            var g = w.scuffle;
            var on = g == null ? w.t > 1 : (int)(w.t * perSecond * 2) % 2 == 0 && perSecond > 0;
            return new PlayerInput { move = new XZ { x = 0, z = 0 }, yaw = 0, pitch = -0.3, interact = on, shove = slam && g != null && g.bar >= Scuffle.SLAM };
        }
        static string Where(World x) => $"{x.driver.state} {x.driver.pos.x} {x.driver.pos.z} {x.driver.yaw} {x.officer.pos.x} {x.officer.pos.z} {x.officer.cuffProg} {x.rng.State()}";
        var TELL = Environment.GetEnvironmentVariable("TELL") != null;
        foreach (var (name, rate, slam) in new[] { ("taps 5 times a second", 5.0, false), ("taps, then shoves", 5.0, true), ("taps twice a second", 2.0, false), ("lets go", 0.0, false) })
        {
            int fought = 0, won = 0, lost = 0, cuffed = 0, same = 0, hit = 0;
            double longest = 0, moved = 0;
            for (var seed = 1; seed <= 24; seed++)
            {
                var w = Made(seed, "fight");
                World twin = null;
                var told = false;
                double began = -1, over = -1;
                Vec3 from = null;
                for (var n = 0; n < 30 * 16 && w.driver.state != "cuffed"; n++)
                {
                    if (w.t < 1) Stand(w, seed % 2 == 0 ? "kneeling" : "hands_up");
                    var keys = Keys(w, rate, slam);
                    WorldRules.Step(w, keys);
                    if (twin != null) { WorldRules.Step(twin, keys); if (TELL && !told && Where(w) != Where(twin)) { told = true; Console.WriteLine($"{seed} at {w.t - began:0.00}: {Where(w)}\n   {Where(twin)}"); } }
                    // The first one only: whoever holds the key on goes straight for him again.
                    if (w.scuffle != null && over < 0)
                    {
                        if (began < 0) { began = w.t; from = new Vec3(w.driver.pos); fought++; }
                        if (twin == null && w.t - began > 0.5) twin = SnapshotRules.Restore(book.Level(call.level), call, SnapshotRules.Snapshot(w));
                        moved = Math.Max(moved, SharedMath.Dist2d(from, w.driver.pos));
                        longest = Math.Max(longest, w.t - began);
                    }
                    else if (began >= 0 && over < 0)
                    {
                        over = w.t;
                        if (w.events.Exists(e => e.type == "scuffle" && e.phase == "win")) won++;
                        if (w.events.Exists(e => e.type == "scuffle" && e.phase == "lose")) lost++;
                    }
                }
                if (w.driver.state == "cuffed") cuffed++;
                if (twin != null) { hit++; if (Where(w) == Where(twin)) same++; }
            }
            var fine = fought >= 12 && won + lost == fought && same == hit && longest < 10 && moved < 6 && (rate == 0 ? lost == fought : rate < 4 || won >= fought * 0.8);
            Say(fine, $"{name}: {fought} of 24 fight the cuffs, {won} go to the ground, {lost} get loose, {cuffed} end in cuffs; {longest:0.0} s at the longest, dragged {moved:0.0} m at most; {same} of {hit} the same from a copy taken half way");
        }
        {
            var calm = 0;
            for (var seed = 1; seed <= 24; seed++)
            {
                var w = Made(seed, "comply");
                for (var n = 0; n < 30 * 5; n++) { if (w.t < 1) Stand(w, "hands_up"); WorldRules.Step(w, Keys(w, 5, false)); if (w.scuffle != null) { calm++; break; } }
            }
            Say(calm <= 4, $"{calm} of 24 who gave up fight it after all (at most 4)");
            // Nobody says "Get off my neck" with nobody on him, in any call, and whoever stands says nothing about the ground.
            int calls = 0, kept = 0, wrong = 0;
            foreach (var file in Directory.GetFiles(System.IO.Path.Combine(content, "incidents"), "*.json"))
            {
                IIncident inc;
                try { inc = book.Incident(System.IO.Path.GetFileNameWithoutExtension(file)); } catch (Exception) { continue; }
                if (inc?.pain?["driver"]?["held"] is not { } held) continue;
                calls++;
                var left = DriverYelps.Fitting(held, false, true);
                kept += left.Count;
                if (left.Count == 0 || left.Exists(l => l.Contains("knee off") || l.Contains("neck") && l.Contains("Get off"))) wrong++;
            }
            Say(calls > 20 && wrong == 0, $"{calls} calls with words of their own for it: {kept} lines fit somebody who stands, {wrong} calls where one doesn't");
            // Dizzy after getting up, but not with a post or a wall in arm's reach: that looked like running at it.
            {
                var was = Smash.On;
                Smash.On = Environment.GetEnvironmentVariable("OLD_CRASHES") == null;
                var w = Made(1, "fight");
                var solids = StopCar.GeometryNow(w).solids;
                var (beside, room) = (0, 0);
                w.driver.state = "standing";
                foreach (var s in solids)
                    foreach (var far in new[] { 0.32, 0.6, 3.0 })
                    {
                        var (x, z) = (s.minX - far, (s.minZ + s.maxZ) / 2);
                        var gap = solids.Min(q => Math.Sqrt(Math.Pow(Math.Max(0, Math.Max(q.minX - x, x - q.maxX)), 2) + Math.Pow(Math.Max(0, Math.Max(q.minZ - z, z - q.maxZ)), 2)));
                        if (gap == 0 || gap > 0.7 && gap < 0.8) continue;
                        w.t += 1 / 30.0;
                        w.reels = null;
                        w.driver.pos = new Vec3 { x = x, y = SharedTerrain.HeightAt(w.level, x, z), z = z };
                        if (!Woozy.Woozy_(w, "suspect:0", true)) continue;
                        if (gap < 0.75) beside++; else room++;
                    }
                Say(beside == 0 && room > 20, $"dizzy after getting up: {beside} beside a post or a wall, {room} with room round them");
                Smash.On = was;
            }
            Scuffle.On = false;
            var off = 0;
            for (var seed = 1; seed <= 24; seed++)
            {
                var w = Made(seed, "fight");
                for (var n = 0; n < 30 * 5; n++) { if (w.t < 1) Stand(w, "hands_up"); WorldRules.Step(w, Keys(w, 5, false)); if (w.scuffle != null) { off++; break; } }
            }
            Say(off == 0, $"{off} fight it with --old-cuffs");
            Scuffle.On = true;
        }

        // 2. As it is drawn: nobody in the lens, his hands held, no jerks.
        foreach (var (way, rate) in new[] { ("hands_up", 5.0), ("kneeling", 5.0), ("hands_up", 0.0) })
        {
            answers.Clear();
            var host = new Quiet();
            var sound = new Engine(host, new Random(1).NextDouble, new Desk.Numbers(1, 0));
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
            PaidLeave.Town.Loose.level = id => SharedLevel.LoadLevel(Json.Read(File.ReadAllText(System.IO.Path.Combine(content, "levels", id + ".json"))));
            var views = new PaidLeave.Core.Views(book.Level("route9"), 8, new PaidLeave.People.PeopleMaker(), sound.Mouths, () => play?.World, effects.Lent);
            var gore = new PaidLeave.People.Gore(views.scene, () => 1, () => views.level.root, () => views.camera.GetWorldPosition(new Vector3()), () => effects.Solids, flecks);
            PlayLinks.Connect(deps, views, new PaidLeave.Views.ChestRig(views.camera), gore, new PaidLeave.Views.TaserWires(views.scene), new PaidLeave.Views.SprayMist(views.scene, views.camera, effects.Mist), deps.renderer);
            HoldsLink.Install(() => play?.World);
            play = new Play(deps);
            var w = WorldRules.CreateWorld(book.Level(call.level), call, new WorldOpts { seed = 3, driverMode = "fight", twists = "none", handsOn = true, time = "day" });
            play.Start(w);
            var d = w.driver;
            play.TestInput = i => { var k = Keys(w, rate, false); (i.yaw, i.pitch, i.interact, i.shove) = (0, -0.45, k.interact, k.shove); };
            double near = 9, began = -1, apart = 0, jump = 0, wide = 0, sunk = -9;
            var lain = 0;
            var square = 0.0;
            Vector3 last = null, step = null;
            var times = (Environment.GetEnvironmentVariable("TIMES") ?? "0.3,0.8,1.3,2,2.6,3.2").Split(',').Select(x => double.Parse(x, System.Globalization.CultureInfo.InvariantCulture)).ToList();
            for (var n = 0; n < 60 * 9; n++)
            {
                clock += 1000 / 60.0;
                if (w.t < 1) Stand(w, way);
                sound.Tick(clock);
                play.Frame(1 / 60.0);
                sound.Settle();
                if (w.scuffle != null && began < 0) began = w.t;
                if (began < 0) continue;
                views.scene.UpdateMatrixWorld();
                var lens = views.camera.GetWorldPosition(new Vector3());
                var h = views.driver.Bones;
                near = Math.Min(near, Skin(h, lens));
                // On the ground his cuffed hands lie on his back, not in it (the first third of a second they still come together).
                if (d.ragdoll != null && d.state == "cuffed")
                {
                    var (gap, deep) = Patients.Of((PaidLeave.People.Person)views.driver);
                    (lain, wide, sunk) = (lain + 1, lain < 20 ? wide : Math.Max(wide, gap), Math.Max(sunk, deep));
                }
                // Going down on his front his feet turn over under him; they don't swing round square to the leg.
                if (d.ragdoll != null) foreach (var q in h.ankles) square = Math.Max(square, Math.Asin(Math.Min(1, Math.Abs(new Vector3(0, 0, 1).ApplyQuaternion(q).x))));
                if (w.scuffle != null) apart = Math.Max(apart, h.L.hand.GetWorldPosition(new Vector3()).DistanceTo(h.R.hand.GetWorldPosition(new Vector3())));
                var now = last == null ? null : lens.Clone().Sub(last);
                if (now != null && step != null) jump = Math.Max(jump, now.DistanceTo(step));
                (last, step) = (lens, now);
                if (Environment.GetEnvironmentVariable("SHOTS") is { } shots && times.Count > 0 && w.t - began >= times[0])
                {
                    Shots.Write(System.IO.Path.Combine(shots, $"{way}-{rate:0}-{times[0] * 10:00}.tri"), views.scene, views.camera, 75, lens, 14);
                    times.RemoveAt(0);
                }
            }
            play.Stop();
            Say(began > 0 && near >= 0.2 && (rate == 0 || lain > 60) && wide < 0.3 && sunk < 0.03 && square < 0.6, $"drawn, {way}, {rate:0} taps a second: {(began > 0 ? "he fights it" : "NO fight")}, nearest to the lens {near:0.00} m, lens jerks {jump * 100:0.0} cm, hands at most {apart * 100:0} cm apart, he is {d.state}; on the ground in cuffs for {lain} pictures: wrists {wide * 100:0} apart, hands {sunk * 100:0} into his back, feet at most {square * 57.3:0} degrees sideways");
        }
        Console.WriteLine($"{bad} bad");
        return bad;
    }
}
