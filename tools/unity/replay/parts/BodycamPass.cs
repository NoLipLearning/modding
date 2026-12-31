using System.Reflection;
using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

class bodycamPass : IPart
{
    sealed class Meter : ILightMeter
    {
        public int light;
        public List<string> log = new();
        public (byte[] buf, Action<bool> done)? wait;
        public bool IsAsync { get; set; }
        public void Fill(byte[] buf) { for (var i = 0; i < buf.Length; i++) buf[i] = (byte)Math.Clamp(light + i * 37 % 23 - 11, 0, 255); }
        public void Draw() => log.Add("draw");
        public void Read(byte[] into) { log.Add("read 0,0,16,9"); Fill(into); }
        public void ReadAsync(byte[] into, Action<bool> done) { log.Add("read 0,0,16,9"); wait = (into, done); }
    }

    static JObject Numbers(BodycamPass p)
    {
        var o = new JObject();
        foreach (var f in typeof(LensNumbers).GetFields(BindingFlags.Public | BindingFlags.Instance)) o[f.Name] = JToken.FromObject(f.GetValue(p.uniforms)!);
        return o;
    }

    public object Run(string name, JToken input)
    {
        if ((string)input["kind"]! == "lengths") return new { MAX_CUTS = BodycamPass.MaxCuts, LENS_DROPS = BodycamPass.LensDrops, LENS_K = BodycamPass.LensK };
        double clock = 0, exposure = 1.6;
        string? time = null;
        var pass = new BodycamPass((double)input["w"]!, (double)input["h"]!, () => clock, () => time!);
        var meter = new Meter { IsAsync = (bool)input["isAsync"]! };
        var all = new List<object> { new { numbers = Numbers(pass) } };
        foreach (var s in input["steps"]!)
        {
            clock = (double)s["now"]!;
            meter.light = (int)s["light"]!;
            var answer = (string)s["answer"]!;
            if (meter.wait is var (buf, done) && answer != "")
            {
                meter.wait = null;
                if (answer == "ok") meter.Fill(buf);
                done(answer == "ok");
            }
            if ((bool)s["reset"]!) { pass.ResetExposure(); exposure = 1.6; }
            exposure = pass.MeasureExposure(meter, exposure, (double)s["dt"]!);
            time = (string?)s["time"];
            var p = s["p"]!.ToObject<PostParams>()!;
            p.smoke = s["smoke"]?.ToObject<PostParams.Smoke>();
            p.drops = s["drops"]?.ToObject<float[]>();
            pass.SetUniforms(p, exposure, (bool)s["bloom"]!);
            if (s["depth"] is JArray d) pass.SetDepth((double)d[0], (double)d[1], (double)d[2], (double)d[3]);
            all.Add(new { exposure, numbers = Numbers(pass), log = meter.log.ToArray() });
            meter.log.Clear();
        }
        return all;
    }
}
