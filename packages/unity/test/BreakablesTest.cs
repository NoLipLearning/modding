using System;
using PaidLeave;

class BreakablesTest
{
    static void Main()
    {
        var pass = new Breakables();
        var a = new double[2048];
        for (int i = 0; i < 300; i++)
        {
            a[0] = i / 30.0;
            a[1] = 12;
            a[2] = -4;
            a[3] = 9.8;
            pass.Compute(2, a);
            if (!double.IsFinite(a[1]) || a[1] < .099)
                throw new Exception("hydrant");
        }

        a[0] = 84;
        a[1] = 10;
        a[2] = 2;
        a[3] = 0;
        a[4] = 0;
        a[5] = 1;
        a[6] = .085;
        a[7] = 21;
        a[8] = 4;
        a[9] = 9.8;
        pass.Compute(0, a);
        for (int i = 0; i < 84; i++)
            if (!double.IsFinite(a[i * 8 + 5]))
                throw new Exception("fruit");
        a[0] = 14;
        a[1] = 12;
        pass.Compute(3, a);
        if (a[2] != 0)
            throw new Exception("valve");
        Console.WriteLine("Breakables checks passed");
    }
}
