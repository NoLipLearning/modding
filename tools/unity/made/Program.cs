// Writes down what MadeSounds.cs is made of, and what comes out, for check.mjs to hold against the browser.
using System;
using System.IO;
using System.Linq;
using PaidLeave.Made;

var at = args[0];
string Written(string name, Func<double> dice) => "[" + string.Join(",", MadeSounds.Parts(name, dice).Select(p => p.kind switch
{
    "tone" => $"[\"tone\",{p.f0:R},{p.dur:R},{p.vol:R},\"{p.wave.ToString().ToLower()}\",{p.f1:R},{p.delay:R}]",
    "hit" => $"[\"hit\",{p.dur:R},{p.f0:R},{p.f1:R},{p.vol:R},\"{p.pass.ToString().ToLower()}pass\",{p.q:R},{p.delay:R}]",
    _ => $"[\"swell\",{p.f0:R},\"{p.pass.ToString().ToLower()}pass\",{p.q:R},{p.vol:R}]",
})) + "]";
// First with the dice stuck at one half, then the six throws that are played.
File.WriteAllText(Path.Combine(at, "parts.json"), "{" + string.Join(",", MadeSounds.Names.Select(name =>
    $"\"{name}\":[{Written(name, () => 0.5)},{string.Join(",", Enumerable.Range(1, 6).Select(seed => Written(name, new Random(seed).NextDouble)))}]")) + "}");

void Save(string name, float[] data, float loud)
{
    var bytes = new byte[data.Length * 4];
    Buffer.BlockCopy(data.Select(x => x * loud).ToArray(), 0, bytes, 0, bytes.Length);
    File.WriteAllBytes(Path.Combine(at, name.Replace(':', '_') + ".f32"), bytes);
    if (data.Any(x => float.IsNaN(x) || Math.Abs(x) > 1)) throw new Exception(name + " is out of bounds");
}
var clock = System.Diagnostics.Stopwatch.StartNew();
var slowest = (0L, "");
foreach (var name in MadeSounds.Names)
    for (var seed = 1; seed <= 6; seed++)
    {
        var from = clock.ElapsedMilliseconds;
        var data = MadeSounds.Make(name, out var loud, seed);
        if (clock.ElapsedMilliseconds - from is var took && took > slowest.Item1) slowest = (took, name);
        Save($"{name}.{seed}", data, loud);
    }
foreach (var name in MadeSounds.Loops) Save(name, MadeSounds.Loop(name, out var loud), loud);
Save("trafficHorn", MadeSounds.MakeTrafficHorn(false, 1, out var a), a);
Save("trafficHornRage", MadeSounds.MakeTrafficHorn(true, 1, out var b), b);
Save("props", MadeSounds.MakeProps(0.5, 1, true, out var c), c);
Console.WriteLine($"{MadeSounds.Names.Count()} sounds; the slowest one, {slowest.Item2}, took {slowest.Item1} ms");
