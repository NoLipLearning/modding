using Newtonsoft.Json.Linq;
using PaidLeave.Talk;

class talkWords : IPart
{
    /// The examples in the order the old file has them; the .mjs reads them out of it.
    static readonly string[] Examples =
        ((IEnumerable<(string, string)>)typeof(Intent).GetField("Examples", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)!.GetValue(null)!)
        .SelectMany(e => new[] { e.Item1, e.Item2 }).ToArray();

    public static JObject Of(Verdict v) => v.kind switch
    {
        "match" => new JObject { ["kind"] = v.kind, ["action"] = v.action, ["guess"] = v.guess },
        "menu" => new JObject { ["kind"] = v.kind, ["options"] = new JArray(v.options) },
        _ => new JObject { ["kind"] = v.kind },
    };

    public object Run(string name, JToken input)
    {
        if (name == "scary") return Intent.Scary.ToList();
        if (name == "examples") return input.Select(x => (string)x!).SequenceEqual(Examples) ? new JObject() : new JArray(Examples);
        if (name.StartsWith("ladder"))
        {
            var ok = input["ok"]!.Select(x => (string)x!).ToHashSet();
            return new JArray(input["some"]!.Select((x, k) =>
            {
                var s = (string)x!;
                return new JObject
                {
                    ["v"] = Of(Intent.Interpret(s, ok.Contains, k % 3)),
                    ["g"] = new JArray(Intent.Guesses(s, ok.Contains, 1 + k % 4).Select(g => new JObject { ["action"] = g.action, ["score"] = g.score })),
                    ["p"] = Intent.PhraseScore(s, Examples[k % Examples.Length]),
                };
            }));
        }
        return new JArray(input.Select(x =>
        {
            var s = (string)x!;
            return new JArray(VoiceCommands.Normalize(s), name == "letters" ? null : VoiceCommands.MatchVoice(s), string.Join(" ", VoiceCommands.MatchVoiceAll(s)));
        }));
    }
}
