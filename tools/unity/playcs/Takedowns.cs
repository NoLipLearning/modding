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

    /// EVERY=<n>: a picture each n-th frame of the films; FILM=<name>: only that one.
    static int? Every => int.TryParse(Environment.GetEnvironmentVariable("EVERY"), out var n) ? n : null;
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
                var (k, seen, ahead, apart) = (0, 0, 0, 0.0);
                for (var n = 0; n < 60 * 5; n++)
                {
                    t.Frame();
                    if (t.w.driver.state != "cuffed" && t.w.officer.cuffProg > 0.35)
                    {
                        // While the cuffs go on his hands are behind him, and not on his knees.
                        seen++;
                        var b = t.views.driver.Bones;
                        var back = new Matrix4().Copy(b.hips.matrixWorld).Invert();
                        var (l, r) = (b.arms[0].hand.GetWorldPosition(new Vector3()).ApplyMatrix4(back), b.arms[1].hand.GetWorldPosition(new Vector3()).ApplyMatrix4(back));
                        if (l.z > 0 || r.z > 0) ahead++;
                        apart = Math.Max(apart, l.DistanceTo(r));
                    }
                    if (t.w.t > 1.5 && n % 15 == 0 && k < 9)
                    {
                        t.Shot($"cuff-{state}-{k}-eye");
                        t.Beside($"cuff-{state}-{k}-side", t.views.driver.Bones, 1.5);
                        k++;
                    }
                }
                Say(seen > 20 && ahead == 0, $"cuffs on, {state}: a hand in front of him in {ahead} of {seen} pictures, {apart * 100:0} cm apart at most");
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
                ("taps and throws", "standing", "fight", 5.0, true, false), ("only taps", "standing", "fight", 5.0, false, false), ("taps twice a second", "standing", "fight", 2.0, true, false), ("taps three times a second", "standing", "fight", 3.0, true, false),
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
                var want = name switch { "does nothing" or "grabbed on the run, nothing" => loose >= 20, "taps twice a second" => loose >= 16, "taps three times a second" => down >= 4 && loose >= 4, "does nothing, he is harmless" => true, "only taps" => down >= 18, _ => down >= 20 };
                Say(want && down + loose == 24 && same == 24 && longest < 10, $"{name}: {down} of 24 go down, {loose} slip out; then {string.Join(", ", ends.Select(e => $"{e.Value} {e.Key}"))}; {longest:0.0} s at the longest, {far:0.0} m apart at the most; {pins} fight on over the cuffs; {same} the same from a copy");
            }
        }
        if (Do("clinch"))
            foreach (var (name, state, back, wins) in new[] { ("front", "standing", false, true), ("behind", "standing", true, true), ("slips", "standing", false, false), ("run", "flee", true, true) })
            {
                var t = new Desk3(book, content, "traffic-stop", "route9", new WorldOpts { seed = 4, driverMode = state == "flee" ? "flee" : "fight", twists = "none", handsOn = true, time = "day" });
                var w = t.w;
                t.play.TestInput = i => { if (w.t < 1.6) (i.yaw, i.pitch) = (0, -0.3); i.interact = w.scuffle == null ? w.t > 1.5 && w.t < 1.6 : wins && (int)(w.t * 8) % 2 == 0; i.shove = wins && w.scuffle != null && w.t > 3 && w.scuffle.bar > Scuffle.THROW; };
                t.before = () => { if (w.t < 1.5) { Put(w, state, 0.95); w.driver.yaw = back ? Math.PI : 0; w.driver.compliance = 20; } };
                var (held, seen, near, after, lost) = (0, 0, 9.0, 0, 0);
                for (var n = 0; n < 60 * 5; n++)
                {
                    t.Frame();
                    if (w.scuffle?.kind == "tackle" && w.t - w.scuffle.at > 0.3)
                    {
                        seen++;
                        if (PaidLeave.People.Holds.haul?.Invoke(0, t.views.camera) != null) held++;
                        near = Math.Min(near, Skin(t.views.driver.Bones, t.Lens));
                    }
                    // And from then on he stays in the picture: down to the ground, or under his arm, round behind him and off.
                    if (w.events.FindLast(e => e.type == "scuffle" && (e.phase == "win" || e.phase == "lose")) is { } td && w.t - td.t < 1)
                    {
                        after++;
                        var at = t.views.driver.Bones.spine.GetWorldPosition(new Vector3()).Sub(t.Lens).ApplyQuaternion(t.views.camera.GetWorldQuaternion(new Quaternion()).Invert());
                        // The lens sees 75 degrees up and down, and more to the sides.
                        if (at.z > 0 || Math.Abs(at.y) > -at.z * 0.77 || Math.Abs(at.x) > -at.z * 1.3) lost++;
                    }
                    if (w.t > 1.5 && n % 12 == 0) { t.Shot($"{name}-{n:000}-eye"); t.Beside($"{name}-{n:000}-side", t.views.driver.Bones, 1.5); }
                }
                t.play.Stop();
                Say(seen > 20 && held == seen && near > 0.5 && after > 50 && lost == 0, $"{name}: out of sight afterwards in {lost} of {after}: the officer's hands are on him in {held} of {seen} pictures, his skin {near:0.00} m from the lens at the nearest; he is {w.driver.state}");
            }
        if (Do("looks"))
        {
            // Each way of showing them and of not showing them, from the front and the side.
            foreach (var way in new[] { "handsHigh", "handsUp", "handsFront", "handsHead", "handsOne", "sunk", "noArms", "noShrug", "noWave", "noPoint" })
            {
                var seed = 1;
                var no = way.StartsWith("no");
                var at = -1.0;
                World Fresh(int n) => WorldRules.CreateWorld(book.Level("route9"), book.Incident("traffic-stop"), new WorldOpts { seed = n, driverMode = "comply", twists = "none", handsOn = true, time = "day" });
                if (!no) while (HandsUp.Named(Fresh(seed), "driver", false, way == "sunk") != (way == "sunk" ? "handsSunk" : way)) seed++;
                var t = new Desk3(book, content, "traffic-stop", "route9", null, Fresh(seed));
                t.play.TestInput = i => (i.yaw, i.pitch) = (0, -0.1);
                t.before = () =>
                {
                    Put(t.w, no ? "standing" : "hands_up", 1.9);
                    if (way == "sunk") t.w.driver.t = 20;
                    if (!no || t.w.t < 1 || at >= 0) return;
                    (t.w.handsNo ??= new Table<double?>())["driver"] = t.w.t;
                    if (HandsUp.Nay(t.w, "driver") == way) at = t.w.t; else t.w.handsNo["driver"] = null;
                };
                for (var n = 0; n < 60 * 6; n++) { t.Frame(); if (no ? at >= 0 && t.w.t > at + 1 : t.w.t > 3) break; }
                Console.WriteLine($"{way}: at {t.w.t - at:0.00} {string.Join(" ", t.w.driver.blend.Skip(5).Take(7).Select(x => x.ToString("0.00")))}");
                t.Shot($"{way}-eye");
                t.Beside($"{way}-front", t.views.driver.Bones, 0.35);
                t.Beside($"{way}-side", t.views.driver.Bones, 1.4);
                t.Beside($"{way}-back", t.views.driver.Bones, 2.8);
                t.play.Stop();
            }
        }
        if (Do("choose"))
        {
            // A hundred drivers and a hundred of each kind of bystander are told to show their hands.
            var call = book.Incident("gas-station-armed");
            var ways = new Dictionary<string, int>();
            void Count(Dictionary<string, int> d, string k) => d[k] = d.TryGetValue(k, out var c) ? c + 1 : 1;
            int first = 0, later = 0, same = 0, asked = 0;
            for (var seed = 1; seed <= 60; seed++)
            {
                var w = WorldRules.CreateWorld(book.Level("route9"), book.Incident("traffic-stop"), new WorldOpts { seed = seed, driverMode = "fight", twists = "none", handsOn = true, time = "day" });
                while (w.t < 0.5) { Put(w, "standing", 2.5); w.driver.compliance = 5; WorldRules.Step(w, WorldRules.EmptyInput(w)); }
                asked++;
                World twin = null;
                for (var k = 0; k < 6 && w.driver.state == "standing"; k++)
                {
                    w.driver.intent = "comply";
                    Commands.IssueCommand(w, "hands");
                    if (k == 0) twin = SnapshotRules.Restore(book.Level("route9"), book.Incident("traffic-stop"), SnapshotRules.Snapshot(w));
                    if (k == 0 && HandsUp.No(w, "driver") != null) first++;
                    for (var n = 0; n < 40; n++) { WorldRules.Step(w, WorldRules.EmptyInput(w)); if (k == 0) WorldRules.Step(twin, WorldRules.EmptyInput(twin)); }
                    if (k == 0 && twin.driver.blend.SequenceEqual(w.driver.blend)) same++;
                }
                if (w.driver.state == "hands_up") { later++; Count(ways, HandsUp.Named(w, "driver", true, false)); }
            }
            Say(first >= 30 && later >= 50 && ways.Count >= 4 && same == asked, $"suspects: {first} of {asked} refuse the first time and show it, {later} have their hands up in the end ({string.Join(", ", ways.Select(x => $"{x.Value} {x.Key}"))}); {same} the same from a copy");
            foreach (var kind in new[] { "calm", "film", "refuse" })
            {
                int no = 0, up = 0, gun = 0, all = 0;
                var how = new Dictionary<string, int>();
                for (var seed = 1; seed <= 30; seed++)
                    foreach (var aim in new[] { false, true })
                    {
                        var w = WorldRules.CreateWorld(book.Level(call.level), call, new WorldOpts { seed = seed, driverMode = "comply", twists = "none", handsOn = true, time = "day" });
                        var c = w.civilians[0];
                        (c.behavior, c.scared, c.state) = (kind, false, "idle");
                        if (aim) { w.officer.weapon = 1; w.officer.aimBlend = 1; w.officer.yaw = Math.Atan2(w.officer.pos.x - c.pos.x, w.officer.pos.z - c.pos.z); w.officer.pos = new Vec3 { x = c.pos.x + Math.Sin(w.officer.yaw) * 3, y = c.pos.y, z = c.pos.z + Math.Cos(w.officer.yaw) * 3 }; }
                        CiviliansAi.CivilianOrder(w, c, "hands");
                        if (aim) { if (c.state == "handsUp") gun++; continue; }
                        all++;
                        if (HandsUp.No(w, c.id) != null) no++;
                        for (var k = 0; k < 3; k++) CiviliansAi.CivilianOrder(w, c, "hands");
                        if (c.state == "handsUp") { up++; Count(how, HandsUp.Named(w, c.id, false, false)); }
                    }
                Say(up == all && gun == all && (kind == "calm" ? no == 0 : no == all) && how.Count >= 4, $"bystanders who are \"{kind}\": {no} of {all} refuse at first, {up} give in, {gun} put them up at once with a gun on them ({string.Join(", ", how.Select(x => $"{x.Value} {x.Key}"))})");
            }
        }
        if (Do("films"))
            // The scenes for the films from Unity (StagedHands.cs) still show what they are for.
            foreach (var name in StagedHands.Names.Where(x => Environment.GetEnvironmentVariable("FILM") is not { } one || one == x))
            {
                var t = new Desk3(book, content, Staged.Call, null, new WorldOpts { seed = 12, driverMode = "random", twists = "none", handsOn = true });
                Staged.Begin(t.play, "hands:" + name);
                for (var n = 0; n < 60 * 9; n++) { t.Frame(); if (n % (Every ?? 36) == 0 && t.w.t > 1.8) t.Shot($"film-{name}-{n:000}"); }
                bool Seen(string type, Func<SimEvent, bool> ok) => t.w.events.Exists(e => e.type == type && ok(e));
                var good = name switch
                {
                    "tackle" => Seen("takedown", e => e.ok == true), "slip" => Seen("takedown", e => e.ok != true), "punches" => Seen("punch", e => e.hit is true && e.kind as string == "haymaker"),
                    "off" => t.w.walkers[t.w.walkers.Count - 1].stop == null, "kneel" => t.w.driver.state == "cuffed", _ => t.w.driver.state == "hands_up",
                };
                Say(good, $"film of {name}: he is {t.w.driver.state} at the end, {SharedMath.Dist2d(t.w.driver.pos, t.w.officer.pos):0.0} m away");
                t.play.Stop();
            }
        if (Do("punches"))
        {
            var (kinds, falls, lands) = (new Dictionary<string, int>(), new Dictionary<string, int>(), new Dictionary<string, int>());
            void Count(Dictionary<string, int> d, string k) => d[k] = d.TryGetValue(k, out var c) ? c + 1 : 1;
            int N(Dictionary<string, int> d, string k) => d.TryGetValue(k, out var c) ? c : 0;
            var order = true;
            var same = 0;
            for (var seed = 1; seed <= 40; seed++)
            {
                var w = WorldRules.CreateWorld(book.Level("route9"), book.Incident("traffic-stop"), new WorldOpts { seed = seed, driverMode = "comply", twists = "none", handsOn = true, time = "day" });
                World twin = null;
                string last = null;
                for (var n = 0; n < 30 * 5; n++)
                {
                    if (w.t < 1) { Put(w, "standing", 0.9); w.driver.compliance = 20; }
                    var keys = WorldRules.EmptyInput(w);
                    (keys.yaw, keys.fire) = (0, w.t > 1 && n % 4 < 2);
                    var had = w.events.Count;
                    WorldRules.Step(w, keys);
                    if (twin != null) WorldRules.Step(twin, keys);
                    if (twin == null && w.t > 1.5) twin = SnapshotRules.Restore(book.Level("route9"), book.Incident("traffic-stop"), SnapshotRules.Snapshot(w));
                    foreach (var e in w.events.Skip(had).Where(e => e.type == "punch" && e.by as string == "officer"))
                    {
                        if (e.phase == "windup")
                        {
                            Count(kinds, e.kind as string);
                            if (e.kind as string == "cross" && last != "jab" || e.kind as string == "haymaker" && last != "cross" || e.kind as string == "jab" && e.hand != "L" || e.kind as string == "cross" && e.hand != "R") order = false;
                            last = e.kind as string;
                        }
                        else if (e.hit is true) { Count(lands, e.kind as string); if (e.down == true) Count(falls, e.kind as string); }
                    }
                }
                if (w.driver.hp == twin.driver.hp && w.rng.State().Equals(twin.rng.State()) && w.driver.pos.x == twin.driver.pos.x) same++;
            }
            Say(order && N(lands, "jab") > 30 && N(lands, "haymaker") > 10 && N(falls, "haymaker") * 1.0 / N(lands, "haymaker") > 0.5 && N(falls, "jab") * 5 < N(lands, "jab") && same == 40,
                $"punches: {string.Join(", ", new[] { "jab", "cross", "haymaker" }.Select(k => $"{k} {N(lands, k)} land, {N(falls, k)} floor him"))}; in order {order}; {same} of 40 the same from a copy");
            foreach (var outside in new[] { false, true })
            {
                var t = new Desk3(book, content, "traffic-stop", "route9", new WorldOpts { seed = 4, driverMode = "comply", twists = "none", handsOn = true, time = "day" });
                var at = -1.0;
                t.play.TestInput = i => { (i.yaw, i.pitch) = (0, -0.12); i.fire = t.w.t > 1.5 && (int)(t.w.t * 15) % 2 == 0 && t.w.events.Count(e => e.type == "punch" && e.phase == "windup") < 3; };
                // And once from beside, where the officer is somebody in the picture.
                if (outside) t.play.OutsideMe = true;
                if (outside) t.play.Outside = _ => (new Vec3 { x = 6.9, y = t.w.officer.pos.y + 1.2, z = -6.6 }, new Vec3 { x = 4.5, y = t.w.officer.pos.y + 0.8, z = -6.6 }, 32);
                t.before = () => { if (t.w.t < 1.5) { Put(t.w, "standing", 1.0); t.w.driver.compliance = 20; } };
                for (var n = 0; n < 60 * 5 && (at < 0 || t.w.t < at + 2.4); n++)
                {
                    t.Frame();
                    if (at < 0 && t.w.events.Exists(e => e.type == "punch")) at = t.w.t;
                    if (at < 0 || n % 3 != 0) continue;
                    t.Shot($"punch-{(outside ? "out-" : "")}{n:000}-eye");
                    if (!outside) t.Beside($"punch-{n:000}-side", t.views.driver.Bones, 1.4);
                }
                t.play.Stop();
            }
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
