using System;

namespace PaidLeave.Front
{
    /// Settings: the save as a file, a save out of a file, or starting over (ui/saveTools.ts). What an import or a reset replaces is put
    /// aside first (`SaveData.Replace`).
    public static class SaveToolsUi
    {
        /// How long "click again to confirm" stands.
        public const double ConfirmMs = 6000;
        public static double ConfirmWindowMs => AddressUi.Test ? 300000 : ConfirmMs;

        public static void Bind(Func<SaveData> get, Action<SaveData> set)
        {
            var (file, msg) = (Doc.ById("saveFile"), Doc.ById("saveMsg"));
            if (file == null || msg == null) return;
            void Say(string t) => msg.TextContent = t;
            // Which button waits for a second click, and until when.
            string armed = null;
            var until = 0.0;
            bool Armed(string id) => armed == id && Clock.Date() < until;
            void Arm(string id) => (armed, until) = (id, Clock.Date() + ConfirmWindowMs);

            Doc.ById("saveExport")?.On("click", () =>
            {
                Doc.Host?.Save($"paid-leave-pd-save-{Daily.UtcDate(Clock.Date())}.json", get().Export());
                Say("Save exported.");
            });
            // A checked save that waits for the second click on Import.
            SaveData pending = null;
            Doc.ById("saveImport")?.On("click", () =>
            {
                if (pending != null && Armed("import"))
                {
                    var s = pending;
                    pending = null;
                    armed = null;
                    s.Replace();
                    set(s);
                    Say($"Save imported: {Js.Str(s.Count("calls"))} calls run.");
                    return;
                }
                pending = null;
                file.Click();
            });
            file.On("change", () =>
            {
                var text = file.File;
                file.Value = "";
                if (text == null) return;
                var s = SaveData.Import(text);
                if (s == null)
                {
                    Say("That file is not a save from this game. Nothing was changed.");
                    return;
                }
                pending = s;
                Say($"This save has {Js.Str(s.Count("calls"))} calls run. Click Import save again within 6 seconds to replace your progress with it.");
                Arm("import");
            });
            Doc.ById("saveReset")?.On("click", () =>
            {
                if (!Armed("reset"))
                {
                    Arm("reset");
                    Say("Erase all progress (calls run, best grades, shifts)? This cannot be undone. Click it again within 6 seconds to confirm.");
                    return;
                }
                armed = null;
                set(SaveData.Reset());
                Say("Progress reset.");
            });
        }
    }
}
