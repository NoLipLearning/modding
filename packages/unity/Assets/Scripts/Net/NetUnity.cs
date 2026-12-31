using System;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using UnityEngine;

namespace PaidLeave
{
    /// Gives the game its co-op lines (Sockets.cs). Make one before the script `coop.js` runs, and dispose it on the way out.
    public sealed class NetUnity : IDisposable
    {
        readonly Sockets sockets = new();
        readonly Posts posts;
        readonly Reports reports;
        static string Computer => SystemInfo.operatingSystem + ", " + SystemInfo.graphicsDeviceName;

        /// `home`: a film or a check, which sends nothing to the server online.
        public NetUnity(V8ScriptEngine js, bool home)
        {
            posts = new Posts(home);
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("net", sockets);
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("post", posts);
            reports = new Reports(home, Computer);
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("reports", reports);
            // For a check: a server on this computer in Sentry's place (Reports takes no other from a check).
            foreach (var a in Environment.GetCommandLineArgs()) if (home && a.StartsWith("--sentry=")) reports.Start(a[9..], "check");
            Application.logMessageReceivedThreaded += Told;
            // The others play on while your window is behind another one: keep up with them.
            Application.runInBackground = true;
        }

        /// Bug reports and the anonymous numbers. `store` keeps the made-up name they are counted by.
        public Desk Desk(Store store) => new(posts, store, Computer);

        void Told(string what, string where, LogType kind)
        {
            if (kind is LogType.Exception or LogType.Assert or LogType.Error) reports.Crash(what, where);
        }

        public void Dispose()
        {
            Application.logMessageReceivedThreaded -= Told;
            reports.Dispose();
            posts.Dispose();
            sockets.Dispose();
        }
    }
}
