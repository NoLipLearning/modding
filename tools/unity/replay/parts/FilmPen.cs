using System.Text.RegularExpressions;
using PaidLeave.Front;

/// The C# side of filmPen.mjs: orders read back as words, the same width for a text, the same row of numbers.
static class FilmPen
{
    static readonly HashSet<Order> Words = new()
    {
        Order.fillStyle, Order.strokeStyle, Order.lineCap, Order.lineJoin, Order.shadowColor, Order.globalCompositeOperation, Order.font,
        Order.textAlign, Order.textBaseline, Order.filter, Order.fillText, Order.strokeText,
    };
    public static double Wide(string font, string text) =>
        double.Parse(Regex.Match(font, "([0-9.]+)px").Groups[1].Value) * text.Sum(c => c * 7919 % 13 + 4) / 20 + font.Length % 5;

    public static Sheet Sheet(double w, double h)
    {
        Pen.Wide = Wide;
        Pen.Forget();
        var s = new Sheet(new Book()) { Width = w, Height = h };
        s.Orders.Clear();
        return s;
    }
    public static List<object[]> Orders(Sheet s, params (Sheet sheet, string name)[] names)
    {
        var (o, all) = (s.Orders, new List<object[]>());
        for (var i = 0; i < o.Count; i += 2 + (int)o[i + 1])
        {
            var name = (Order)(int)o[i];
            var a = o.Skip(i + 2).Take((int)o[i + 1]).Cast<object>().ToArray();
            if (Words.Contains(name)) a[0] = s.Book.List[(int)(double)a[0]];
            if (name == Order.drawImage) a[0] = names.FirstOrDefault(n => n.sheet?.Id == (int)(double)a[0]).name ?? "unknown";
            all.Add(a.Prepend(name.ToString()).ToArray());
        }
        s.Orders.Clear();
        return all;
    }
    public static Func<double> Row(double s) => () => (s = s * 16807 % 2147483647) / 2147483647;
}
