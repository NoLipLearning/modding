using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

namespace PaidLeave.Planner
{
    /// The level editor on the C# page: the bar, the line under it, the plan and the help, all inside `#editor`, with its mouse
    /// and keys (the page half of client/src/editor/editor.ts). `Mount` puts it behind the menu's "Level editor" button.
    public sealed class EditorPage : IEditorPanel
    {
        readonly El root, status, wrap;
        readonly Art canvas;
        readonly Action freeMouse;
        readonly Dictionary<string, El> lists = new Dictionary<string, El>();

        EditorPage(El root, Action freeMouse)
        {
            (this.root, this.freeMouse) = (root, freeMouse);
            status = Doc.El("div", "ed-status");
            status.Id = "edStatus";
            canvas = (Art)Doc.El("canvas", "ed-canvas");
            canvas.Id = "edCanvas";
            // The plan fills a box that flexes; the canvas is sized to it, never the other way round.
            wrap = Doc.El("div", "ed-wrap");
            wrap.Append(canvas);
        }

        /// `freeMouse` lets go of the mouse if a call still holds it. The rest as in `EditorMount`.
        public static EditorMount Mount(IEditorGame game, Json levels, IReadOnlyList<(string id, string level)> calls, Action freeMouse)
        {
            var page = new EditorPage(Doc.ById("editor"), freeMouse);
            var mount = new EditorMount(page, game, levels, calls, page.canvas.Sheet);
            page.Fill(mount.Editor);
            Doc.ById("editorBtn")?.On("click", mount.Pressed);
            return mount;
        }

        void Fill(Editor e)
        {
            var bar = Doc.El("div", "ed-bar");
            foreach (var c in e.Bar)
            {
                var id = c.Id;
                El on;
                if (c.Choices != null)
                {
                    lists[id] = on = Doc.Create("select");
                    on.Append(c.Choices.Select(o => (Node)Doc.Option(o.text, o.value)).ToArray());
                    on.On("change", () => e.Choose(id, on.Value));
                }
                else
                {
                    on = Doc.El("button", c.Look, c.Text);
                    on.Type = "button";
                    on.On("click", () => e.Press(id));
                }
                on.Id = id;
                bar.Append(on);
            }
            root.ReplaceChildren(bar, status, wrap, Doc.El("div", "ed-help", Editor.Help));

            canvas.On("contextmenu", h => h.PreventDefault());
            canvas.On("mousedown", h => e.MouseDown(h.Button, h.ClientX, h.ClientY));
            canvas.On("wheel", h =>
            {
                h.PreventDefault();
                e.Wheel(h.ClientX, h.ClientY, h.DeltaY);
            });
            Doc.On("mousemove", h => e.MouseMove(h.ClientX, h.ClientY));
            Doc.On("mouseup", _ => e.MouseUp());
            Doc.On("keydown", h =>
            {
                if (e.Key(h.Code, h.CtrlKey || h.MetaKey, h.ShiftKey, h.Target?.Tag == "select")) h.PreventDefault();
            });
            Doc.On("resize", _ => e.Resized());
        }

        static Box Of(El e)
        {
            var r = e.GetBoundingClientRect();
            return new Box(r.X, r.Y, r.W, r.H);
        }
        void IEditorPanel.Show(bool on) => root.Hidden = !on;
        void IEditorPanel.Say(string text, bool bad)
        {
            status.TextContent = text;
            status.ClassList.Toggle("bad", bad);
        }
        void IEditorPanel.Chosen(string id, string value) => lists[id].Value = value;
        Box IEditorPanel.Room => Of(wrap);
        Box IEditorPanel.Canvas => Of(canvas);
        void IEditorPanel.Drawn() => Doc.Changed = true;
        void IEditorPanel.FreeMouse() => freeMouse?.Invoke();
        void IEditorPanel.SaveFile(string name, string text) => Doc.Host?.Save(name, text);
    }
}
