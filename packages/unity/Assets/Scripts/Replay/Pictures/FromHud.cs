using PaidLeave.Front;

namespace PaidLeave.Replay
{
    /// What the video's words need besides PaidLeave.Front.Draw.
    public static class FromHud
    {
        /// Dots of the canvas for each step of the page (render/renderer.ts).
        public static double Out = 1;

        /// `s.slice(from)`
        public static string Tail(string s, int from) => from >= s.Length ? "" : s.Substring(from);
        /// `s.toUpperCase()`: C#'s own leaves the German sharp s alone.
        public static string Upper(string s) => s.ToUpperInvariant().Replace("ß", "SS");
        /// `\s`: C#'s own knows one sign more and one less.
        public const string Space = @"[\s\uFEFF-[\x85]]";

        /// The dashcam's look. Its small sheet is emptied first: a sheet keeps every order, and this one is filled anew for every picture.
        public static void LowRes(PaidLeave.Front.Pen ctx)
        {
            if (Draw.Low != null) Draw.Low.Width = 480;
            Draw.LowRes(ctx);
        }
    }
}
