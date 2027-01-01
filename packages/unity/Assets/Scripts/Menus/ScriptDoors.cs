using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.Front;

namespace PaidLeave
{
    /// The doors of the menus (Core/Doors.cs) while the play is still the script's (bridge/front/half.ts). The script finds this as
    /// `hosts.menus`. Knows nothing about Unity.
    ///
    /// Every step between C# and the script costs time, so once a picture the script says everything in one text (`Turn`) and what the
    /// menus want done goes back as the answer. What a button wants is a call of its own, and its answer says what is different now. So
    /// whatever the menus ask about the play, the room or the voices is known here already.
    public sealed class ScriptDoors
    {
        readonly Func<string, string> ask;
        readonly Func<string, object, object, object, bool> hand;
        IScreens screens;
        VideoControlsUi controls;
        /// How deep the script is in a call to here. What the menus want meanwhile waits in `asked` and goes back with the answer.
        int inside;
        List<Json> asked = new List<Json>();
        /// Who waits for an answer that comes later, by the number it was asked under.
        readonly Dictionary<int, Action<Json>> waiting = new Dictionary<int, Action<Json>>();
        readonly Dictionary<int, ClipJob> jobs = new Dictionary<int, ClipJob>();
        int last;
        /// The game holds the mouse.
        bool held;

        // What the script was told last of the menus.
        (bool making, bool covers, bool following, bool ride, bool voices, double w, double h) told = (false, false, false, false, false, 1280, 720);
        bool voicesWanted;

        /// What the one text a picture costs: how many there were, their letters, and the milliseconds that reading them took, and all of
        /// it with the menus' own turn and the answer.
        public int Turns { get; private set; }
        public double Written { get; private set; }
        public double Read { get; private set; }
        public double Took { get; private set; }

        readonly ForCalls calls;
        readonly ForRoom room;
        readonly ForVoice voice;
        readonly ForVideos videos;
        readonly ForFilms films;
        readonly ForReports reports;
        readonly ForTest test;

        /// `ask`: `game.menus(text)`. `hand`: `game.hand(what, a, b, c)`, for the mouse and the keys.
        public ScriptDoors(Func<string, string> ask, Func<string, object, object, object, bool> hand)
        {
            (this.ask, this.hand) = (ask, hand);
            (calls, room, voice, test) = (new ForCalls(this), new ForRoom(this), new ForVoice(this), new ForTest(this));
            (videos, films, reports) = (new ForVideos(this), new ForFilms(this), new ForReports(this));
        }

        /// Once, when the page is open and the script's game is there (`game.begin()`): the menus come up. `quit`: ends the game, or null.
        public IScreens Open(Action quit)
        {
            // Before the menus' own ears, as in the browser: there the play listened first.
            PageWindow.Held = () => held;
            PageWindow.GameMove = (dx, dy) => { if (held || calls.Mode == "play" || calls.Mode == "video") Hand("move", dx, dy); };
            PageWindow.GameButton = (which, down) => Hand("button", which, down);
            PageWindow.GameScroll = by => Hand("scroll", by);
            PageWindow.GameAway = () => Hand("away");
            PageWindow.GameLoose = () => Hand("loose");
            Doc.On("keydown", e =>
            {
                // What is typed into a field is not for the game.
                if (held || e.Target?.Closest("input, textarea") == null) Hand("key", e.Code, true, e.Repeat);
            });
            Doc.On("keyup", e => Hand("key", e.Code, false, false));

            var j = Ask("contents", Json.Null);
            (reports.Build, reports.System, reports.Sends) = (j.Str("build"), j.Str("system"), j.Flag("sends"));
            films.Supported = j.Flag("films");
            videos.Cannot = j.Str("cannotClip");
            var doors = new MenuDoors
            {
                Calls = calls, Sounds = new ForSounds(this), Room = room, Voice = voice, Videos = videos, Films = films, Reports = reports,
                Contents = new Contents
                {
                    Calls = j["calls"].Items, Cases = j["cases"].Items, Real = j["real"].Items, RideAlong = j.Str("rideAlong"),
                    Catalog = j["catalog"].Items.Select(c => (c.Items[0].Text, c.Items[1].Text)).ToList(), Levels = j["levels"],
                    FullCalls = (int)j["full"]["calls"].Number, FullCases = (int)j["full"]["cases"].Number,
                    Secrets = j["secrets"].Items, Personalities = j["personalities"].Items,
                    // Unity has no calls folder yet, and no server on this very computer: the menus leave both out.
                    Community = null,
                },
                Mic = new ForMic(this),
                MicTest = new MicUi.Hooks
                {
                    CreateCapture = () => test,
                    ReplayVoice = () => Ask("replayVoice").Text,
                    SetReplayVoice = v => Do("setReplayVoice", v),
                    DeleteAll = () => Do("deleteVoice"),
                },
                DrawLivery = CarPicture.Draw,
                FreeMouse = () => Do("freeMouse"),
                Quit = quit,
            };
            controls = new VideoControlsUi(videos);
            screens = new Menus(doors);
            Clock.Settle();
            return screens;
        }

        void Hand(string what, object a = null, object b = null, object c = null) => held = hand(what, a, b, c);

        // ---- To the script ----
        /// Something to be done, with nothing to wait for.
        void Do(string what, params Json[] with)
        {
            var call = Json.List(with.Prepend(what));
            if (inside > 0) asked.Add(call);
            else Send(call);
        }
        /// Something to know at once. What waits is done first, so that everything stays in order.
        Json Ask(string what, params Json[] with)
        {
            var before = asked;
            asked = new List<Json>();
            foreach (var a in before) Send(a);
            return Send(Json.List(with.Prepend(what)));
        }
        Json Send(Json call)
        {
            var j = Json.Parse(ask(call.ToString()));
            Stand(j);
            return j["r"];
        }
        /// Something whose answer comes with a later picture. Gives the number it was asked under.
        int Later(string what, Action<Json> then, params Json[] with)
        {
            var id = ++last;
            waiting[id] = then;
            Do(what, with.Prepend((Json)id).ToArray());
            return id;
        }

        // ---- From the script ----
        /// How it all stands: only what is different.
        void Stand(Json j)
        {
            var now = calls.Now;
            if (j["is"] is { } w)
            {
                (now.World, now.Shift, now.Coop, now.Me) = ((int)w.Num("world"), (int)w.Num("shift"), w.Flag("coop"), (int)w.Num("me"));
                (now.Call, now.Tutorial, now.Seed, now.OnPatrolMap) = (w.Str("call"), w.Flag("tutorial"), w.Num("seed"), w.Flag("patrol"));
                (now.ShiftSeed, now.ShiftTutorial, now.ShiftDaily) = (w.Num("shiftSeed"), w.Flag("shiftTutorial"), w.Flag("shiftDaily"));
                now.Officers = w["officers"].Each().Select(o => o.Text).ToList();
            }
            if (j["how"] is { } h)
            {
                (now.Paused, now.ShiftOnCall, now.Over, held) = (h.Flag("paused"), h.Flag("onCall"), h.Flag("over"), h.Flag("held"));
                (now.CallsDone, now.LastResult, now.Raccoons) = ((int)h.Num("done"), h["last"], h.Num("raccoons"));
            }
            if (j["act"] is { } act) now.Act = act.IsObject ? act : null;
            if (j["horde"] is { } horde) now.Horde = horde.IsObject ? horde : null;
            if (j["room"] is { } r) room.Stand(r);
            if (j["voice"] is { } v) voice.Stand(v);
            if (j["radio"] is { } strip) Front.Draw.StripIs(strip.IsNumber ? strip.Number : (double?)null);
            if (j["watch"] is { } watch) videos.Watch = watch;
            if (j["look"] is { } look)
            {
                calls.Fps = look.Maybe("fps");
                if (look["graphics"] is { } q) calls.Graphics = new QualityPreset(q.Num("renderScale"), q.Flag("shadows"), q.Num("shadowMap"), q.Flag("bloom"), q.Str("sculpt"));
                if (look["lag"] is { IsObject: true } lag) room.LagNow = lag;
            }
            if (j["mic"] is { } mic) (test.State, test.Level) = (mic.Items[0].Text, mic.Items[1].Number);
            if (j["b"] is { } b)
            {
                var n = b.Items;
                (now.Now, now.Dt, now.T, now.ShiftT) = (n[0].Number, n[1].Number, n[2].Number, n[3].Number);
                (now.X, now.Z, now.Dx, now.Dz) = (n[4].Number, n[5].Number, n[6].Number, n[7].Number);
            }
        }

        /// Once a picture, before the play's own step (`t` is 1), and in between when something cannot wait. Gives what the menus want
        /// done, or "".
        public string Turn(string text)
        {
            var from = Stopwatch.GetTimestamp();
            double Since() => (Stopwatch.GetTimestamp() - from) * 1000.0 / Stopwatch.Frequency;
            var j = Json.Parse(text);
            var turn = j["t"].Number != 0;
            var read = Since();
            inside++;
            // Of a call within a call: only what is wanted from here on goes back with this one.
            var before = asked;
            asked = new List<Json>();
            string back;
            try
            {
                if (turn) voicesWanted = false;
                Stand(j);
                if (screens != null)
                {
                    foreach (var n in j["n"].Items) Safely(() => News(n.Items));
                    if (turn)
                    {
                        calls.Now.Events = j["e"].Each();
                        Safely(() => screens.Turn(calls.Now));
                        calls.Now.Events = Array.Empty<Json>();
                        if (j["bar"] is { IsObject: true } bar) Safely(() => Bar(bar));
                        foreach (var id in jobs.Where(p => p.Value.Cancelled).Select(p => p.Key)) Do("cancel", id);
                    }
                    Clock.Settle();
                }
                back = Answer();
            }
            finally
            {
                inside--;
                asked = before;
            }
            if (turn)
            {
                Turns++;
                Written += text.Length;
                Read += read;
                Took += Since();
            }
            return back;
        }
        static void Safely(Action f)
        {
            try { f(); }
            catch (Exception e) { Clock.Fault(e); }
        }
        string Answer()
        {
            var flags = Json.Object();
            if (screens != null)
            {
                var (making, covers, following, ride, voices, w, h) = (screens.MakingClip, screens.FilmCovers, screens.Following, screens.RideAlongDone, voicesWanted, Css.View.W, Css.View.H);
                if (making != told.making) flags["making"] = making;
                if (covers != told.covers) flags["covers"] = covers;
                if (following != told.following) flags["following"] = following;
                if (ride != told.ride) flags["ride"] = ride;
                if (voices != told.voices) flags["voices"] = voices;
                if (w != told.w || h != told.h) flags["size"] = Json.List(new Json[] { w, h });
                told = (making, covers, following, ride, voices, w, h);
            }
            var some = flags.Names.Any();
            if (asked.Count == 0 && !some) return "";
            var all = Json.Object();
            if (asked.Count > 0) all["q"] = Json.List(asked);
            if (some) all["f"] = flags;
            return all.ToString();
        }
        /// How often a hint on the display was used.
        public double HintUses(string id) => screens?.HintUses(id) ?? 0;
        /// What a crash report carries.
        public string Context() => (screens?.Context() ?? Json.Object()).ToString();

        void News(IReadOnlyList<Json> n)
        {
            switch (n[0].Text)
            {
                case "call": screens.CallFinished(n[1]); break;
                case "shift": screens.ShiftFinished(n[1]); break;
                case "closed": videos.Closed(); break;
                case "bestDone": videos.BestDone(); break;
                case "share": screens.ShareMarked(n[1].Number, n[2].Number); break;
                case "coopStarting": screens.CoopStarting(); break;
                case "coopStarted": screens.CoopStarted(n[1].IsTrue, (int)n[2].Number, n[3].Items.Select(m => m.Text).ToList()); break;
                case "room": screens.RoomChanged(); break;
                case "roomError": screens.RoomError(n[1].Text); break;
                case "roomClosed": screens.RoomClosed(); break;
                case "roomEnded": screens.RoomEnded(); break;
                case "stranded": screens.RoomStranded(n[1].Text); break;
                case "roomWatch": screens.RoomWatch(n[1]); break;
                case "hintUsed": screens.HintUsed(n[1].Text); break;
                case "closing": screens.Closing(); break;
                case "barTimeline": controls.SetTimeline(n[1].Number, n[2].Items, n[3].Items); break;
                case "barMarks": controls.SetMarks(Maybe(n[1]), Maybe(n[2])); break;
                case "barShow": controls.Show(); break;
                case "barHide": controls.Hide(); break;
                case "clipping":
                    if (jobs.TryGetValue((int)n[1].Number, out var going)) going.Progress(n[2].Number);
                    break;
                case "clip":
                    if (jobs.TryGetValue((int)n[1].Number, out var job))
                    {
                        jobs.Remove((int)n[1].Number);
                        job.Then(Film(n[2]), n[3].Text);
                    }
                    break;
                case "answer":
                    if (waiting.TryGetValue((int)n[1].Number, out var then))
                    {
                        waiting.Remove((int)n[1].Number);
                        then(n[2]);
                    }
                    break;
                default: throw new InvalidOperationException($"the script tells of \"{n[0].Text}\", and nobody here knows it");
            }
        }
        static double? Maybe(Json n) => n is { IsNumber: true } ? n.Number : (double?)null;
        static Core.FilmFile Film(Json f) => f is { IsObject: true } ? new Core.FilmFile { Path = f.Str("path"), Ext = f.Str("ext"), Seconds = f.Num("seconds"), Bytes = f.Num("bytes") } : null;
        void Bar(Json s) => controls.Update(new VideoUiState
        {
            Phase = s.Str("phase"), T = s.Num("t"), Duration = s.Num("duration"), Paused = s.Flag("paused"), Recording = s.Flag("recording"), CanRecord = s.Flag("canRecord"),
            Views = s["views"].Each().Select(v => (v.Str("id"), v.Str("label"))).ToList(), View = s.Str("view"),
        });

        // ---- The doors ----
        sealed class ForCalls : ICalls
        {
            readonly ScriptDoors s;
            public ForCalls(ScriptDoors s) => this.s = s;
            public PlayState Now { get; } = new PlayState();
            string mode = "menu";
            public string Mode
            {
                get => mode;
                set
                {
                    if (mode == value) return;
                    mode = value;
                    s.Do("mode", value);
                }
            }
            public void Start(Json options) => s.Do("start", options);
            public string StartShift(Json options) => s.Ask("startShift", options).Text;
            public void Stop()
            {
                (Now.World, Now.Shift, Now.Coop, Now.Act, Now.Horde) = (0, 0, false, null, null);
                s.Do("stop");
            }
            public void Pause() => s.Do("pause");
            public void Resume() => s.Do("resume");
            public void SettingsChanged() => s.Do("settings", (s.screens?.Settings ?? Settings.Load()).ToJson());
            public void CosmeticsChanged(Uniform u, Livery l) =>
                s.Do("dress", Json.Object(("rank", Locker.RankNow), ("livery", l.Id), ("sleeve", u.Sleeve), ("top", u.Top), ("bottom", u.Bottom)));
            public void ShowLevel(string mission, bool plain) => s.Do("level", mission, plain);
            public void SetTryOut(Json level) => s.Do("tryOut", level ?? Json.Null);
            public QualityPreset Graphics { get; set; } = QualityPreset.Of("medium");
            public (double geometries, double textures, double programs) Memory
            {
                get
                {
                    var m = s.Ask("memory").Items;
                    return (m[0].Number, m[1].Number, m[2].Number);
                }
            }
            public double? Fps { get; set; }
            /// 16 to 9, as large as fits in the middle of the window (`screen.getBoundingClientRect` of bridge/web.ts).
            public (double top, double height) Picture
            {
                get
                {
                    var high = 720 * Math.Min(Css.View.W / 1280, Css.View.H / 720);
                    return ((Css.View.H - high) / 2, high);
                }
            }
        }

        sealed class ForSounds : ISounds
        {
            readonly ScriptDoors s;
            bool awake;
            public ForSounds(ScriptDoors s) => this.s = s;
            public void Wake()
            {
                if (awake) return;
                awake = true;
                s.Do("wake");
            }
            public void Scene(string name) => s.Do("scene", name);
            public void Sting(string name) => s.Do("sting", name);
            public void StopSpeech() => s.Do("stopSpeech");
            public void MarkCall() => s.Do("markCall");
            public string VoicesLine() => s.Ask("voicesLine").Text;
            public void HoverTick() => s.Do("sfx", "hoverTick");
            public void Click() => s.Do("sfx", "click");
            public void CardSlam() => s.Do("sfx", "cardSlam");
            public void CardStamp() => s.Do("sfx", "cardStamp");
            /// The script does it in every picture until one comes without this.
            public void FilmVoices() => s.voicesWanted = true;
            public bool BrowserVoice { get => s.Ask("browserVoice").IsTrue; set => s.Do("setBrowserVoice", value); }
        }

        sealed class ForRoom : ICoopRoom
        {
            readonly ScriptDoors s;
            readonly Dictionary<string, double> pings = new Dictionary<string, double>();
            string server;
            public ForRoom(ScriptDoors s) => this.s = s;
            public string Status { get; private set; } = "idle";
            public string Code { get; private set; } = "";
            public string Id { get; private set; } = "";
            public int Me { get; private set; } = -1;
            public IReadOnlyList<(string id, string name)> Players { get; private set; } = Array.Empty<(string, string)>();
            public bool IsHost { get; private set; }
            public bool CanStepIn { get; private set; }
            public bool Rejoining { get; private set; }
            public bool HasWorld { get; private set; }
            public bool HasShift { get; private set; }
            public IReadOnlyList<string> Names { get; private set; } = Array.Empty<string>();
            public double PingMs { get; private set; }
            public Json Mission { get; private set; }
            public Json LagNow = Json.Object();
            public void Stand(Json r)
            {
                (Status, Code, Id, Me) = (r.Str("status"), r.Str("code"), r.Str("id"), (int)r.Num("me"));
                (IsHost, CanStepIn, Rejoining, HasWorld, HasShift) = (r.Flag("host"), r.Flag("stepIn"), r.Flag("again"), r.Flag("world"), r.Flag("shift"));
                (PingMs, Names, Mission) = (r.Num("ping"), r["names"].Each().Select(n => n.Text).ToList(), r["mission"] is { IsObject: true } m ? m : null);
                var all = r["players"].Each();
                Players = all.Select(p => (p.Items[0].Text, p.Items[1].Text)).ToList();
                pings.Clear();
                foreach (var p in all)
                {
                    if (p.Items[2].IsNumber) pings[p.Items[0].Text] = p.Items[2].Number;
                    s.voice.Stand(p.Items[0].Text, p.Items[3].IsTrue, p.Items[4].Number);
                }
            }
            public double? PingOf(string id) => pings.TryGetValue(id, out var ms) ? ms : (double?)null;
            public string ServerUrl() => server ??= s.Ask("server").Text;
            public void UseServer(string url)
            {
                server = null;
                s.Do("useServer", url);
            }
            public string JoinLink(string code) => s.Ask("joinLink", code).Text;
            public void Health(string url, Action<bool> then) => s.Later("health", ok => then(ok.IsTrue), url);
            public void Host(string name, Json pick) => s.Do("host", name, pick);
            public void Join(string code, string name) => s.Do("join", code, name);
            public void Start(Json pick) => s.Do("roomStart", pick ?? Json.Null);
            public void Stop() => s.Do("roomStop");
            public void StepOut() => s.Do("stepOut");
            public void StepIn() => s.Do("stepIn");
            public void Leave()
            {
                s.Do("leave");
                // In the middle of the script's turn that waits; whoever asks now has left all the same.
                if (s.inside == 0) return;
                (Status, IsHost, CanStepIn, Rejoining, HasWorld, HasShift, Me) = ("idle", false, false, false, false, false, -1);
                Players = Array.Empty<(string, string)>();
            }
            public void Watch(Json state) => s.Do("watch", state);
            public Json Lag() => LagNow;
            public string LagReport() => s.Ask("lagReport").Text;
            public string SavedSeat => s.Ask("seat").Text;
            public bool ComeBack() => s.Ask("comeBack").IsTrue;
            public void KeepForLater() => s.Do("keepForLater");
        }

        sealed class ForVoice : IRoomVoice
        {
            readonly ScriptDoors s;
            readonly Dictionary<string, (bool muted, double volume)> mates = new Dictionary<string, (bool, double)>();
            string trouble = "";
            public ForVoice(ScriptDoors s) => this.s = s;
            public string MicState { get; private set; } = "off";
            public bool SelfMuted { get; private set; }
            public bool Talking { get; private set; }
            public string Trouble() => trouble;
            public void Stand(Json v) => (MicState, SelfMuted, Talking, trouble) = (v.Items[0].Text, v.Items[1].IsTrue, v.Items[2].IsTrue, v.Items[3].Text ?? "");
            public void Stand(string id, bool muted, double volume) => mates[id] = (muted, volume);
            (bool muted, double volume) Of(string id) => mates.TryGetValue(id, out var m) ? m : (false, 1);
            public void Start() => s.Do("voiceStart");
            public void Stop() => s.Do("voiceStop");
            public void Sync() => s.Do("voiceSync");
            /// The script does this by itself in every picture of a co-op call.
            public void Update() { }
            public void Mute(string id, bool on)
            {
                mates[id] = (on, Of(id).volume);
                s.Do("mute", id, on);
            }
            public bool Muted(string id) => Of(id).muted;
            public void SetVolume(string id, double v)
            {
                mates[id] = (Of(id).muted, v);
                s.Do("volume", id, v);
            }
            public double Volume(string id) => Of(id).volume;
        }

        sealed class ForVideos : IVideos, IVideoActions
        {
            readonly ScriptDoors s;
            /// A video is on the screen, and what comes after the shift's best moments.
            bool on;
            Action best;
            public string Cannot;
            public Json Watch = Json.Object();
            public ForVideos(ScriptDoors s) => this.s = s;
            /// The script has the review with the footage.
            static Json Slim(Json part)
            {
                var p = part.Copy();
                p.Remove("review");
                return p;
            }
            public void Start(Json rec, Json review, int me, bool quiet = false)
            {
                (on, best) = (!quiet, null);
                s.Do("video", rec, me, quiet);
            }
            public void PlayBest(IReadOnlyList<Json> parts, int me, Action done)
            {
                (on, best) = (true, done);
                s.Do("best", Json.List(parts.Select(Slim)), me);
            }
            public bool ShowsBest => best != null;
            public void Exit()
            {
                s.Do("exitVideo");
                if (best != null) BestDone();
                else Closed();
            }
            public void Closed()
            {
                if (!on) return;
                on = false;
                s.screens.VideoClosed();
            }
            public void BestDone()
            {
                var then = best;
                (on, best) = (false, null);
                then?.Invoke();
            }
            public Json WatchState() => Watch;
            public void Follow(Json state) => s.Do("follow", state);
            public void Buttons(bool on) => s.Do("buttons", on);
            public string CannotClip() => Cannot;
            void Make(ClipJob job, string what, params Json[] with)
            {
                s.jobs[++s.last] = job;
                s.Do(what, with.Prepend((Json)s.last).ToArray());
            }
            public void MakeClip(double start, double end, string format, bool background, ClipJob job) => Make(job, "clip", start, end, format, background);
            public void MakeReel(IReadOnlyList<Json> parts, Json card, string format, int me, ClipJob job) => Make(job, "reel", Json.List(parts.Select(Slim)), card, format, me);
            public void MakeStill(double at, string format, Action<Core.FilmFile, string> then) => Make(new ClipJob { Then = then }, "still", at, format);
            /// No computer this runs on has one that takes a file.
            public Action ShareSheet(Core.FilmFile film, string name, string title) => null;

            void Press(string what, params Json[] with) => s.Do("bar", with.Prepend((Json)what).ToArray());
            void IVideoActions.TogglePlay() => Press("togglePlay");
            void IVideoActions.Back() => Press("back");
            void IVideoActions.Next() => Press("next");
            void IVideoActions.SeekFraction(double f) => Press("seekFraction", f);
            void IVideoActions.SeekTo(double t) => Press("seekTo", t);
            void IVideoActions.ToggleRecord() => Press("toggleRecord");
            void IVideoActions.Again() => Press("again");
            void IVideoActions.Camera(string id) => Press("camera", id);
            void IVideoActions.MarkIn() => Press("markIn");
            void IVideoActions.MarkOut() => Press("markOut");
            void IVideoActions.Share() => Press("share");
        }

        /// The recorders want to be asked every picture. The script does that, and hears only when something changes.
        sealed class ForFilms : IFilms
        {
            readonly ScriptDoors s;
            (bool on, bool paused) bugs;
            /// A whole call is filmed: whether it stands still.
            bool? call;
            public ForFilms(ScriptDoors s) => this.s = s;
            public bool Supported { get; set; }
            public bool Recording { get; private set; }
            public void Tick(double ms, bool playing, bool paused)
            {
                Recording = Supported && playing && (Recording || !paused);
                if (bugs == (playing, paused)) return;
                bugs = (playing, paused);
                s.Do("bugFilm", playing, paused);
            }
            public void Take(Action<Core.FilmFile> then)
            {
                Recording = false;
                s.Later("takeBug", f => then(Film(f)));
            }
            public void CallTick(double ms, bool paused)
            {
                if (call == paused) return;
                call = paused;
                s.Do("callFilm", paused);
            }
            public void CallTake(Action<IReadOnlyList<Core.FilmFile>> then)
            {
                call = null;
                s.Later("takeCall", all => then(all.Items.Select(Film).ToList()));
            }
            public void CallStop()
            {
                if (call == null) return;
                call = null;
                s.Do("stopCall");
            }
        }

        sealed class ForReports : IReports
        {
            readonly ScriptDoors s;
            public ForReports(ScriptDoors s) => this.s = s;
            public string Build { get; set; }
            public string System { get; set; }
            public bool Sends { get; set; }
            /// The game in Unity hands nobody its log yet.
            public string LogTail() => null;
            public void Send(string kind, string text, Json context, Action<Json> then) => s.Later("report", then, kind, text, context ?? Json.Null);
            public void SendFilm(string text, Core.FilmFile film, string name, Json about, Json replay, string replayName, double waitMs, Action<string> then) =>
                s.Later("sendFilm", id => then(id.Text), text, Json.Object(("path", film.Path), ("bytes", film.Bytes)), name, about, replay ?? Json.Null, replayName, waitMs);
            public void Count(Json what, bool allowed) => s.Do("count", what, allowed);
            public void Flush(bool allowed) => s.Do("flush", allowed);
        }

        /// The lobby's microphone test.
        sealed class ForMic : IMicInput
        {
            readonly ScriptDoors s;
            public ForMic(ScriptDoors s) => this.s = s;
            public void Open(Action<IMicStream> yes, Action no)
            {
                var id = 0;
                id = s.Later("micOpen", ok =>
                {
                    if (ok.IsTrue) yes(new Stream(s, id));
                    else no();
                });
            }
            sealed class Stream : IMicStream
            {
                readonly ScriptDoors s;
                readonly int id;
                public Stream(ScriptDoors s, int id) => (this.s, this.id) = (s, id);
                public void Last(byte[] to)
                {
                    var all = s.Ask("micLast", id, to.Length).Text.Split(',');
                    for (var i = 0; i < to.Length; i++) to[i] = i < all.Length && byte.TryParse(all[i], out var v) ? v : (byte)128;
                }
                public void Close() => s.Do("micClose", id);
            }
        }
        /// The one in the settings.
        sealed class ForTest : IMicCapture
        {
            readonly ScriptDoors s;
            public ForTest(ScriptDoors s) => this.s = s;
            public string State { get; set; } = "idle";
            public double Level { get; set; }
            public void Open(Action<bool> then) => s.Later("testOpen", ok => then(ok.IsTrue));
            public void Begin() => s.Do("testBegin");
            public void Decay(double dt) => s.Do("testDecay", dt);
            public void Close() => s.Do("testClose");
        }
    }
}
