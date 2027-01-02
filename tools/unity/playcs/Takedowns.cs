// Hands-on moments as they are drawn: hands up, on the knees, cuffs on and off, punches, takedowns (Rules/Sim/Scuffle.cs).
// SHOTS=<folder>: pictures for shots.mjs.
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
    /// A whole game without a screen: the rules, the bodies and the officer's lens, a 60th of a second at a time.
    sealed class Desk3
    {
        public Play play;
        public PaidLeave.Core.Views views;
        public World w;
        public double clock;
        public Engine sound;
        public Action before;
        public static string Shots = Environment.GetEnvironmentVariable("SHOTS");

        public Desk3(PaidLeave.Replay.CallBook book, string content, string id, string level, WorldOpts opts, World given = null)
        {
            answers.Clear();
            sound = new Engine(new Quiet(), new Random(1).NextDouble, new Desk.Numbers(1, 0));
            var deps = new PlayDeps
            {
                renderer = Make<IPlayRenderer>("renderer"), settings = new F.Settings(), hints = new Learned(), sound = sound,
                random = new Random(2).NextDouble, now = () => clock, show = (o, t, anew) => { },
            };
            var flecks = new PaidLeave.Flecks();
            var effects = new EffectsLent(flecks, new PaidLeave.Billows(flecks));
            effects.Install();
            PaidLeave.Town.Loose.level = n => SharedLevel.LoadLevel(Json.Read(File.ReadAllText(System.IO.Path.Combine(content, "levels", n + ".json"))));
            var call = book.Incident(id);
            level ??= call.level;
            views = new PaidLeave.Core.Views(book.Level(level), 8, new PaidLeave.People.PeopleMaker(), sound.Mouths, () => play?.World, effects.Lent);
            var gore = new PaidLeave.People.Gore(views.scene, () => 1, () => views.level.root, () => views.camera.GetWorldPosition(new Vector3()), () => effects.Solids, flecks);
            PlayLinks.Connect(deps, views, new PaidLeave.Views.ChestRig(views.camera), gore, new PaidLeave.Views.TaserWires(views.scene), new PaidLeave.Views.SprayMist(views.scene, views.camera, effects.Mist), deps.renderer);
            HoldsLink.Install(() => play?.World);
            play = new Play(deps);
            w = given ?? WorldRules.CreateWorld(book.Level(level), call, opts);
            play.Start(w);
        }

        public void Frame()
        {
            clock += 1000 / 60.0;
            before?.Invoke();
            sound.Tick(clock);
            play.Frame(1 / 60.0);
            sound.Settle();
            views.scene.UpdateMatrixWorld();
        }

        public Vector3 Lens => views.camera.GetWorldPosition(new Vector3());

        /// Is the officer's own pair of hands on somebody?
        public bool Busy(int oi) => PaidLeave.People.Holds.hands?.Invoke(oi, views.camera) != null;

        /// Which bracelets show on somebody: his left, his right.
        public (bool, bool) Rings(PaidLeave.People.IPerson who)
        {
            object Inside(object of, string name) => of.GetType().GetField(name, System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic).GetValue(of);
            var rings = (Mesh[])Inside(Inside(who.Dressed, "cuffs"), "rings");
            return (rings[0]?.visible == true, rings[1]?.visible == true);
        }

        /// What the officer sees.
        public void Shot(string name) { if (Shots != null) global::Shots.Write(System.IO.Path.Combine(Shots, name + ".tri"), views.scene, views.camera, 75, Lens, 14); }

        /// From `way` (radians round him, 0 in front) at `far` m, looking at the middle of him.
        public void Beside(string name, PaidLeave.People.Bones who, double way, double far = 2, double high = 1.2, double fov = 45)
        {
            if (Shots == null) return;
            var at = who.hips.GetWorldPosition(new Vector3());
            at.y += 0.25;
            var f = new Vector3(0, 0, 1).ApplyQuaternion(who.spine.GetWorldQuaternion(new Quaternion()));
            var yaw = Math.Atan2(f.x, f.z) + way;
            var cam = new PerspectiveCamera(fov, 16 / 9.0, 0.05, 100);
            cam.position.Set(at.x + Math.Sin(yaw) * far, at.y - 0.25 + high - 0.5, at.z + Math.Cos(yaw) * far);
            cam.quaternion.SetFromRotationMatrix(new Matrix4().LookAt(cam.position, at, new Vector3(0, 1, 0)));
            cam.UpdateMatrixWorld();
            global::Shots.Write(System.IO.Path.Combine(Shots, name + ".tri"), views.scene, cam, fov, at, 8);
        }
    }

    static void Put(World w, string state, double far = 0.9, bool behind = false)
    {
        var (o, d) = (w.officer, w.driver);
        o.pos = new Vec3 { x = 4.5, y = SharedTerrain.HeightAt(w.level, 4.5, -6), z = -6 };
        d.pos = new Vec3 { x = 4.5, y = o.pos.y, z = -6 - far };
        d.yaw = 0;
        (d.compliance, d.stayKneel, d.handsBehind, d.state, d.t) = (95, state == "kneeling", behind, state, 0);
        (d.ragdoll, d.ragdolled) = (null, false);
    }

    static int Takedowns(PaidLeave.Replay.CallBook book, string content, string only)
    {
        PaidLeave.People.Poser.On = true;
        Smash.On = Mayhem.On = Scuffle.On = true;
        var bad = 0;
        void Say(bool ok, string what) { if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "BAD ") + what); }
        bool Do(string part) => only == null || only == part;

        if (Do("knees"))
            foreach (var (name, state, behind) in new[] { ("up", "hands_up", false), ("upbehind", "hands_up", true), ("knees", "kneeling", false), ("kneesbehind", "kneeling", true) })
            {
                var t = new Desk3(book, content, "traffic-stop", "route9", new WorldOpts { seed = 3, driverMode = "comply", twists = "none", handsOn = true, time = "day" });
                t.play.TestInput = i => (i.yaw, i.pitch) = (0, -0.25);
                t.before = () => Put(t.w, state, 1.7, behind);
                for (var n = 0; n < 150; n++) t.Frame();
                t.Shot($"{name}-eye");
                t.Beside($"{name}-front", t.views.driver.Bones, 0.3);
                t.Beside($"{name}-side", t.views.driver.Bones, 1.5);
                t.Beside($"{name}-back", t.views.driver.Bones, 2.8);
                t.play.Stop();
            }
        if (Do("cuffing"))
            foreach (var state in new[] { "hands_up", "kneeling" })
            {
                var t = new Desk3(book, content, "traffic-stop", "route9", new WorldOpts { seed = 3, driverMode = "comply", twists = "none", handsOn = true, time = "day" });
                t.play.TestInput = i => (i.yaw, i.pitch, i.interact) = (0, -0.35, t.w.t > 1.5);
                Scuffle.On = false;
                t.before = () => { if (t.w.t < 1.5) Put(t.w, state, 0.9, state == "hands_up"); };
                var k = 0;
                for (var n = 0; n < 60 * 5; n++)
                {
                    t.Frame();
                    if (t.w.t > 1.5 && n % 15 == 0 && k < 9)
                    {
                        t.Shot($"cuff-{state}-{k}-eye");
                        t.Beside($"cuff-{state}-{k}-side", t.views.driver.Bones, 1.5);
                        k++;
                    }
                }
                t.play.Stop();
                Scuffle.On = true;
            }
        if (Do("tackle"))
        {
            // The rules: who taps and throws gets him down, who does nothing is left holding air, and a copy taken half way goes on the same.
            var call = book.Incident("traffic-stop");
            string Where(World x) => $"{x.driver.state} {x.driver.pos.x} {x.driver.pos.z} {x.driver.yaw} {x.officer.pos.x} {x.officer.pos.z} {x.driver.rise} {x.rng.State()}";
            foreach (var (name, state, mode, rate, slam, back) in new[]
            {
                ("taps and throws", "standing", "fight", 5.0, true, false), ("only taps", "standing", "fight", 5.0, false, false), ("taps twice a second", "standing", "fight", 2.0, true, false),
                ("does nothing", "standing", "fight", 0.0, false, false), ("does nothing, he is harmless", "standing", "comply", 0.0, false, false), ("taps, he is harmless", "standing", "comply", 3.0, true, false),
                ("from behind", "standing", "fight", 3.0, true, true), ("grabbed on the run", "flee", "flee", 5.0, true, true), ("grabbed on the run, nothing", "flee", "flee", 0.0, false, true),
                ("he has given up", "hands_up", "comply", 0.0, false, false),
            })
            {
                int down = 0, loose = 0, same = 0, pins = 0, wriggled = 0; double longest = 0, far = 0;
                var ends = new Dictionary<string, int>();
                for (var seed = 1; seed <= 24; seed++)
                {
                    var w = WorldRules.CreateWorld(book.Level(call.level), call, new WorldOpts { seed = seed, driverMode = mode, twists = "none", handsOn = true, time = "day" });
                    World twin = null;
                    var settled = -1.0;
                    for (var n = 0; n < 30 * 14; n++)
                    {
                        if (w.t < 1)
                        {
                            Put(w, state, 0.9);
                            w.driver.yaw = back ? Math.PI : 0;
                            w.driver.compliance = state == "hands_up" ? 90 : 20;
                            if (state == "flee") w.driver.fledOnce = true;
                        }
                        var g = w.scuffle;
                        var keys = new PlayerInput { move = new XZ { x = 0, z = 0 }, yaw = 0, pitch = -0.3, interact = g == null ? w.t > 1 && w.t < 1.1 || settled >= 0 && w.driver.state == "struggling" : rate > 0 && (int)(w.t * rate * 2) % 2 == 0, shove = slam && g != null && g.bar >= Scuffle.THROW };
                        WorldRules.Step(w, keys);
                        if (twin != null) WorldRules.Step(twin, keys);
                        if (w.scuffle != null && w.scuffle.kind != "pin")
                        {
                            if (twin == null && w.t - 1 > 0.4) twin = SnapshotRules.Restore(book.Level(call.level), call, SnapshotRules.Snapshot(w));
                            longest = Math.Max(longest, w.t - 1.0);
                        }
                        if (settled < 0 && w.events.FindLast(e => e.type == "takedown") is { } td)
                        {
                            settled = w.t;
                            if (td.ok == true) down++; else loose++;
                            ends[w.driver.state] = ends.TryGetValue(w.driver.state, out var c) ? c + 1 : 1;
                            far = Math.Max(far, SharedMath.Dist2d(w.driver.pos, w.officer.pos));
                        }
                    }
                    if (w.events.Exists(e => e.type == "scuffle" && e.phase == "start") && down + loose > 0 && w.scuffled?.Count > 0 && w.events.FindAll(e => e.type == "scuffle" && e.phase == "start").Count > 1) pins++;
                    if (twin == null || Where(w) == Where(twin)) same++;
                }
                var want = name switch { "does nothing" or "grabbed on the run, nothing" => loose >= 20, "taps twice a second" => loose >= 3, "does nothing, he is harmless" => true, "only taps" => down >= 18, _ => down >= 20 };
                Say(want && down + loose == 24 && same == 24 && longest < 10, $"{name}: {down} of 24 go down, {loose} slip out; then {string.Join(", ", ends.Select(e => $"{e.Value} {e.Key}"))}; {longest:0.0} s at the longest, {far:0.0} m apart at the most; {pins} fight on over the cuffs; {same} the same from a copy");
            }
        }
        if (Do("clinch"))
            foreach (var (name, state, back, wins) in new[] { ("front", "standing", false, true), ("behind", "standing", true, true), ("slips", "standing", false, false), ("run", "flee", true, true) })
            {
                var t = new Desk3(book, content, "traffic-stop", "route9", new WorldOpts { seed = 4, driverMode = state == "flee" ? "flee" : "fight", twists = "none", handsOn = true, time = "day" });
                var w = t.w;
                t.play.TestInput = i => { (i.yaw, i.pitch) = (0, -0.3); i.interact = w.scuffle == null ? w.t > 1.5 && w.t < 1.6 : wins && (int)(w.t * 8) % 2 == 0; i.shove = wins && w.scuffle != null && w.t > 3 && w.scuffle.bar > Scuffle.THROW; };
                t.before = () => { if (w.t < 1.5) { Put(w, state, 0.95); w.driver.yaw = back ? Math.PI : 0; w.driver.compliance = 20; } };
                var (held, seen, near) = (0, 0, 9.0);
                for (var n = 0; n < 60 * 5; n++)
                {
                    t.Frame();
                    if (w.scuffle?.kind == "tackle" && w.t - w.scuffle.at > 0.3)
                    {
                        seen++;
                        if (PaidLeave.People.Holds.haul?.Invoke(0, t.views.camera) != null) held++;
                        near = Math.Min(near, Skin(t.views.driver.Bones, t.Lens));
                    }
                    if (w.t > 1.5 && n % 12 == 0) { t.Shot($"{name}-{n:000}-eye"); t.Beside($"{name}-{n:000}-side", t.views.driver.Bones, 1.5); }
                }
                t.play.Stop();
                Say(seen > 20 && held == seen && near > 0.1, $"{name}: the officer's hands are on him in {held} of {seen} pictures, his skin {near:0.00} m from the lens at the nearest; he is {w.driver.state}");
            }
        if (Do("off"))
        {
            // Somebody in the street in handcuffs, and the key held: the same hands, the bracelets open one by one, his back turned.
            var shift = ShiftRules.CreateShift(book.Level("neighborhood"), new ShiftOpts { seed = 12, time = "day", twists = "none", driverMode = "random", incidents = new List<IIncident> { book.Incident("traffic-stop") }, freeRoam = true });
            var t = new Desk3(book, content, "traffic-stop", "neighborhood", null, shift.patrol);
            var w = t.w;
            var i = w.walkers.FindIndex(x => x.post == null && x.job == null && x.down != true);
            var (o, him) = (w.officer, w.walkers[i]);
            double since = -1, over = -1;
            t.play.TestInput = k => (k.yaw, k.pitch, k.interact) = (0, -0.35, since >= 0 && over < 0);
            t.before = () =>
            {
                if (since >= 0) return;
                o.seated = null;
                if (w.t < 1.4) him.stop = new Stop { phase = "cuffed", by = 0, since = w.t, mood = "hands", from = new XZ { x = him.pos.x, z = him.pos.z } };
                o.pos = new Vec3 { x = him.pos.x, y = SharedTerrain.HeightAt(w.level, him.pos.x, him.pos.z), z = him.pos.z + 1.1 };
                if (w.t >= 1.4) since = w.t;
            };
            var (held, turned, one, none, jump) = (0, 0, 0, 0, 0.0);
            Vector3 was = null;
            for (var n = 0; n < 60 * 6; n++)
            {
                t.Frame();
                if (since < 0) continue;
                if (over < 0 && him.stop == null) over = w.t;
                var body = t.views.Walkers[i].Bones;
                if (over < 0 && o.cuffProg > 0.6)
                {
                    held += t.Busy(0) ? 1 : 0;
                    var f = new Vector3(0, 0, 1).ApplyQuaternion(body.spine.GetWorldQuaternion(new Quaternion()));
                    if (f.z < -0.7) turned++;
                    none++;
                    var rings = t.Rings(t.views.Walkers[i]);
                    if (rings.Item1 != rings.Item2) one++;
                }
                var wrist = body.arms[0].hand.GetWorldPosition(new Vector3());
                if (was != null) jump = Math.Max(jump, wrist.DistanceTo(was));
                was = wrist;
                if (n % 14 == 0) { t.Shot($"off-{n:000}-eye"); t.Beside($"off-{n:000}-side", body, 1.5); }
            }
            t.play.Stop();
            Say(over > 0 && held == none && none > 20, $"cuffs off: his hands are on them for {held} of {none} pictures");
            Say(turned == none, $"cuffs off: back turned in {turned} of {none}");
            Say(one > 10, $"cuffs off: one bracelet open and one shut in {one}");
            Say(jump < 0.12, $"cuffs off: a wrist moves {jump * 100:0} cm at most from one picture to the next");
        }
        Console.WriteLine($"{bad} bad");
        return bad;
    }
}
