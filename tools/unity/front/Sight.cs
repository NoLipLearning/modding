using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Front;

/// The C# page and window through the steps of sight.mjs, and what there is to see after each (parts `layout*` and `window*`).
sealed class Sight : IPainter, IPageHost
{
    /// Numbers and words in one list, without a box round each number.
    readonly struct Thing
    {
        public readonly double Number;
        public readonly string Word;
        Thing(double n, string w) => (Number, Word) = (n, w);
        public static implicit operator Thing(double n) => new Thing(n, null);
        public static implicit operator Thing(string w) => new Thing(0, w ?? "(null)");
    }
    static string Sum(List<Thing> all)
    {
        var (a, b) = (unchecked((int)0x811c9dc5), 0x1234567);
        void Add(int n)
        {
            unchecked
            {
                a = (a ^ n) * 0x01000193;
                b = (int)(((uint)b << 7) | ((uint)b >> 25)) * 0x5bd1e995 ^ n;
            }
        }
        foreach (var v in all)
            if (v.Word != null)
            {
                Add(v.Word.Length);
                foreach (var c in v.Word) Add(c);
            }
            else if (double.IsNaN(v.Number)) Add(1);
            else
            {
                var bits = BitConverter.DoubleToInt64Bits(v.Number == 0 ? 0 : v.Number);
                Add((int)(bits >> 32));
                Add(unchecked((int)bits));
            }
        return $"{a} {b}";
    }
    static double Wide(string font, string text)
    {
        var to = font.IndexOf("px", StringComparison.Ordinal);
        var from = to;
        while (from > 0 && (char.IsDigit(font[from - 1]) || font[from - 1] == '.')) from--;
        var px = Js.ParseFloat(font.Substring(from, to - from));
        var k = 0;
        foreach (var c in font) k = (k + c) % 97;
        double w = 0;
        for (var i = 0; i < text.Length; i++)
        {
            w += ((text[i] * 31 + k) % 41 + 9) / 50d;
            if (i > 0 && (long)text[i - 1] * text[i] % 11 == 0) w -= 0.03;
        }
        return w * px;
    }

    readonly List<Thing> said = new List<Thing>();
    readonly List<string> words = new List<string>();
    readonly Dictionary<double, int> ids = new Dictionary<double, int>();
    int Id(double n) => ids.TryGetValue(n, out var i) ? i : ids[n] = ids.Count + 1;
    static readonly HashSet<Order> Words = new HashSet<Order>
    {
        Order.fillStyle, Order.strokeStyle, Order.lineCap, Order.lineJoin, Order.shadowColor, Order.globalCompositeOperation, Order.font, Order.textAlign,
        Order.textBaseline, Order.filter, Order.fillText, Order.strokeText,
    };
    void Orders(double[] all, IReadOnlyList<string> list)
    {
        for (var i = 0; i < all.Length;)
        {
            var (o, n) = ((Order)(int)all[i], (int)all[i + 1]);
            i += 2;
            said.Add(o.ToString());
            var runs = (o == Order.fillStyle || o == Order.strokeStyle) && all[i] < 0 ? 2 - (int)all[i] : 0;
            for (var k = 0; k < n; k++)
            {
                var v = all[i + k];
                if (runs > 0 ? k >= runs && (k - runs) % 2 == 0 : k == 0 && Words.Contains(o)) said.Add(list[(int)v]);
                else if (k == 0 && o == Order.drawImage && v > 0) said.Add(Id(v));
                else if (k == 0 && o == Order.putImageData && v < 0) said.Add(-Id(-v));
                else said.Add(v);
            }
            i += n;
        }
    }
    public string Paper { get; private set; }
    public void Picture(double[] orders, string more, bool fresh)
    {
        if (fresh) words.Clear();
        if (more != "") words.AddRange(more.Split('\u0001'));
        said.Add("picture");
        said.Add(fresh ? "true" : "false");
        Orders(orders, words);
    }
    public void Under(int id, double[] orders, string list)
    {
        said.Add("under");
        said.Add(Id(id));
        Orders(orders, list.Split('\u0001'));
    }
    public void Art(int id, double[] orders, string list, double size)
    {
        said.Add("art");
        said.Add(Id(id));
        said.Add(size);
        if (orders != null) Orders(orders, list.Split('\u0001'));
    }
    public void Places(int id, string places)
    {
        said.Add("places");
        said.Add(id);
        said.Add(places);
    }
    public void Copy(string text) { }
    public string Paste() => "pasted\ttext";
    public bool Save(string name, string text) => true;
    public bool Keep(string name, string path) => true;
    public void Pick() { }
    public (double w, double h) Still(int id, string file) => file[0] == '5' ? (0, 0) : ((file[0] - '0') * 100 + 20, (7 - (file[0] - '0')) * 10 + 5);
    public void Dots(int id, byte[] rgba) { }
    public bool Rolls => true;
    public void Films(string all) { }

    void Down(PageBox b)
    {
        double N(double v) => double.IsNaN(v) ? -12345 : v;
        said.Add(b.El != null ? b.El.Tag : b.Text ?? "part");
        foreach (var v in new[] { b.X, b.Y, b.W, b.H }) said.Add(v);
        if (b.Text == null) foreach (var v in new[] { N(b.Base), N(b.First), b.Inside, b.Kids.Count }) said.Add(v);
        foreach (var r in b.Runs)
        {
            said.Add(r.Text);
            foreach (var v in new[] { r.X, r.Y, r.W }) said.Add(v);
        }
        foreach (var m in b.Marks) foreach (var v in new[] { m.X, m.Y, m.W, m.H }) said.Add(v);
        if (b.El != null && b.El.ScrollTop != 0)
        {
            said.Add("scrolled");
            said.Add(b.El.ScrollTop);
        }
        foreach (var k in b.Kids) Down(k);
    }

    public static string Run(string name, string text) => new Sight().Go(name, Json.Parse(text));
    string Go(string part, Json q)
    {
        var hold = false;
        Paper = q["paper"].Text;
        (Doc.Host, Painting.Host, Pen.Wide) = (this, this, Wide);
        Doc.Open(q["page"]);
        foreach (var p in q["inside"].Items)
        {
            var to = Doc.Body.All().FirstOrDefault(e => e.GetAttribute("id") == p.Items[0].Text);
            if (to != null && !new[] { "input", "select", "canvas", "video", "img", "textarea" }.Contains(to.Tag)) to.Append(p.Items[1].Items.Select(Doc.Make).ToArray());
        }
        Doc.Body.Append(q["panels"].Items.Select(Doc.Make).ToArray());
        PageWindow.Open();
        PageWindow.Held = () => hold;
        PageWindow.GameMove = (x, y) => { said.Add("move"); said.Add(x); said.Add(y); };
        PageWindow.GameButton = (n, down) => { said.Add("button"); said.Add(n); said.Add(down ? "down" : "up"); };
        PageWindow.GameScroll = by => { said.Add("scroll"); said.Add(by); };
        PageWindow.GameLoose = () => hold = false;
        var all = Doc.Body.All().ToList();
        var at = all.Select((e, i) => (e, i)).ToDictionary(p => p.e, p => p.i);
        foreach (var e in all)
            foreach (var t in new[] { "click", "input", "change", "focus", "blur" })
                e.On(t, h =>
                {
                    if (h.Target != e) return;
                    said.Add(t);
                    said.Add(at[e]);
                    said.Add(e.Value);
                });
        foreach (var t in new[] { "keydown", "keyup" }) Doc.On(t, e => { said.Add(t); said.Add(e.Key); said.Add(e.Code); });
        foreach (var t in new[] { "resize", "pointerdown" }) Doc.On(t, e => { said.Add(t); said.Add(e.Button); });
        var below = new Sheet { Width = 1280, Height = 720 };
        void Do(string how, IReadOnlyList<Json> a)
        {
            double N(int i) => a[i].Number;
            El E() => all[(int)N(1)];
            switch (how)
            {
                case "attr":
                    if (a[3].Text == null) E().RemoveAttribute(a[2].Text);
                    else E().SetAttribute(a[2].Text, a[3].Text);
                    break;
                case "zoom": Doc.Root.Style["--ui"] = Js.Str(N(1)); break;
                case "value": E().Value = a[2].Text; break;
                case "focus":
                    E().Focus();
                    (Doc.Ring, Doc.Changed) = (a[2].IsTrue, true);
                    break;
                case "scroll": (E().ScrollTop, Doc.Changed) = (N(2), true); break;
                case "draw":
                    var p = ((Art)E()).Pen;
                    p.ClearRect(0, 0, 999, 999);
                    p.FillStyle = N(2) % 2 != 0 ? "#123456" : "rgba(1,2,3,0.5)";
                    p.FillRect(N(2), 2, 30, 40);
                    p.FillText("sign", N(2), 9);
                    Doc.Changed = true;
                    break;
                case "below":
                    below.Pen.ClearRect(0, 0, 1280, 720);
                    if (N(1) != 0) below.Pen.FillRect(N(1), N(1), 9, 9);
                    break;
                case "hold":
                    if (a[1].IsTrue) hold = true;
                    else PageWindow.Loose();
                    break;
                case "size": PageWindow.Size(N(1), N(2), N(3)); break;
                case "move": PageWindow.Move(N(1), N(2), N(3), N(4)); break;
                case "button": PageWindow.Button((int)N(1), a[2].IsTrue); break;
                case "wheel": PageWindow.Wheel(N(1)); break;
                case "key": PageWindow.Key(a[1].Text, a[2].IsTrue, a[3].IsTrue, a[4].IsTrue); break;
                case "type": PageWindow.Type(a[1].Text); break;
                case "time":
                    // The first, and the middle one of the rest: everything is worked out and painted again each time.
                    var took = new List<double>();
                    var one = new Stopwatch();
                    for (var k = 0; k < N(1); k++)
                    {
                        Doc.Body.SetAttribute("data-time", Js.Str(k));
                        one.Restart();
                        PageWindow.Paint(1000 + k, below);
                        took.Add(one.Elapsed.TotalMilliseconds);
                        said.Clear();
                    }
                    Console.WriteLine($"{a[2].Text}: new {Js.Fixed(took[0], 1)} ms the first time, then {Js.Fixed(took.Skip(1).OrderBy(v => v).ElementAt((took.Count - 1) / 2), 2)} ms");
                    break;
                case "where": said.Add(PageWindow.Where(a[1].Text)); break;
                case "paint": PageWindow.Paint(N(1), below); break;
                default: throw new ArgumentException(how);
            }
        }
        var (steps, sums) = (q["steps"].Items, q["sums"].Items);
        long count = 0;
        var clock = new Stopwatch();
        var (looked, paints) = (0, 0);
        for (var i = 0; i < steps.Count; i++)
        {
            var a = steps[i].Items;
            clock.Start();
            Do(a[0].Text, a);
            clock.Stop();
            if (a[0].Text == "paint") paints++;
            if (sums[i].Text == "") continue;
            Clock.Settle();
            looked++;
            if (PageWindow.Top != null) Down(PageWindow.Top);
            said.Add(PageWindow.Cursor);
            said.Add(PageWindow.Painted ? "true" : "false");
            said.Add(Doc.Focus == null ? "" : $"{(at.TryGetValue(Doc.Focus, out var n) ? n.ToString() : "new")} {Doc.Focus.Tag}");
            said.Add(Doc.Ring ? "true" : "false");
            count += said.Count;
            if (Sum(said) != sums[i].Text)
                return Json.Object(("wrong", i), ("seen", Json.List(said.Select(v => v.Word != null ? v.Word : (Json)v.Number)))).ToString();
            said.Clear();
        }
        Console.WriteLine($"{part}: {looked} looks at the page, {count} numbers and words, all the same; {paints} pictures and the rest took {clock.ElapsedMilliseconds} ms");
        return Json.Object(("count", (double)count), ("missing", PageWindow.Missing())).ToString();
    }
}
static class LayoutPart { public static string Run(string text) => Sight.Run("layout", text); }
static class LayoutbigPart { public static string Run(string text) => Sight.Run("layoutbig", text); }
static class LayoutsmallPart { public static string Run(string text) => Sight.Run("layoutsmall", text); }
static class WindowPart { public static string Run(string text) => Sight.Run("window", text); }
static class LayoutoddPart { public static string Run(string text) => Sight.Run("layoutodd", text); }
static class WindowoddPart { public static string Run(string text) => Sight.Run("windowodd", text); }
static class SpeedPart { public static string Run(string text) => Sight.Run("speed", text); }
