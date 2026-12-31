using System;
using System.IO;

/// Runs one part of the C# front end on what check.mjs hands in: `Front <part> <file in> <file out>`.
static class Program
{
    static int Main(string[] a)
    {
        var text = File.ReadAllText(a[1]);
        var said = a[0] switch
        {
            "js" => JsPart.Run(text),
            _ => throw new ArgumentException($"no part called {a[0]}"),
        };
        File.WriteAllText(a[2], said);
        return 0;
    }
}
