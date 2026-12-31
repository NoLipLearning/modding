using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.CarPaint;
using PaidLeave.Sim;
using PaidLeave.Three;

/// Drives one of every vehicle round a bend, into a wall and on on flat tyres, on the C# springs and without them: nothing may break on the
/// way, no number may be lost, and what comes off must come off. Is it the same as the browser's? That is not asked here.
static class Drive
{
    static FrameCars[] Cars() => new[]
    {
        new FrameCars { police = true }, new FrameCars { police = true, suv = true }, new FrameCars { color = 0x883322 },
        new FrameCars { ambulance = true }, new FrameCars { ambulance = true, engine = true }, new FrameCars { hirail = true },
    };
    static List<FrameCars> At(double t)
    {
        var all = Cars();
        for (var i = 0; i < all.Length; i++)
        {
            var c = all[i];
            var turn = Math.Max(0, Math.Min(1.2, t - 1));
            var gone = t < 4 ? t * 12 : 48 + Math.Min(t - 4, 6) * 5;
            (c.yaw, c.speed) = (turn, t < 4 ? 12 : t < 10 ? 5 : 0);
            c.pos = new Vec3 { x = i * 9 + Math.Sin(turn) * gone * 0.4, y = 0, z = gone };
            c.lights = t > 0.5;
            c.blink = t < 2 ? 1 : 0;
            c.drift = t > 1 && t < 2 ? 0.3 : 0;
            c.dents = new List<VehicleDents>();
            if (t >= 4) c.dents.Add(new VehicleDents { x = 0.2, z = c.engine == true ? 3.6 : c.ambulance == true ? 2.95 : 2.4, deep = 1 });
            if (t >= 5) c.dents.Add(new VehicleDents { x = 0.95, z = 0.4, deep = 1 });
            if (t >= 5.5) c.dents.Add(new VehicleDents { x = 0.95, z = 0.4, deep = 1 });
            if (t >= 4) c.flats = 5;
            if (t >= 6) (c.glass, c.trunkAt, c.strips) = (1, 6, 2);
            if (c.ambulance == true && c.engine != true) c.leaves = new List<double> { 0.5, 0.5, 0, 0.3 };
        }
        return all.ToList(0);
    }
    static List<T> ToList<T>(this T[] a, int _) => new List<T>(a);

    public static int Run()
    {
        var bad = 0;
        foreach (var sprung in new[] { false, true })
        {
            var root = new Group();
            int bits = 0, smoke = 0;
            CarBits.Throw = (a, b, n, seed, colors, outside, speed, size, flat, what) => bits++;
            var cars = new MovingCars(root, sprung ? new SprungCars(() => null) : null) { smokes = (c, t) => smoke++ };
            var clock = Stopwatch.StartNew();
            double worst = 0;
            var names = new SortedDictionary<string, int>();
            for (var n = 0; n < 60 * 14; n++)
            {
                var t = n / 60.0;
                var at = clock.Elapsed.TotalMilliseconds;
                cars.Apply(At(t), t, (0, 0));
                if (n > 60) worst = Math.Max(worst, clock.Elapsed.TotalMilliseconds - at);
                root.UpdateMatrixWorld(true);
                if (n % 30 != 0) continue;
                root.Traverse(o =>
                {
                    if (o.matrixWorld.elements.Any(v => double.IsNaN(v) || Math.Abs(v) > 500)) { bad++; Console.WriteLine($"{t:0.0} s: {o.name} is nowhere"); }
                    if (o is Mesh m && m.geometry?.GetAttribute("position") is { } p && p.array.Any(float.IsNaN)) { bad++; Console.WriteLine($"{t:0.0} s: {o.name} has no shape"); }
                });
            }
            root.Traverse(o => { if (o.name is "loose bumper" or "loose hubcap" or "loose door" or "flat tyre" or "broken lamp" or "cracks") names[o.name] = names.TryGetValue(o.name, out var k) ? k + 1 : 1; });
            var marks = 0;
            root.Traverse(o => { if (o.name == "skidMarks") marks = ((InstancedMesh)o).count; });
            Console.WriteLine($"{(sprung ? "springs" : "no springs")}: {clock.Elapsed.TotalMilliseconds / 840:0.00} ms a picture, worst {worst:0.0}; {marks} skid marks, {smoke} smoke, {bits} bits; {string.Join(", ", names.Select(k => $"{k.Value} {k.Key}"))}");
            if (sprung && (marks == 0 || !names.ContainsKey("loose bumper") || !names.ContainsKey("flat tyre") || !names.ContainsKey("broken lamp"))) { bad++; Console.WriteLine("something that should have come off or been left behind was not"); }
            cars.Clear();
            cars.Apply(new List<FrameCars>(), 20);
        }
        return bad;
    }
}
