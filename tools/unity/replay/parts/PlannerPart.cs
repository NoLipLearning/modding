using Newtonsoft.Json.Linq;
using PaidLeave.Front;
using PaidLeave.Planner;
using Box = PaidLeave.Planner.Box;
using Text = PaidLeave.Front.Json;

/// The editor with its mount, on a panel and a game that only write down what they are told.
class planner : IPart, IEditorPanel, IEditorGame
{
    static readonly Dictionary<string, Text> levels = new();
    JArray log = new();
    bool locked;
    public Box Room { get; private set; } = new(0, 0, 1000, 600);
    public Box Canvas { get; private set; } = new(0, 0, 1000, 600);
    void Put(params object?[] a) => log.Add(new JArray(a.Select(x => x == null ? JValue.CreateNull() : JToken.FromObject(x)).ToArray()));
    public void Show(bool on) => Put("show", on);
    public void Say(string text, bool bad) => Put("say", text, bad);
    public void Chosen(string id, string value) => Put("chosen", id, value);
    public void Drawn() { }
    public void FreeMouse()
    {
        if (locked) Put("free");
        locked = false;
    }
    public void SaveFile(string name, string text) => Put("file", name, Levels.Sha(text));
    public void Menu(bool on) => Put("menu", on);
    public void SetTryOut(Text level) => Put("tryOut", level is null ? null : Levels.Sha(level.ToString()));
    public void Start(string mission, string levelId) => Put("start", mission, levelId);

    static Box Room1(JToken b) => new((double)b["x"]!, (double)b["y"]!, (double)b["w"]!, (double)b["h"]!);

    // One panel after another keeps its size, as the page of the old one does.
    static Box room = new(0, 0, 1000, 600), canvas = room;
    static bool held;

    public object Run(string name, JToken input)
    {
        (Room, Canvas, locked) = (room, canvas, held);
        var all = Text.Object();
        foreach (var f in input["files"]!)
        {
            var file = (string)f!;
            if (!levels.ContainsKey(file)) levels[file] = Levels.Load(file);
            all[levels[file]["id"].Text] = levels[file];
        }
        var extra = Text.Parse((string)input["extra"]!);
        foreach (var n in extra.Names) all[n] = extra[n];
        var sheet = new Sheet(new Book());
        var m = new EditorMount(this, this, all, input["calls"]!.Select(c => ((string)c[0]!, (string)c[1]!)).ToList(), sheet);
        var e = m.Editor;
        var o = new JArray();
        var opened = false;
        foreach (var t in input["todo"]!)
        {
            log = new JArray();
            bool? back = null;
            var what = (string)t[0]!;
            double N(int i) => (double)t[i]!;
            opened |= what is "open" or "button";
            try
            {
                switch (what)
                {
                    case "button": m.Pressed(); break;
                    case "back": back = m.BackFromCall(); break;
                    case "open": e.Open((string?)t[1]); break;
                    case "boxes": (Room, Canvas) = (room, canvas) = (Room1(t[1]!), Room1(t[2]!)); break;
                    case "lock": locked = true; break;
                    case "resize": e.Resized(); break;
                    case "down": e.MouseDown((int)t[3]!, N(1), N(2)); break;
                    case "move": e.MouseMove(N(1), N(2)); break;
                    case "up": e.MouseUp(); break;
                    case "wheel": e.Wheel(N(1), N(2), N(3)); break;
                    case "press": e.Press((string)t[1]!); break;
                    case "choose": e.Choose((string)t[1]!, (string)t[2]!); break;
                    case "key": back = false; back = e.Key((string)t[1]!, (int)t[2]! != 0, (bool)t[3]!, (bool)t[4]!); break;
                }
            }
            catch (Exception x) when (x is InvalidOperationException or ArgumentOutOfRangeException or NullReferenceException) { Put("broke"); back = null; }
            IEnumerable<double> orders = sheet.Orders;
            while (orders.FirstOrDefault(-1) == (int)Order.size) orders = orders.Skip(4);
            var drawn = orders.ToList();
            sheet.Orders = new List<double>();
            var p = e.ToScreen(1.5, -2.25);
            var row = new JObject { ["log"] = log, ["open"] = e.IsOpen, ["at"] = new JArray(p.x, p.y), ["size"] = new JArray(sheet.Width, sheet.Height) };
            if (back != null) row["back"] = back;
            if (opened)
            {
                var i = e.Info();
                row["pick"] = Levels.Of(i.pick);
                row["label"] = i.label;
            }
            if (drawn.Count > 0)
            {
                row["drawn"] = drawn.Count;
                row["picture"] = Levels.Sha(string.Join(",", drawn.Select(Js.Str)));
                if (o.Count % 40 == 3 || drawn.Count < 1500) row["orders"] = new JArray(drawn.Cast<object>().ToArray());
            }
            o.Add(row);
        }
        held = locked;
        var look = e.Bar.Select(c => c.Choices != null
            ? new JObject { ["id"] = c.Id, ["choices"] = new JArray(c.Choices.Select(x => new JArray(x.text, x.value))) }
            : new JObject { ["id"] = c.Id, ["text"] = c.Text, ["look"] = c.Look });
        return new JObject { ["look"] = new JArray(look), ["help"] = Editor.Help, ["out"] = o, ["words"] = new JArray(sheet.Book.List) };
    }
}
