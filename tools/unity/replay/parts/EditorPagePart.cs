using Newtonsoft.Json.Linq;
using PaidLeave.Front;
using PaidLeave.Planner;
using Text = PaidLeave.Front.Json;

/// The editor on the C# page (editorPage.mjs).
class editorPage : IPart, IEditorGame
{
    static void Say(string s) => PressPlay.Log.Add(s);
    public void Menu(bool on) => Say(on ? "menu" : "no menu");
    public void SetTryOut(Text level) => Say("tried " + (level is null ? "null" : level["id"].Text));
    public void Start(string mission, string levelId) => Say($"start {mission} {levelId}");

    static string Shape(El e) => $"{e.Tag}#{e.Id}.{e.ClassName}{(e.Hidden ? " hidden" : "")}({string.Join(" ", e.Children.Select(Shape))})";
    public object Run(string name, JToken input)
    {
        EditorMount mount = null!;
        var last = "";
        static El At(Text sel) => Doc.Query(sel.Text);
        static Place Box(Text b) => new(b.Items[0].Number, b.Items[1].Number, b.Items[2].Number, b.Items[3].Number);
        static string Bool(bool b) => b ? "true" : "false";
        var calls = input["calls"]!.Select(c => ((string)c[0]!, (string)c[1]!)).ToList();
        return JToken.Parse(PressPlay.Run((string)input["text"]!,
            _ => mount = EditorPage.Mount(this, Text.Parse((string)input["levels"]!), calls, null),
            new Dictionary<string, Action<IReadOnlyList<Text>>>
            {
                ["boxes"] = a => (Doc.Query(".ed-wrap").Box, Doc.Query("#edCanvas").Box) = (Box(a[0]), Box(a[1])),
                ["mouse"] = a => Say(Bool(At(a[0]).Tell(a[1].Text, new Happening { ClientX = a[2].Number, ClientY = a[3].Number, Button = (int)a[4].Number, DeltaY = a[5].Number }))),
                ["keyAt"] = a => Say(Bool(At(a[0]).Tell("keydown", new Happening { Code = a[1].Text, Key = a[1].Text, ShiftKey = a[2].IsTrue, CtrlKey = a[3].IsTrue, MetaKey = a[4].IsTrue }))),
                ["resize"] = _ => Doc.Send("resize"),
                ["back"] = _ => Say("back " + Bool(mount.BackFromCall())),
                ["open"] = a => mount.Editor.Open(a[0].Text),
                ["tree"] = _ =>
                {
                    var s = ((Art)Doc.ById("edCanvas")).Sheet;
                    while (s.Orders.Count > 0 && s.Orders[0] == (int)Order.size) s.Orders = s.Orders.Skip(4).ToList();
                    var now = $"{Shape(Doc.ById("editor"))} {Js.Str(s.Width)}x{Js.Str(s.Height)} {s.Orders.Count}";
                    if (now != last) Say(last = now);
                    s.Orders = new List<double>();
                },
            }));
    }
}
