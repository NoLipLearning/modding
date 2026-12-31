using System;
using System.Linq;

namespace PaidLeave.Front
{
    /// The pause screen (ui/pause.ts): Resume, Restart, a few settings, the list of keys, the bug report, and a Quit that asks first.
    /// Esc goes back one step; on the first page the game's own Esc goes on with the call.
    public sealed class PauseUi
    {
        public sealed class Hooks
        {
            public Action Resume;
            /// Starts the call or shift over: with a new seed, or (true) the very same one.
            public Action<bool> Restart;
            public Action Quit;
            /// Leaves the ride-along for good; it counts as done.
            public Action Skip;
            /// Sends a bug report and then tells whether it went and what to say to the player. No words: it came to nothing.
            public Action<string, Action<bool, string>> Report;
            /// The bug page just opened: keep the clip of the last seconds. May be null.
            public Action OpenBug;
        }
        /// What is being paused: that decides the words, and whether there is a Restart.
        public sealed class Kind
        {
            /// `Host`: this player's room, so leaving ends the call for everyone.
            public bool Coop, Host, Shift, Tutorial;
            /// A Daily Shift: `official` or `practice`. Its seed is the day's, so there is one restart, and that is practice.
            public string Daily;
        }

        readonly Hooks hooks;
        readonly El root;
        readonly El[] views;
        readonly Action syncLive;
        Kind kind = new Kind();
        Action pending;
        /// Opened by the bug button outside a call: there is no pause screen to go back to.
        bool alone;

        public bool Visible => !root.Hidden;
        /// Open as the bug report by itself, not as a pause screen.
        public bool Alone => alone && !root.Hidden;

        public static PauseUi Bind(Settings settings, Action onChange, Hooks hooks) => new PauseUi(settings, onChange, hooks);

        static El Id(string id) => Doc.ById(id);
        string Noun => kind.Shift ? "shift" : "call";

        PauseUi(Settings settings, Action onChange, Hooks hooks)
        {
            this.hooks = hooks;
            root = Id("pause");
            views = root.QuerySelectorAll("section[data-view]").ToArray();
            syncLive = MenuUi.BindLiveSettings("pQualitySel", "pVolumeRange", "pVoiceRange", "pSensRange", settings, onChange);
            // The list of keys is the menu's own; no second one to keep up to date.
            if (Doc.Query("#menu .keys") is { } keys) Id("pauseKeys").ReplaceChildren(keys.Children.Select(c => c.Clone(true)).ToArray());

            root.On("click", e =>
            {
                var b = e.Target.Closest("[data-view]");
                if (b == null || b.Tag != "button") return;
                if (alone && b.Data["view"] == "main") Hide();
                else SetView(b.Data["view"]);
            });
            Id("pauseResume").On("click", hooks.Resume);
            Id("pauseRestart").On("click", () => Ask($"Restart this {Noun}?",
                $"Progress on this {Noun} is lost.{(kind.Daily == "official" ? " This is today's official run: a restart is a practice run, and the official result is lost." : "")}",
                $"Restart {Noun}", () => hooks.Restart(false)));
            Id("pauseSame").On("click", () => Ask($"Retry this {Noun} with the same seed?",
                "Progress is lost. Everything is rolled exactly as before: same people, same twists.", "Retry same seed", () => hooks.Restart(true)));
            Id("pauseQuit").On("click", () => Ask(kind.Coop ? "Back to the lobby?" : $"Quit this {Noun}?",
                !kind.Coop ? $"Progress on this {Noun} is lost."
                : kind.Host ? $"This ends the {Noun} for everyone. You all go back to the lobby, still in the room."
                : $"You go back to the lobby, still in the room. The {Noun} goes on for your team, and your officer waits where they are. You can get back in from the lobby.",
                kind.Coop ? "Back to lobby" : "Quit to menu", hooks.Quit));
            Id("pauseSkip").On("click", () => Ask("Skip the tutorial?", "Sgt. Dozer goes back to his coffee. You can replay it from the title screen.",
                "Skip tutorial", hooks.Skip));
            Id("pauseYes").On("click", () => pending?.Invoke());
            var (text, send, status) = (Id("bugText"), Id("bugSend"), Id("bugStatus"));
            send.On("click", () =>
            {
                var says = text.Value.Trim();
                if (says == "")
                {
                    status.TextContent = "Write a line or two about what happened first.";
                    text.Focus();
                    return;
                }
                send.Disabled = true;
                status.TextContent = "Sending…";
                hooks.Report(says, (ok, message) =>
                {
                    send.Disabled = false;
                    status.TextContent = message ?? "It could not be sent. Try again in a moment.";
                    if (ok && message != null) text.Value = "";
                });
            });

            // Whoever listens to the keys after this one has to be bound after it.
            Doc.On("keydown", e =>
            {
                if (root.Hidden) return;
                if (e.Key == "Escape" && views[0].Hidden)
                {
                    e.PreventDefault();
                    e.StopPropagation();
                    if (alone) Hide();
                    else SetView("main");
                }
                else if (e.Key == "Tab")
                {
                    // The keyboard stays in here.
                    var items = root.QuerySelectorAll("button, select, textarea, input:not([type=hidden])").Where(x => x.OffsetParent != null).ToList();
                    e.PreventDefault();
                    // Not the game's Tab as well, which shows and hides the list of keys.
                    e.StopPropagation();
                    // Nowhere yet, and backwards: that is the last but one, as it always was.
                    var to = items.IndexOf(Doc.ActiveElement) + (e.ShiftKey ? -1 : 1) + items.Count;
                    if (items.Count > 0) items[to % items.Count].Focus();
                }
                // What is typed in a bug report over the video, the review or the menu is for the report only.
                else if (alone) e.StopPropagation();
            });
        }

        /// The strip over the report: what happened in the game meanwhile.
        static void Say(string now) => (Id("bugNow").TextContent, Id("bugNow").Hidden) = (now, now == "");

        void SetView(string v)
        {
            foreach (var s in views) s.Hidden = s.Data["view"] != v;
            root.ScrollTop = 0;
            var first = views.First(s => s.Data["view"] == v).QuerySelector(v == "main" ? "#pauseResume" : v == "bug" ? "#bugText" : ".navBtn.primary, .back");
            if (v == "bug")
            {
                Id("bugStatus").TextContent = "";
                Say("");
                hooks.OpenBug?.Invoke();
            }
            first?.Focus();
        }
        void Ask(string title, string note, string yes, Action action)
        {
            Id("pauseAsk").TextContent = title;
            Id("pauseAskNote").TextContent = note;
            Id("pauseYesText").TextContent = yes;
            pending = action;
            SetView("confirm");
        }

        public void Show(Kind k)
        {
            alone = false;
            kind = k;
            syncLive();
            Id("pauseEye").TextContent = k.Coop ? "Co-op · bodycam paused" : "Bodycam paused";
            Id("pauseNote").TextContent = k.Coop ? "The call goes on for your team. You stand still until you resume." : $"The {Noun} is on hold.";
            var daily = !string.IsNullOrEmpty(k.Daily);
            var (restart, quit) = (Id("pauseRestart"), Id("pauseQuit"));
            restart.Hidden = k.Coop;
            // The Daily has one seed; its restart is always the same shift, as practice.
            Id("pauseSame").Hidden = k.Coop || daily;
            Id("pauseSkip").Hidden = !k.Tutorial;
            restart.QuerySelector(".nt").TextContent = daily ? "Restart as practice" : $"Restart {Noun}";
            restart.QuerySelector(".nd").TextContent = daily ? "The same Daily shift, as a practice run" : $"Same {Noun}, new seed";
            quit.QuerySelector(".nd").TextContent = k.Coop ? "Back to the lobby" : $"Leave this {Noun}";
            quit.QuerySelector(".nt").TextContent = k.Coop ? "Back to lobby" : "Quit to menu";
            root.Hidden = false;
            SetView("main");
        }
        /// Straight to the bug report (F8). `now`: what changed in the game while it was being written.
        public void OpenBug(string now = "")
        {
            if (root.Hidden) return;
            SetView("bug");
            Say(now);
        }
        /// The bug report by itself, outside a call: Back and Esc close it.
        public void OpenBugAlone(string now = "")
        {
            alone = true;
            root.Hidden = false;
            SetView("bug");
            Say(now);
        }
        public void Hide()
        {
            alone = false;
            root.Hidden = true;
            pending = null;
            if (root.Contains(Doc.ActiveElement)) Doc.ActiveElement.Blur();
        }
    }
}
