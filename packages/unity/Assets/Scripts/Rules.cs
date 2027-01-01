using System;
using System.IO;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace PaidLeave
{
    /// The game's own rules, unchanged, running inside Unity. See bridge/entry.ts for the other side of the door.
    public sealed class Rules : IDisposable
    {
        public readonly V8ScriptEngine js;
        readonly ScriptObject rules;

        /// The engine by itself, before any of the game is in it.
        public static V8ScriptEngine Engine()
        {
            var at = Application.dataPath;
            HostSettings.AuxiliarySearchPath = string.Join(";",
                Path.Combine(at, "Plugins/ClearScript/mac"), Path.Combine(at, "Plugins/ClearScript/win"),
                Path.Combine(at, "PlugIns"), Path.Combine(at, "Plugins"), Path.Combine(at, "Plugins/x86_64"));
            return new V8ScriptEngine();
        }

        /// Only the rules, for the check against today's game.
        public Rules()
        {
            js = Engine();
            js.Execute("rules.js", Text("rules.js"));
            rules = (ScriptObject)js.Global.GetProperty("rules");
            rules.InvokeMethod("load", Text("content.json"));
        }

        /// The recordings, small models and pictures (build/setup.mjs).
        /// Asked once, at the start: Unity only answers on the game's own thread.
        public static string Files => files ??= Application.isEditor ? Path.GetFullPath("generated/streaming") : Application.streamingAssetsPath;
        static string files;
        public static string Text(string name) => Resources.Load<TextAsset>(name).text;

        public void Start(string call, int seed) => rules.InvokeMethod("start", call, seed);
        public JObject Tick(string pressed) => JObject.Parse((string)rules.InvokeMethod("tick", pressed));
        public string Raw(string pressed) => (string)rules.InvokeMethod("tick", pressed);
        public string Hash() => (string)rules.InvokeMethod("hash");
        public string Log() => (string)rules.InvokeMethod("log");
        public void Dispose() => js.Dispose();
    }

    /// The rules and the 3D files are right-handed and Unity is left-handed: left and right swap on the way in.
    public static class Flip
    {
        public static Vector3 Point(JToken a, int at = 0) => new(-(float)a[at], (float)a[at + 1], (float)a[at + 2]);

        /// Row-major 3x3 at `at`.
        public static Quaternion Turn(JToken a, int at)
        {
            float N(int k) => (float)a[at + k];
            return Quaternion.LookRotation(new Vector3(-N(2), N(5), N(8)), new Vector3(-N(1), N(4), N(7)));
        }

        /// Which way somebody with this yaw and pitch looks.
        public static Quaternion Look(float yaw, float pitch) =>
            Quaternion.LookRotation(new Vector3(Mathf.Sin(yaw) * Mathf.Cos(pitch), Mathf.Sin(pitch), -Mathf.Cos(yaw) * Mathf.Cos(pitch)));
    }
}
