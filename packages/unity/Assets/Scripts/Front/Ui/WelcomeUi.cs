using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The small notes on the title screen (ui/welcome.ts): the beta stamp with the build, "What's new" for who was here before, and
    /// what this computer cannot do.
    public static class WelcomeUi
    {
        /// Newest first.
        public static readonly (string id, string[] lines)[] WhatsNew =
        {
            ("2026-12-05", new[]
            {
                "A ride-along at three times of day, so your first shift is easier to learn.",
                "Two quick questions after some calls (did it make you laugh, would you play again).",
                "Settings: \"Share anonymous numbers\" can turn the beta counts off.",
            }),
        };
        public const string WhatsNewKey = "ci-whats-new";

        /// "Beta · build abc1234 · Fictional agency"
        public static string StampText(string build)
        {
            var sha = build.Split(' ')[0];
            return sha != "" && sha != "dev" && sha != "local" ? $"Beta · build {sha} · Fictional agency" : "Beta · Fictional agency";
        }

        /// What the browser game asks a browser about itself.
        public sealed class Caps
        {
            public bool WebGl2, Recorder, Mic;
            /// What it hears when it runs in Unity. The style sheet (menus.css) hides the note that comes of it.
            public static readonly Caps Here = new Caps { WebGl2 = false, Recorder = true, Mic = false };
        }
        /// What is missing, most important first; empty when all is well.
        public static List<string> Warnings(Caps c)
        {
            var all = new List<string>();
            if (!c.WebGl2) all.Add("This browser cannot draw the game (no WebGL 2). Try a current Chrome, Edge or Firefox, and turn on hardware acceleration.");
            if (!c.Recorder) all.Add("This browser cannot save clips of your calls. Everything else works.");
            if (!c.Mic) all.Add("This browser cannot use a microphone, so co-op voice is off. Everything else works.");
            return all;
        }

        /// Fills the three notes. `returning`: this player has finished a call or a shift before. A new one is shown no news, as
        /// everything is new to them.
        public static void Bind(string build, bool returning, Caps caps = null)
        {
            if (Doc.ById("betaStamp") is { } stamp) stamp.TextContent = StampText(build);

            var card = Doc.ById("whatsNew");
            var (id, lines) = WhatsNew[0];
            if (!returning || Kept.Get(WhatsNewKey) == id) Kept.Set(WhatsNewKey, id);
            else if (card != null)
            {
                var ul = Doc.El("ul");
                ul.Append(lines.Select(l => (Node)Doc.El("li", null, l)).ToArray());
                var ok = Doc.El("button", null, "Got it");
                (ok.Type, ok.Id) = ("button", "whatsNewOk");
                ok.On("click", () =>
                {
                    Kept.Set(WhatsNewKey, id);
                    card.Hidden = true;
                });
                card.ReplaceChildren(Doc.El("b", null, "What's new"), ul, ok);
                card.Hidden = false;
            }

            var missing = Warnings(caps ?? Caps.Here);
            if (Doc.ById("browserWarn") is { } warn && missing.Count > 0)
            {
                warn.TextContent = string.Join(" ", missing);
                warn.Hidden = false;
            }
        }
    }
}
