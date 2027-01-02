using System.IO;
using System.Linq;
using System.Collections.Generic;
using PaidLeave.Sim;
using System;
using PaidLeave.Core;
void Check(bool value) { if (!value) throw new Exception("kick timing"); }
(double lift, double strike) At(double seconds) => DoorKickMotion.Sample(5+seconds,5.9,.9);
Check(DoorKickMotion.Sample(0,0,.9)==(0,0));
Check(At(-.001)==(0,0));
Check(At(0).lift<1e-9 && At(0).strike<1e-9);
Check(At(.06).strike==0 && At(5.0/30)==(1,1));
Check(At(.33).strike==0 && At(.3).lift>0);
Check(At(.56)==(0,0));
for(int ms=0;ms<=900;ms++)
{
    var (lift, strike)=At(ms/1000.0);
    Check(lift>=0 && lift<=1 && strike>=0 && strike<=lift);
}
Console.WriteLine("901 kick timing samples and boundary checks passed");

// Both players kick one locked panel. Only the first contact can open it.
var root = Path.GetFullPath("content");
Content.Read = p => File.ReadAllText($"{root}/{p}");
List<object> Folder(string name) => Directory.GetFiles($"{root}/{name}", "*.json")
    .OrderBy(f => f, StringComparer.Ordinal).Select(f => Json.Read(File.ReadAllText(f))).ToList();
var catalog = SharedCatalog.BuildCatalog(Folder("levels"), Folder("incidents"));
var inc = catalog.incidents.Find(i => i.id == "drunk-disorderly");
foreach (bool enabled in new[] { false, true })
foreach (int first in new[] { 0, 1 })
foreach (double gap in new[] { .55, .95, 1.39 })
{
    Doors.NewKick = enabled;
    var w = WorldRules.CreateWorld(catalog.levels[inc.level], inc, new WorldOpts { seed = 3, driverMode = "random" });
    WorldRules.AddOfficer(w);
    int i = w.level.doors.FindIndex(x => x.kind != "gate");
    var d = w.level.doors[i];
    var st = w.doors[i];
    st.open = false;
    st.angle = 0;
    st.locked = true;
    foreach (int id in new[] { first, 1 - first })
    {
        var o = w.officer = w.officers[id];
        o.pos = new Vec3 {
            x = d.hinge.x + .5 * d.width * Math.Cos(d.rotY) + gap * Math.Sin(d.rotY),
            z = d.hinge.z - .5 * d.width * Math.Sin(d.rotY) + gap * Math.Cos(d.rotY)
        };
        Doors.KickDoor(w, i);
    }
    w.officer = w.officers[0];
    for (int t = 1; t <= 5; t++)
    {
        w.t = t / 30d;
        Doors.UpdateDoors(w);
        if ((!enabled || t >= 5) != st.open || st.open != (st.angle != 0))
            throw new Exception($"bad contact tick {t}");
    }
    if (w.events.Count(e => e.type == "door" && e.how == "kick") != 1) throw new Exception("duplicate");
    Console.WriteLine($"OK switch={enabled} first={first} distance={gap}");
}
