using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

/// The class carries the part's name; the one under test is PaidLeave.Replay.Frames.
class frames : IPart
{
    public object Run(string name, JToken input)
    {
        var all = Json.Read<List<Frame>>(input["frames"]!.ToString());
        return input["ts"]!.Select(t =>
        {
            var f = Frames.At(all, (double)t);
            return new { i = Frames.Index(all, (double)t), f, s = Frames.AtShot(f) };
        }).ToList();
    }
}
