using System;
using System.IO;

/// Runs one part of the C# front end on what check.mjs hands in: `Front <part> <file in> <file out>`. Part `saves` is `SavesPart.Run`.
static class Program
{
    static int Main(string[] a)
    {
        var part = Type.GetType(char.ToUpperInvariant(a[0][0]) + a[0].Substring(1) + "Part") ?? throw new ArgumentException($"no part called {a[0]}");
        var run = (Func<string, string>)Delegate.CreateDelegate(typeof(Func<string, string>), part, "Run");
        File.WriteAllText(a[2], run(File.ReadAllText(a[1])));
        return 0;
    }
}
