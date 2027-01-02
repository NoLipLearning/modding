using System;
using System.Linq;
using Sim = PaidLeave.Sim;

/// Seen in the films of ChatGPT's jobs (Jan 2): a bank robber who "got away" stood behind the bank facing the wall, and shoplifters in a net bled like gunshot victims.
static partial class Sweep
{
    static void GetsAway(Kit k)
    {
        var w = Begin(k, "bank-heist", Seed);
        var i = w.extras.FindIndex(d => d.extra.fleeTo != null);
        k.Want(i >= 0, "one of the robbers has a way out");
        if (i < 0) return;
        var d = w.extras[i];
        var back = Sim.Points.PointAt(w, d.extra.fleeTo);
        Sim.Suspects.AsSuspect(w, i + 1, () => { w.driver.intent = "flee"; Sim.DriverActions.SetState(w, "flee"); });
        double still = 0, at = 0;
        var (from, was) = (w.t, new Sim.Vec3(d.pos));
        for (var n = 0; n < 60 * 4 && !d.escaped && !w.mission.ended; n++)
        {
            k.App.Play.Advance(0.25);
            w.officer.hp = 100;
            still = Sim.SharedMath.Dist2d(d.pos, was) < 0.1 && d.state == "flee" ? still + 0.25 : 0;
            at = Math.Max(at, still);
            was = new Sim.Vec3(d.pos);
        }
        var far = Sim.SharedMath.Dist2d(d.pos, back);
        k.Want(d.escaped && far > 12, $"the one with the bag got away after {w.t - from:0} s, {far:0} m from the back door ({d.state})");
        k.Want(at < 2, $"and never stood still on the way (longest {at:0.0} s)");
    }

    static void CleanFalls(Kit k)
    {
        var w = Begin(k, "traffic-stop", Seed);
        var d = w.driver;
        Sim.DriverActions.StartExit(w);
        k.Turn(3, null);
        var before = k.App.Gore.Pools.Count();
        void Fall()
        {
            var limp = Sim.RagdollControl.StartRagdoll(w, "fall");
            Sim.DriverActions.SetState(w, "prone");
            w.events.Add(new Sim.SimEvent { t = w.t, type = "fall", pos = new Sim.Vec3(d.pos), ragdoll = limp });
            k.Turn(5, null);
        }
        Fall();
        k.Want(k.App.Gore.Pools.Count() == before, $"somebody who only trips leaves no blood ({k.App.Gore.Pools.Count() - before} pools)");
        w = Begin(k, "traffic-stop", Seed);
        d = w.driver;
        Sim.DriverActions.StartExit(w);
        k.Turn(3, null);
        before = k.App.Gore.Pools.Count();
        for (var n = 0; n < 6 && k.App.Gore.Hits(k.App.Views.driver) == 0; n++) { ShootAt(k, w, d.pos, 1.0); k.Turn(0.4, null); }
        k.Want(k.App.Gore.Hits(k.App.Views.driver) > 0, $"a round hits him ({d.state})");
        if (d.hp > 0 && d.ragdoll == null) Fall();
        k.Turn(5, null);
        k.Want(k.App.Gore.Pools.Count() > before, $"somebody with a hole in them does ({k.App.Gore.Pools.Count() - before} pools)");
    }
}
