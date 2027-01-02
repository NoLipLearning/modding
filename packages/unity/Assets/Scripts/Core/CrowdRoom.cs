using System;
using System.Globalization;
using PaidLeave.Front;

namespace PaidLeave.Core
{
    /// How big a crowd this computer can hold (`Gather.Share`), so that nobody pays for more people with lag. The first time half of them come.
    /// After that it goes by how the calls with a crowd ran: fewer next time if the pictures came too slowly, more if there was time left over.
    /// Nobody vanishes or turns up in the middle of a call, and the rules only ever see the number that was settled before it began.
    public sealed class CrowdRoom
    {
        /// The 2: what the slower builds before Jan 2 had settled on doesn't count any more.
        const string Name = "ci-crowd-room-2";
        public const double Least = 0.25, First = 0.5;
        /// A picture longer than this (ms) on average is too slow: below some 56 a second. Unless hardly any of it is work: then the screen is slow.
        const double Slow = 17.8, Busy = 8;
        /// With less work than this in one, there is room for more.
        const double Easy = 9.5;
        /// That many pictures, after the first few of a call, before they say anything; a longer one (ms) is a stall and says nothing.
        const int Enough = 600, Skip = 90;
        const double Stall = 80;

        double ms, work, came;
        int n, seen;
        /// For a film or a check: always this much.
        readonly double? always;
        public double Share { get; private set; }

        public CrowdRoom(double? always = null)
        {
            this.always = always;
            Share = always ?? (double.TryParse(Kept.Get(Name), NumberStyles.Float, CultureInfo.InvariantCulture, out var s) && s >= Least && s <= 1 ? s : First);
        }

        /// One picture of a call with a crowd took `ms`, and making it `made`. `came`: the share of the crowd that is there (`Gather.Of`).
        /// `rough`: the graphics are turned down already, so time left over is not for more people.
        public void Frame(double ms, double made, double came, bool rough)
        {
            if (always != null) return;
            if (came != this.came) Over();
            this.came = came;
            if (++seen <= Skip || ms > Stall) return;
            (this.ms, work) = (this.ms + ms, work + made);
            if (++n % Enough != 0) return;
            // From the share that came, not from the last answer: a long shift doesn't add up.
            double each = this.ms / n, busy = work / n;
            var s = each > Slow && busy > Busy ? came * Math.Max(0.6, Slow * 0.95 / each) : each <= Slow && busy < Easy && !rough ? came * 1.25 : came;
            s = Math.Round(Math.Max(Least, Math.Min(1, s)), 2);
            if (s == Share) return;
            Share = s;
            Kept.Set(Name, s.ToString(CultureInfo.InvariantCulture));
        }

        /// The call or the shift is over: the next one is counted from the start.
        public void Over() => (ms, work, n, seen) = (0, 0, 0, 0);
    }
}
