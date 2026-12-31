using NativeSim;
using System.Text.Json;
static class Cast
{
    public static void Emit(string dir, uint seed)
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(dir, "cast.json")));
        var rows = doc.RootElement.EnumerateArray().Select(p =>
        {
            string? Field(string key) => p.TryGetProperty(key, out var v) ? v.GetString() : null;
            var brain = new Brain(seed, Field("id")!, Field("temper"), Field("persona"), Field("behavior"));
            return new { traits = brain.Traits, rng = brain.State };
        }).ToArray();
        File.WriteAllText(Path.Combine(dir, "native-cast.json"), JsonSerializer.Serialize(rows));
    }
}
