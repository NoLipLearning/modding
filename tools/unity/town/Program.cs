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
public static class Program
{
    public static int Main(string[] a)
    {
        if (a[0] == "shapes") { ShapeCheck.Run(); return 0; }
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
        var sets = File.Exists($"{from}/sets.json") ? Json.Read<Table<List<Table<object>>>>(File.ReadAllText($"{from}/sets.json")) : null;
        var failed = 0;
        // `still` before the rest: only counts what Unity would hold (Town/StillTown.cs).
        var still = a[3] == "still";
        foreach (var what in a[(still ? 4 : 3)..])
        {
            var name = what.Replace(':', '_').Replace('/', '_').Replace('%', '_');
            var parts = what.Split(':');
            try
            {
                var clock = Stopwatch.StartNew();
                using var numbers = File.Create($"{to}/{name}.bin");
                var tell = new Tell(numbers);
                if (parts[0] == "set")
                {
                    Js.Seed(1);
                    var args = sets?[parts[1]]?[parts.Length > 2 ? int.Parse(parts[2]) : 0] ?? new Table<object>();
                    var set = SetKit.BuildSet(parts[1], args);
                    if (set == null) { Console.WriteLine($"{what} is not made in C#"); continue; }
                    set.update?.Invoke(null, 0, 0);
                    File.WriteAllText($"{to}/{name}.0.json", tell.Scene(set.group));
                }
                else
                {
                    var level = Load(parts[0]);
                    TimeOfDay.SetRenderTime(parts[1] == "own" ? null : parts[1]);
                    var look = parts.Length > 2 ? Style.NIGHT_LOOKS[parts[2]] : null;
                    Js.Seed(1);
                    var scene = new Scene();
                    var began = clock.ElapsedMilliseconds;
                    if (still)
                    {
                        var town = new StillTown(level, 8, look);
                        Console.WriteLine($"{what}: {town.pieces.Count} things stand still, {town.pieces.Sum(p => p.meshes)} meshes, {town.pieces.Sum(p => (long)p.corners)} corners, in {clock.ElapsedMilliseconds - began} ms");
                        continue;
                    }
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
