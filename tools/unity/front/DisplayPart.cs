using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The whole display from one text a picture (parts/display.mjs), read back from what the painter is handed.
static class DisplayPart
{
    public static string Run(string text)
    {
        var (words, orders) = (new List<string>(), Array.Empty<double>());
        // As HudSheet.Take keeps them.
        var display = new Display((o, more, fresh) =>
        {
            if (fresh) words.Clear();
            if (more.Length > 0) words.AddRange(more.Split('\u0001'));
            orders = o;
        });
        long chance = 1;
        Clock.Random = () => (chance = chance * 16807 % 2147483647) / 2147483647.0;
        var asked = Json.Parse(text).Items;
        var (all, took) = (Json.List(), new List<double>());
        long made = 0;
        foreach (var q in asked)
        {
            chance = 1;
            var from = GC.GetAllocatedBytesForCurrentThread();
            var strip = display.Draw(q.Items[0].Text, q.Items[1].IsTrue);
            made += GC.GetAllocatedBytesForCurrentThread() - from;
            took.Add(display.Took);
            all.Add(Json.Object(("all", Told.Drawing(orders, words)), ("strip", strip)));
        }
        took.Sort();
        Console.WriteLine($"display: C# takes {took[took.Count / 2]:0.00} ms a picture (one in a hundred {took[took.Count * 99 / 100]:0.00}), and makes {made / asked.Count / 1024} KB of memory each");
        return all.ToString();
    }
}
