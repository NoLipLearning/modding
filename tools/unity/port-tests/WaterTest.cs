using PaidLeave;
using System.Diagnostics;
using System.Runtime.InteropServices;

var input = Console.OpenStandardInput();
var timer = new Stopwatch();
byte[] bytes = new byte[5400];
foreach (int seed in new[] { 1, 7, 11 })
{
    var grid = new WaterGrid(16);
    var surface = new WaterSurface(grid);
    var lens = new LensDrops();
    grid.Place(0, 0, (x,z) => x*.03+z*.01, (x,z) => x > .7 && x < .8);
    for (int i = 0; i < 310; i++)
    {
        timer.Start();
        if (i < 20) grid.Add(0, 0, seed, .4);
        if (i == 14) grid.Push(0, 0, 2);
        if (i == 4 || i == 10 || i == 13) lens.Hit(.15, (uint)(seed+i), 1);
        double dt = i == 6 ? .5 : 1d/30;
        grid.Update(dt);
        surface.Draw();
        lens.Update(dt);
        timer.Stop();
        Check(grid.Depth, "depth");
        Check(grid.Rush, "rush");
        Check(surface.Position, "position");
        Check(surface.Normal, "normal");
        Check(surface.Depths, "half");
        Check(lens.Data, "lens");
        Check(surface.CellAt, "cell");
        Check(surface.Indices, "index");
        Check(new double[] { surface.Visible ? 1 : 0, grid.X0, surface.Lift, grid.Z0 }, "transform");

        void Check<T>(T[] data, string field) where T : struct
        {
            var actual = MemoryMarshal.AsBytes(data.AsSpan());
            var expected = bytes.AsSpan(0, actual.Length);
            input.ReadExactly(expected);
            for (int j = 0; j < actual.Length; j++)
                if (actual[j] != expected[j]) throw new Exception($"seed {seed} frame {i} {field} byte {j}");
        }
    }
}
if (input.ReadByte() != -1) throw new Exception("Extra reference frames");
Console.WriteLine($"930 frames passed, C# computation ms {timer.Elapsed.TotalMilliseconds}, peak KiB {Process.GetCurrentProcess().PeakWorkingSet64/1024}");
