using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Net.WebSockets;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;

namespace PaidLeave
{
    /// Lines to a co-op server, for bridge/net.ts, which gives them the shape of a browser's `WebSocket`.
    /// Everything slow happens on threads of its own. The game asks once a picture what has come in, so the JavaScript
    /// engine is only ever used by the game's own thread. No Unity types.
    public sealed class Sockets : IDisposable
    {
        readonly Dictionary<int, Line> lines = new();
        int last;

        /// How long the message `Take` just gave had been waiting, in milliseconds.
        public double Waited { get; private set; }

        public int Open(string url)
        {
            lines[++last] = new Line(url);
            return last;
        }

        public void Send(int id, string text)
        {
            if (lines.TryGetValue(id, out var line)) line.Send(text);
        }

        public void Close(int id, int code, string why)
        {
            if (lines.TryGetValue(id, out var line)) line.Close(code, why);
        }

        /// The next thing that happened on this line, or null: "o" it is open, "m..." a message, "c1006 why" it is closed.
        public string Take(int id)
        {
            if (!lines.TryGetValue(id, out var line) || !line.happened.TryDequeue(out var one)) return null;
            Waited = (Stopwatch.GetTimestamp() - one.at) * 1000.0 / Stopwatch.Frequency;
            if (one.what[0] == 'c') lines.Remove(id);
            return one.what;
        }

        /// `n` random bytes nobody can guess, as hexadecimal: the secret of a seat.
        public string Random(int n)
        {
            var b = new byte[n];
            using (var dice = RandomNumberGenerator.Create()) dice.GetBytes(b);
            return BitConverter.ToString(b).Replace("-", "");
        }

        public void Dispose()
        {
            foreach (var line in lines.Values) line.Drop();
            lines.Clear();
        }

        sealed class Line
        {
            /// A server that does not answer at all is given up after this long.
            const int Knock = 20000;
            /// After hanging up, the other side gets this long to say goodbye.
            const int Goodbye = 2000;

            public readonly ConcurrentQueue<(string what, long at)> happened = new();
            readonly ConcurrentQueue<string> going = new();
            readonly SemaphoreSlim more = new(0);
            readonly CancellationTokenSource stop = new();
            readonly ClientWebSocket ws = new();
            (WebSocketCloseStatus code, string why)? bye;
            int closed;

            public Line(string url) => Task.Run(() => Run(url));

            public void Send(string text)
            {
                if (bye != null) return;
                going.Enqueue(text);
                more.Release();
            }

            public void Close(int code, string why)
            {
                if (bye != null) return;
                bye = ((WebSocketCloseStatus)code, why);
                more.Release();
                // Wi-Fi that went away never answers.
                Task.Delay(Goodbye).ContinueWith(_ => Drop());
            }

            /// Hangs up at once.
            public void Drop()
            {
                try { stop.Cancel(); }
                catch (ObjectDisposedException) { }
            }

            void Tell(string what) => happened.Enqueue((what, Stopwatch.GetTimestamp()));

            /// Told once, however it ended.
            void Gone(int code, string why)
            {
                if (Interlocked.Exchange(ref closed, 1) == 0) Tell($"c{code} {why}");
            }

            async Task Run(string url)
            {
                Task sends = null;
                try
                {
                    using (var knock = CancellationTokenSource.CreateLinkedTokenSource(stop.Token))
                    {
                        knock.CancelAfter(Knock);
                        await ws.ConnectAsync(new Uri(url), knock.Token).ConfigureAwait(false);
                    }
                    Tell("o");
                    sends = Sends();
                    await Hears().ConfigureAwait(false);
                    Gone((int)(ws.CloseStatus ?? WebSocketCloseStatus.NormalClosure), ws.CloseStatusDescription);
                }
                catch (Exception e)
                {
                    // 1006 is what a browser says when a line breaks without a goodbye.
                    Gone(1006, e.Message);
                }
                Drop();
                if (sends != null) await sends.ConfigureAwait(false);
                ws.Dispose();
                stop.Dispose();
            }

            /// While this waits, .NET answers the server's "are you there" by itself.
            async Task Hears()
            {
                var part = new byte[64 * 1024];
                var whole = new MemoryStream();
                while (true)
                {
                    var got = await ws.ReceiveAsync(new ArraySegment<byte>(part), stop.Token).ConfigureAwait(false);
                    if (got.MessageType == WebSocketMessageType.Close)
                    {
                        // It hung up first: say goodbye back.
                        if (ws.State == WebSocketState.CloseReceived)
                            await ws.CloseOutputAsync(WebSocketCloseStatus.NormalClosure, "", stop.Token).ConfigureAwait(false);
                        return;
                    }
                    whole.Write(part, 0, got.Count);
                    if (!got.EndOfMessage) continue;
                    if (got.MessageType == WebSocketMessageType.Text)
                        Tell("m" + Encoding.UTF8.GetString(whole.GetBuffer(), 0, (int)whole.Length));
                    whole.SetLength(0);
                }
            }

            /// One message at a time, in order; the goodbye goes after everything said before it.
            async Task Sends()
            {
                try
                {
                    while (true)
                    {
                        await more.WaitAsync(stop.Token).ConfigureAwait(false);
                        if (going.TryDequeue(out var text))
                            await ws.SendAsync(new ArraySegment<byte>(Encoding.UTF8.GetBytes(text)), WebSocketMessageType.Text, true, stop.Token).ConfigureAwait(false);
                        else if (bye is { } b)
                        {
                            await ws.CloseOutputAsync(b.code, b.why, stop.Token).ConfigureAwait(false);
                            return;
                        }
                    }
                }
                catch (Exception)
                {
                    // The line broke; `Hears` notices too and tells why.
                    Drop();
                }
            }
        }
    }
}
