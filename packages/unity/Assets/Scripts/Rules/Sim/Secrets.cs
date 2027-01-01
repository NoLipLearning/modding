// From packages/sim/src/secrets.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Secrets
    {
        /// <summary>Town secrets live on the patrol map only.</summary>
        internal static bool InTown(World w) => w.level.id == "neighborhood";

        /// <summary>Is the officer within `s.r` of it and (unless on top of it) facing it within `cone` radians?</summary>
        internal static bool Near(World w, TownSecret s, double cone)
        {
            var o = w.officer;
            var dx = s.at.x - o.pos.x;
            var dz = s.at.z - o.pos.z;
            var d = V8.Hypot(dx, dz);
            if (d > (s.r ?? 1.6)) return false;
            if (d < 0.6) return true;
            // Yaw 0 looks toward -z.
            var fx = -V8.Sin(o.yaw);
            var fz = -V8.Cos(o.yaw);
            return (dx * fx + dz * fz) / d >= V8.Cos(cone);
        }

        internal static void Fire(World w, TownSecret s, string text)
        {
            w.events.Add(new SimEvent { t = w.t, type = "secret", id = s.id, who = s.who ?? "", text = text });
        }

        internal static readonly List<TownSecret> DO = SharedSecrets.TOWN_SECRETS.FindAll(
            s => s.built
            && s.how == "do"
            && s.at != null
            && s.trigger != null
        );

        /// <summary>The use key's secret here, if any (checked before doors and seats, after cuffs and guns).</summary>
        public static TownSecret SecretToUse(World w)
        {
            if (!InTown(w) || !w.officer.alive) return null;
            return DO.Find(s => s.trigger.kind == "use" && Near(w, s, 0.9));
        }

        /// <summary>Presses the use key on a secret: one line per press; a multi-press one counts in a row.</summary>
        public static void UseSecret(World w, TownSecret s)
        {
            var t = w.secretT ??= new Table<double?>();
            var n = t[s.id] ?? 0;
            var lines = s.lines ?? new List<string> { "" };
            Fire(w, s, lines[(int)Math.Min(n, lines.Count - 1)]);
            t[s.id] = (n + 1) % Math.Max(1, s.trigger.presses ?? 1);
        }

        /// <summary>Every tick: the standing and flashlight secrets fill while held and go off once, then reset.</summary>
        public static void UpdateSecrets(World w)
        {
            // A march is no time for sightseeing, and its card would lie under the riot gear's.
            if (!InTown(w) || Protest.On(w)) return;
            foreach (var s in DO.Each())
            {
                var k = s.trigger.kind;
                if (k == "use") continue;
                var on = w.officer.alive
                && (k == "stand" ? Near(w, s, Math.PI) : w.officer.fl && Near(w, s, 0.25));
                var t = w.secretT ??= new Table<double?>();
                if (!on)
                {
                    if (Js.Truthy(t[s.id])) t.Remove(s.id);
                    continue;
                }
                t[s.id] = (t[s.id] ?? 0) + Types.DT;
                if (t[s.id].Value >= (s.trigger.secs ?? 1))
                {
                    Fire(w, s, s.lines?.At(0) ?? "");
                    // Again only after a long wait, so standing there does not repeat it every tick.
                    t[s.id] = -120;
                }
            }
        }
    }
}
