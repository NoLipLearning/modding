using System;
using System.IO;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using PaidLeave;
using PaidLeave.Models;

/// Runs what compare.mjs bundled, with the real `hosts.vehicles` beside it.
static class Program
{
    static int Main(string[] args)
    {
        var clock = System.Diagnostics.Stopwatch.StartNew();
        foreach (var name in Vehicles.Names()) Vehicles.Make(name, out _);
        var first = clock.Elapsed.TotalMilliseconds;
        clock.Restart();
        foreach (var name in Vehicles.Names()) Vehicles.Make(name, out _);
        Console.WriteLine($"all vehicles made in {first:0} ms, a second time in {clock.Elapsed.TotalMilliseconds:0} ms");

        using var js = new V8ScriptEngine();
        js.Execute("globalThis.hosts = {}; globalThis.console = { log() {}, warn() {}, error() {}, info() {} };"
            // A canvas that takes everything and paints nothing: pictures are not compared here, only which one goes where.
            + "const any = new Proxy(function () {}, { get: (_, k) => k === Symbol.toPrimitive ? () => 0 : any, apply: () => any, set: () => true });"
            + "globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: () => any }), createElementNS: () => ({ style: {}, addEventListener() {} }) };");
        var hosts = (ScriptObject)js.Global.GetProperty("hosts");
        hosts.SetProperty("vehicles", new VehicleHost());
        hosts.SetProperty("Names", new Func<string>(() => string.Join("\n", Vehicles.Names())));
        js.Execute(File.ReadAllText(args[0]));
        var said = (string)js.Evaluate("said");
        Console.WriteLine(said);
        return said.EndsWith("All the same.") ? 0 : 1;
    }
}
