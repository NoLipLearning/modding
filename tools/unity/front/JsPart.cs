using System.Linq;
using PaidLeave.Front;

/// Numbers and JSON, written the way JavaScript writes them.
static class JsPart
{
    public static string Run(string text)
    {
        var all = Json.Parse(text);
        return Json.Object(
            ("numbers", Json.List(all["numbers"].Items.Select(n => (Json)Js.Str(n.Number)))),
            ("fixed", Json.List(all["numbers"].Items.Select(n => Json.List(new[] { 0, 1, 2, 3 }.Select(p => (Json)Js.Fixed(n.Number, p)))))),
            ("round", Json.List(all["numbers"].Items.Select(n => (Json)Js.Str(Js.Round(n.Number))))),
            ("texts", Json.List(all["texts"].Items.Select(t => Json.Parse(t.Text) is { } j ? (Json)j.ToString() : Json.Null))),
            ("wide", Json.List(all["texts"].Items.Select(t => Json.Parse(t.Text) is { } j ? (Json)j.Write(2) : Json.Null))),
            ("floats", Json.List(all["texts"].Items.Select(t => (Json)Js.Str(Js.ParseFloat(t.Text)))))).ToString();
    }
}
