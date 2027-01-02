// Everybody's hands while they do ordinary things: standing, talking, walking, holding something, hands up, cuffed, lying. Plays a few calls with the
// real people and measures every wrist and hand in every picture. Eric, Jan 1: "how some of their hands and fingers lean doesn't make sense".
// dotnet run -c Release -- hands [call]       the numbers, and the worst moments of each kind
// SHOTS=<folder> ... hands gallery            one picture of every pose, way of folding the arms and gesture there is
// SHOTS=<folder> ... hands "bar-fight@512:3R,..."   close-ups of those moments (call@picture:person and hand, as the numbers name them), for shots.mjs
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Reflection;
using PaidLeave.Core;
using PaidLeave.GameSound;
using PaidLeave.Items;
using PaidLeave.People;
using PaidLeave.Sim;
using PaidLeave.Three;
using F = PaidLeave.Front;
using Joint = PaidLeave.People.Joint;
using Person = PaidLeave.People.Person;
using Rig = PaidLeave.People.Rig;

static class Hands
{
    /// What is played, for how long (s), and what the officer does there.
    public static readonly (string call, double secs, string how)[] Calls =
    {
        ("traffic-stop", 26, "cuff"), ("bar-fight", 40, "shoot"), ("grill-incident", 30, "watch"), ("gas-station-armed", 16, "hands"), ("noise-complaint", 16, "watch"), ("bake-sale", 16, "cuff"), ("bar-fight", 40, "crowd"),
    };
    /// Further than a wrist goes (degrees), a joint further than that in one picture, and this deep (cm) in the own body or the floor.
    const double SIDE = 30, PALM = 80, BACK = 70, TWIST = 95, SNAP = 20, DEEP = 2.5;
    static readonly string[] Faults = { "sideways", "to palm", "to back", "twist", "jump", "in body", "in floor", "palm away", "finger back", "finger shut" };
    static readonly double[] Most = { SIDE, PALM, BACK, TWIST, SNAP, DEEP, 5, 60, 15, 235 };
    const double Deg = 180 / Math.PI;

    public static object Inside(object of, string name, bool open = false) => of.GetType().GetField(name, BindingFlags.Instance | (open ? BindingFlags.Public : BindingFlags.NonPublic)).GetValue(of);

    /// More wrong hands than this and the check fails. (Before `Palms` it was 2143.)
    public const int ALLOWED = 250;
    /// And this many in other people, in 40 s of a full bar. (Before `OffWalls.OthersBy` it was 392.)
    public const int CLOSE = 70;

    /// How a hand sits on its forearm: folded over the thumb or little finger, towards the palm (+) or the back (-), and turned about its length (degrees).
    public static (double side, double fold, double twist) Bent(Quaternion q, int s)
    {
        var thumb = new Vector3(0, 0, 1).ApplyQuaternion(q);
        var palm = new Vector3(s == 0 ? -1 : 1, 0, 0).ApplyQuaternion(q);
        var dir = new Vector3(0, -1, 0).ApplyQuaternion(q);
        var all = Math.Acos(Math.Max(-1, Math.Min(1, -dir.y))) * Deg;
        var twist = Math.Abs(2 * Math.Atan2(q.y, q.w)) * Deg;
        return (Math.Asin(Math.Min(1, Math.Abs(thumb.y))) * Deg, palm.y >= 0 ? all : -all, twist > 180 ? 360 - twist : twist);
    }

    /// What somebody is doing, as far as hands go.
    public static string Doing(Person p, double speed)
    {
        var b = p.Bones;
        if (p.Poser.Limp) return speed > 0.25 ? "falling" : "lying";
        Vector3 At(Object3D o) { o.UpdateWorldMatrix(true, false); return new Vector3().SetFromMatrixPosition(o.matrixWorld); }
        if (((Mesh[])Inside(Inside(p.Dressed, "cuffs"), "rings"))[0]?.visible == true) return "cuffed";
        if (b.gun.visible) return "gun";
        if (p.Dressed.carry.Kind != null) return "holding";
        double high = At(b.hips).y - b.root.position.y, chest = At(b.neck).y - At(b.hips).y;
        if (chest < 0.25) return "lying";
        if (At(b.L.hand).y > At(b.L.sh).y && At(b.R.hand).y > At(b.R.sh).y) return "hands up";
        if (b.LL.hip.rotation.x < -1 && b.RL.hip.rotation.x < -1) return "sitting";
        if (high < 0.38) return "kneeling";
        if (speed > 2.2) return "running";
        if (speed > 0.35) return "walking";
        if ((string)Inside(Inside(p.Poser, "fold"), "kind") is { } k && ((double[])Inside(Inside(p.Poser, "fold"), "k")).Max() > 0.5) return k;
        return p.Poser.Doing?.Any(x => x != null) == true ? "gesture" : "standing";
    }

    public sealed class Found { public string what, call, who, pose; public int at; public double by; }

    /// Every fault of one hand of somebody, each as large as it is (in the order of `Faults`).
    public static double[] Faulty(Person p, int s, Quaternion was, string doing)
    {
        var arm = p.Bones.arms[s];
        var (side, fold, twist) = Bent(arm.hand.quaternion, s);
        var jump = was == null ? 0 : was.AngleTo(arm.hand.quaternion) * Deg;
        arm.hand.UpdateWorldMatrix(true, false);
        double deep = 0, floor = 0;
        foreach (var y in new[] { -0.09, -0.17, -0.25 })
        {
            var at = new Vector3(0, y * Rig.HandSize, 0.01).ApplyMatrix4(arm.hand.matrixWorld);
            floor = Math.Max(floor, Hills.Y(at.x, at.z) - at.y);
            foreach (var j in new[] { Joint.Neck, Joint.Spine, Joint.Hips, Joint.HipL, Joint.HipR, Joint.KneeL, Joint.KneeR })
            {
                var to = p.Bones[j];
                to.UpdateWorldMatrix(true, false);
                deep = Math.Max(deep, -p.Body.Depth(j, to.WorldToLocal(at.Clone())) * Rig.Scale);
            }
        }
        // Lying on his back on his own cuffed hands: nobody sees them there, and his weight is on them. 5 cm more may be pressed into him.
        if (doing == "lying" && deep > 0)
        {
            var hand = new Vector3(0, -0.17 * Rig.HandSize, 0.01).ApplyMatrix4(arm.hand.matrixWorld);
            var up = new Vector3(0, 0, 1).TransformDirection(p.Bones.spine.matrixWorld).y;
            if (up > 0.7 && hand.y - Hills.Y(hand.x, hand.z) < 0.12 && p.Bones.hips.WorldToLocal(hand).z < 0) deep = Math.Max(0, deep - 0.05);
        }
        // Hands up: the palms are for whoever he faces to see.
        var away = 0.0;
        if (doing == "hands up")
        {
            var palm = new Vector3(s == 0 ? -1 : 1, 0, 0).TransformDirection(arm.hand.matrixWorld);
            var front = new Vector3(0, 0, 1).TransformDirection(p.Bones.spine.matrixWorld);
            away = Math.Acos(Math.Max(-1, Math.Min(1, palm.Dot(front)))) * Deg;
        }
        // The fingers, when they are drawn: the joint bent furthest backwards, and the finger curled furthest (all three joints; further goes through the palm).
        double back = 0, shut = 0;
        var fingers = (PersonHands)Inside(p, "fingers");
        if (fingers.Shown)
        {
            var now = (float[])Inside(((Array)Inside(fingers, "hands")).GetValue(s), "now", true);
            for (var f = 0; f < 4; f++)
            {
                for (var j = 0; j < 3; j++) back = Math.Max(back, -now[f * 3 + j] * Deg);
                shut = Math.Max(shut, (now[f * 3] + now[f * 3 + 1] + now[f * 3 + 2]) * Deg);
            }
        }
        return new[] { side, Math.Max(0, fold), Math.Max(0, -fold), twist, jump, deep * 100, floor * 100, away, back, shut };
    }

    static readonly Joint[] Parts = { Joint.Neck, Joint.Spine, Joint.Hips, Joint.ShoulderL, Joint.ElbowL, Joint.HandL, Joint.ShoulderR, Joint.ElbowR, Joint.HandR };
    /// How deep (cm) one hand or forearm of somebody is in somebody else close by. The Mac's film of Jan 1 had a hand right through an arm in the bar.
    public static (double deep, int whom) InOthers(List<(int n, Person p)> all, Person p, int s)
    {
        double most = 0;
        var whom = -1;
        var arm = p.Bones.arms[s];
        foreach (var (n, o) in all)
        {
            if (o == p || o.Poser.Limp || o.Bones.root.position.DistanceTo(p.Bones.root.position) > 1.6) continue;
            foreach (var (j, y) in new[] { (arm.hand, -0.09), (arm.hand, -0.17), (arm.hand, -0.25), (arm.el, -0.07), (arm.el, -0.14) })
            {
                var at = new Vector3(0, y * (j == arm.hand ? Rig.HandSize : 1), 0).ApplyMatrix4(j.matrixWorld);
                foreach (var part in Parts)
                {
                    var d = -o.Body.Depth(part, o.Bones[part].WorldToLocal(at.Clone())) * Rig.Scale * 100;
                    if (d > most) (most, whom) = (d, n);
                }
            }
        }
        return (most, whom);
    }

    public static void Count(Dictionary<(string, int), (int n, int bad, double worst)> all, List<Found> found, string call, int n, string who, string doing, double[] by, string pose)
    {
        for (var i = 0; i < by.Length; i++)
        {
            all.TryGetValue((doing, i), out var c);
            var bad = by[i] > Most[i];
            all[(doing, i)] = (c.n + 1, c.bad + (bad ? 1 : 0), Math.Max(c.worst, by[i]));
            if (bad) found.Add(new Found { what = doing + ", " + Faults[i], call = call, at = n, who = who, by = by[i], pose = pose });
        }
    }

    public static int Tell(Dictionary<(string, int), (int n, int bad, double worst)> all, List<Found> found, SortedDictionary<string, List<string>> some)
    {
        Console.WriteLine($"{"",-12}{"hands",8}  " + string.Join("", Faults.Select((f, i) => $"{$"{f} >{Most[i]:0}",17}")));
        foreach (var g in all.GroupBy(x => x.Key.Item1).OrderBy(g => g.Key, StringComparer.Ordinal))
            Console.WriteLine($"{g.Key,-12}{g.First().Value.n,8}  " + string.Join("", g.OrderBy(x => x.Key.Item2).Select(x => $"{$"{x.Value.bad} ({x.Value.worst:0})",17}")));
        foreach (var g in found.GroupBy(f => f.what).OrderBy(g => g.Key, StringComparer.Ordinal))
        {
            // The worst of each person, not fifty pictures of the same moment.
            var worst = g.GroupBy(f => (f.call, f.who)).Select(x => x.OrderByDescending(f => f.by).First()).OrderByDescending(f => f.by).Take(4);
            Console.WriteLine($"  {g.Key}: " + string.Join("; ", worst.Select(f => $"{f.call}@{f.at}:{f.who} {f.by:0} {f.pose}")));
        }
        foreach (var (k, v) in some) Console.WriteLine($"  some {k}: {string.Join(",", v)}");
        // Falls are `wrists`' business, and a limp hand flops.
        return all.Where(x => x.Key.Item1 != "falling").Sum(x => x.Value.bad);
    }

    /// Two pictures of a hand: the whole person from the front, and close by.
    public static void Shoot(string file, Object3D scene, Person p, int s)
    {
        var (root, arm) = (p.Bones.root, p.Bones.arms[s]);
        var hand = new Vector3(0, -0.12, 0).ApplyMatrix4(arm.hand.matrixWorld);
        var mid = new Vector3().SetFromMatrixPosition(p.Bones.spine.matrixWorld);
        var ahead = new Vector3(0, 0, 1).TransformDirection(p.Poser.Limp ? p.Bones.spine.matrixWorld : root.matrixWorld);
        var left = new Vector3(s == 0 ? 1 : -1, 0, 0).TransformDirection(p.Poser.Limp ? p.Bones.spine.matrixWorld : root.matrixWorld);
        void Take(string name, Object3D scene, Vector3 at, Vector3 from, double fov)
        {
            var eye = new PerspectiveCamera(fov, 16.0 / 9, 0.05, 50);
            eye.position.Copy(from);
            eye.position.y = Math.Max(Hills.Y(from.x, from.z) + 0.12, eye.position.y);
            var way = eye.position.Clone().Sub(at);
            eye.LookAt(eye.position.Clone().Add(way));
            eye.UpdateMatrixWorld(true);
            Shots.Write($"{file}-{name}.tri", scene, eye, fov, mid, 1.1);
        }
        var low = p.Poser.Limp || mid.y - Hills.Y(mid.x, mid.z) < 0.5;
        var up = new Vector3(0, low ? 1.6 : 0.35, 0);
        Take("a", scene, mid, mid.Clone().AddScaledVector(ahead, low ? 0.8 : 2.4).AddScaledVector(left, 1.1).Add(up), 42);
        Take("b", root, hand, hand.Clone().AddScaledVector(ahead, low ? 0.25 : 0.62).AddScaledVector(left, 0.45).Add(up.MultiplyScalar(low ? 0.4 : 0.6)), 34);
    }
}

static partial class Program
{
    /// A man and a woman in turn, in everything there is to do with one's arms.
    static int HandGallery(string folder)
    {
        var scene = new PaidLeave.Three.Scene();
        var people = new[] { new Person(new PaidLeave.Sculpting.Look { skin = 0xc98e62, top = 0x3a6ea5, bottom = 0x333344, hair = 0x3a2a1a }, scene), new Person(new PaidLeave.Sculpting.Look { skin = 0xe0ac86, top = 0xa53a5e, bottom = 0x334433, hair = 0x6a4a2a, woman = true }, scene) };
        var n = 0;
        void One(string name, List<double> pose, LifeInput f, Action<List<double>, double> lay, double vx = 0)
        {
            var p = people[n++ % 2];
            foreach (var q in people) q.Bones.root.visible = q == p;
            var t0 = n * 100.0;
            for (var i = 0; i <= 50; i++)
            {
                var t = t0 + i / 60.0;
                var a = new List<double>(pose);
                lay?.Invoke(a, i / 50.0);
                (f.t, f.z, f.yaw) = (t, vx * i / 60.0, 0);
                p.Bones.root.position.Set(0, 0, f.z);
                p.Bones.root.rotation.Set(0, 0, 0);
                FaceRig.LookFrom(p.Bones.root.position, new Vector3(0, 0, 1), 0, t);
                p.ApplyLivePose(a, f);
                p.Update(t);
            }
            scene.UpdateMatrixWorld(true);
            var flat = Math.Abs(pose[PoseKey.HipsX]) > 0.6;
            var at = new Vector3(0, flat ? 0.3 : pose[0] < 0.7 ? 0.75 : 1.0, f.z + (flat ? pose[PoseKey.HipsX] > 0 ? 0.5 : -0.5 : 0.1));
            var eye = new PerspectiveCamera(flat ? 46 : 34, 16.0 / 9, 0.05, 50);
            eye.position.Set(0.9, at.y + (flat ? 1.5 : 0.45), at.z + (flat ? 0.9 : 1.7));
            eye.LookAt(eye.position.Clone().Add(eye.position.Clone().Sub(at)));
            eye.UpdateMatrixWorld(true);
            Shots.Write(System.IO.Path.Combine(folder, $"{n:000}-{name}.tri"), scene, eye, eye.fov, at, 3);
        }
        foreach (var (name, pose) in SkeletonRules.POSES) One(name, pose, new LifeInput { who = "x" }, null);
        One("walk", SkeletonRules.POSES["idle"], new LifeInput { who = "x" }, null, 1.3);
        One("running", SkeletonRules.POSES["run"], new LifeInput { who = "x" }, null, 4.2);
        foreach (var fold in new[] { "foldArms", "hugSelf", "holdL", "holdR" }) One("fold-" + fold, SkeletonRules.POSES["idle"], new LifeInput { who = "x", folded = fold }, null);
        foreach (var (name, b) in BeatDefs.BEAT_DEFS)
            if (b.arm != null)
            {
                var hands = Beats.BeatHands(name);
                // Up to where the stroke lands, and a little on.
                One("do-" + name, SkeletonRules.POSES["idle"], new LifeInput { who = "x", fingers = new List<string> { hands[0] ? name : null, hands[1] ? name : null } }, (a, u) => Beats.LayBeat(a, name, u * (b.hit + 0.15)));
            }
        return 0;
    }

    static int EverybodysHands(PaidLeave.Replay.CallBook book, string content, string only)
    {
        Poser.On = true;
        if (only == "gallery") return HandGallery(Environment.GetEnvironmentVariable("SHOTS"));
        var shots = Environment.GetEnvironmentVariable("SHOTS");
        var wanted = new HashSet<(string call, int at, string who)>();
        if (shots != null && only != null)
            foreach (var x in only.Split(','))
                wanted.Add((x[..x.IndexOf('@')], int.Parse(x[(x.IndexOf('@') + 1)..x.IndexOf(':')]), x[(x.IndexOf(':') + 1)..]));
        var all = new Dictionary<(string, int), (int, int, double)>();
        var found = new List<Hands.Found>();
        var some = new SortedDictionary<string, List<string>>(StringComparer.Ordinal);
        var intoOthers = 0;
        var clockOf = System.Diagnostics.Stopwatch.StartNew();
        foreach (var (call, secs, how0) in Hands.Calls)
        {
            if (wanted.Count > 0 ? !wanted.Any(x => x.call == call) : only != null && only != call) continue;
            var how = Environment.GetEnvironmentVariable("HOW") ?? how0;
            answers.Clear();
            Play play = null;
            var sound = new Engine(new Quiet(), new Random(1).NextDouble, new Desk.Numbers(1, 0));
            var clock = 0.0;
            var deps = new PlayDeps
            {
                renderer = Make<IPlayRenderer>("renderer"), settings = new F.Settings(), hints = new Learned(), sound = sound,
                random = new Random(2).NextDouble, now = () => clock, show = (o, t, anew) => { },
            };
            var flecks = new PaidLeave.Flecks();
            var effects = new EffectsLent(flecks, new PaidLeave.Billows(flecks));
            effects.Install();
            PaidLeave.Town.Loose.level = id => SharedLevel.LoadLevel(Json.Read(File.ReadAllText(System.IO.Path.Combine(content, "levels", id + ".json"))));
            var views = new PaidLeave.Core.Views(book.Level("route9"), 8, new PeopleMaker(), sound.Mouths, () => play?.World, effects.Lent);
            var gore = new Gore(views.scene, () => 1, () => views.level.root, () => views.camera.GetWorldPosition(new Vector3()), () => effects.Solids, flecks);
            PlayLinks.Connect(deps, views, new PaidLeave.Views.ChestRig(views.camera), gore, new PaidLeave.Views.TaserWires(views.scene), new PaidLeave.Views.SprayMist(views.scene, views.camera, effects.Mist), deps.renderer);
            HoldsLink.Install(() => play?.World);
            play = new Play(deps);
            var incident = book.Incident(call);
            var w = WorldRules.CreateWorld(book.Level(incident.level), incident, new WorldOpts { seed = int.Parse(Environment.GetEnvironmentVariable("SEED") ?? (how == "crowd" ? "1" : "5")), driverMode = how == "shoot" ? "fight" : "comply", twists = "none", handsOn = true, time = "day" });
            play.Start(w);
            var todo = new List<(double at, Action<PlayerInput> what)> { (3, i => i.ask = "why"), (6, i => i.command = "license"), (9, i => i.command = "out"), (12, i => i.command = "hands") };
            if (how == "shoot") todo = new() { (4, i => i.command = "hands"), (7, i => i.weapon = 1), (9, i => i.fire = true), (9.4, i => i.fire = true), (9.8, i => i.fire = true), (11, i => i.weapon = 0), (13, i => i.command = "hands") };
            if (how == "hands") todo = new() { (3, i => i.command = "hands"), (8, i => i.command = "knees") };
            if (how is "watch" or "crowd") todo = new() { (6, i => i.command = "hands") };
            play.TestInput = i =>
            {
                double dx = w.driver.pos.x - w.officer.pos.x, dz = w.driver.pos.z - w.officer.pos.z, far = Math.Sqrt(dx * dx + dz * dz);
                i.yaw = Math.Atan2(-dx, -dz);
                i.pitch = Math.Atan2(-0.1, Math.Max(far, 0.5));
                i.move = new XZ { x = 0, z = far > (how == "cuff" && w.t > 14 ? 0.9 : how is "watch" or "crowd" ? 4 : 2) ? 1 : 0 };
                i.aim = how == "shoot" && w.t > 7.5 && w.t < 11;
                i.interact = how == "cuff" && w.t > 15;
                while (todo.Count > 0 && w.t >= todo[0].at) { todo[0].what(i); todo.RemoveAt(0); }
            };
            var was = new Dictionary<Person, (Quaternion[] q, Vector3 at, double speed)>();
            var last = new Dictionary<string, int>();
            var through = new SortedDictionary<string, (int n, int from, double deep)>(StringComparer.Ordinal);
            for (var n = 0; n < secs * 60; n++)
            {
                clock += 1000 / 60.0;
                sound.Tick(clock);
                play.Frame(1 / 60.0);
                sound.Settle();
                var who = -1;
                foreach (var h in views.People())
                {
                    who++;
                    if (h is not Person p || !p.Bones.root.visible) continue;
                    if (wanted.Count > 0)
                    {
                        if (!wanted.Any(x => x.call == call && x.who.TrimEnd('L', 'R') == $"{who}" && x.at - n is >= 0 and < 60)) continue;
                        // Real fingers, as somebody close by would see them.
                        FaceRig.LookFrom(p.Bones.root.position, new Vector3(0, 0, 1), 0, w.t);
                        var fingers = Hands.Inside(p, "fingers");
                        var lastly = fingers.GetType().GetField("last", BindingFlags.Instance | BindingFlags.NonPublic);
                        lastly.SetValue(fingers, (double)lastly.GetValue(fingers) - 1 / 60.0);
                        p.Update(play.World.t);
                        foreach (var s in new[] { 0, 1 })
                            if (wanted.Contains((call, n, $"{who}{"LR"[s]}"))) { views.scene.UpdateMatrixWorld(true); Hands.Shoot(System.IO.Path.Combine(shots, $"{call}@{n:0000}-{who}{"LR"[s]}"), views.scene, p, s); }
                        continue;
                    }
                    var at = new Vector3().SetFromMatrixPosition(p.Bones.hips.matrixWorld);
                    var (q, from, speed) = was.TryGetValue(p, out var o) ? o : (null, null, 0);
                    if (from != null && from.DistanceTo(at) > 1) q = null;
                    speed += ((from == null ? 0 : Math.Min(8, from.DistanceTo(at) * 60)) - speed) * 0.15;
                    var doing = Hands.Doing(p, speed);
                    var now = new[] { p.Bones.L.hand.quaternion.Clone(), p.Bones.R.hand.quaternion.Clone() };
                    if (p.Bones.root.position.y > -2)
                    for (var s = 0; s < 2; s++)
                    {
                        var by = Hands.Faulty(p, s, q?[s], doing);
                        var does = p.Poser.Doing?[s];
                        // (Only for how close they stand together.)
                        if (how == "crowd") continue;
                        Hands.Count(all, found, call, n, $"{who}{"LR"[s]}", doing, by, $"{does} {p.Dressed.carry.Kind}".Trim());
                        // One of each now and then, to look at.
                        var key = does == null ? p.Dressed.carry.Kind is { } c ? "holding " + c : doing : "doing " + does;
                        if (s == n / 7 % 2 && (!last.TryGetValue(key, out var l) || n - l > 200))
                        {
                            last[key] = n;
                            if (!some.TryGetValue(key, out var list)) some[key] = list = new List<string>();
                            if (list.Count < 6) list.Add($"{call}@{n}:{who}{"LR"[s]}");
                        }
                    }
                    was[p] = (now, at, speed);
                }
                if (wanted.Count > 0 || n == 0) continue;
                var near = views.People().Select((h, i) => (i, p: h as Person)).Where(x => x.p != null && x.p.Bones.root.visible && x.p.Bones.root.position.y > -2).ToList();
                foreach (var (i, p) in near)
                    for (var s = 0; s < 2 && !p.Poser.Limp; s++)
                    {
                        var (deep, whom) = Hands.InOthers(near, p, s);
                        if (deep < 2.5) continue;
                        if (Environment.GetEnvironmentVariable("PAIR") is { } one && one == $"{i}{"LR"[s]}") Console.WriteLine($"    PAIR {n} {deep:0.0} in {whom} doing {p.Poser.Doing?[s]} / {views.People().Select(h => h as Person).ElementAt(whom)?.Poser.Doing?[0]} {views.People().Select(h => h as Person).ElementAt(whom)?.Poser.Doing?[1]} apart {p.Bones.root.position.DistanceTo((views.People().ElementAt(whom) as Person).Bones.root.position):0.00}");
                        if (how == "crowd") intoOthers++;
                        var pair = $"{i}{"LR"[s]} in {whom}";
                        through.TryGetValue(pair, out var t);
                        through[pair] = (t.n + 1, deep > t.deep ? n : t.from, Math.Max(t.deep, deep));
                    }
            }
            play.Stop();
            if (through.Count > 0) Console.WriteLine("  through somebody else: " + string.Join("; ", through.Select(x => $"{x.Key} {x.Value.n} pictures, {x.Value.deep:0} cm at {x.Value.from}")));
            Console.WriteLine($"{call}: {was.Count} people, medics {w.ems?.ToString() != null}, suspect {w.driver.state}, {clockOf.Elapsed.TotalSeconds:0} s so far");
        }
        if (wanted.Count > 0) return 0;
        var wrong = Hands.Tell(all, found, some);
        Console.WriteLine($"{(wrong <= Hands.ALLOWED ? "ok " : "BAD")} {wrong} hands are wrong (at most {Hands.ALLOWED})");
        if (only != null) return wrong <= Hands.ALLOWED ? 0 : 1;
        Console.WriteLine($"{(intoOthers <= Hands.CLOSE ? "ok " : "BAD")} hands or forearms more than 2.5 cm in somebody who stands close by, in the bar: {intoOthers} (at most {Hands.CLOSE})");
        return wrong <= Hands.ALLOWED && intoOthers <= Hands.CLOSE ? 0 : 1;
    }
}
