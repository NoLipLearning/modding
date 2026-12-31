// Moves the mouths of the lines check.mjs wrote down and compares, then tries PaidLeave.Core.Jobs. See check.mjs.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using PaidLeave.Core;

static class Program
{
    static int wrong;
    static void Say(string name, string fault, string more = "")
    {
        if (fault != null) wrong++;
        Console.WriteLine($"{name}: {(fault == null ? "the same" : "DIFFERENT, " + fault)}{more}");
    }

    static bool Till(Func<bool> so)
    {
        var since = Stopwatch.StartNew();
        while (!so()) { if (since.ElapsedMilliseconds > 10000) return false; Thread.Sleep(1); }
        return true;
    }

    /// Every number written the same way. Js.Str rounds the 17th digit up where a browser, exactly between two, takes the even one:
    /// another letter, but the very same number when it is read.
    static string Plain(string s) => s == null ? "" : Regex.Replace(s, @"-?\d[\d.e+-]*", m => double.Parse(m.Value).ToString("R"));

    static string First(string old, string now)
    {
        (old, now) = (Plain(old), Plain(now));
        if (old == now) return null;
        var i = 0;
        while (i < old.Length && i < now.Length && old[i] == now[i]) i++;
        // The last name before it says which row it is in.
        var row = old.LastIndexOf("\":", Math.Min(i, old.Length - 1), StringComparison.Ordinal);
        var name = row < 0 ? "?" : old.Substring(old.LastIndexOf('"', row - 1) + 1, row - old.LastIndexOf('"', row - 1) - 1);
        string Near(string s) => s.Substring(Math.Max(0, i - 25), Math.Min(s.Length - Math.Max(0, i - 25), 60));
        return $"first in `{name}`, letter {i}\n  old ...{Near(old)}\n  now ...{Near(now)}";
    }

    static void Lips(string from, string audio)
    {
        var faults = new List<string>();
        using var lips = new LipJobs(File.ReadAllText(audio + "/lipModel.json"), File.ReadAllText(audio + "/lipWords.json"), faults.Add);
        using var told = JsonDocument.Parse(File.ReadAllText(from + "/lines.json"));
        var id = 0;
        foreach (var line in told.RootElement.EnumerateArray())
        {
            var file = $"{from}/{id}.pcm";
            var pcm = File.Exists(file) ? MemoryMarshal.Cast<byte, float>(File.ReadAllBytes(file)).ToArray() : null;
            var since = Stopwatch.StartNew();
            lips.Ask(id, line.GetProperty("job").GetString(), pcm, line.GetProperty("hz").GetDouble());
            var got = -1;
            string track = null;
            Till(() => faults.Count > 0 || lips.Done(out got, out track));
            var fault = faults.Count > 0 ? faults[0] : got != id ? "no answer" : First(File.ReadAllText($"{from}/{id}.txt"), track);
            Say(line.GetProperty("name").GetString(), fault, $" ({track?.Length} letters, {line.GetProperty("ms").GetDouble():0} ms before, {since.Elapsed.TotalMilliseconds:0} ms now)");
            id++;
        }
    }

    static void Check(string name, bool good) { if (!good) wrong++; Console.WriteLine($"jobs, {name}: {(good ? "good" : "WRONG")}"); }

    static void Work()
    {
        var log = new List<string>();
        using (var jobs = new Jobs("Check"))
        {
            var me = Thread.CurrentThread.ManagedThreadId;
            var beside = 0;
            for (var k = 0; k < 3; k++)
            {
                var name = "abc"[k];
                jobs.Ask<int>("parts", (job, give) => { beside = Thread.CurrentThread.ManagedThreadId; for (var i = 0; i < 3; i++) give(i); }, i => log.Add($"{name}{i}" + (Thread.CurrentThread.ManagedThreadId == me ? "" : "?")));
            }
            var most = 0;
            Till(() => { var had = log.Count; jobs.Deliver(); most = Math.Max(most, log.Count - had); return jobs.Working == 0; });
            Check("order", string.Join(" ", log) == "a0 a1 a2 b0 b1 b2 c0 c1 c2" && beside != me && jobs.Made == 9);
            Check("one a picture", most == 1);

            // One that is stopped while it works and while parts of it are ready: nothing of it comes, it ends early, the next is not held up.
            log.Clear();
            var ready = new ManualResetEventSlim();
            var (ended, late) = (false, false);
            var long_ = jobs.Ask<int>("long", (job, give) => { give(1); ready.Set(); try { while (true) { Thread.Sleep(1); give(2); } } finally { ended = true; } }, i => log.Add("long"));
            var never = jobs.Ask<int>("never", (job, give) => late = true, i => log.Add("never"));
            jobs.Ask<int>("next", (job, give) => give(1), i => log.Add("next"));
            ready.Wait();
            long_.Stop();
            never.Stop();
            Check("stop", Till(() => { jobs.Deliver(); return jobs.Working == 0; }) && string.Join(" ", log) == "next" && ended && !late && jobs.Fault == "");

            log.Clear();
            jobs.Ask<int>("broken", (job, give) => { give(1); throw new Exception("no more clay"); }, i => log.Add("part"), log.Add);
            jobs.Ask<int>("next", (job, give) => give(1), i => log.Add("next"));
            Check("fault", Till(() => { jobs.Deliver(); return jobs.Working == 0; }) && string.Join(" / ", log) == "part / broken: no more clay / next" && jobs.Fault == "broken: no more clay");
        }

        log.Clear();
        using (var jobs = new Jobs("Check", 3))
        {
            for (var k = 0; k < 6; k++) { var name = "abcdef"[k]; jobs.Ask<int>("parts", (job, give) => { for (var i = 0; i < 50; i++) { give(i); if (i % 10 == 0) Thread.Sleep(1); } }, i => log.Add($"{name}{i}")); }
            Till(() => { jobs.DeliverAll(); return jobs.Working == 0; });
            Check("order with three threads", log.Count == 300 && "abcdef".All(c => log.Where(x => x[0] == c).SequenceEqual(Enumerable.Range(0, 50).Select(i => $"{c}{i}"))));
        }

        var last = new Jobs("Check");
        var begun = new ManualResetEventSlim();
        log.Clear();
        last.Ask<int>("looks", (job, give) => { give(1); begun.Set(); while (!job.Stopped) Thread.Sleep(1); }, i => log.Add("after the end"));
        last.Ask<int>("waits", (job, give) => give(1), i => log.Add("after the end"));
        begun.Wait();
        var since = Stopwatch.StartNew();
        last.Dispose();
        var looked = since.ElapsedMilliseconds;
        last.DeliverAll();
        last.Ask<int>("too late", (job, give) => give(1), i => log.Add("after the end"));
        last.DeliverAll();
        var stuck = new Jobs("Check");
        begun.Reset();
        stuck.Ask<int>("does not look", (job, give) => { begun.Set(); Thread.Sleep(3000); }, null);
        begun.Wait();
        since.Restart();
        stuck.Dispose();
        Check($"dispose ({looked} ms, and {since.ElapsedMilliseconds} ms for work that does not look)", looked < 200 && since.ElapsedMilliseconds < 900 && log.Count == 0);
    }

    static int Main(string[] a)
    {
        Lips(a[0], a[1]);
        Work();
        return wrong == 0 ? 0 : 1;
    }
}
