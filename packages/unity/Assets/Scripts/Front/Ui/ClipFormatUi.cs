namespace PaidLeave.Front
{
    /// The share clip's shape the player last picked (video/clipFormat.ts): `vertical` or `landscape`.
    public static class ClipFormatUi
    {
        public const string Key = "ci.clipFormat";
        /// Vertical is what gets posted, so it is the default.
        static string mem = "vertical";
        public static string Now
        {
            get
            {
                var v = Kept.Get(Key);
                if (v == "vertical" || v == "landscape") mem = v;
                return mem;
            }
            set
            {
                mem = value;
                Kept.Set(Key, value);
            }
        }
        /// The button text for a format.
        public static string Label(string f) => f == "vertical" ? "Vertical 9:16" : "Landscape 16:9";
    }
}
