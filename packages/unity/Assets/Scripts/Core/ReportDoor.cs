using System;
using System.Collections.Generic;

namespace PaidLeave.Core
{
    using Clock = PaidLeave.Front.Clock;
    using Json = PaidLeave.Front.Json;

    /// Reports, their films, crashes and the anonymous numbers, over Net/Desk.cs and Net/Reports.cs (bridge/bugs.ts and sentry.ts, which took
    /// the place of client/src/report.ts, beta.ts and sentry.ts). No Unity types.
    public sealed class ReportDoor : IReports
    {
        /// So many lines of the log go along, each cut to this, as in the desktop app.
        const int Lines = 40, Long = 500;

        readonly Desk desk;
        readonly Reports films;
        readonly Func<Json, string> footage;
        readonly Queue<string> log = new Queue<string>();
        readonly Outbox waiting;
        readonly HashSet<string> under = new HashSet<string>();

        /// `films`: where films and crashes go, if this build has such a place. `footage`: a `recording` as the menus have it, whole and as
        /// JSON (`Videos.Footage`); null when it is gone.
        /// `waiting`: where a bug report stays until the server has it.
        public ReportDoor(Desk desk, Reports films, string build, string system, Func<Json, string> footage, Outbox waiting) =>
            (this.desk, this.films, Build, System, this.footage, this.waiting) = (desk, films, build, system, footage, waiting);

        /// How the computer is doing, for a bug report: its battery, what a picture costs, whether it has just woken up.
        public Func<Json> Computer;

        public string Build { get; }
        public string System { get; }
        public bool Sends => films.On;

        // Always the online game's server, also while this player is in a room on their own network.
        static string Address(string what) => Online.Server.Online.TrimEnd('/') + what;

        // ---- The log ----

        /// A line of the game's own log, from any thread. The player's folder says who they are, and stays out.
        public void Log(string line)
        {
            line = Reports.Plain(line);
            if (line.Length > Long) line = line.Substring(0, Long);
            lock (log)
            {
                log.Enqueue(line);
                while (log.Count > Lines) log.Dequeue();
            }
        }
        public string LogTail()
        {
            lock (log) return log.Count == 0 ? null : string.Join("\n", log);
        }

        // ---- Reports ----

        public void Send(string kind, string text, Json context, Action<Json> then)
        {
            int id;
            string kept = null;
            try
            {
                var bug = kind == "bug";
                if (bug && context != null && context != Json.Null) Add(context);
                var body = desk.Body(kind, text, "", context == null || context == Json.Null ? "" : context.ToString());
                // On the disk before it goes out, so nothing that happens now can lose it.
                if (bug) under.Add(kept = waiting.Put(body));
                id = desk.Post(Address("/report"), body);
            }
            catch (Exception)
            {
                if (kept != null) under.Remove(kept);
                Clock.Soon(() => then(Json.Object(("ok", false), ("reason", "offline"), ("kept", kept != null))));
                return;
            }
            Ask(() =>
            {
                if (!(desk.Told(id, out var later) is { } said)) return false;
                var answer = Json.Parse(said);
                if (kept != null) answer["kept"] = Back(kept, later);
                then(answer);
                return true;
            });
        }
        void Add(Json context)
        {
            // What is told beside a report must not stop it.
            try { if (Computer?.Invoke() is { } more) foreach (var n in more.Names) context[n] = more[n]; }
            catch (Exception e) { Log("about the computer: " + e.Message); }
        }
        /// An answer came for the report kept as `id`. True: it stays, and goes out again later.
        bool Back(string id, bool later)
        {
            under.Remove(id);
            if (!later) waiting.Done(id);
            return later;
        }

        /// From here on what could not be sent goes out by itself: soon after the game starts, and then one every minute or as fast as they are taken.
        public void Resend(double first = 10000, double every = 60000)
        {
            Clock.SetTimeout(Next, first);
            Clock.SetInterval(Next, every);

            void Next()
            {
                if (under.Count > 0 || !(waiting.Next(under.Contains) is var (id, body))) return;
                int ask;
                try { ask = desk.Post(Address("/report"), body); }
                catch (Exception) { return; }
                under.Add(id);
                Ask(() =>
                {
                    if (!(desk.Told(ask, out var later) is { } said)) return false;
                    if (Back(id, later)) return true;
                    Log("A bug report that had waited: " + said);
                    Clock.SetTimeout(Next, 2000);
                    return true;
                });
            }
        }

        public void SendFilm(string text, FilmFile film, string name, Json about, Json replay, string replayName, double waitMs, Action<string> then)
        {
            if (!films.On || string.IsNullOrEmpty(film?.Path))
            {
                Clock.Soon(() => then(null));
                return;
            }
            var tags = Json.Object();
            if (about != null)
                foreach (var n in about.Names)
                    if (about[n] != Json.Null) tags[n] = about[n];
            tags["clip"] = name;
            string id;
            try
            {
                var all = replay == null || replay == Json.Null ? null : footage(replay);
                id = films.Film(text, film.Path, name, tags.ToString(), all == null ? "" : replayName ?? "replay.json.gz", all ?? "", waitMs / 1000);
            }
            catch (Exception)
            {
                Clock.Soon(() => then(null));
                return;
            }
            var until = Clock.Now + waitMs;
            Ask(() =>
            {
                var took = films.Took(id);
                if (took == 0 && Clock.Now < until) return false;
                then(took == 1 ? id : null);
                return true;
            });
        }

        /// Asks ten times a second until the answer is there.
        static void Ask(Func<bool> over)
        {
            var alarm = 0;
            alarm = Clock.SetInterval(() =>
            {
                // (Off before anybody hears of it: what they do then may go wrong.)
                var done = true;
                try { done = over(); }
                finally { if (done) Clock.Clear(alarm); }
            }, 100);
        }

        // ---- Numbers ----

        public void Count(Json what, bool allowed) => desk.Count(Address("/stats"), what.ToString(), allowed);
        public void Flush(bool allowed) => desk.Flush(Address("/stats"), allowed);

        // ---- Crashes ----

        /// From here on a crash says what was being played. `context`: `IScreens.Context`. A crash can come from any thread, so it is asked ahead.
        public void Watch(Func<Json> context)
        {
            if (!films.On) return;
            Clock.SetInterval(() =>
            {
                // The context itself may be what is broken.
                try { films.Now(context().ToString()); } catch (Exception) { }
            }, 2000);
        }
    }
}
