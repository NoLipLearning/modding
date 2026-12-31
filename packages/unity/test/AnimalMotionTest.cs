using System;
using PaidLeave;
using PaidLeave.Animals;

/// A quick look without a browser. Whether it moves just like the browser's: tools/unity/animals/compare.mjs.
class AnimalMotionTest
{
    static void Must(bool ok, string what)
    {
        if (!ok) throw new Exception(what);
    }

    static void Main()
    {
        var animals = new AnimalMotion();
        double[] a = new double[80000], o = new double[80000];

        // Half a metre of hill at (0, 0).
        new double[] { 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 4, 4, 0.5, 0, 0, 0, 0, 1 }.CopyTo(a, 0);
        animals.Compute(AnimalMotion.Op.Level, a, o);

        // A dog whose model is not there yet: only his place, over the ground the caller lifts him by.
        Must(animals.Compute(AnimalMotion.Op.NewDog, a, o) == 1, "a dog");
        Array.Clear(a, 0, 40);
        (a[0], a[1], a[3], a[5]) = (o[0], 1, 2, 0.5);
        Must(animals.Compute(AnimalMotion.Op.Dog, a, o) == 8 && o[0] == 2 && o[1] == 0 && o[7] == 0, "his place");

        // One raccoon, grown here, runs, is shot and lies still.
        var look = new Look { head = 1, belly = 1, leg = 1, snout = 1, ear = 1, eye = 1, along = 1 };
        var joints = new Joints(look);
        var shape = new RaccoonShape(joints, 3.2);
        var i = 0;
        a[i++] = 1;
        for (var k = 0; k < 7; k++) a[i++] = 1;
        foreach (var p in joints.at) { p.To(a, i); i += 3; }
        joints.skull.To(a, i);
        a[i + 3] = shape.kind.Count;
        i += 4;
        for (var k = 0; k < shape.kind.Count; k++, i += 5)
        {
            for (var n = 0; n < 3; n++) a[i + n] = shape.place[k * 3 + n];
            (a[i + 3], a[i + 4]) = (shape.kind[k], shape.bone[k * 4]);
        }
        animals.Compute(AnimalMotion.Op.NewPack, a, o);
        var pack = o[0];
        double low = 9, high = -9;
        var still = false;
        for (var tick = 0; tick < 600; tick++)
        {
            var t = tick / 60.0;
            Array.Clear(a, 0, 64);
            (a[0], a[1], a[5], a[26]) = (pack, t, 1, RaccoonPack.Stride);
            (a[27], a[28], a[32], a[33]) = (1, 20 + Math.Min(t, 1) * 3, t < 1 ? 2 : 7, 1);
            a[31] = Math.PI / 2;
            if (tick == 60)
            {
                new double[] { pack, 1, 1, t, 23, 0.2, 0, 1, 0, 0, (int)Blow.Rifle, (int)Part.Body, 1, 0 }.CopyTo(a, 40);
                Array.Copy(a, 40, a, 100, 14);
                var hit = new double[14];
                Array.Copy(a, 100, hit, 0, 14);
                animals.Compute(AnimalMotion.Op.HitRaccoon, hit, o);
            }
            var wrote = animals.Compute(AnimalMotion.Op.Pack, a, o);
            Must(o[0] == 1, "one raccoon");
            still = o[RaccoonPack.Head + 4] == 0;
            for (var k = RaccoonPack.Head; k < wrote; k++) Must(!double.IsNaN(o[k]) && !double.IsInfinity(o[k]), "a number at " + tick);
            if (!still && tick > 200)
            {
                // Where the head is now.
                var row = RaccoonPack.Head + RaccoonPack.Each + Joints.Head * 12;
                var y = o[row + 4] * joints.skull.x + o[row + 5] * joints.skull.y + o[row + 6] * joints.skull.z + o[row + 7];
                (low, high) = (Math.Min(low, y), Math.Max(high, y));
            }
        }
        Must(still, "it comes to rest");
        Must(low > 0 && high < 0.2, $"its head lies on the ground ({low:0.00} to {high:0.00} m)");
        Console.WriteLine("AnimalMotion checks passed");
    }
}
