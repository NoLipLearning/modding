using System;
using PaidLeave.Models;

for (int i = -550; i <= 550; i++)
{
    var a = SteeringGrip.Point(1, i / 1000d);
    var b = SteeringGrip.Point(-1, i / 1000d);
    if (Math.Abs(a.x + b.x) > 1e-10 || Math.Abs(a.y + b.y) > 1e-10 ||
        Math.Abs(a.x * a.x + a.y * a.y - .17 * .17) > 1e-10 || a.x < .10)
        throw new Exception("Grip left the rim or crossed over");
}
if (SteeringGrip.Tool(true, true, 2) != 0 || SteeringGrip.Tool(true, false, 2) != 2 ||
    SteeringGrip.Tool(false, false, 2) != 0) throw new Exception("Seated taser");
Console.WriteLine("PASS 1,101 steering positions and seated, on-foot and dead tool selection");
