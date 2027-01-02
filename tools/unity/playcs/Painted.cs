using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave;

/// Paints the display of a call as the game does beside it (Hud/HudSheet.cs, Hud/Painter.cs), at 1920x1080: how long a picture of it takes,
/// and how much new memory. In Unity everything waits while memory is swept, so a painter that wastes it slows the whole call down.
static class Painted
{
    /// KB of new memory a picture may take: of the display, and of the game itself. Jan 2: 26 to 28, and about 550 to 800. A line for timing that was
    /// left in the painter made 272, and Eric's gas pump call fell from 71 pictures a second to 27.
    public const double Most = 60, Play = 1100;

    /// The display's pictures of a call, as Play hands them over.
    public static readonly List<(double[] orders, string words, bool fresh)> All = new();

    /// Where the call that is measured begins: its words may be ones an earlier call brought along.
    public static int From;

    /// `far`: how many dots, of all that were looked at, differ from the same pictures painted from nothing.
    public static (double kb, int far) Measure()
    {
        using var sheet = new HudSheet(1.5f);
        var (times, began, bytes, busy) = (new List<double>(), 0, 0L, TimeSpan.Zero);
        var (k, far, looked, book) = (0, 0, 0, new List<string>());
        foreach (var (o, w, fresh) in All)
        {
            if (fresh) book.Clear();
            if (w.Length > 0) book.AddRange(w.Split('\u0001'));
            if (k++ < From) { sheet.Take(o, w, fresh); continue; }
            // (The first ones make the letters.)
            if (sheet.Painted == 30 && began == 0) (began, bytes, busy) = (sheet.Painted, GC.GetTotalAllocatedBytes(true), Process.GetCurrentProcess().TotalProcessorTime);
            var n = sheet.Painted;
            sheet.Take(o, w, fresh);
            var on = sheet.Turn(true);
            if (began > 0 && sheet.Painted > n) times.Add(sheet.Took);
            if (on == null || k % 100 != 0) continue;
            var (had, spent) = (GC.GetTotalAllocatedBytes(true), Process.GetCurrentProcess().TotalProcessorTime);
            using var plain = new Painter(1.5f, true);
            Painter.Plain = true;
            plain.Run(o, book.ToArray());
            Painter.Plain = false;
            var (a, b) = (on.Read(), plain.Read());
            for (var i = 0; i < a.Length; i++) if (Math.Abs(a[i] - b[i]) > 8) far++;
            looked++;
            bytes += GC.GetTotalAllocatedBytes(true) - had;
            busy += Process.GetCurrentProcess().TotalProcessorTime - spent;
        }
        var many = Math.Max(1, times.Count);
        var kb = (GC.GetTotalAllocatedBytes(true) - bytes) / 1024.0 / many;
        var cpu = (Process.GetCurrentProcess().TotalProcessorTime - busy).TotalMilliseconds / many;
        times.Sort();
        Console.WriteLine($"     painting the display: {sheet.Painted} of {All.Count - From} pictures, {All.Skip(From).Sum(a => a.orders.Length) / Math.Max(1, All.Count - From)} numbers each; {times.Average():0.0} ms, half within {times[times.Count / 2]:0.0}, longest {times[^1]:0}; all processors together {cpu:0.0} ms; {kb:0} KB of new memory; {looked} looked at, {far} dots off");
        From = All.Count;
        return (kb, far);
    }
}
