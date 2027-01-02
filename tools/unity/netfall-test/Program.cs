using System;
using PaidLeave.Sim;

int checks = 0;
void Expect(bool ok) { if (!ok) throw new Exception($"Failed case {checks}"); checks++; }
for (int i = 0; i < 360; i++)
{
    double a = i * Math.PI / 180;
    double x = Math.Sin(a), z = Math.Cos(a);
    Expect(NetContact.Reached(x, z, 0, x, z));
    Expect(NetContact.Reached(.6*z, -.6*x, 0, x, z));
    Expect(!NetContact.Reached(-x, -z, 0, x, z));
    Expect(!NetContact.Reached(2*x, 2*z, 0, x, z));
    Expect(!NetContact.Reached(x, z, 1, x, z));
    Expect(!NetContact.Reached(.8*x, .8*z, 0, 0, 0));
}
Expect(NetContact.Pace(0, 0) == 0);
Expect(NetContact.Pace(100, 3) <= 6);
Console.WriteLine($"PASS {checks} net contact and tour speed checks");
