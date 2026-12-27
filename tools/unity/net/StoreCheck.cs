using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Threading;
using PaidLeave;

/// Is a whole save left whatever happens to it? Works the same on a Mac, Windows and Linux.
static class StoreCheck
{
    static int bad;
    static void Say(bool ok, string what)
    {
        if (!ok) bad++;
        Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {what}");
    }
    /// A save as big as a long career's, that shows by itself whether it is whole.
    static string Save(int n) => $"{n}:" + string.Concat(Enumerable.Repeat($"{n}é,", 30000));
    static int Which(string s)
    {
        if (s == null) return -1;
        var n = int.Parse(s[..s.IndexOf(':')]);
        return s == Save(n) ? n : -2;
    }

    public static int Run(string[] a)
    {
        if (a.Length > 1)
        {
            // The one whose plug gets pulled: saves over and over, and says what is safely on the disk.
            using var s = new Store(a[1]);
            for (var n = Math.Max(0, Which(s.Get("Save"))) + 1; ; n++)
            {
                s.Set("Save", Save(n));
                if (n % 3 == 0 && s.Flush()) Console.WriteLine(n);
            }
        }
        var at = Path.Combine(Path.GetTempPath(), "store-" + Guid.NewGuid());
        try
        {
            Plain(at + "a");
            Torn(at + "b");
            Pulled(at + "c");
        }
        finally
        {
            foreach (var x in "abc") if (Directory.Exists(at + x)) Directory.Delete(at + x, true);
        }
        Console.WriteLine($"{bad} wrong");
        return bad;
    }

    static void Plain(string at)
    {
        using (var s = new Store(at))
        {
            s.Set("ci-save-v3", "{\"name\":\"Zoë 🚓\"}\n");
            s.Set("Ab", "1");
            s.Set("aB", "2");
            s.Set("odd/\\:*? name", "3");
            s.Set("empty", "");
            s.Set("gone", "4");
            s.Set("gone", "5");
            s.Flush();
            s.Remove("gone");
            using var other = new Store(at);
            other.Set("Ab", "not mine");
            Say(!s.Shared && other.Shared && other.Get("aB") == "2", "a second copy of the game reads the saves");
        }
        using var t = new Store(at);
        Say(t.Get("ci-save-v3") == "{\"name\":\"Zoë 🚓\"}\n" && t.Get("Ab") == "1" && t.Get("aB") == "2" && t.Get("odd/\\:*? name") == "3"
            && t.Get("empty") == "" && t.Get("gone") == null && t.Count == 5, "all of it is there after a restart, and the second copy changed nothing");
        Say(t.Trouble == null, $"no trouble {t.Trouble}");
    }

    /// What a power cut can leave of a file: cut off, or as long as it was but zeros.
    static void Torn(string at)
    {
        using (var s = new Store(at))
        {
            s.Set("Save", Save(1));
            s.Flush();
            s.Set("Save", Save(2));
        }
        var f = Directory.GetFiles(at, "*.txt").Single();
        var whole = File.ReadAllBytes(f);
        var wrong = 0;
        for (var i = 0; i < 40; i++)
        {
            var part = whole[..(whole.Length * i / 40)];
            if (i % 2 == 1) Array.Resize(ref part, whole.Length);
            File.WriteAllBytes(f, part);
            using var s = new Store(at);
            if (Which(s.Get("Save")) != 1) wrong++;
        }
        Say(wrong == 0, $"a save that is cut off or full of zeros: the one before it opens ({wrong} of 40 wrong)");
        using (var s = new Store(at)) s.Set("Save", Save(3));
        File.Delete(f);
        using (var s = new Store(at)) Say(Which(s.Get("Save")) == 1, "a broken save never pushes out the good one before it");
    }

    static void Pulled(string at)
    {
        int wrong = 0, lost = 0, last = 0;
        var dice = new Random(5);
        const int Times = 40;
        for (var i = 0; i < Times; i++)
        {
            var p = Process.Start(new ProcessStartInfo("dotnet", $"\"{Assembly.GetExecutingAssembly().Location}\" store \"{at}\"") { RedirectStandardOutput = true });
            var safe = last;
            p.OutputDataReceived += (_, e) => { if (int.TryParse(e.Data, out var n)) Volatile.Write(ref safe, n); };
            p.BeginOutputReadLine();
            for (var w = 0; w < 500 && Volatile.Read(ref safe) == last; w++) Thread.Sleep(10);
            Thread.Sleep(dice.Next(60));
            p.Kill();
            p.WaitForExit();
            using var s = new Store(at);
            var got = Which(s.Get("Save"));
            if (got < 0) wrong++;
            else if (got < safe) lost++;
            last = Math.Max(got, last);
        }
        Say(wrong == 0 && lost == 0 && last > Times, $"plug pulled {Times} times in the middle of saving: {wrong} broken, {lost} went back, save number {last} at the end");
    }
}
