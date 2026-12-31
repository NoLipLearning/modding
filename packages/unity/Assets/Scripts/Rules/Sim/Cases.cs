// From packages/sim/src/cases.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>What the player has kept for one case.</summary>
    public sealed partial class CaseStamp
    {
        public string grade;
        public double score;
        public List<string> endings;
        public double plays;
    }

    public static class Cases
    {
        /// <summary>
        /// The case board's rules, as pure functions: which story calls a rank has opened, which ending a
        /// finished call earned, and how a case is stamped. Nothing here touches a world, and nothing carries
        /// from one call into the next: a case is one call, and the stamp is only the player's own save.
        /// </summary>
        internal static readonly Table<double?> GRADE_RANK = new Table<double?> {
            ["S"] = 5,
            ["A"] = 4,
            ["B"] = 3,
            ["C"] = 2,
            ["D"] = 1,
            ["F"] = 0,
        };

        /// <summary>True when a case is open at this much XP (or when the developer opened them all).</summary>
        public static bool CaseUnlocked(CaseDef c, double xp, bool all = false) =>
            all
            || Career.RankIndex(xp) >= c.rank;

        internal static bool SameAs(string value, List<string> wanted) => wanted.Contains(value);

        /// <summary>Does a finished call fit what an ending asks for? Every key given must hold.</summary>
        public static bool MatchesWhen(CaseWhen w, Review r)
        {
            if (w.cuffed != null && r.cuffed != w.cuffed) return false;
            if (w.dead != null && r.dead != w.dead) return false;
            if (w.fled != null && r.fled != w.fled) return false;
            if (w.officerDown != null && r.officerDown != w.officerDown) return false;
            if (w.injured != null && r.injured != w.injured) return false;
            // Rounds at people: a raccoon shot on the way in doesn't spoil a call that was talked down.
            var shots = r.shots - (r.pestShots ?? 0);
            if (w.shotsMax != null && shots > w.shotsMax.Value) return false;
            if (w.shotsMin != null && shots < w.shotsMin.Value) return false;
            if (w.outcome != null && !w.outcome.Exists(o => r.outcome.Starts(o))) return false;
            if (Js.Truthy(w.gradeAtLeast) && GRADE_RANK[r.grade].Value < GRADE_RANK[w.gradeAtLeast].Value) return false;
            if (Js.Truthy(w.gradeAtMost) && GRADE_RANK[r.grade].Value > GRADE_RANK[w.gradeAtMost].Value) return false;
            if (w.flag != null && r.flags?.Contains(w.flag) != true) return false;
            foreach (var c in w.civilians ?? new List<CaseWhenCivilians>())
            {
                var got = r.civilians.Find(x => x.id == c.id);
                if (got == null || !SameAs(got.outcome, c.@is)) return false;
            }
            foreach (var e in w.extras ?? new List<CaseWhenExtras>())
            {
                var got = r.extras?.Find(x => x.label == e.label);
                if (got == null || !SameAs(got.outcome, e.@is)) return false;
            }
            foreach (var o in w.objectives ?? new List<CaseWhenObjectives>())
            {
                var got = r.objectives.Find(x => x.id == o.id);
                if (got == null || got.status != o.@is) return false;
            }
            return true;
        }

        /// <summary>The ending a finished call earned: the first one in the case's list that fits (null for a call with no case).</summary>
        public static Ending CaseEnding(CaseDef c, Review r)
        {
            if (c == null) return null;
            return c.endings.Find(e => MatchesWhen(e.when, r));
        }

        /// <summary>The named ending any call earned: its case's, or the everyday call's own (null when it has none).</summary>
        public static Ending CallEnding(CallEndingInc inc, Review r)
        {
            var list = inc.@case?.endings ?? inc.endings;
            return list?.Find(e => MatchesWhen(e.when, r));
        }

        /// <summary>"2 of 4 endings found" for any call with named endings.</summary>
        public static string EndingsFound(List<Ending> list, CaseStamp stamp) =>
            $"{Js.Str(stamp != null ? list.FindAll(e => stamp.endings.Contains(e.id)).Count : 0)} of {Js.Str(list.Count)} endings found";

        /// <summary>Adds a finished run to a case's stamp: the best grade and score so far, and every ending found. Pure.</summary>
        public static CaseStamp StampCase(CaseStamp prev, Review r, string endingId)
        {
            var better = prev == null || r.score > prev.score;
            var endings = prev?.endings ?? new List<string>();
            return new CaseStamp {
                grade = better ? r.grade : prev.grade,
                score = better ? r.score : prev.score,
                endings = Js.Truthy(endingId)
                && !endings.Contains(endingId)
                    ? new List<string>(endings) { endingId }
                    : endings,
                plays = (prev?.plays ?? 0) + 1,
            };
        }

        /// <summary>"2 of 3 endings found" for the board.</summary>
        public static string EndingsText(CaseDef c, CaseStamp stamp)
        {
            double found = stamp != null ? c.endings.FindAll(e => stamp.endings.Contains(e.id)).Count : 0;
            return $"{Js.Str(found)} of {Js.Str(c.endings.Count)} endings found";
        }

        /// <summary>Every case, with its incident, in board order.</summary>
        public static List<IIncident> CasesOf(List<IIncident> incidents) =>
            incidents.FindAll(i => i.@case != null).SortJs((a, b) => a.@case.slot - b.@case.slot);
    }
}
