using System;
using PaidLeave;

class DronesTest
{
    static void Main()
    {
        var host = new Drones();
        var b = new double[24000];
        b[0] = 1;
        host.Compute(4, b);
        if (b[0] != -1.25 || b[1321] != 1.25)
            throw new Exception("open net");
        for (int i = 0; i < 1323; i++)
            b[i] = b[1323 + i] = 0;
        b[2646] = 2;
        host.Compute(0, b);
        if (b[1] != (float).012 || b[1324] != b[1])
            throw new Exception("floor");
        b[0] = 1;
        b[1] = .25;
        b[2] = .2;
        b[3] = 0;
        host.Compute(5, b);
        if (b[0] != -.9 || b[1] != -.225)
            throw new Exception("race");
    }
}
