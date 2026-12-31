using System;
using System.Collections.Generic;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Threading.Tasks;

namespace PaidLeave
{
    /// What the game sends to its own server and nobody waits for: a bug report, the anonymous numbers.
    /// bridge/game.ts gives this the shape of a browser's `fetch`. No Unity types.
    public sealed class Posts : IDisposable
    {
        readonly HttpClient web = new() { Timeout = TimeSpan.FromSeconds(20) };
        readonly Dictionary<int, Task<string>> all = new();
        readonly List<Task<string>> nobody = new();
        readonly bool home;
        int last;

        /// `home`: films and checks. They are not players, so nothing of theirs leaves this computer.
        public Posts(bool home) => this.home = home;

        public int Send(string url, string body, string kind)
        {
            all[++last] = home && !new Uri(url).IsLoopback ? Task.FromResult("0 kept at home") : Task.Run(() => Go(url, body, kind));
            return last;
        }

        async Task<string> Go(string url, string body, string kind)
        {
            try
            {
                using var what = new StringContent(body, Encoding.UTF8, kind);
                using var back = await web.PostAsync(url, what).ConfigureAwait(false);
                return $"{(int)back.StatusCode} {await back.Content.ReadAsStringAsync().ConfigureAwait(false)}";
            }
            catch (Exception e) { return "0 " + e.GetBaseException().Message; }
        }

        /// The status and what the server said, once it is there. Status 0: it never got there.
        public string Take(int id)
        {
            if (!all.TryGetValue(id, out var one) || !one.IsCompleted) return null;
            all.Remove(id);
            return one.Result;
        }

        /// Nobody will ask what became of it.
        public void Drop(int id)
        {
            if (all.TryGetValue(id, out var one)) nobody.Add(one);
            all.Remove(id);
            nobody.RemoveAll(t => t.IsCompleted);
        }

        /// On the way out the last numbers get a moment to leave.
        public void Dispose()
        {
            try { Task.WaitAll(all.Values.Concat(nobody).ToArray<Task>(), 1500); } catch { }
            web.Dispose();
        }
    }
}
