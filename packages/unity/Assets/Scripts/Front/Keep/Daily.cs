using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace PaidLeave.Front
{
    /// The Daily Shift's dates and the line to share (packages/client/src/daily.ts). Days are UTC, "YYYY-MM-DD", so that everybody has
    /// the same one wherever they are.
    public static class Daily
    {
        static readonly DateTime Zero = new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        public static string UtcDate(double ms) => Zero.AddMilliseconds(ms).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
        /// A check can say which day it is.
        public static string Fixed;
        public static string Today => Fixed ?? UtcDate(Clock.Date());
        /// The day's number, as `Date.parse` counts it: February 30 is March 2, and a month 13 is no day at all (NaN), which a save can hold.
        static double Number(string date)
        {
            int Part(int from, int n) => int.Parse(date.Substring(from, n), CultureInfo.InvariantCulture);
            var (y, m, d) = (Part(0, 4), Part(5, 2), Part(8, 2));
            if (m < 1 || m > 12 || d < 1 || d > 31) return double.NaN;
            // Every 400 years have as many days, and C# knows no year 0.
            return (new DateTime(2000 + y % 400, m, 1) - new DateTime(1970, 1, 1)).TotalDays + (y / 400 - 5) * 146097.0 + d - 1;
        }
        /// The date `n` days before (after, below 0).
        public static string DaysAgo(string date, int n) => UtcDate((Number(date) - n) * 86400000);

        /// Days in a row with a Daily Shift started, back from today. Without one today the row still stands if yesterday had one.
        public static int CurrentStreak(IEnumerable<string> dates, string today)
        {
            var have = new HashSet<string>(dates);
            var day = have.Contains(today) ? today : DaysAgo(today, 1);
            var n = 0;
            for (; have.Contains(day); n++) day = DaysAgo(day, 1);
            return n;
        }
        public static int BestStreak(IEnumerable<string> dates)
        {
            var (best, run, last) = (0, 0, double.NaN);
            foreach (var d in dates.Distinct().Select(Number).OrderBy(d => d))
            {
                run = d - last == 1 ? run + 1 : 1;
                last = d;
                best = Math.Max(best, run);
            }
            return best;
        }
        /// The last `n` days, today first, each with its record or null.
        public static List<(string date, Json rec)> LastDays(IReadOnlyList<Json> list, string today, int n = 7) =>
            Enumerable.Range(0, n).Select(i => DaysAgo(today, i)).Select(d => (d, list.FirstOrDefault(r => r["date"].Text == d))).ToList();
        /// "A A B": at most 8, and then how many more.
        public static string GradeText(IReadOnlyCollection<string> grades) =>
            grades.Count == 0 ? "-" : string.Join(" ", grades.Take(8)) + (grades.Count > 8 ? $" +{grades.Count - 8}" : "");
        /// The line a player pastes into a chat. Practice says so.
        public static string ShareLine(string date, IEnumerable<string> mods, IReadOnlyCollection<string> grades, double score, bool practice = false) =>
            $"Paid Leave PD Daily {date}{(practice ? " (practice)" : "")} · {Mod.Names(mods)} · {GradeText(grades)} · {Js.Str(score)} pts";
    }

    /// The cut-down game for a store page (packages/client/src/demo.ts); the card itself is in Ui/.
    public static class Demo
    {
        /// Started with `--demo`.
        public static bool On;
        public static readonly string[] Calls = { "traffic-stop", "shoplifter", "noise-complaint" };
        public const int Cases = 1, Shifts = 3;
        public static (string title, string[] lines) EndText(int calls, int cases) => ("That was the demo.", new[]
        {
            $"The full game has {calls} calls, {cases} story cases on the Paid Leave PD board, and a call generator that mixes them into new ones.",
            "Day, dusk and night shifts, rank and a Daily Shift, and co-op with friends.",
            "Your demo career carries over to the full game.",
        });
    }
}
