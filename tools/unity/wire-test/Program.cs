using System;
using PaidLeave.Views;

var line = new WirePath();
void Draw(double from, double to, double z, double height = 1.2, double sag = 0)
{
    for (int i = 0; i < WirePath.Count; i++)
    {
        double t = i / (WirePath.Count - 1d);
        line.Set(i, from + (to - from) * t, height - sag * Math.Pow(Math.Sin(t * Math.PI), 2), z);
    }
}

void Wall(double x) => line.Box(x, 1.5, 0, .02, 1.5, 1);
void Check(bool ok, string message)
{
    if (!ok) throw new Exception(message);
}

for (int frame = 0; frame < 600; frame++)
{
    foreach (double z in new[] { -.011, .011 })
    {
        Draw(0, 6, z, 1.2, .02);
        Wall(2);
        for (int i = 0; i < line.points.Length; i += 3)
            Check(line.points[i] < 1.98, $"Through wall at vertex {i / 3}, x = {line.points[i]:F4}");
        Check(line.blocked && Math.Abs(line.points[39] - 1.977) < 1e-9, "thin wall");
        Draw(0, 6, z);
        Wall(4);
        Wall(2);
        Check(Math.Abs(line.points[39] - 1.977) < 1e-9, "nearest wall");
        Draw(6, 0, z);
        Wall(2);
        Check(Math.Abs(line.points[39] - 2.023) < 1e-9, "reverse");
        Draw(0, 6, z);
        Check(!line.blocked && line.points[39] == 6, "door reopened");
    }
}
Draw(0, 6, 1.1);
Wall(2);
Check(!line.blocked, "past corner");
Draw(0, 6, 0, 4);
Wall(2);
Check(!line.blocked, "above wall");
Draw(0, 6, 0, 1.2, .4);
line.Box(3, .45, 0, .1, .45, 1);
Check(line.blocked, "sag below straight path");
Draw(2, 6, 0);
Wall(2);
Check(line.points[39] == 2, "muzzle inside");
for (int i = 0; i < WirePath.Count; i++) line.Set(i, 2, 1, i - 6);
Wall(2);
Check(Math.Abs(line.points[41] + 1.003) < 1e-9, "parallel to X slab");
Console.WriteLine("PASS 600 paired strands, both directions, nearest wall, reopening, corner, height, sag, start inside and Z travel");
