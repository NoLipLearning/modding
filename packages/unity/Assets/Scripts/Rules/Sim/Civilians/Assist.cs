// From packages/sim/src/civilians/assist.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Aid
    {
        public Civilian helper;
        public Civilian patient;
    }

    public static class CiviliansAssist
    {
        // One nearby person can kneel beside a casualty. Never change orders, navigation or health.
        public static Aid ChooseHelper(World world, Func<World, bool> safe, Func<World, Vec3, Vec3, bool> visible)
        {
            if (world.horde != null) return null;
            var best = 1.65;
            Aid pair = null;
            foreach (var patient in world.civilians.Each())
            {
                if (patient.state != "down"
                    || patient.hp <= 0
                    || patient.t < 2
                    || patient.fighter != null
                    || world.ems?.patient == patient.id)
                    continue;
                foreach (var helper in world.civilians.Each())
                {
                    if (helper.state != "idle"
                        && helper.state != "cower"
                        || helper.fighter != null
                        || helper.hp <= 0
                        || helper.stagger > 0
                        || helper.phoneOut
                        || helper.react != null
                        || helper.told.Keys().Count != 0)
                        continue;
                    var d = V8.Hypot(patient.pos.x - helper.pos.x, patient.pos.z - helper.pos.z);
                    if (d < 0.55 || d > best) continue;
                    if (pair == null
                        && (!safe(world)
                        || world.events.Exists(
                            e => world.t - e.t < 2
                            && (e.type == "taser"
                            || e.type == "civilianHit"
                            || e.type == "door"
                            && e.how == "kick")
                        )))
                        return null;
                    if (!visible(
                            world,
                            Raycast.Above(world, helper.pos, 0.95),
                            Raycast.Above(world, patient.pos, 0.32)
                        ))
                        continue;
                    best = d;
                    pair = new Aid { helper = helper, patient = patient };
                }
            }
            return pair;
        }
    }
}
