using System.Text.Json;
using NativeSim;

static class Spatial
{
    public static readonly JsonSerializerOptions options = new(JsonSerializerDefaults.Web) { Converters = { new VectorJson() } };
    public static T Read<T>(JsonElement e, string k) => e.GetProperty(k).Deserialize<T>(options)!;
    public static void Require(JsonElement expected, object? actual, string path)
    {
        var diff = Comparison.First(expected, JsonSerializer.SerializeToElement(actual, options), path);
        if (diff != null) throw new Exception(diff);
    }
    public static void Check(string file)
    {
        using var doc = JsonDocument.Parse(File.ReadAllBytes(file));
        var root = doc.RootElement;
        var bounds = Read<Bounds>(root, "bounds");
        var solids = Read<Bounds[]>(root, "solids");
        var nav = new Navigation(bounds, solids);
        var grid = new ColliderGrid(Read<Box[]>(root, "colliders"));
        var doors = root.GetProperty("panels").EnumerateArray().Select(d => new WalkDoor(new Panel(Read<Vec3>(d, "a"), Read<Vec3>(d, "b")), Read<bool>(d, "gate"), false, false)).ToArray();
        var sight = new Sight(grid, doors.Select(d => d.Visible).OfType<Panel>().ToArray());
        var walk = new Walk(bounds, solids) { Doors = doors };
        int index = 0;
        foreach (var q in root.GetProperty("queries").EnumerateArray())
        {
            var a = Read<Vec3>(q, "a"); var b = Read<Vec3>(q, "b");
            void Test(string key, object? value) => Require(q.GetProperty(key), value, $"query {index}.{key}");
            var path = nav.FindPath(a, b);
            Test("path", path); Test("clear", nav.ClearSpot(a)); Test("free", nav.Walkable(a, b));
            Test("indices", grid.NearRay(a, (b - a).Normalize(), 100));
            Test("wall", sight.WallBetween(a, b)); Test("line", sight.Line(a, b));
            var pos = a;
            var (yaw, arrived) = walk.Step(ref pos, path ?? [], 1.5, .3);
            Test("pos", pos); Test("step", new { yaw, arrived });
            index++;
        }
        int count = 0;
        foreach (var sample in root.GetProperty("crowds").EnumerateArray())
        {
            var people = Enumerable.Range(0, 15).Select(i => new Walker { Pos = new(i * 1.9, 0, 1) }).ToArray();
            uint seed = Read<uint>(sample, "seed");
            var crowd = new Crowd(people, solids, walk, seed);
            int tick = 0;
            foreach (var frame in sample.GetProperty("frames").EnumerateArray())
            {
                if (tick == 0 || tick == 90) crowd.Hear(default, "shot", 30);
                var rows = people.Select(p =>
                {
                    var active = crowd.Step(p);
                    return new { active, p.Pos, p.Yaw, p.Phase, pose = p.CrowdPose(), mode = p.React?.Mode, t = p.React?.T, delay = p.React?.Delay };
                }).ToArray();
                Require(frame, new { rng = crowd.Random.State, people = rows }, $"seed {seed} tick {tick}");
                tick++; count++;
            }
        }
        Console.WriteLine($"{index} spatial queries, {count} crowd ticks");
    }
}

sealed class VectorJson : System.Text.Json.Serialization.JsonConverter<Vec3>
{
    public override Vec3 Read(ref Utf8JsonReader reader, Type t, JsonSerializerOptions options)
    {
        using var doc = JsonDocument.ParseValue(ref reader);
        var p = doc.RootElement;
        return new(p.GetProperty("x").GetDouble(), p.GetProperty("y").GetDouble(), p.GetProperty("z").GetDouble());
    }
    public override void Write(Utf8JsonWriter writer, Vec3 v, JsonSerializerOptions options) =>
        JsonSerializer.Serialize(writer, new { v.X, v.Y, v.Z }, options);
}
