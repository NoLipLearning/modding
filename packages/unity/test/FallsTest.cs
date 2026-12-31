using System;
using PaidLeave;

class FallsTest
{
    static void Main()
    {
        var pass = new Falls();
        var a = new double[224];
        for (int i = 0; i < 14; i++)
        {
            int b = i * 16;
            a[b + 1] = 1;
            a[b + 4] = -1;
            a[b + 10] = a[b + 15] = 1;
            a[b + 12] = 4 + i;
            a[b + 13] = 8;
        }

        pass.Compute(0, a);
        if (a[12] != 4 || a[16] != 1 || a[29] != -1 || a[16 * 12 + 13] != -11)
            throw new Exception();
        Console.WriteLine("Falls checks passed");
    }
}
