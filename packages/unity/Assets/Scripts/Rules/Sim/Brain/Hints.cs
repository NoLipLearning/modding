// From packages/sim/src/brain/hints.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class BrainHints
    {
        /// <summary>
        /// Where each kind of person's traits should sit, so a brain agrees with what the person already is
        /// (docs/traffic-stop.md personalities, `driver/temper.ts`). The dice only add a little variety.
        /// </summary>
        internal static readonly Table<Table<double?>> TEMPER = new Table<Table<double?>> {
            ["calm"] = new Table<double?> { ["nervous"] = 0.2, ["rude"] = 0.25, ["bold"] = 0.45 },
            ["nervous"] = new Table<double?> { ["nervous"] = 0.85, ["bold"] = 0.2 },
            ["drunk"] = new Table<double?> { ["chatty"] = 0.8, ["rude"] = 0.6, ["dumb"] = 0.7, ["bold"] = 0.6 },
            ["hostile"] = new Table<double?> { ["rude"] = 0.85, ["bold"] = 0.85, ["nervous"] = 0.2 },
        };

        /// <summary>Personalities (content/dialogue/personalities.json). These win over the temper where both speak.</summary>
        internal static readonly Table<Table<double?>> PERSONALITY = new Table<Table<double?>> {
            ["nervous"] = new Table<double?> { ["nervous"] = 0.85, ["bold"] = 0.2 },
            ["chief"] = new Table<double?> { ["bold"] = 0.8, ["rude"] = 0.7 },
            ["traveler"] = new Table<double?> { ["chatty"] = 0.7, ["dumb"] = 0.55 },
            ["stoner"] = new Table<double?> { ["dumb"] = 0.7, ["weird"] = 0.7, ["nervous"] = 0.2 },
            ["streamer"] = new Table<double?> { ["chatty"] = 0.85, ["weird"] = 0.6, ["bold"] = 0.6 },
            ["hurry"] = new Table<double?> { ["rude"] = 0.65, ["chatty"] = 0.3 },
            ["over"] = new Table<double?> { ["chatty"] = 0.85, ["nervous"] = 0.6 },
            ["bored"] = new Table<double?> { ["chatty"] = 0.15, ["rude"] = 0.4 },
            ["theater"] = new Table<double?> { ["weird"] = 0.75, ["chatty"] = 0.7 },
        };

        /// <summary>A suspect or driver: the personality (if the call has one) first, then the temper they started with.</summary>
        public static Table<double?> DriverHint(string personality, string temper)
        {
            return Js.Make(new Table<double?>(TEMPER[temper]), o1 =>
            {
                o1.Merge(Js.Truthy(personality) ? PERSONALITY[personality] : null);
            });
        }

        internal static readonly Table<Table<double?>> CIVILIAN = new Table<Table<double?>> {
            ["calm"] = new Table<double?> { ["nervous"] = 0.25 },
            ["panic"] = new Table<double?> { ["nervous"] = 0.85, ["bold"] = 0.15 },
            ["freeze"] = new Table<double?> { ["nervous"] = 0.75, ["bold"] = 0.2 },
            ["film"] = new Table<double?> { ["chatty"] = 0.6, ["weird"] = 0.55, ["bold"] = 0.55 },
            ["refuse"] = new Table<double?> { ["rude"] = 0.75, ["bold"] = 0.6 },
        };

        public static Table<double?> CivilianHint(string behavior) => CIVILIAN[behavior];

        /// <summary>Unit 14 is a steady, chatty rookie-ish partner; the dog is bold and not clever.</summary>
        public static readonly Table<double?> BACKUP_HINT = new Table<double?> {
            ["bold"] = 0.65,
            ["chatty"] = 0.6,
            ["nervous"] = 0.3,
            ["rude"] = 0.3,
        };

        public static readonly Table<double?> K9_HINT = new Table<double?> {
            ["bold"] = 0.7,
            ["dumb"] = 0.6,
            ["chatty"] = 0.1,
            ["rude"] = 0.1,
        };
    }
}
