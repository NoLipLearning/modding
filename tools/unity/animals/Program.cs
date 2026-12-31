using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using PaidLeave;

/// See compare.mjs. Two of Unity's JavaScript engines play the same dog and raccoons: one works them out itself, one asks the C#.
public static class Program
{
    /// Hands everything on and counts.
    public sealed class Counted
    {
        readonly AnimalMotion animals = new AnimalMotion();
        public int calls;
        public void Run(int op, object values, int input, int output)
        {
            calls++;
            animals.Run(op, values, input, output);
        }
    }
    public sealed class Page
    {
        readonly string models;
        public Page(string models) => this.models = models;
        public void Log(string s) => Console.WriteLine("   says: " + s);
        public object Bytes(string name) => File.Exists($"{models}/{name}") ? new Size { length = (int)new FileInfo($"{models}/{name}").Length } : null;
        public void Fill(string name, ITypedArray<byte> to) => to.Write(File.ReadAllBytes($"{models}/{name}"), 0, to.Length, 0);
    }
    public sealed class Size { public int length; }

    static V8ScriptEngine Start(string page, string models, Counted animals)
    {
        var js = new V8ScriptEngine();
        js.AddHostObject("host", new Page(models));
        js.Execute("globalThis.hosts = {}");
        if (animals != null) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("animals", animals);
        var w = Stopwatch.StartNew();
        js.AddHostObject("now", new Func<double>(() => w.Elapsed.TotalMilliseconds));
        js.Execute("page.js", File.ReadAllText(page));
        return js;
    }

    public static int Main(string[] a)
    {
        var counted = new Counted();
        using var old = Start(a[0], a[1], null);
        using var cs = Start(a[0], a[1], counted);
        var most = new Dictionary<string, (double far, string where)>();
        var counts = new Dictionary<string, long>();
        var bad = 0;
        foreach (var play in ((string)old.Script.plays()).Split('|').Where(p => a.Length < 3 || p.Contains(a[2])))
        {
            foreach (var js in new[] { old, cs }) js.Script.begin(play);
            counted.calls = 0;
            foreach (var js in new[] { old, cs }) js.Script.end();
            double[] Spent(V8ScriptEngine js) => ((string)js.Script.spent()).Split('|').Select(double.Parse).ToArray();
            double[] s = Spent(old), n = Spent(cs);
            Console.WriteLine($"{play}: {s[0]} pictures, {counted.calls / Math.Max(1, s[0]):0.000} calls into C# each; {s[1] / Math.Max(1, s[0]):0.000} ms in TypeScript, {n[1] / Math.Max(1, s[0]):0.000} with C#");
            if ((string)old.Script.names() != (string)cs.Script.names()) { Console.WriteLine("   DIFFERENT lists"); bad++; }
            foreach (var name in ((string)old.Script.names()).Split('|'))
            {
                var (p, q) = (((ITypedArray<double>)old.Script.list(name)).ToArray(), ((ITypedArray<double>)cs.Script.list(name)).ToArray());
                if (name.StartsWith("ms")) { Console.WriteLine($"   {name}: {p[0]:0} in TypeScript, {q[0]:0} in C#"); continue; }
                if (p.Length != q.Length) { Console.WriteLine($"   DIFFERENT: {name}: {p.Length} numbers, {q.Length} in C#"); bad++; }
                var (far, first) = (0.0, -1);
                for (var i = 0; i < Math.Min(p.Length, q.Length); i++)
                {
                    var d = double.IsNaN(p[i]) && double.IsNaN(q[i]) ? 0 : Math.Abs(p[i] - q[i]);
                    if (double.IsNaN(d)) d = double.PositiveInfinity;
                    if (d > 1e-6 && first < 0) first = i;
                    far = Math.Max(far, d);
                }
                if (first >= 0) { Console.WriteLine($"   DIFFERENT: {name}: {far:0.0e+0}, first at {first} of {p.Length}: {p[first]} and {q[first]}"); bad++; }
                counts[name] = counts.GetValueOrDefault(name) + p.Length;
                if (!most.TryGetValue(name, out var was) || far > was.far) most[name] = (far, play);
            }
        }
        Console.WriteLine("The furthest apart:");
        foreach (var (name, (far, where)) in most) Console.WriteLine($"   {name}: {far:0.0e+0} ({where}, {counts[name]} numbers)");
        Console.WriteLine(bad == 0 ? "ALL THE SAME" : $"{bad} DIFFERENT");
        return bad == 0 ? 0 : 1;
    }
}
