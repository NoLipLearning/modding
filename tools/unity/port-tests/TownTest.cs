using System.Diagnostics;
using System.Runtime.InteropServices;
using PaidLeave;
using PaidLeave.Made;

var folder = args.Single();
var watch = new Stopwatch();
long samples = 0;
foreach (string name in TownLoop.Kinds.Append("walk"))
{
    var stream = new TownTrack(folder,name);
    using var original = File.OpenRead(Path.Combine(folder,"town_"+name+".browser.f32"));
    using var port = File.OpenRead(Path.Combine(folder,"town_"+name+".f32"));
    var data = new float[733];
    var a = new float[733];
    var b = new float[733];
    for (int pos=0; pos<stream.Length; pos+=data.Length)
    {
        bool browser = (pos/data.Length)%3==1;
        watch.Start();
        stream.Read(data,browser);
        watch.Stop();
        int n = Math.Min(data.Length,stream.Length-pos);
        original.ReadExactly(MemoryMarshal.AsBytes(a.AsSpan(0,n)));
        port.ReadExactly(MemoryMarshal.AsBytes(b.AsSpan(0,n)));
        for (int j=0; j<data.Length; j++)
        {
            float expected = j>=n ? 0 : browser ? a[j] : b[j];
            if (data[j]!=expected) throw new Exception($"{name} sample {pos+j} expected {expected}, got {data[j]}");
        }
    }
    samples += stream.Length;
}
Console.WriteLine($"{samples} samples, {watch.Elapsed.TotalMilliseconds:F1} ms, peak {Process.GetCurrentProcess().PeakWorkingSet64/1024} KiB");
