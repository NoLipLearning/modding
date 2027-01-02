using System;
using PaidLeave.Core;
void Check(bool value) { if (!value) throw new Exception("kick timing"); }
(double lift, double strike) At(double seconds) => DoorKickMotion.Sample(5+seconds,5.9,.9);
Check(DoorKickMotion.Sample(0,0,.9)==(0,0));
Check(At(-.001)==(0,0));
Check(At(0).lift==1 && At(0).strike<1e-9);
Check(At(.06)==(1,1));
Check(At(.3).strike==0 && At(.3).lift>0);
Check(At(.461)==(0,0));
for(int ms=0;ms<=900;ms++)
{
    var (lift, strike)=At(ms/1000.0);
    Check(lift>=0 && lift<=1 && strike>=0 && strike<=lift);
}
Console.WriteLine("901 kick timing samples and boundary checks passed");
