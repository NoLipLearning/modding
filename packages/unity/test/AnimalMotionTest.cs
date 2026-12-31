using System;
using PaidLeave;

class AnimalMotionTest
{
    static void Main()
    {
        var pass = new AnimalMotion();
        var a = new double[4096];
        for (int tick = 0; tick < 240; tick++)
        {
            Array.Clear(a, 0, 20);
            a[0] = tick / 30.0;
            a[1] = .6;
            a[2] = a[3] = 1;
            a[4] = .2;
            pass.Compute(0, a);
            if (a[1] < 0 || !double.IsFinite(a[0]))
                throw new Exception("paw");
        }

        Array.Clear(a, 0, 32);
        a[0] = 2;
        a[1] = 3;
        a[3] = 1;
        a[7] = 2;
        a[10] = a[11] = .1;
        a[12] = a[13] = 1;
        a[14] = 0;
        a[15] = 1;
        a[16] = a[17] = a[18] = 1;
        pass.Compute(3, a);
        if (a[5] < .1 || Math.Abs(a[7] - a[4] - 1) > 1e-8)
            throw new Exception("constraint");
        Console.WriteLine("AnimalMotion checks passed");
    }
}
