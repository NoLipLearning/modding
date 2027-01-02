using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Net.Sockets;
using System.Text;
using System.Threading;
using PaidLeave;
using PaidLeave.Core;
using PaidLeave.Front;
using PaidLeave.Online;
using Json = PaidLeave.Front.Json;
using Sim = PaidLeave.Sim;

/// Co-op hosted on this computer, with real lines: two players on a call, one drops out and comes back, then a shift, and somebody who sends rubbish.
static class LanCheck
{
    sealed class Drawer : Dictionary<string, string>, IStore
    {
        string IStore.Get(string n) => TryGetValue(n, out var t) ? t : null;
        void IStore.Set(string n, string t) => this[n] = t;
        void IStore.Remove(string n) => Remove(n);
    }
    sealed class Lines : ILineHost
    {
        readonly Sockets to = new Sockets();
        public int Last;
        public int Open(string url) => Last = to.Open(url);
        public void Send(int id, string text) => to.Send(id, text);
        public void Close(int id, int code, string why) => to.Close(id, code, why);
        public string Take(int id) => to.Take(id);
        public double Waited => to.Waited;
    }

    /// The game's own room, as RoomUnity.cs makes it, but for the friends' voices.
    public sealed class RealRoom : IAppRoom
    {
        readonly Alarms clock = new Alarms();
        readonly SceneRoom scene;
        readonly Lines lines = new Lines();
        public readonly PaidLeave.Online.Room Room;
        public readonly Coop Coop;
        ICoopRoom IAppRoom.Room => Room;
        public IRoomVoice Voice { get; }
        public RealRoom(App app, IRoomVoice voice, Action<Exception> wrong)
        {
            clock.Fault = wrong;
            var hooks = new CoopHooks();
            var seats = new SavedSeats(new Drawer(), new Drawer(), () => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
            Coop = new Coop(hooks, new SimRules(app.Files.Book), u => new PaidLeave.Online.Line(lines, clock, u, "x"), clock, seats, () => Server.Url(PageAddress.App));
            Room = new PaidLeave.Online.Room(hooks, () => app.Menus, app.Desk, seats, clock, () => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()) { Voice = Voice = voice };
            Room.Open(Coop);
            scene = new SceneRoom(Room, () => ((IRoomPlay)app.Desk).Showing != null);
        }
        /// The line breaks.
        public void Cut() => lines.Close(lines.Last, 1000, "");
        public void Connect(PaidLeave.CarPaint.SprungCars cars, PaidLeave.People.Ragdolls falls) => scene.Connect(cars, falls);
        public PaidLeave.People.CoopRoom Falls() => scene.Falls();
        public void Key(string code, bool down, bool repeat) { }
        public void Blur() { }
        public void Begin(double now) => clock.Ring(now);
        public void Update(bool playing, bool filming) { }
        public void Bye() { }
    }

    public sealed class Player
    {
        public readonly Alarms Clock = new Alarms();
        readonly Lines lines = new Lines();
        public readonly Coop Coop;
        public readonly List<string> Errors = new List<string>();
        readonly double way;
        double sent = -1;
        /// His computer's own rooms, when he hosts.
        public Action Also;
        public Player(GameFiles files, string url, double way)
        {
            this.way = way;
            Clock.Fault = e => Errors.Add(e.ToString());
            var hooks = new CoopHooks { OnError = Errors.Add };
            Coop = new Coop(hooks, new SimRules(files.Book), u => new PaidLeave.Online.Line(lines, Clock, u, "x"), Clock,
                new SavedSeats(new Drawer(), new Drawer(), () => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()), () => url, 300);
        }
        public void Break() => lines.Close(lines.Last, 1000, "");
        public void Turn(double now)
        {
            Also?.Invoke();
            Clock.Ring(now);
            if (Coop.Status != CoopStatus.Playing) return;
            Coop.Pump();
            if (now - sent < 1 / 30.0) return;
            sent = now;
            Coop.SendInput(new PlayerInput { MoveZ = Math.Sin(now * way), MoveX = Math.Cos(now), Yaw = now * way, Fire = (int)(now * 3) % 7 == 0, Interact = (int)now % 5 == 0 });
        }
    }

    public static void Run(GameFiles files, Action<bool, string> want)
    {
        var faults = new List<string>();
        using var lan = new LanServer(files, e => faults.Add(e.ToString()));
        LanUi.Host at = null;
        string no = null;
        lan.HostLan((h, why) => (at, no) = (h, why));
        want(at != null, $"hosting on this computer: {at?.Ip} {at?.Port} {no}");
        if (at == null) return;
        var code = LanUi.Code(at, "WXYZ");
        want(LanUi.ReadJoinCode(code).host?.Ip == at.Ip, $"the network code {code}");
        var url = LanUi.Ws(new LanUi.Host("127.0.0.1", at.Port));
        var (a, b) = (new Player(files, url, 0.7), new Player(files, url, 1.3));
        var all = new List<Player> { a, b };
        var watch = Stopwatch.StartNew();
        bool Until(Func<bool> done, double seconds)
        {
            for (var end = watch.Elapsed.TotalSeconds + seconds; watch.Elapsed.TotalSeconds < end; Thread.Sleep(8))
            {
                lan.Turn();
                foreach (var p in all) p.Turn(watch.Elapsed.TotalSeconds);
                if (done()) return true;
            }
            return false;
        }
        int Resyncs() => all.Sum(p => p.Coop.Lag.Summary().Resyncs);
        string Errors() => string.Join(" | ", all.SelectMany(p => p.Errors).Concat(faults).Take(3));

        a.Coop.Host("Ann", Json.Object(("incidentId", "traffic-stop")));
        want(Until(() => a.Coop.Code.Length == 4, 5), $"a room: {a.Coop.Code} {Errors()}");
        b.Coop.Join(a.Coop.Code, "Ben");
        want(Until(() => a.Coop.Players.Count == 2 && b.Coop.Players.Count == 2, 5), $"both are in it {Errors()}");
        a.Coop.Start(Json.Object(("incidentId", "traffic-stop"), ("seed", 12), ("driverMode", "fight")));
        want(Until(() => all.All(p => p.Coop.Status == CoopStatus.Playing), 10), $"both play {Errors()}");
        Until(() => false, 12);
        want(Resyncs() == 0 && a.Coop.World?.T > 9 && b.Coop.World?.T > 9 && Errors() == "", $"{a.Coop.World?.T:0.0} s of a call, both the same as the host: {Resyncs()} times not {Errors()}");

        var seat = b.Coop.Me;
        b.Break();
        want(Until(() => b.Coop.Status != CoopStatus.Playing, 5), "one drops out");
        want(Until(() => b.Coop.Status == CoopStatus.Playing && b.Coop.Me == seat, 10), $"and gets the same officer back {Errors()}");
        Until(() => false, 4);
        want(Resyncs() == 0, $"still the same: {Resyncs()} times not {Errors()}");

        a.Coop.Stop();
        want(Until(() => all.All(p => p.Coop.Status != CoopStatus.Playing), 5), "the host ends it");
        a.Coop.Start(Json.Object(("incidentId", "traffic-stop"), ("seed", 5), ("shift", Json.Object(("length", 900)))));
        want(Until(() => all.All(p => p.Coop.Status == CoopStatus.Playing && p.Coop.Shift != null), 15), $"a shift together {Errors()}");
        Until(() => false, 8);
        want(Resyncs() == 0 && Errors() == "", $"{a.Coop.World?.T:0.0} s of it, both the same: {Resyncs()} times not {Errors()}");

        a.Coop.Stop();
        Until(() => all.All(p => p.Coop.Status != CoopStatus.Playing), 5);
        a.Coop.Start(Json.Object(("incidentId", "traffic-stop"), ("seed", 5), ("driverMode", "comply"), ("horde", true), ("protest", true)));
        want(Until(() => all.All(p => p.Coop.Status == CoopStatus.Playing), 15), $"a march in suits together {Errors()}");
        Until(() => false, 8);
        want(Resyncs() == 0 && Errors() == "", $"{a.Coop.World?.T:0.0} s of it, both the same: {Resyncs()} times not {Errors()}");

        // Rubbish, and a web page from somewhere else.
        string Says(string text)
        {
            using var c = new TcpClient("127.0.0.1", (int)at.Port) { ReceiveTimeout = 3000 };
            var s = c.GetStream();
            s.Write(Encoding.ASCII.GetBytes(text));
            var buf = new byte[400];
            var n = s.Read(buf, 0, buf.Length);
            return Encoding.ASCII.GetString(buf, 0, n);
        }
        want(Says("GET / HTTP/1.1\r\n\r\n").Contains("Join") && Says("GET /ws HTTP/1.1\r\nOrigin: http://x\r\nSec-WebSocket-Key: a\r\n\r\n").StartsWith("HTTP/1.1 200"), "a browser is told what to do, and stays outside");
        var rooms = new HostRooms(files, e => faults.Add(e.ToString()));
        var said = new List<string>();
        var g = rooms.Connect(said.Add, () => { });
        foreach (var t in new[] { "", "[1]", "{", "{\"t\":5}", "{\"t\":\"host\"}", "{\"t\":\"input\"}", "{\"t\":\"input\",\"input\":{\"y\":1e9,\"p\":0}}", "{\"t\":\"join\",\"v\":1,\"name\":\"x\",\"code\":\"QQQQ\"}", "{\"t\":\"host\",\"v\":2,\"name\":\"x\",\"mission\":{\"incidentId\":\"bar-fight\"}}" })
            rooms.Receive(g, t);
        want(said.Count == 9 && said.All(s => s.Contains("\"error\"")), $"rubbish is refused: {said.Count} of 9");
        lan.StopLan();
        want(Until(() => all.All(p => p.Coop.Status != CoopStatus.Playing), 8), "and it stops");
        want(faults.Count == 0, $"{faults.Count} faults");
    }
}
