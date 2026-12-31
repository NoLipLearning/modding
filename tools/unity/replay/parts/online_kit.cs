using System.Reflection;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using PaidLeave.Online;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

/// The C# side of parts/online/old.mjs: the same page and the same rules, which answer what the old ones answered. Every question
/// and everything the page is asked goes into `Log`, to be laid beside the old one.
class OnlinePage
{
    public JArray Log = new();
    public Queue<JToken> Answers = new();
    public Alarms Alarms = new();
    public readonly Stores Session, Local;
    public readonly Clocks Clock;
    public readonly List<Sock> Sockets = new();
    public readonly Dictionary<string, object> Known = new();
    public readonly Dictionary<string, double?> Films = new();
    public double Date = 1767225600000;

    public OnlinePage()
    {
        (Session, Local, Clock) = (new Stores(this, "session"), new Stores(this, "local"), new Clocks(this));
        Forget();
    }
    /// The page is loaded again: its alarms are gone, the time and the stores are not.
    public void Forget()
    {
        var now = Alarms.Now / 1000;
        Alarms = new Alarms { Fault = e => throw new Exception("an alarm broke", e) };
        Alarms.Ring(now);
    }
    public double Today() => Date + Math.Floor(Alarms.Now);
    public void Say(params object?[] a) => Log.Add(new JArray(a.Select(x => x as JToken ?? (x is null ? JValue.CreateNull() : JToken.FromObject(x))).ToArray()));
    public JToken Ask(params object?[] a)
    {
        Say(a);
        if (Answers.Count == 0) throw new Exception("the old code did not ask this: " + string.Join(" ", a));
        var r = Answers.Dequeue();
        return r is JObject o && o["throws"] is { } why ? throw new FakeRules.Broke((string)why!) : r;
    }
    public byte[] Dice(int n) => Ask("dice", n).Select(x => (byte)x).ToArray();
    public ISocket Dial(string url)
    {
        Say("dial", url);
        var s = new Sock { Page = this, N = Sockets.Count };
        Sockets.Add(s);
        return s;
    }

    public class Sock : ISocket
    {
        public OnlinePage Page = null!;
        public int N, State;
        public int ReadyState => State;
        public Action OnOpen { get; set; } = null!;
        public Action<string> OnMessage { get; set; } = null!;
        public Action<int> OnClose { get; set; } = null!;
        public void Send(string text) => Page.Say("send", N, text);
        public void Close() { Page.Say("hang up", N); State = 2; }
    }
    public class Stores : IStore
    {
        readonly OnlinePage page; readonly string name;
        public readonly Dictionary<string, string> All = new();
        public bool Broken;
        public Stores(OnlinePage page, string name) => (this.page, this.name) = (page, name);
        void Check() { if (Broken) throw new Exception("no storage"); }
        public string Get(string k) { page.Say("get", name, k); Check(); return All.GetValueOrDefault(k)!; }
        public void Set(string k, string v) { page.Say("set", name, k, v); Check(); All[k] = v; }
        public void Remove(string k) { page.Say("remove", name, k); Check(); All.Remove(k); }
    }
    public class Clocks : IClock
    {
        readonly OnlinePage page;
        public Clocks(OnlinePage page) => this.page = page;
        public double Now => page.Alarms.Now;
        public int After(double ms, Action f) { var id = page.Alarms.After(ms, f); page.Say("after", ms, id); return id; }
        public int Every(double ms, Action f) { var id = page.Alarms.Every(ms, f); page.Say("every", ms, id); return id; }
        public void Stop(int id) { page.Say("clear", id); page.Alarms.Stop(id); }
    }

    /// The letters of JSON.stringify, in one number.
    public static string Print(Json j)
    {
        var s = j.ToString();
        var h = 0x811c9dc5u;
        foreach (var c in s) h = (h ^ c) * 0x01000193u;
        return $"{s.Length} {h}";
    }
    public static JToken Read(string json) => JsonConvert.DeserializeObject<JToken>(json, PaidLeave.Replay.Json.How)!;
    public static Json Front(JToken? t) => t == null || t.Type == JTokenType.Null ? null! : Json.Parse(t.ToString(Formatting.None));
    public static JObject V(V3 v) => new() { ["x"] = v.x, ["y"] = v.y, ["z"] = v.z };
}

class FakeOfficer : IOfficer
{
    public V3 Pos { get; set; }
    public bool Crouch { get; set; }
    public bool Alive { get; set; } = true;
    public bool Seated { get; set; }
}
class FakeWorld : IWorld
{
    public OnlinePage Page = null!;
    public string Name = "";
    public string IncidentId { get; set; } = "";
    public bool Patrol { get; set; }
    public double Seed { get; set; }
    public double T { get; set; }
    public int EventCount { get; set; }
    public List<FakeOfficer> All = new();
    public IReadOnlyList<IOfficer> Officers => All;
    public IOfficer Officer { get; set; } = null!;
    public object Frames { get; set; } = null!;
    public double? LastFrameT => Page.Films[(string)Frames];
}
class FakeCall : IShiftCall
{
    public string IncidentId { get; set; } = "";
    public double OfferedAt { get; set; }
    public object Recording { get; set; } = null!;
}
class FakeShift : IShift
{
    public string Name = "";
    public FakeWorld W = null!, C = null!;
    public List<FakeCall> All = new();
    public IWorld World => W;
    public IWorld Call => C;
    public IReadOnlyList<IShiftCall> Calls => All;
}

class FakeRules : IRules
{
    /// What the old rules threw.
    public sealed class Broke : Exception { public Broke(string why) : base(why) { } }
    readonly OnlinePage page;
    public HashSet<string> Incidents = new(), Levels = new();
    public FakeRules(OnlinePage page) => this.page = page;

    FakeWorld World(JToken f)
    {
        var id = (string)f["id"]!;
        var film = (string)f["film"]!;
        if (!page.Known.TryGetValue(id, out var had)) page.Known[id] = had = new FakeWorld { Page = page, Name = id, Frames = film };
        var w = (FakeWorld)had;
        (w.IncidentId, w.Patrol, w.Seed, w.T, w.EventCount) = ((string)f["incident"]!, (bool)f["patrol"]!, (double)f["seed"]!, (double)f["t"]!, (int)f["events"]!);
        page.Films[film] = (double?)f["filmT"];
        var seated = f["seated"]!.Select(x => (bool)x).ToList();
        while (w.All.Count < seated.Count) w.All.Add(new FakeOfficer());
        for (var i = 0; i < seated.Count; i++) w.All[i].Seated = seated[i];
        return w;
    }
    FakeShift Shift(JToken f)
    {
        var id = (string)f["id"]!;
        if (!page.Known.TryGetValue(id, out var had)) page.Known[id] = had = new FakeShift { Name = id };
        var s = (FakeShift)had;
        s.W = World(f["world"]!);
        s.C = f["call"]!.Type == JTokenType.Null ? null! : World(f["call"]!);
        s.All.RemoveRange(0, Math.Max(0, s.All.Count - f["calls"]!.Count()));
        var i = 0;
        foreach (var c in f["calls"]!)
        {
            if (i == s.All.Count) s.All.Add(new FakeCall());
            (s.All[i].IncidentId, s.All[i].OfferedAt, s.All[i].Recording) = ((string)c["incident"]!, (double)c["offered"]!, (string)c["rec"]!);
            i++;
        }
        return s;
    }
    static string N(object o) => o is FakeWorld w ? w.Name : ((FakeShift)o).Name;
    /// As `PlayerInput` is in the old code: false for what is always there, nothing for the rest.
    public static JArray Inputs(IReadOnlyList<PlayerInput> all) => new(all.Select(i =>
    {
        var j = new JObject
        {
            ["move"] = new JObject { ["x"] = i.MoveX, ["z"] = i.MoveZ }, ["yaw"] = i.Yaw, ["pitch"] = i.Pitch, ["sprint"] = i.Sprint,
            ["crouchToggle"] = i.CrouchToggle, ["aim"] = i.Aim, ["fire"] = i.Fire, ["reload"] = i.Reload, ["flashlightToggle"] = i.FlashlightToggle,
            ["interact"] = i.Interact, ["aid"] = i.Aid, ["clear"] = i.Clear,
        };
        if (i.Weapon is { } w) j["weapon"] = w;
        if (i.Command != null) j["command"] = i.Command;
        if (i.Ask != null) j["ask"] = i.Ask;
        if (i.TrunkGun != null) j["trunkGun"] = i.TrunkGun;
        if (i.Lean != 0) j["lean"] = i.Lean;
        foreach (var (name, on) in new[] { ("firm", i.Firm), ("peek", i.Peek), ("kick", i.Kick), ("answer", i.Answer), ("siren", i.Siren), ("carRadio", i.CarRadio), ("bandage", i.Bandage), ("shove", i.Shove), ("jump", i.Jump) })
            if (on) j[name] = true;
        return j;
    }));
    public static PlayerInput Input(JToken j)
    {
        bool On(string n) => j[n] is { } v && (bool)v;
        return new PlayerInput
        {
            MoveX = (double)j["move"]!["x"]!, MoveZ = (double)j["move"]!["z"]!, Yaw = (double)j["yaw"]!, Pitch = (double)j["pitch"]!, Sprint = On("sprint"),
            CrouchToggle = On("crouchToggle"), Aim = On("aim"), Fire = On("fire"), Reload = On("reload"), FlashlightToggle = On("flashlightToggle"),
            Interact = On("interact"), Aid = On("aid"), Clear = On("clear"), Weapon = (int?)j["weapon"], Command = (string)j["command"]!, Ask = (string)j["ask"]!,
            Firm = On("firm"), Lean = (double?)j["lean"] ?? 0, Peek = On("peek"), Kick = On("kick"), Answer = On("answer"), Siren = On("siren"), CarRadio = On("carRadio"),
            TrunkGun = (string)j["trunkGun"]!, Bandage = On("bandage"), Shove = On("shove"), Jump = On("jump"),
        };
    }

    public bool HasIncident(string id) => id != null && Incidents.Contains(id);
    public bool HasLevel(string id) => id != null && Levels.Contains(id);
    public IWorld Restore(string level, string incident, Json snap) => World(page.Ask("restore", level, incident, OnlinePage.Print(snap)));
    public IShift RestoreShift(string level, Json snap) => Shift(page.Ask("restoreShift", level, OnlinePage.Print(snap)));
    public void AddOfficer(IWorld w, string name) => page.Ask("addOfficer", N(w), name);
    public void SetOfficerAway(IWorld w, int i, bool away) => page.Ask("away", N(w), i, away);
    public void StepAll(IWorld w, IReadOnlyList<PlayerInput> inputs) => World(page.Ask("step", N(w), Inputs(inputs)));
    public string StateHash(IWorld w) => (string)page.Ask("hash", N(w))!;
    public void AddShiftOfficer(IShift s, string name) => page.Ask("addShiftOfficer", N(s), name);
    public void SetShiftOfficerAway(IShift s, int i, bool away) => page.Ask("shiftAway", N(s), i, away);
    public void StepShift(IShift s, IReadOnlyList<PlayerInput> inputs) => Shift(page.Ask("stepShift", N(s), Inputs(inputs)));
    public string ShiftHash(IShift s) => (string)page.Ask("shiftHash", N(s))!;
    public void ViewAs(IWorld w, int i) => page.Ask("view", N(w), i);
    public bool FpvFlying(IWorld w) => (bool)page.Ask("fpv", N(w));
    public IOfficer PredictOfficer(IWorld w, int i, IReadOnlyList<PlayerInput> inputs)
    {
        var o = page.Ask("predict", N(w), i, Inputs(inputs));
        return new FakeOfficer { Pos = new V3((double)o["x"]!, 0, (double)o["z"]!) };
    }
    public bool LineOfSight(IWorld w, V3 from, V3 to) => (bool)page.Ask("see", N(w), OnlinePage.V(from), OnlinePage.V(to));
}
