using System;

namespace PaidLeave.Front
{
    /// How big the menus are drawn (ui/uiScale.ts).
    public static class UiScaleUi
    {
        /// The least room a menu is laid out for: the size never grows past what still fits.
        const double RoomW = 1060, RoomH = 660;
        /// Below this height the title screen packs its buttons closer (`data-short`).
        const double Short = 820;

        /// By itself it goes by the window: 100 percent on a 1080p screen, 125 at 1440p, 150 at 4K. The player's own pick wins.
        public static double MenuScale(Settings s, double w, double h)
        {
            var auto = h >= 1700 ? 1.5 : h >= 1200 ? 1.25 : 1;
            var fits = Math.Min(w / RoomW, h / RoomH);
            return Math.Max(1, Math.Min(s.TextAuto ? auto : s.TextScale, fits));
        }
        /// The size the menus are at now (1 = 100 percent).
        public static double Now { get; private set; } = 1;

        /// Keeps the menus at the right size for the window. Call what comes back when a setting changes.
        public static Action Bind(Settings settings)
        {
            void Apply()
            {
                var (w, h) = (Css.View.W, Css.View.H);
                Now = MenuScale(settings, w, h);
                Doc.Root.Style["--ui"] = Js.Str(Now);
                Doc.Root.ToggleAttribute("data-short", h / Now <= Short);
            }
            Doc.On("resize", _ => Apply());
            Apply();
            return Apply;
        }
    }
}
