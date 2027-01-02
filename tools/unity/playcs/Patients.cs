// Somebody in handcuffs on the stretcher, or carried to it: both hands stay behind the back, close enough for the chain.
// dotnet run -c Release -- patients [folder for pictures, see shots.mjs]
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.People;
using PaidLeave.Sim;
using PaidLeave.Three;
using Person = PaidLeave.People.Person;
using Joint = PaidLeave.People.Joint;

static class Patients
{
    static readonly Vector3 a = new(), b = new();

    /// How far apart the wrists are, and how deep the hands are in his own flesh (rig units; below 0: above it).
    public static (double gap, double deep) Of(Person p)
    {
        p.Bones.root.UpdateWorldMatrix(true, true);
        var arms = p.Bones.arms;
        var gap = a.SetFromMatrixPosition(arms[0].hand.matrixWorld).DistanceTo(b.SetFromMatrixPosition(arms[1].hand.matrixWorld)) / p.Bones.root.scale.x;
        var deep = -9.0;
        foreach (var arm in arms)
            foreach (var y in new[] { -0.05, -0.11, -0.18 })
                foreach (var j in new[] { Joint.Spine, Joint.Hips, Joint.HipL, Joint.HipR })
                {
                    p.Bones[j].WorldToLocal(b.Set(0, y * PaidLeave.People.Rig.HandSize, 0).ApplyMatrix4(arm.hand.matrixWorld));
                    deep = Math.Max(deep, -p.Depth(j, b));
                }
        return (gap, deep);
    }
}

static partial class Program
{
    static int CuffedPatients(string folder)
    {
        var bad = 0;
        var scene = new Scene();
        var people = new[] { false, true }.SelectMany(w => new[] { 1, 2 }.Select(n => new Person(new PaidLeave.Sculpting.Look { skin = n == 1 ? 0xc98e62 : 0x6a4632, top = 0xd070a0, bottom = 0x333a66, hair = 0x3a2a1a, woman = w }, scene))).ToList();
        void Lay(Person p, List<double> pose, double t)
        {
            p.Bones.root.position.Set(0, 0.5, 0);
            p.Dressed.SetCuffs(true);
            p.ApplyLivePose(pose, new LifeInput { who = "x", t = t });
            p.Update(t);
        }
        var n = 0;
        foreach (var (name, pose) in new[] { ("cot", EmsPose.Bound(EmsPose.ON_COT)), ("carried", EmsPose.Bound(EmsPose.CARRIED)) })
            for (var i = 0; i < people.Count; i++)
            {
                var p = people[i];
                foreach (var q in people) q.Bones.root.visible = q == p;
                Lay(p, pose, ++n * 10);
                Lay(p, pose, n * 10 + 1 / 60.0);
                var (gap, deep) = Patients.Of(p);
                var ok = gap < 0.3 && deep < 0.02;
                if (!ok) bad++;
                Console.WriteLine($"{(ok ? "ok  " : "BAD ")}{name} {n}: wrists {gap * 100:0} apart, hands {deep * 100:0} into the body (of one of 196)");
                if (folder == null) continue;
                scene.UpdateMatrixWorld(true);
                var at = new Vector3(0, 0.75, -0.2);
                var eye = new PerspectiveCamera(40, 16.0 / 9, 0.05, 50);
                // From above, as on the stretcher, and from below, where the hands are.
                eye.position.Set(1.1, i % 2 == 0 ? 2 : -0.4, 0.9);
                eye.LookAt(eye.position.Clone().Add(eye.position.Clone().Sub(at)));
                eye.UpdateMatrixWorld(true);
                Shots.Write(System.IO.Path.Combine(folder, $"{n:00}-{name}.tri"), scene, eye, eye.fov, at, 3);
            }
        return bad;
    }
}
