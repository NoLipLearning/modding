using System;

namespace PaidLeave.Online
{
    /// A browser's `WebSocket`, as far as online play uses it.
    public interface ISocket
    {
        /// 0 connecting, 1 open, 2 closing, 3 closed.
        int ReadyState { get; }
        Action OnOpen { get; set; }
        Action<string> OnMessage { get; set; }
        /// With the close code the server gave, 1006 when the line just broke.
        Action<int> OnClose { get; set; }
        void Send(string text);
        void Close();
    }

    /// The lines themselves: Net/Sockets.cs, which this folder may not know because it stands outside of it.
    public interface ILineHost
    {
        int Open(string url);
        void Send(int id, string text);
        void Close(int id, int code, string why);
        /// "o" it is open, "m..." a message, "c1006 why" it is closed; null: nothing (more) happened.
        string Take(int id);
        /// How long the message `Take` just gave had been waiting, in milliseconds.
        double Waited { get; }
    }

    /// One line to a co-op server. What comes in is heard when the alarms ring, at the start of a picture (bridge/line.ts).
    public sealed class Line : ISocket
    {
        public const int Connecting = 0, Open = 1, Closing = 2, Closed = 3;
        readonly ILineHost host;
        readonly Alarms clock;
        readonly int id, look;

        public int ReadyState { get; private set; }
        public Action OnOpen { get; set; }
        public Action<string> OnMessage { get; set; }
        public Action<int> OnClose { get; set; }

        /// `rules`: which rules this game has. A server may turn away a player whose rules are not its own.
        public Line(ILineHost host, Alarms clock, string url, string rules)
        {
            (this.host, this.clock) = (host, clock);
            id = host.Open($"{url}{(url.Contains("?") ? '&' : '?')}rules={rules}");
            look = clock.Every(0, Hear);
        }

        void Hear()
        {
            for (var s = host.Take(id); s != null; s = host.Take(id))
            {
                // Heard now, but it came a moment ago: a ping must not count the wait for this picture.
                var now = clock.Seconds;
                clock.Seconds -= Math.Min(host.Waited / 1000, 0.25);
                try { Happened(s); }
                finally { clock.Seconds = now; }
            }
        }

        void Happened(string s)
        {
            if (s[0] == 'm')
            {
                if (ReadyState == Open) OnMessage?.Invoke(s.Substring(1));
                return;
            }
            if (s[0] == 'o')
            {
                if (ReadyState != Connecting) return;
                ReadyState = Open;
                OnOpen?.Invoke();
                return;
            }
            clock.Stop(look);
            ReadyState = Closed;
            var i = 1;
            while (i < s.Length && s[i] >= '0' && s[i] <= '9') i++;
            OnClose?.Invoke(int.Parse(s.Substring(1, i - 1), System.Globalization.CultureInfo.InvariantCulture));
        }

        public void Send(string text)
        {
            if (ReadyState == Connecting) throw new InvalidOperationException("the line is not open yet");
            if (ReadyState == Open) host.Send(id, text);
        }

        public void Close()
        {
            if (ReadyState >= Closing) return;
            ReadyState = Closing;
            host.Close(id, 1000, "");
        }
    }
}
