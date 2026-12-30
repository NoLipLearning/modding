using System;
using PaidLeave;

class SmallEffectsTest
{
    static void Main()
    {
        var pass = new SmallEffects();
        var a = new double[512];
        double[] At(int hz)
        {
            var d = new double[512];
            d[0] = 1.0 / hz;
            d[1] = 4;
            d[2] = 1;
            d[4] = 1.5;
            d[7] = 1.7;
            d[18] = 1;
            for (int i = 0; i < 3 * hz; i++)
                pass.Compute(1, d);
            return d;
        }

        var b = At(30);
        var c = At(144);
        if (b[17] != 3 || b[4] != 0 || c[4] != 0 || b[12] != c[12])
            throw new Exception("bounce");
        a[2] = 4;
        a[4] = 2.5;
        pass.Compute(2, a);
        if (a[0] != 0)
            throw new Exception("skid");
        a[0] = 72;
        a[1] = .5;
        a[2] = .1;
        a[3] = .8;
        a[4] = 1;
        a[14] = 2;
        pass.Compute(0, a);
        if (a[14] != 2 || a[0] != 1)
            throw new Exception("spray");
        Console.WriteLine("SmallEffects checks passed");
    }
}
