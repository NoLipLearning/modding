using System;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// Co-op on your own network (net/lan.ts): one code holds both where the host's computer is and the room. Seven letters and
    /// digits for the address and the port, then the usual four letters of the room, written like `ABCD-EFG-WXYZ`.
    public static class LanUi
    {
        /// The computer on this network that runs the room.
        public sealed class Host
        {
            public readonly string Ip;
            public readonly double Port;
            public Host(string ip, double port) => (Ip, Port) = (ip, port);
        }

        /// No I, O, 0 or 1: they are too easy to misread aloud.
        const string Letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        /// The first port tried; the code holds how far past it the server landed (0 to 3).
        public const int Port = 8787, PortTries = 4;
        const int NetLen = 7, RoomLen = 4;
        static readonly Regex Other = new Regex("[^A-Z0-9]"), Room = new Regex(@"^[A-Z]{4}\z");

        /// The seven for a host, or "" when the address or port can't be written as such.
        public static string Encode(Host h)
        {
            var parts = h.Ip.Split('.').Select(Js.Num).ToArray();
            var off = h.Port - Port;
            if (parts.Length != 4 || parts.Any(n => n != Math.Floor(n) || !(n >= 0 && n <= 255))) return "";
            if (off != Math.Floor(off) || !(off >= 0 && off < PortTries)) return "";
            var v = parts.Aggregate(0L, (a, n) => a * 256 + (long)n) * PortTries + (long)off;
            var all = "";
            for (var i = 0; i < NetLen; i++, v /= 32) all = Letters[(int)(v % 32)] + all;
            return all;
        }
        /// The host those seven name, or null when they name none.
        public static Host Decode(string net)
        {
            if (net.Length != NetLen) return null;
            var v = 0L;
            foreach (var c in net)
            {
                var d = Letters.IndexOf(c);
                if (d < 0) return null;
                v = v * 32 + d;
            }
            var ip = v / PortTries;
            if (ip >= 1L << 32) return null;
            return new Host($"{ip >> 24}.{ip >> 16 & 255}.{ip >> 8 & 255}.{ip & 255}", Port + v % PortTries);
        }
        public static string Code(Host h, string room)
        {
            var net = Encode(h);
            return net != "" ? $"{net.Substring(0, 4)}-{net.Substring(4)}-{room.ToUpperInvariant()}" : "";
        }
        /// What the player typed into Join: a plain room code (`host` null: the online game), a network code, or neither (`room` null).
        public static (string room, Host host) ReadJoinCode(string text)
        {
            var t = Other.Replace(text.ToUpperInvariant(), "");
            if (t.Length == RoomLen) return Room.IsMatch(t) ? (t, null) : ((string)null, null);
            if (t.Length != NetLen + RoomLen) return (null, null);
            var (host, room) = (Decode(t.Substring(0, NetLen)), t.Substring(NetLen));
            return host != null && Room.IsMatch(room) ? (room, host) : ((string)null, null);
        }
        /// The co-op server address for a host on this network.
        public static string Ws(Host h) => $"ws://{h.Ip}:{Js.Str(h.Port)}/ws";
        /// The page friends without the app can open in a browser to join `room`.
        public static string Page(Host h, string room) => $"http://{h.Ip}:{Js.Str(h.Port)}/?room={room}";
    }
}
