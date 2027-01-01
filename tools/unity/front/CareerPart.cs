using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using PaidLeave;
using PaidLeave.Core;
using PaidLeave.Front;

/// Everything the menus write over the save or the settings, done to a career with something in it, on a real disk (parts/career.mjs).
static class CareerPart
{
    sealed class Host : IPageHost
    {
        public string Next;
        public void Copy(string text) { }
        public string Paste() => "";
        public bool Save(string name, string text) => true;
        public bool Keep(string name, string path) => true;
        public void Pick() => Doc.Picked(Next);
        public (double w, double h) Still(int id, string file) => (0, 0);
        public void Dots(int id, byte[] rgba) { }
        public bool Rolls => false;
        public void Films(string all) { }
    }

    public static string Run(string text)
    {
        var q = Json.Parse(text);
        var (mine, other) = (q["mine"].Text, q["other"].Text);
        var folder = Path.Combine(Path.GetTempPath(), "front-career-" + Guid.NewGuid());
        var host = new Host();
        Doc.Host = host;
        Clock.Fault = e => throw e;
        var said = new List<Json>();
        // One start of the game with this on the disk, something done, and then what a next start finds there.
        void Game(string name, string key, string disk, Action<Menus> play)
        {
            if (Directory.Exists(folder)) Directory.Delete(folder, true);
            using (var store = new Store(folder))
            {
                Kept.Use(store);
                Kept.Set(key, disk);
                Doc.Open(q["page"]);
                play(new Menus(AppDoors.Quiet(new Contents { Calls = q["calls"].Items })));
            }
            using (var store = new Store(folder))
            {
                Kept.Use(store);
                said.Add(Json.Object(("name", name), ("save", SaveData.Load().Raw), ("before", Kept.Get(SaveData.BeforeKey) ?? ""),
                    ("unread", Kept.Get(SaveData.UnreadableKey) ?? ""), ("settings", Kept.Get(Settings.Key) ?? "")));
            }
            Directory.Delete(folder, true);
        }
        void Mine(string name, Action<Menus> play) => Game(name, SaveData.Key, mine, play);
        void Louder(Menus m)
        {
            var volume = Doc.ById("volumeRange");
            volume.Value = "0.3";
            volume.Tell("input");
            volume.Tell("change");
        }
        void Import(string file)
        {
            host.Next = file;
            Doc.ById("saveImport").Press();
        }

        Mine("nothing", m => { });
        Mine("pictures and the end", m =>
        {
            for (var i = 1; i < 5; i++)
            {
                AppDoors.Now.Now = i * 16;
                m.Turn(AppDoors.Now);
            }
            m.ToMenu();
            m.Closing();
        });
        Mine("settings", Louder);
        Mine("hint", m => m.HintUsed("use"));
        Mine("no save", m => Import("{\"hello\":1}"));
        Mine("import once", m => Import(other));
        Mine("import", m =>
        {
            Import(other);
            Import(other);
            Louder(m);
            m.HintUsed("use");
        });
        Mine("reset once", m => Doc.ById("saveReset").Press());
        Mine("reset", m =>
        {
            Doc.ById("saveReset").Press();
            Doc.ById("saveReset").Press();
            m.HintUsed("use");
        });
        Game("unreadable", SaveData.Key, mine.Substring(0, mine.Length / 2), m => m.HintUsed("use"));
        Game("from version 2", SaveData.V2Key, mine.Replace("\"version\":3", "\"version\":2"), m => m.HintUsed("use"));
        return Json.List(said).ToString();
    }
}
