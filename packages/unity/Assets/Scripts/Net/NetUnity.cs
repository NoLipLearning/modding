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

        /// `home`: a film or a check, which sends nothing to the server online.
        public NetUnity(V8ScriptEngine js, bool home)
        {
            posts = new Posts(home);
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("net", sockets);
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("post", posts);
            // The others play on while your window is behind another one: keep up with them.
            Application.runInBackground = true;
        }

        public void Dispose()
        {
            posts.Dispose();
            sockets.Dispose();
        }
    }
}
