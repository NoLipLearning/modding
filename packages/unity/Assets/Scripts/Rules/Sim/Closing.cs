// From packages/sim/src/closing.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Every call ends, whatever the player does (Eric, Dec 24). The scripts end their own calls; this is for the
    /// officer who does something none of them were written for: walks off in the middle, never gets out, breaks a
    /// Real Call's talk up and stands there, or shoots the man on the first line. Dispatch asks, and then the call
    /// is closed. The flag `walkedOff` goes up when somebody was left standing there, for the call's own ending.
    /// </summary>
    public sealed partial class Closing
    {
        /// <summary>Since when nobody is with the people of the call (-1: somebody is), and the furthest they have got.</summary>
        public double since;
        public double far;
        /// <summary>An officer has been up to them.</summary>
        public bool met;
        /// <summary>How many times dispatch has asked.</summary>
        public double asked;
        /// <summary>Since when a Real Call has had nothing left in its script (-1: it has).</summary>
        public double over;
        /// <summary>Since when its main person is hurt or dead with nobody's lines written for it (-1: no), and what was said.</summary>
        public double hurt;
        public double told;
    }

    public sealed partial class GoneM
    {
        public double real;
        public double other;
    }

    public sealed partial class Asks
    {
        public List<double> real;
        public List<double> other;
    }

    public static class ClosingRules
    {
        /// <summary>Everybody further than this is left behind: a Real Call is one conversation, the others roam a little.</summary>
        internal static readonly GoneM GONE_M = new GoneM { real = 14, other = 25 };

        internal const double MET_M = 8;

        /// <summary>Seconds on his own before dispatch asks, asks again, and closes it.</summary>
        internal static readonly Asks ASKS = new Asks {
            real = new List<double> { 25, 50, 70 },
            other = new List<double> { 45, 75, 100 },
        };

        internal static readonly List<string> QUESTIONS = new List<string> {
            "Twelve, are you okay?",
            "Unit 12, do you copy?",
        };

        internal const string BACK = "Twelve, you're back in service.";

        /// <summary>Seconds without the officer before Code 4 is offered, and after a Real Call's script has run out.</summary>
        internal const double LEAVE_S = 3;

        internal const double OVER_S = 6;

        /// <summary>With nobody doing anything at all, a Real Call is closed after this long.</summary>
        internal const double IDLE_S = 180;

        internal const double HURT_ASK = 2.5;

        internal const double HURT_ANSWER = 5;

        /// <summary>Long enough for the ambulance to come and go.</summary>
        internal const double HURT_CLOSE = 110;

        internal static bool Calm(Driver d) =>
            !Suspects.Unresolved(d)
            || !d.gunOut
            && !d.knifeOut
            && d.hide?.phase != "down"
            && !new List<string> {
                "armed",
                "flee",
                "reaching",
                "struggling",
                "rising",
                "exiting",
                "tased",
            }.Contains(d.state);

        internal static bool AllCalm(World w) =>
            Calm(Suspects.MainSuspect(w))
            && Suspects.ExtraSuspects(w).TrueForAll(Calm);

        /// <summary>The call has lines of its own for when he is hurt.</summary>
        internal static bool WrittenFor(IIncident i) =>
            i.scenes?.Exists(
                s => new List<object> { (object)s.@if ?? new List<object>() }.Flat().Exists(
                    x => Js.Same(x, "down")
                    || Js.Same(x, "shot")
                )
            ) == true;

        /// <summary>
        /// How far the nearest player is from the nearest person of the call. A Real Call is with one person (and
        /// whoever a scene is with): the people in the background don't count as company.
        /// </summary>
        internal static double Apart(World w)
        {
            var real = w.incident.real != null;
            var people = new List<ICivilianOrDriver> {
                Suspects.MainSuspect(w),
                Js.Spread(Suspects.ExtraSuspects(w)?.ConvertAll<ICivilianOrDriver>(x1 => x1)),
                Js.Spread(w.civilians.FindAll(
                    c => c.state != "gone"
                    && c.hp > 0
                    && (!real
                    || w.incident.scenes?.At(w.scene?.on ?? -1)?.with == c.id)
                ).ConvertAll<ICivilianOrDriver>(x2 => x2)),
            };
            double near = 999;
            foreach (var o in w.officers.Each())
                if (o.ai == null && o.away != true)
                    foreach (var p in people.Each()) near = Math.Min(near, SharedMath.Dist2d(o.pos, p.pos));
            return near;
        }

        internal static bool Off(World w) =>
            w.opts.patrol == true
            || w.opts.horde == true
            || w.mission.tut != null
            || w.incident.tutorial != null
            || w.incident.fpv != null
            || w.incident.swarm != null;

        public static void UpdateClosing(World w)
        {
            // (A march is not one person you can walk away from.)
            if (Protest.On(w)) return;
            var m = w.mission;
            if (Off(w) || m.ended || !w.officer.alive || w.officer.down != null) return;
            var real = w.incident.real != null;
            var c = m.closing ??= new Closing {
                since = -1,
                far = 0,
                met = false,
                asked = 0,
                over = -1,
                hurt = -1,
                told = 0,
            };
            var d = Suspects.MainSuspect(w);
            var busy = SceneRules.SceneBusy(w);
            // The raccoons finish what they started.
            var flood = w.critters?.flood == true && w.critters.cleared != true && w.critters.left != true;

            // Somebody is on the ground and the script had not thought of it: the radio asks, the officer calls it in.
            if (real && !busy && (d.hp <= 0 || d.state == "down") && !WrittenFor(w.incident))
            {
                if (c.hurt < 0) c.hurt = w.t;
                if (!Js.Truthy(c.told) && w.t - c.hurt >= HURT_ASK)
                {
                    c.told = 1;
                    if (!w.proc.emsCalled && w.ems == null) MissionRules.Radio(w, "Twelve, is everybody okay? Twelve?");
                }
                if (c.told == 1 && w.t - c.hurt >= HURT_ANSWER)
                {
                    c.told = 2;
                    if (!w.proc.emsCalled && w.ems == null)
                    {
                        MissionRules.OfficerSay(w, "Twelve, I need medical here now.", true);
                        w.proc.emsCalled = true;
                        Ems.RequestEms(w);
                    }
                }
                if (!flood && w.t - c.hurt >= HURT_CLOSE)
                {
                    Close(w);
                    return;
                }
            }
            if (flood) return;

            var quiet = w.t - (m.nudge?.since ?? 0);
            c.over = real && !busy && Js.Truthy(w.scene?.done.Count) && AllCalm(w) ? (c.over < 0 ? w.t : c.over) : -1;
            if (real && !busy && quiet >= IDLE_S && AllCalm(w))
            {
                Close(w);
                return;
            }

            var gap = Apart(w);
            if (gap < MET_M || busy) c.met = true;
            var limit = real ? GONE_M.real : GONE_M.other;
            var left = !busy && AllCalm(w) && (c.met ? gap > limit : real && quiet > ASKS.real[2]);
            if (!left)
            {
                c.since = -1;
                return;
            }
            // On the way back to them: the clock starts again.
            if (c.since < 0 || gap < c.far - 3) (c.since, c.far) = (w.t, gap);
            c.far = Math.Max(c.far, gap);
            var asks = real ? ASKS.real : ASKS.other;
            var t = w.t - c.since;
            if (c.asked < QUESTIONS.Count && t >= asks[(int)c.asked]) MissionRules.Radio(w, QUESTIONS[(int)c.asked++]);
            if (t >= asks[2]) Close(w);
        }

        /// <summary>Closed over the radio.</summary>
        internal static void Close(World w)
        {
            MissionRules.Radio(w, BACK);
            LeaveIt(w);
            MissionRules.EndMission(w, 4.5, "cleared");
        }

        /// <summary>Raises the flag for a call left as it was: nobody hurt, nobody cuffed, nothing settled.</summary>
        public static void LeaveIt(World w)
        {
            if (Suspects.Unresolved(Suspects.MainSuspect(w)) && w.scene?.rough != true)
                MissionRules.RaiseFlag(w, "walkedOff");
        }

        /// <summary>The people of the call have been left, or its script has run out: Code 4 can close it as it stands.</summary>
        public static bool MayLeave(World w)
        {
            var c = w.mission.closing;
            if (c == null || !AllCalm(w) || SceneRules.SceneBusy(w)) return false;
            if (c.met && c.since >= 0 && w.t - c.since >= LEAVE_S) return true;
            var now = w.incident.objectives?.Some(
                (o, i) => Js.Truthy(o.now)
                && w.mission.objectives.At(i) == "active"
                && w.mission.flags.Contains(o.now)
            );
            return c.over >= 0 && w.t - c.over >= OVER_S && now != true;
        }

        /// <summary>Somebody has just been hurt in a Real Call, and nobody has said so yet.</summary>
        public static bool HurtUnsaid(World w)
        {
            var c = w.mission.closing;
            if (w.incident.real == null || c == null || Off(w) || WrittenFor(w.incident)) return false;
            var d = Suspects.MainSuspect(w);
            return (d.hp <= 0 || d.state == "down") && c.told < 2 && (c.hurt < 0 || w.t - c.hurt < HURT_ANSWER + 1);
        }
    }
}
