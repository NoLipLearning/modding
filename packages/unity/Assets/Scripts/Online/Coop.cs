using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

namespace PaidLeave.Online
{
    public enum CoopStatus { Idle, Connecting, Lobby, Playing, Ended, Closed }

    /// Why this copy of the call can't go on after the line dropped.
    public enum Stranded
    {
        /// It was over before you got back in: you are in the room's lobby.
        Over,
        /// The room is gone or full, or never answered.
        Gone,
        /// It dropped while you were in the lobby, and you are in the room again.
        Back,
        /// The server restarted; the room is back under the same code, and the call starts over.
        Reopened,
    }

    /// `Oi`: their officer on the call under way (-1 in the lobby or before their first tick).
    public sealed class RoomPlayer
    {
        public string Id, Name;
        public bool Host;
        public int Oi;
    }

    /// What friends' voices need of the room.
    public interface IRoom
    {
        /// Your player id.
        string Id { get; }
        IReadOnlyList<RoomPlayer> Players { get; }
        /// Sends voice set-up data to one other player.
        void Signal(string to, Json data);
    }

    /// What the game does when something happens in the room. Any of them may be left out.
    public sealed class CoopHooks
    {
        /// The room changed (someone joined or left, the call started or ended).
        public Action OnRoom;
        /// A call starts (or you joined one under way): play the world as officer `me`.
        public Action<IWorld, int> OnStart;
        /// A Patrol Shift starts (or you joined one under way): play it as officer `me`.
        public Action<IShift, int> OnStartShift;
        /// The shift or the world was replaced (a resync); keep playing it.
        public Action<IShift> OnShift;
        public Action<IWorld> OnWorld;
        /// Something went wrong that the player should read (a bad code, a full room).
        public Action<string> OnError;
        /// The connection dropped.
        public Action OnClose;
        /// The host's incident video moved on: follow it (watching together).
        public Action<WatchState> OnWatch;
        /// A guest following a replay still has the call locally if the socket drops.
        public Func<bool> Watching;
        /// The call ended on the server (finished, or the host ended it early).
        public Action OnEnd;
        public Action<Stranded> OnStranded;
        /// Voice set-up data from another player.
        public Action<string, Json> OnSignal;
    }

    /// One co-op connection. The server sends each tick's inputs; this steps the local copy of the world with them, so
    /// everything on screen reads a normal world. Your own inputs go up as you play, and until the server has used them your
    /// officer is drawn where they will take you.
    public sealed class Coop : IRoom
    {
        /// How many server ticks the jitter buffer aims to hold (2 = about 66 ms of smoothing).
        public const int BufferTarget = 2;
        /// Past this many (the game isn't pumping, say from the lobby), they are all played at once.
        const int MaxBuffer = 30;
        /// After the connection drops: how often, and how many times, to try getting back in (as long as the seat is kept).
        public const double RejoinMs = 3000;
        public const int RejoinTries = (int)(SavedSeats.SeatMs / RejoinMs);
        /// Pings in a row (one every two seconds) with nothing at all from the server before the line counts as dead.
        const int DeadPings = 5;

        readonly CoopHooks hooks;
        readonly IRules rules;
        readonly Func<string, ISocket> dial;
        readonly IClock clock;
        readonly SavedSeats seats;
        readonly Func<string> url;
        readonly double rejoinMs;

        ISocket ws;
        string you = "";
        List<RoomPlayer> players = new List<RoomPlayer>();
        /// Each player's own ping average, as the server last passed it on (by id).
        readonly Dictionary<string, double> mates = new Dictionary<string, double>();
        /// A call is under way in the room, whether or not you are on it.
        bool roomPlaying;
        List<string> names = new List<string>();
        double seq;
        List<WireInput> pending = new List<WireInput>();
        bool resyncing;
        double lastTickAt;
        /// Ticks from the server not yet played: the jitter buffer. Ticks often arrive in bunches over a real connection; applied
        /// the moment they landed, everyone else jumped forward and then froze. `Pump` plays them out at the game's own pace.
        readonly List<ServerTick> ticks = new List<ServerTick>();
        int? pingTimer;
        readonly List<string> outbox = new List<string>();
        /// The name you joined under, and this game's secret for its seat: joining with it takes the seat back, even from its own dead line.
        string myName = "", key = "";
        /// How many tries are left to get back into a call that dropped.
        int rejoinLeft;
        int? rejoinTimer;
        /// Trying to get back into a call, up to and including the last try.
        bool gettingBack;
        /// It dropped in the lobby: there is a room to get back to, but no call of yours.
        bool fromLobby;
        /// The server restarted and forgot the room: this copy of the game opened it again.
        bool reopened;
        /// Who was in the room before a reload, host first.
        List<string> lastSeen = new List<string>();

        /// `dial` opens a line to an address (`Line`). `url` says where the server is each time it is needed.
        public Coop(CoopHooks hooks, IRules rules, Func<string, ISocket> dial, IClock clock, SavedSeats seats, Func<string> url, double rejoinMs = RejoinMs)
        {
            (this.hooks, this.rules, this.dial, this.clock) = (hooks, rules, dial, clock);
            (this.seats, this.url, this.rejoinMs) = (seats, url, rejoinMs);
        }

        public CoopStatus Status { get; private set; }
        public string Code { get; private set; } = "";
        public IReadOnlyList<RoomPlayer> Players => players;
        /// What the room plays (`MissionPick` in sim/src/net.ts), as the server sent it.
        public Json Mission { get; private set; }
        public bool IsHost => you != "" && players.Count > 0 && players[0].Id == you;
        public IWorld World { get; private set; }
        /// On a co-op Patrol Shift: the shift (and `World` is whichever world it is in).
        public IShift Shift { get; private set; }
        /// Your officer on the call (-1 before it starts).
        public int Me { get; private set; } = -1;
        /// Every officer's name, same order as the world's officers.
        public IReadOnlyList<string> Names => names;
        public string Id => you;
        /// Ping, server load and resyncs for the lag readout.
        public LagMeter Lag { get; } = new LagMeter();
        public double PingMs => Lag.Last;
        /// Server ticks waiting in the jitter buffer.
        public int Buffered => ticks.Count;
        /// Milliseconds since the last server tick arrived (smooths drawing between ticks).
        public double SinceTick() => clock.Now - lastTickAt;
        /// True while it is trying to get back into a call after the connection dropped.
        public bool Rejoining => Status != CoopStatus.Playing && rejoinLeft > 0;
        /// The line dropped while you were in the lobby, and it is trying to get you back in the room.
        public bool InLobbyDrop => gettingBack && fromLobby;
        /// You are in the lobby while the others are on a call you can get into.
        public bool CanStepIn => Status == CoopStatus.Lobby && roomPlaying;

        /// A player's ping to the server in ms (yours is measured here), or null before one arrives.
        public double? PingOf(string id)
        {
            if (id == you && Lag.Last != 0) return Js.Round(Lag.Summary().Ping.Avg);
            return mates.TryGetValue(id, out var ms) ? ms : (double?)null;
        }

        SavedSeat Seat() => new SavedSeat(Code, myName, key, Status == CoopStatus.Lobby, Mission, players.Select(p => p.Name));

        /// The connection dropped mid-call: join the same room again under the same name.
        void TryRejoin()
        {
            rejoinTimer = null;
            if (Status != CoopStatus.Closed || rejoinLeft <= 0 || Code == "") return;
            rejoinLeft--;
            Open();
            Send(Knock(Code));
        }
        Json Knock(string code) => Json.Object(("t", "join"), ("v", FromRulesOnline.NetVersion), ("code", code), ("name", myName), ("key", key));

        void Send(Json m)
        {
            if (ws?.ReadyState == Line.Open) ws.Send(m.ToString());
            else outbox.Add(m.ToString());
        }

        void Open()
        {
            if (ws != null && ws.ReadyState <= Line.Open) return;
            Status = CoopStatus.Connecting;
            var sock = dial(url());
            ws = sock;
            var unanswered = 0;
            sock.OnOpen = () =>
            {
                var all = outbox.ToArray();
                outbox.Clear();
                foreach (var m in all) sock.Send(m);
                pingTimer = clock.Every(2000, () =>
                {
                    // Wi-Fi that went away can leave a line open for minutes: hang up and dial again.
                    if (++unanswered > DeadPings)
                    {
                        sock.Close();
                        HungUp(sock, 0);
                        return;
                    }
                    if (myName != "" && Code != "") seats.SaveSeat(Seat());
                    var s = Lag.Summary().Ping;
                    var ping = Json.Object(("t", "ping"), ("at", clock.Now));
                    if (s.Samples > 0) ping["ms"] = s.Avg;
                    Send(ping);
                });
            };
            sock.OnMessage = text =>
            {
                unanswered = 0;
                try { OnMsg(Json.Parse(text) ?? throw new FormatException("The server sent something that is not JSON")); }
                catch (Exception e) { hooks.OnError?.Invoke(e.Message); }
            };
            sock.OnClose = code => HungUp(sock, code);
        }

        void HungUp(ISocket sock, int code)
        {
            if (ws != sock) return;
            if (pingTimer is { } p) clock.Stop(p);
            var was = Status;
            ws = null;
            Status = CoopStatus.Closed;
            outbox.Clear();
            // Mid-call the server keeps your officer for you: try to get back to them.
            var watching = (was == CoopStatus.Ended || was == CoopStatus.Lobby) && hooks.Watching?.Invoke() == true;
            if ((was == CoopStatus.Playing || was == CoopStatus.Lobby || watching) && Code != "" && myName != "")
            {
                fromLobby = was == CoopStatus.Lobby && !watching;
                // Playing on in another window: leave the seat to it.
                rejoinLeft = code == FromRulesOnline.TakenOver ? 0 : RejoinTries;
                gettingBack = true;
            }
            if (rejoinLeft > 0 && was != CoopStatus.Idle) rejoinTimer = clock.After(rejoinMs, TryRejoin);
            if (was != CoopStatus.Idle) hooks.OnClose?.Invoke();
            if (gettingBack && rejoinLeft <= 0) Strand(Stranded.Gone);
        }

        void Strand(Stranded why)
        {
            if (!gettingBack) return;
            gettingBack = false;
            rejoinLeft = 0;
            var again = reopened && why == Stranded.Over;
            reopened = false;
            hooks.OnStranded?.Invoke(again ? Stranded.Reopened : why == Stranded.Over && fromLobby ? Stranded.Back : why);
        }

        /// Applies one tick from the server to the local copy of the call.
        void ApplyServerTick(ServerTick m)
        {
            if (World == null) return;
            names.AddRange(m.Joins);
            var ok = Shift != null ? FromRulesOnline.ApplyShiftTick(rules, Shift, m) : FromRulesOnline.ApplyTick(rules, World, m);
            if (Shift != null) World = Shift.World;
            rules.ViewAs(World, Me);
            var acked = Me >= 0 && Me < m.Acks.Count ? m.Acks[Me] : 0;
            pending = pending.Where(w => (w.Q ?? 0) > acked).ToList();
            lastTickAt = clock.Now;
            if (!ok && !resyncing)
            {
                resyncing = true;
                Lag.Resync();
                Send(Json.Object(("t", "resync")));
            }
        }

        /// Plays out every buffered tick at once (before a snapshot, an end or a new start).
        void Flush()
        {
            var all = ticks.ToArray();
            ticks.Clear();
            foreach (var t in all) ApplyServerTick(t);
        }
        ServerTick NextTick()
        {
            var t = ticks[0];
            ticks.RemoveAt(0);
            return t;
        }

        void OnMsg(Json m)
        {
            if (m.Is == Json.Kind.Null) throw new FormatException("The server sent nothing");
            var t = m["t"]?.Text;
            // Anything but a tick lands after the ticks that came before it.
            if (t != "tick" && t != "pong" && t != "signal") Flush();
            switch (t)
            {
                case "room":
                    var playing = m.Field("playing") is { IsTrue: true };
                    Code = m["code"].Text;
                    you = m["you"].Text;
                    players = m["players"].Items.Select(p => new RoomPlayer
                    {
                        Id = p["id"].Text, Name = p["name"].Text, Host = p.Field("host") is { IsTrue: true }, Oi = p.Field("oi") is { } oi ? (int)oi.Number : -1,
                    }).ToList();
                    lastSeen = new List<string>();
                    Mission = m.Field("mission");
                    roomPlaying = playing;
                    // The name the room gave you ("Officer 2"): your officer is kept under it.
                    myName = players.Find(p => p.Id == you)?.Name ?? myName;
                    seats.SaveSeat(Seat());
                    if (!playing && Status != CoopStatus.Ended) Status = CoopStatus.Lobby;
                    if (!playing) rejoinLeft = 0;
                    hooks.OnRoom?.Invoke();
                    if (!playing) Strand(Stranded.Over);
                    return;
                case "start":
                {
                    var (oldShift, oldWorld) = (Shift, World);
                    Shift = m.Field("shift") is { } s ? ShiftFrom(s) : null;
                    World = Shift != null ? Shift.World : WorldFrom(m["snap"]);
                    // Back in after the line dropped: what was filmed so far goes on, also for the shift's end.
                    if (Shift != null && oldShift != null) KeepFilms(oldShift, Shift);
                    else if (Shift == null && oldWorld != null) KeepFrames(oldWorld, World);
                    Me = (int)m["you"].Number;
                    names = m["names"].Items.Select(n => n.Text).ToList();
                    rejoinLeft = 0;
                    gettingBack = false;
                    ticks.Clear();
                    pending = new List<WireInput>();
                    resyncing = false;
                    rules.ViewAs(World, Me);
                    Status = CoopStatus.Playing;
                    lastTickAt = clock.Now;
                    if (Shift != null) hooks.OnStartShift?.Invoke(Shift, Me);
                    else hooks.OnStart?.Invoke(World, Me);
                    hooks.OnRoom?.Invoke();
                    return;
                }
                case "tick":
                    // Still on its way when you stepped out to the lobby.
                    if (Status != CoopStatus.Playing) return;
                    // Into the jitter buffer: `Pump` plays them out one per tick (see there).
                    ticks.Add(ServerTick.Read(m));
                    if (ticks.Count > MaxBuffer) Flush();
                    return;
                case "snap":
                {
                    if (Status != CoopStatus.Playing) return;
                    if (m.Field("shift") is { } s)
                    {
                        var freshShift = ShiftFrom(s);
                        if (Shift != null) KeepFilms(Shift, freshShift);
                        Shift = freshShift;
                        World = freshShift.World;
                        rules.ViewAs(World, Me);
                        resyncing = false;
                        hooks.OnShift?.Invoke(freshShift);
                        return;
                    }
                    var fresh = WorldFrom(m["snap"]);
                    if (World != null) fresh.Frames = World.Frames;
                    World = fresh;
                    rules.ViewAs(World, Me);
                    resyncing = false;
                    hooks.OnWorld?.Invoke(World);
                    return;
                }
                case "end":
                    // Seen from the lobby there is nothing to review.
                    if (Status != CoopStatus.Playing) return;
                    Status = CoopStatus.Ended;
                    hooks.OnRoom?.Invoke();
                    hooks.OnEnd?.Invoke();
                    return;
                case "error":
                    var code = m["code"]?.Text;
                    // The room went with the server: open it again under the same code for everybody.
                    if (code == "noRoom" && gettingBack && Mission != null && !reopened)
                    {
                        reopened = true;
                        var who = lastSeen.Count > 0 ? lastSeen : players.Select(p => p.Name);
                        Send(Json.Object(("t", "host"), ("v", FromRulesOnline.NetVersion), ("name", myName), ("mission", Mission), ("key", key),
                            ("again", Json.Object(("code", Code), ("names", Json.List(who.Select(n => (Json)n)))))));
                        return;
                    }
                    // The room is gone or full: no use knocking again.
                    hooks.OnError?.Invoke(m["text"]?.Text);
                    if (code == "noRoom" || code == "full" || code == "version") Strand(Stranded.Gone);
                    return;
                case "pong":
                    Lag.Pong(clock.Now - m.Sum("at"), ServerLoad.From(m.Field("load")));
                    if (m.Field("mates") is { } them) foreach (var x in them.Items) mates[x["id"].Text] = x["ms"].Number;
                    return;
                case "watch":
                    hooks.OnWatch?.Invoke(m.Field("state") is { } state ? Replay.Json.Read<WatchState>(state.ToString()) : null);
                    return;
                case "signal":
                    hooks.OnSignal?.Invoke(m["from"]?.Text, m["data"]);
                    return;
            }
        }

        IWorld WorldFrom(Json snap)
        {
            string incident = snap["incidentId"]?.Text, level = snap["levelId"]?.Text;
            if (!rules.HasIncident(incident) || !rules.HasLevel(level)) throw new InvalidOperationException($"this build has no {incident} on {level}");
            return rules.Restore(level, incident, snap);
        }
        IShift ShiftFrom(Json snap)
        {
            var level = snap["levelId"]?.Text;
            if (!rules.HasLevel(level)) throw new InvalidOperationException($"this build has no level {level}");
            return rules.RestoreShift(level, snap);
        }

        /// The same call further on: not another run of it that happens to have the same seed.
        static bool GoesOn(IWorld a, IWorld b) => SameScene.Same(a, b) && (a.LastFrameT ?? 0) <= b.T + 1e-6;

        /// A call just built from a snapshot, not in use yet, takes over the film this game has of it (the recording, not how things stand).
        static void KeepFrames(IWorld old, IWorld fresh)
        {
            if (GoesOn(old, fresh)) fresh.Frames = old.Frames;
        }

        /// A snapshot leaves the films out (too big): the calls this player was on keep theirs.
        static void KeepFilms(IShift old, IShift fresh)
        {
            for (var i = 0; i < fresh.Calls.Count && i < old.Calls.Count; i++)
            {
                var (was, c) = (old.Calls[i], fresh.Calls[i]);
                if (was.Recording != null && was.IncidentId == c.IncidentId && was.OfferedAt == c.OfferedAt) c.Recording = was.Recording;
            }
            if (fresh.Call != null && old.Call != null) KeepFrames(old.Call, fresh.Call);
        }

        /// Called once per game tick: plays one buffered server tick, or more when the buffer has grown past its target
        /// (catching up after a stall without falling ever further behind).
        public void Pump()
        {
            Lag.Buffer(ticks.Count);
            if (ticks.Count > 0) ApplyServerTick(NextTick());
            while (ticks.Count > BufferTarget) ApplyServerTick(NextTick());
        }

        /// After a restart of the game: back into the room it was in. False when there is none.
        public bool ComeBack()
        {
            var was = seats.Saved();
            if (was == null || Status != CoopStatus.Idle) return false;
            (Code, myName, key, fromLobby) = (was.Code, was.Name, was.Key, was.Lobby);
            Mission = was.Mission;
            lastSeen = was.Names ?? new List<string>();
            // This game has it: another one must not find it as well.
            seats.TakeLeft(Code, myName);
            Status = CoopStatus.Closed;
            gettingBack = true;
            rejoinLeft = RejoinTries;
            TryRejoin();
            return true;
        }

        /// Opens a room. `pick`: a MissionPick, such as {"incidentId":"traffic-stop"}.
        public void Host(string name, Json pick)
        {
            myName = name;
            key = seats.NewKey();
            gettingBack = false;
            rejoinLeft = 0;
            Open();
            Send(Json.Object(("t", "host"), ("v", FromRulesOnline.NetVersion), ("name", name), ("mission", pick), ("key", key)));
        }

        public void Join(string roomCode, string name)
        {
            var room = Text.Upper(Text.Trim(roomCode));
            myName = name;
            key = seats.TakeLeft(room, name) ?? seats.NewKey();
            gettingBack = false;
            rejoinLeft = 0;
            Open();
            Send(Knock(room));
        }

        /// Host only: start the call (again), or another one.
        public void Start(Json pick = null) => Send(Json.Object(("t", "start"), ("mission", pick)));
        public void Signal(string to, Json data) => Send(Json.Object(("t", "signal"), ("to", to), ("data", data)));

        /// Sends this tick's input (call it at the rules' 30 a second).
        public void SendInput(PlayerInput input)
        {
            if (Status != CoopStatus.Playing) return;
            var w = WireInput.To(input);
            w.Q = ++seq;
            pending.Add(w);
            if (pending.Count > 60) pending.RemoveAt(0);
            Send(Json.Object(("t", "input"), ("input", w.ToJson())));
        }

        /// Your officer moved through the inputs the server hasn't used yet. Null: draw the one in the world.
        public IOfficer Predicted()
        {
            // In a car seat the car moves you, and the server's next tick is close enough.
            if (World == null || Me < 0 || Me < World.Officers.Count && World.Officers[Me].Seated) return null;
            // With the goggles on your keys fly the drone, and your officer stands still.
            if (rules.FpvFlying(World)) return null;
            return rules.PredictOfficer(World, Me, pending.Select(w => w.From()).ToList());
        }

        /// Host only: tell the room where the incident video is.
        public void Watch(WatchState s)
        {
            var j = Json.Object(("on", s.on), ("t", s.t), ("paused", s.paused));
            void Put(string name, Json v) { if (!(v is null)) j[name] = v; }
            Json Some(double? v) => v is { } n ? n : (Json)null;
            Put("seekId", Some(s.seekId));
            Put("directorCam", Some(s.directorCam));
            Put("phase", s.phase == null ? null : (Json)s.phase);
            Put("dispatch", s.dispatch is { } d ? d : (Json)null);
            Put("holdIndex", Some(s.holdIndex));
            Put("elapsed", Some(s.elapsed));
            Put("n", Some(s.n));
            Send(Json.Object(("t", "watch"), ("state", j)));
        }

        /// Host only: end the call for everyone and go back to the lobby.
        public void Stop() => Send(Json.Object(("t", "stop")));

        /// Out of the call and into the lobby: your officer waits for you, safe.
        public void StepOut()
        {
            if (Status != CoopStatus.Playing) return;
            Send(Json.Object(("t", "seat"), ("on", false)));
            Status = CoopStatus.Lobby;
            ticks.Clear();
            pending = new List<WireInput>();
            World = null;
            Shift = null;
            Me = -1;
            hooks.OnRoom?.Invoke();
        }

        /// Back into the call from the lobby.
        public void StepIn() => Send(Json.Object(("t", "seat"), ("on", true)));

        public void Leave()
        {
            seats.ClearSeat();
            if (Code != "") seats.KeepForLater(Seat());
            Status = CoopStatus.Idle;
            rejoinLeft = 0;
            gettingBack = false;
            // A room asked for but never opened must not be opened by the next connection.
            outbox.Clear();
            if (rejoinTimer is { } r) clock.Stop(r);
            rejoinTimer = null;
            ticks.Clear();
            var sock = ws;
            ws = null;
            if (pingTimer is { } p) clock.Stop(p);
            sock?.Close();
            World = null;
            Shift = null;
            Me = -1;
            players = new List<RoomPlayer>();
            Code = "";
        }
    }
}
