using PaidLeave;
using System;

class DoorsTest
{
    static void Main()
    {
        var host = new Doors();
        foreach (int side in new[]
        {
            -1,
            1
        }

        )
        {
            double[] b =
            {
                3,
                4,
                0,
                1,
                .7,
                1,
                1,
                side
            };
            host.Compute(0, b);
            if (b[0] != 4.08 || b[1] != 0 || b[2] != 4 + side * .26 || b[3] != -side * .07 || b[4] != .7)
                throw new Exception("rest");
            b[0] = 3;
            b[1] = 4;
            b[2] = 0;
            b[5] = 0;
            host.Compute(0, b);
            if (b[0] != 3 || b[1] != 0 || b[2] != 4 || b[3] != 0 || b[4] != .7)
                throw new Exception("rewind");
        }
    }
}
