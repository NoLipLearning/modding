namespace PaidLeave.Items
{
    /// Drawing a tool from the belt, putting it away, and switching from one to another (handMotion.ts). The rules switch at once; this
    /// decides which tool is drawn and how far up it is. Tools: 0 nothing, 1 pistol, 2 taser, 3 pepper spray. The sums are Viewmodel.cs's.
    public sealed class HandMotion
    {
        /// Seconds to bring a tool up from the belt, to put it away, and the same two shortened for a switch.
        public const double DrawTime = 0.3, HolsterTime = 0.26, SwitchHolsterTime = 0.15, SwitchDrawTime = 0.2;
        /// Below this the tool is under the bottom edge of the view.
        public const double InViewAbove = 0.3;

        public enum Phase { Idle, Draw, Holster }
        public struct Pose
        {
            /// The tool drawn on screen right now (0: none).
            public int shown;
            /// 0: at the belt, out of view. 1: fully up in the hand.
            public double up;
            public Phase phase;
        }

        readonly Viewmodel sums = new Viewmodel();
        readonly double[] b = new double[20];
        int shown;
        /// How far through the phase (0..1), how long it takes, and where `up` was when it began.
        double p = 1, span = DrawTime, from;
        Phase phase = Phase.Idle;

        /// Moves `dt` seconds toward holding `want`, and says what to show.
        public Pose Update(int want, double dt)
        {
            b[0] = shown;
            b[1] = p;
            b[2] = (int)phase;
            b[3] = span;
            b[4] = from;
            b[5] = want;
            b[6] = dt;
            b[7] = DrawTime;
            b[8] = HolsterTime;
            b[9] = SwitchHolsterTime;
            b[10] = SwitchDrawTime;
            sums.Compute(0, b);
            shown = (int)b[0];
            p = b[1];
            phase = (Phase)(int)b[2];
            span = b[3];
            from = b[4];
            return new Pose { shown = shown, phase = phase, up = b[5] };
        }
        /// Straight to holding `want` (start of a call, a shot fired mid-draw, the video).
        public Pose Snap(int want)
        {
            shown = want;
            phase = Phase.Idle;
            p = 1;
            from = 0;
            return Now();
        }
        public Pose Now() => new Pose { shown = shown, up = Up(), phase = phase };
        // A draw starts fast and settles; a holster starts slow and drops away.
        double Up() => phase == Phase.Draw ? from + (1 - from) * (1 - (1 - p) * (1 - p)) : phase == Phase.Holster ? from * (1 - p * p) : shown == 0 ? 0 : 1;
    }
}
