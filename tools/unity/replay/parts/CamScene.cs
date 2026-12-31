using System.Runtime.InteropServices;
using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

/// Reads a scene that camTown.mjs wrote down.
static class CamTown
{
    static T[]? Numbers<T>(JToken? t) where T : struct => t == null || t.Type == JTokenType.Null ? null : MemoryMarshal.Cast<byte, T>(Convert.FromBase64String((string)t!)).ToArray();
    public static SceneThing Read(JToken scene)
    {
        var shapes = scene["shapes"]!.Select(s => new SceneShape
        {
            positions = Numbers<float>(s["positions"])!, index = Numbers<int>(s["index"]), kind = (string)s["kind"]!,
            start = (int)s["range"]![0]!, count = (int?)s["range"]![1] ?? SceneShape.All,
            groups = s["groups"]!.Select(g => new SceneShape.Group { start = (int)g[0]!, count = (int)g[1]!, material = (int)g[2]! }).ToList(),
        }).ToList();
        SceneThing One(JToken t)
        {
            var o = new SceneThing { name = (string)t["name"]!, type = (string)t["type"]!, visible = (bool)t["visible"]!, layers = (uint)t["layers"]!, world = t["world"]!.Select(x => (double)x).ToArray() };
            if (t["shape"] != null)
            {
                o.shape = shapes[(int)t["shape"]!];
                o.several = (bool)t["several"]!;
                o.sides = t["sides"]!.Select(x => (SceneThing.Side)(int)x).ToArray();
                o.colour = (string)t["colour"]!;
                o.copies = Numbers<float>(t["copies"]);
                o.posed = t["posed"]?.Select(x => (double)x).ToArray();
            }
            foreach (var u in t["under"]!) o.Add(One(u));
            return o;
        }
        return One(scene["tree"]!);
    }
}

class CamScene : IPart
{
    public object Run(string name, JToken input)
    {
        if (name == "tags") return CamKit.All(input.Select(t => FixedCams.SecurityTag((string)(t[0] as JObject)?["id"]!, (string)(t[0] as JObject)?["address"]!, (string)t[1]!)).ToList());
        if (name == "falls") return input.Select(t => FixedCams.Fall((double)t["x"]!, (double)t["z"]!, (double)t["yaw"]!)).ToList();
        var root = CamTown.Read(input["scene"]!);
        var all = root.Everything().ToList();
        List<int> Gone() => all.Select((o, i) => o.visible ? -1 : i).Where(i => i >= 0).ToList();
        var cut = new Cutaway(root);
        var cuts = input["steps"]!.Select(s =>
        {
            if ((string)s["what"]! == "clear") cut.Clear(CamKit.V(s["cam"]!), s["targets"]!.Select(CamKit.V).ToList());
            else cut.Again();
            var mid = Gone();
            if ((bool)s["twice"]!) cut.Again();
            cut.Restore();
            return new { mid, after = Gone() };
        }).ToList();
        return CamKit.All(new { cuts, shots = input["places"]!.Select(p => FixedCams.PlaceSecurityCam(root, p.Select(CamKit.V).ToList())).ToList() });
    }
}
