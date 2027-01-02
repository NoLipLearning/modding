using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using PaidLeave;

/// See compare.mjs.
public static class Program
{
    static readonly Stopwatch watch = Stopwatch.StartNew();

    static V8ScriptEngine Engine(string code, bool sharp, out Side side)
    {
        side = null;
        var js = new V8ScriptEngine();
        js.Global.SetProperty("now", new Func<double>(() => watch.Elapsed.TotalMilliseconds));
        // The game's own clock only ever jumps: a part of the clothes waits its turn for 30 ms, however fast the machine is.
        js.Execute("let pretended = 0; globalThis.performance = { now: () => pretended += 40 }; globalThis.console ??= { warn() {}, log() {}, error() {} }; globalThis.hosts = {}");
        if (sharp)
        {
            // The second engine has no work here: its script stays empty.
            side = new Side("");
            var hosts = (ScriptObject)js.Global.GetProperty("hosts");
            hosts.SetProperty("side", side);
            hosts.SetProperty("sculpt", new SculptHost(side));
        }
        js.Execute("both.js", code);
        return js;
    }

    static double[] Read(object list) => list switch
    {
        ITypedArray<float> f => Array.ConvertAll(f.ToArray(), x => (double)x),
        ITypedArray<byte> b => Array.ConvertAll(b.ToArray(), x => (double)x),
        ITypedArray<uint> u => Array.ConvertAll(u.ToArray(), x => (double)x),
        ITypedArray<double> d => d.ToArray(),
        _ => throw new Exception("what is " + list),
    };

    sealed class Tally { public double most; public long numbers, unlike; public string where = ""; }
    static readonly SortedDictionary<string, Tally> tallies = new();
    static readonly HashSet<string> exact = new() { "index", "keys", "grid", "skinIndex" };
    static readonly Dictionary<string, double> allowed = new()
    {
        ["position"] = 1e-5, ["distance"] = 1e-5, ["ball"] = 1e-5, ["normal"] = 1e-4, ["ray"] = 1e-4, ["skinWeight"] = 1e-4, ["pdMask"] = 1e-4,
        ["color"] = 1.0 / 255, ["colours"] = 1.0 / 255, ["pdEdge"] = 1.0 / 255, ["pdCloth4"] = 1, ["picture"] = 1, ["down"] = 1, ["recoloured"] = 1,
    };
    static int bad, shown;
    static void Compare(string title, ScriptObject ts, ScriptObject cs, int n)
    {
        for (int i = 0; i < n; i++)
        {
            var (name, other) = ((string)ts.InvokeMethod("name", i), (string)cs.InvokeMethod("name", i));
            var (a, b) = (Read(ts.InvokeMethod("list", i)), Read(cs.InvokeMethod("list", i)));
            var kind = name.Contains(" picture") ? "picture" : name[(name.LastIndexOf(' ') + 1)..];
            if (name != other || a.Length != b.Length)
            {
                if (bad++ < 20) Console.WriteLine($"BAD  {title}: {name} has {a.Length}, {other} has {b.Length}");
                continue;
            }
            if (!tallies.TryGetValue(kind, out var t)) tallies[kind] = t = new Tally();
            t.numbers += a.Length;
            double limit = exact.Contains(kind) ? 0 : allowed.TryGetValue(kind, out var l) ? l : 0, most = 0;
            for (int k = 0; k < a.Length; k++)
            {
                if (a[k] == b[k]) continue;
                if (Environment.GetEnvironmentVariable("SHOW") == kind && shown++ < 12) Console.WriteLine($"{title}: {name}[{k}] {a[k]:R} / {b[k]:R}");
                double far = Math.Abs(a[k] - b[k]);
                if (!(far >= 0)) far = double.PositiveInfinity;
                t.unlike++;
                most = Math.Max(most, far);
                if (far > t.most) (t.most, t.where) = (far, $"{title}: {name}[{k}] {a[k]:R} / {b[k]:R}");
            }
            if (most > limit && bad++ < 20) Console.WriteLine($"BAD  {title}: {name} is {most:g3} off");
        }
    }

    public static int Main(string[] args)
    {
        // The old game's officers have thinner arms.
        PaidLeave.Sculpting.Anatomy.OfficerArms = PaidLeave.Sculpting.Anatomy.OwnArms = 1;
        var code = File.ReadAllText(args[0]);
        using var one = Engine(code, false, out _);
        using var two = Engine(code, true, out var side);
        var (ts, cs) = ((ScriptObject)one.Global.GetProperty("both"), (ScriptObject)two.Global.GetProperty("both"));
        // First what is made ahead: afterwards all of it is there already.
        ts.InvokeMethod("hire");
        cs.InvokeMethod("hire");
        while (!(bool)cs.InvokeMethod("deliver"))
        {
            if (side.Fault != "") throw new Exception(side.Fault);
            if (watch.Elapsed.TotalSeconds > 120) throw new Exception("nothing comes from the side");
            Thread.Sleep(1);
        }
        int came = (int)cs.InvokeMethod("delivered");
        if ((int)ts.InvokeMethod("delivered") != came) { bad++; Console.WriteLine("BAD  another number of parts was made ahead"); }
        Compare("ahead", ts, cs, came);
        int count = (int)ts.GetProperty("count");
        var times = new List<(string group, double ts, double cs)>();
        for (int i = 0; i < count; i++)
        {
            var title = (string)ts.InvokeMethod("title", i);
            int n = (int)ts.InvokeMethod("run", i), m = (int)cs.InvokeMethod("run", i);
            times.Add(((string)ts.InvokeMethod("group", i), Convert.ToDouble(ts.InvokeMethod("took")), Convert.ToDouble(cs.InvokeMethod("took"))));
            if (n != m) { bad++; Console.WriteLine($"BAD  {title}: {n} lists in TypeScript, {m} in C#"); continue; }
            Compare(title, ts, cs, n);
        }
        side.Dispose();
        var (slow, quick) = (Read(ts.InvokeMethod("dug")), Read(cs.InvokeMethod("dug")));
        Console.WriteLine($"{"what",-12} {"numbers",12} {"not the same",13} {"most",10}  where");
        foreach (var (kind, t) in tallies) Console.WriteLine($"{kind,-12} {t.numbers,12} {t.unlike,13} {t.most,10:g3}  {t.where}");
        Console.WriteLine($"{"time (ms)",-16} {"TypeScript",10} {"C#",10}   longest one");
        foreach (var g in times.GroupBy(t => t.group))
            Console.WriteLine($"{g.Key,-16} {g.Sum(t => t.ts),10:0} {g.Sum(t => t.cs),10:0}   {g.Max(t => t.ts):0} / {g.Max(t => t.cs):0}");
        Console.WriteLine($"one hole (ms), {slow.Length} dug: average {slow.Average():0.00} / {quick.Average():0.00}, middle {slow[slow.Length / 2]:0.00} / {quick[quick.Length / 2]:0.00}, "
            + $"99 in 100 under {slow[slow.Length * 99 / 100]:0.0} / {quick[quick.Length * 99 / 100]:0.0}, longest {slow[^1]:0.0} / {quick[^1]:0.0}");
        Console.WriteLine(bad == 0 ? "ALL THE SAME" : $"{bad} BAD");
        return bad == 0 ? 0 : 1;
    }
}
