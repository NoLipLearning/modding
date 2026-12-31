using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using PaidLeave.Online;
using PaidLeave.Replay;

/// The small files of net/: lag, lan, sameScene, savedSeat, voiceMix, the addresses, and an input on the wire.
class online_small : IPart
{
    public object Run(string name, JToken x)
    {
        object got = name.Split(' ')[0] switch
        {
            "lag" => Lags(x), "lan" => Lans(name, x), "scenes" => Scenes(x), "seat" => Seats(x), "address" => Addresses(x), "wire" => Wires(x),
            "gain" => x.Select(d => VoiceMix.ProximityGain((double)d)).ToList(),
            "first" => x.Select(a => x.Select(b => VoiceMix.CallsFirst((string)a!, (string)b!)).ToList()).ToList(),
            "mixes" => x.Select(m =>
            {
                var r = m["volume"] is { } v
                    ? VoiceMix.TeammateMix((double)m["dist"]!, (bool)m["radio"]!, (bool)m["muted"]!, (bool)m["alive"]!, (bool)m["walled"]!, (double)v)
                    : VoiceMix.TeammateMix((double)m["dist"]!, (bool)m["radio"]!, (bool)m["muted"]!, (bool)m["alive"]!, (bool)m["walled"]!);
                return new { prox = r.Prox, radio = r.Radio, cutoff = r.Cutoff };
            }).ToList(),
            "ice" => x.Select(s => VoiceMix.IceConfig((string)s["url"]!, (string)s["user"]!, (string)s["pass"]!).ToString()).ToList(),
            "mic" => x.Select(b => VoiceMix.MicLevel(b.Select(v => (byte)v).ToArray())).ToList(),
            "trouble" => x.Select(t =>
            {
                var mic = Enum.Parse<MicState>((string)t["mic"]!, true);
                var peers = t["peers"]!.Select(p => ((string)p["name"]!, (string)p["state"]!)).ToList();
                return new[] { VoiceMix.VoiceTrouble(mic, peers, false), VoiceMix.VoiceTrouble(mic, peers) };
            }).ToList(),
            "numbers" => new object[] { VoiceMix.Near, VoiceMix.Far, VoiceMix.MuffledGain, VoiceMix.MuffledCutoff, VoiceMix.OpenCutoff, VoiceMix.HeardLevel, VoiceMix.Stun, Coop.BufferTarget, Coop.RejoinMs, Coop.RejoinTries, SavedSeats.SeatMs, Lan.LanPort, Lan.LanPortTries },
            _ => throw new Exception("no such case"),
        };
        return got as JToken ?? OnlinePage.Read(JsonConvert.SerializeObject(got));
    }

    static object Lags(JToken steps)
    {
        var m = new LagMeter();
        return steps.Select(s =>
        {
            switch ((string)s["do"]!)
            {
                case "pong": m.Pong((double)s["ms"]!, ServerLoad.From(OnlinePage.Front(s["load"]))); break;
                case "resync": m.Resync(); break;
                case "buffer": m.Buffer((int)s["n"]!); break;
            }
            var (x, last) = (m.Summary(), m.Last);
            var (p, v) = (x.Ping, x.Server);
            return new
            {
                last, ping = new { last = p.Last, avg = p.Avg, min = p.Min, max = p.Max, jitter = p.Jitter, samples = p.Samples },
                server = v == null ? null : new { tickMs = v.TickMs, tickMaxMs = v.TickMaxMs, busy = v.Busy, skipped = v.Skipped, rooms = v.Rooms },
                resyncs = x.Resyncs, buffered = x.Buffered, grade = x.Grade.ToString().ToLowerInvariant(), verdict = x.Verdict,
                text = Lag.Report(x, (string)s["room"]!, (int)s["players"]!, (double)s["when"]!, (double?)s["fps"]),
            };
        }).ToList();
    }

    static object Lans(string name, JToken x)
    {
        static object? Host(LanHost h) => h == null ? null : new { ip = h.Ip, port = h.Port };
        if (name == "lan hosts") return x.Select(h =>
        {
            var host = new LanHost { Ip = (string)h[0]!, Port = (int)h[1]! };
            return new[] { Lan.EncodeLan(host), Lan.LanCode(host, "waßz"), Lan.LanWs(host), Lan.LanPage(host, "WXYZ") };
        }).ToList();
        if (name == "lan nets") return x.Select(n => Host(Lan.DecodeLan((string)n!))).ToList();
        return x.Select(c => Lan.ReadJoinCode((string)c!) is { } r ? new { r.room, host = Host(r.host) } : null).ToList();
    }

    static object Scenes(JToken x)
    {
        var worlds = x.Select(w => w.Type == JTokenType.Null ? null : new FakeWorld
        {
            IncidentId = (string)w["id"]!, Seed = (double)w["seed"]!, Patrol = (bool)w["patrol"]!, T = (double)w["t"]!, EventCount = (int)w["n"]!,
        }).ToList();
        return worlds.Skip(1).Select(b => new object[] { worlds.Select(a => SameScene.Same(a, b)).ToList(), SameScene.EventsPast(b, true), SameScene.EventsPast(b, false) }).ToList();
    }

    static object Seats(JToken steps)
    {
        var page = new OnlinePage();
        var seats = new SavedSeats(page.Session, page.Local, page.Today, page.Dice);
        static SavedSeat Seat(JToken s) => new((string)s["code"]!, (string)s["name"]!, (string)s["key"]!, (bool)s["lobby"]!, OnlinePage.Front(s["mission"]), s["names"]?.Select(n => (string)n!));
        var outs = new JArray();
        foreach (var e in steps)
        {
            page.Log = new JArray();
            page.Answers = new Queue<JToken>(e["answers"]!);
            object? back = null;
            switch ((string)e["do"]!)
            {
                case "save": seats.SaveSeat(Seat(e["seat"]!)); break;
                case "clear": seats.ClearSeat(); break;
                case "saved":
                    if (seats.Saved() is { } s)
                        back = new JArray(s.Code, s.Name, s.Key, s.At, s.Lobby, s.Mission is { } m ? OnlinePage.Read(m.ToString()) : null, s.Names is { } n ? new JArray(n) : null);
                    break;
                case "key": back = seats.NewKey(); break;
                case "keep": seats.KeepForLater(Seat(e["seat"]!)); break;
                case "keepSaved": seats.KeepForLater(); break;
                case "take": back = seats.TakeLeft((string)e["code"]!, (string)e["name"]!); break;
                case "later": page.Date += (double)e["ms"]!; break;
                case "put": if ((string)e["store"]! == "local") page.Local.All["plpd.seatLeft"] = (string)e["text"]!; else page.Session.All["plpd.seat"] = (string)e["text"]!; break;
                case "broken": page.Local.Broken = page.Session.Broken = (bool)e["on"]!; break;
            }
            outs.Add(new JObject { ["log"] = page.Log, ["back"] = back == null ? JValue.CreateNull() : JToken.FromObject(back) });
        }
        return OnlinePage.Read(outs.ToString());
    }

    static object Addresses(JToken x)
    {
        Server.Online = (string)x["online"]!;
        return x["places"]!.Select(p =>
        {
            var a = new PageAddress { Href = (string)p["href"]!, Protocol = (string)p["protocol"]!, Host = (string)p["host"]!, Hostname = (string)p["hostname"]!, Search = (string)p["search"]! };
            var o = new List<string?> { Server.Url(a), Server.Url(a, "same-origin"), Server.Url(a, ""), Server.Url(a), a.Href != "" ? Server.JoinLink("WXYZ", a) : null };
            Server.Use("ws://picked/ws");
            o.Add(Server.Url(a));
            Server.Use(null);
            return o;
        }).ToList();
    }

    static object Wires(JToken x) => new JArray(x.Select(i =>
    {
        var w = WireInput.To(FakeRules.Input(i));
        var text = w.ToJson().ToString();
        return new JArray(text, FakeRules.Inputs(new[] { WireInput.Read(PaidLeave.Front.Json.Parse(text)).From() })[0], WireInput.To(w.From()).ToJson().ToString());
    }));
}
