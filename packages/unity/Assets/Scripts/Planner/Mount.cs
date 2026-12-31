using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

namespace PaidLeave.Planner
{
    // The game has another Sheet of its own (Canvas.cs).
    using Sheet = PaidLeave.Front.Sheet;

    /// What the editor needs of the game around it.
    public interface IEditorGame
    {
        /// The menu goes away, or comes back.
        void Menu(bool on);
        /// Plays this level in place of its file until told null (`setTryOut`).
        void SetTryOut(Json level);
        /// Starts a call by its id; or, `mission` null, just this level.
        void Start(string mission, string levelId);
    }

    /// Puts the level editor behind the menu's "Level editor" button (client/src/editor/mount.ts). "Try it" plays the edited
    /// level's own mission; going back to the menu from that call returns to the editor.
    public sealed class EditorMount
    {
        public readonly Editor Editor;
        readonly IEditorGame game;
        bool trying;

        /// `levels`: every level file as written, by id. `calls`: every call with the level it plays on, in the catalog's order.
        public EditorMount(IEditorPanel panel, IEditorGame game, Json levels, IReadOnlyList<(string id, string level)> calls, Sheet sheet = null)
        {
            this.game = game;
            Editor = new Editor(panel, new EditorHandlers
            {
                Levels = levels,
                Placed = l =>
                {
                    var all = levels.Copy();
                    all[l["id"].Text] = l;
                    return FromRules.PlacedWalls(l, all);
                },
                TryOut = level =>
                {
                    game.SetTryOut(level);
                    trying = true;
                    var id = level["id"].Text;
                    var call = calls.FirstOrDefault(c => c.level == id).id;
                    game.Start(call, call == null ? id : null);
                },
                Close = () =>
                {
                    game.SetTryOut(null);
                    trying = false;
                    game.Menu(true);
                },
            }, sheet);
        }

        /// The menu's "Level editor" button.
        public void Pressed()
        {
            game.Menu(false);
            Editor.Open();
        }

        /// After a tried-out call, the menu step goes back to the editor instead: true when it did.
        public bool BackFromCall()
        {
            if (!trying) return false;
            Editor.Open();
            return true;
        }
    }
}
