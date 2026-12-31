using Newtonsoft.Json.Linq;
using PaidLeave.Online;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

/// Voice.cs with links, a microphone and a sound that answer only when the script says so.
class online_voice : IPart
{
    class Room : IRoom
    {
        public OnlinePage Page = null!;
        public string Id { get; set; } = "";
        public IReadOnlyList<RoomPlayer> Players { get; set; } = null!;
        public void Signal(string to, Json data) => Page.Say("signal", to, OnlinePage.Read(data.ToString()));
    }
    class Pc : IPeer
    {
        public online_voice Of = null!;
        public int N;
        public string State { get; set; } = "new";
        public Sdp Local { get; private set; } = null!;
        public Action<Json> OnIce { get; set; } = null!;
        public Action<object> OnTrack { get; set; } = null!;
        void Op(string what, JToken? d, Action<Sdp> yes, Action<Exception> no)
        {
            Of.page.Say("op", Of.ops.Count, N, what, d);
            Of.ops.Add((yes, no));
        }
        public void Talk(IMicStream mic) => Of.page.Say("talk", N);
        public void ListenOnly() => Of.page.Say("listen", N);
        public void CreateOffer(Action<Sdp> yes, Action<Exception> no) => Op("offer", null, yes, no);
        public void CreateAnswer(Action<Sdp> yes, Action<Exception> no) => Op("answer", null, yes, no);
        static JToken T(Json j) => j is null ? JValue.CreateNull() : OnlinePage.Read(j.ToString());
        public void SetLocal(Sdp d, Action yes, Action<Exception> no) { Local = d; Op("local", T(d.ToJson()), _ => yes(), no); }
        public void SetRemote(Sdp d, Action yes, Action<Exception> no) => Op("remote", T(d.ToJson()), _ => yes(), no);
        public void AddIce(Json c, Action yes, Action<Exception> no) => Op("ice", T(c), _ => yes(), no);
        public void Close() { Of.page.Say("close", N); State = "closed"; }
    }
    class Mic : IMicStream { public bool Enabled { get; set; } = true; }
    class Microphone : IMicrophone
    {
        public online_voice Of = null!;
        public bool Supported { get; set; }
        public void Ask(Action<IMicStream> yes, Action<Exception> no) { Of.page.Say("ask mic"); Of.asks.Add((yes, no)); }
    }
    class Speaker : IVoiceSpeaker
    {
        public OnlinePage Page = null!;
        public int N;
        public void Prox(double gain, double at, double slide) => Page.Say("prox", N, gain, at, slide);
        public void Muffle(double cutoff, double at, double slide) => Page.Say("muffle", N, cutoff, at, slide);
        public void Radio(double gain, double at, double slide) => Page.Say("radio", N, gain, at, slide);
        public void Place(double x, double y, double z) => Page.Say("place", N, x, y, z);
        public void Disconnect() => Page.Say("disconnect", N);
    }
    class Sound : IVoiceSound
    {
        public online_voice Of = null!;
        int speakers;
        public bool On { get; set; } = true;
        public double Time { get; set; }
        public bool Breaks;
        public Func<bool>? Live;
        public void Squelch(bool on) => Of.page.Say("squelch", on);
        public IVoiceSpeaker Attach(object voice, VoiceRoute route)
        {
            if (!On) return null!;
            Of.page.Say("attach", (string)voice, JToken.FromObject(route));
            return new Speaker { Page = Of.page, N = speakers++ };
        }
        public void AddMicToClip(IMicStream mic, Func<bool> live)
        {
            Live = live;
            Of.page.Say("clip", live());
            if (Breaks) throw new Exception("no clip");
        }
    }

    OnlinePage page = null!;
    List<(Action<Sdp> yes, Action<Exception> no)> ops = null!;
    List<(Action<IMicStream> yes, Action<Exception> no)> asks = null!;

    public object Run(string name, JToken input)
    {
        (page, ops, asks) = (new OnlinePage(), new(), new());
        var pcs = new List<Pc>();
        var worlds = 0;
        FakeWorld world = null!;
        Mic? mic = null;
        var typing = false;
        List<RoomPlayer> Players(JToken all) => all.Select(p => new RoomPlayer { Id = (string)p["id"]!, Name = (string)p["name"]!, Oi = (int)p["oi"]! }).ToList();
        var room = new Room { Page = page, Id = (string)input["my"]!, Players = new List<RoomPlayer> { new() { Id = (string)input["my"]!, Name = (string)input["name"]! } } };
        var sound = new Sound { Of = this };
        IPeer Link()
        {
            page.Say("pc", pcs.Count, input["ice"]);
            pcs.Add(new Pc { Of = this, N = pcs.Count });
            return pcs[^1];
        }
        var v = new Voice(room, new FakeRules(page), () => world, Link, new Microphone { Of = this, Supported = (bool)input["supported"]! }, sound, () => typing, () => (string)page.Ask("ring")!);
        var outs = new JArray();
        foreach (var e in input["steps"]!)
        {
            page.Log = new JArray();
            page.Answers = new Queue<JToken>(e["answers"]!);
            int At(string n) => (int)e[n]!;
            switch ((string)e["do"]!)
            {
                case "room": room.Players = Players(e["players"]!); break;
                case "start": v.Start(); break;
                case "stop": v.Stop(); break;
                case "sync": v.Sync(); break;
                case "sound": sound.On = (bool)e["on"]!; break;
                case "heard": v.OnSignal((string)e["from"]!, OnlinePage.Front(e["data"])); break;
                case "down": v.KeyDown((string)e["code"]!, (bool)e["repeat"]!); break;
                case "up": v.KeyUp((string)e["code"]!); break;
                case "blur": v.Blur(); break;
                case "typing": typing = (bool)e["on"]!; break;
                case "mute": v.Mute((string)e["id"]!, (bool)e["on"]!); break;
                case "volume": v.SetVolume((string)e["id"]!, e["v"]!.Type == JTokenType.String ? double.PositiveInfinity : (double)e["v"]!); break;
                case "mic":
                    if (!(bool)e["ok"]!) { asks[At("i")].no(new Exception("denied")); break; }
                    sound.Breaks = (bool)e["breaks"]!;
                    asks[At("i")].yes(mic = new Mic());
                    break;
                case "op":
                    if ((bool)e["ok"]!) ops[At("i")].yes(e["d"] is { } d ? Sdp.From(OnlinePage.Front(d)) : null!);
                    else ops[At("i")].no(new Exception("no"));
                    break;
                case "track": pcs[At("n")].OnTrack((string)e["voice"]!); break;
                case "address": pcs[At("n")].OnIce(OnlinePage.Front(e["c"])); break;
                case "state": pcs[At("n")].State = (string)e["state"]!; break;
                case "look":
                    sound.Time = (double)e["now"]!;
                    if (e["officers"]!.Type == JTokenType.Null) world = null!;
                    else
                    {
                        world = new FakeWorld { Name = "w" + ++worlds };
                        world.All = e["officers"]!.Select(o => new FakeOfficer
                        {
                            Pos = new V3((double)o["pos"]!["x"]!, 0, (double)o["pos"]!["z"]!), Alive = (bool)o["alive"]!, Crouch = (bool?)o["crouch"] ?? false,
                        }).ToList();
                        world.Officer = world.All[At("me")];
                    }
                    v.Update();
                    break;
                default: throw new Exception("no such event");
            }
            if (page.Answers.Count > 0) page.Say("the old code asked more here");
            outs.Add(new JObject
            {
                ["log"] = page.Log,
                ["state"] = new JObject
                {
                    ["mic"] = v.MicState.ToString().ToLowerInvariant(), ["selfMuted"] = v.SelfMuted, ["talking"] = v.Talking, ["trouble"] = v.Trouble(),
                    ["peers"] = new JArray(v.Info().Select(p => new JObject
                    {
                        ["id"] = p.Id, ["state"] = p.State, ["audio"] = p.Audio, ["radioOn"] = p.RadioOn, ["muted"] = p.Muted, ["volume"] = p.Volume,
                        ["mix"] = new JObject { ["prox"] = p.Mix.Prox, ["radio"] = p.Mix.Radio, ["cutoff"] = p.Mix.Cutoff },
                    })),
                    ["on"] = mic?.Enabled, ["live"] = sound.Live?.Invoke(), ["muted"] = v.Muted("p2"), ["volume"] = v.Volume("p3"),
                },
            });
        }
        return OnlinePage.Read(outs.ToString(Newtonsoft.Json.Formatting.None));
    }
}
