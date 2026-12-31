using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

/// A sound that only writes down what it is told, as in replayvoices.mjs.
class replayvoices : IPart, IReplaySound
{
    JArray log = new();
    Dictionary<string, int> asked = new();
    Dictionary<Ev, int> number = new();
    int clips;
    void Say(params object?[] a) => log.Add(new JArray(a.Select(x => x switch
    {
        null => JValue.CreateNull(),
        V3 v => new JArray(v.x, v.y, v.z),
        double d when double.IsPositiveInfinity(d) => "Infinity",
        _ => JToken.FromObject(x),
    }).ToArray()));

    class Clip : IReplayClip
    {
        public required replayvoices all;
        public int id;
        public void Stop() => all.Say("stop", id);
        public void Level(double k) => all.Say("level", id, k);
    }
    public IReplayClip Play(string text, string voice, double volume, double? muffle, double rate, V3? at, double skip, string slot, Ev how, double within)
    {
        asked[text] = asked.GetValueOrDefault(text) + 1;
        var there = text.Length % 23 != 0 && asked[text] > text.Length % 7 * 2;
        Say("play", text, voice, volume, muffle, rate, at, skip, slot, number[how], within, there);
        return there ? new Clip { all = this, id = clips++ } : null!;
    }
    public void Fetch(string text, string voice, string slot, Ev how)
    {
        asked[text] = asked.GetValueOrDefault(text) + 1;
        Say("fetch", text, voice, slot, number[how]);
    }

    public object Run(string name, JToken input)
    {
        var rec = Json.Read<Recording>(input["rec"]!.ToString());
        (asked, clips) = (new(), 0);
        number = rec.events.Select((e, i) => (e, i)).ToDictionary(x => x.e, x => x.i);
        var voices = new ReplayVoices(this,
            l => (l.voice == "officer" && (l.e.oi ?? 0) == 0 ? null : new V3(l.from, 1.5, l.to), 1 / (1 + l.from / 50)),
            e => e.type == "cmd" && e.text.Length % 5 == 0);
        var o = new JArray();
        foreach (var x in input["todo"]!)
        {
            log = new JArray();
            if ((string)x[0]! == "load") voices.Load(rec);
            else if ((string)x[0]! == "stop") voices.Stop();
            else voices.Update((double)x[1]!, (bool)x[2]!, (bool)x[3]!, (bool)x[4]!);
            o.Add(log);
        }
        var lines = ReplayVoices.Lines(rec).Select(l => new JObject
        {
            ["from"] = l.from, ["to"] = l.to, ["cut"] = l.cut, ["e"] = number[l.e], ["voice"] = l.voice, ["slot"] = l.slot ?? (JToken)JValue.CreateNull(), ["radio"] = l.radio,
        });
        return new JObject { ["lines"] = new JArray(lines), ["heardAt"] = new JArray(rec.events.Select(e => voices.HeardAt(e) is { } t ? (JToken)t : JValue.CreateNull()).ToArray()), ["out"] = o };
    }
}
