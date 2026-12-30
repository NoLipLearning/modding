using System.Text.Json;

namespace NativeSim;

public static class Comparison
{
    public static string? First(JsonElement a, JsonElement b, string path = "$")
    {
        if (a.ValueKind == b.ValueKind)
        {
            switch (a.ValueKind)
            {
                case JsonValueKind.Object:
                    var right = b.EnumerateObject();
                    foreach (var field in a.EnumerateObject())
                    {
                        if (!right.MoveNext()) return $"{path}.{field.Name} missing";
                        if (field.Name != right.Current.Name)
                            return $"{path}.{field.Name} got key {right.Current.Name}";
                        var diff = First(field.Value, right.Current.Value, path + "." + field.Name);
                        if (diff != null) return diff;
                    }
                    return right.MoveNext() ? $"{path}.{right.Current.Name} extra" : null;
                case JsonValueKind.Array:
                    int i = 0;
                    var items = b.EnumerateArray();
                    foreach (var item in a.EnumerateArray())
                    {
                        if (!items.MoveNext()) return $"{path}[{i}] missing";
                        var diff = First(item, items.Current, $"{path}[{i++}]");
                        if (diff != null) return diff;
                    }
                    return items.MoveNext() ? $"{path}[{i}] extra" : null;
                case JsonValueKind.Number:
                    if (BitConverter.DoubleToInt64Bits(a.GetDouble()) == BitConverter.DoubleToInt64Bits(b.GetDouble())) return null;
                    break;
                case JsonValueKind.String:
                    if (a.GetString() == b.GetString()) return null;
                    break;
                default: return null;
            }
        }
        return $"{path} expected {a.GetRawText()} got {b.GetRawText()}";
    }

    public static int Check(TextReader reference, TextReader candidate)
    {
        int tick = 0;
        while (true)
        {
            string? a = reference.ReadLine(), b = candidate.ReadLine();
            if (a == null && b == null && tick > 1) return tick - 1;
            if (a == null || b == null) throw new InvalidDataException($"tick {tick} missing frame");
            using var left = JsonDocument.Parse(a);
            using var right = JsonDocument.Parse(b);
            if (left.RootElement.GetProperty("tick").GetInt32() != tick)
                throw new InvalidDataException($"tick {tick} reference out of order");
            var diff = First(left.RootElement, right.RootElement);
            if (diff != null) throw new InvalidDataException($"tick {tick} {diff}");
            tick++;
        }
    }
}

public sealed class Probe(long seed)
{
    readonly Clock clock = new();
    public object Initial => new { seed, tick = clock.Tick, t = clock.Time };
    public object Step(double yaw)
    {
        clock.Advance();
        return new { seed, tick = clock.Tick, t = clock.Time, yaw };
    }
}
