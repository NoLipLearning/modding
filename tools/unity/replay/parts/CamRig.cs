using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

class CamRig : IPart
{
    public object Run(string name, JToken input)
    {
        var rig = new CameraRig();
        return input.Select(s =>
        {
            var f = Json.Read<Frame>(s["f"]!.ToString());
            if ((bool)s["reset"]!) rig.Reset(f.officer);
            var ride = Ride.Of(f, f.officer);
            var o = JObject.FromObject(rig.Update(f.officer, (double)s["dt"]!, (double)s["comfort"]!, ride));
            o["ride"] = ride == null ? JValue.CreateNull() : JObject.FromObject(ride);
            return o;
        }).ToList();
    }
}
