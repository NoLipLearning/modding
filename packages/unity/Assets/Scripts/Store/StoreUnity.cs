using System;
using System.IO;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using UnityEngine;

namespace PaidLeave
{
    /// Gives the game its saves (Store.cs). Make one before the script runs, and dispose it on the way out: that waits for the disk.
    public sealed class StoreUnity : IDisposable
    {
        readonly Store store;
        public Store Store => store;

        public StoreUnity(V8ScriptEngine js, string folder = null)
        {
            store = new Store(folder ?? Path.Combine(Application.persistentDataPath, "saves"));
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("store", store);
            if (store.Trouble != null) Debug.LogWarning($"Saves: {store.Trouble}");
        }

        public void Dispose() => store.Dispose();
    }
}
