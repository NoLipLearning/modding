using Newtonsoft.Json;
using Newtonsoft.Json.Converters;
using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

class CamVideo : IPart
{
    static readonly JsonSerializer Names = JsonSerializer.Create(new JsonSerializerSettings { Converters = { new StringEnumConverter() } });
    public object Run(string name, JToken input)
    {
        if (input["frames"] != null)
        {
            var frames = Json.Read<List<Frame>>(input["frames"]!.ToString());
            return CamKit.All(input["ts"]!.Select(t => new { mount = DogCam.Mount(frames, (double)t), shot = DogCam.Shot(frames, (double)t) }).ToList());
        }
        var shot = Json.Read<Ev>(input["shot"]!.ToString());
        var was = Json.Read<List<Ev>>(input["was"]!.ToString());
        var queue = was.ToList();
        var props = new BulletProps();
        return JToken.FromObject(input["elapsed"]!.Select(e =>
        {
            var pose = BulletCam.At(shot, (double)e, (double)input["hold"]!);
            if (pose == null) return null;
            props.Update(pose);
            var took = BulletCam.TakeImpact(queue, shot, pose);
            return new { pose, props = JToken.FromObject(props.root, Names), took = took == null ? -1 : was.IndexOf(took), left = queue.Count };
        }).ToList());
    }
}
