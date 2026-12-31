using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using PaidLeave.Front;

/// The new menus under the hands of the player from ui.mjs: does the same steps, and tells what each changed in the same words.
sealed class UiPlay : IPageHost
{
    sealed class Seen { public string S, Tag; public List<Seen> In; }

    public readonly Json Data;
    /// What only this part can do; `fresh` ties the modules to an empty page.
    public readonly Dictionary<string, Func<IReadOnlyList<Json>, Json>> Own = new Dictionary<string, Func<IReadOnlyList<Json>, Json>>();
    public Func<Json> State = () => Json.Null;
    public readonly SortedDictionary<string, string> Disk = new SortedDictionary<string, string>(StringComparer.Ordinal);
    readonly Json q;
    readonly double first;
    Json heard = Json.List();
    Dictionary<string, string> kept = new Dictionary<string, string>();
    double now, day;
    uint chance;
    bool full;
    Seen was;

    public UiPlay(string text)
    {
        q = Json.Parse(text);
        (Data, first) = (q["data"], q["first"].Number);
        Doc.Host = this;
        Doc.Lay = Lay;
        Clock.Date = () => first + day * 86400000 + Math.Floor(now);
        Clock.Random = Chance;
        Clock.Fault = e =>
        {
            if (Environment.GetEnvironmentVariable("LOUD") != null) Console.Error.WriteLine(e);
            Hear("fault");
        };
        Kept.Get = k => Disk.TryGetValue(k, out var v) ? v : null;
        Kept.Set = (k, v) => Disk[k] = v;
        Kept.Remove = k => Disk.Remove(k);
        Doc.Open(q["page"]);
        was = Look(Doc.Root);
    }
    public void Hear(params Json[] what) => heard.Add(Json.List(what));
    /// `dice` of old.mjs.
    double Chance()
    {
        unchecked
        {
            chance += 0x6d2b79f5;
            var t = (chance ^ (chance >> 15)) * (chance | 1);
            t ^= t + (t ^ (t >> 7)) * (t | 61);
            return (t ^ (t >> 14)) / 4294967296.0;
        }
    }

    // ---- Unity's side ----
    public bool Rolls { get; private set; } = true;
    public void Copy(string text)
    {
        Hear("copy", text);
        if (full) throw new InvalidOperationException("no clipboard");
    }
    public string Paste() => "";
    public bool Save(string name, string text)
    {
        Hear("save", name, text);
        return true;
    }
    public bool Keep(string name, string path) => true;
    public void Pick() => Hear("pick");
    public (double w, double h) Still(int id, string file)
    {
        Hear("still", file);
        return file.Length % 4 != 0 ? (100 + file.Length, 60) : (0, 0);
    }
    public void Dots(int id, byte[] rgba)
    {
        uint sum = 0;
        foreach (var b in rgba) sum = unchecked(sum * 31 + b);
        Hear("dots", rgba.Length, sum);
    }
    public void Films(string all) => Hear("films", all);
    static void Lay()
    {
        Doc.Turn++;
        Doc.Stale = false;
        var i = 0;
        void Put(El e, bool away)
        {
            away |= e.Hidden;
            i++;
            if (!away) e.Box = new Place(i * 37 % 1500, i * 53 % 1100 - 150, 40 + i % 97, 20 + i % 31);
            foreach (var c in e.Children) Put(c, away);
        }
        Put(Doc.Root, false);
    }

    // ---- What is there ----
    static bool Field(El e) => e.Tag == "input" || e.Tag == "select" || e.Tag == "textarea";
    static string Mine(El e)
    {
        var s = new StringBuilder(e.Tag);
        foreach (var (k, v) in e.Attributes) if (k != "style") s.Append('\u0001').Append(k).Append('=').Append(v);
        foreach (var (k, v) in e.Style.Set) s.Append('\u0002').Append(k).Append('=').Append(v);
        if (Field(e)) s.Append('\u0003').Append(e.Value).Append(e.Checked);
        if (e is Art a) foreach (var o in a.Sheet.Orders) s.Append(o).Append(',');
        if (e is Film f) s.Append('\u0005').Append(f.Roll).Append(f.Playing).Append(f.Loop).Append(f.Muted).Append(f.Preload);
        return s.Append('\u0006').Append(e.TabIndex).Append(',').Append(e.ScrollTop).ToString();
    }
    static Seen Look(Node n) => n is El e ? new Seen { S = Mine(e), Tag = e.Tag, In = e.ChildNodes.Select(Look).ToList() } : new Seen { S = n.TextContent };
    static Json Says(El e)
    {
        Json Sorted(IEnumerable<(string name, string value)> of) =>
            Json.Object(of.OrderBy(p => p.name, StringComparer.Ordinal).Select(p => (p.name, (Json)p.value)).ToArray());
        var all = Json.Object(("tag", e.Tag), ("a", Sorted(e.Attributes.Where(p => p.name != "style"))), ("own", Sorted(e.Style.Set)));
        if (Field(e)) (all["value"], all["checked"]) = (e.Value, e.Checked);
        if (e is Art a)
        {
            all["drawing"] = Told.Drawing(a.Sheet);
            if (all["drawing"].Items.LastOrDefault() is { } l && l.Items[0].Text == "putImageData")
                all["drawing"] = Json.List(new[] { Json.List(new Json[] { "dots" }.Concat(l.Items.Skip(2))) });
        }
        if (e is Film f) all["film"] = Json.List(new Json[] { f.Roll, f.Playing, f.Loop, f.Muted, f.Preload });
        if (e.TabIndex != 0) all["tab"] = e.TabIndex;
        if (e.ScrollTop != 0) all["scroll"] = e.ScrollTop;
        return all;
    }
    static Json Whole(Node n)
    {
        if (!(n is El e)) return n.TextContent;
        var all = Says(e);
        all["in"] = Json.List(e.ChildNodes.Select(Whole));
        return all;
    }
    Json Changes()
    {
        var (now, all) = (Look(Doc.Root), Json.List());
        void Say(string at, Json what) => all.Add(Json.List(new[] { at, what }));
        void Walk(Seen a, Seen b, Node n, string at)
        {
            if (a.Tag == null)
            {
                if (a.S != b.S) Say(at, b.S);
                return;
            }
            if (a.In.Count != b.In.Count || a.In.Where((x, i) => x.Tag != b.In[i].Tag).Any())
            {
                Say(at, Whole(n));
                return;
            }
            if (a.S != b.S) Say(at, Says((El)n));
            for (var i = 0; i < b.In.Count; i++) Walk(a.In[i], b.In[i], ((El)n).ChildNodes[i], $"{at}/{i}");
        }
        Walk(was, now, Doc.Root, "");
        was = now;
        return all;
    }
    Json Keeps()
    {
        // Saves.cs says what it put aside; the old game puts nothing aside. A part says it by itself (`State`).
        var all = Json.List();
        foreach (var k in kept.Keys.Union(Disk.Keys).Where(k => k != SaveData.BeforeKey).OrderBy(k => k, StringComparer.Ordinal))
        {
            var (a, b) = (kept.TryGetValue(k, out var x) ? x : null, Disk.TryGetValue(k, out var y) ? y : null);
            if (a != b) all.Add(Json.List(new Json[] { k, b }));
        }
        kept = new Dictionary<string, string>(Disk);
        return all;
    }

    // ---- What a player does ----
    static List<El> All()
    {
        var all = new List<El>();
        void Walk(El e)
        {
            foreach (var n in e.ChildNodes)
                if (n is El c)
                {
                    all.Add(c);
                    Walk(c);
                }
        }
        Walk(Doc.Root);
        return all;
    }
    void Do(string name, IReadOnlyList<Json> a)
    {
        El At(int i) => All()[(int)a[i].Number];
        switch (name)
        {
            case "press": At(0).Press(); break;
            case "set":
                var e = At(0);
                e.Value = a[1].Text;
                e.Tell("input");
                e.Tell("change");
                break;
            case "focus": At(0).Focus(); break;
            case "blur": Doc.Focus?.Blur(); break;
            case "scroll": At(0).ScrollTop = a[1].Number; break;
            case "key":
                (Doc.Focus ?? Doc.Body).Tell("keydown", new Happening { Key = a[0].Text, Code = a[1].Text, ShiftKey = a[2].IsTrue, CtrlKey = a[3].IsTrue, Repeat = a[4].IsTrue });
                break;
            case "over": At(0).Tell("mouseover", new Happening { RelatedTarget = a[1].Number < 0 ? null : At(1) }); break;
            case "ring":
                now += a[0].Number;
                Clock.Ring(now / 1000 * 1000);
                break;
            case "day": day += a[0].Number; break;
            case "size":
                (Css.View.W, Css.View.H) = (a[0].Number, a[1].Number);
                Doc.Send("resize");
                break;
            case "laid":
                if (Doc.Stale) Doc.Lay();
                Watch.LaidOut();
                break;
            case "rolls": Rolls = a[0].IsTrue; break;
            case "full": full = a[0].IsTrue; break;
            case "films": Film.TellAll(); break;
            case "film": Film.Heard((int)a[0].Number, a[1].Text); break;
            case "picked": Doc.Picked(a[0].Text); break;
            case "keep":
                if (a[1].IsText) Disk[a[0].Text] = a[1].Text;
                else Disk.Remove(a[0].Text);
                break;
            default: throw new ArgumentException($"nobody can {name}");
        }
    }
    void Fresh(string search)
    {
        Doc.Open(q["page"]);
        (day, chance, Rolls, full) = (0, 7, true, false);
        Disk.Clear();
        AddressUi.Search = search;
        Clock.Ring(now / 1000 * 1000);
        Film.TellAll();
        heard = Json.List();
    }
    /// Everything there is to do, and an answer for each.
    public string Run()
    {
        var all = Json.List();
        foreach (var s in q["steps"].Items)
        {
            var (name, a) = (s.Items[0].Text, s.Items.Skip(1).ToList());
            if (name == "fresh") Fresh(a[0].Text);
            var own = Own.TryGetValue(name, out var f);
            var back = Json.Null;
            Clock.Safely(() =>
            {
                if (own) back = f(name == "fresh" ? a.Skip(1).ToList() : a) ?? Json.Null;
                else Do(name, a);
            });
            Clock.Settle();
            var one = Json.Object(("page", Changes()), ("heard", heard), ("kept", Keeps()), ("at", Doc.Focus == null ? -1 : All().IndexOf(Doc.Focus)), ("state", State()));
            if (own) one["back"] = back;
            all.Add(one);
            heard = Json.List();
        }
        return all.ToString();
    }
}
