using System;
using PaidLeave;

class GroundEffectsTest
{
    static void Main()
    {
        var pass = new GroundEffects();
        var a = new double[4801];
        pass.Compute(0, a);
        if (Math.Abs(a[0] - a[128]) > 1e-9)
            throw new Exception("seam");
        a[0] = 2;
        a[1] = 10;
        a[2] = .45;
        a[3] = .1;
        a[4] = 1;
        a[5] = .9;
        a[6] = .05;
        pass.Compute(8, a);
        if (a[0] != .45 || a[1] != .1)
            throw new Exception("pool");
        a[0] = 400;
        pass.Compute(4, a);
        if (a[4793] >= 0)
            throw new Exception("gravity");
        Console.WriteLine("GroundEffects checks passed");
    }
}
