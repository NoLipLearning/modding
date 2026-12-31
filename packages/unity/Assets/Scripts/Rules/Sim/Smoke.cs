// From packages/sim/src/smoke.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Whoever is standing in the smoke of a fire coughs, over and over, until they are out of it, and in
    /// between they complain about it. It does nobody any harm and changes nothing they were doing.
    /// </summary>
    public sealed partial class Smoke
    {
        /// <summary>When each person coughs next. Missing: they are in clean air.</summary>
        public Table<double?> next;
        /// <summary>When somebody may complain next (one at a time, or it is all anybody says), and what has been said.</summary>
        public double moan;
        public List<double> said;
    }

    public static class SmokeRules
    {
        /// <summary>How deep in it somebody has to be before it gets to them.</summary>
        internal const double CHOKES = 0.2;

        internal const double COUGH_S = 1.3;

        public static void UpdateSmoke(World world)
        {
            if (!Js.Truthy(world.fires?.Count)) return;
            var s = world.smoke ??= new Smoke { next = new Table<double?>(), moan = 0, said = new List<double>() };
            bool Breathe(string who, Vec3 at, bool able, List<double> every, double? oi = null)
            {
                if (!able || Fires.SmokeAt(world, at.x, at.z) < CHOKES)
                {
                    s.next.Remove(who);
                    return false;
                }
                var due = s.next[who] ??= world.t + world.rng.Range(0.4, every[1]);
                if (world.t < due) return false;
                s.next[who] = world.t + COUGH_S + world.rng.Range(every[0], every[1]);
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "cough",
                        who = who,
                        at = new Vec3 { x = at.x, y = 1.35, z = at.z },
                        dur = COUGH_S,
                        oi = Js.Truthy(oi) ? oi : (double?)null,
                    }
                );
                return true;
            }

            foreach (var (i, o) in world.officers.Entries())
                Breathe(
                    Js.Truthy(i) ? $"officer{Js.Str(i)}" : "officer",
                    o.pos,
                    o.alive
                    && o.down == null,
                    new List<double> { 5, 9 },
                    i
                );

            var people = new List<(string, ICivilianOrDriver)> {
                ("driver", world.driver),
                Js.Spread(world.extras.Map((d, i) => ((string, ICivilianOrDriver))($"extra{Js.Str(i + 1)}", d))),
                Js.Spread(world.civilians.ConvertAll(c => ((string, ICivilianOrDriver))(c.id, c))),
            };
            foreach (var (who, p) in people.Each())
            {
                // A driver has the window down for the stop, so the car is no help.
                if (!Breathe(
                        who,
                        p.pos,
                        DialogueGestures.CanAct(world, who)
                        && p.state != "gone",
                        new List<double> { 2, 5 }
                    ))
                    continue;
                if (DialogueGestures.CanGesture(world, who))
                    StageRules.ActBeat(world, who, new ActBeatB { @do = "cough", face = "disgusted" });
                if (world.t < s.moan || SceneRules.ScenePlaying(world)) continue;
                var left = FireCrewLines.SMOKE_LINES.Map((_, n) => n).FindAll(n => !s.said.Contains(n));
                if (left.Count == 0) continue;
                var n1 = world.rng.Pick(left);
                var text = FireCrewLines.SMOKE_LINES[(int)n1];
                var civ = p is Driver ? null : who;
                var line = Js.Truthy(civ)
                    ? (ILine)new Line { type = "speak", who = "civilian", civ = civ, text = text }
                    : new Line {
                        type = "speak",
                        who = "driver",
                        text = text,
                        si = who == "driver" ? (double?)null : Js.Num(who.Slice(5)),
                    };
                // Said once they have got their breath back, if nobody is in the middle of something.
                DialogueFloor.Say(world, line, new SayOpts { how = "remark", beat = COUGH_S });
                s.said.Add(n1);
                s.moan = world.t + world.rng.Range(6, 11);
            }

            var c1 = world.fireCrew;
            c1?.men.ForAll(
                (m, i) =>
                {
                    var able = !m.gone
                    && m.act != "down"
                    && m.act != "fallen";
                    if (Breathe($"fire:{Js.Str(i)}", m.pos, able, new List<double> { 2.5, 7 })
                        && world.rng.Next() < 0.35)
                        FireCrewRules.YellFrom(world, i, "smoke");
                }
            );
        }
    }
}
