namespace PaidLeave.Views
{
    /// The tool on screen right now (`HandPose` in handMotion.ts).
    public struct HandMotionPose
    {
        /// 0 = none. At most one, always.
        public int shown;
        /// 0 = at the belt, out of view; 1 = fully up in the hand.
        public double up;
        /// "idle", "draw" or "holster".
        public string phase;
    }

    /// The motion of what the officer holds (handMotion.ts): drawing a tool from the belt, putting it away, and switching from one to
    /// another. Look and feel only: the rules switch tools at once; this decides which one is drawn and how far up it is.
    /// Tools: 0 = nothing, 1 = pistol, 2 = taser, 3 = pepper spray, 4 = a long gun. The sums are `Viewmodel`'s.
    public sealed class HandMotion
    {
        /// Seconds to bring a tool up from the belt, and to put it away.
        public const double DRAW_TIME = 0.3, HOLSTER_TIME = 0.26;
        /// Switching plays both, shortened.
        public const double SWITCH_HOLSTER_TIME = 0.15, SWITCH_DRAW_TIME = 0.2;
        /// Below this the tool is under the bottom edge of the view.
        public const double IN_VIEW_ABOVE = 0.3;

        static readonly string[] PHASES = { "idle", "draw", "holster" };

        readonly Viewmodel pass = new Viewmodel();
        readonly double[] b = new double[11];
        int shown, phase;
        /// Progress through the current phase (0..1), how long it takes, and where `up` was when it began.
        double p = 1, span = DRAW_TIME, from;

        double Up() => phase == 1 ? from + (1 - from) * (1 - (1 - p) * (1 - p)) : phase == 2 ? from * (1 - p * p) : shown == 0 ? 0 : 1;

        public HandMotionPose Pose() => new HandMotionPose { shown = shown, up = Up(), phase = PHASES[phase] };

        /// Moves `dt` seconds toward holding `want`, and returns what to show.
        public HandMotionPose Update(int want, double dt)
        {
            (b[0], b[1], b[2], b[3], b[4], b[5], b[6]) = (shown, p, phase, span, from, want, dt);
            (b[7], b[8], b[9], b[10]) = (DRAW_TIME, HOLSTER_TIME, SWITCH_HOLSTER_TIME, SWITCH_DRAW_TIME);
            pass.Compute(0, b);
            (shown, p, phase, span, from) = ((int)b[0], b[1], (int)b[2], b[3], b[4]);
            return new HandMotionPose { shown = shown, phase = PHASES[phase], up = b[5] };
        }

        /// Jumps straight to holding `want` (start of a call, a shot fired mid-draw, the video).
        public HandMotionPose Snap(int want)
        {
            shown = want;
            phase = 0;
            p = 1;
            from = 0;
            return Pose();
        }
    }
}
