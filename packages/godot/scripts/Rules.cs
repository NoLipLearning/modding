using System;
using System.Text;
using System.Text.Json;
using Godot;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;

namespace PaidLeave;

/// The game's own rules, unchanged, running inside Godot. See bridge/entry.ts for the other side of the door.
public sealed class Rules : IDisposable
{
    readonly V8ScriptEngine js = new();
    readonly ScriptObject rules;

    public Rules()
    {
        js.Execute("rules.js", Text("res://generated/rules.js"));
        rules = (ScriptObject)js.Script.rules;
        rules.InvokeMethod("load", Text("res://generated/content.json"));
    }

    public static string Text(string path) => Encoding.UTF8.GetString(FileAccess.GetFileAsBytes(path));

    public void Start(string call, int seed) => rules.InvokeMethod("start", call, seed);
    public JsonElement Tick(string pressed) => JsonDocument.Parse((string)rules.InvokeMethod("tick", pressed)).RootElement;
    public string Hash() => (string)rules.InvokeMethod("hash");
    public string Log() => (string)rules.InvokeMethod("log");
    public void Dispose() => js.Dispose();
}
