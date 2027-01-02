using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Items;
using PaidLeave.People;
using PaidLeave.Three;
using Mesh = PaidLeave.Three.Mesh;
using Group = PaidLeave.Three.Group;

/// What a march leaves in the road, how its people go home, and how it looks from far off.
static class Crowd
{
    public static void Shots(Action<string, double[], double[], double, int, int, Action<Group>> shot)
    {
        var all = Inflatable.KINDS;
        void Lie(Group g, IEnumerable<Litter> what) => new LitterView(g).Apply(what.ToList());
        shot("litter", new[] { 0, 3.6, 6.2 }, new[] { 0, 0, 0.1 }, 42, 1800, 1000, g => Lie(g, all.Select((k, i) => new Litter { item = "limp:" + k + (i % 2 == 1 ? ":" + i % 5 : ""), x = (i % 5 - 2) * 1.9 + i / 5 * 0.9, z = i / 5 * 3 - 1.7, ry = i * 0.15 })));
        shot("litter-low", new[] { 0, 1.6, 3.4 }, new[] { 0, 0.1, -0.5 }, 50, 1800, 800, g =>
        {
            Lie(g, new[] { new Litter { item = "limp:cow", x = -1.5, z = -0.3, ry = 0.3 }, new Litter { item = "limp:lobster:3", x = 1.5, z = -0.8, ry = -0.5 }, new Litter { item = Placards.Kind(0), x = 0.1, z = 0.6, ry = 0.2 }, new Litter { item = Placards.Kind(4), x = -0.1, z = -1.2, ry = -0.6 }, new Litter { item = Placards.Kind(10), x = 2.6, z = 1, ry = 0.5 } });
            Program.Somebody(g, 0.5, -2.6, 0.2, 3, new string[0]);
        });
        // Head over heels, as the rules turn them: one number that only grows.
        shot("roll", new[] { 0, 1.7, 8.6 }, new[] { 0, 0.9, 0 }, 30, 1800, 620, g =>
        {
            for (var i = 0; i < 6; i++)
            {
                var spin = i * Math.PI / 3 + (i == 5 ? Math.PI * 6 : 0);
                var h = Program.Somebody(g, (i - 2.5) * 2, 0, 1.2, i, new[] { "suit:" + all[i] });
                Roll(h, spin, (i - 2.5) * 2, 1.2);
            }
        });
        shot("big", new[] { 0, 1.9, 9.6 }, new[] { 0, 1.7, 0 }, 34, 1500, 900, g =>
        {
            for (var i = 0; i < 2; i++)
            {
                var h = Program.Somebody(g, i * 3.4 - 2.4, 0, 0.25 - i * 0.6, i, new[] { "suit:" + all[i * 8] });
                h.Bones.root.scale.SetScalar(Rig.Scale * 2);
                Inflatable.Show(h.Dressed.carry, 1, 0, 0.4);
            }
            Program.Officer(g, 0, 3.1, 0.6, -0.9, RiotGear.ALL.Take(4).ToArray());
        });
        // The officers' arms next to an ordinary person's (on the right), and the player's own through the bodycam.
        void Reach(double[] p) { (p[PoseKey.ShLx], p[PoseKey.ElL], p[PoseKey.ShRx], p[PoseKey.ElR]) = (-1.3, -0.5, -1.3, -0.5); }
        foreach (var (name, yaw) in new[] { ("arms-front", 0.0), ("arms-side", 1.3), ("arms-back", Math.PI - 0.4) }) shot(name, new[] { 0, 1.3, 5.0 }, new[] { 0, 0.85, 0.0 }, 30, 1900, 900, g =>
        {
            for (var i = 0; i < 5; i++) Program.Officer(g, i, (i - 2.5) * 0.85, 0, yaw, new string[0], i == 3 ? "run" : "idle", i == 1 ? Reach : null);
            Program.Somebody(g, 2.15, 0, yaw, 4, new string[0]);
        });
        // The riot arm guards from every side, arms down, held out and hitting.
        shot("arms-riot", new[] { 0, 1.3, 5.0 }, new[] { 0, 0.85, 0.0 }, 30, 1900, 900, g =>
        {
            for (var i = 0; i < 6; i++) Program.Officer(g, i % 5, (i - 2.5) * 0.85, 0, new[] { 0, 0.4, 1.3, -1.3, Math.PI - 0.4, 0.3 }[i], RiotGear.ALL.Take(5).ToArray(), "idle", i == 1 || i == 3 ? Reach : null);
        });
        void Own(string name, Action<PaidLeave.Views.ChestRig> play) => shot(name, new[] { 0, 1.5, 4.0 }, new[] { 0, 1.5, 0.0 }, 74, 1600, 900, g =>
        {
            Program.Somebody(g, 0.2, 1.6, 0, 4, new string[0]);
            var cam = new PerspectiveCamera(74, 16 / 9.0, 0.03, 300);
            cam.position.Set(0, 1.5, 4);
            g.Add(cam);
            var chest = new PaidLeave.Views.ChestRig(cam);
            for (var i = 0; i < 60; i++) play(chest);
        });
        foreach (var (name, tool) in new[] { ("own-arms-pistol", 1), ("own-arms-taser", 2), ("own-arms-long", 4) }) Own(name, c => c.Set(tool, 1, 0, 0, 0, false, 0, 1 / 60.0));
        Own("own-arms-shove", c => { c.Set(0, 0, 0, 0, 0, false, 0, 1 / 60.0); c.Shove(0.15); });
        // How high the hips have to be for each turn so that nothing of them is under the road.
        if (Environment.GetEnvironmentVariable("ROLL") != null)
            for (var i = 0; i < 24; i++)
            {
                var need = "";
                foreach (var k in all)
                {
                    var g = new Group();
                    var h = Program.Somebody(g, 0, 0, 0, 1, new[] { "suit:" + k });
                    Roll(h, i * Math.PI / 12, 0, 0, false);
                    g.UpdateMatrixWorld(true);
                    var low = 9.0;
                    var v = new Vector3();
                    foreach (var w in h.Dressed.carry.Worn) w.Traverse(o => { if (o is Mesh m && m.visible && m.geometry.attributes.position is { } p) for (var n = 0; n < p.count; n++) low = Math.Min(low, v.FromBufferAttribute(p, n).ApplyMatrix4(m.matrixWorld).y); });
                    need += $" {0.62 - low / Rig.Scale:0.00}";
                }
                Console.WriteLine($"{i * 15,4}:{need}");
            }
        // Out of it again: the same person before, in it, and after.
        shot("shed", new[] { 0, 1.5, 5.4 }, new[] { 0, 0.95, 0 }, 30, 1300, 760, g =>
        {
            for (var i = 0; i < 3; i++)
            {
                var h = Program.Somebody(g, (i - 1) * 1.5, 0, 0.2, 5, i == 0 ? new string[0] : new[] { "suit:duck" });
                if (i == 2) Program.Stand(h, 1.5, 0, 0.2, new string[0], "idle", null, 5);
                Console.WriteLine($"  spine at {Height(h):0.000}");
            }
            Lie(g, new[] { new Litter { item = "limp:duck", x = 1.9, z = 1.2, ry = 0.4 } });
        });
        // Top: the good ones; middle: the plain ones of somebody with a body; bottom: one plain shape for a whole person.
        shot("far", new[] { 0, 2.9, 14.5 }, new[] { 0, 2.6, 0 }, 30, 1800, 1000, g =>
        {
            for (var i = 0; i < 9; i++)
                for (var j = 0; j < 3; j++)
                {
                    double x = (i - 4) * 1.35, y = (2 - j) * 2.15;
                    if (j == 2) { var m = Inflatable.Whole(all[i], i); m.position.Set(x, y, 0); m.rotation.y = 0.2; m.scale.SetScalar(Rig.Scale); g.Add(m); continue; }
                    var up = new Group();
                    up.position.y = y;
                    g.Add(up);
                    Inflatable.Show(Program.Somebody(up, x, 0, 0.2, i, new[] { Inflatable.Name(all[i], i) }).Dressed.carry, 1, 0, 0, 0, j > 0);
                }
        });
        foreach (var k in new[] { "duck", "donut" })
        {
            int Count(Object3D o) { var n = 0; o.Traverse(x => { if (x is Mesh m && x.visible) n += m.geometry.index?.count / 3 ?? m.geometry.attributes.position.count / 3; }); return n; }
            var g = new Group();
            var h = Program.Somebody(g, 0, 0, 0, 1, new[] { "suit:" + k });
            int Worn() => h.Dressed.carry.Worn.Sum(Count);
            var near = Worn();
            Inflatable.Show(h.Dressed.carry, 1, 0, 0, 0, true);
            Console.WriteLine($"  {k}: {near} triangles near, {Worn()} plain, {Count(Inflatable.Whole(k, 0))} whole, {Count(Inflatable.Limp("limp:" + k))} on the ground");
        }
    }
    static double Height(IPerson h) { var v = new Vector3(); h.Dressed.carry.Worn.FirstOrDefault()?.parent.GetWorldPosition(v); return v.y / Rig.Scale; }
    static void Roll(IPerson h, double spin, double x, double yaw, bool up = true)
    {
        var p = PaidLeave.Sim.SkeletonRules.POSES["idle"].ToArray();
        p[0] = 0.62;
        if (up) p[0] = 0.92 + 0.36 * Math.Cos(spin - 2.53);
        (p[1], p[2], p[12], p[14], p[13], p[15]) = (spin, 0.5, -1.2, -1.2, 1.4, 1.4);
        (p[6], p[7], p[8], p[9], p[10], p[11]) = (-1.1, 1.1, -0.9, -1.1, -1.1, -0.9);
        for (var k = 0; k < 20; k++)
        {
            var t = 6 + k / 30.0;
            h.ApplyLivePose(p, new LifeInput { t = t, x = x, z = 0, yaw = yaw, voice = 0 });
            h.Bones.root.UpdateMatrixWorld(true);
            h.Update(t);
        }
    }
}
