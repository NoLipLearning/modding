using System;
using PaidLeave;

class ViewmodelTest
{
    static void Main()
    {
        var vm = new Viewmodel();
        double[] b =
        {
            0,
            1,
            0,
            .3,
            0,
            1,
            .15,
            .3,
            .26,
            .15,
            .2
        };
        vm.Compute(0, b);
        if (b[5] != .75)
            throw new Exception("draw");
        b[5] = 0;
        b[6] = .13;
        vm.Compute(0, b);
        if (b[5] != .5625)
            throw new Exception("interrupt");
        b = new double[20];
        b[13] = .4;
        b[17] = 1.0 / 30;
        vm.Compute(1, b);
        if (b[12] != .24)
            throw new Exception("wall");
        Array.Clear(b, 0, b.Length);
        b[7] = 1;
        b[14] = .28;
        b[16] = 1;
        vm.Compute(4, b);
        if (b[11] != 1 || b[12] != 0 || b[15] != .9)
            throw new Exception("reload");
    }
}
