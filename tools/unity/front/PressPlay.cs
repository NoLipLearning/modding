using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// Does to the C# page what pressPlay.mjs did to the old one, and tells the same things after every step.
static class PressPlay
{
    /// What was called, since the last step.
    public static readonly List<string> Log = new List<string>();
    static bool deaf;
    sealed class Host : IPageHost
    {
        public void Copy(string text)
        {
            if (deaf) throw new InvalidOperationException("no");
            Log.Add("copied " + text);
        }
        public string Paste() => "";
        public bool Save(string name, string text) => false;
        public bool Keep(string name, string path) => false;
        public void Pick() { }
        public (double w, double h) Still(int id, string file) => (0, 0);
        public void Dots(int id, byte[] rgba) { }
        public bool Rolls => false;
        public void Films(string all) { }
    }

    /// `begin` builds the part when the page is there; `own`: the steps only this part knows, by name.
    public static string Run(string text, Action<Json> begin, Dictionary<string, Action<IReadOnlyList<Json>>> own)
    {
        var q = Json.Parse(text);
        Kept.Forget();
        Doc.Open(q["page"]);
        Doc.Host = new Host();
        var names = new List<string>();
        var (get, set, remove) = (Kept.Get, Kept.Set, Kept.Remove);
        Kept.Set = (n, v) => { if (!names.Contains(n)) names.Add(n); set(n, v); };
        Kept.Remove = n => { names.Remove(n); remove(n); };
        var (day, now) = (q["day"].Number, 0.0);
        Clock.Date = () => day + now;
        Clock.Fault = e => Log.Add("fault " + e);
        begin(q);
        Clock.Settle();
        var was = new Dictionary<string, string>();
        var seen = Json.List();
        foreach (var s in q["steps"].Items)
        {
            var a = s.Items.Skip(1).ToList();
            El At()
            {
                var all = Doc.QueryAll(a[0].Text);
                return a[1].Number < all.Count ? all[(int)a[1].Number] : throw new ArgumentException($"no {a[1]} of {a[0]}");
            }
            try
            {
                switch (s.Items[0].Text)
                {
                    case "press": At().Press(); break;
                    case "tell": At().Tell(a[2].Text); break;
                    case "set":
                        At().Value = a[2].Text;
                        At().Tell("input");
                        At().Tell("change");
                        break;
                    case "focus": At().Focus(); break;
                    case "blur": Doc.Focus?.Blur(); break;
                    case "hide": At().Hidden = a[2].IsTrue; break;
                    case "key": Doc.ActiveElement.Tell("keydown", new Happening { Code = a[0].Text, Key = a[1].Text, ShiftKey = a[2].IsTrue }); break;
                    // The old one is told the time in seconds.
                    case "ring": Clock.Ring((now += a[0].Number) / 1000 * 1000); break;
                    case "deaf": deaf = a[0].IsTrue; break;
                    case "store": if (a[1].Text == null) Kept.Remove(a[0].Text); else Kept.Set(a[0].Text, a[1].Text); break;
                    default: own[s.Items[0].Text](a); break;
                }
            }
            catch (Exception e) { Log.Add("fault " + e); }
            Clock.Settle();
            var f = Doc.Focus;
            var saw = Json.Object(("log", Json.List(Log.Select(l => (Json)l))),
                ("focus", f == null ? "" : $"{f.Tag} {f.Id} {f.ClassName} {Js.Head(f.TextContent, 40)}"));
            Log.Clear();
            void Look(string name, string key, Json now_)
            {
                var is_ = now_.ToString();
                if (!was.TryGetValue(name, out var before) || before != is_) saw[key] = now_;
                was[name] = is_;
            }
            foreach (var sel in q["watch"].Items) Look(sel.Text, sel.Text, Json.List(Doc.QueryAll(sel.Text).Select(Told.Page)));
            Look("", "kept", Json.Object(names.Select(n => (n, (Json)get(n))).ToArray()));
            seen.Add(saw);
        }
        return seen.ToString();
    }
}
