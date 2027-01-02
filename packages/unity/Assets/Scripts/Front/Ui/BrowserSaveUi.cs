using System;

namespace PaidLeave.Front
{
    /// The card on the title screen that asks a new player for the save of the browser game (Keep/BrowserSave.cs). The old desktop app
    /// has a note there that only says where Export and Import are; this one takes its place.
    public static class BrowserSaveUi
    {
        /// The card was answered.
        public static Action Closed;
        /// `set`: what the menu does with another save.
        public static void Bind(Func<SaveData> get, Action<SaveData> set)
        {
            var card = Doc.ById("bringSave");
            if (card == null || !BrowserSave.Offer(get())) return;
            var said = Doc.El("span", null, " Save it there first: Settings, Export save. Then pick that file here.");
            var file = Doc.El("input");
            (file.Type, file.Hidden) = ("file", true);
            var (yes, no) = (Doc.El("button", null, "Bring it over"), Doc.El("button", null, "Start fresh"));
            (yes.Type, no.Type, yes.Id, no.Id) = ("button", "button", "browserSaveYes", "browserSaveNo");
            var buttons = Doc.El("span", "betaBtns");
            buttons.Append(yes, " ", no);
            card.ReplaceChildren(Doc.El("b", null, "Played in the browser?"), said, file, buttons);
            card.Hidden = false;
            var done = false;

            yes.On("click", () => file.Click());
            no.On("click", () =>
            {
                if (!done) BrowserSave.StartFresh();
                card.Hidden = true;
                Closed?.Invoke();
            });
            file.On("change", () =>
            {
                switch (BrowserSave.Bring(file.File ?? "", get(), out var save))
                {
                    case BrowserSave.Answer.Done:
                        set(save);
                        said.TextContent = $" Welcome back. Calls run: {Js.Str(save.Count("calls"))}.";
                        yes.Remove();
                        no.TextContent = "Got it";
                        done = true;
                        break;
                    case BrowserSave.Answer.NoSave: said.TextContent = " That file is not a save from this game. Nothing was changed."; break;
                    case BrowserSave.Answer.Empty: said.TextContent = " That save has nothing in it yet. Nothing was changed."; break;
                    case BrowserSave.Answer.AlreadyPlayed: said.TextContent = " You have played here already. Settings, Import save can still replace it."; break;
                }
            });
        }
    }
}
