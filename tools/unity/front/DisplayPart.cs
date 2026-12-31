using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The whole display from one text a picture (parts/display.mjs), read back from what the painter is handed.
static class DisplayPart
{
    public static string Run(string text)
    {
        var words = new List<string>();
        Json shown = null;
        // As HudSheet.Take keeps them, and MenuSheet.Below.
        var display = new PlayDisplay((o, more, fresh) =>
        {
            if (fresh) words.Clear();
            if (more.Length > 0) words.AddRange(more.Split('\u0001'));
            shown = Json.Object(("all", Told.Drawing(o, words)));
        }, (id, o, all, size) => shown = Json.Object(("all", Told.Drawing(o, all)), ("id", id), ("size", size)));
        long chance = 1;
        Clock.Random = () => (chance = chance * 16807 % 2147483647) / 2147483647.0;
        var asked = Json.Parse(text).Items;
        var (all, took) = (Json.List(), new List<double>());
        long made = 0;
        double strip = 0;
        foreach (var q in asked)
        {
            var a = q.Items;
            if (a[0].Text == "draw")
            {
                chance = 1;
                var from = GC.GetAllocatedBytesForCurrentThread();
                strip = display.Draw(a[1].Text);
                made += GC.GetAllocatedBytesForCurrentThread() - from;
                took.Add(display.Took);
                continue;
            }
            if (a[0].Text == "show") display.Show(a[1].IsTrue);
            else display.Hang((int)a[1].Number, a[2].Number);
            shown["strip"] = strip;
            all.Add(shown);
        }
        took.Sort();
        Console.WriteLine($"display: C# takes {took[took.Count / 2]:0.00} ms a picture (one in a hundred {took[took.Count * 99 / 100]:0.00}), and makes {made / took.Count / 1024} KB of memory each");
        return all.ToString();
    }
}
