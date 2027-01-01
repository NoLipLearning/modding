// From packages/sim/src/shiftShape.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ShiftShapeShape
    {
        public ISceneCastIncCivilians inc;
    }

    public static class ShiftShape
    {
        /// <summary>
        /// A shift has a shape (Eric, Dec 25): easy, build up, rest, big one, then home. The first call is a
        /// light one, the loud and dangerous calls are held back, dispatch goes quiet for a moment, and one of
        /// them is the finale. After it nobody waits for a clock to run out: you drive back and sign off.
        /// </summary>
        /// <summary>The finales. They do not come earlier in the shift.</summary>
        public static readonly JsSet<string> BIG_CALLS = new JsSet<string>(new List<string> {
            "bank-heist",
            "cartel-shootout",
            "barricaded-man",
            "gas-station-armed",
            "robbery-in-progress",
            "bar-fight",
            "test-drive",
            "grill-incident",
        });

        /// <summary>Light calls to open with: somebody to talk to, nobody armed.</summary>
        public static readonly JsSet<string> EASY_CALLS = new JsSet<string>(new List<string> {
            "traffic-stop",
            "welfare-check",
            "gamer-welfare",
            "slumped-driver",
            "noise-complaint",
            "flamingo-violation",
            "bake-sale",
            "birch-produce",
            "spin-cycle",
            "free-refill",
            "evidence-return",
            "pump-dispute",
            "motel-noise",
            "drunk-disorderly",
            "unit-13",
            "case-karaoke-night",
            "case-chiefs-parking-spot",
            "case-mailbox-bandit",
        });

        /// <summary>With this much of the shift left (seconds) the next call is the big one.</summary>
        internal const double BIG_LEFT = 390;

        /// <summary>Shorter shifts than this (tests, quick starts) have no room for a shape.</summary>
        internal static readonly double SHAPED_FROM = 12 * 60;

        /// <summary>The quiet before it (seconds).</summary>
        public static readonly List<double> REST = new List<double> { 35, 45 };

        /// <summary>The drive back: at most this long, and signing off by hand counts after a moment.</summary>
        internal const double HOME_S = 75;

        internal const double HOME_AT_LEAST = 5;

        /// <summary>This close to the station (metres) is back.</summary>
        internal const double HOME_M = 25;

        /// <summary>After the last call, a breath before dispatch sends you home.</summary>
        internal const double HOME_AFTER = 6;

        public const string HOME_LINE = "That's it, that's the last one. Bring the car back.";

        internal static bool Shaped(Shift s) =>
            s.opts.tutorial == null
            && s.opts.pursuitRun != true
            && s.opts.firstShift != true
            && s.opts.freeRoam != true
            && s.length >= SHAPED_FROM;

        /// <summary>The big one is out, under way or over (not one that went to another unit).</summary>
        internal static bool BigOut(Shift s) => s.calls.Exists(c => c.big == true && c.state != "handedOff");

        /// <summary>Whether a call put out `ahead` seconds from now is the big one.</summary>
        public static bool BigNext(Shift s, double ahead = 0) =>
            Shaped(s)
            && !BigOut(s)
            && s.t + ahead >= s.length - BIG_LEFT;

        /// <summary>One place for each call, so the opener with the most places does not open half of all shifts.</summary>
        internal static List<T> OnePerCall<T>(List<T> options, double seed) where T : IShiftShapeShape
        {
            var by = new JsMap<string, List<T>>();
            foreach (var o in options) by.Set(o.inc.id, new List<T>(by.Get(o.inc.id) ?? new List<T>()) { o });
            return new List<List<T>>(by.Values()).ConvertAll(places => places[(int)(seed % places.Count)]);
        }

        /// <summary>Narrows the options for the next call to where the shift is. Leaves them alone when nothing fits.</summary>
        public static List<T> ShapeOptions<T>(Shift s, List<T> options) where T : IShiftShapeShape
        {
            if (!Shaped(s)) return options;
            var big = options.FindAll(o => BIG_CALLS.Has(o.inc.id));
            if (BigNext(s)) return big.Count != 0 ? OnePerCall(big, s.opts.seed) : options;
            var small = options.FindAll(o => !BIG_CALLS.Has(o.inc.id));
            var easy = small.FindAll(o => EASY_CALLS.Has(o.inc.id));
            if (s.calls.Count == 0 && easy.Count != 0) return OnePerCall(easy, s.opts.seed);
            return small.Count != 0 ? small : options;
        }

        /// <summary>Whether the shift holds its pursuit back for the finale (instead of the old one in three).</summary>
        public static readonly Func<Shift, bool> isShaped = Shaped;

        /// <summary>The big one is still going (or its aftermath is): the clock does not cut it short.</summary>
        public static readonly Func<Shift, bool> inFinale = BigOut;

        /// <summary>Nothing more is coming: the big one is over, or there is no time for another call.</summary>
        public static bool HeadingHome(Shift s, double lastCallAt)
        {
            if (s.opts.tutorial != null || s.opts.pursuitRun == true || s.opts.freeRoam == true) return false;
            if (s.home != null) return true;
            var last = s.calls.FromEnd(1);
            if (last != null && last.state != "done" && last.state != "handedOff") return false;
            if (!BigOut(s) && s.t < lastCallAt) return false;
            return s.t >= (last?.endedAt ?? 0) + HOME_AFTER;
        }

        /// <summary>Where the car goes back to.</summary>
        public static Vec3 StationAt(Shift s) => s.level.points["patrolCarStart"] ?? s.level.points["playerStart"];

        /// <summary>True once they are back, have signed off by radio, or have had long enough.</summary>
        public static bool IsHome(Shift s, bool signedOff)
        {
            var gone = s.t - s.home.at;
            if (gone >= HOME_S) return true;
            if (gone < HOME_AT_LEAST) return false;
            var p = StationAt(s);
            return signedOff || s.patrol.officers.Exists(
                o => o.alive
                && o.away != true
                && V8.Hypot(o.pos.x - p.x, o.pos.z - p.z) <= HOME_M
            );
        }
    }
}
