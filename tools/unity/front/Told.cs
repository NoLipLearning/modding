using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// What is on a sheet or a page, in the same words as `drawing` and `told` in old.mjs.
static class Told
{
    static readonly HashSet<Order> Words = new HashSet<Order>
    {
        Order.fillStyle, Order.strokeStyle, Order.lineCap, Order.lineJoin, Order.shadowColor, Order.globalCompositeOperation, Order.font, Order.textAlign,
        Order.textBaseline, Order.filter, Order.fillText, Order.strokeText,
    };
    public static Json Drawing(Sheet sheet) => Drawing(sheet.Orders, sheet.Book.List);
    public static Json Drawing(IReadOnlyList<double> o, IReadOnlyList<string> words)
    {
        var all = Json.List();
        for (var i = 0; i < o.Count;)
        {
            var (name, n) = ((Order)(int)o[i], (int)o[i + 1]);
            var a = Enumerable.Range(i + 2, n).Select(k => (Json)o[k]).ToList();
            i += 2 + n;
            Json Word(Json v) => words[(int)v.Number];
            if ((name == Order.fillStyle || name == Order.strokeStyle) && a[0].Number < 0)
                for (var k = 2 - (int)a[0].Number; k < n; k += 2) a[k] = Word(a[k]);
            else if (Words.Contains(name)) a[0] = Word(a[0]);
            all.Add(Json.List(new Json[] { name.ToString() }.Concat(a)));
        }
        return all;
    }
    public static Json Page(Node n)
    {
        if (!(n is El e)) return n.TextContent;
        Json Sorted(IEnumerable<(string name, string value)> of) =>
            Json.Object(of.OrderBy(p => p.name, System.StringComparer.Ordinal).Select(p => (p.name, (Json)p.value)).ToArray());
        var all = Json.Object(("tag", e.Tag), ("a", Sorted(e.Attributes.Where(p => p.name != "style"))), ("own", Sorted(e.Style.Set)));
        if (e.Tag == "input" || e.Tag == "select" || e.Tag == "textarea") (all["value"], all["checked"]) = (e.Value, e.Checked);
        if (e is Art art) all["drawing"] = Drawing(art.Sheet);
        all["in"] = Json.List(e.ChildNodes.Select(Page));
        return all;
    }
}
