using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using PaidLeave.Items;
using PaidLeave.People;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using PaidLeave.Town;
using Mesh = PaidLeave.Three.Mesh;
using Group = PaidLeave.Three.Group;

/// Pictures of people and what they wear, made by the game's own C# without Unity. `dotnet run -c Release -- <folder> [which ...]`, then `node show.mjs <folder>`.
static class Program
{
    static readonly PeopleMaker people = new PeopleMaker();
    static readonly string[] HAIR = { "short", "long", "bun", "curly", "bald", "bob", "buzz", "set" };

    public static IPerson Somebody(Object3D on, double x, double z, double yaw, int i, string[] wear, string pose = "idle", string face = null, double t = 3)
    {
        return Stand(people.Make(Dress(i), on), x, z, yaw, wear, pose, face, t, Out);
    }
    static PaidLeave.Sculpting.Look Dress(int i)
    {
        var skins = new[] { 0xd9a47c, 0x5c3a26, 0xe0b896, 0x8a5a3c, 0xc59374 };
        return new PaidLeave.Sculpting.Look { skin = skins[i % 5], top = 0x5a6a8a + i * 4093, bottom = 0x2a3550, hair = new[] { 0x2a2018, 0x14110f, 0x8a4a22, 0xb8b4a8 }[i % 4], hairdo = HAIR[i % 8], woman = i % 2 == 1 };
    }
    /// Arms out: nobody in one of these gets them down.
    static void Out(double[] p) { p[PoseKey.ShLz] = Math.Max(p[PoseKey.ShLz], 0.85); p[PoseKey.ShRz] = Math.Min(p[PoseKey.ShRz], -0.85); }
    public static IPerson Stand(IPerson h, double x, double z, double yaw, string[] wear, string pose, string face, double t, Action<double[]> bend = null)
    {
        var p = PaidLeave.Sim.SkeletonRules.POSES[pose].ToArray();
        bend?.Invoke(p);
        for (var k = 0; k < 30; k++)
        {
            var now = t + k / 30.0;
            h.Bones.root.position.Set(x, 0, z);
            h.Bones.root.rotation.Set(0, yaw, 0);
            h.Dressed.carry.Wear(wear.ToList());
            h.ApplyLivePose(p, new LifeInput { t = now, x = x, z = z, yaw = yaw, lookAt = new Seen { x = x + Math.Sin(yaw) * 5, z = z + Math.Cos(yaw) * 5, y = 1.3 }, eyes = 1.4, voice = 0 });
            h.Bones.root.UpdateMatrixWorld(true);
            h.SetFace(new FaceInput { mood = face, opening = 0, eyes = 0, t = now });
            h.Update(now);
        }
        return h;
    }
    public static IPerson Officer(Object3D on, int seat, double x, double z, double yaw, string[] wear, string pose = "idle", Action<double[]> bend = null, Group tool = null)
    {
        var h = Stand(people.Make(PaidLeave.Views.OfficerLooks.OfficerLook(seat), on), x, z, yaw, wear, pose, null, 3, bend);
        if (tool != null) { h.Bones.gun.visible = true; h.Bones.gun.Clear(); h.Bones.gun.Add(tool); }
        RiotGear.Steady(h.Dressed.carry, yaw);
        return h;
    }

    static void Guarding(double[] p) { (p[PoseKey.ShLx], p[PoseKey.ShLz], p[PoseKey.ElL]) = (-0.75, 0.25, -1.0); (p[PoseKey.ShRx], p[PoseKey.ElR]) = (-0.9, -0.6); }
    static void Main(string[] args)
    {
        var to = args[0];
        Directory.CreateDirectory(to);
        bool Want(string n) => args.Length < 2 || args.Skip(1).Contains(n);
        void Shot(string name, double[] eye, double[] at, double fov, int w, int h, Action<Group> fill)
        {
            if (!Want(name)) return;
            var g = new Group();
            fill(g);
            Scene.Write(g, eye, at, fov, w, h, System.IO.Path.Combine(to, name + ".json"));
            Console.WriteLine(name);
        }
        var all = Inflatable.KINDS;
        Crowd.Shots(Shot);
        Shot("suits-front", new[] { 0, 1.7, 7.4 }, new[] { 0, 1.0, 0.0 }, 32, 1800, 640, g => { for (var i = 0; i < all.Length; i++) Somebody(g, (i - 4) * 1.2, 0, (4 - i) * 0.04, i, new[] { Inflatable.Name(all[i], i) }, i % 2 == 0 ? "idle" : "agitated"); });
        Shot("suits-back", new[] { 0, 1.7, 7.4 }, new[] { 0, 1.0, 0.0 }, 32, 1800, 640, g => { for (var i = 0; i < all.Length; i++) Somebody(g, (i - 4) * 1.2, 0, Math.PI + 0.5, i, new[] { "suit:" + all[i] }); });
        Shot("air", new[] { 0, 1.7, 7.4 }, new[] { 0, 1.0, 0.0 }, 32, 1800, 640, g =>
        {
            var air = new[] { 0, 0.25, 0.5, 0.75, 1, 1.2, 1.5 };
            for (var i = 0; i < 7; i++) Inflatable.Show(Somebody(g, (i - 3) * 1.45, 0, 0.3, i, new[] { "suit:" + all[i == 6 ? 0 : 5] }, "idle", "pain").Dressed.carry, air[i], i >= 4 ? (i - 4) * 0.45 : 0);
        });
        Shot("sick", new[] { 0, 1.45, 6.6 }, new[] { 0, 1.05, 0.0 }, 30, 1800, 760, g =>
        {
            var at = new[] { 0, 0.08, 0.2, 0.45, 0.7, 1 };
            for (var i = 0; i < 6; i++) Inflatable.Show(Somebody(g, (i - 2.5) * 1.25, 0, (2.5 - i) * 0.08, i, new[] { Inflatable.Name(all[new[] { 8, 0, 3, 5, 4, 1 }[i]], i) }, "idle", "pain").Dressed.carry, 1, i == 0 ? 0.9 : 0, at[i], i == 0 ? 0.5 : 0);
        });
        // The same suit from every side, and in every way people end up: full, then limp.
        void Round(string name, string[] kinds, double air) => Shot(name, new[] { 0, 2.0, 8.6 }, new[] { 0, 0.9, 0.0 }, 30, 1800, 1000, g =>
        {
            var poses = new[] { "idle", "run", "shoved", "assist", "down", "agitated" };
            for (var i = 0; i < 12; i++)
            {
                var h = Somebody(g, (i % 6 - 2.5) * 1.35, i < 6 ? -1.3 : 1.3, i * Math.PI / 3 + (i < 6 ? 0 : 0.5), i, new[] { Inflatable.Name(kinds[i % kinds.Length], i) }, i < 6 ? "idle" : poses[i - 6], "pain");
                Inflatable.Show(h.Dressed.carry, air, 0, i % 4 == 0 ? 0.7 : 0);
            }
        });
        Round("round-full", new[] { "duck", "cow", "frog", "donut" }, 1);
        Round("round-limp", new[] { "pigeon", "lobster", "frog", "donut", "pickle", "cow" }, 0.1);
        Round("round-half", new[] { "axolotl", "cactus", "frog", "donut", "duck", "pickle" }, 0.5);
        Shot("shield", new[] { 1.5, 1.35, 2.2 }, new[] { 0.1, 0.95, 0.0 }, 34, 1800, 900, g =>
        {
            Officer(g, 0, -0.75, 0, 0.3, RiotGear.ALL, "idle", Guarding);
            Officer(g, 1, 0.45, 0, -1.9, RiotGear.ALL, "idle", Guarding);
        });
        Shot("march", new[] { -0.6, 1.25, 7.0 }, new[] { 0.1, 1.05, 0.0 }, 40, 1700, 956, g =>
        {
            void Up(double[] p) { Out(p); (p[PoseKey.ShRx], p[PoseKey.ShRz], p[PoseKey.ElR]) = (-0.75, -0.95, -0.95); }
            for (var i = 0; i < 17; i++)
            {
                double x = (i % 6 - 2.5) * 1.5 + (i / 6 % 2) * 0.7, z = -1.2 - i / 6 * 1.7;
                var h = people.Make(Dress(i), g);
                h.Dressed.carry.Hold(i % 3 == 1 ? null : Placards.Kind(i * 5));
                Stand(h, x, z, 0.25 - x * 0.06 + (i % 4 - 1.5) * 0.15, new[] { "suit:" + all[(i * 3 + i / 8) % 8] }, "idle", i % 5 == 0 ? "pain" : null, 3, i % 3 == 1 ? Out : (Action<double[]>)Up);
            }
            // The one being dealt with.
            var d = Somebody(g, 0.35, 1.6, 0.75, 2, new[] { "suit:cow" });
            Inflatable.Show(d.Dressed.carry, 1.25, 0.55);
            Officer(g, 0, -1.05, 1.3, 1.25, RiotGear.ALL.Take(4).ToArray(), "idle", p => { (p[PoseKey.ShRx], p[PoseKey.ShRz], p[PoseKey.ElR]) = (-1.1, 0.1, -0.1); (p[2], p[PoseKey.ShLx], p[PoseKey.ElL]) = (0.45, -0.4, -0.9); }, new SprayRig().group);
            Officer(g, 1, 2.5, 1.7, Math.PI + 0.35, RiotGear.ALL, "idle", Guarding);
        });
        Shot("riot", new[] { 0, 1.5, 5.2 }, new[] { 0, 0.85, 0.0 }, 30, 1700, 760, g =>
        {
            Officer(g, 0, -2.2, 0, 0.3, new string[0]);
            Officer(g, 0, -0.95, 0, 0.3, RiotGear.ALL, "idle", Guarding);
            Officer(g, 1, 0.3, 0, -0.35, RiotGear.ALL.Take(4).ToArray(), "agitated");
            Officer(g, 2, 1.4, 0, Math.PI - 0.4, RiotGear.ALL.Take(4).ToArray());
            Officer(g, 3, 2.5, 0, 1.2, RiotGear.ALL, "idle", Guarding);
        });
    }
}
