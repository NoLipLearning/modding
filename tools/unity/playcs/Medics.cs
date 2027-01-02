using System;
using System.Collections.Generic;
using System.Linq;
using Sim = PaidLeave.Sim;

/// "medics running around is also a little buggy" (Eric, Jan 2): they ran against open doors and each other, went
/// sideways beside the stretcher, and pushed it backwards down the road. TELL=<call> prints one call tick by tick.
static partial class Sweep
{
    static void MedicsRun(Kit k)
    {
        var tell = Environment.GetEnvironmentVariable("TELL");
        // (How soon they must be with the patient: a street, a shop, a motel room behind a locked door, a small flat, a path, a pier.)
        foreach (var (call, seed, soon) in new[] { ("traffic-stop", Seed, 16), ("donut-heist", 7, 28), ("gas-station-armed", 9, 26), ("motel-noise", 3, 32), ("domestic-3b", 4, 8), ("park-streaker", 6, 16), ("end-of-the-pier", 8, 26) })
        {
            if (tell != null && tell != call) continue;
            var w = Begin(k, call, seed);
            var d = w.driver;
            if (d.state == "in_car") { Sim.DriverActions.StartExit(w); k.Turn(3, null); }
            (d.beatDone, d.intent) = (true, "comply");
            Sim.DriverActions.SetState(w, "prone");
            d.wounded = true;
            w.officer.pos = new Sim.Vec3 { x = d.pos.x + 4, y = 0, z = d.pos.z };
            Sim.Ems.RequestEms(w, true);
            w.ems.dueAt = w.t + 1;
            var was = new Dictionary<int, (Sim.Vec3 p, double yaw, double vx, double vz, double v, string act)>();
            var sums = new SortedDictionary<string, (double s, double first)>();
            void Add(string what, double s) { var has = sums.TryGetValue(what, out var x); sums[what] = (x.s + s, has ? x.first : w.t); }
            var phases = new List<string>();
            double waited = 0, upright = 0, afoot = 0, began = w.t;
            for (var n = 0; n < 110 * 30 && w.ems != null; n++)
            {
                k.Turn(1.0 / 30, null);
                var e = w.ems;
                if (e == null) break;
                // The officer opens up, as asked.
                if (e.barred && (waited += 1.0 / 30) > 2) for (var q = 0; q < w.doors.Count; q++) if (w.doors[q].locked && Sim.Doors.DoorDistance(w, q, d.pos) < 4) w.doors[q].locked = false;
                if (e.grip && (e.gurney.tilt ?? 0) > 0.5) upright += 1.0 / 30;
                if (tell != null) Console.WriteLine($"     {w.t - began:0.00} cot {e.gurney.pos.x:0.00},{e.gurney.pos.z:0.00} yaw{e.gurney.yaw:0.00} tilt{e.gurney.tilt ?? 0:0.00} by {string.Join(" ", w.civilians.Where(c => c.state != "gone").Select(c => $"{c.id}:{c.pos.x:0.0},{c.pos.z:0.0}:{c.state}"))}");
                if (phases.Count == 0 || phases[^1].Split(' ')[0] != e.phase) phases.Add($"{e.phase} {w.t - began:0}");
                for (var i = 0; i < e.medics.Count; i++)
                {
                    var m = e.medics[i];
                    if (m.gone || m.seat != null || m.down == true || (m.up ?? 0) > 0) { was.Remove(i); continue; }
                    var now = new Sim.Vec3(m.pos);
                    if (was.TryGetValue(i, out var p))
                    {
                        double vx = (now.x - p.p.x) * 30, vz = (now.z - p.p.z) * 30, v = Math.Sqrt(vx * vx + vz * vz);
                        var turn = Math.Abs(Sim.SharedMath.WrapAngle(m.yaw - p.yaw)) * 30;
                        afoot += 1.0 / 30;
                        var off = v > 0.6 ? Math.Abs(Sim.SharedMath.WrapAngle(Math.Atan2(vx, vz) - m.yaw)) : 0;
                        var tag = m.path.Count != 0 ? "going" : "placed";
                        if (v > 5) Add($"jump {m.act}", 1);
                        if (off > 1.05) Add($"sideways {tag} {m.act}", 1.0 / 30);
                        if (v > 0.6 && m.act is "stand") Add("slides standing", 1.0 / 30);
                        if (v > 0.6 && m.act is not ("walk" or "push" or "stand" or "drip")) Add($"slides while {m.act}", 1.0 / 30);
                        if (m.path.Count != 0 && v < 0.3) Add($"walks on the spot {m.act}", 1.0 / 30);
                        if (v > 1 && p.v > 1 && (vx * p.vx + vz * p.vz) / (v * p.v) < -0.3) Add("turns back in a tick", 1);
                        if (v > 1 && p.v > 1 && (vx * p.vx + vz * p.vz) / (v * p.v) is var c && c < 0.6 && c >= -0.3) Add("sharp corner", 1);
                        if (v > 1 != p.v > 1) Add("starts or stops", 1);
                        if (turn > 9) Add($"whips round {m.act}", 1.0 / 30);
                        var clear = new Sim.Vec3(now);
                        Sim.Player.Collide(clear, 0.2, Sim.StopCar.GeometryNow(w).solids, w.level.bounds);
                        if (Sim.SharedMath.Dist2d(clear, now) > 0.02) Add($"in a wall {m.act}", 1.0 / 30);
                        if (w.cars.Exists(c2 => Sim.EmsCrew.Clearance(c2, now) < 0.05)) Add($"in a car {m.act}", 1.0 / 30);
                        // Across the leaf of an open door since the last picture.
                        for (var q = 0; q < w.doors.Count; q++)
                        {
                            if (!w.doors[q].open || w.doors[q].off != null || Math.Abs(w.doors[q].angle) < 0.3) continue;
                            var leaf = Sim.Doors.DoorSegment(w.level.doors[q], w.doors[q].angle);
                            double Side(Sim.Vec3 a, Sim.Vec3 b, Sim.Vec3 c3) => (b.x - a.x) * (c3.z - a.z) - (b.z - a.z) * (c3.x - a.x);
                            if (Side(leaf[0], leaf[1], p.p) * Side(leaf[0], leaf[1], now) < 0 && Side(p.p, now, leaf[0]) * Side(p.p, now, leaf[1]) < 0) Add($"through an open door {m.act}", 1);
                        }
                        foreach (var by in w.civilians)
                            if (by.state != "gone" && by.state != "down" && by.id != e.patient && Math.Abs(by.pos.y - now.y) < 1 && Sim.SharedMath.Dist2d(by.pos, now) < 0.35) Add($"in somebody {m.act}", 1.0 / 30);
                        if (p.act != m.act && (p.act, m.act) is ("walk", "stand") or ("stand", "walk")) Add("walk/stand flips", 1);
                        if (tell != null) Console.WriteLine($"     {w.t - began:0.00} m{i} {e.phase} {m.act} {now.x:0.00},{now.z:0.00} v{v:0.0} dir{Math.Atan2(vx, vz):0.0} yaw{m.yaw:0.0} path{m.path.Count} stuck{m.goal?.moved.stuck ?? 0} to {(m.path.Count > 0 ? $"{m.path[^1].x:0.0},{m.path[^1].z:0.0}" : "-")}");
                        was[i] = (now, m.yaw, vx, vz, v, m.act);
                    }
                    else was[i] = (now, m.yaw, 0, 0, 0, m.act);
                }
            }
            k.Want(!sums.Keys.Any(x => x.StartsWith("through an open door")), $"{call}: not through an open door");
            double Sum(string what) => sums.Where(x => x.Key.StartsWith(what)).Sum(x => x.Value.s);
            double At(string phase) => phases.Find(x => x.StartsWith(phase + " ")) is string has ? double.Parse(has.Split(' ')[1]) : 999;
            k.Want(At("treat") <= soon, $"{call}: the medics are with the patient after {At("treat"):0} s ({soon} at most)");
            k.Want(At("gone") < 999, $"{call}: they get the patient away");
            k.Want(Sum("walks on the spot walk") <= 2.5, $"{call}: nobody runs on the spot ({Sum("walks on the spot walk"):0.0} s)");
            k.Want(Sum("sideways going walk") + Sum("sideways placed drip") + Sum("sideways placed walk") <= 4, $"{call}: they look where they go ({Sum("sideways going walk") + Sum("sideways placed drip") + Sum("sideways placed walk"):0.0} s sideways)");
            k.Want(Sum("sideways going push") <= 3, $"{call}: the stretcher goes forwards ({Sum("sideways going push"):0.0} s sideways or backwards)");
            k.Want(Sum("in a wall") + Sum("in a car") <= 0.5, $"{call}: not in a wall or a car ({Sum("in a wall") + Sum("in a car"):0.0} s)");
            k.Want(Sum("in somebody") <= 0.5, $"{call}: not in the people standing by ({Sum("in somebody"):0.0} s)");
            k.Want(upright <= 6, $"{call}: the stretcher stands on its end {upright:0.0} s");
            if (tell == null) continue;
            Console.WriteLine($"     {call} {seed}: {afoot:0} s afoot; {string.Join(", ", phases)}");
            foreach (var (what, x) in sums) Console.WriteLine($"     {call} . {what}: {x.s:0.0} (first at {x.first - began:0.0})");
        }
    }
}
