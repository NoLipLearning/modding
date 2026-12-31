using System;
using System.Linq;
using PaidLeave.Front;

namespace PaidLeave.Online
{
    /// A game hosted on this network: where the computer is.
    public sealed class LanHost
    {
        public string Ip;
        public int Port;
    }

    /// Co-op on your own network (plan D5). The desktop app can run the co-op server itself; friends on the same Wi-Fi join
    /// with one code that holds both where the host's computer is and the room.
    /// A network code is 7 letters and digits (the host's address and its port) and then the usual 4-letter room code,
    /// written like `ABCD-EFG-WXYZ`.
    public static class Lan
    {
        /// No I, O, 0 or 1: they are too easy to misread aloud.
        const string Letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        /// The first port the app tries; the code holds how far past it the server landed (0 to 3).
        public const int LanPort = 8787;
        public const int LanPortTries = 4;
        const int NetLen = 7, RoomLen = 4;

        /// The 7-character part for a host, or "" when the address or port can't be written as one.
        public static string EncodeLan(LanHost h)
        {
            var parts = h.Ip.Split('.').Select(Js.Num).ToArray();
            var off = h.Port - LanPort;
            if (parts.Length != 4 || parts.Any(n => n != Math.Floor(n) || !(n >= 0) || n > 255)) return "";
            if (off < 0 || off >= LanPortTries) return "";
            var v = parts.Aggregate(0L, (sum, n) => sum * 256 + (long)n) * LanPortTries + off;
            var o = new char[NetLen];
            for (var i = NetLen - 1; i >= 0; i--, v /= 32) o[i] = Letters[(int)(v % 32)];
            return new string(o);
        }

        /// The host a 7-character part names, or null when it is not one.
        public static LanHost DecodeLan(string net)
        {
            if (net.Length != NetLen) return null;
            long v = 0;
            foreach (var ch in net)
            {
                var d = Letters.IndexOf(ch);
                if (d < 0) return null;
                v = v * 32 + d;
            }
            var ip = v / LanPortTries;
            if (ip >= 1L << 32) return null;
            return new LanHost { Ip = $"{ip >> 24}.{ip >> 16 & 255}.{ip >> 8 & 255}.{ip & 255}", Port = LanPort + (int)(v % LanPortTries) };
        }

        /// How a network code is shown: `ABCD-EFG-WXYZ`.
        public static string LanCode(LanHost h, string room)
        {
            var net = EncodeLan(h);
            return net != "" ? $"{net.Substring(0, 4)}-{net.Substring(4)}-{Text.Upper(room)}" : "";
        }

        /// What the player typed into Join: a plain 4-letter room code (the online game; `host` is null), a network code (a host
        /// on this network and its room), or neither (null). Dashes, spaces and letter case don't matter.
        public static (string room, LanHost host)? ReadJoinCode(string text)
        {
            var t = new string(Text.Upper(text).Where(c => c >= 'A' && c <= 'Z' || c >= '0' && c <= '9').ToArray());
            if (t.Length == RoomLen) return OnlyLetters(t) ? (t, null) : ((string, LanHost)?)null;
            if (t.Length != NetLen + RoomLen) return null;
            var host = DecodeLan(t.Substring(0, NetLen));
            var room = t.Substring(NetLen);
            return host != null && OnlyLetters(room) ? (room, host) : ((string, LanHost)?)null;
        }
        static bool OnlyLetters(string s) => s.All(c => c >= 'A' && c <= 'Z');

        /// The co-op server address for a host on this network.
        public static string LanWs(LanHost h) => $"ws://{h.Ip}:{h.Port}/ws";
        /// The page friends without the app can open in a browser to join `room`.
        public static string LanPage(LanHost h, string room) => $"http://{h.Ip}:{h.Port}/?room={room}";
    }
}
