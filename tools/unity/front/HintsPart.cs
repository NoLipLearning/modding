using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The key hints (parts/hints.mjs).
static class HintsPart
{
    sealed class Learned : IHintStore
    {
        public readonly Dictionary<string, int> All = new Dictionary<string, int>();
        public bool Enabled { get; set; }
        public int Uses(string id) => All[id];
        public void Use(string id) => All[id]++;
    }

    public static string Run(string text)
    {
        var q = Json.Parse(text);
        var facts = q["facts"].Items.Select(HintsFacts.Read).ToArray();
        return Json.List(q["series"].Items.Select(s =>
        {
            var keys = s["keys"].Names.ToDictionary(k => k, k => s["keys"][k].Text);
            var store = new Learned();
            foreach (var id in s["start"].Names) store.All[id] = (int)s["start"][id].Number;
            var hints = new Hints(store);
            return Json.List(s["steps"].Items.Select(step =>
            {
                var a = step.Items;
                var (f, notes) = (facts[(int)a[0].Number], a[2].IsTrue);
                store.Enabled = a[4].IsTrue;
                if (a[5].IsTrue) foreach (var id in store.All.Keys.ToList()) store.All[id] = 0;
                Scale.SetTextScale(a[6].Number);
                var h = hints.Update(f, a[1].Number, keys, notes, a[3].IsTrue);
                return Json.Object(("h", h == null ? Json.Null : Json.Object(("id", h.Id), ("key", h.Key), ("text", h.Text))),
                    ("now", Json.List(Hints.HintsNow(f, notes).Select(i => (Json)i))), ("dark", Hints.IsDark(f)),
                    ("uses", Json.Object(store.All.Select(u => (u.Key, (Json)u.Value)).ToArray())),
                    ("all", h == null ? Json.Null : HudTold.Draw(p => { if (a[7].IsNumber) Hints.DrawHint(p, h, a[7].Number); else Hints.DrawHint(p, h); })));
            }));
        })).ToString();
    }
}
