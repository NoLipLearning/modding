using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

static class CamKit
{
    public static V3 V(JToken t) => new((double)t["x"]!, (double)t["y"]!, (double)t["z"]!);
    public static Lens LensOf(JToken t) => new() { pos = V(t["pos"]!), turn = new Quat((double)t["turn"]!["x"]!, (double)t["turn"]!["y"]!, (double)t["turn"]!["z"]!, (double)t["turn"]!["w"]!), fov = (double)t["fov"]! };
    public static object Told(Lens l) => new { l.pos, l.turn, l.fov };
    /// Null has to stay in the answer: the old one writes it.
    public static JToken All(object o) => JToken.FromObject(o);
}

class CamFly : IPart
{
    public object Run(string name, JToken input)
    {
        if (name.StartsWith("fpv"))
        {
            var cam = new Lens { fov = 74 };
            return input.Select(s =>
            {
                var f = Json.Read<Frame>(s["f"]!.ToString());
                var crew = FpvCam.CrewSpots(f);
                FpvCam.Camera(cam, f.fpv, f.t, (double)s["shake"]!, crew);
                return new { cam.pos, cam.turn, cam.fov, crew };
            }).ToList();
        }
        if (name.StartsWith("first wave")) return CamKit.All(input.Select(s => SwarmCam.Zoom(Json.Read<Frame>(s["f"]!.ToString()), CamKit.V(s["eye"]!))).ToList());
        if (name == "way in")
            return input.Select(s => { var l = CamKit.LensOf(s["was"]!); SwarmCam.Open(l, (double)s["k"]!); return CamKit.Told(l); }).ToList();
        if (name.StartsWith("watch"))
            return CamKit.All(input.Select(s =>
            {
                var f = Json.Read<Frame>(s.ToString());
                var n = 1 + (f.others?.Count ?? 0);
                var all = Enumerable.Range(0, n + 2).ToList();
                return new
                {
                    @out = all.Select(k => Watch.FrameOf(f, k) is { } o ? Watch.IsOut(o) : (bool?)null),
                    eyes = all.Select(k => Watch.FrameOf(f, k) is { } o ? Watch.PartnerEye(o) : (V3?)null),
                    to = all.Take(n).SelectMany(me => Enumerable.Range(-1, n + 1).SelectMany(cur => new[] { 0, 1 }.Select(step => Watch.Target(f, me, cur, step)))),
                };
            }).ToList());
        if (name.StartsWith("thrown"))
        {
            var hilly = (bool)input["hilly"]!;
            var tumble = new TumbleCam((x, z) => hilly ? (x + 400) * 0.1 + (z + 400) * 0.05 : 0);
            return input["steps"]!.Select(s =>
            {
                var l = CamKit.LensOf(s["was"]!);
                tumble.Apply(l, s["body"]!.Type == JTokenType.Null ? null : s["body"]!.Select(x => (double)x).ToArray(), (double)s["t"]!, (double)s["fx"]!);
                return CamKit.Told(l);
            }).ToList();
        }
        if (name.StartsWith("off, live")) return input.Select(s => CamOff.Clock((bool)s["ended"]!, (string)s["endReason"]!, (double)s["endAt"]!, (double)s["t"]!)).ToList();
        if (name.StartsWith("off, video"))
        {
            var events = Json.Read<List<Ev>>(input["events"]!.ToString());
            return input["ts"]!.Select(t => CamOff.ClockAt(events, (double)t)).ToList();
        }
        return input.Select(u => CamOff.Look((double)u)).ToList();
    }
}
