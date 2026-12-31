using System.Linq;

namespace PaidLeave.Front
{
    /// Brings the career of the browser game over, once: the player saves it there as a file (Settings, Export save) and picks it here.
    /// Only somebody who has nothing here yet is asked, and only until they answered. Not in the old game, which had nowhere to come from.
    public static class BrowserSave
    {
        /// `in`: it came over; `no`: they start afresh.
        public const string AnswerKey = "ci-browser-import";

        /// Has anything been earned in this save, or set in it, that another one would take away?
        public static bool Used(SaveData s) =>
            s.Count("calls") > 0 || s.Count("shifts") > 0 || s.Xp > 0 || s.Runs.Count > 0 || s.Shifts.Count > 0 || s.Daily.Count > 0 || s.PlayTime > 0
            || s.Campaign["progress"].Names.Any();
        public static bool Offer(SaveData now) => Kept.Get(AnswerKey) == null && !Used(now);

        public enum Answer { Done, NoSave, Empty, AlreadyPlayed }
        /// `text`: what is in the file. Unless it says `Done`, nothing changed. It never takes the place of a save with something in it.
        public static Answer Bring(string text, SaveData now, out SaveData save)
        {
            save = now;
            if (!Offer(now)) return Answer.AlreadyPlayed;
            var from = SaveData.Import(text);
            if (from == null) return Answer.NoSave;
            if (!Used(from)) return Answer.Empty;
            save = from;
            save.Write();
            Kept.Set(AnswerKey, "in");
            return Answer.Done;
        }
        public static void StartFresh() => Kept.Set(AnswerKey, "no");
    }
}
