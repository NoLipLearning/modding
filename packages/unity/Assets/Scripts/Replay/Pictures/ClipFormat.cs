using System;

namespace PaidLeave.Replay
{
    /// The browser's `localStorage`, for what the video remembers. It may throw (blocked or full): nothing is lost but the memory.
    public interface IVideoMemory
    {
        /// Null when there is nothing by that name.
        string Get(string name);
        void Set(string name, string text);
    }

    /// The share clip's shape (video/clipFormat.ts).
    public sealed class ClipFormat
    {
        public const string Landscape = "landscape", Vertical = "vertical";
        const string Key = "ci.clipFormat";
        readonly IVideoMemory kept;
        /// Vertical is what gets posted, so it is the default; landscape is one click away.
        string mem = Vertical;

        public ClipFormat(IVideoMemory kept) => this.kept = kept;

        /// The shape the player last picked (kept on this computer only).
        public string Get()
        {
            try
            {
                var v = kept.Get(Key);
                if (v == Vertical || v == Landscape) mem = v;
            }
            catch (Exception) { /* Blocked: keep the pick in memory. */ }
            return mem;
        }
        public void Set(string f)
        {
            mem = f;
            try { kept.Set(Key, f); }
            catch (Exception) { /* Blocked: the pick lasts until the game is closed. */ }
        }
        /// The button text for a format.
        public static string FormatLabel(string f) => f == Vertical ? "Vertical 9:16" : "Landscape 16:9";
    }
}
