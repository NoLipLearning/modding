using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using PaidLeave.Online;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

/// net/coop.ts: one player's whole evening, event by event, with every message, question to the rules and change of state.
class online_coop : IPart
{
    public object Run(string name, JToken input)
    {
        var page = new OnlinePage();
        var rules = new FakeRules(page);
        rules.Incidents = input["incidents"]!.Select(x => (string)x!).ToHashSet();
        rules.Levels = input["levels"]!.Select(x => (string)x!).ToHashSet();
        var (watching, leaves, junk) = (false, (bool)input["leaves"]!, false);
        Coop coop = null!;
        static string Id(object? o) => o is FakeWorld w ? w.Name : o is FakeShift s ? s.Name : null!;
        static string Low(object e) => e.ToString()!.ToLowerInvariant();
        var hooks = new CoopHooks
        {
            OnRoom = () => page.Say("room"),
            OnStart = (w, me) => page.Say("start", Id(w), me),
            OnStartShift = (s, me) => page.Say("startShift", Id(s), me),
            OnShift = s => page.Say("shift", Id(s)),
            OnWorld = w => page.Say("world", Id(w)),
            OnError = t => page.Say("error", junk ? "*" : t),
            OnClose = () => page.Say("closed", coop.Rejoining),
            OnWatch = s => page.Say("watch", s == null ? null : JToken.FromObject(s, JsonSerializer.Create(PaidLeave.Replay.Json.How))),
            Watching = () => { page.Say("watching?"); return watching; },
            OnEnd = () => page.Say("end"),
            OnStranded = why => { page.Say("stranded", Low(why)); if (leaves && why == Stranded.Gone) coop.Leave(); },
            OnSignal = (from, data) => page.Say("signal", from, data is null ? null : OnlinePage.Read(data.ToString())),
        };
        if ((bool?)input["bare"] == true) hooks = new CoopHooks();
        Coop Make() => new(hooks, rules, page.Dial, page.Clock, new SavedSeats(page.Session, page.Local, page.Today, page.Dice), () => (string)input["url"]!, (double)input["rejoinMs"]!);
        coop = Make();

        JToken State()
        {
            var s = coop.Lag.Summary();
            return new JObject
            {
                ["status"] = Low(coop.Status), ["code"] = coop.Code, ["id"] = coop.Id, ["host"] = coop.IsHost, ["me"] = coop.Me, ["names"] = new JArray(coop.Names),
                ["players"] = new JArray(coop.Players.Select(p => new JObject { ["id"] = p.Id, ["name"] = p.Name, ["host"] = p.Host, ["oi"] = p.Oi, ["ping"] = coop.PingOf(p.Id) })),
                ["mission"] = coop.Mission is null ? JValue.CreateNull() : OnlinePage.Read(coop.Mission.ToString()),
                ["world"] = Id(coop.World), ["shift"] = Id(coop.Shift), ["film"] = (string)coop.World?.Frames!, ["callFilm"] = (string)coop.Shift?.Call?.Frames!,
                ["films"] = coop.Shift == null ? JValue.CreateNull() : new JArray(coop.Shift.Calls.Select(c => (string)c.Recording)),
                ["ping"] = coop.PingMs, ["buffered"] = coop.Buffered, ["rejoining"] = coop.Rejoining, ["drop"] = coop.InLobbyDrop, ["stepIn"] = coop.CanStepIn,
                ["lag"] = new JArray(s.Ping.Last, s.Ping.Avg, s.Ping.Min, s.Ping.Max, s.Ping.Jitter, s.Ping.Samples, s.Resyncs, s.Buffered, Low(s.Grade), s.Verdict, s.Server?.TickMs ?? -1, s.Server?.Rooms ?? -1),
            };
        }

        object? Do(JToken e)
        {
            var sock = e["n"] is { } n ? page.Sockets[(int)n] : null;
            switch ((string)e["do"]!)
            {
                case "host": coop.Host((string)e["name"]!, OnlinePage.Front(e["pick"])); break;
                case "join": coop.Join((string)e["code"]!, (string)e["name"]!); break;
                case "start": coop.Start(OnlinePage.Front(e["pick"])); break;
                case "stop": coop.Stop(); break;
                case "stepOut": coop.StepOut(); break;
                case "stepIn": coop.StepIn(); break;
                case "leave": coop.Leave(); break;
                case "comeBack": return coop.ComeBack();
                case "input": coop.SendInput(FakeRules.Input(e["input"]!)); break;
                case "pump": coop.Pump(); break;
                case "predicted": return coop.Predicted() is { } o ? new { o.Pos.x, o.Pos.z } : null;
                case "since": return coop.SinceTick();
                case "watch": coop.Watch(PaidLeave.Replay.Json.Read<WatchState>(e["state"]!.ToString())); break;
                case "say": coop.Signal((string)e["to"]!, OnlinePage.Front(e["data"])); break;
                case "ring": page.Alarms.Ring((double)e["now"]!); break;
                case "opened": sock!.State = 1; sock.OnOpen(); break;
                case "msg": junk = (bool?)e["junk"] == true; sock!.OnMessage((string)e["data"]!); junk = false; break;
                case "cut": sock!.State = 3; sock.OnClose((int)e["code"]!); break;
                case "reload": page.Forget(); page.Date += (double)e["later"]!; coop = Make(); break;
                case "watching": watching = (bool)e["on"]!; break;
                case "store": page.Session.Broken = page.Local.Broken = (bool)e["broken"]!; break;
                case "film": ((FakeShift)coop.Shift).All[(int)e["i"]!].Recording = (string)e["rec"]!; break;
                default: throw new Exception("no such event: " + e["do"]);
            }
            return null;
        }

        var outs = new JArray();
        string was = null!;
        foreach (var e in input["steps"]!)
        {
            page.Log = new JArray();
            page.Answers = new Queue<JToken>(e["answers"]!);
            object? back;
            try { back = Do(e); }
            catch (FakeRules.Broke b) { back = "threw " + b.Message; }
            if (page.Answers.Count > 0) page.Say("the old code asked more here");
            var now = State();
            var text = now.ToString(Formatting.None);
            outs.Add(new JObject { ["log"] = page.Log, ["back"] = back == null ? JValue.CreateNull() : JToken.FromObject(back), ["state"] = text == was ? "same" : now });
            was = text;
        }
        // Read back, so that a missing text and a null are one and the same, as in the old file.
        return OnlinePage.Read(outs.ToString(Formatting.None));
    }
}
