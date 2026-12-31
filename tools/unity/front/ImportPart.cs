using System;
using System.Collections.Generic;
using System.IO;
using PaidLeave;
using PaidLeave.Front;

/// The save of the browser game comes over once, on a real disk (parts/import.mjs).
static class ImportPart
{
    sealed class Host : IPageHost
    {
        public string Next;
        public void Copy(string text) { }
        public string Paste() => "";
        public bool Save(string name, string text) => true;
        public bool Keep(string name, string path) => true;
        public void Pick() { if (Next != null) Doc.Picked(Next); }
        public (double w, double h) Still(int id, string file) => (0, 0);
        public void Dots(int id, byte[] rgba) { }
        public bool Rolls => false;
        public void Films(string all) { }
    }

    public static string Run(string text)
    {
        var q = Json.Parse(text);
        var all = new List<Json>();
        var folder = Path.Combine(Path.GetTempPath(), "front-import-" + Guid.NewGuid());
        var host = new Host();
        Doc.Host = host;
        SaveData now = null;
        // Another start of the game: everything is read from the disk again.
        void Start(Action<El> f)
        {
            using var store = new Store(folder);
            Kept.Use(store);
            now = SaveData.Load();
            Doc.Open(q["page"]);
            BrowserSaveUi.Bind(() => now, s => now = s);
            f(Doc.ById("bringSave"));
        }
        void Pick(string what)
        {
            host.Next = what;
            Doc.ById("browserSaveYes").Press();
        }
        void Wiped()
        {
            if (Directory.Exists(folder)) Directory.Delete(folder, true);
        }

        // What is no save, one with nothing in it, and closing the window without a file: asked again at the next start.
        Start(card =>
        {
            all.Add(card.Hidden);
            all.Add(card.TextContent);
            foreach (var bad in new[] { null, "", "{", "[1]", "{\"version\":9}", q["empty"].Text })
            {
                Pick(bad);
                all.Add(Json.List(new Json[] { card.TextContent, Kept.Get(SaveData.Key) ?? "none", Kept.Get(BrowserSave.AnswerKey) ?? "none" }));
            }
        });
        Start(card =>
        {
            Pick(q["file"].Text);
            all.Add(card.TextContent);
            all.Add(now.Raw.ToString());
            Doc.ById("browserSaveNo").Press();
            all.Add(card.Hidden);
        });
        // From the disk it is the same, and nobody is asked again, not even after starting over.
        Start(card =>
        {
            all.Add(now.Raw.ToString());
            all.Add(card.Hidden);
            SaveData.Reset();
        });
        Start(card => all.Add(card.Hidden));
        Wiped();
        // Starting fresh is an answer too.
        Start(_ => Doc.ById("browserSaveNo").Press());
        Start(card => all.Add(card.Hidden));
        Wiped();
        // Who has played here is never asked, and a card that still hangs there does nothing any more.
        Start(card =>
        {
            now = SaveData.Import(q["other"].Text);
            now.Write();
            Pick(q["file"].Text);
            all.Add(card.TextContent);
            all.Add(now.Raw.ToString());
        });
        Start(card =>
        {
            all.Add(card.Hidden);
            all.Add(now.Raw.ToString());
        });
        Wiped();
        return Json.List(all).ToString();
    }
}
