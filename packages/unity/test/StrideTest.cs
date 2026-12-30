using System;
using PaidLeave;

class StrideTest
{
    static void Main()
    {
        var pass = new Stride();
        var a = new double[512];
        a[0] = 1;
        a[1] = 1.0 / 30;
        a[2] = 11;
        a[3] = .75;
        a[4] = 12;
        a[5] = a[6] = 1;
        for (int i = 0; i < 60; i++)
            pass.Compute(0, a);
        if (Math.Abs(1 - a[8]) > 1e-6)
            throw new Exception("spring");
        a[0] = 2;
        a[1] = a[2] = 1;
        pass.Compute(2, a);
        if (a[0] != 0 || a[1] != 0)
            throw new Exception("reach");
        a[0] = 0;
        a[1] = a[2] = 0;
        a[4] = a[6] = a[10] = 1;
        a[8] = .1;
        a[9] = .3;
        pass.Compute(3, a);
        if (a[1] != 1 || a[4] != 0)
            throw new Exception("flat");
        Console.WriteLine("Stride checks passed");
    }
}
