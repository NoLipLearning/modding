using System;
using PaidLeave;

class TasersTest
{
    static void Main()
    {
        var pass = new Tasers();
        var a = new double[97];
        for (int n = 0; n < 210; n++)
        {
            Array.Clear(a, 0, 97);
            a[0] = n / 30.0;
            a[5] = 1;
            a[7] = 4;
            a[8] = 1;
            a[10] = a[11] = a[12] = 1;
            var b = (double[])a.Clone();
            b[0] += .001;
            pass.Compute(0, a);
            pass.Compute(0, b);
            for (int j = 0; j < 97; j++)
                if (a[j] != b[j] || !double.IsFinite(a[j]))
                    throw new Exception("tick");
            if (Math.Abs(a[82] - .87) > 1e-7)
                throw new Exception("probe");
            Array.Clear(a, 0, 97);
            a[0] = n / 30.0;
            pass.Compute(2, a);
            if (a[7] != 0 || a[43] != 0 || (n >= 165 && a[15] != 0))
                throw new Exception("contact");
        }

        Console.WriteLine("Tasers checks passed");
    }
}
