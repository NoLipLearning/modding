using System;

namespace PaidLeave.Front
{
    /// Settings, Graphics and sound: the whole screen or a window. It begins on the whole screen (Eric, Jan 2), also for whoever had a window before
    /// there was a choice. Not in the browser's settings, so it is kept by itself.
    public static class FullScreenUi
    {
        const string Key = "plpd-window";
        static El pick;

        /// What the player wants.
        public static bool Wanted => Kept.Get(Key) != "1";
        /// The player turned it in another way (the green button on a Mac, Alt and Enter on a PC).
        public static void Turned(bool full)
        {
            if (full != Wanted) Kept.Set(Key, full ? "0" : "1");
            if (pick != null) pick.Value = full ? "full" : "window";
        }
        public static void Bind(Action<bool> go)
        {
            if (Doc.ById("qualitySel")?.Closest(".field") is not { } quality) return;
            var row = Doc.El("div", "field");
            var label = Doc.El("label", null, "Screen");
            label.SetAttribute("for", "fullSel");
            pick = Doc.El("select");
            pick.Id = "fullSel";
            foreach (var (value, name) in new[] { ("full", "Full screen"), ("window", "In a window") })
            {
                var o = Doc.El("option", null, name);
                o.SetAttribute("value", value);
                pick.Append(o);
            }
            // (The Quick tab is made already.)
            row.Data["quick"] = "";
            row.Append(label, pick);
            quality.Before(row);
            pick.Value = Wanted ? "full" : "window";
            pick.On("change", () =>
            {
                Turned(pick.Value == "full");
                go(Wanted);
            });
        }
    }
}
