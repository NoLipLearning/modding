// Photographs of the march as the game itself draws it, without Unity: a round is played by the bot of Marches.cs with the real Play and Views,
// and every kind of thing that happens to a suit is photographed once, a moment after. Every triangle near it is written down for march.mjs to draw.
//   dotnet run -c Release -- march shots <folder> [seconds] [seed]     then     node march.mjs <folder> 1200
//   "march full <folder> 40 12": as many suits as there can be at once (`MarchFilm.Full`), the same way.
//   "march above <folder> 24 12": that crowd seen from outside (`MarchFilm.Above`).
//   "march mess <folder> 22 12": what the pepper does to them (Core/MessFilm.cs), through the bodycam, twice a second.
//   "march clip <folder> 20 12": the twenty second film (Core/MarchFilm.cs) through the bodycam, twice a second.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.GameSound;
using PaidLeave.Sim;
using PaidLeave.Three;
using F = PaidLeave.Front;
using Mesh = PaidLeave.Three.Mesh;
using Points = PaidLeave.Three.Points;
using Line = PaidLeave.Three.Line;
using Vec3 = PaidLeave.Sim.Vec3;

static partial class Program
{
    // "march pepper <folder> 12 12": the can on everybody's belt, in an ordinary call.
    static World Ordinary(PaidLeave.Replay.CallBook book, double seed)
    {
        var incident = book.Incident("park-streaker");
        return WorldRules.CreateWorld(book.Level(incident.level), incident, new WorldOpts { seed = seed, driverMode = "random", twists = "random", handsOn = true });
    }
    // "guns shots shotgun <folder> 7 3": one weapon and what it does (Core/GunsFilm.cs), through the bodycam and from the side.
    // "guns shots wheel|wires|kick|kick:partner <folder> 16": Core/MovesFilm.cs the same way.
    static World Armed(PaidLeave.Replay.CallBook book, double seed, string gun)
    {
        var incident = book.Incident(PaidLeave.Core.GunsFilm.Call);
        return WorldRules.CreateWorld(book.Level(incident.level), incident, new WorldOpts { seed = seed, driverMode = PaidLeave.Core.GunsFilm.Mode(gun.Split(':')[0]), twists = "none", handsOn = true, time = "day" });
    }
    static int MarchShots(PaidLeave.Replay.CallBook book, string content, string folder, double seconds, double seed, bool clip = false, bool full = false, bool above = false, bool mess = false, bool pepper = false, bool suit = false, string gun = null)
    {
        Directory.CreateDirectory(folder);
        PaidLeave.People.Poser.On = true;
        answers.Clear();
        var sound = new Engine(new Quiet(), new Random(1).NextDouble, new Desk.Numbers(1, 0));
        var wrong = new HashSet<string>();
        sound.Wrong = e => wrong.Add(e.ToString());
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
        var w = gun != null ? Armed(book, seed, gun) : pepper ? Ordinary(book, seed) : March(book, seed);
        var views = new PaidLeave.Core.Views(w.level, 8, new PaidLeave.People.PeopleMaker(), sound.Mouths, () => play?.World, effects.Lent);
        var gore = new PaidLeave.People.Gore(views.scene, () => 1, () => views.level.root, () => views.camera.GetWorldPosition(new Vector3()), () => effects.Solids, flecks);
        PlayLinks.Connect(deps, views, new PaidLeave.Views.ChestRig(views.camera), gore, new PaidLeave.Views.TaserWires(views.scene), new PaidLeave.Views.SprayMist(views.scene, views.camera, effects.Mist), deps.renderer);
        HoldsLink.Install(() => play?.World);
        play = new Play(deps);
        play.Start(w);
        play.TestInput = i =>
        {
            var b = PaidLeave.Core.MarchBot.Input(w, 0);
            (i.move, i.yaw, i.pitch, i.fire, i.aim, i.sprint, i.interact, i.weapon) = (b.move, b.yaw, b.pitch, b.fire, b.aim, b.sprint, b.interact, b.weapon);
        };
        if (gun is "wheel" or "wires" || gun?.StartsWith("kick") == true) PaidLeave.Core.MovesFilm.Begin(play, gun.Split(':')[0], gun.EndsWith(":partner"));
        else if (gun != null) PaidLeave.Core.GunsFilm.Begin(play, gun.Split(':')[0], gun.EndsWith(":far"));
        else if (suit) PaidLeave.Core.MarchFilm.Suit(play);
        else if (above) PaidLeave.Core.MarchFilm.Above(play);
        else if (full) PaidLeave.Core.MarchFilm.Full(play);
        else if (pepper) PaidLeave.Core.MessFilm.Ordinary(play);
        else if (mess) PaidLeave.Core.MessFilm.Begin(play);
        else if (clip) PaidLeave.Core.MarchFilm.Begin(play);
        Photo.wet = flecks;
        // How long after each the picture is best (s).
        var wait = new Dictionary<string, double> { ["fan"] = 0.15, ["drip"] = 0.3, ["sick"] = 0.6, ["fill"] = 1.2, ["fly"] = 0.35, ["trail"] = 0.15, ["burst"] = 0.25, ["land"] = 0.3, ["boing"] = 0.05, ["sag"] = 0.9, ["shed"] = 0.9, ["waddle"] = 1.2, ["roll"] = 0.9, ["coughfit"] = 1.3, ["hurl"] = 0.45, ["rain"] = 0.25, ["slip"] = 0.35, ["tight"] = 1.6, ["hop"] = 0.2, ["plank"] = 0.5, ["ball"] = 0.8 };
        var plan = new List<(double at, string name, string who)>();
        var had = new Dictionary<string, int>();
        var seen = 0;
        var took = new List<double>();
        var camera = new PerspectiveCamera(50, 16 / 9.0, 0.05, 400);
        void Take(string name, Vector3 eye, Vector3 at, double far)
        {
            camera.position.Copy(eye);
            double dx = at.x - eye.x, dy = at.y - eye.y, dz = at.z - eye.z;
            camera.rotation.Set(Math.Atan2(dy, Math.Sqrt(dx * dx + dz * dz)), Math.Atan2(-dx, -dz), 0, "YXZ");
            Photo.Write(System.IO.Path.Combine(folder, name + ".tri"), views.scene, camera, camera.fov, at, far);
        }
        // From outside: how far the foot they stand on slides, as a share of the way they go, and how often a hand is inside somebody else's suit.
        var old = new Dictionary<string, (Vector3 l, Vector3 r, double x, double z)>();
        double slid = 0, gone = 0, hands = 0, inside = 0;
        var worst = new Dictionary<string, double>();
        void Feet()
        {
            var suits = w.civilians.Select((c, i) => (c, i)).Where(k => k.c.suit?.act == "walk" && k.c.state != "gone" && k.i < views.civilians.Count).ToList();
            foreach (var (c, i) in suits)
            {
                var bones = ((PaidLeave.People.Person)views.civilians[i]).Bones;
                Vector3 Foot(PaidLeave.People.Leg leg) { leg.knee.UpdateWorldMatrix(true, false); return leg.knee.LocalToWorld(new Vector3(0, -0.34, 0)); }
                var now = (l: Foot(bones.LL), r: Foot(bones.RL), x: c.pos.x, z: c.pos.z);
                if (old.TryGetValue(c.id, out var was))
                {
                    var (a, b) = now.l.y < now.r.y ? (now.l, was.l) : (now.r, was.r);
                    var way = Math.Sqrt((now.x - was.x) * (now.x - was.x) + (now.z - was.z) * (now.z - was.z));
                    if (way > 0.03 && way < 0.5 && now.l.y < now.r.y == was.l.y < was.r.y)
                    {
                        var slip = Math.Sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z));
                        // (A metre and more: put somewhere else. Nobody sees the feet of whoever is out of the picture.)
                        if (slip > 1 || w.t > 16) continue;
                        (slid, gone) = (slid + slip, gone + way);
                    }
                }
                old[c.id] = now;
                foreach (var arm in bones.arms)
                {
                    arm.hand.UpdateWorldMatrix(true, false);
                    var h = arm.hand.GetWorldPosition(new Vector3());
                    hands++;
                    foreach (var (o, _) in suits)
                    {
                        // A suit is about 0.4 m from its middle at the height of hands.
                        double dx = h.x - o.pos.x, dz = h.z - o.pos.z, far = Math.Sqrt(dx * dx + dz * dz);
                        if (o == c || far > 0.36 * o.suit.size) continue;
                        inside++;
                        worst[c.id + " in " + o.id] = worst.GetValueOrDefault(c.id + " in " + o.id) + 0.1;
                        break;
                    }
                }
            }
        }
        // How far anything of a face is in front of the window of their suit (m), and who was there before the first picture and came from nowhere after it.
        double through = -1;
        var parts = new Dictionary<string, double>();
        string whose = "";
        void Noses()
        {
            for (var i = 0; i < w.civilians.Count && i < views.civilians.Count; i++)
            {
                var c = w.civilians[i];
                if (c.suit == null || c.state == "gone") continue;
                var person = (PaidLeave.People.Person)views.civilians[i];
                Object3D pane = null;
                person.Bones.root.Traverse(o => { if (o.name == "window" && o.parent?.visible == true) pane = o; });
                if (pane == null) continue;
                pane.UpdateWorldMatrix(true, false);
                var back = new Matrix4().Copy(pane.matrixWorld).Invert();
                person.Bones.neck.UpdateWorldMatrix(true, true);
                void Of(Object3D o)
                {
                    if (!o.visible || o == pane || o.name == "window") return;
                    if (o is Mesh { geometry: { } g } m && !(m is SkinnedMesh) && g.attributes.position is { } at)
                    {
                        var to = new Matrix4().MultiplyMatrices(back, m.matrixWorld);
                        for (var k = 0; k < at.count; k += 2)
                        {
                            var p = new Vector3(at.GetX(k), at.GetY(k), at.GetZ(k)).ApplyMatrix4(to);
                            if (p.x * p.x / 0.0625 + p.y * p.y / 0.1 > 1) continue;
                            var over = p.z + 0.95 * p.x * p.x + 0.15 * p.y * p.y;
                            if (Environment.GetEnvironmentVariable("NOSES") == "1") { var key = $"{at.count} {o.name} under {o.parent?.name}, air {(w.civilians[i].suit.act)} {c.suit.kind}"; if (!parts.TryGetValue(key, out var q) || q < over) parts[key] = over; }
                            if (over > through) (through, whose) = (over, $"neck {person.Bones.neck.rotation.x:0.00} {person.Bones.neck.rotation.y:0.00} air {c.suit.air:0.0} dose {c.suit.dose:0.0} {c.suit.kind} at {w.t:0.0} s, {c.suit.act}, {(string.IsNullOrEmpty(o.name) ? "a part" : o.name)}");
                        }
                    }
                    foreach (var k in o.children) Of(k);
                }
                Of(person.Bones.neck);
            }
        }
        // How often a hand is in the cloth of its own suit, or half through it: by the shape as it is drawn, not by what keeps the hands out.
        PaidLeave.Items.Inflatable.HandsFree = Environment.GetEnvironmentVariable("OLD_HANDS") != "1";
        var where = new Dictionary<string, int>();
        var leaning = new Dictionary<string, (int n, double sum, int over)>();
        double looked = 0, stuck = 0, signs = 0, through2 = 0;
        var which = new Dictionary<string, (int all, int bad)>();
        void Hands()
        {
            for (var i = 0; i < w.civilians.Count && i < views.civilians.Count; i++)
            {
                var c = w.civilians[i];
                if (c.suit == null || c.state == "gone") continue;
                var person = (PaidLeave.People.Person)views.civilians[i];
                if (!person.Bones.root.visible) continue;
                Mesh cloth = null;
                person.Bones.spine.Traverse(o => { if (cloth == null && o is Mesh m && !(m is SkinnedMesh) && o.parent?.name.StartsWith("wear:suit:") == true && o.parent.parent == person.Bones.spine) cloth = m; });
                if (cloth == null) continue;
                cloth.UpdateWorldMatrix(true, false);
                var back = new Matrix4().Copy(cloth.matrixWorld).Invert();
                var key = $"{c.suit.kind} {c.state} {c.suit.act}";
                Object3D sign = null;
                person.Bones.held.Traverse(o => { if (o.visible && o.name == "hold:placard") sign = o; });
                if (sign != null)
                {
                    sign.UpdateWorldMatrix(true, false);
                    signs++;
                    {
                        var up = new Vector3(0, 1, 0).TransformDirection(sign.matrixWorld);
                        leaning[c.state] = leaning.TryGetValue(c.state, out var l) ? (l.n + 1, l.sum + Math.Acos(Math.Min(1, up.y)) * 57.3, l.over + (up.y < 0.76 ? 1 : 0)) : (1, Math.Acos(Math.Min(1, up.y)) * 57.3, up.y < 0.76 ? 1 : 0);
                    }
                    var n = Array.FindIndex(new[] { (0, 0.2), (0, 0.45), (-0.28, 0.68), (0.28, 0.68), (-0.28, 1.05), (0.28, 1.05) }, s => Around(cloth.geometry, sign.LocalToWorld(new Vector3(s.Item1, s.Item2, 0)).ApplyMatrix4(back)) > 0.5);
                    if (n >= 0) { through2++; where[$"{c.suit.kind} {n}"] = where.GetValueOrDefault($"{c.suit.kind} {n}") + 1; }
                }
                foreach (var arm in person.Bones.arms)
                {
                    arm.hand.UpdateWorldMatrix(true, false);
                    var bad = false;
                    foreach (var y in new[] { -0.06, -0.15, -0.24 }) bad |= Around(cloth.geometry, arm.hand.LocalToWorld(new Vector3(0, y, 0.01)).ApplyMatrix4(back)) > 0.5;
                    looked++;
                    if (bad) stuck++;
                    var k = which.GetValueOrDefault(key);
                    which[key] = (k.all + 1, k.bad + (bad ? 1 : 0));
                }
            }
        }
        // How much of everything round a spot is the inside of a shape: 1 in the middle of it, 0 outside.
        static double Around(BufferGeometry g, Vector3 p)
        {
            var (at, index, sum) = (g.attributes.position.array, g.index.array, 0.0);
            for (var i = 0; i + 2 < index.Length; i += 3)
            {
                int a = (int)index[i] * 3, b = (int)index[i + 1] * 3, c = (int)index[i + 2] * 3;
                double ax = at[a] - p.x, ay = at[a + 1] - p.y, az = at[a + 2] - p.z, bx = at[b] - p.x, by = at[b + 1] - p.y, bz = at[b + 2] - p.z, cx = at[c] - p.x, cy = at[c + 1] - p.y, cz = at[c + 2] - p.z;
                double la = Math.Sqrt(ax * ax + ay * ay + az * az), lb = Math.Sqrt(bx * bx + by * by + bz * bz), lc = Math.Sqrt(cx * cx + cy * cy + cz * cz);
                var det = ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
                sum += 2 * Math.Atan2(det, la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
            }
            return Math.Abs(sum) / (4 * Math.PI);
        }
        var close = (Environment.GetEnvironmentVariable("CLOSE") ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries).Select(double.Parse).ToList();
        // `EVERY=5` in front: a picture of every fifth one, to look at how something moves.
        var every = int.Parse(Environment.GetEnvironmentVariable("EVERY") ?? "30");
        for (var n = 0; n < 60 * seconds && !w.mission.ended; n++)
        {
            clock += 1000 / 60.0;
            sound.Tick(clock);
            var s = Stopwatch.StartNew();
            play.Frame(1 / 60.0);
            took.Add(s.Elapsed.TotalMilliseconds);
            sound.Settle();
            if (above && n % 6 == 0) Feet();
            if (n % 6 == 0) Noses();
            if (n % 30 == 0) Hands();
            for (; seen < w.events.Count; seen++)
            {
                var e = w.events[seen];
                if (clip && e.type == "suit") Console.WriteLine($"{e.t,6:0.0} {e.id} {e.kind} {e.phase}");
                if (clip || e.type != "suit") continue;
                had[e.phase] = had.GetValueOrDefault(e.phase) + 1;
                if (had[e.phase] == 1 || had[e.phase] == 3 && e.phase != "drip") plan.Add((w.t + wait.GetValueOrDefault(e.phase, 0.3), $"{e.phase}-{had[e.phase]}", e.id));
            }
            foreach (var (t, name, who) in plan.Where(x => x.at <= w.t).ToList())
            {
                plan.Remove((t, name, who));
                var c = w.civilians.Find(x => x.id == who);
                if (c == null) continue;
                // From in front and a little to the side, from as far as they are big.
                double a = c.yaw + (name.StartsWith("fan") || name.StartsWith("fly") || name.StartsWith("trail") ? 2.2 : 0.6), far = 4.2 * c.suit.size;
                Take(name, new Vector3(c.pos.x + Math.Sin(a) * far, c.pos.y + 1.9 * c.suit.size, c.pos.z + Math.Cos(a) * far), new Vector3(c.pos.x, c.pos.y + 0.9 * c.suit.size, c.pos.z), 14);
                Console.WriteLine($"{w.t,6:0.0} {name} {who} {c.suit.kind} {c.state} {c.suit.act}");
            }
            // `CLOSE=9,14` in front: one of each kind, from in front and near, at those seconds.
            if (close.Count > 0 && w.t >= close[0])
            {
                close.RemoveAt(0);
                foreach (var c in w.civilians.Where(c => c.suit != null && c.state == "idle").GroupBy(c => c.suit.kind).Select(k => k.OrderBy(c => c.suit.sign == null).First()).Take(9))
                    Take($"close-{w.t:00}-{c.suit.kind}", new Vector3(c.pos.x + Math.Sin(c.yaw + 0.35) * 4 * c.suit.size, c.pos.y + 1.7 * c.suit.size, c.pos.z + Math.Cos(c.yaw + 0.35) * 4 * c.suit.size), new Vector3(c.pos.x, c.pos.y + 1.1 * c.suit.size, c.pos.z), 2.2);
            }
            // The short film: what the bodycam sees, twice a second.
            if (clip && n % 60 == 0) Console.WriteLine($"{w.t,6:0.0} puddles {string.Join(" ", flecks.Lying().OrderBy(p => -p.r).Take(3).Select(p => $"{p.r:0.00}@{p.at.Y:0.00}"))} of {flecks.Lying().Count}");
            if (clip && n % every == 0) Photo.Write(System.IO.Path.Combine(folder, $"cam-{w.t:00.00}.tri"), views.scene, views.camera, views.camera.fov, above ? views.camera.position.Clone() : new Vector3(w.officer.pos.x, 0, w.officer.pos.z), 22);
            if (gun == "wheel" && w.officer.seated == true && n % every == 0 && PaidLeave.Models.SteeringGrip.On)
            {
                var rotor = views.scene.GetObjectByName("driver rotor");
                if (rotor == null || rotor.GetObjectByName("glove left") == null || rotor.GetObjectByName("glove right") == null)
                    wrong.Add("wheel has no moving grips");
                else if (Math.Abs(rotor.rotation.z - PaidLeave.Models.SteeringGrip.Angle(w.cars[0].steer)) > .001)
                    wrong.Add("spokes out of step with steering");
            }
            if (gun == "wheel" && n % every == 0 && w.cars.Count > 0) Console.WriteLine($"{w.t,6:0.00} car {w.cars[0].pos.x:0.0} {w.cars[0].pos.z:0.0} yaw {w.cars[0].yaw:0.00} speed {w.cars[0].speed:0.0} seated {w.officer.seated} weapon {w.officer.weapon}");
            if (gun != null && n % every == 0)
            {
                double a = w.officer.yaw, x = w.officer.pos.x - Math.Sin(a) * 3.4, z = w.officer.pos.z - Math.Cos(a) * 3.4, y = w.officer.pos.y;
                if (gun.EndsWith(":far")) (x, z) = (w.driver.pos.x, w.driver.pos.z);
                Take($"side-{w.t:00.00}", new Vector3(x + Math.Cos(a) * 2.6 - Math.Sin(a) * 0.4, y + 1.3, z - Math.Sin(a) * 2.6 - Math.Cos(a) * 0.4), new Vector3(x, y + 0.6, z), 14);
            }
            if (!clip && n % 900 == 600)
            {
                var all = w.civilians.Where(c => c.suit != null && c.state != "gone").ToList();
                if (all.Count == 0) continue;
                double x = all.Average(c => c.pos.x), z = all.Average(c => c.pos.z);
                Take($"all-{w.t:000}", new Vector3(x + 9, 7, z + 11), new Vector3(x, 0.5, z), 22);
                Photo.Write(System.IO.Path.Combine(folder, $"bodycam-{w.t:000}.tri"), views.scene, views.camera, views.camera.fov, new Vector3(w.officer.pos.x, 0, w.officer.pos.z), 22);
                Console.WriteLine($"{w.t,6:0.0} everybody: {all.Count}, on the ground {w.litter?.Count ?? 0}; spray left {w.officer.pepper}, holds {w.officer.weapon}");
            }
        }
        if (above) Console.WriteLine($"feet: {slid / gone:0.00} m of sliding for each metre walked ({gone:0} m); hands inside another suit {100 * inside / hands:0.0}% of the time; longest {string.Join(", ", worst.OrderBy(k => -k.Value).Take(6).Select(k => $"{k.Key} {k.Value:0.0} s"))}");
        var late = took.Skip(200).OrderBy(x => x).ToList();
        Console.WriteLine($"a picture {late.Average():0.0} ms of C#, slowest 1 in 100 {late[late.Count * 99 / 100]:0.0}; {string.Join(" ", had.Select(k => k.Key + " " + k.Value))}");
        Console.WriteLine($"the nearest any face came to the window of its suit: {-through * 100:0.0} cm ({whose})");
        Console.WriteLine($"hands in the cloth of their own suit {100 * stuck / Math.Max(1, looked):0.0}% of the time, signs {100 * through2 / Math.Max(1, signs):0.0}%: {string.Join(", ", which.Where(k => k.Value.bad > 0).OrderByDescending(k => k.Value.bad).Take(14).Select(k => $"{k.Key} {k.Value.bad}/{k.Value.all}"))}");
        Console.WriteLine("signs lean from upright: " + string.Join(", ", leaning.Select(k => $"{k.Key} {k.Value.sum / k.Value.n:0} degrees, over 40 {100.0 * k.Value.over / k.Value.n:0}%")));
        Console.WriteLine("signs: " + string.Join(", ", where.OrderByDescending(k => k.Value).Take(20).Select(k => $"{k.Key} {k.Value}")));
        foreach (var (k, v) in parts.OrderBy(k => -k.Value).Take(40)) Console.WriteLine($"{v * 100,7:0.0} {k}");
        if (through > -0.012) wrong.Add($"a face comes through the window: {whose}");
        // Eric, Jan 2 (#709): "hands are clipping through costumesa". It was 14 to 30 % of the time.
        if (looked > 200 && stuck / looked > 0.03) wrong.Add($"hands are in the cloth of their own suit {100 * stuck / looked:0.0}% of the time");
        // (The mess film begins in the middle of it: whoever comes later pops up in plain view.)
        if (mess && w.events.Any(e => e.type == "hordeSpawn" && e.t > 0)) wrong.Add("somebody appeared after the film began");
        foreach (var e in wrong.Take(5)) Console.WriteLine("BAD " + e);
        return wrong.Count;
    }

    /// Every triangle of a scene near one spot as it stands. (Grown from Shots.cs of the ragdoll work; this one has sprays in it too.)
    static class Photo
    {
        public static PaidLeave.Flecks wet;
        public static void Write(string file, Object3D scene, Object3D camera, double fov, Vector3 middle, double far)
        {
            scene.UpdateMatrixWorld(true);
            camera.UpdateWorldMatrix(true, false);
            using var to = new BinaryWriter(File.Create(file));
            var eye = camera.matrixWorld.elements;
            foreach (var e in eye) to.Write((float)e);
            to.Write((float)fov);
            var (a, v, sum) = (new[] { new Vector3(), new Vector3(), new Vector3() }, new Vector3(), new Vector3());
            bool Near(Vector3 p) => Math.Abs(p.x - middle.x) < far && Math.Abs(p.z - middle.z) < far;
            void Corner(double x, double y, double z, double r, double g, double b) { foreach (var k in new[] { x, y, z, r, g, b }) to.Write((float)k); }
            void Shape(Mesh m, Matrix4 world, Color tint)
            {
                var g = m.geometry;
                var p = g?.GetAttribute("position");
                var paint = m.All()[0];
                if (p == null || paint == null || paint.transparent && paint.opacity < 0.5 || paint is ShaderMaterial || paint.transparent && paint.map != null) return;
                var c = g.GetAttribute("color");
                var flat = paint.color ?? new Color(0x888888);
                var index = g.index;
                var n = Math.Min(index != null ? index.count : p.count, g.drawCount);
                Matrix4[] bones = null;
                if (m is SkinnedMesh skin && skin.skeleton != null)
                {
                    var back = skin.Unbind();
                    bones = skin.skeleton.bones.Select((b, i) => back.Clone().Multiply(b.matrixWorld).Multiply(skin.skeleton.boneInverses[i]).Multiply(skin.bindMatrix)).ToArray();
                }
                BufferAttribute si = bones == null ? null : g.GetAttribute("skinIndex"), sw = bones == null ? null : g.GetAttribute("skinWeight");
                for (var i = 0; i + 2 < n; i += 3)
                {
                    for (var k = 0; k < 3; k++)
                    {
                        var j = index != null ? (int)index.GetX(i + k) : i + k;
                        v.Set(p.GetX(j), p.GetY(j), p.GetZ(j));
                        if (bones != null)
                        {
                            sum.Set(0, 0, 0);
                            for (var b = 0; b < 4; b++)
                            {
                                var much = sw.array[j * 4 + b];
                                if (much > 0) sum.AddScaledVector(a[k].Copy(v).ApplyMatrix4(bones[(int)si.array[j * 4 + b]]), much);
                            }
                            v.Copy(sum);
                        }
                        a[k].Copy(v).ApplyMatrix4(world);
                    }
                    if (!a.Any(Near)) continue;
                    for (var k = 0; k < 3; k++)
                    {
                        var j = index != null ? (int)index.GetX(i + k) : i + k;
                        var (r, gr, bl) = c != null && paint.vertexColors ? (c.GetX(j), c.GetY(j), c.GetZ(j)) : (1, 1, 1);
                        Corner(a[k].x, a[k].y, a[k].z, r * flat.r * tint.r, gr * flat.g * tint.g, bl * flat.b * tint.b);
                    }
                }
            }
            void Dots(Points m)
            {
                var p = m.geometry?.GetAttribute("position");
                var paint = m.All()[0];
                if (p == null || paint?.color == null || paint.opacity < 0.02) return;
                // Nothing here is see-through: the thinner the cloud, the smaller its dots.
                var half = 0.02 + 0.12 * Math.Min(0.5, paint.opacity);
                for (var i = 0; i < Math.Min(p.count, m.geometry.drawCount); i++)
                {
                    v.FromBufferAttribute(p, i).ApplyMatrix4(m.matrixWorld);
                    if (!Near(v)) continue;
                    foreach (var (x, y) in new[] { (-1, -1), (1, -1), (1, 1), (-1, -1), (1, 1), (-1, 1) })
                        Corner(v.x + (eye[0] * x + eye[4] * y) * half, v.y + (eye[1] * x + eye[5] * y) * half, v.z + (eye[2] * x + eye[6] * y) * half, paint.color.r, paint.color.g, paint.color.b);
                }
            }
            // The road is painted by what Unity has: a grey one in its place, a hair lower.
            foreach (var (x, z) in new[] { (-1, -1), (-1, 1), (1, 1), (-1, -1), (1, 1), (1, -1) }) Corner(middle.x + x * far * 3, -0.03, middle.z + z * far * 3, 0.1, 0.1, 0.11);
            var white = new Color(0xffffff);
            void Go(Object3D o)
            {
                if (!o.visible) return;
                if (o is InstancedMesh many)
                {
                    var m = new Matrix4();
                    for (var i = 0; i < many.count; i++)
                    {
                        many.GetMatrixAt(i, m);
                        Shape(many, many.matrixWorld.Clone().Multiply(m), many.instanceColor == null ? white : new Color().SetRGB(many.instanceColor.GetX(i), many.instanceColor.GetY(i), many.instanceColor.GetZ(i)));
                    }
                }
                else if (o is Points dots) Dots(dots);
                else if (o is Line line && line.geometry?.GetAttribute("position") is { } thread && line.All()[0] is { } ink)
                {
                    // A thread, as wide as half a finger: thinner can't be seen here.
                    for (var k = 0; k + 1 < thread.count; k++)
                    {
                        Vector3 p = new Vector3(thread.GetX(k), thread.GetY(k), thread.GetZ(k)).ApplyMatrix4(line.matrixWorld), q = new Vector3(thread.GetX(k + 1), thread.GetY(k + 1), thread.GetZ(k + 1)).ApplyMatrix4(line.matrixWorld);
                        if (!Near(p)) continue;
                        var c = ink.color ?? new Color(0xffffff);
                        foreach (var (dx, dy) in new[] { (0.003, 0.0), (0.0, 0.003) })
                        {
                            Corner(p.x - dx, p.y - dy, p.z - dx, c.r, c.g, c.b); Corner(p.x + dx, p.y + dy, p.z + dx, c.r, c.g, c.b); Corner(q.x + dx, q.y + dy, q.z + dx, c.r, c.g, c.b);
                            Corner(p.x - dx, p.y - dy, p.z - dx, c.r, c.g, c.b); Corner(q.x + dx, q.y + dy, q.z + dx, c.r, c.g, c.b); Corner(q.x - dx, q.y - dy, q.z - dx, c.r, c.g, c.b);
                        }
                    }
                }
                else if (o is Mesh mesh && !(o is Line || o is LineSegments)) Shape(mesh, mesh.matrixWorld, white);
                foreach (var x in o.children) Go(x);
            }
            var liquid = new List<float>();
            Go(scene);
            Wet();
            File.WriteAllBytes(file + "w", System.Runtime.InteropServices.MemoryMarshal.AsBytes(liquid.ToArray().AsSpan()).ToArray());
            // What flies and what is wet (Flecks), with no shader: a drop is an oval, a cloud only a speck. Stream, drops and puddles go in a file of their own: march.mjs paints them as the game does.
            void Wet()
            {
                if (wet == null) return;
                System.Numerics.Vector3 N(double x, double y, double z) => new((float)x, (float)y, (float)z);
                var n = wet.DrawAir(N(-eye[12], eye[13], eye[14]), N(-eye[0], eye[1], eye[2]), N(-eye[4], eye[5], eye[6])) / 4;
                var m = wet.AirMesh;
                for (var i = 0; i < n; i++)
                {
                    var o = i * 4 * PaidLeave.Flecks.AirNumbers;
                    System.Numerics.Vector3 P(int k) => new(-m[o + k * PaidLeave.Flecks.AirNumbers], m[o + k * PaidLeave.Flecks.AirNumbers + 1], m[o + k * PaidLeave.Flecks.AirNumbers + 2]);
                    var (p0, p1, p2, p3) = (P(0), P(1), P(2), P(3));
                    var mid = (p0 + p1 + p2 + p3) / 4;
                    if (!Near(new Vector3(mid.X, mid.Y, mid.Z))) continue;
                    if (m[o + 10] < -1.5f) { for (var k = 0; k < 4 * PaidLeave.Flecks.AirNumbers; k++) liquid.Add(m[o + k]); continue; }
                    var (r, gr, bl, thick, size) = (m[o + 3], m[o + 4], m[o + 5], m[o + 6], m[o + 10]);
                    void Tri(System.Numerics.Vector3 x, System.Numerics.Vector3 y, System.Numerics.Vector3 z, float light) { foreach (var q in new[] { x, y, z }) Corner(q.X, q.Y, q.Z, r * light, gr * light, bl * light); }
                    var (ax, ay) = ((p3 - p0) / 2, (p1 - p0) / 2);
                    if (size > 0) (ax, ay) = (ax * thick * 0.25f, ay * thick * 0.25f);
                    for (var k = 0; k < 8; k++)
                        Tri(mid, mid + ax * MathF.Cos(k * 0.7854f) + ay * MathF.Sin(k * 0.7854f), mid + ax * MathF.Cos((k + 1) * 0.7854f) + ay * MathF.Sin((k + 1) * 0.7854f), k < 3 ? 1.5f : 1);
                }
            }
        }
    }
}
