using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// Something that happened, as a browser tells it.
    public sealed class Happening
    {
        public string Type;
        public El Target, CurrentTarget, RelatedTarget;
        public string Key, Code;
        public bool Repeat, ShiftKey, CtrlKey, MetaKey, AltKey;
        public int Button;
        public double DeltaY, MovementX, MovementY;
        /// Where the mouse is, in the units `GetBoundingClientRect` answers in.
        public double ClientX, ClientY;
        public bool DefaultPrevented { get; private set; }
        public bool Stopped { get; private set; }
        public void PreventDefault() => DefaultPrevented = true;
        public void StopPropagation() => Stopped = true;
    }

    /// What Unity's side does for the page (Menus/MenuSheet.cs).
    public interface IPageHost
    {
        void Copy(string text);
        string Paste();
        /// Keeps this with what the player downloads. False: it could not.
        bool Save(string name, string text);
        /// Puts a file made here with what the player downloads.
        bool Keep(string name, string path);
        /// Asks the player for a file. What is in it comes later, through `Doc.Picked`.
        void Pick();
        /// A picture from the game's own folder, for the sheet with this number. Its size; (0, 0): there is none.
        (double w, double h) Still(int id, string file);
        /// The dots of a canvas in the page, which are all there is on it.
        void Dots(int id, byte[] rgba);
        /// Somebody here plays films.
        bool Rolls { get; }
        /// Every film there is now, as JSON: its number, its file, whether it plays and starts over.
        void Films(string all);
    }

    public abstract class Node
    {
        public El Parent { get; internal set; }
        public abstract string TextContent { get; set; }
        public void Remove() => Parent?.Drop(this);
        /// Where a text is asked for in the page, a plain one will do.
        public static implicit operator Node(string s) => new Words(s);
        public abstract Node Clone(bool deep);
    }
    public sealed class Words : Node
    {
        string data;
        public Words(string s) => data = s;
        public string Data => data;
        public override string TextContent
        {
            get => data;
            set
            {
                if (data == value) return;
                data = value;
                Doc.Touch();
            }
        }
        public override Node Clone(bool deep) => new Words(data);
    }

    /// What a page's own `transform` does, as a canvas counts it.
    public sealed class Matrix
    {
        public readonly double A, B, C, D, E, F;
        public Matrix(double a, double b, double c, double d, double e, double f) => (A, B, C, D, E, F) = (a, b, c, d, e, f);
    }
    public struct Place
    {
        public double X, Y, W, H;
        public Matrix Moved;
        public Place(double x, double y, double w, double h, Matrix moved = null) => (X, Y, W, H, Moved) = (x, y, w, h, moved);
        public double Left => X;
        public double Top => Y;
        public double Right => X + W;
        public double Bottom => Y + H;
        public double Width => W;
        public double Height => H;
    }

    /// An element of the page: what the browser game's menus use of one, by the same names with a capital. A style sheet name is
    /// written as in the sheet: `e.Style["max-height"] = "4px"`; `dataset.fooBar` is `e.Data["foo-bar"]`.
    public class El : Node
    {
        public readonly string Tag;
        public readonly List<Node> ChildNodes = new List<Node>();
        internal readonly List<(string name, string value)> attrs = new List<(string, string)>();
        readonly Dictionary<string, List<Action<Happening>>> ears = new Dictionary<string, List<Action<Happening>>>();
        internal readonly List<Watch> watches = new List<Watch>();
        // What somebody typed or picked; until then the attribute counts.
        string typed, ticked;
        Place at;
        int atTurn = -1;
        PageBox laid;
        public double ScrollTop;
        public int TabIndex;
        /// An `input` for files: what is in the file the player picked, or null.
        public string File;
        public readonly DataOf Data;
        public readonly StyleOf Style;
        public readonly Classes ClassList;

        public El(string tag)
        {
            Tag = tag;
            Data = new DataOf(this);
            Style = new StyleOf(this);
            ClassList = new Classes(this);
        }
        public string TagName => Tag.ToUpperInvariant();

        /// Where the layout put it, at its last turn; nowhere, if it had no part in that one.
        public Place Box
        {
            get => atTurn == Doc.Turn ? at : default;
            set => (at, atTurn) = (value, Doc.Turn);
        }
        /// Its box in the last layout; null, if it had no part in that one.
        internal PageBox Laid { get => atTurn == Doc.Turn ? laid : null; set => laid = value; }
        /// As a browser answers it: with everything that was changed until now.
        Place Real
        {
            get
            {
                if (Doc.Stale) Doc.Lay();
                return Box;
            }
        }

        // ---- Attributes ----
        public IReadOnlyList<(string name, string value)> Attributes => attrs;
        public string GetAttribute(string name)
        {
            foreach (var (n, v) in attrs) if (n == name) return v;
            return null;
        }
        public bool HasAttribute(string name) => GetAttribute(name) != null;
        public virtual void SetAttribute(string name, string v)
        {
            v ??= "null";
            var i = attrs.FindIndex(a => a.name == name);
            if (i >= 0 && attrs[i].value == v) return;
            if (i >= 0) attrs[i] = (name, v);
            else attrs.Add((name, v));
            if (name == "style") Style.Wear(v);
            Told(name);
        }
        public void RemoveAttribute(string name)
        {
            if (attrs.RemoveAll(a => a.name == name) > 0) Told(name);
        }
        public bool ToggleAttribute(string name, bool on)
        {
            if (on) SetAttribute(name, GetAttribute(name) ?? "");
            else RemoveAttribute(name);
            return on;
        }
        public bool ToggleAttribute(string name) => ToggleAttribute(name, !HasAttribute(name));
        void Told(string name)
        {
            Doc.Touch();
            foreach (var w in watches.ToArray()) if (w.Names == null || w.Names.Contains(name)) w.Tell();
        }
        string Plain(string name) => GetAttribute(name) ?? "";
        public string Id { get => Plain("id"); set => SetAttribute("id", value); }
        public string ClassName { get => Plain("class"); set => SetAttribute("class", value); }
        public string Type { get => Plain("type"); set => SetAttribute("type", value); }
        public string Name { get => Plain("name"); set => SetAttribute("name", value); }
        public string Href { get => Plain("href"); set => SetAttribute("href", value); }
        public string Title { get => Plain("title"); set => SetAttribute("title", value); }
        public string Label { get => Plain("label"); set => SetAttribute("label", value); }
        public string Placeholder { get => Plain("placeholder"); set => SetAttribute("placeholder", value); }
        public string Min { get => Plain("min"); set => SetAttribute("min", value); }
        public string Max { get => Plain("max"); set => SetAttribute("max", value); }
        public string Step { get => Plain("step"); set => SetAttribute("step", value); }
        public string Src { get => Plain("src"); set => SetAttribute("src", value); }
        public string Target { get => Plain("target"); set => SetAttribute("target", value); }
        public string Rel { get => Plain("rel"); set => SetAttribute("rel", value); }
        public string Download { get => Plain("download"); set => SetAttribute("download", value); }
        /// As bridge/ui/dom.ts has it: by this name it goes in as `htmlFor`, which no label reads.
        public string HtmlFor { get => Plain("htmlFor"); set => SetAttribute("htmlFor", value); }
        public bool Hidden { get => HasAttribute("hidden"); set => ToggleAttribute("hidden", value); }
        public bool Disabled { get => HasAttribute("disabled"); set => ToggleAttribute("disabled", value); }
        public bool Open { get => HasAttribute("open"); set => ToggleAttribute("open", value); }

        // ---- The tree ----
        public IEnumerable<El> Children
        {
            get { foreach (var n in ChildNodes) if (n is El e) yield return e; }
        }
        static readonly Regex Html = new Regex("<(/?)([a-z]+)([^>]*)>|[^<]+"), Attr = new Regex("([\\w-]+)=\"([^\"]*)\"");
        /// Only what the game writes by hand (hordeHud.ts): words, `<br>`, and tags with a `style`.
        public string InnerHTML
        {
            set
            {
                TextContent = "";
                var into = this;
                foreach (Match m in Html.Matches(value))
                {
                    if (!m.Groups[2].Success) into.Append(new Words(m.Value.Replace("&lt;", "<").Replace("&gt;", ">").Replace("&amp;", "&")));
                    else if (m.Groups[1].Value != "") into = into.Parent ?? this;
                    else
                    {
                        var e = new El(m.Groups[2].Value);
                        foreach (Match a in Attr.Matches(m.Groups[3].Value))
                            if (a.Groups[1].Value == "style") e.Style.CssText = a.Groups[2].Value;
                            else e.SetAttribute(a.Groups[1].Value, a.Groups[2].Value);
                        into.Append(e);
                        if (e.Tag != "br") into = e;
                    }
                }
            }
        }
        public override Node Clone(bool deep)
        {
            var e = new El(Tag);
            foreach (var (k, v) in attrs) e.SetAttribute(k, v);
            if (deep) e.Append(ChildNodes.Select(n => n.Clone(true)).ToArray());
            return e;
        }
        public El OffsetParent => Real.W != 0 || Real.H != 0 ? Parent : null;
        public int ChildElementCount => Children.Count();
        public Node FirstChild => ChildNodes.Count > 0 ? ChildNodes[0] : null;
        public Node LastChild => ChildNodes.Count > 0 ? ChildNodes[ChildNodes.Count - 1] : null;
        public El FirstElementChild => Children.FirstOrDefault();
        public El LastElementChild => Children.LastOrDefault();
        public El ParentElement => Parent;
        public bool IsConnected
        {
            get
            {
                var e = this;
                while (e.Parent != null) e = e.Parent;
                return e == Doc.Root;
            }
        }
        public bool Contains(Node n)
        {
            for (var e = n; e != null; e = e.Parent) if (e == this) return true;
            return false;
        }
        void Put(int to, IEnumerable<Node> more)
        {
            foreach (var n in more.ToArray())
            {
                var i = n.Parent == this ? ChildNodes.IndexOf(n) : -1;
                n.Remove();
                if (i >= 0 && i < to) to--;
                n.Parent = this;
                ChildNodes.Insert(to++, n);
            }
            Doc.Touch();
        }
        public void Append(params Node[] n) => Put(ChildNodes.Count, n);
        public T AppendChild<T>(T n) where T : Node
        {
            Append(n);
            return n;
        }
        public void Prepend(params Node[] n) => Put(0, n);
        public T InsertBefore<T>(T n, Node before) where T : Node
        {
            Put(before != null ? ChildNodes.IndexOf(before) : ChildNodes.Count, new Node[] { n });
            return n;
        }
        public void Before(params Node[] n) => Parent?.Put(Parent.ChildNodes.IndexOf(this), n);
        public void After(params Node[] n) => Parent?.Put(Parent.ChildNodes.IndexOf(this) + 1, n);
        public void ReplaceChildren(params Node[] n)
        {
            while (ChildNodes.Count > 0) ChildNodes[ChildNodes.Count - 1].Remove();
            Append(n);
        }
        internal void Drop(Node n)
        {
            if (!ChildNodes.Remove(n)) return;
            n.Parent = null;
            Doc.Touch();
        }
        public override string TextContent
        {
            get
            {
                if (ChildNodes.Count == 1) return ChildNodes[0].TextContent;
                var s = new StringBuilder();
                foreach (var n in ChildNodes) s.Append(n.TextContent);
                return s.ToString();
            }
            set
            {
                // The same words again, as a lobby does every two seconds, are no reason to paint.
                if (ChildNodes.Count == 1 && ChildNodes[0] is Words w && w.Data == value) return;
                if (ChildNodes.Count == 0 && string.IsNullOrEmpty(value)) return;
                if (string.IsNullOrEmpty(value)) ReplaceChildren();
                else ReplaceChildren(new Words(value));
            }
        }

        // ---- Looking around ----
        public bool Matches(string sel) => Css.Matches(this, sel);
        public El Closest(string sel)
        {
            for (var e = this; e != null; e = e.Parent) if (e.Matches(sel)) return e;
            return null;
        }
        /// Everything in it, in the order of the page.
        public IEnumerable<El> All()
        {
            foreach (var c in Children)
            {
                yield return c;
                foreach (var d in c.All()) yield return d;
            }
        }
        public List<El> QuerySelectorAll(string sel) => All().Where(e => e.Matches(sel)).ToList();
        public El QuerySelector(string sel) => All().FirstOrDefault(e => e.Matches(sel));
        public double OffsetWidth => Real.W;
        public double OffsetHeight => Real.H;
        public Place GetBoundingClientRect()
        {
            // The menus are drawn larger on a big screen, and a browser tells where things are on the screen.
            var z = Doc.Zoom;
            var r = Real;
            var c = new[] { (r.X, r.Y), (r.X + r.W, r.Y), (r.X, r.Y + r.H), (r.X + r.W, r.Y + r.H) };
            // Something that hangs askew is as large as the straight box round it.
            for (var u = this; u != null; u = u.Parent)
                if (u.Box.Moved is { } m)
                    for (var i = 0; i < 4; i++) c[i] = (m.A * c[i].Item1 + m.C * c[i].Item2 + m.E, m.B * c[i].Item1 + m.D * c[i].Item2 + m.F);
            var (x, y) = (c.Min(p => p.Item1 * z), c.Min(p => p.Item2 * z));
            return new Place(x, y, c.Max(p => p.Item1 * z) - x, c.Max(p => p.Item2 * z) - y);
        }

        // ---- Fields ----
        public List<El> Options => QuerySelectorAll("option");
        public string Value
        {
            get
            {
                if (Tag == "option") return GetAttribute("value") ?? TextContent;
                if (Tag != "select") return typed ?? GetAttribute("value") ?? "";
                var o = Options;
                return (o.Find(x => x.Value == typed) ?? o.Find(x => x.HasAttribute("selected")) ?? o.Find(x => !x.Disabled) ?? o.FirstOrDefault())?.Value ?? "";
            }
            set
            {
                if (Tag == "option") { SetAttribute("value", value); return; }
                if (typed == value) return;
                typed = value;
                Doc.Touch();
            }
        }
        public bool Checked
        {
            get => ticked != null ? ticked == "on" : HasAttribute("checked");
            set
            {
                // Of the round ones with the same name only one can be on.
                if (value && Type == "radio")
                    foreach (var e in Doc.Root.QuerySelectorAll("input"))
                        if (e != this && e.Type == "radio" && e.Name == Name && e.Checked) e.ticked = "";
                ticked = value ? "on" : "";
                Doc.Touch();
            }
        }

        // ---- What happens ----
        /// What only the element itself hears of.
        static readonly HashSet<string> Alone = new HashSet<string> { "focus", "blur", "mouseenter", "mouseleave", "resize", "load", "error", "ended" };
        public void AddEventListener(string type, Action<Happening> f)
        {
            if (!ears.TryGetValue(type, out var l)) ears[type] = l = new List<Action<Happening>>();
            if (!l.Contains(f)) l.Add(f);
        }
        public void RemoveEventListener(string type, Action<Happening> f) { if (ears.TryGetValue(type, out var l)) l.Remove(f); }
        /// `addEventListener` for whoever does not look at what happened.
        public void On(string type, Action f) => AddEventListener(type, _ => f());
        public void On(string type, Action<Happening> f) => AddEventListener(type, f);
        /// Up through everything it is in and out to the document and the window, as a page does. False when somebody said not
        /// to do the usual thing.
        public bool Tell(string type, Happening e = null)
        {
            e ??= new Happening();
            (e.Type, e.Target) = (type, this);
            for (var to = this; to != null && !e.Stopped; to = to.Parent)
            {
                e.CurrentTarget = to;
                if (to.ears.TryGetValue(type, out var l)) foreach (var f in l.ToArray()) Clock.Safely(() => f(e));
                if (Alone.Contains(type)) return !e.DefaultPrevented;
            }
            if (!e.Stopped && IsConnected) Doc.Heard(e);
            return !e.DefaultPrevented;
        }
        /// Somebody let go of the mouse button on it: a word on a button presses the button.
        public void Press()
        {
            var to = Closest("button, summary, a, label, input, select");
            if (to != null && to.Disabled) return;
            Tap(to ?? this);
        }
        public void Click() { if (!Disabled) Tap(this); }
        /// The click itself starts at `this`; `to` is what it does something to.
        void Tap(El to)
        {
            // A tick moves before anybody hears of the click, and back if they say no.
            var was = to.Checked;
            var ticks = to.Tag == "input" && (to.Type == "checkbox" || to.Type == "radio");
            if (ticks) to.Checked = to.Type == "radio" || !was;
            if (!Tell("click"))
            {
                if (ticks) to.Checked = was;
                return;
            }
            if (ticks && to.Checked != was)
            {
                to.Tell("input");
                to.Tell("change");
            }
            if (to.Tag == "summary" && to.Parent != null) to.Parent.Open = !to.Parent.Open;
            if (to.Tag == "input" && to.Type == "file") Doc.Ask(to);
            if (to.Closest("a")?.Href is { } web && (web.StartsWith("https://") || web.StartsWith("http://"))) Doc.Browse(web);
            if (to.Tag != "label") return;
            var name = to.GetAttribute("for");
            var own = !string.IsNullOrEmpty(name) ? Doc.Root.QuerySelector("#" + name) : to.QuerySelector("input, select");
            // On the field itself the click has done its work already.
            if (own == null || own.Contains(this) || own.Disabled) return;
            if (own.CanFocus) own.Focus();
            if (own.Tag == "input" && (own.Type == "checkbox" || own.Type == "radio")) own.Click();
        }
        public bool CanFocus => (Tag == "button" || Tag == "summary" || Tag == "input" || Tag == "select" || Tag == "a" || Tag == "textarea") && !Disabled && Type != "file";
        /// A field to type in.
        public bool Types => Tag == "textarea" || Tag == "input" && (Type == "" || Type == "text");
        public void Focus()
        {
            if (!CanFocus || Doc.Focus == this) return;
            Doc.Focus?.Blur();
            Doc.Focus = this;
            Doc.Touch();
            Tell("focus");
        }
        public void Blur()
        {
            if (Doc.Focus != this) return;
            Doc.Focus = null;
            Doc.Touch();
            Tell("blur");
        }

        // ---- The parts of it that JavaScript gives as objects ----
        public sealed class Classes
        {
            readonly El e;
            string of;
            string[] all = Array.Empty<string>();
            internal Classes(El e) => this.e = e;
            public string[] List
            {
                get
                {
                    var now = e.ClassName;
                    if (now != of) (of, all) = (now, now.Split(new[] { ' ', '\n', '\t', '\r' }, StringSplitOptions.RemoveEmptyEntries));
                    return all;
                }
            }
            public bool Contains(string c) => Array.IndexOf(List, c) >= 0;
            public void Add(params string[] c) => e.ClassName = string.Join(" ", List.Concat(c).Distinct());
            public void Remove(params string[] c) => e.ClassName = string.Join(" ", List.Where(x => !c.Contains(x)));
            public bool Toggle(string c, bool on)
            {
                if (on) Add(c);
                else Remove(c);
                return on;
            }
            public bool Toggle(string c) => Toggle(c, !Contains(c));
        }
        public sealed class DataOf
        {
            readonly El e;
            internal DataOf(El e) => this.e = e;
            /// Null when there is none; setting null takes it away.
            public string this[string name]
            {
                get => e.GetAttribute("data-" + name);
                set
                {
                    if (value == null) e.RemoveAttribute("data-" + name);
                    else e.SetAttribute("data-" + name, value);
                }
            }
            public bool Has(string name) => e.HasAttribute("data-" + name);
        }
        /// What code sets by hand, by its name in the style sheet.
        public sealed class StyleOf
        {
            readonly El e;
            internal readonly List<(string name, string value)> Own = new List<(string, string)>();
            public IReadOnlyList<(string name, string value)> Set => Own;
            internal StyleOf(El e) => this.e = e;
            /// `''` when it is not set, and setting that takes it away.
            public string this[string name]
            {
                get
                {
                    foreach (var (n, v) in Own) if (n == name) return v;
                    return "";
                }
                set
                {
                    value ??= "";
                    var i = Own.FindIndex(o => o.name == name);
                    if ((i < 0 ? "" : Own[i].value) == value) return;
                    if (value == "") Own.RemoveAt(i);
                    else if (i < 0) Own.Add((name, value));
                    else Own[i] = (name, value);
                    Doc.Touch();
                }
            }
            public string CssText
            {
                get => string.Join("; ", Own.Select(o => $"{o.name}: {o.value}"));
                set => Wear(value);
            }
            /// A whole `style="..."`.
            internal void Wear(string text)
            {
                Own.Clear();
                foreach (var one in Css.Split(text, ';'))
                {
                    var c = one.IndexOf(':');
                    if (c > 0) this[one.Substring(0, c).Trim()] = one.Substring(c + 1).Trim();
                }
                Doc.Touch();
            }
        }
    }

    /// A `canvas`, or a film: something with a picture of its own.
    public class Art : El
    {
        public readonly Sheet Sheet = new Sheet();
        static int dots;
        public Art(string tag = "canvas") : base(tag) { }
        public double Width { get => Sheet.Width; set => Sheet.Width = value; }
        public double Height { get => Sheet.Height; set => Sheet.Height = value; }
        public Pen Pen => Sheet.Pen;
        /// `putImageData` over the whole canvas. Its dots go to the painter by themselves, in the place of the last ones.
        public void PutDots(int w, int h, byte[] rgba)
        {
            if (Doc.Host == null) return;
            Doc.Host.Dots(Sheet.Id, rgba);
            Sheet.Orders = new List<double>();
            Pen.Put(Order.lineDashOffset, ++dots);
            Pen.Put(Order.putImageData, -Sheet.Id, w, h, 0, 0);
            Doc.Changed = true;
        }
    }
    /// An `img`: a picture from a file.
    public sealed class Still : El
    {
        public readonly Sheet Sheet = new Sheet();
        public double NaturalWidth { get; private set; }
        public double NaturalHeight { get; private set; }
        public Still() : base("img") { }
        public override void SetAttribute(string name, string v)
        {
            base.SetAttribute(name, v);
            if (name != "src") return;
            var (w, h) = Doc.Host?.Still(Sheet.Id, v) ?? (0, 0);
            (NaturalWidth, NaturalHeight) = (w, h);
            (Sheet.Width, Sheet.Height) = (w, h);
            // MenuSheet.cs keeps the dots themselves under this number.
            Sheet.Pen.Put(Order.putImageData, -Sheet.Id, w, h, 0, 0);
            Clock.Soon(() => Tell(w != 0 ? "load" : "error"));
        }
    }
    /// A `video`. Unity plays the file (FilmsUnity.cs) behind the page, and the page is left open where the film goes.
    /// Where nobody plays films, whoever asks hears no and shows the 3D or the still instead.
    public sealed class Film : Art
    {
        internal static readonly List<Film> Reels = new List<Film>();
        static int rolls;
        static string told = "";
        public string Preload = "";
        public bool Loop, Muted, PlaysInline;
        /// Another one for every file it is given: Unity opens a player for each.
        public int Roll { get; private set; }
        public bool Playing { get; private set; }
        bool runs;
        readonly List<(Action yes, Action<string> no)> asked = new List<(Action, Action<string>)>();
        public Film() : base("video") { }
        public override void SetAttribute(string name, string v)
        {
            base.SetAttribute(name, v);
            if (name != "src") return;
            Stop("another film");
            Roll = ++rolls;
            if (Preload == "auto" && !Reels.Contains(this)) Reels.Add(this);
        }
        /// `play().then(yes, no)`
        public void Play(Action yes = null, Action<string> no = null)
        {
            if (Doc.Host == null || !Doc.Host.Rolls || Roll == 0)
            {
                if (no != null) Clock.Soon(() => no("no films here"));
                return;
            }
            if (!Reels.Contains(this)) Reels.Add(this);
            Playing = true;
            if (!runs) asked.Add((yes, no));
            else if (yes != null) Clock.Soon(yes);
        }
        public void Pause() => Stop("stopped");
        void Stop(string why)
        {
            Playing = runs = false;
            foreach (var (_, no) in asked) if (no != null) Clock.Soon(() => no(why));
            asked.Clear();
        }
        /// What became of it, from Unity: `playing` (its first picture is there), `ended` or `error`.
        void Hear(string what)
        {
            if (what == "playing")
            {
                if (!Playing) return;
                runs = true;
                foreach (var (yes, _) in asked) if (yes != null) Clock.Soon(yes);
                asked.Clear();
            }
            else
            {
                Stop(what);
                if (what == "error") Reels.Remove(this);
            }
            Tell(what);
        }
        /// Tells Unity which films there are, and which of them run, when that changed.
        public static void TellAll()
        {
            if (Doc.Host == null) return;
            foreach (var f in Reels.Where(f => !f.IsConnected).ToArray())
            {
                f.Pause();
                Reels.Remove(f);
            }
            var now = Json.List(Reels.Select(f => Json.Object(("roll", f.Roll), ("file", f.Src.StartsWith("blob:") ? f.Src.Substring(5) : f.Src),
                ("plays", f.Playing), ("loop", f.Loop), ("muted", f.Muted)))).ToString();
            if (now == told) return;
            told = now;
            Doc.Host.Films(now);
        }
        public static void Heard(int roll, string what)
        {
            foreach (var f in Reels.Where(f => f.Roll == roll).ToArray()) f.Hear(what);
        }
        internal static void Reset()
        {
            Reels.Clear();
            told = "";
        }
    }

    /// Somebody who wants to know when an attribute changes (`MutationObserver`).
    public sealed class Watch
    {
        internal string[] Names;
        Action f;
        bool soon;
        internal void Tell()
        {
            if (soon) return;
            soon = true;
            Clock.Soon(() => { soon = false; f(); });
        }
        /// Attributes only: that is all the menus look at. What comes back ends it.
        public static Action Attributes(El e, string[] names, Action f)
        {
            var w = new Watch { Names = names, f = f };
            e.watches.Add(w);
            return () => e.watches.Remove(w);
        }

        sealed class Look { public El e; public Action<bool> f; public bool? was; }
        sealed class Sized { public El e; public Action f; public string was = ""; }
        static readonly List<Look> looks = new List<Look>();
        static readonly List<Sized> sizes = new List<Sized>();
        /// Is any of it on the screen (`IntersectionObserver`)?
        public static Action Seen(El e, Action<bool> f)
        {
            var l = new Look { e = e, f = f };
            looks.Add(l);
            Doc.Changed = true;
            return () => looks.Remove(l);
        }
        /// It has another size (`ResizeObserver`).
        public static Action Size(El e, Action f)
        {
            var s = new Sized { e = e, f = f };
            sizes.Add(s);
            return () => sizes.Remove(s);
        }
        /// The page was laid out: tells who asked.
        internal static void LaidOut()
        {
            foreach (var s in looks.ToArray())
            {
                var r = s.e.GetBoundingClientRect();
                var now = r.W > 0 && r.H > 0 && r.Right > 0 && r.Bottom > 0 && r.X < Css.View.W && r.Y < Css.View.H;
                if (now == s.was) continue;
                s.was = now;
                Clock.Safely(() => s.f(now));
            }
            foreach (var s in sizes.ToArray())
            {
                var now = Js.Str(s.e.Box.W) + "," + Js.Str(s.e.Box.H);
                if (now == s.was) continue;
                s.was = now;
                Clock.Safely(s.f);
            }
        }
        internal static void Reset()
        {
            looks.Clear();
            sizes.Clear();
        }
    }

    /// `document` and `window`: the one page there is.
    public static class Doc
    {
        /// What was asked for by name since the last change, null where there is none: some of it is asked in every picture of the play. (First of
        /// all, because the page below already changes something.)
        static readonly Dictionary<string, El> found = new Dictionary<string, El>();
        public static El Root { get; private set; } = new El("html");
        public static El Body { get; private set; } = Root.AppendChild(new El("body"));
        public static IPageHost Host;
        /// Opens a web page in the player's own browser: what a click on a link does.
        public static Action<string> Browse = _ => { };
        /// Something changed, so the page has to be laid out and painted again.
        public static bool Changed = true;
        /// Nobody has laid it out since the last change.
        public static bool Stale = true;
        /// How often it was laid out.
        public static int Turn;
        /// Lays it out; Window.cs puts it here.
        public static Action Lay = () => { };
        public static El Focus;
        public static bool Ring;
        public static El ActiveElement => Focus ?? Body;
        /// How many times larger the menus are drawn (`--ui`).
        public static double Zoom => Js.ParseFloat(Root.Style["--ui"]) is var z && z > 0 ? z : 1;
        internal static void Touch()
        {
            Changed = Stale = true;
            found.Clear();
        }

        public static El ById(string id)
        {
            if (found.TryGetValue(id, out var known)) return known;
            El one = null;
            foreach (var e in Root.All()) if (e.GetAttribute("id") == id) { one = e; break; }
            return found[id] = one;
        }
        public static El Query(string sel) => Root.QuerySelector(sel);
        public static List<El> QueryAll(string sel) => Root.QuerySelectorAll(sel);
        /// `document.createElement`
        public static El Create(string tag) =>
            tag == "canvas" ? new Art() : tag == "img" ? new Still() : tag == "video" ? (El)new Film() : new El(tag);
        /// ui/dom.ts `el`: a new element with an optional class and text.
        public static El El(string tag, string cls = null, string text = null)
        {
            var e = Create(tag);
            if (!string.IsNullOrEmpty(cls)) e.ClassName = cls;
            if (text != null) e.TextContent = text;
            return e;
        }
        /// `new Option(text, value)`
        public static El Option(string text, string value = null)
        {
            var o = El("option", null, text);
            if (value != null) o.SetAttribute("value", value);
            return o;
        }
        /// ui/dom.ts `mmss`: seconds as m:ss.
        public static string Mmss(double s) => $"{Js.Str(Math.Floor(s / 60))}:{Js.Str(Math.Floor(s % 60)).PadLeft(2, '0')}";

        // What the document and the window hear: here they are one, and both are asked once.
        static readonly Dictionary<string, List<Action<Happening>>> ears = new Dictionary<string, List<Action<Happening>>>();
        public static void On(string type, Action<Happening> f)
        {
            if (!ears.TryGetValue(type, out var l)) ears[type] = l = new List<Action<Happening>>();
            l.Add(f);
        }
        public static void Off(string type, Action<Happening> f) { if (ears.TryGetValue(type, out var l)) l.Remove(f); }
        internal static void Heard(Happening e)
        {
            if (ears.TryGetValue(e.Type, out var l)) foreach (var f in l.ToArray()) Clock.Safely(() => f(e));
        }
        /// Something that happens to the window as a whole, such as `resize`.
        public static void Send(string type, Happening e = null)
        {
            e ??= new Happening();
            e.Type = type;
            Heard(e);
        }

        static El waiting;
        internal static void Ask(El field)
        {
            waiting = field;
            Host?.Pick();
        }
        /// The player picked a file with this in it.
        public static void Picked(string text)
        {
            if (waiting == null) return;
            waiting.File = text;
            waiting.Tell("change");
        }

        /// A piece of index.html as build/page.mjs writes it down: words, or [tag, attributes, what is inside].
        public static Node Make(Json p)
        {
            if (p.IsText) return new Words(p.Text);
            var e = Create(p.Items[0].Text);
            var with = p.Items[1];
            if (e is Art a)
            {
                a.Width = with["width"] is { } w ? Js.Num(w.Text) : 300;
                a.Height = with["height"] is { } h ? Js.Num(h.Text) : 150;
            }
            foreach (var k in with.Names) e.SetAttribute(k, with[k].Text);
            e.Append(p.Items[2].Items.Select(Make).ToArray());
            return e;
        }
        /// An empty page. `page`: `{ html, sheets }` from build/page.mjs, the whole of index.html dressed by styles.css.
        public static void Open(Json page = null)
        {
            Clock.Reset();
            Watch.Reset();
            Film.Reset();
            ears.Clear();
            waiting = Focus = null;
            Ring = false;
            Root = new El("html");
            Body = Root.AppendChild(new El("body"));
            Touch();
            if (page == null) return;
            Css.Use(page["sheets"]);
            Body.Append(page["html"].Items.Select(Make).ToArray());
        }
    }
}
