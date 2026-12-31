using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

class CamPhoto : IPart
{
    /// Writes down what it is asked, as the renderer in camPhoto.mjs does.
    sealed class Fake : IPhotoHost
    {
        public readonly List<object[]> log = new();
        public JToken spots = new JArray();
        public SceneThing hands = new();
        int takes;
        double exposure = 0.7;
        public uint[] Masks() => hands.Everything().Select(o => o.layers).ToArray();
        static object Told(Lens l) => new { l.pos, l.turn, l.fov, l.aspect, l.near, l.far };
        public void Render(Lens cam, PhotoLook look, double dt) { exposure += 0.125; log.Add(new[] { "render", Told(cam), look, dt, Masks() }); }
        public void ResetExposure() { log.Add(new object[] { "reset" }); exposure = 1.6; }
        public double Exposure { get => exposure; set => exposure = value; }
        public bool Blind { set => log.Add(new object[] { "blind", value }); }
        public Task Wait(int ms) { log.Add(new object[] { "wait", ms }); return Task.CompletedTask; }
        public float[] Take(Lens cam, int wide, int high)
        {
            var n = takes++ % 5;
            log.Add(new[] { "take", wide, high, Told(cam), Masks() });
            var o = new float[wide * high * 3];
            Array.Fill(o, 0.25f);
            foreach (var s in spots)
            {
                if (!s["in"]!.Any(x => (int)x == n)) continue;
                for (var j = (int)s["y"]!; j < (int)s["y"]! + (int)s["h"]!; j++) Array.Fill(o, (float)s["value"]!, (j * wide + (int)s["x"]!) * 3, (int)s["w"]! * 3);
            }
            return o;
        }
        public void TakeDone() => log.Add(new object[] { "done" });
    }

    static PhotoTools.View View(JToken t) => new() { from = CamKit.V(t["from"]!), at = CamKit.V(t["at"]!), fov = (double?)t["fov"] };

    public object Run(string name, JToken input)
    {
        var body = input["bodycam"]!;
        var bodycam = CamKit.LensOf(body);
        (bodycam.aspect, bodycam.near, bodycam.far) = ((double)body["aspect"]!, (double)body["near"]!, (double)body["far"]!);
        var host = new Fake { spots = input["spots"]!, hands = CamTown.Read(input["hands"]!) };
        var tools = new PhotoTools(host, CamTown.Read(input["scene"]!), host.hands, () => bodycam);
        var all = new List<object?>();
        foreach (var c in input["calls"]!)
        {
            var what = (string)c[0]!;
            var second = c.Count() > 1 ? c[1] : null;
            object? got = null;
            switch (what)
            {
                case "clearView": var list = second!.Select(View).ToList(); got = list.IndexOf(tools.ClearView(list)); break;
                case "photo": (c.Count() > 2 ? tools.Photo(View(second!), (int)c[2]!) : tools.Photo(View(second!))).Wait(); break;
                case "blind": tools.Blind((bool)second!); break;
                case "shoot": tools.Shoot(View(second!), (double)c[2]!); break;
                case "settle": tools.Settle(second == null ? null : View(second)).Wait(); break;
                case "flicker": got = c.Count() > 2 ? tools.FlickerTest(View(second!), (double)c[2]!) : tools.FlickerTest(View(second!)); break;
                default: throw new Exception(what);
            }
            all.Add(got);
            host.log.Add(new object[] { what, host.Exposure, host.Masks() });
        }
        return CamKit.All(new { @out = all, host.log });
    }
}
