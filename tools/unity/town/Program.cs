using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using Js = PaidLeave.Town.Js;
using Loose = PaidLeave.Town.Loose;

/// The C# town, written down for compare.mjs.
/// town shapes | town MODELS REFERENCE OUT what...   REFERENCE is where reference.mjs left the levels; `what` as it takes it.
/// One moment of small.json.
public sealed class Small
{
    public double t;
    public Incident incident;
    public List<SimEvent> events;
    public List<FrameStrips> strips;
    public FrameStrips ghost;
    public FrameRoadwork works;
    public Vec3 flash;
    public double which;
}
public static class Program
{
    public static int Main(string[] a)
    {
        if (a[0] == "shapes") { ShapeCheck.Run(); return 0; }
        // still | held MODELS DIR call...: for still.mjs
        var about = a[0] == "still" || a[0] == "held" ? a[0] : null;
        if (about != null) a = new[] { a[1], a[2], a[2] }.Concat(a[3..]).ToArray();
        var (models, from, to) = (a[0], a[1], a[2]);
        Directory.CreateDirectory(to);
        StreetModels.file = name => $"{models}/{name}" is var p && File.Exists(p) ? File.ReadAllBytes(p) : null;
        var levels = new Dictionary<string, string>();
        Level Load(string id) => Json.Read<Level>(File.ReadAllText($"{from}/level-{id}.json"));
        Loose.level = Load;
        // The cars are the car models' own; compare.mjs leaves out what stands in their place.
        CarView Car(Object3D into)
        {
            var g = new Group { name = "a car goes here" };
            into.Add(g);
            return new CarView { group = g, door = new Group(), rearDoor = new Group(), lamps = new CarViewLamps { head = new MeshToonMaterial(), tail = new MeshToonMaterial() } };
        }
        Loose.car = (_, into) => Car(into);
        Loose.ambulance = (into, _) => Car(into);
        Loose.gurney = into => Car(into);
        if (about != null)
        {
            Loose.level = id => SharedLevel.LoadLevel(Json.Read(File.ReadAllText($"content/levels/{id}.json")));
            var good = true;
            foreach (var call in a[3..]) if (about == "still") Still.Pieces(to, call); else good &= Still.Held(to, call);
            return good ? 0 : 1;
        }
        var sets = File.Exists($"{from}/sets.json") ? Json.Read<Table<List<Table<object>>>>(File.ReadAllText($"{from}/sets.json")) : null;
        var states = File.Exists($"{from}/states.json") ? Json.Read<Table<List<string>>>(File.ReadAllText($"{from}/states.json")) : null;
        var failed = 0;
        foreach (var what in a[3..])
        {
            var name = what.Replace(':', '_').Replace('/', '_').Replace('%', '_');
            var parts = what.Split(':');
            try
            {
                var clock = Stopwatch.StartNew();
                using var numbers = File.Create($"{to}/{name}.bin");
                var tell = new Tell(numbers);
                if (parts[0] == "small")
                {
                    var level = Load(parts[1]);
                    PaidLeave.Town.Terrain.SetTerrain(level);
                    Js.Seed(1);
                    var scene = new Scene();
                    var (props, strips, works, lights) = (new SceneProps(scene), new SpikeStrips(scene), new RoadworkView(scene), new FlashLights(scene));
                    var n = 0;
                    foreach (var m in Json.Read<List<Small>>(File.ReadAllText($"{from}/small.json")))
                    {
                        props.Apply(m.incident, m.events, m.t);
                        strips.Apply(m.strips);
                        strips.SetGhost(m.ghost);
                        works.Apply(m.works, m.t);
                        lights.Flash(new Vector3(m.flash.x, m.flash.y, m.flash.z), (int)m.which);
                        lights.Update(0.03);
                        File.WriteAllText($"{to}/{name}.{n++}.json", tell.Scene(scene));
                    }
                    var (ours, theirs) = (Ceilings.SolidsOf(level), System.Text.Json.JsonSerializer.Deserialize<double[][]>(File.ReadAllText($"{from}/{name}.solids.json")));
                    var same = ours.Count == theirs.Length && ours.Zip(theirs, (b, t) => new[] { b.center.x, b.center.y, b.center.z, b.half.x, b.half.y, b.half.z }.Zip(t, (x, y) => Math.Abs(x - y)).Max()).All(d => d < 1e-9);
                    Console.WriteLine($"{what}: walls and ceilings {(same ? "the same" : "DIFFERENT")}, {ours.Count} and {theirs.Length}");
                    if (!same) failed++;
                }
                else if (parts[0] == "set")
                {
                    Js.Seed(1);
                    var args = sets?[parts[1]]?[parts.Length > 2 ? int.Parse(parts[2]) : 0] ?? new Table<object>();
                    var set = SetKit.BuildSet(parts[1], args);
                    if (set == null) { Console.WriteLine($"{what} is not made in C#"); continue; }
                    // Just put down, a while later, and half a second and two seconds into every state, as referencePage.ts has it.
                    var moments = new List<(string, double, double)> { (null, 0, 0) };
                    if (set.update != null) moments.Add((null, 0, 3.7));
                    foreach (var state in states?[parts[1]] ?? new List<string>()) { moments.Add((state, 0.5, 3.7)); moments.Add((state, 2, 5.2)); }
                    var n = 0;
                    foreach (var (state, since, t) in moments)
                    {
                        set.update?.Invoke(state, since, t);
                        tell.NewShapes();
                        File.WriteAllText($"{to}/{name}.{n++}.json", tell.Scene(set.group));
                    }
                }
                else
                {
                    var level = Load(parts[0]);
                    TimeOfDay.SetRenderTime(parts[1] == "own" ? null : parts[1]);
                    var look = parts.Length > 2 ? Style.NIGHT_LOOKS[parts[2]] : null;
                    Js.Seed(1);
                    var scene = new Scene();
                    var began = clock.ElapsedMilliseconds;
                    var view = new LevelView(level, 8, scene, look);
                    var built = clock.ElapsedMilliseconds - began;
                    var n = 0;
                    foreach (var t in new[] { 0, 3.7 })
                    {
                        view.Update(t);
                        view.ApplyPieces(null, t);
                        File.WriteAllText($"{to}/{name}.{n++}.json", tell.Scene(scene));
                    }
                    Console.WriteLine($"{what} built in {built} ms");
                }
            }
            catch (Exception e)
            {
                failed++;
                var lines = e.ToString().Split('\n');
                Console.WriteLine($"{what} broke: {string.Join("\n", lines[..Math.Min(9, lines.Length)])}");
            }
        }
        return failed;
    }
}
