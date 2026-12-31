using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

namespace PaidLeave.Planner
{
    using Pen = PaidLeave.Front.Pen;

    // The game has another Sheet of its own (Canvas.cs).
    using Sheet = PaidLeave.Front.Sheet;

    /// Something to press or to choose from in the editor's bar. `Look` is the old CSS class.
    public sealed class Control
    {
        public string Id, Text, Look;
        /// For a list to choose from: what it says and what it stands for. Null for a button.
        public List<(string text, string value)> Choices;
    }

    /// A box on the screen, in the same pixels the mouse is told in.
    public struct Box
    {
        public double x, y, w, h;
        public Box(double x, double y, double w, double h) => (this.x, this.y, this.w, this.h) = (x, y, w, h);
    }

    /// Everything around the plan: a bar of controls (`Editor.Bar`), a line that says what is going on, the plan itself and a
    /// line of help (`Editor.Help`), from top to bottom. Whoever draws it calls `Press`, `Choose`, `MouseDown` and the others.
    public interface IEditorPanel
    {
        /// Shows or hides the whole editor.
        void Show(bool on);
        /// The line under the bar; `bad` in the warning colour.
        void Say(string text, bool bad);
        /// List `id` now stands on `value`.
        void Chosen(string id, string value);
        /// The room there is for the plan, and where the plan is (it fills that room, but is never under 320 by 240).
        Box Room { get; }
        Box Canvas { get; }
        /// There is a new picture in `Editor.Sheet`.
        void Drawn();
        /// Lets go of the mouse if a call still holds it.
        void FreeMouse();
        /// Hands the player a file to keep.
        void SaveFile(string name, string text);
    }

    public sealed class EditorHandlers
    {
        /// Every level file as written, by id, as one JSON object.
        public Json Levels;
        /// The walls of the same level with other levels' buildings placed in, for drawing those faintly.
        public Func<Json, IReadOnlyList<Json>> Placed;
        /// Plays the edited level (its own mission).
        public Action<Json> TryOut;
        public Action Close;
    }

    /// The level editor (client/src/editor/editor.ts): a top-down plan of a level file where walls, furniture, props, placed
    /// buildings and named points can be picked, dragged, turned, added and removed, then tried out in game or saved.
    public sealed class Editor
    {
        const double Snap = 0.1;
        static double Snapped(double v) => Js.Round(v / Snap) * Snap;

        public const string Help = "Click to pick · drag to move (0.1 m steps) · R turn · Delete remove · Ctrl+Z undo · wheel zoom · right-drag pan";
        public readonly List<Control> Bar;
        /// The plan, as orders for the painter. Every picture is a whole one.
        public readonly Sheet Sheet;

        readonly EditorHandlers h;
        readonly IEditorPanel panel;
        EditState s;
        Pick pick;
        bool open;
        string label = "";
        string level, addKind = "wall";
        readonly PlanCam cam = new PlanCam { scale = 6 };

        public Editor(IEditorPanel panel, EditorHandlers h, Sheet sheet = null)
        {
            (this.panel, this.h) = (panel, h);
            Sheet = sheet ?? new Sheet();
            var ids = h.Levels.Names.ToList();
            level = ids.FirstOrDefault() ?? "";
            var kinds = new List<(string, string)> { ("Wall", "wall"), ("Block", "block") };
            kinds.AddRange(FromRules.FurnitureKinds.Select(k => (char.ToUpperInvariant(k[0]) + k.Substring(1), k)));
            Control Btn(string id, string text, string look = "btn2 small") => new Control { Id = id, Text = text, Look = look };
            Bar = new List<Control>
            {
                new Control { Id = "edLevel", Choices = ids.Select(i => (i, i)).ToList() },
                new Control { Id = "edAddKind", Choices = kinds },
                Btn("edAdd", "Add"), Btn("edRotate", "Turn (R)"), Btn("edDelete", "Remove (Del)"), Btn("edUndo", "Undo (Ctrl+Z)"),
                Btn("edTry", "Try it", "btn small"), Btn("edSave", "Save file"), Btn("edClose", "Menu"),
            };
        }

        (double x, double z) ToWorld(double px, double py) => (cam.x + (px - Sheet.Width / 2) / cam.scale, cam.z + (py - Sheet.Height / 2) / cam.scale);

        void Say(string text, bool bad = false) => panel.Say(label = text, bad);
        void Describe() => Say(s != null && pick != null ? Ops.PickLabel(s.Level, pick) : "Nothing picked");
        void Show()
        {
            Describe();
            Draw();
        }

        void Load(string id)
        {
            var l = h.Levels[id];
            if (l is null) return;
            s = new EditState(l);
            pick = null;
            panel.Chosen("edLevel", level = id);
            var b = l["bounds"];
            double x0 = b["minX"].Number, x1 = b["maxX"].Number, z0 = b["minZ"].Number, z1 = b["maxZ"].Number;
            cam.x = (x0 + x1) / 2;
            cam.z = (z0 + z1) / 2;
            Fit();
            cam.scale = Math.Min(Sheet.Width / (x1 - x0), Sheet.Height / (z1 - z0)) * 0.95;
            Show();
        }

        void Fit()
        {
            var r = panel.Room;
            Sheet.Width = Math.Max(320, Js.Round(r.w));
            Sheet.Height = Math.Max(240, Js.Round(r.h));
        }

        void Draw()
        {
            if (!open || s == null) return;
            var placed = Ops.Items(s.Level["place"]).Count > 0 ? h.Placed(s.Level) : null;
            // The plan covers the whole sheet: the orders of the picture before can go.
            Sheet.Height = Sheet.Height;
            Plan.DrawPlan(Sheet.Pen, cam, s.Level, placed, pick);
            panel.Drawn();
        }

        // Mouse: left picks and drags, right drags the view, the wheel zooms about the cursor.
        sealed class Dragging { public bool pan; public double x, y, movedX, movedZ; }
        Dragging drag;

        /// `button`: 0 left, 1 middle, 2 right. x and y as on the screen, like `IEditorPanel.Canvas`.
        public void MouseDown(int button, double x, double y)
        {
            if (s == null) return;
            var r = panel.Canvas;
            double px = x - r.x, py = y - r.y;
            if (button == 2)
            {
                drag = new Dragging { pan = true, x = px, y = py };
                return;
            }
            var w = ToWorld(px, py);
            pick = Ops.PickAt(s.Level, w.x, w.z, 10 / cam.scale + 0.2);
            Show();
            if (pick != null) drag = new Dragging { x = px, y = py };
        }

        /// The mouse moved, over the plan or anywhere else.
        public void MouseMove(double x, double y)
        {
            if (drag == null || s == null) return;
            var r = panel.Canvas;
            double px = x - r.x, py = y - r.y;
            if (drag.pan)
            {
                cam.x -= (px - drag.x) / cam.scale;
                cam.z -= (py - drag.y) / cam.scale;
                (drag.x, drag.y) = (px, py);
                Draw();
                return;
            }
            // Moves in 0.1 m steps from where the drag started; the first step starts an undo entry.
            double wantX = Snapped((px - drag.x) / cam.scale), wantZ = Snapped((py - drag.y) / cam.scale);
            if (pick == null || Math.Abs(wantX - drag.movedX) < 1e-9 && Math.Abs(wantZ - drag.movedZ) < 1e-9) return;
            var first = drag.movedX == 0 && drag.movedZ == 0;
            if (!first) Ops.Undo(s);
            Ops.MovePick(s, pick, wantX, wantZ);
            (drag.movedX, drag.movedZ) = (wantX, wantZ);
            Show();
        }

        public void MouseUp() => drag = null;

        /// `deltaY` under nought: away from you, closer in.
        public void Wheel(double x, double y, double deltaY)
        {
            var r = panel.Canvas;
            var before = ToWorld(x - r.x, y - r.y);
            cam.scale = Math.Min(120, Math.Max(1.5, cam.scale * (deltaY < 0 ? 1.15 : 1 / 1.15)));
            var after = ToWorld(x - r.x, y - r.y);
            cam.x += before.x - after.x;
            cam.z += before.z - after.z;
            Draw();
        }

        void Turn()
        {
            if (s == null || pick == null) return;
            Ops.RotatePick(s, pick);
            Show();
        }
        void Remove()
        {
            if (s == null || pick == null) return;
            if (!Ops.RemovePick(s, pick)) { Say("Named points stay: missions use them. Drag it instead.", true); return; }
            pick = null;
            Show();
        }
        void Back()
        {
            if (s == null) return;
            if (!Ops.Undo(s)) { Say("Nothing to undo"); return; }
            pick = null;
            Show();
        }
        void Add()
        {
            if (s == null) return;
            double x = Snapped(cam.x), z = Snapped(cam.z);
            pick = addKind == "wall" ? Ops.AddWall(s, x, z) : addKind == "block" ? Ops.AddBlock(s, x, z) : Ops.AddFurniture(s, addKind, x, z);
            Show();
        }

        /// The level's file, or null after saying `why` not.
        string Text(string why)
        {
            try { return FromRules.SaveLevel(s.Level); }
            catch (LevelFault e)
            {
                Say($"{why}: {e.Message.Split('\n')[0]}", true);
                return null;
            }
        }
        void Save()
        {
            if (s == null || !(Text("Can't save") is string text)) return;
            var id = s.Level["id"].Text;
            panel.SaveFile($"{id}.json", text);
            Say($"Saved {id}.json. Put it in content/levels/ to keep it.");
        }
        void TryIt()
        {
            if (s == null || Text("Can't play it yet") == null) return;
            Hide();
            h.TryOut(s.Level);
        }

        /// A key went down, by its `KeyboardEvent.code` ("KeyR", "ArrowLeft"). `choosing`: one of the two lists has the
        /// keyboard. True: the editor used it, nobody else should.
        public bool Key(string code, bool ctrl = false, bool shift = false, bool choosing = false)
        {
            if (!open || choosing) return false;
            if (code == "KeyR") Turn();
            else if (code == "Delete" || code == "Backspace") Remove();
            else if (code == "KeyZ" && ctrl) Back();
            else if (pick != null && s != null && code.StartsWith("Arrow", StringComparison.Ordinal))
            {
                var d = shift ? 1 : Snap;
                Ops.MovePick(s, pick, code == "ArrowLeft" ? -d : code == "ArrowRight" ? d : 0, code == "ArrowUp" ? -d : code == "ArrowDown" ? d : 0);
                Show();
                return true;
            }
            return false;
        }

        /// The window has another size.
        public void Resized()
        {
            if (!open) return;
            Fit();
            Draw();
        }

        /// The player chose `value` in list `id`.
        public void Choose(string id, string value)
        {
            if (id == "edLevel") Load(level = value);
            else if (id == "edAddKind") addKind = value;
        }

        /// The player pressed button `id`.
        public void Press(string id)
        {
            switch (id)
            {
                case "edAdd": Add(); break;
                case "edRotate": Turn(); break;
                case "edDelete": Remove(); break;
                case "edUndo": Back(); break;
                case "edTry": TryIt(); break;
                case "edSave": Save(); break;
                case "edClose":
                    Hide();
                    h.Close();
                    break;
            }
        }

        void Hide()
        {
            open = false;
            panel.Show(false);
        }

        public void Open(string levelId = null)
        {
            // The editor uses a free mouse, even straight from a call that had it locked.
            panel.FreeMouse();
            panel.Show(true);
            open = true;
            Fit();
            // Coming back from trying a level keeps the edits.
            if (!string.IsNullOrEmpty(levelId) && levelId != s?.Level["id"].Text) Load(levelId);
            else if (s == null) Load(level);
            else Draw();
        }

        public bool IsOpen => open;
        /// The level as edited, the pick, and what the line under the bar says.
        public (Json level, Pick pick, string label) Info() => (s.Level, pick, label);
        /// Where a world spot is on the screen.
        public (double x, double y) ToScreen(double x, double z)
        {
            var r = panel.Canvas;
            double px = Sheet.Width / 2 + (x - cam.x) * cam.scale, py = Sheet.Height / 2 + (z - cam.z) * cam.scale;
            return (r.x + px * r.w / Sheet.Width, r.y + py * r.h / Sheet.Height);
        }
    }
}
