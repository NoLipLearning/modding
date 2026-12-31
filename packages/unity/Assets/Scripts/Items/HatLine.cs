using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;

namespace PaidLeave.Items
{
    /// As `render/sculpt/hatLine.ts`.
    public static class HatLine
    {
        /// How hats and heads agree (Eric, Dec 23: hair stuck out through hats). A hat is made once, for the
        /// bare everyday skull. The hair gives way: under a hat it is pressed down to a thin layer on the skull
        /// and swells out again below the edge, whatever the hairdo is (`pressed`, used by `headSdf`). A big
        /// head bends its hat with the very shape that bent the head (`bigPoint` in bigHead.ts). So a new hat, a
        /// new hairdo or a new head needs no numbers of its own. Checked by test/hatFit.test.ts.
        /// The hat's edge at the forehead, in the neck pivot's space: over the hairline, clear of raised brows.
        public const double EDGE_Y = 0.262;
        public const double EDGE_Z = 0.13;
        /// Hats sit lower at the back: how far the edge drops for each unit further back.
        public const double EDGE_DROP = 0.11;


        public static string CoverOf(string hat) => (hat == "visor" || hat == "headlamp" ? "band" : "crown");
        /// Half the height of a band, and where its middle is above the edge.
        public const double BAND_MID = 0.012;
        public const double BAND_HALF = 0.018;
        /// The layer of hair left under a hat, and how fast it swells out again past the edge.
        public const double PRESSED = 0.01;
        public const double SWELL = 0.8;
        public const double SWELL_ABOVE = 0.45;

        /// How thick the hair may be at a spot (pivot space).
        public static double Pressed(string cover, double y, double z)
        {
            double h = y - EDGE_Y - EDGE_DROP * (z - EDGE_Z);
            double past = cover == "crown" ? -0.006 - h : Math.Abs(h - BAND_MID) - BAND_HALF;
            // Slower above a band, or the hair on top overhangs it like a mushroom.
            double swell = cover == "band" && h > BAND_MID ? SWELL_ABOVE : SWELL;
            return PRESSED + swell * Math.Max(0, past);
        }
    }
}
