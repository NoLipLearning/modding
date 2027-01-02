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

        /// Its room below the last line (styles.css).
        const double Foot = 20;
        static double asked = 1;
        /// Off: as the browser game has it, for whoever compares the two (tools/unity/front).
        public static bool Measured = true;
        /// The title screen has more on it than in the browser (Hot Air, Quit, the card that asks for an old save), and all of it has to be seen in any
        /// window (Eric, Jan 2: "fix menu ratio"). So that one is measured: if it does not fit, its buttons go closer together, and if that
        /// is not enough all of it is drawn smaller. Call it whenever something comes onto that screen or the menu turns to another.
        public static void Fit()
        {
            var home = Doc.Query("#menu .screen.home");
            void At(double size) => Doc.Root.Style["--ui"] = Js.Str(Now = size);
            void Close(bool on) => Doc.Root.ToggleAttribute("data-short", on);
            At(asked);
            Close(Css.View.H / asked <= Short);
            if (!Measured || home == null || home.Hidden || Doc.ById("menu") is not { Hidden: false }) return;
            // How many times as high as the window it is: to below its last line, which hangs at the bottom when there is room.
            double Over() => home.QuerySelector(".homeFoot")?.GetBoundingClientRect() is { } foot ? (foot.Y + foot.H + Foot * Now - home.GetBoundingClientRect().Y) / Css.View.H : 1;
            if (Over() <= 1.001) return;
            Close(true);
            for (var i = 0; i < 6 && Over() is var over && over > 1.001 && Now > 0.5; i++) At(Math.Max(0.5, Math.Floor(Now / over * 100) / 100));
        }

        /// Keeps the menus at the right size for the window. Call what comes back when a setting changes.
        public static Action Bind(Settings settings)
        {
            void Apply()
            {
                var (w, h) = (Css.View.W, Css.View.H);
                asked = MenuScale(settings, w, h);
                Fit();
            }
            Doc.On("resize", _ => Apply());
            // (A card on the title screen was answered.)
            Doc.On("click", e => { if (e.Target?.Closest(".screen.home") != null) Fit(); });
            Apply();
            return Apply;
        }
    }
}
