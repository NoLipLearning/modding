// Is anybody's body ever in the officer's lens while he is cuffed and just after, and do the cuffs stay on and his wrists together?
// TELL=1: how far apart his wrists are (cm), picture by picture.
using System;
using System.Collections.Generic;
using System.IO;
using PaidLeave.Core;
using PaidLeave.Sim;
using PaidLeave.GameSound;
using PaidLeave.Three;
using F = PaidLeave.Front;

static partial class Program
{
    /// How near the lens is to his skin (m, under 0 is inside him): head, trunk, arms and thighs as round bars.
    static double Skin(PaidLeave.People.Bones h, Vector3 lens)
    {
        Vector3 At(Object3D o, double y = 0) { o.UpdateWorldMatrix(true, false); return o.LocalToWorld(new Vector3(0, y, 0)); }
        double Bar(Vector3 a, Vector3 b, double r)
        {
            var ab = b.Clone().Sub(a);
            var k = Math.Max(0, Math.Min(1, lens.Clone().Sub(a).Dot(ab) / Math.Max(1e-9, ab.LengthSq())));
            return lens.DistanceTo(a.Clone().AddScaledVector(ab, k)) - r;
        }
        var near = Bar(At(h.neck, 0.1), At(h.neck, PaidLeave.People.Rig.HeadY), 0.2);
        near = Math.Min(near, Bar(At(h.hips), At(h.neck), 0.17));
        foreach (var a in h.arms) near = Math.Min(near, Math.Min(Bar(At(a.sh), At(a.el), 0.07), Bar(At(a.el), At(a.hand), 0.06)));
        foreach (var l in h.legs) near = Math.Min(near, Bar(At(l.hip), At(l.knee), 0.09));
        return near;
    }

    static int Cuffs(PaidLeave.Replay.CallBook book, string content, string only)
    {
        PaidLeave.People.Poser.On = true;
        var bad = 0;
        foreach (var front in new[] { 0.0, 1.2, Math.PI })
        foreach (var far in new[] { 0.7, 1.15 })
        foreach (var way in new[] { "ground", "kneeling", "dropping", "prone", "hands_up", "struggling", "tased" })
        {
            if (only != null && only != way) continue;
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
            var call = book.Incident("traffic-stop");
            var w = WorldRules.CreateWorld(book.Level(call.level), call, new WorldOpts { seed = 2, driverMode = "comply", twists = "none", handsOn = Environment.GetEnvironmentVariable("FACING") == null ? true : (bool?)null, time = "day" });
            play.Start(w);
            var d = w.driver;
            var him = w.officer;
            var press = false;
            var since = -1.0;
            play.TestInput = i => { (i.yaw, i.pitch) = (0, -0.45); i.interact = press; };
            void Put()
            {
                him.pos = new Vec3 { x = 4.5, y = 0, z = -6 };
                him.pos.y = SharedTerrain.HeightAt(w.level, him.pos.x, him.pos.z);
                d.pos = new Vec3 { x = him.pos.x, y = him.pos.y, z = him.pos.z - far };
                d.yaw = front;
                (d.compliance, d.stayKneel) = (95, way == "kneeling");
                d.state = way == "ground" || way == "dropping" ? "standing" : way;
                if (way == "hands_up") d.handsBehind = true;
                d.t = way == "tased" ? 1.1 : 0;
                d.ragdoll = null;
            }
            double near = 9, when = 0, inside = 0, jump = 0, apart = 0;
            var bare = 0;
            Vector3 last = null, step = null;
            for (var n = 0; n < 60 * 9; n++)
            {
                clock += 1000 / 60.0;
                if (w.t < 1.5) Put();
                else if (!press)
                {
                    press = true;
                    if (way == "dropping") { d.state = "prone"; d.t = 0; }
                    if (way == "ground") { d.state = "kneeling"; d.t = 0; }
                }
                sound.Tick(clock);
                play.Frame(1 / 60.0);
                sound.Settle();
                if (!press) continue;
                views.scene.UpdateMatrixWorld();
                var lens = views.camera.GetWorldPosition(new Vector3());
                var s = Skin(views.driver.Bones, lens);
                // From the click on: both bracelets in every picture, and the wrists together until he is down.
                if (d.state == "cuffed")
                {
                    object Inside(object of, string name) => of.GetType().GetField(name, System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic).GetValue(of);
                    var rings = (Mesh[])Inside(Inside(views.driver.Dressed, "cuffs"), "rings");
                    if (rings[0]?.visible != true || rings[1]?.visible != true) bare++;
                    var h = views.driver.Bones;
                    var gap = h.L.hand.GetWorldPosition(new Vector3()).DistanceTo(h.R.hand.GetWorldPosition(new Vector3()));
                    apart = Math.Max(apart, gap);
                    if (Environment.GetEnvironmentVariable("TELL") != null) Console.Write($"{gap * 100:0} ");
                }
                // How much the lens changes its speed from one picture to the next: a jerk.
                var now = last == null ? null : lens.Clone().Sub(last);
                if (now != null && step != null) jump = Math.Max(jump, now.DistanceTo(step));
                (last, step) = (lens, now);
                if (d.state == "cuffed" && since < 0) since = w.t;
                if ((since < 0 || w.t - since < 1.1) && s < near) (near, when) = (s, since < 0 ? -1 : w.t - since);
                if (s < 0.2) inside += 1 / 60.0;
                if (since >= 0 && w.t - since > 3.5) break;
            }
            play.Stop();
            var wrong = near < 0.2 || bare > 0 || apart > 0.32;
            if (wrong) bad++;
            Console.WriteLine($"{(wrong ? "BAD " : "ok  ")}{way,-11}turned {front:0.0}, {far:0.00} m: nearest {near:0.00} m {(when < 0 ? "before they close" : $"{when:0.00} s after")}, too near for {inside:0.00} s, lens jerks {jump * 100:0.0} cm, {bare} pictures without the cuffs, wrists at most {apart * 100:0} cm apart, he is {d.state}, his head {V8.Cos(V8.Atan2(him.pos.x - d.pos.x, him.pos.z - d.pos.z) - d.yaw) * (d.state == "cuffed" && d.onFeet != true ? 1 : 0):0.0} towards the officer{(since < 0 ? " (never cuffed)" : "")}");
        }
        Console.WriteLine($"{bad} bad");
        return bad;
    }
}
