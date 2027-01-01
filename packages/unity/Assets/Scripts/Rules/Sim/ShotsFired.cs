// From packages/sim/src/shotsFired.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The first shot of a call: the officer calls it in by himself, and backup and an ambulance are on their way
    /// that same second (Eric, Dec 26: "police need to immediately call in when shots are fired and EMS and backup
    /// immediately gets dispatched"). Before, the player had to find both in the radio menu with bullets in the air,
    /// and "Shots fired" on the radio sent nobody.
    ///
    /// Not for calls that are nothing but shooting by design (horde, the drone calls), the ride-along's lessons, the
    /// serious call (it says its own), or the raccoon flood (every shot is at them, and dispatch has its own lines).
    /// </summary>
    public sealed partial class ShotsFired
    {
        /// <summary>When the first shot went off, and which player calls it in.</summary>
        public double at;
        public double by;
        /// <summary>1: called in. 2: dispatch has answered.</summary>
        public double step;
        /// <summary>When dispatch answers.</summary>
        public double answer;
    }

    public static class ShotsFiredRules
    {
        public const string SHOTS_LINE = "Unit 12, shots fired! Shots fired!";

        internal const string DISPATCH_LINE = "All units, shots fired. Units responding code three.";

        /// <summary>A breath after the bang before he is on the radio.</summary>
        internal const double REACT_S = 0.7;

        internal static bool Off(World w) =>
            w.opts.patrol == true
            || w.opts.horde == true
            || w.mission.tut != null
            || w.incident.tutorial != null
            || w.incident.fpv != null
            || w.incident.swarm != null
            || w.critters != null
            || w.incident.serious != null;

        /// <summary>Backup and an ambulance, both without a word of their own: the call that sent them covers it.</summary>
        public static void SendEverybody(World w)
        {
            w.proc.backupCalled = true;
            w.proc.emsCalled = true;
            Backup.RequestBackup(w, Backup.MAX_BACKUP_OFFICERS, true);
            Ems.RequestEms(w, true);
        }

        /// <summary>The first shot fired this tick, if there was one.</summary>
        internal static SimEvent ShotNow(World w)
        {
            for (int i = w.events.Count - 1; i >= 0
            && w.events[i].t >= w.t - 0.05; i--)
            {
                var e = w.events[i];
                if (e.type == "shot" && e.critter != true) return e;
            }
            return null;
        }

        public static void UpdateShotsFired(World w)
        {
            var m = w.mission;
            if (Off(w) || m.ended) return;
            var s = m.shots;
            if (s == null)
            {
                var e = ShotNow(w);
                if (e == null) return;
                var shooter = Js.Same(e.by, "officer") ? e.oi ?? 0 : -1;
                var by = w.officers.At(shooter) != null
                && w.officers[(int)shooter].ai == null
                    ? shooter
                    : w.officers.IndexOf(Backup.LeadOfficer(w));
                m.shots = new ShotsFired { at = w.t, by = by, step = 0, answer = 0 };
                return;
            }
            if (s.step == 0 && w.t >= s.at + REACT_S)
            {
                s.step = 1;
                s.answer = w.t + 0.4;
                SendEverybody(w);
                var o = w.officers.At(s.by);
                // Too hurt to say it: dispatch heard it over the open mic.
                if (o?.alive != true || o.down != null || o.away == true) return;
                var tag = w.oiTag;
                w.oiTag = s.by;
                DialogueFloor.Say(
                    w,
                    new Line { type = "cmd", id = "shotsFired", text = SHOTS_LINE, group = "radio" },
                    new SayOpts { how = "cut" }
                );
                w.oiTag = tag;
                var e = w.events.FromEnd(1);
                s.answer = w.t + Js.Or(e?.type == "cmd" ? e.dur : (double?)null, 2) + 0.3;
            }
            else if (s.step == 1 && w.t >= s.answer)
            {
                s.step = 2;
                DialogueFloor.Say(
                    w,
                    new Line { type = "radio", text = DISPATCH_LINE, urgent = true },
                    new SayOpts { how = "cut" }
                );
                // Then the bad news.
                if (Modifiers.HasMod(w.opts.mods, "budget")) Backup.RequestBackup(w, Backup.MAX_BACKUP_OFFICERS);
            }
        }
    }
}
