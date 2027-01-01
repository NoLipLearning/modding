using System;

namespace PaidLeave.Front
{
    /// The display's text size (Settings > Text size: 100, 125 or 150 percent). `Draw.Txt` and the prompt plates use it
    /// themselves; whoever sets `Font` by hand, or spaces lines, uses `Fs`.
    public static class Scale
    {
        static double scale = 1;
        static bool measuring;

        public static void SetTextScale(double s) => scale = s;
        public static double TextScale() => scale;
        /// A font size (or a line height that follows one) at the player's text size.
        public static double Fs(double px) => Js.Round(px * scale);

        /// The display is being laid out, not drawn (Fit.cs): what pops or grows gives its settled size.
        public static void SetMeasuring(bool on) => measuring = on;
        public static bool IsMeasuring() => measuring;
    }
}
