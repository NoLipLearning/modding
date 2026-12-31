using Newtonsoft.Json.Linq;
using PaidLeave.Online;
using Json = PaidLeave.Front.Json;

/// Lines.cs, Clock.cs and Links.cs against the bridge files they replace.
class online_lines : IPart
{
    class Net : ILineHost
    {
        public Action<object?[]> Say = null!;
        public readonly Dictionary<int, Queue<(string text, double waited)>> Inbox = new();
        int lines;
        public double Waited { get; private set; }
        public int Open(string url) { Say(new object?[] { "open", url }); return ++lines; }
        public void Send(int id, string text) => Say(new object?[] { "send", id, text });
        public void Close(int id, int code, string why) => Say(new object?[] { "close", id, code, why });
        public string Take(int id)
        {
            if (!Inbox.TryGetValue(id, out var q) || !q.TryDequeue(out var m)) { Waited = 0; return null!; }
            Waited = m.waited;
            return m.text;
        }
    }
    class Host : ILinkHost
    {
        public Action<object?[]> Say = null!;
        public readonly Queue<string> News = new();
        public bool Refuse;
        void Tell(params object?[] a) => Say(a);
        public void Open(int id, string servers) => Tell("link", id, servers);
        public void Talk(int id) => Tell("Talk", id);
        public void Listen(int id) => Tell("Listen", id);
        public void Offer(int id, int ask) => Tell("Offer", id, ask);
        public void Answer(int id, int ask) => Tell("Answer", id, ask);
        public void Local(int id, int ask, string type, string sdp) => Tell("Local", id, ask, type, sdp);
        public void Remote(int id, int ask, string type, string sdp) => Tell("Remote", id, ask, type, sdp);
        public bool Ice(int id, string candidate, string mid, int line) { Tell("Ice", id, candidate, mid, line); return !Refuse; }
        public string Take() => News.TryDequeue(out var s) ? s : null!;
        public void Close(int id) => Tell("Close", id);
    }

    public object Run(string name, JToken steps)
    {
        var page = new OnlinePage();
        void Say(params object?[] a) => page.Say(a);
        var clock = new Alarms { Fault = e => Say("fault", e.Message) };
        var (net, host) = (new Net { Say = Say }, new Host { Say = Say });
        var links = new Links(host);
        var socks = new List<Line>();
        var pcs = new List<IPeer>();
        var alarms = new List<int>();
        double Now() => clock.Now / 1000;
        static JToken Desc(Sdp d) => d == null ? JValue.CreateNull() : new JObject { ["type"] = d.Type, ["sdp"] = d.Text };

        void Do(JToken e)
        {
            int At(string n) => (int)e[n]!;
            switch ((string)e["do"]!)
            {
                case "dial":
                {
                    var (s, n) = (new Line(net, clock, (string)e["url"]!, "53f1d7"), socks.Count);
                    socks.Add(s);
                    s.OnOpen = () => Say("opened", n, Now());
                    s.OnMessage = m => { Say("message", n, m, Now()); if (m == "break") throw new Exception("hearing it broke"); };
                    s.OnClose = code => Say("closed", n, code, Now());
                    break;
                }
                case "send":
                    try { socks[At("n")].Send((string)e["text"]!); }
                    catch (InvalidOperationException) { Say("too early"); }
                    break;
                case "close": socks[At("n")].Close(); break;
                case "comes":
                    if (!net.Inbox.TryGetValue(At("id"), out var q)) net.Inbox[At("id")] = q = new();
                    q.Enqueue(((string)e["text"]!, (double)e["waited"]!));
                    break;
                case "ring": clock.Ring((double)e["now"]!); break;
                case "alarm":
                {
                    var n = alarms.Count;
                    void F()
                    {
                        Say("rang", n, Now());
                        if ((string)e["then"]! == "break") throw new Exception("alarm " + n);
                        if ((string)e["then"]! == "stop") clock.Stop(alarms[At("other")]);
                        if ((string)e["then"]! == "again") clock.After(0, () => Say("rang again", n));
                    }
                    alarms.Add((bool)e["every"]! ? clock.Every((double)e["ms"]!, F) : clock.After((double)e["ms"]!, F));
                    break;
                }
                case "quiet": clock.Stop(alarms[At("n")]); break;
                case "link":
                {
                    var (pc, n) = (links.Open(OnlinePage.Front(e["ice"])), pcs.Count);
                    pcs.Add(pc);
                    pc.OnIce = c => Say("address", n, OnlinePage.Read(c.ToString()));
                    pc.OnTrack = t => Say("track", n, ((LinkVoice)t).Line);
                    if ((bool)e["mic"]!) pc.Talk(null!); else pc.ListenOnly();
                    break;
                }
                case "ask":
                {
                    var (n, what) = (At("n"), (string)e["what"]!);
                    var pc = pcs[n];
                    void Yes(Sdp d) => Say("yes", n, what, Desc(d));
                    void Done() => Say("yes", n, what, null);
                    void No(Exception x) => Say("no", n, what, x.Message);
                    var d = Sdp.From(OnlinePage.Front(e["d"]));
                    if (what == "offer") pc.CreateOffer(Yes, No);
                    if (what == "answer") pc.CreateAnswer(Yes, No);
                    if (what == "local") pc.SetLocal(d, Done, No);
                    if (what == "remote") pc.SetRemote(d, Done, No);
                    if (what == "ice") { host.Refuse = (bool)e["refuse"]!; pc.AddIce(OnlinePage.Front(e["c"]), Done, No); }
                    break;
                }
                case "hangUp": pcs[At("n")].Close(); break;
                case "news": host.News.Enqueue(e["news"]!.ToString(Newtonsoft.Json.Formatting.None)); links.Hear(); break;
            }
        }
        var outs = new JArray();
        foreach (var e in steps)
        {
            page.Log = new JArray();
            Do(e);
            outs.Add(new JObject
            {
                ["log"] = page.Log, ["clock"] = Now(), ["lines"] = new JArray(socks.Select(s => s.ReadyState)),
                ["links"] = new JArray(pcs.Select(p => new JArray(p.State, Desc(p.Local)))),
            });
        }
        return OnlinePage.Read(outs.ToString());
    }
}
