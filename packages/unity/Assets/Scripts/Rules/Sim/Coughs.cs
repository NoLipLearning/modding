// By hand (Jan 2, Eric: "make the pepper spray better"): not from the TypeScript.
using System;

namespace PaidLeave.Sim
{
    public sealed partial class World
    {
        /// <summary>Who has pepper spray in their throat: until when, and when they cough next.</summary>
        public Table<Hacking> hacking;
    }

    public sealed class Hacking { public double until, next; }

    /// <summary>Whoever was sprayed coughs for a while, up or down, cuffed or not, whoever they are.</summary>
    public static class Coughs
    {
        const double LASTS = 9, DUR = 1.3;

        /// <summary>`who`: "driver", "extra1", a bystander's id, "walker:0", "medic:0", "fire:0", "officer:1".</summary>
        public static void Start(World world, string who)
        {
            var all = world.hacking ??= new Table<Hacking>();
            var old = all[who];
            // (They cry out first.)
            all[who] = new Hacking { until = world.t + LASTS, next = old != null ? Math.Min(old.next, world.t + 0.9) : world.t + 0.7 };
        }

        /// <summary>Where somebody is; null when they are gone or have stopped breathing.</summary>
        static Vec3 At(World world, string who)
        {
            if (who.Starts("officer:")) return world.officers.At(Js.Num(who.Slice(8))) is { alive: true } o ? o.pos : null;
            if (Others.OtherOf(world, who) is { } other) return other.pos;
            return StageRules.PersonOf(world, who) is { } p && p.hp > 0 && p.state != "gone" ? p.pos : null;
        }

        public static void Step(World world)
        {
            if (world.hacking == null) return;
            foreach (var (who, h) in world.hacking.Entries())
            {
                var at = At(world, who);
                if (at == null || world.t >= h.until)
                {
                    world.hacking.Remove(who);
                    continue;
                }
                if (world.t < h.next) continue;
                h.next = world.t + DUR + 0.3 + Woozy.Luck(who, world.t, 5) * 1.4;
                double? oi = who.Starts("officer:") ? Js.Num(who.Slice(8)) : (double?)null;
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "cough",
                        who = oi == null ? who : oi > 0 ? $"officer{Js.Str(oi)}" : "officer",
                        at = new Vec3 { x = at.x, y = at.y + 1.1, z = at.z },
                        dur = DUR,
                        oi = oi > 0 ? oi : null,
                    }
                );
                // Officers and firefighters act it by the event itself (OthersActing).
                if (oi == null && !who.Starts("fire:") && DialogueGestures.CanGesture(world, who))
                    StageRules.ActBeat(world, who, new ActBeatB { @do = "cough", face = "disgusted" });
            }
            if (world.hacking.Keys().Count == 0) world.hacking = null;
        }
    }
}
