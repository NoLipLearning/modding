using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

/// The C# video player with the same stand-ins round it as stand.mjs gives the old one, step by step the same buttons.
class player : IPart
{
    static readonly System.Diagnostics.Stopwatch busy = new();
    static long bytes, pictures;
    public string Note => pictures == 0 ? "" : $"\n  C#: {pictures} pictures, {busy.Elapsed.TotalMilliseconds * 1000 / pictures:F0} microseconds and {bytes / pictures} bytes each";
    /// The same steps once more, with nothing written down.
    static void Time(JToken input)
    {
        var w = new VideoStand(input) { timing = true };
        foreach (JObject s in input["steps"]!)
        {
            if ((string)s["do"]! != "play") { w.Do(s); continue; }
            var before = GC.GetAllocatedBytesForCurrentThread();
            busy.Start();
            w.Do(s);
            busy.Stop();
            bytes += GC.GetAllocatedBytesForCurrentThread() - before;
            pictures += (int)s["n"]!;
        }
    }
    public object Run(string name, JToken input)
    {
        var w = new VideoStand(input);
        if (Environment.GetEnvironmentVariable("TIME") != null) Time(input);
        return input["steps"]!.Select(s => { w.log.Clear(); w.Do((JObject)s); return new JObject { ["log"] = new JArray(w.log.ToArray<object>()), ["info"] = w.Info() }; }).ToList();
    }
}

sealed class VideoStand : IVideoRules, IVideoScene, IVideoSound, IVideoPage, IVideoPicture
{
    public readonly List<JToken> log = new();
    readonly JToken how, answers;
    readonly List<(Recording rec, JObject review, VideoCall call)> recs;
    readonly VideoPlayer p;
    readonly Dictionary<string, int> asked = new();
    double now;
    readonly List<Action> saidLater = new();
    /// Nothing is written down: only the video's own work counts.
    public bool timing;
    bool officer = true;

    public VideoStand(JToken input)
    {
        how = input["how"]!;
        answers = input["answers"]!;
        recs = input["recs"]!.Select(r => (Json.Read<Recording>(r["rec"]!.ToString()), (JObject)r["review"]!, Json.Read<VideoCall>(r["call"]!.ToString()))).ToList();
        p = new VideoPlayer(this, this, this, this, this, new Tools(this), v => new Voices(this, v), new HeardLines(new Memory()), _ => new Cut(this));
    }
    sealed class Memory : IVideoMemory
    {
        readonly Dictionary<string, string> all = new();
        public string Get(string key) => all.TryGetValue(key, out var v) ? v : null!;
        public void Set(string key, string value) => all[key] = value;
    }

    // ---- Writing down ----

    static JToken Plain(object? v) => v switch
    {
        null => JValue.CreateNull(),
        V3 a => new JArray(a.x, a.y, a.z),
        Ev e => $"{e.type}@{JsNumber(e.t)}",
        double d => new JValue(d),
        JToken j => j,
        IEnumerable<string> l => new JArray(l),
        _ => JToken.FromObject(v),
    };
    static string JsNumber(double d) => PaidLeave.Front.Js.Str(d);
    public void Say(string name, params object?[] args) { if (!timing) Write(name, args); }
    void Write(string name, object?[] args) => log.Add(new JArray(new JToken[] { name }.Concat(args.Select(Plain)).ToArray<object>()));
    JToken Answer(string kind)
    {
        asked.TryGetValue(kind, out var n);
        asked[kind] = n + 1;
        return answers[kind]![n]!;
    }

    // ---- The steps ----

    static async Task Report(VideoStand w, Func<Task<object>> job)
    {
        try { w.Say("made", await job()); }
        catch (Exception e) { w.Say("failed", e is OperationCanceledException); }
    }
    List<ReelPart> Parts(JToken s) => s["parts"]!.Select(x =>
    {
        var r = recs[(int)x["of"]!];
        return new ReelPart { start = (double)x["start"]!, end = (double)x["end"]!, label = (string)x["label"]!, slow = x["slow"]?.ToObject<double[]>(), cam = (int?)x["cam"], rec = r.rec, review = r.review };
    }).ToList();

    public void Do(JObject s)
    {
        var r = recs[(int?)s["rec"] ?? 0];
        switch ((string)s["do"]!)
        {
            case "start": p.Start(r.rec, r.review, (int?)s["cam"] ?? 0); break;
            case "play":
                for (int i = 0, n = (int)s["n"]!; i < n; i++)
                {
                    foreach (var f in saidLater.ToList()) f();
                    saidLater.Clear();
                    now += (double)s["dt"]!;
                    p.Tick((double)s["dt"]!);
                    if (i % (int)s["every"]! == 0) p.Render((double)s["dt"]!);
                    if (timing) log.Clear();
                }
                break;
            case "key": if (p.Key((string)s["code"]!, (bool?)s["ctrl"] ?? false)) Say("used"); break;
            case "pointer": p.Pointer(); break;
            case "press": Press((string)s["name"]!, s["args"]!); break;
            case "seek": p.Seek((double)s["t"]!); break;
            case "follow":
                // A time that isn't one (null) can't be put in a number here: it is not a number.
                var state = (JObject)s["state"]!.DeepClone();
                if (state["t"]!.Type == JTokenType.Null) state["t"] = double.NaN;
                p.FollowWatch(state.ToObject<WatchState>()!);
                break;
            case "best": p.PlayBest(Parts(s), 0, () => Say("done")); break;
            default:
                var stop = new CancellationTokenSource();
                var o = new ClipOptions { fps = 10, format = (string)s["format"]!, background = (bool?)s["background"] ?? false, signal = stop.Token };
                o.progress = x => { Say("progress", x); if (x >= (double?)s["stopAt"]) stop.Cancel(); };
                Task<object> Made(Task<ClipResult> t) => t.ContinueWith(x => (object)x.GetAwaiter().GetResult(), TaskContinuationOptions.ExecuteSynchronously);
                var kind = (string)s["do"]!;
                Report(this, () => kind == "clip" ? Made(p.MakeClip((double)s["start"]!, (double)s["end"]!, o))
                    : kind == "still" ? p.MakeStill((double)s["at"]!, (string)s["format"]! ?? "vertical")
                    : Made(p.MakeReel(Parts(s), new AwardsCardInfo { title = "Night shift: 2 calls" }, o))).GetAwaiter().GetResult();
                break;
        }
    }
    void Press(string name, JToken a)
    {
        switch (name)
        {
            case "togglePlay": p.TogglePlay(); break;
            case "next": p.Next(); break;
            case "back": p.Back(); break;
            case "seekTo": p.Seek((double)a[0]!); break;
            case "seekFraction": p.SeekFraction((double)a[0]!); break;
            case "toggleRecord": p.ToggleRecord(); break;
            case "exit": p.Exit(); break;
            case "again": p.Again(); break;
            case "camera": p.SetView((string)a[0]!); break;
            case "markIn": p.MarkIn(); break;
            case "markOut": p.MarkOut(); break;
            case "share": p.ShareMarked(); break;
            default: throw new ArgumentException(name);
        }
    }
    public JObject Info()
    {
        var w = p.Watch();
        var show = p.Showing;
        return new JObject
        {
            ["w"] = new JObject { ["on"] = w.on, ["t"] = w.t, ["paused"] = w.paused, ["seekId"] = w.seekId, ["directorCam"] = w.directorCam, ["phase"] = w.phase, ["dispatch"] = w.dispatch, ["holdIndex"] = w.holdIndex, ["elapsed"] = w.elapsed },
            ["phase"] = p.Phase, ["paused"] = p.Paused, ["cam"] = p.Cam, ["autoCam"] = p.AutoCam, ["angle"] = p.Angle, ["t"] = p.Time, ["frozen"] = p.Frozen,
            ["damage"] = p.Damage, ["maxRunSeconds"] = p.MaxRunSeconds, ["shot"] = p.Shot,
            ["showing"] = show is { } s ? new JObject { ["k"] = s.k, ["of"] = s.of, ["card"] = s.card, ["speed"] = s.speed } : null,
        };
    }

    // ---- The rules ----

    public VideoCall Open(Recording r) => recs.First(x => x.rec == r).call;
    public Plan BuildPlan(Recording r, JObject review, string intro, IReadOnlyList<string> avoid, VideoCall call)
    {
        Say("plan", intro, avoid.Count);
        return Json.Read<Plan>(Answer("plans").ToString());
    }
    public Plan.Paper HeadlineFor(JObject review) => Answer("headlines").ToObject<Plan.Paper>()!;
    public PostParams.Muck MuckAt(IReadOnlyList<Ev> events, int me, double t) => Answer("muck") is JObject m ? m.ToObject<PostParams.Muck>()! : null!;
    public bool CameraSees(VideoCall call, Frame f, V3 from, Suspect body, string part) => (bool)Answer("sees");

    // ---- The street ----

    static V3 Tip(int n) => new(n, 1.4, n + 0.5);
    public void Cast(Recording r, VideoCall call) => Say("cast");
    public void SetTeammates(IReadOnlyList<string> officers, int me) => Say("teammates", officers, me);
    public void Wound(Ev e, bool live) => Say("wound", e, live, e.si, (string?)(e.Other("hit") as JObject)?["kind"]);
    public void ResetGore() => Say("gore.reset");
    public void UpdateGore(double dt) => Say("gore", dt);
    public void SkipGore(double dt) { }
    public void Jolt(Ev e) => Say("jolt", e);
    public void AnimalHit(Ev e) => Say("animalHit", e);
    public void OfficerAct(Ev e) => Say("officerAct", e);
    public bool HasWires => true;
    public bool HasMist => true;
    public V3 OfficerGunTip(int oi) => Tip(20 + oi);
    public V3 SuspectGunTip(int si) => Tip(si);
    public bool HasOfficer(int oi) => oi < 4;
    public V3 ChestMuzzle() => new(0.1, 1.2, 0.3);
    public void Flash(V3 at, double soft, Ev e) => Say("flash", at, soft, e);
    public void HideOfficer() => officer = false;
    public V3 CameraPos => p.Cam3D.pos;
    public SceneThing Street { get; } = new();
    public double GroundY(double x, double z) => 0;
    public ILensRoom Room => null!;

    // ---- The sound ----

    public double Now => now;
    public void Narrate(string text, bool urgent, Action<double?> said)
    {
        Say("narrate", text, urgent);
        saidLater.Add(() => said(text.Length % 5 != 0 ? text.Length / 14.0 : null));
    }
    public void Dispatch(string text) => Say("dispatch", text);
    public void StopSpeech() => Say("stopSpeech");
    public void SetSilenced(bool on) => Say("silenced", on);
    public void ResetReactions() => Say("resetReactions");
    public void Listener(V3 at, V3 ahead, V3 up) => Say("listener", at, ahead, up);
    public void Shot(V3? at) => Say("shot", at);
    public void Boom(V3? at) => Say("boom", at);
    public void Taser() => Say("taser");
    public void Spray() => Say("spray");
    public void Extinguisher() => Say("extinguisher");
    public void Punch(V3? at) => Say("punch", at);
    public void Radio(double seconds) => Say("radio", seconds);
    public void Crash(V3 at) => Say("crash", at);
    public void CarCrash(V3? at, double? speed) => Say("carCrash", at, speed);
    public void CarGlass(V3? at) => Say("carGlass", at);
    public void Thud(V3? at) => Say("thud", at);
    public void Kick(V3? at) => Say("kick", at);
    public void Squeal(V3 at) => Say("squeal", at);
    public void StickyDoor(V3? at, string how) => Say("stickyDoor", at, how);
    public void Door(V3? at, string kind, bool open, bool peek) => Say("door", at, kind, open, peek);
    public void Cuff(V3? at) => Say("cuff", at);
    public void CamOff() => Say("camOff");
    public void TasedScream(V3? at, double seconds) => Say("tasedScream", at, seconds);
    public void Tyre(V3 at) => Say("tyre", at);
    public void Strip(V3 at) => Say("strip", at);
    public void Suit(string phase, V3? at, double size, string who) => Say("suit", at, phase);
    public void Whiz() => Say("whiz");
    public bool Scream(string slot, V3? at) { Say("scream", slot, at); return slot.Sum(c => c) % 2 == 1; }
    public void LastBreath(V3 at, string id) => Say("lastBreath", at, id);
    public void SceneSound(Ev e) => Say("sceneSound", e);
    public void EmsBoom(Ev e) => Say("emsBoom", e);
    public void Animal(Ev e) => Say("animal", e);
    public void Fist(Ev e, V3? from, V3? to) => Say("fist", e, from, to);
    public void Small(Ev e, V3? at) => Say("small", e, at);
    public void FireEvent(Ev e, V3 ear, string incident) => Say("fireEvent", e, ear, incident);
    public void FleetEvent(Ev e, bool own) => Say("fleetEvent", e, own);
    public void FpvEvent(Ev e, int me) => Say("fpvEvent", e, me);
    public void SwarmEvent(Ev e) => Say("swarmEvent", e);
    public void MusicStop() => Say("musicStop");
    public void Music(VideoCall.Prop speaker, Frame f, V3 ear) => Say("music", speaker?.id, ear);
    public void Cars(Frame f, bool held) => Say("cars", f.t, held);
    public void Pieces(VideoCall call, Frame f) => Say("pieces", f.t);
    public void Fires(Frame f) => Say("fires", f.t);
    public void Fleet(Frame f) => Say("fleet", f.t);
    public void Fpv(Frame f, int own) => Say("fpv", f.t, own);
    public void Falls(Frame f) => Say("falls", f.t);
    public void Swarm(Frame f, V3 ear) => Say("swarm", f.t, ear);
    public void Chatter(Frame f) => Say("chatter", f.t);
    public object OwnWords(string id, double t) => OwnVoice != "off" && Math.Floor(t) % 2 != 0 ? id : null!;
    public string OwnVoice => (string)how["own"]!;
    public void SayOwn(string text, object words, bool tape) => Say("sayOwn", text, tape);
    public IClipTape Tape(double seconds) { Say("tape", seconds); return (bool)how["sound"]! ? new TapeStand(this) : null!; }
    sealed class TapeStand : IClipTape
    {
        readonly VideoStand w;
        public TapeStand(VideoStand w) => this.w = w;
        public Task To(double at) { w.Say("tape.to", at); return Task.CompletedTask; }
        public void Run(Action play) { w.Say("tape.run"); play(); }
        public Task Settled() { w.Say("tape.settled"); return Task.CompletedTask; }
        public void Footage(bool on) => w.Say("tape.footage", on);
        public Task<object> Finish() { w.Say("tape.finish"); return Task.FromResult<object>("track"); }
        public void Cancel() => w.Say("tape.cancel");
    }
    sealed class Tools : IChestReplay
    {
        readonly VideoStand w;
        public Tools(VideoStand w) => this.w = w;
        public void SetLevel(VideoCall call) { }
        public void Reset() => w.Say("tools.reset");
        public void Event(Ev e, bool live, int camIdx) => w.Say("tools.event", e, live, camIdx);
        public void Pose(Officer fo, int camIdx, double t, double bobX, double bobY, double dt) => w.Say("tools.pose", fo.pos, camIdx, t, bobX, bobY, dt);
        public void Update(Frame f, int camIdx, double t, double dt, bool firstPerson) => w.Say("tools.update", f.t, camIdx, t, dt, firstPerson);
    }
    sealed class Voices : IReplayVoices
    {
        readonly VideoStand w;
        readonly VideoPlayer p;
        Recording rec = null!;
        double last;
        public Voices(VideoStand w, VideoPlayer p) => (this.w, this.p) = (w, p);
        public void Load(Recording r) { rec = r; last = 0; w.Say("voices.load"); }
        public double? HeardAt(Ev e) => e.type == "radio" && Math.Floor(e.t) % 2 != 0 ? e.t + 0.4 : null;
        public void Update(double t, bool on, bool steady, bool under)
        {
            w.Say("voices", t, on, steady, under);
            foreach (var e in rec.events)
                if (e.t > last && e.t <= t && e.type is "speak" or "cmd" or "ask" or "radio" && e.t > last && e.t <= t)
                {
                    var (at, volume) = p.Place(e, e.type == "cmd" ? "officer" : "x");
                    w.Say("place", e, p.Skips(e), at, volume);
                }
            last = t;
        }
        public void Stop() => w.Say("voices.stop");
    }
    sealed class Cut : ICutaway
    {
        readonly VideoStand w;
        public Cut(VideoStand w) => this.w = w;
        public void Clear(V3 cam, IReadOnlyList<V3> targets) => w.Say("clear", cam, new JArray(targets.Select(x => new JArray(x.x, x.y, x.z))));
        public void Circle(V3 cam, IReadOnlyList<V3> targets, bool fresh) => Clear(cam, targets);
        public void Again() => w.Say("again");
        public void Restore() => w.Say("restore");
    }

    // ---- The page ----

    public double CaptionPx => 22;
    public bool FaceBlur => (bool)how["blur"]!;
    public void Exit() => Say("exit");
    public void Share(double start, double end) => Say("share", start, end);
    public void ShowButtons() => Say("buttons", true);
    public void HideButtons() => Say("buttons", false);
    public void SetTimeline(Plan plan) => Say("timeline", plan.duration);
    public void SetMarks(double? from, double? to) => Say("marks", from, to);
    public void Update(VideoButtons s) => Say("update", s);
    public bool Recording { get; private set; }
    public bool CanRecord => true;
    public void StartRecording() { Say("record", true); Recording = true; }
    public void StopRecording() { Say("record", false); Recording = false; }
    public Task<IFilmWriter> Film(string format, int fps) { Say("film", (double)fps); return Task.FromResult<IFilmWriter>((bool)how["noFilm"]! ? null! : new Writer(this)); }
    sealed class Writer : IFilmWriter
    {
        readonly VideoStand w;
        public Writer(VideoStand w) => this.w = w;
        public bool TakesSound => true;
        public Task Frame(int i) { w.Say("film.frame", i); return Task.CompletedTask; }
        public Task<ClipFile> Finish(object sound) { w.Say("film.finish", sound); return Task.FromResult(new ClipFile { blob = "file", ext = "mp4" }); }
        public void Cancel() => w.Say("film.cancel");
    }
    public void Upright(string title, string footer) => Say("upright", title, footer);
    public Task<object> Still(string format, string title, string footer) { if (format == "vertical") Upright(title, footer); return Task.FromResult<object>("picture"); }
    public Task Breathe(bool whole) { Say("breathe", whole); return Task.CompletedTask; }

    // ---- The picture ----

    public void People(Frame f, int? wearer, IReadOnlyList<Ev> events, double t) => Say("people", f.t, wearer);
    public void Drones(Frame f, int own) => Say("applyFpv", f.t, own);
    public void SwitchOff(CamOffLook look) => Say("hands.camOff", look.lower, look.reach, look.press);
    public void WearerBody(V3 at, double yaw, int i, Officer fo, Frame f) { officer = true; Say("wearerBody", at, yaw, i, fo.pos); }
    public void HideWearer() => officer = false;
    public void HideDog() => Say("hideDog");
    public void NoHands(bool light) => Say("hands.away", light);
    public void Hose(FireCrew.Hose hose, double t) => Say("hands.hose", t);
    public void Bottle(double t) => Say("hands.bottle", t);
    public void Bullet(BulletPose pose) { }
    public void Strobe(double t) => Say("strobe", t);
    public void Flashes(double dt) => Say("flashes", dt);
    public V3? BodyPoint(int si, string part) => new V3(si + 0.25, part == "hand" ? 1.1 : part == "head" ? 1.7 : 1.3, -si);
    public PostParams.Smoke SmokeSeen(Frame f, Lens cam) => null!;
    public float[] LensDrops => null!;
    public void Show(Lens cam, PostParams post, double dt) => Say("show", cam.pos, new JArray(cam.turn.x, cam.turn.y, cam.turn.z, cam.turn.w), cam.fov, new JObject
    {
        ["damage"] = post.damage, ["angVel"] = post.angVel, ["rollShutter"] = post.rollShutter, ["flash"] = post.flash, ["recon"] = post.recon, ["fade"] = post.fade,
        ["muck"] = post.muck == null ? null : new JObject { ["what"] = post.muck.what, ["k"] = post.muck.k }, ["wet"] = post.wet,
    }, dt, officer);
    public bool Overlay(OverlayState s)
    {
        var o = new JObject
        {
            ["phase"] = s.phase, ["phaseT"] = s.phaseT, ["t"] = s.t, ["speed"] = s.speed, ["paused"] = s.paused, ["frozenEl"] = s.frozenEl, ["orbit"] = s.orbit, ["angle"] = s.angle,
            ["recording"] = s.recording, ["dark"] = s.dark, ["faceBlur"] = s.faceBlur, ["caption"] = s.caption,
            ["frozen"] = s.frozen == null ? null : new JArray(s.frozen.label, s.frozen.t, s.frozen.target),
            ["fpv"] = s.fpv == null ? null : new JArray(s.fpv["pos"]!["x"]!, s.fpv["pos"]!["y"]!, s.fpv["pos"]!["z"]!),
            ["bullet"] = s.bullet?.flight, ["camOff"] = s.camOff?.black,
            ["captions"] = new JArray(s.captions.Select(c => new JArray(c.Who, c.Text, c.Until))),
            ["spots"] = new JArray(Plain(s.spot("chest", null)), Plain(s.spot("hand", 1))),
        };
        if (s.jumped != 0) o["jumped"] = s.jumped;
        if (s.secTag != null) o["secTag"] = s.secTag;
        if (s.unit != null) o["unit"] = s.unit;
        if (s.later != null) o["later"] = s.later;
        if (s.clip) o["clip"] = true;
        Say("overlay", o);
        return false;
    }
    public void TitleCard(ClipCardInfo c, double p) => Say("titleCard", c.title, c.caption, c.clock, c.at, c.faceBlur, p);
    public void EndCard(ClipEndInfo c, double p) => Say("endCard", c.headline.headline, c.grade, c.score, c.outcome, c.faceBlur, p);
    public void ReelCard(ReelCardInfo c, double p, double total) => Say("reelCard", c.n, c.of, c.title, c.grade, c.label, c.skip, p, total);
    public void AwardsCard(AwardsCardInfo c, double p, double total) => Say("awardsCard", c.title, p, total);
}
