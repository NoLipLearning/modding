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

        public NetUnity(V8ScriptEngine js)
        {
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("net", sockets);
            // The others play on while your window is behind another one: keep up with them.
            Application.runInBackground = true;
        }

        public void Dispose() => sockets.Dispose();
    }
}
