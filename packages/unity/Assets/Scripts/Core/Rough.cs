using System;
using System.Linq;

namespace PaidLeave.Core
{
    /// Somebody who plays roughly, so that a speed test or a film sees shots, falls, chases, nets and drones (`--bot`).
    public static class Rough
    {
        /// The chaos bot, which also shoots at drones and flies the racing drone after the two thieves.
        public static Action<Sim.PlayerInput> Of(Play play, double seed)
        {
            var bot = Sim.Chaos.ChaosBot(seed);
            return i =>
            {
                var (w, b) = (play.World, bot(play.World, 0));
                foreach (var f in typeof(Sim.PlayerInput).GetFields()) f.SetValue(i, f.GetValue(b));
                // It shoots more than the rules' check does, and never ends the call itself.
                i.fire |= i.aim && w.tick % 10 == 0;
                i.clear = false;
                if (w.fpv?.phase is "fly" or "tour" or "open")
                {
                    // Flies the drone after one of the two and drops nets on them (packages/sim/test/fpvPilots.ts).
                    if (w.fpv.phase != "fly") { i.fire = false; return; }
                    var d = (w.fpv.runners[0].net != null ? 1 : w.fpv.runners[1].net != null ? 0 : (int)(w.t / 5) % 2) == 1 ? w.extras[0] : w.driver;
                    double ex = d.pos.x - w.fpv.pos.x, ez = d.pos.z - w.fpv.pos.z, far = Math.Sqrt(ex * ex + ez * ez);
                    i.yaw = far < 1.6 ? w.fpv.yaw : Math.Atan2(-ex, -ez) + 0.25 * Math.Sin(w.t * 1.7 + 1);
                    i.pitch = Math.Atan2(PlaySounds.Height(d.pos) + 1.75 - w.fpv.pos.y, Math.Max(far, 2));
                    i.move = new Sim.XZ { x = 0, z = 1 };
                    (i.sprint, i.crouchToggle, i.aim, i.fire) = (false, false, false, far < 10 && w.tick % 6 == 0);
                    return;
                }
                var (me, near) = (w.officer.pos, w.swarm?.list.Where(d => d.st != "fall").OrderBy(d => Math.Pow(d.x - w.officer.pos.x, 2) + Math.Pow(d.y - w.officer.pos.y, 2) + Math.Pow(d.z - w.officer.pos.z, 2)).FirstOrDefault());
                if (near == null) return;
                double x = near.x - me.x, y = near.y - me.y - 1.4, z = near.z - me.z;
                (i.yaw, i.pitch, i.aim, i.fire) = (Math.Atan2(-x, -z), Math.Atan2(y, Math.Sqrt(x * x + z * z)), true, true);
            };
        }
    }
}
