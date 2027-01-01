using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Text.RegularExpressions;
using PaidLeave.Core;
using PaidLeave.Front;
using Json = PaidLeave.Front.Json;

namespace PaidLeave.Online
{
    /// One connected player of a game hosted on this computer.
    public sealed class Guest
    {
        internal string Id, Name = "", Key;
        internal Action<string> Send;
        /// Hangs up on this player's line: a newer one took its place.
        internal Action Drop;
        internal HostRoom Room;
        /// Their officer on the call; -1 in the lobby.
        internal int Oi = -1;
        /// Their own last reported ping.
        internal double? Ms;
        /// When they first came into the room compared with the others: the lowest is the host.
        internal int Rank;
        internal void Tell(Json m) => Send(m.ToString());
        internal void Error(string code, string text) => Tell(Json.Object(("t", "error"), ("code", code), ("text", text)));
    }

    /// A co-op room (server/src/room.ts): a short code, up to five players and the call they play. Whoever comes in during a call gets an
    /// officer on the next tick; whoever drops out leaves theirs standing, safe, and gets the same one back.
    public sealed class HostRoom
    {
        static readonly int Most = (int)Sim.WorldRules.MAX_OFFICERS;
        readonly HostRooms all;
        internal readonly string Code;
        internal readonly List<Guest> Players = new List<Guest>();
        Json mission;
        Sim.World world;
        Sim.Shift shift;
        internal bool Playing { get; private set; }
        internal double EmptyFor;

        List<Sim.InputQueue> queues = new List<Sim.InputQueue>();
        readonly List<Guest> joining = new List<Guest>();
        /// Officers whose player left during the call, by name, and the secret it takes to get them back.
        readonly Dictionary<string, (int oi, string key)> vacant = new Dictionary<string, (int, string)>();
        readonly List<(Guest p, int oi)> returning = new List<(Guest, int)>();
        readonly List<int> left = new List<int>();
        /// Everybody who was ever in this room, in the order they came.
        readonly List<(string name, string key)> came = new List<(string, string)>();

        internal HostRoom(HostRooms all, string code, Json mission, IEnumerable<string> before)
        {
            (this.all, Code, this.mission) = (all, code, mission);
            foreach (var name in before) came.Add((name, null));
        }

        int RankOf(Guest p)
        {
            var i = p.Key != null ? came.FindIndex(c => c.key == p.Key) : -1;
            if (i < 0) i = came.FindIndex(c => c.key == null && c.name == p.Name);
            if (i < 0)
            {
                came.Add((p.Name, null));
                i = came.Count - 1;
            }
            if (p.Key != null) came[i] = (came[i].name, p.Key);
            return i;
        }

        internal Guest Host => Players.Count > 0 ? Players[0] : null;
        int Officers => world?.officers.Count ?? 0;

        internal bool Add(Guest p)
        {
            if (Players.Count >= Most) return false;
            // Someone who dropped out comes back to their own officer, even when every seat is taken.
            if (p.Key != null && Playing)
                foreach (var v in vacant)
                    if (v.Value.key == p.Key) { p.Name = v.Key; break; }
            // Seats are kept by name, so no two players share one, and nobody gets another's by typing it.
            bool Taken(string name) => Players.Any(x => x.Name == name) || Playing && !MayTake(p, name);
            if (Taken(p.Name))
            {
                var n = 2;
                while (Taken($"{p.Name} {n}")) n++;
                p.Name = $"{p.Name} {n}";
            }
            if (Playing && !vacant.ContainsKey(p.Name) && Math.Max(Players.Count, Officers + joining.Count) >= Most) return false;
            p.Rank = RankOf(p);
            var at = Players.FindIndex(x => x.Rank > p.Rank);
            Players.Insert(at < 0 ? Players.Count : at, p);
            EmptyFor = 0;
            (p.Room, p.Oi) = (this, -1);
            Seat(p);
            TellRoom();
            return true;
        }

        /// A player came back while their old line still looked alive: the new line gets the seat.
        internal void TakeOver(Guest p)
        {
            var old = p.Key != null ? Players.Find(x => x.Key == p.Key) : null;
            if (old == null || old == p) return;
            Remove(old);
            p.Name = old.Name;
            old.Drop();
            Add(p);
        }

        bool MayTake(Guest p, string name) => !vacant.TryGetValue(name, out var seat) || seat.key == null || seat.key == p.Key;

        /// Puts them in the call on the next tick.
        void Seat(Guest p)
        {
            if (!Playing) return;
            if (!vacant.TryGetValue(p.Name, out var old)) { joining.Add(p); return; }
            vacant.Remove(p.Name);
            returning.Add((p, old.oi));
        }

        internal bool StepIn(Guest p)
        {
            if (!Playing || p.Oi >= 0 || joining.Contains(p) || returning.Any(r => r.p == p)) return true;
            if (!vacant.ContainsKey(p.Name) && Officers + joining.Count >= Most) return false;
            Seat(p);
            return true;
        }

        internal void StepOut(Guest p)
        {
            if (!Playing) return;
            Unseat(p);
            TellRoom();
        }

        void Park(Guest p, int oi)
        {
            var other = vacant.TryGetValue(p.Name, out var had) && had.oi != oi;
            vacant[other ? $"{p.Name}#{oi}" : p.Name] = (oi, p.Key);
        }

        internal void Remove(Guest p)
        {
            if (!Players.Remove(p)) return;
            Unseat(p);
            p.Room = null;
            TellRoom();
        }

        void Unseat(Guest p)
        {
            joining.Remove(p);
            if (world != null && Playing && p.Oi >= 0)
            {
                queues[p.Oi] = Idle(p.Oi);
                Park(p, p.Oi);
                left.Add(p.Oi);
            }
            // Gone again before they were seated: the seat stays theirs.
            var back = returning.FindIndex(r => r.p == p);
            if (back >= 0)
            {
                Park(p, returning[back].oi);
                returning.RemoveAt(back);
            }
            p.Oi = -1;
        }

        Sim.InputQueue Idle(int i) => new Sim.InputQueue(new Sim.NozzleFightResult { yaw = world.officers[i].yaw, pitch = world.officers[i].pitch });

        /// Everyone goes back to the lobby; the room stays open.
        internal void Stop()
        {
            if (!Playing) return;
            Playing = false;
            foreach (var p in Players.ToList()) p.Tell(Json.Object(("t", "end")));
            TellRoom();
        }

        /// Builds the call with every player in it. What is wrong, or null.
        internal string Start(Json pick)
        {
            pick = pick ?? mission;
            try { Build(pick); }
            catch (Exception e) { return e.Message; }
            mission = pick;
            for (var i = 0; i < Players.Count; i++) Players[i].Oi = i;
            queues = world.officers.Select((_, i) => Idle(i)).ToList();
            joining.Clear();
            vacant.Clear();
            returning.Clear();
            left.Clear();
            Playing = true;
            TellStart(Players);
            TellRoom();
            return null;
        }

        void Build(Json pick)
        {
            var files = all.Files;
            string Said(string name) => pick.Field(name)?.Text;
            var march = pick.Field("protest").Yes();
            var horde = march || pick.Field("horde").Yes();
            var id = horde ? Sim.Horde.HORDE_INCIDENT : Said("incidentId");
            var (seed, ragdoll) = (pick.Field("seed")?.Number ?? all.Seed(), files.Ragdoll(Said("ragdoll") ?? "floppy"));
            if (pick.Field("shift") is { } s)
            {
                var level = Level(Said("levelId") ?? CallDesk.PatrolMap);
                var made = Sim.ShiftRules.CreateShift(level, new Sim.ShiftOpts
                {
                    seed = seed, incidents = files.ShiftCalls, names = Players.Select(p => p.Name).ToList(), length = s.Field("length")?.Number,
                    pursuitRun = s.Field("pursuitRun").Yes() ? true : (bool?)null, freeRoam = s.Field("freeRoam").Yes() ? true : (bool?)null,
                    mods = s.Field("mods") is { } mods && mods.Items.Count > 0 ? mods.Items.Select(m => m.Text).ToList() : null,
                    crowds = Sim.Gather.On ? true : (bool?)null, crowd = Sim.Gather.On ? Sim.Gather.Share : null, driverMode = Said("driverMode") ?? "random", twists = "random", ragdoll = ragdoll, equipment = files.Equipment,
                });
                made.patrol.opts.handsOn = true;
                (shift, world) = (made, Sim.ShiftRules.ShiftWorld(made));
                return;
            }
            var incident = files.Book.Incident(id) ?? throw new InvalidOperationException($"no mission \"{id}\"");
            // Friends do not have the files in your calls folder.
            if (!files.Book.Incidents.Contains(incident) && !files.Book.Real.Contains(incident)) throw new InvalidOperationException("your own calls can only be played alone");
            if (horde && !march) incident = Sim.Horde.HordeIncident(incident, Sim.Gather.On);
            var act = pick.Field("act");
            // A Real Call goes the way it went in the video, whatever the host's settings say.
            var mode = files.Book.Real.Contains(incident) ? "asHappened" : Said("driverMode") ?? "random";
            Sim.WorldOpts As(Sim.WorldOpts opts) => march ? Sim.Protest.Opts(opts) : opts;
            var call = Sim.WorldRules.CreateWorld(Level(act != null ? CallDesk.PatrolMap : horde ? incident.level : Said("levelId") ?? incident.level), incident, As(new Sim.WorldOpts
            {
                seed = seed, driverMode = mode, twists = mode == "asHappened" ? "asHappened" : "random", ragdoll = ragdoll, equipment = files.Equipment,
                crowds = Sim.Gather.On ? true : (bool?)null, crowd = Sim.Gather.On ? Sim.Gather.Share : null, horde = horde ? true : (bool?)null, handsOn = true, patrol = act != null ? true : (bool?)null,
                act = act == null ? null : Sim.ActScene.CleanAct(new Sim.ActPick { spot = act["spot"].Text, role = act["role"].Text }),
            }));
            call.officers[0].name = Players[0].Name;
            foreach (var p in Players.Skip(1)) Sim.WorldRules.AddOfficer(call, p.Name);
            (shift, world) = (null, call);
        }
        Sim.Level Level(string id) => all.Files.Book.Level(id) ?? throw new InvalidOperationException($"no level \"{id}\"");

        /// The whole call as it stands now, as its own field of a message.
        (string, Json) Snapshot() => shift != null
            ? ("shift", GameFiles.Show(Sim.ShiftSnapshotRules.ShiftSnapshot(shift))) : ("snap", GameFiles.Show(Sim.SnapshotRules.Snapshot(world)));
        void TellStart(IEnumerable<Guest> to)
        {
            var snap = Snapshot();
            var names = Json.List(world.officers.Select(o => (Json)o.name));
            foreach (var p in to) p.Tell(Json.Object(("t", "start"), snap, ("you", p.Oi), ("names", names)));
        }

        internal void Input(Guest p, Sim.WireInput input)
        {
            if (Playing && p.Oi >= 0 && p.Oi < queues.Count) queues[p.Oi].Push(input);
        }

        /// One tick: seat who came, step the call with everyone's input, tell everyone.
        internal void Tick()
        {
            if (world == null || !Playing) return;
            // Nobody at the controls: the call waits for them.
            if (joining.Count == 0 && returning.Count == 0 && !Players.Any(p => p.Oi >= 0)) return;
            var (joined, away, back) = (joining.ToList(), left.ToList(), returning.ToList());
            joining.Clear();
            left.Clear();
            returning.Clear();
            void Away(int oi, bool on)
            {
                if (shift != null) Sim.ShiftSnapshotRules.SetShiftOfficerAway(shift, oi, on);
                else Sim.WorldRules.SetOfficerAway(world, oi, on);
            }
            void Queue(int oi)
            {
                while (queues.Count <= oi) queues.Add(Idle(queues.Count));
                queues[oi] = Idle(oi);
            }
            foreach (var p in joined)
            {
                p.Oi = (int)(shift != null ? Sim.ShiftSnapshotRules.AddShiftOfficer(shift, p.Name) : Sim.WorldRules.AddOfficer(world, p.Name));
                Queue(p.Oi);
            }
            foreach (var oi in away) Away(oi, true);
            foreach (var (p, oi) in back)
            {
                p.Oi = oi;
                Queue(oi);
                Away(oi, false);
            }
            // The rules' own backup officer has no player: an idle queue nobody fills.
            while (queues.Count < world.officers.Count) queues.Add(Idle(queues.Count));
            var inputs = world.officers.Select((_, i) => queues[i].Take()).ToList();
            var moves = inputs.ConvertAll(Sim.Net.FromWire);
            if (shift != null)
            {
                Sim.ShiftRules.StepShift(shift, moves);
                world = Sim.ShiftRules.ShiftWorld(shift);
            }
            else Sim.WorldRules.StepAll(world, moves);

            var tick = shift != null ? shift.tick : world.tick;
            var msg = Json.Object(("t", "tick"), ("tick", tick),
                ("inputs", Json.List(inputs.Select(w => GameFiles.Show(new Sim.WireInput(w) { q = null })))),
                ("acks", Json.List(queues.Select(q => (Json)q.acked))));
            if (joined.Count > 0) msg["joins"] = Json.List(joined.Select(p => (Json)p.Name));
            if (away.Count > 0) msg["away"] = Json.List(away.Select(oi => (Json)oi));
            if (back.Count > 0) msg["back"] = Json.List(back.Select(r => (Json)r.oi));
            if (tick % Sim.Net.HASH_EVERY == 0) msg["hash"] = shift != null ? Sim.ShiftSnapshotRules.ShiftHash(shift) : Sim.WorldRules.StateHash(world);
            var text = msg.ToString();
            var fresh = joined.Concat(back.Select(r => r.p)).ToList();
            foreach (var p in Players) if (p.Oi >= 0 && !fresh.Contains(p)) p.Send(text);
            if (fresh.Count > 0)
            {
                TellStart(fresh);
                TellRoom();
            }
            if (shift != null ? shift.ended : Sim.WorldRules.IsFinished(world)) Stop();
        }

        internal void Resync(Guest p)
        {
            if (world != null && Playing && p.Oi >= 0) p.Tell(Json.Object(("t", "snap"), Snapshot(), ("tick", shift != null ? shift.tick : world.tick)));
        }

        internal void TellRoom()
        {
            var players = Json.List(Players.Select((p, i) => Json.Object(("id", p.Id), ("name", p.Name), ("host", i == 0), ("oi", p.Oi))));
            foreach (var p in Players.ToList())
                p.Tell(Json.Object(("t", "room"), ("code", Code), ("you", p.Id), ("players", players), ("playing", Playing), ("mission", mission)));
        }
    }

    /// Every room of a game hosted on this computer, and who is in them (the lobby in server/src/room.ts). Knows nothing of the network.
    public sealed class HostRooms
    {
        /// Letters nobody can misread: no I and no O.
        const string Letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
        /// An empty room is kept for ten minutes, so friends who all dropped out can get back in.
        const double EmptyTicks = 600 * 30;
        internal readonly GameFiles Files;
        readonly Dictionary<string, HostRoom> rooms = new Dictionary<string, HostRoom>();
        readonly Random dice = new Random();
        readonly Action<Exception> fault;
        readonly List<(double at, double ms)> took = new List<(double, double)>();
        readonly List<double> skips = new List<double>();
        readonly Stopwatch watch = Stopwatch.StartNew();
        int ids;

        public HostRooms(GameFiles files, Action<Exception> fault) => (Files, this.fault) = (files, fault);

        internal double Seed() => dice.Next();
        string NewCode()
        {
            while (true)
            {
                var code = new string(Enumerable.Range(0, 4).Select(_ => Letters[dice.Next(Letters.Length)]).ToArray());
                if (!rooms.ContainsKey(code)) return code;
            }
        }

        public void TickAll()
        {
            var from = watch.Elapsed.TotalMilliseconds;
            foreach (var room in rooms.Values.ToList())
            {
                if (room.Players.Count == 0 && ++room.EmptyFor > EmptyTicks) { rooms.Remove(room.Code); continue; }
                // A fault in one call ends that call, not the game.
                try { room.Tick(); }
                catch (Exception e)
                {
                    fault(e);
                    room.Stop();
                }
            }
            took.Add((from, watch.Elapsed.TotalMilliseconds - from));
        }
        /// Ticks that were left out because this computer fell behind.
        public void Skipped(int n)
        {
            for (var i = 0; i < n; i++) skips.Add(watch.Elapsed.TotalMilliseconds);
        }

        Json Load()
        {
            var cut = watch.Elapsed.TotalMilliseconds - 5000;
            took.RemoveAll(t => t.at < cut);
            skips.RemoveAll(t => t < cut);
            double R(double v) => Js.Round(v * 100) / 100;
            var mean = took.Count > 0 ? took.Average(t => t.ms) : 0;
            return Json.Object(("tickMs", R(mean)), ("tickMaxMs", R(took.Count > 0 ? took.Max(t => t.ms) : 0)), ("busy", R(mean * 30 / 1000)),
                ("skipped", skips.Count), ("rooms", rooms.Values.Count(r => r.Playing && r.Players.Count > 0)));
        }

        public Guest Connect(Action<string> send, Action drop) => new Guest { Id = $"p{++ids}", Send = send, Drop = drop };
        public void Gone(Guest p) => p.Room?.Remove(p);

        /// A message from a player. Whatever is wrong with it is told to them, and harms nobody else.
        public void Receive(Guest p, string text)
        {
            Json m;
            try { m = Json.Parse(text); }
            catch (FormatException) { m = null; }
            if (m == null || !m.IsObject) { p.Error("bad", "not JSON"); return; }
            try { Handle(p, m); }
            catch (BadMessage) { p.Error("bad", "unknown message"); }
            catch (OtherVersion) { p.Error("version", "This game is a different version. Update it, so that everybody has the same one."); }
        }

        void Handle(Guest p, Json m)
        {
            var room = p.Room;
            switch (Word(m, "t", 16))
            {
                case "host":
                    Knock(p, m);
                    var again = m.Field("again");
                    var old = again == null ? null : Word(again, "code", 4);
                    // The room went when this computer stopped hosting: the first one back opens it again under the same code.
                    if (old != null && !(old.Length == 4 && old.All(c => Letters.IndexOf(c) >= 0))) throw new BadMessage();
                    if (old != null && rooms.ContainsKey(old)) { Join(p, old); return; }
                    var made = new HostRoom(this, old ?? NewCode(), Mission(m.Field("mission")),
                        again?.Field("names")?.Items.Where(n => n.IsText).Select(n => n.Text).Take(8) ?? Enumerable.Empty<string>());
                    room?.Remove(p);
                    rooms[made.Code] = made;
                    made.Add(p);
                    return;
                case "join":
                    Knock(p, m);
                    room?.Remove(p);
                    Join(p, Word(m, "code", 8).ToUpperInvariant());
                    return;
                case "start":
                    if (room == null) p.Error("noRoom", "not in a room");
                    else if (room.Host != p) p.Error("notHost", "only the host can start the call");
                    else if (room.Start(m.Field("mission") is { } pick ? Mission(pick) : null) is { } wrong) p.Error("bad", wrong);
                    return;
                case "stop":
                    if (room?.Host == p) room.Stop();
                    return;
                case "seat":
                    if (!m.Field("on").Yes()) room?.StepOut(p);
                    else if (room != null && !room.StepIn(p)) p.Error("full", "Every seat on that call is taken.");
                    return;
                case "watch":
                    if (room?.Host != p || !(m.Field("state") is { IsObject: true } state)) return;
                    foreach (var mate in room.Players) if (mate != p) mate.Tell(Json.Object(("t", "watch"), ("state", state)));
                    return;
                case "input":
                    var input = Wire(m.Field("input"));
                    room?.Input(p, input);
                    return;
                case "resync":
                    room?.Resync(p);
                    return;
                case "signal":
                    var to = Word(m, "to", 32);
                    room?.Players.Find(x => x.Id == to)?.Tell(Json.Object(("t", "signal"), ("from", p.Id), ("data", m.Field("data"))));
                    return;
                case "ping":
                    if (m.Field("ms") is { IsNumber: true } ms && ms.Number >= 0 && ms.Number <= 60000) p.Ms = Js.Round(ms.Number);
                    var pong = Json.Object(("t", "pong"), ("at", m.Field("at") ?? throw new BadMessage()), ("load", Load()));
                    var mates = room?.Players.Where(x => x.Ms != null).Select(x => Json.Object(("id", x.Id), ("ms", x.Ms.Value))).ToList();
                    if (mates?.Count > 0) pong["mates"] = Json.List(mates);
                    p.Tell(pong);
                    return;
                default:
                    throw new BadMessage();
            }
        }

        void Join(Guest p, string code)
        {
            p.Room?.Remove(p);
            if (!rooms.TryGetValue(code, out var r)) { p.Error("noRoom", $"No room {code}. Check the code with the host."); return; }
            r.TakeOver(p);
            if (p.Room != r && !r.Add(p)) p.Error("full", "That room is full.");
        }

        // ---- What may come in over the line: anybody on this network can send anything (the schemas of sim/src/net.ts) ----

        sealed class BadMessage : Exception { }
        sealed class OtherVersion : Exception { }

        static string Word(Json m, string name, int most) => m.Field(name) is { IsText: true } w && w.Text.Length <= most ? w.Text : throw new BadMessage();

        /// Who is there.
        static void Knock(Guest p, Json m)
        {
            if (!(m.Field("v") is { IsNumber: true } v)) throw new BadMessage();
            if (v.Number != FromRulesOnline.NetVersion) throw new OtherVersion();
            var name = Js.Head(Regex.Replace(Word(m, "name", 400), @"[^\p{L}\p{N} ._-]", "").Trim(), 16);
            if (name == "") throw new BadMessage();
            var key = m.Field("key") == null ? null : Word(m, "key", 64);
            if (key != null && key.Length < 8) throw new BadMessage();
            (p.Name, p.Key) = (name, key);
        }

        static readonly string[] Modes = { "random", "asHappened", "comply", "flee", "fight" }, Bodies = { "realistic", "floppy", "ridiculous" };

        /// What to play, with only what is known of it.
        static Json Mission(Json m)
        {
            if (m == null || !m.IsObject) throw new BadMessage();
            var clean = Json.Object(("incidentId", Word(m, "incidentId", 64)));
            string OneOf(string name, string[] of) => Array.IndexOf(of, Word(m, name, 16)) >= 0 ? m[name].Text : throw new BadMessage();
            if (m.Field("levelId") != null) clean["levelId"] = Word(m, "levelId", 64);
            if (m.Field("seed") is { } seed) clean["seed"] = Within(seed, 0, 0xffffffffL, true);
            if (m.Field("driverMode") != null) clean["driverMode"] = OneOf("driverMode", Modes);
            if (m.Field("ragdoll") != null) clean["ragdoll"] = OneOf("ragdoll", Bodies);
            if (m.Field("act") is { } act) clean["act"] = Json.Object(("spot", Word(act, "spot", 40)), ("role", Word(act, "role", 40)));
            if (m.Field("horde").Yes()) clean["horde"] = true;
            if (m.Field("protest").Yes()) clean["protest"] = true;
            if (m.Field("shift") is { } s)
            {
                if (!s.IsObject) throw new BadMessage();
                var shift = Json.Object();
                if (s.Field("length") is { } length) shift["length"] = Within(length, 60, 4 * 3600, false);
                if (s.Field("mods") is { } mods)
                {
                    var known = Sim.Modifiers.CleanMods(mods.Items.Where(x => x.IsText).Select(x => x.Text).ToList());
                    shift["mods"] = Json.List(known.Select(x => (Json)x));
                }
                if (s.Field("pursuitRun").Yes()) shift["pursuitRun"] = true;
                if (s.Field("freeRoam").Yes()) shift["freeRoam"] = true;
                clean["shift"] = shift;
            }
            return clean;
        }
        static double Within(Json v, double least, double most, bool whole) =>
            v.IsNumber && v.Number >= least && v.Number <= most && (!whole || v.Number == Math.Floor(v.Number)) ? v.Number : throw new BadMessage();

        static readonly string[] Ones = { "s", "c", "a", "f", "r", "fl", "fm", "i", "aid", "cl", "pk", "k", "ans", "sr", "crd", "bd", "sv", "jp" };
        static readonly string[] Guns = { "beanbag", "shotgun", "rifle", "return" };
        static readonly Regex Question = new Regex(@"^[a-zA-Z0-9_:~-]{1,48}\z");

        static Sim.WireInput Wire(Json j)
        {
            if (j == null || !j.IsObject) throw new BadMessage();
            double? Some(string name, double least, double most, bool whole = false) =>
                j.Field(name) is { } v ? Within(v, least, most, whole) : (double?)null;
            var w = new Sim.WireInput
            {
                y = Some("y", -1000, 1000) ?? throw new BadMessage(), p = Some("p", -1000, 1000) ?? throw new BadMessage(),
                mx = Some("mx", -1, 1), mz = Some("mz", -1, 1), ln = Some("ln", -1, 1), w = Some("w", 0, 4, true), q = Some("q", 0, 9e15, true),
            };
            foreach (var one in Ones) if (j.Field(one) != null) w[one] = Within(j[one], 1, 1, true);
            if (j.Field("cmd") != null) w.cmd = Sim.Commands.COMMAND_TEXT.Has(Word(j, "cmd", 64)) ? j["cmd"].Text : throw new BadMessage();
            if (j.Field("ak") != null) w.ak = Question.IsMatch(Word(j, "ak", 48)) ? j["ak"].Text : throw new BadMessage();
            if (j.Field("tg") != null) w.tg = Array.IndexOf(Guns, Word(j, "tg", 16)) >= 0 ? j["tg"].Text : throw new BadMessage();
            return w;
        }
    }
}
