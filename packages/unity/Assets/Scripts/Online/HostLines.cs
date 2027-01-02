using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using PaidLeave.Core;
using PaidLeave.Front;

namespace PaidLeave.Online
{
    /// The co-op server on this very computer (server/src/server.ts): friends on the same network join with a network code. The lines have
    /// threads of their own; the rooms are only ever touched in `Turn`, on the game's thread, as the rules are not made to run twice at once.
    public sealed class LanServer : ILanServer, IDisposable
    {
        /// What is sent at most at once, how often a second, and how many lines may be open.
        const int MostBytes = 64 * 1024, MostASecond = 240, MostLines = 16;
        const double TickMs = 1000.0 / 30;
        readonly GameFiles files;
        readonly Action<Exception> fault;
        readonly ConcurrentQueue<(GuestLine line, string text, bool gone)> came = new ConcurrentQueue<(GuestLine, string, bool)>();
        readonly Dictionary<GuestLine, Guest> guests = new Dictionary<GuestLine, Guest>();
        readonly Stopwatch watch = Stopwatch.StartNew();
        TcpListener door;
        HostRooms rooms;
        LanUi.Host at;
        double next;
        int open;

        public LanServer(GameFiles files, Action<Exception> fault) => (this.files, this.fault) = (files, fault);

        public void HostLan(Action<LanUi.Host, string> then)
        {
            if (at != null) { then(at, null); return; }
            try
            {
                var ip = Address();
                if (ip == null) { then(null, "this computer is not on a network."); return; }
                for (var i = 0; i < LanUi.PortTries && door == null; i++)
                {
                    var l = new TcpListener(IPAddress.Any, LanUi.Port + i) { ExclusiveAddressUse = true };
                    try { l.Start(); }
                    catch (SocketException e) when (e.SocketErrorCode == SocketError.AddressAlreadyInUse || e.SocketErrorCode == SocketError.AccessDenied) { continue; }
                    (door, at) = (l, new LanUi.Host(ip, LanUi.Port + i));
                }
                if (door == null) { then(null, "the ports the game uses (8787 to 8790) are taken by another program."); return; }
            }
            catch (Exception e) when (e is SocketException || e is NetworkInformationException)
            {
                StopLan();
                then(null, e.Message);
                return;
            }
            rooms = new HostRooms(files, fault);
            next = watch.Elapsed.TotalMilliseconds;
            var mine = door;
            Begin(() => Answer(mine));
            then(at, null);
        }

        public void StopLan()
        {
            door?.Stop();
            // Told so, or the friends would look at a frozen call for the ten minutes their seat is kept.
            foreach (var line in guests.Keys) line.Close(FromRulesOnline.TakenOver, "the host closed the room");
            guests.Clear();
            (door, rooms, at) = (null, null, null);
        }
        /// The game closes: the goodbyes get a moment to go out.
        public void Dispose()
        {
            var any = guests.Count > 0;
            StopLan();
            if (any) Thread.Sleep(100);
        }

        /// This computer's address on the home network; the usual kinds first.
        static string Address()
        {
            int Rank(byte[] b) => b[0] == 192 && b[1] == 168 ? 0 : b[0] == 10 ? 1 : b[0] == 172 && b[1] >= 16 && b[1] <= 31 ? 2 : 3;
            return NetworkInterface.GetAllNetworkInterfaces()
                .Where(n => n.OperationalStatus != OperationalStatus.Down && n.NetworkInterfaceType != NetworkInterfaceType.Loopback)
                .SelectMany(n => n.GetIPProperties().UnicastAddresses).Select(a => a.Address)
                .Where(a => a.AddressFamily == AddressFamily.InterNetwork && !IPAddress.IsLoopback(a))
                .OrderBy(a => Rank(a.GetAddressBytes())).FirstOrDefault()?.ToString();
        }

        /// Once a picture, before anything else of online play: what came in, then as many ticks as it is time for.
        public void Turn()
        {
            if (rooms == null) return;
            while (came.TryDequeue(out var one))
            {
                // From before the last time it was stopped.
                if (one.line.Of != door) { one.line.Drop(); continue; }
                if (!guests.TryGetValue(one.line, out var who))
                {
                    if (one.gone) continue;
                    var line = one.line;
                    guests[line] = who = rooms.Connect(line.Send, () => line.Close(FromRulesOnline.TakenOver, "playing from another window"));
                }
                if (one.gone)
                {
                    guests.Remove(one.line);
                    rooms.Gone(who);
                }
                else rooms.Receive(who, one.text);
            }
            var now = watch.Elapsed.TotalMilliseconds;
            for (var n = 0; now >= next && n < 5; n++, next += TickMs) rooms.TickAll();
            if (now < next) return;
            // Far behind, as after a long loading: go on from here instead of running after it.
            rooms.Skipped((int)((now - next) / TickMs) + 1);
            next = now;
        }

        static void Begin(Action run) => new Thread(() => run()) { IsBackground = true, Name = "co-op host" }.Start();

        void Answer(TcpListener l)
        {
            while (true)
            {
                TcpClient c;
                try { c = l.AcceptTcpClient(); }
                catch (Exception e) when (e is SocketException || e is ObjectDisposedException || e is InvalidOperationException) { return; }
                if (Interlocked.Increment(ref open) > MostLines)
                {
                    Interlocked.Decrement(ref open);
                    c.Close();
                    continue;
                }
                Begin(() =>
                {
                    try { new GuestLine(c, l, came).Run(); }
                    finally
                    {
                        Interlocked.Decrement(ref open);
                        c.Close();
                    }
                });
            }
        }

        /// One friend's line: a WebSocket as RFC 6455 has it, written out because Unity's .NET has only the calling half of one.
        sealed class GuestLine
        {
            const int Words = 1, Bytes = 2, Bye = 8, Ping = 9, Pong = 10;
            /// Asked for a sign of life this often; whoever misses two is gone.
            const int AliveMs = 5000;
            public readonly TcpListener Of;
            readonly TcpClient client;
            readonly ConcurrentQueue<(GuestLine, string, bool)> came;
            readonly BlockingCollection<(int kind, byte[] what)> going = new BlockingCollection<(int, byte[])>(2000);
            NetworkStream stream;

            public GuestLine(TcpClient client, TcpListener of, ConcurrentQueue<(GuestLine, string, bool)> came) => (this.client, Of, this.came) = (client, of, came);

            public void Send(string text) => Put(Words, Encoding.UTF8.GetBytes(text));
            void Put(int kind, byte[] what)
            {
                // Somebody who takes nothing in any more is gone.
                if (!going.TryAdd((kind, what))) Drop();
            }
            public void Close(int code, string why) => Put(Bye, new[] { (byte)(code >> 8), (byte)code }.Concat(Encoding.UTF8.GetBytes(why)).ToArray());
            public void Drop() => client.Close();

            public void Run()
            {
                var heard = false;
                try
                {
                    client.NoDelay = true;
                    stream = client.GetStream();
                    stream.ReadTimeout = AliveMs * 3;
                    stream.WriteTimeout = AliveMs * 2;
                    if (!Shake()) return;
                    Begin(Sends);
                    heard = true;
                    Hears();
                }
                catch (Exception e) when (e is IOException || e is SocketException || e is ObjectDisposedException || e is InvalidOperationException) { }
                finally
                {
                    client.Close();
                    if (heard) came.Enqueue((this, null, true));
                }
            }

            /// The greeting. Anything but the game gets a page that says what to do; a web page somewhere else may not come in.
            bool Shake()
            {
                var head = new List<byte>();
                while (head.Count < 4 || !(head[head.Count - 1] == '\n' && head[head.Count - 2] == '\r' && head[head.Count - 3] == '\n'))
                {
                    var b = stream.ReadByte();
                    if (b < 0 || head.Count > 8192) return false;
                    head.Add((byte)b);
                }
                var lines = Encoding.ASCII.GetString(head.ToArray()).Split(new[] { "\r\n" }, StringSplitOptions.None);
                string Field(string name) => lines.Skip(1).Where(x => x.StartsWith(name + ":", StringComparison.OrdinalIgnoreCase)).Select(x => x.Substring(name.Length + 1).Trim()).FirstOrDefault();
                var key = Field("Sec-WebSocket-Key");
                void Say(string text)
                {
                    var b = Encoding.UTF8.GetBytes(text);
                    stream.Write(b, 0, b.Length);
                }
                if (key == null || Field("Origin") != null || !lines[0].StartsWith("GET /ws", StringComparison.Ordinal))
                {
                    const string page = "<!doctype html><meta charset=utf-8><title>Paid Leave PD</title><p>A friend is hosting Paid Leave PD here. Open your own game, pick co-op and type the network code under Join.";
                    Say($"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {page.Length.ToString(CultureInfo.InvariantCulture)}\r\nConnection: close\r\n\r\n{page}");
                    return false;
                }
                using (var sha = SHA1.Create())
                    Say("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: "
                        + Convert.ToBase64String(sha.ComputeHash(Encoding.ASCII.GetBytes(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"))) + "\r\n\r\n");
                return true;
            }

            byte[] Read(int n)
            {
                var b = new byte[n];
                for (var i = 0; i < n;)
                {
                    var got = stream.Read(b, i, n - i);
                    if (got <= 0) throw new IOException("the line is closed");
                    i += got;
                }
                return b;
            }

            void Hears()
            {
                var whole = new MemoryStream();
                var (kind, second, count) = (0, Stopwatch.StartNew(), 0);
                while (true)
                {
                    var h = Read(2);
                    var (last, op) = ((h[0] & 128) != 0, h[0] & 15);
                    long n = h[1] & 127;
                    if (n == 126) { var b = Read(2); n = b[0] << 8 | b[1]; }
                    else if (n == 127) n = Read(8).Aggregate(0L, (v, b) => v << 8 | b);
                    // What a player sends is always masked.
                    if ((h[1] & 128) == 0 || n < 0 || n + whole.Length > MostBytes) { Close(1009, "too big"); return; }
                    var mask = Read(4);
                    var data = Read((int)n);
                    for (var i = 0; i < data.Length; i++) data[i] ^= mask[i & 3];
                    if (op == Ping) { Put(Pong, data); continue; }
                    if (op == Pong) continue;
                    if (op == Bye)
                    {
                        Put(Bye, data);
                        return;
                    }
                    if (op != 0) kind = op;
                    whole.Write(data, 0, data.Length);
                    if (!last) continue;
                    var all = whole.ToArray();
                    whole.SetLength(0);
                    if (second.ElapsedMilliseconds > 1000) { second.Restart(); count = 0; }
                    if (++count > MostASecond) { Close(1008, "too many messages"); return; }
                    if (kind != Bytes) came.Enqueue((this, Encoding.UTF8.GetString(all), false));
                }
            }

            void Sends()
            {
                try
                {
                    while (true)
                    {
                        // The answer to this keeps the reading side from giving up (`ReadTimeout`).
                        if (!going.TryTake(out var one, AliveMs)) one = (Ping, Array.Empty<byte>());
                        var n = one.what.Length;
                        var head = n < 126 ? new[] { (byte)(128 | one.kind), (byte)n }
                            : n < 65536 ? new[] { (byte)(128 | one.kind), (byte)126, (byte)(n >> 8), (byte)n }
                            : new[] { (byte)(128 | one.kind), (byte)127, (byte)0, (byte)0, (byte)0, (byte)0, (byte)(n >> 24), (byte)(n >> 16), (byte)(n >> 8), (byte)n };
                        var all = new byte[head.Length + n];
                        head.CopyTo(all, 0);
                        one.what.CopyTo(all, head.Length);
                        stream.Write(all, 0, all.Length);
                        if (one.kind == Bye) break;
                    }
                }
                catch (Exception e) when (e is IOException || e is ObjectDisposedException || e is InvalidOperationException) { }
                // The goodbye gets a moment to arrive.
                Thread.Sleep(200);
                client.Close();
            }
        }
    }
}
