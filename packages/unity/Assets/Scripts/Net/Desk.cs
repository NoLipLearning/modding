using System;
using System.Collections.Generic;
using System.Security.Cryptography;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace PaidLeave
{
    /// Bug reports, scores and the anonymous numbers, on their way to the game's own server: what client/src/report.ts and beta.ts do
    /// in a browser. Bridge/bugs.ts asks. The server turns a report into a GitHub issue (packages/server/src/reports.ts) and only
    /// adds the numbers up (stats.ts). No Unity types.
    public sealed class Desk
    {
        /// Longer than this the server cuts it off anyway; much longer and it takes none of it.
        const int Words = 4000, Stack = 6000;
        /// So many numbers go together; and the name they are counted by, made up once on this computer.
        const int Batch = 40;
        const string Name = "ci-beta-id", Letters = "abcdefghijklmnopqrstuvwxyz0123456789";

        readonly Posts posts;
        readonly Store store;
        readonly string system;
        readonly List<JObject> waiting = new();
        string who;

        public Desk(Posts posts, Store store, string system) => (this.posts, this.store, this.system) = (posts, store, system);

        // ---- Reports ----

        /// `kind`: bug, crash, rating or scene. `context`: JSON, what was being played. The answer: ask `Told`.
        public int Tell(string url, string kind, string text, string stack, string context) => Post(url, Body(kind, text, stack, context));
        public int Post(string url, string body) => posts.Send(url, body, "text/plain");
        /// What the server is sent.
        public string Body(string kind, string text, string stack, string context)
        {
            var o = new JObject { ["kind"] = kind, ["text"] = Cut(text, Words) };
            if (!string.IsNullOrEmpty(stack)) o["stack"] = Cut(stack, Stack);
            if (!string.IsNullOrEmpty(context))
            {
                var c = JObject.Parse(context);
                // In a browser it says which one. Here that is always the same, and the computer is what one wants to know.
                if (c.ContainsKey("browser")) c["browser"] = "Unity on " + system;
                o["context"] = c;
            }
            return o.ToString(Formatting.None);
        }
        static string Cut(string s, int n) => s.Length <= n ? s : s[..(char.IsHighSurrogate(s[n - 1]) ? n - 1 : n)];

        /// Null: still on its way. Then, as JSON, `ok` and the number of the issue, or why not.
        public string Told(int id) => Told(id, out _);
        /// `later`: nobody got it, and the same report may well be taken another time.
        public string Told(int id, out bool later)
        {
            later = false;
            if (posts.Take(id) is not { } back) return null;
            var gap = back.IndexOf(' ');
            var status = int.Parse(back[..gap]);
            later = status is 0 or 404 or 408 or 429 or >= 500;
            if (status == 0) return No("Couldn't reach the game server.");
            JObject said;
            try { said = JObject.Parse(back[(gap + 1)..]); } catch (JsonException) { said = new JObject(); }
            if (status is >= 200 and < 300 && said["ok"]?.Type == JTokenType.Boolean && (bool)said["ok"])
                return new JObject { ["ok"] = true, ["issue"] = said["issue"] }.ToString(Formatting.None);
            return No((string)said["reason"] ?? $"The server answered {status}.");
        }
        static string No(string why) => new JObject { ["ok"] = false, ["reason"] = why }.ToString(Formatting.None);

        /// The file a player finds in their Downloads: paid-leave-bug-2026-12-19-004207.mp4
        public static string FileName(string ext, DateTime at) => $"paid-leave-bug-{at:yyyy-MM-dd-HHmmss}.{ext}";
        public string FileName(string ext) => FileName(ext, DateTime.Now);

        // ---- Numbers ----

        /// Counts one thing: a type and at most one word or number. `allowed`: the player shares them.
        public void Count(string url, string what, bool allowed)
        {
            if (!allowed) return;
            waiting.Add(JObject.Parse(what));
            if (waiting.Count >= Batch) Flush(url, true);
        }
        /// Sends what is there. Turned off in the meantime: it is dropped.
        public void Flush(string url, bool allowed)
        {
            if (waiting.Count == 0) return;
            var all = new JArray(waiting);
            waiting.Clear();
            if (!allowed) return;
            // Nobody waits for the answer; `Posts` gives the last ones a moment when the game ends.
            posts.Drop(posts.Send(url, new JObject { ["id"] = who ??= Who(), ["events"] = all }.ToString(Formatting.None), "text/plain"));
        }
        public int Waiting => waiting.Count;

        string Who()
        {
            var had = store.Get(Name);
            if (had != null && had.Length is >= 8 and <= 40 && had.TrimStart(Letters.ToCharArray()) == "") return had;
            var made = new char[12];
            for (var i = 0; i < made.Length; i++) made[i] = Letters[RandomNumberGenerator.GetInt32(Letters.Length)];
            store.Set(Name, new string(made));
            return new string(made);
        }
    }
}
