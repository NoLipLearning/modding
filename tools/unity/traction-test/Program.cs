using System;
using PaidLeave.Sim;
using static PaidLeave.Sim.PatrolHandling;

const double tick = 1d / 30;
void Check(bool ok, string note) { if (!ok) throw new Exception(note); }
double old = .55 * (1 - .55 * 18 / 24) * 8 * tick;
double first = Steer(0, 1, .55 * (1 - .55 * 18 / 24), 18, false, tick);
Check(first > 0 && first < old, "No steering weight");
for (int i = -240; i <= 240; i++)
{
    double v = i * .1, angle = 0;
    for (int n = 0; n < 90; n++)
    {
        var lockAtSpeed = .55 * (1 - .55 * Math.Abs(v) / 24);
        angle = Steer(angle, 1, lockAtSpeed, v, false, tick);
        double yaw = Corner(v * Math.Tan(angle) / 2.8, v, false);
        Check(Math.Abs(yaw * v) <= 10.00001, "Exceeded dry lateral limit");
        Check(yaw == -Corner(-v * Math.Tan(angle) / 2.8, -v, false), "Asymmetric steering");
    }
}
double drift = 0, steer = 0, speed = 15;
for (int i = 0; i < 10; i++)
{
    speed -= LockBrake(drift) * tick;
    steer = Steer(steer, 1, .36, speed, true, tick);
    drift -= Slide(steer / .36, speed, drift) * tick;
}
Check(drift < -.5 && drift > -1.5 && speed < 15, "Handbrake tap");
double slide = drift;
for (int i = 0; i < 45; i++) drift *= Math.Exp(-Bite(drift, -1) * tick);
Check(Math.Abs(drift) < .02 && Bite(slide, -1) > Bite(slide, 1), "Recovery and countersteer");
Check(Slide(0, 15, 0) == 0 && Slide(1, 0, 0) == 0, "Uncommanded spin");
Console.WriteLine($"PASS first steering step {old:F4} to {first:F4} rad, 481 speeds, ten-tick slide {Math.Abs(slide) * 180 / Math.PI:F1} degrees, recovery {drift:F4} rad");
