using System;
using System.IO;
using System.Diagnostics;
using Microsoft.ClearScript.V8;
using PaidLeave;

using var engine = new V8ScriptEngine();
var source = File.ReadAllText(args[0]);
engine.Execute("game.js", source);
engine.Execute("const grid = new water.WaterGrid({n:64}); grid.add(0,0,1000); function step(){for(let i=0;i<5;i++)grid.update(1/30)}");
var run = new BusyProfile(engine, args[1], true);
if (run.Frame(-1, 0, null)) throw new Exception("menu");
double elapsed = 0;
for (int i = 0; i <= 600; i++)
{
    var clock = Stopwatch.StartNew();
    engine.Invoke("step");
    elapsed += clock.Elapsed.TotalMilliseconds;
    if (run.Frame(i, elapsed, () => Process.GetCurrentProcess().WorkingSet64) != (i == 600)) throw new Exception("duration");
}
var folder = run.Save(() => source);
if (File.ReadAllLines(Path.Combine(folder, "frames.csv")).Length != 601) throw new Exception("frames");
var early = new BusyProfile(engine, args[1], false);
early.Frame(100, 0, null);
early.Frame(101, elapsed, () => Process.GetCurrentProcess().WorkingSet64);
if (!early.Frame(0, 2, null) || early.Save(() => source) == null) throw new Exception("reset");
Console.WriteLine(folder);
