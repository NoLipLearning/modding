using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace PaidLeave
{
    /// Crashes, and the video of a bug report, on their way to Sentry: what client/src/sentry.ts does in a browser. It only runs in a
    /// build that was given an address (SENTRY_DSN, see bridge/sentry.ts). No name, no internet address, no path of this computer
    /// goes along. No Unity types.
    public sealed class Reports : IDisposable
    {
        readonly HttpClient web = new() { Timeout = Timeout.InfiniteTimeSpan };
        readonly HashSet<string> told = new();
        readonly bool home;
        Uri to;
        string auth, release;
        volatile string now;
        /// What kind of computer this is.
        readonly string system;
        const int AtMost = 20;

        public Reports(bool home, string system) => (this.home, this.system) = (home, system);
        public bool On => to != null;

        /// `dsn`: https://key@host/project.
        public void Start(string dsn, string release)
        {
            var at = new Uri(dsn);
            // Films and checks are not players.
            if (home && !at.IsLoopback) return;
            this.release = release;
            auth = $"Sentry sentry_version=7, sentry_client=paid-leave-unity/1, sentry_key={at.UserInfo.Split(':')[0]}";
            to = new Uri($"{at.Scheme}://{at.Authority}/api/{at.AbsolutePath.Trim('/')}/envelope/");
        }

        JObject Event(string id, string level) => new()
        {
            ["event_id"] = id, ["timestamp"] = DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ", CultureInfo.InvariantCulture), ["platform"] = "csharp",
            ["level"] = level, ["release"] = release, ["environment"] = "desktop",
            ["user"] = new JObject { ["ip_address"] = null }, ["tags"] = new JObject { ["engine"] = "unity", ["system"] = system },
        };

        /// What is being played, as JSON, every few seconds (bridge/bugs.ts): a crash can come from any thread, and then nobody can be
        /// asked. The same words as in a bug report, without the room of a co-op game.
        public void Now(string json) => now = json;
        void Where(JObject e)
        {
            if (now is not { } json) return;
            var extra = (JObject)(e["extra"] ??= new JObject());
            foreach (var t in JObject.Parse(json))
            {
                if (t.Key is "coop" or "browser" or "appLog") continue;
                // What crashes are sorted by.
                if (t.Key is "call" or "mode" or "seed") e["tags"][t.Key] = t.Value.ToString();
                else extra[t.Key] = t.Value;
            }
        }

        /// Something went wrong. The same thing is told once, and never more than twenty in one sitting.
        public void Crash(string what, string where)
        {
            if (!On) return;
            lock (told) if (told.Count >= AtMost || !told.Add(what)) return;
            var e = Event(Guid.NewGuid().ToString("N"), "error");
            var kind = what.IndexOf(':') is > 0 and < 60 and var i ? what[..i] : "Error";
            e["exception"] = new JObject { ["values"] = new JArray(new JObject { ["type"] = kind, ["value"] = Plain(what) }) };
            e["extra"] = new JObject { ["stack"] = Plain(where) };
            Where(e);
            _ = Go(e, "event", null, 60);
        }
        /// The player's own folder says who they are.
        public static string Plain(string s)
        {
            var me = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
            s = string.IsNullOrEmpty(me) ? s : s.Replace(me, "~").Replace(me.Replace('\\', '/'), "~");
            return s.Length > 6000 ? s[..6000] : s;
        }

        readonly Dictionary<string, Task<bool>> films = new();
        /// A bug report with its video and, squeezed to a tenth, what else belongs to it (JSON). `tags` is JSON. It gets so many
        /// `seconds`: a whole call is twenty megabytes, and a slow line needs its time. The answer: ask `Took`.
        public string Film(string text, string path, string name, string tags, string moreName, string more, double seconds)
        {
            var id = Guid.NewGuid().ToString("N");
            var e = Event(id, "info");
            foreach (var t in JObject.Parse(tags)) e["tags"][t.Key] = t.Value;
            e["contexts"] = new JObject { ["feedback"] = new JObject { ["message"] = text.Length > 4000 ? text[..4000] : text, ["source"] = "bug-clip" } };
            films[id] = Task.Run(() => Go(e, "feedback", () =>
            {
                var all = new List<(string, string, byte[])> { (name, "video/mp4", File.ReadAllBytes(path)) };
                if (moreName != "") all.Add((moreName, "application/gzip", Squeezed(more)));
                return all;
            }, seconds));
            return id;
        }
        static byte[] Squeezed(string s)
        {
            using var to = new MemoryStream();
            using (var gz = new GZipStream(to, System.IO.Compression.CompressionLevel.Optimal)) gz.Write(Encoding.UTF8.GetBytes(s));
            return to.ToArray();
        }
        /// 0: still on its way. 1: Sentry has it. 2: it does not.
        public int Took(string id)
        {
            if (!films.TryGetValue(id, out var t)) return 2;
            if (!t.IsCompleted) return 0;
            films.Remove(id);
            return t.Result ? 1 : 2;
        }

        async Task<bool> Go(JObject e, string kind, Func<List<(string name, string kind, byte[] data)>> with, double seconds)
        {
            try
            {
                using var all = new MemoryStream();
                void Line(JObject o) { var b = Encoding.UTF8.GetBytes(o.ToString(Formatting.None) + "\n"); all.Write(b, 0, b.Length); }
                Line(new JObject { ["event_id"] = e["event_id"], ["sent_at"] = e["timestamp"] });
                Line(new JObject { ["type"] = kind });
                Line(e);
                if (with != null)
                    foreach (var (name, type, data) in with())
                    {
                        Line(new JObject { ["type"] = "attachment", ["length"] = data.Length, ["filename"] = name, ["content_type"] = type });
                        all.Write(data, 0, data.Length);
                        all.WriteByte((byte)'\n');
                    }
                using var ask = new HttpRequestMessage(HttpMethod.Post, to) { Content = new ByteArrayContent(all.GetBuffer(), 0, (int)all.Length) };
                ask.Content.Headers.ContentType = new MediaTypeHeaderValue("application/x-sentry-envelope");
                ask.Headers.TryAddWithoutValidation("X-Sentry-Auth", auth);
                using var late = new CancellationTokenSource(TimeSpan.FromSeconds(seconds));
                using var back = await web.SendAsync(ask, late.Token).ConfigureAwait(false);
                return back.IsSuccessStatusCode;
            }
            // A report that cannot be sent is no reason for another one.
            catch (Exception) { return false; }
        }

        public void Dispose() => web.Dispose();
    }
}
