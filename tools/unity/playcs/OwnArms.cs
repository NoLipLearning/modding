// Whose own hand or forearm goes through their own trunk, lying, pushing themselves up and getting to their feet: measured on the drawn body, for `chaos`.
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.People;
using PaidLeave.Sim;
using IPerson = PaidLeave.People.IPerson;
using PaidLeave.Three;
using Person = PaidLeave.People.Person;
using Joint = PaidLeave.People.Joint;

sealed class OwnArms
{
    /// Past this (rig units) it shows.
    const double MOST = 0.05;
    static readonly Vector3 a = new(), b = new();
    readonly Dictionary<string, (int ticks, int over, double deep, string who, int run, int longest)> seen = new();
    readonly Dictionary<string, int> runs = new();

    /// How deep the worst spot of a hand or forearm is in the chest, belly or hips.
    public static (double deep, string what) Of(Person p)
    {
        p.Bones.root.UpdateWorldMatrix(true, true);
        var (deep, what) = (-9.0, "");
        for (var s = 0; s < 2; s++)
            foreach (var (part, y, name) in new[] { (p.Bones.arms[s].hand, -0.17, "fingers"), (p.Bones.arms[s].hand, -0.1, "hand"), (p.Bones.arms[s].hand, -0.03, "wrist"), (p.Bones.arms[s].el, -0.14, "forearm") })
                foreach (var j in new[] { Joint.Spine, Joint.Hips })
                {
                    p.Bones[j].WorldToLocal(b.Set(0, y * (name == "forearm" ? 1 : PaidLeave.People.Rig.HandSize), 0).ApplyMatrix4(part.matrixWorld));
                    var d = -p.Depth(j, b);
                    if (d > deep) (deep, what) = (d, $"{(s == 0 ? "left" : "right")} {name} in the {(j == Joint.Spine ? "chest" : "hips")}");
                }
        return (deep, what);
    }

    public void Look(World w, string id, IPerson drawn)
    {
        if (drawn is not Person p) return;
        var body = w.bodies?[id];
        var phase = body == null ? w.rising?[id] != null ? "on hands and knees" : null : body.upAt is double up && w.t >= up ? "pushing up" : "limp";
        if (phase == null) return;
        var (deep, what) = Of(p);
        var key = phase + id;
        seen.TryGetValue(phase, out var s);
        runs[key] = deep > MOST ? runs.GetValueOrDefault(key) + 1 : 0;
        if (Environment.GetEnvironmentVariable("ARMS") is { } one && (one == "all" || one == id) && deep > MOST) Console.WriteLine($"    ARM {w.t:0.00} {id} {phase}: {what} {deep * 100:0}");
        seen[phase] = (s.ticks + 1, s.over + (deep > MOST ? 1 : 0), Math.Max(s.deep, deep), deep > s.deep ? $"{id} at {w.t:0.0}, {what}" : s.who, 0, Math.Max(s.longest, runs[key]));
    }

    public string Said() => string.Join("; ", seen.OrderBy(x => x.Key).Select(x => $"{x.Key} {x.Value.over} of {x.Value.ticks} pictures, {x.Value.longest} in a row, worst {x.Value.deep * 100:0} ({x.Value.who})"));
}
