using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;

namespace PaidLeave.Online
{
    /// The page's own address, as a browser's `location` has it. In the installed game only `Protocol` ("app:") is set.
    public sealed class PageAddress
    {
        public string Href = "", Protocol = "", Host = "", Hostname = "", Search = "";
        public static readonly PageAddress App = new PageAddress { Protocol = "app:" };
    }

    /// Where the game server is, and the link to a room (the top of client/src/net/coop.ts).
    public static class Server
    {
        /// The online game (docs/hosting.md): where the installed game plays co-op unless it hosts itself.
        public static string Online = "https://critical-incident.onrender.com";
        static string chosen;
        /// A server picked while playing: a host on this network (plan D5). Null: the usual one.
        public static void Use(string url) => chosen = url;

        /// One picked with `Use`; else `?server=` in the page's address; else, when the game server itself served this page
        /// (`meta` is the content of its `coop-server` tag), that same address; in the installed game the online one; else this
        /// host on port 8787.
        public static string Url(PageAddress loc, string meta = null)
        {
            if (!string.IsNullOrEmpty(chosen)) return chosen;
            var fromUrl = Param(loc.Search, "server");
            if (!string.IsNullOrEmpty(fromUrl)) return fromUrl;
            var proto = loc.Protocol == "https:" ? "wss" : "ws";
            if (meta == "same-origin") return $"{proto}://{loc.Host}/ws";
            if (loc.Protocol == "app:")
            {
                var o = Online.StartsWith("http", StringComparison.Ordinal) ? "ws" + Online.Substring(4) : Online;
                return (o.EndsWith("/") ? o.Substring(0, o.Length - 1) : o) + "/ws";
            }
            return $"{proto}://{(loc.Hostname != "" ? loc.Hostname : "localhost")}:8787/ws";
        }

        /// The join link for a room: this page with `?room=CODE`.
        public static string JoinLink(string code, PageAddress loc)
        {
            string href = loc.Href, hash = "";
            var at = href.IndexOf('#');
            if (at >= 0) (href, hash) = (href.Substring(0, at), href.Substring(at));
            at = href.IndexOf('?');
            if (at >= 0) href = href.Substring(0, at);
            var keep = new[] { "server", "test" }.Select(k => (k, v: Param(loc.Search, k))).Where(p => !string.IsNullOrEmpty(p.v)).ToList();
            keep.Add(("room", code));
            return $"{href}?{string.Join("&", keep.Select(p => p.k + "=" + Form(p.v)))}{hash}";
        }

        /// `new URLSearchParams(search).get(name)`
        static string Param(string search, string name)
        {
            foreach (var part in (search.StartsWith("?") ? search.Substring(1) : search).Split('&'))
            {
                if (part == "") continue;
                var eq = part.IndexOf('=');
                if (Unform(eq < 0 ? part : part.Substring(0, eq)) == name) return eq < 0 ? "" : Unform(part.Substring(eq + 1));
            }
            return null;
        }
        static string Unform(string s)
        {
            var from = Encoding.UTF8.GetBytes(s.Replace('+', ' '));
            var to = new List<byte>();
            for (var i = 0; i < from.Length; i++)
                if (from[i] == '%' && i + 2 < from.Length && Uri.IsHexDigit((char)from[i + 1]) && Uri.IsHexDigit((char)from[i + 2]))
                {
                    to.Add((byte)(Uri.FromHex((char)from[i + 1]) * 16 + Uri.FromHex((char)from[i + 2])));
                    i += 2;
                }
                else to.Add(from[i]);
            return Encoding.UTF8.GetString(to.ToArray());
        }
        static string Form(string s)
        {
            var b = new StringBuilder();
            foreach (var c in Encoding.UTF8.GetBytes(s))
                if (c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' || c >= '0' && c <= '9' || c == '*' || c == '-' || c == '.' || c == '_') b.Append((char)c);
                else if (c == ' ') b.Append('+');
                else b.Append('%').Append(c.ToString("X2"));
            return b.ToString();
        }
    }
}
