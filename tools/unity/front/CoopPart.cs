using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The co-op screen and what belongs to it (parts/coop.mjs).
static class CoopPart
{
    static void Say(params object[] all) => PressPlay.Log.Add(string.Join(" ", all.Select(a => a is bool b ? Js.Str(b) : a is double d ? Js.Str(d) : (string)a)));
    static List<(string id, string name)> People(Json j) => j.Items.Select(p => (p["id"].Text, p["name"].Text)).ToList();

    sealed class Room : ICoop
    {
        public Json Is, Pings = Json.Object();
        public readonly List<Action<bool>> Asked = new List<Action<bool>>();
        string chosen;
        public string Status => Is["status"].Text;
        public string Code => Is["code"].Text;
        public string Id => Is["id"].Text;
        public IReadOnlyList<(string id, string name)> Players => People(Is["players"]);
        public bool IsHost => Is["isHost"].IsTrue;
        public bool CanStepIn => Is["canStepIn"].IsTrue;
        public double? PingOf(string id) => Pings[id]?.Number;
        public IReadOnlyList<string> Names => Is["names"].Items.Select(n => n.Text).ToList();
        public double PingMs => Is["pingMs"].Number;
        public string ServerUrl() => chosen ?? "wss://critical-incident.onrender.com/ws";
        public void UseServer(string url) => chosen = url;
        public string JoinLink(string code) => "https://critical-incident.onrender.com/?room=" + code;
        public void Health(string url, Action<bool> then)
        {
            Say("get", url);
            // Whoever waited 8 seconds is not answered any more.
            var by = Clock.Now + 8000;
            Asked.Add(then);
            Clock.SetTimeout(() => Asked.Remove(then), by - Clock.Now);
        }
    }
    sealed class Heard : ICoopActions
    {
        public Func<string> Url;
        public Settings Settings;
        public bool Found;
        readonly Dictionary<string, bool> muted = new Dictionary<string, bool>();
        readonly Dictionary<string, double> volume = new Dictionary<string, double>();
        public void Host(string name) => Say("host", name, Url());
        public void Join(string code, string name) => Say("join", code, name, Url());
        public void Start() => Say("start", Url());
        public void StartShift() => Say("startShift", Url());
        public void StartRoam() => Say("startRoam", Url());
        public void StartHorde() => Say("startHorde", Url());
        public void StartMarch() => Say("startMarch", Url());
        public bool HordeFound() => Found;
        public void StepIn() => Say("stepIn", Url());
        public void Leave() => Say("leave", Url());
        public void Save() => Say("save", Settings.Name);
        public void Mute(string id, bool on) { Say("mute", id, on); muted[id] = on; }
        public bool Muted(string id) => muted.TryGetValue(id, out var m) && m;
        public void SetVolume(string id, double v) { Say("volume", id, v); volume[id] = v; }
        public double Volume(string id) => volume.TryGetValue(id, out var v) ? v : 1;
    }
    sealed class Mic : IMicInput
    {
        public string State = "asking";
        readonly List<(Action<IMicStream> yes, Action no)> asking = new List<(Action<IMicStream>, Action)>();
        readonly List<Stream> open = new List<Stream>();
        sealed class Stream : IMicStream
        {
            public Mic Of;
            public double Level;
            public void Last(byte[] to) => Array.Fill(to, (byte)Math.Max(0, Math.Min(255, Math.Floor(128 * (1 + (double)(float)Level)))));
            public void Close()
            {
                Of.open.Remove(this);
                if (Of.open.Count == 0 && Of.asking.Count == 0) Say("mic close");
            }
        }
        public void Open(Action<IMicStream> yes, Action no)
        {
            asking.Add((yes, no));
            if (open.Count == 0) Say("mic open");
        }
        public void Hearken()
        {
            if (State == "asking") return;
            var all = asking.ToList();
            asking.Clear();
            var given = new List<Action>();
            foreach (var (yes, no) in all)
            {
                if (State != "on") { given.Add(no); continue; }
                var s = new Stream { Of = this };
                open.Add(s);
                given.Add(() => yes(s));
            }
            foreach (var f in given) f();
        }
        /// Whoever gets the microphone only now has not heard this yet.
        public void Hear(double v)
        {
            foreach (var s in open) s.Level = v;
            Hearken();
        }
    }
    sealed class Server : ILanServer
    {
        public Action<LanUi.Host, string> Then;
        public void HostLan(Action<LanUi.Host, string> then) { Say("host lan"); Then = then; }
        public void StopLan() => Say("stop lan");
    }
    sealed class VoiceIs : IVoiceState
    {
        public Json Is;
        public string MicState => Is["micState"].Text;
        public bool SelfMuted => Is["selfMuted"].IsTrue;
        public bool Talking => Is["talking"].IsTrue;
        public string Trouble() => Is["trouble"].Text;
    }

    public static string Run(string text)
    {
        var room = new Room { Is = Json.Parse("{\"status\":\"idle\",\"code\":\"\",\"id\":\"a\",\"players\":[],\"isHost\":false,\"canStepIn\":false}") };
        var settings = new Settings { Name = "Eddie" };
        var heard = new Heard { Url = room.ServerUrl, Settings = settings };
        var mic = new Mic();
        var server = new Server();
        CoopPanelUi panel = null;
        El box = null;
        return PressPlay.Run(text, _ =>
        {
            box = Doc.El("div");
            box.Id = "more";
            Doc.Body.Append(box);
        }, new Dictionary<string, Action<IReadOnlyList<Json>>>
        {
            ["panel"] = a => panel = new CoopPanelUi(room, settings, heard, mic, a[0].IsTrue ? server : null),
            ["room"] = a =>
            {
                (room.Is, room.Pings, heard.Found) = (a[0], a[0]["pings"], a[1].IsTrue);
                panel.Refresh();
            },
            ["pings"] = a => room.Pings = a[0],
            ["status"] = a => panel.Status(a[0].Text),
            ["lan"] = a =>
            {
                // A promise answers once.
                var then = server.Then;
                server.Then = null;
                if (then == null) return;
                if (a[0]["ok"].IsTrue) then(new LanUi.Host(a[0]["ip"].Text, a[0]["port"].Number), null);
                else then(null, a[0]["why"].Text);
            },
            ["answer"] = a =>
            {
                if (room.Asked.Count == 0) return;
                var one = room.Asked[0];
                room.Asked.RemoveAt(0);
                one(a[0].Text == "ok");
            },
            ["mic"] = a => { mic.State = a[0].Text; mic.Hearken(); },
            ["hear"] = a => mic.Hear(a[0].Number),
            ["game"] = a => CoopOnlineUi.OnlineGame = a[0].Text,
            ["online"] = a =>
            {
                var e = Doc.El("p");
                box.Append(e);
                _ = new CoopOnlineUi(e, () => a[0].Text, room.Health, a[1].Number, a[2].IsNumber ? (int)a[2].Number : (int?)null);
            },
            ["health"] = a => Say(CoopOnlineUi.HealthUrl(a[0].Text)),
            ["code"] = a =>
            {
                var (code, host) = LanUi.ReadJoinCode(a[0].Text);
                Say(code == null ? "null" : Json.Object(("room", code), ("host", host == null ? Json.Null : Json.Object(("ip", host.Ip), ("port", host.Port)))).ToString());
            },
            ["encode"] = a =>
            {
                var h = new LanUi.Host(a[0].Text, a[1].Number);
                Say(LanUi.Encode(h), LanUi.Code(h, "abcd"));
            },
            ["word"] = a =>
            {
                var (says, grade) = VoiceUi.PingWord(a[0].IsNumber ? a[0].Number : (double?)null);
                Say(Json.Object(("text", says), ("grade", grade)).ToString());
            },
            ["lag"] = a => LagPanelUi.Render(Doc.ById("pauseLagBox"), a[0]),
            ["line"] = a => Say(CoopHudUi.Text(new Room { Is = a[0] }, new VoiceIs { Is = a[1] })),
        });
    }
}
