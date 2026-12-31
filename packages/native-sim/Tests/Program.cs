using NativeSim;
using System.Text.Json;

if (args[0] == "vectors") { Vectors.Check(args[1]); FoundationTests.Check(args[1]); return; }
if (args[0] == "spatial") { Spatial.Check(args[1]); return; }
if (args[0] is "brains" or "bench") { Brains.Check(args[1], args[0] == "bench"); return; }
var dir = args[0];
if (args.Length > 1 && args[1] != "report")
{
    using var tape = JsonDocument.Parse(File.ReadAllText(Path.Combine(dir, "inputs.json")));
    Cast.Emit(dir, unchecked((uint)tape.RootElement.GetProperty("seed").GetInt64()));
    var probe = new Probe(tape.RootElement.GetProperty("seed").GetInt64());
    var frames = new List<object> { probe.Initial };
    foreach (var input in tape.RootElement.GetProperty("inputs").EnumerateArray())
        frames.Add(probe.Step(input.GetProperty("yaw").GetDouble()));
    File.WriteAllText(Path.Combine(dir, "native.json"), JsonSerializer.Serialize(frames));
    if (args[1] == "emit-profile")
        Console.WriteLine(System.Diagnostics.Process.GetCurrentProcess().PeakWorkingSet64);
    return;
}

const string sample = """
{"tick":0,"state":{},"hash":"a"}
{"tick":1,"state":{"v":[1,2]},"hash":"b"}
""";
void Reject(string altered, string message)
{
    try { Comparison.Check(new StringReader(sample), new StringReader(altered)); }
    catch (InvalidDataException e) when (e.Message.Contains(message)) { return; }
    throw new Exception("Expected " + message);
}
Reject(sample.Replace("2]", "3]"), "tick 1 $.state.v[1]");
Reject(sample.Replace("\"b\"", "\"c\""), "tick 1 $.hash");
Reject(sample.Split('\n')[0], "tick 1 missing");
using var reference = File.OpenText(Path.Combine(dir, "reference.ndjson"));
using var candidate = File.OpenText(Path.Combine(dir, "candidate.ndjson"));
int count;
try
{
    count = Comparison.Check(reference, candidate);
}
catch (InvalidDataException e) when (args.Length == 2 && args[1] == "report")
{
    Console.WriteLine(e.Message);
    Environment.ExitCode = 1;
    return;
}
if (count + 1 != JsonDocument.Parse(File.ReadAllText(Path.Combine(dir, "native.json"))).RootElement.GetArrayLength())
    throw new Exception("Incomplete input coverage");
Console.WriteLine($"{count} hybrid ticks, including full state and hashes. Native seed, clock, direct yaw and initial cast traits/RNG.");
