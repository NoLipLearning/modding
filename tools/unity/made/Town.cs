// Plays TownSounds.cs for town.mjs, with the browser's own throws of the dice and the same walk.
using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using PaidLeave.Made;

var at = args[0];
var asked = JsonDocument.Parse(File.ReadAllText(Path.Combine(at, "town.json"))).RootElement;
var throws = asked.GetProperty("dice").EnumerateArray().Select(x => x.GetDouble()).ToArray();
var every = asked.GetProperty("every").GetInt32();
string[] Kinds(JsonElement e) => e.EnumerateArray().Select(k => k.GetString()).ToArray();
foreach (var run in asked.GetProperty("runs").EnumerateArray())
{
    var zones = run.GetProperty("zones").EnumerateArray().Select(z => new TownSounds.Zone
    {
        x = z.GetProperty("at").GetProperty("x").GetDouble(),
        z = z.GetProperty("at").GetProperty("z").GetDouble(),
        r = z.GetProperty("r").GetDouble(),
        day = Kinds(z.GetProperty("day")),
        night = Kinds(z.GetProperty("night")),
    }).ToArray();
    var thrown = 0;
    var town = new TownSounds(zones, () => throws[thrown++ % throws.Length]);
    var walk = run.GetProperty("walk").EnumerateArray().ToArray();
    var o = new float[walk.Length * every];
    // Pieces of an odd length on purpose: Unity asks for whatever it likes.
    var clock = System.Diagnostics.Stopwatch.StartNew();
    for (var i = 0; i < walk.Length; i++)
    {
        var w = walk[i];
        town.Update(every / 48000.0, w[0].GetDouble(), w[1].GetDouble(), w[2].GetInt32() == 1, w[3].GetInt32() == 1);
        for (var from = 0; from < every;)
        {
            var piece = new float[Math.Min(371, every - from) * 2];
            town.Fill(piece, 2);
            for (var k = 0; k < piece.Length; k += 2) o[i * every + from++] = piece[k];
        }
    }
    var name = run.GetProperty("name").GetString();
    if (name == "walk") Console.WriteLine($"C#: the walk through town takes {clock.ElapsedMilliseconds / (o.Length / 48000.0):F1} ms for each second of sound");
    if (o.Any(x => float.IsNaN(x) || Math.Abs(x) > 1)) throw new Exception(name + " is out of bounds");
    var bytes = new byte[o.Length * 4];
    Buffer.BlockCopy(o, 0, bytes, 0, bytes.Length);
    File.WriteAllBytes(Path.Combine(at, $"town_{name}.f32"), bytes);
}
