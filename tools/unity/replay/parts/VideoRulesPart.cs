using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

/// Replay/Player/VideoRules.cs, asked what the incident video asks it.
class videoRules : IPart
{
    public object Run(string name, JToken input)
    {
        if ((string)input["do"]! == "words")
        {
            var words = new VideoRules(null);
            var events = Json.Read<List<Ev>>(input["events"]!.ToString());
            return new
            {
                papers = input["reviews"]!.Select(r => { var h = words.HeadlineFor((JObject)r); return new[] { h.paper, h.headline, h.sub }; }).ToList(),
                muck = new JArray(input["times"]!.Select(t => words.MuckAt(events, 0, (double)t) is { } m ? JObject.FromObject(m) : (JToken)JValue.CreateNull())),
            };
        }
        var rules = new VideoRules(GameFiles.Calls);
        var rec = Json.Read<Recording>(input["rec"]!.ToString());
        var call = rules.Open(rec);
        return new JObject
        {
            ["call"] = new JObject
            {
                ["title"] = call.title, ["intro"] = call.intro, ["caption"] = call.caption, ["tag"] = call.securityTag == null ? JValue.CreateNull() : new JValue(call.securityTag), ["targets"] = call.swarmTargets ?? JValue.CreateNull(),
                ["props"] = new JArray(call.props.Select(p => new JArray(p.id, p.model, p.pos.x, p.pos.y, p.pos.z, p.rotY))),
                ["doors"] = new JArray(call.doors.Select(d => new JArray(d.id, d.kind, d.hinge.x, d.hinge.y, d.hinge.z))),
            },
            ["plan"] = JToken.Parse(Json.Write(rules.BuildPlan(rec, (JObject)input["review"]!, call.intro, input["avoid"]!.ToObject<List<string>>()!, call))),
            ["sees"] = new JArray(input["looks"]!.Select(l =>
            {
                var f = rec.frames[(int)l[0]!];
                var si = (int)l[1]!;
                return rules.CameraSees(call, f, l[2]!.ToObject<V3>(), si == 0 ? f.driver : f.extras[si - 1], (string)l[3]!);
            })),
            ["ground"] = new JArray(input["spots"]!.Select(s => call.surfaceAt((double)s[0]!, (double)s[1]!))),
        };
    }
}
