using System;
using Newtonsoft.Json.Linq;
using PaidLeave.Front;
using UnityEngine;

namespace PaidLeave.Core
{
    /// Everything that leaves this computer but co-op, put together for Unity: reports, films, crashes, the anonymous numbers and the log.
    /// Takes the place of what Net/NetUnity.cs does of it; never have both, or a crash is told twice.
    public sealed class ReportsUnity : IDisposable
    {
        readonly Posts posts;
        readonly Reports films;
        public ReportDoor Door { get; }

        /// `home`: a film or a check, which sends nothing to a server online. `footage`: `Videos.Footage`.
        public ReportsUnity(bool home, Store store, Func<Front.Json, string> footage)
        {
            var computer = SystemInfo.operatingSystem + ", " + SystemInfo.graphicsDeviceName;
            // build/net.mjs writes it: which build this is, and where its crashes go.
            var about = JObject.Parse(Resources.Load<TextAsset>("build.json").text);
            var build = (string)about["build"];
            posts = new Posts(home);
            films = new Reports(home, computer);
            if ((string)about["sentry"] is { Length: > 0 } dsn) films.Start(dsn, "unity-" + build.Split(' ')[0]);
            // For a check: a server on this computer in Sentry's place (Reports takes no other from a check).
            foreach (var a in Environment.GetCommandLineArgs()) if (home && a.StartsWith("--sentry=")) films.Start(a.Substring(9), "check");
            Door = new ReportDoor(new Desk(posts, store, computer), films, build, "Unity on " + computer, footage, new Outbox(store));
            Application.logMessageReceivedThreaded += Told;
        }

        void Told(string what, string where, LogType kind)
        {
            Door.Log(kind == LogType.Log ? what : kind + ": " + what);
            if (kind == LogType.Exception || kind == LogType.Assert || kind == LogType.Error) films.Crash(what, where);
        }

        public void Dispose()
        {
            Application.logMessageReceivedThreaded -= Told;
            films.Dispose();
            posts.Dispose();
        }
    }
}
