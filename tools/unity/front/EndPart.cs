using System;
using System.IO;
using System.Linq;
using System.Reflection;
using PaidLeave;
using PaidLeave.Core;
using PaidLeave.Front;

/// Calls and shifts that are over, on a real disk: what is in the save at the next start (parts/end.mjs).
static class EndPart
{
    sealed class Host : IPageHost
    {
        public void Copy(string text) { }
        public string Paste() => "";
        public bool Save(string name, string text) => true;
        public bool Keep(string name, string path) => true;
        public void Pick() { }
        public (double w, double h) Still(int id, string file) => (0, 0);
        public void Dots(int id, byte[] rgba) { }
        public bool Rolls => false;
        public void Films(string all) { }
    }

    public static string Run(string text)
    {
        var q = Json.Parse(text);
        var folder = Path.Combine(Path.GetTempPath(), "front-end-" + Guid.NewGuid());
        Doc.Host = new Host();
        Clock.Fault = e => throw e;
        var at = q["at"].Number;
        Clock.Date = () => at;
        SaveData.Zone = TimeZoneInfo.Utc;
        return Json.List(q["games"].Items.Select(g =>
        {
            if (Directory.Exists(folder)) Directory.Delete(folder, true);
            using (var store = new Store(folder))
            {
                Kept.Use(store);
                Kept.Set(SaveData.Key, q["mine"].Text);
                Doc.Open(q["page"]);
                var m = new Menus(AppDoors.Quiet(new Contents { Calls = q["calls"].Items, Cases = q["cases"].Items }));
                foreach (var call in g["calls"]?.Items ?? Array.Empty<Json>()) ((IScreens)m).CallFinished(call);
                // The Daily that is being played: MenusStart's to write.
                if (g["run"] is { } run)
                    typeof(Menus).GetField("dailyRun", BindingFlags.Instance | BindingFlags.NonPublic)
                        .SetValue(m, new SaveData.DailyRun { Date = run["date"].Text, Official = run["official"].IsTrue });
                if (g["shift"] is { } shift) ((IScreens)m).ShiftFinished(shift);
            }
            Json save;
            using (var store = new Store(folder))
            {
                Kept.Use(store);
                save = SaveData.Load().Raw;
            }
            Directory.Delete(folder, true);
            return Json.Object(("name", g["name"]), ("save", save));
        })).ToString();
    }
}
