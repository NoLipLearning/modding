using System;
using System.Collections.Generic;

namespace PaidLeave.Front
{
    /// The player's own keys on the page (ui/keysUi.ts).
    public static class KeysUi
    {
        /// Writes the player's keys into every `<kbd data-act>` there is.
        public static void FillLabels(Settings settings)
        {
            var map = Keys.Resolve(settings.Keys);
            foreach (var e in Doc.QueryAll("kbd[data-act]"))
                if (map.TryGetValue(e.Data["act"], out var code)) e.TextContent = Keys.Label(code);
        }

        /// The "Change keys" list: click an action, press a key. Esc calls it off; a key somebody else has swaps over; fixed keys are
        /// refused. What comes back writes the list again.
        public static Action Bind(Settings settings, Action onChange)
        {
            var list = Doc.ById("rebindList");
            if (list == null) return () => { };
            string waiting = null;
            var buttons = new Dictionary<string, El>();
            void Render()
            {
                var map = Keys.Resolve(settings.Keys);
                foreach (var (a, _, _) in Keys.Actions)
                {
                    var b = buttons[a];
                    b.QuerySelector("kbd").TextContent = waiting == a ? "Press a key…" : Keys.Label(map[a]);
                    b.ClassList.Toggle("waiting", waiting == a);
                }
                FillLabels(settings);
            }
            var rows = new List<Node>();
            foreach (var (action, label, _) in Keys.Actions)
            {
                var a = action;
                var b = Doc.El("button");
                b.Type = "button";
                b.ClassName = "rebindRow";
                b.Data["action"] = a;
                b.Append(Doc.El("span", null, label), Doc.El("kbd"));
                b.On("click", () =>
                {
                    waiting = waiting == a ? null : a;
                    Render();
                });
                buttons[a] = b;
                rows.Add(b);
            }
            list.ReplaceChildren(rows.ToArray());

            Doc.On("keydown", e =>
            {
                if (waiting == null) return;
                // Left the Controls screen without pressing one: the wait is over, and this key is for the game.
                if (list.Closest("[hidden]") != null)
                {
                    waiting = null;
                    Render();
                    return;
                }
                e.PreventDefault();
                e.StopPropagation();
                if (e.Code != "Escape" && Keys.CanBind(waiting, e.Code))
                {
                    settings.Keys = Keys.Rebind(settings.Keys, waiting, e.Code);
                    onChange();
                }
                waiting = null;
                Render();
            });
            Doc.ById("keysReset")?.On("click", () =>
            {
                settings.Keys = new Dictionary<string, string>();
                waiting = null;
                onChange();
                Render();
            });
            Render();
            return Render;
        }
    }
}
