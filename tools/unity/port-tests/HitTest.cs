using PaidLeave;
using System.Diagnostics;
using System.Text.Json;
using J = System.Text.Json.JsonElement;

using var doc = JsonDocument.Parse(Console.OpenStandardInput());
var root = doc.RootElement;
static double D(J e, string key) => e.GetProperty(key).GetDouble();
static ShotPoint Point(J e) => new(D(e,"x"),D(e,"y"),D(e,"z"));
static Pellet Read(J e)
{
    bool hit = e.TryGetProperty("hit",out var h) && h.ValueKind==JsonValueKind.Object;
    return new Pellet(Point(e.GetProperty("dir")),hit && h.TryGetProperty("p",out var p) ? Point(p) : null,
        hit && h.GetProperty("kind").GetString()=="driver",hit && h.TryGetProperty("si",out var si) ? si.GetInt32() : 0);
}
static void Require(bool ok,string text) { if(!ok) throw new Exception(text); }
var pool=new PelletTrails();
var timer=new Stopwatch();
int frames=0;
foreach(var row in root.GetProperty("shots").EnumerateArray())
{
    var e=row.GetProperty("e");
    var from=Point(e.GetProperty("from"));
    var main=Read(e);
    var others=e.GetProperty("pellets").EnumerateArray().Select(Read).ToArray();
    Require(others.Select(o=>o.Suspect).SequenceEqual(row.GetProperty("si").Deserialize<int?[]>()!),"pellet index");
    int i=0;
    foreach(var frame in row.GetProperty("frames").EnumerateArray())
    {
        timer.Start();
        if(i++ < 5) pool.Shot(from,main,others);
        else pool.Update(1d/30);
        timer.Stop();
        var matrix=frame.Deserialize<float[]>()!;
        Require(matrix.SequenceEqual(pool.Matrices),$"streak matrix {frames}");
        frames++;
    }
}
foreach(var row in root.GetProperty("glass").EnumerateArray())
{
    var g=row.GetProperty("g");
    foreach(var pair in row.GetProperty("mids").EnumerateObject())
    {
        var pane=Enum.Parse<CarPanes.Pane>(pair.Name,true);
        var side=pane is CarPanes.Pane.Driver or CarPanes.Pane.RearLeft ? 1 : -1;
        var shape=g.GetProperty(pair.Name switch {
            "driver" or "passenger"=>"door", "rearLeft" or "rearRight"=>"rear", _=>pair.Name });
        var centre=shape.ValueKind==JsonValueKind.Object
            ? CarPanes.EndCentre(shape.GetProperty("lo").Deserialize<double[]>(),shape.GetProperty("hi").Deserialize<double[]>())
            : CarPanes.SideCentre(shape.Deserialize<double[][]>(),g.GetProperty("sill").Deserialize<double[]>(),
                g.GetProperty("eave").Deserialize<double[]>(),side);
        Require(centre.Equals(Point(pair.Value)),pair.Name);
        if(pane!=CarPanes.Pane.Front) continue;
        var states=row.GetProperty("states");
        var vertices=states[0].GetProperty("vertices").Deserialize<float[]>()!;
        var panes=new CarPanes();
        panes.Bind(pane,centre,centre,vertices,0);
        foreach(var state in states.EnumerateArray())
        {
            panes.Set(state.GetProperty("mask").GetInt32());
            Require(vertices.SequenceEqual(state.GetProperty("vertices").Deserialize<float[]>()) &&
                panes.Glint==state.GetProperty("glint").GetBoolean(),"glass rewind");
        }
    }
}
var cloth=new ClothHoles();
foreach(var c in root.GetProperty("cloth").EnumerateArray())
{
    double x=D(c,"x");
    cloth.Pierce(new[]{.275,.275,.525},new ShotPoint[]{new(x,0,-.125),new(x,0,-.125),new(x,0,.125)},.01,.04);
    Require(cloth.Count==D(c,"count") && cloth.Slots.SequenceEqual(c.GetProperty("slots").Deserialize<double[]>()),"cloth");
}
var dents=root.GetProperty("dents").EnumerateArray().Select(d=>(D(d,"x"),D(d,"z"),D(d,"deep"))).ToArray();
var src=root.GetProperty("initial").Deserialize<float[]>();
var expected=root.GetProperty("bent").Deserialize<float[]>();
for(int i=0;i<src.Length;i+=3)
{
    var p=PanelDents.Bend(new ShotPoint(src[i],src[i+1],src[i+2]),dents);
    Require((float)p.X==expected[i] && (float)p.Y==expected[i+1] && (float)p.Z==expected[i+2],"dent "+i);
}
Console.WriteLine($"{frames} frames, glass, cloth and {src.Length/3} vertices passed. Streak ms {timer.Elapsed.TotalMilliseconds}, peak KiB {Process.GetCurrentProcess().PeakWorkingSet64/1024}");
