// In place of the few files that need Unity's own packages (URP, input, WebRTC, the listener's engine) or a newer Unity: only what
// the rest asks of them, so that everything else can be compiled without Unity.
using System;
using Microsoft.ClearScript.V8;
using UnityEngine;

namespace PaidLeave
{
    public static class LensFeature { public static bool Fresh; }
    public static class Eye { public static Tapes Tapes; public static void Shut() { } }
    public sealed class Limp : IDisposable { public string Told => ""; public void Dispose() { } }
    public sealed class Moonshine : IDisposable { public Moonshine(string folder) { } public string Hear(float[] pcm) => ""; public void Dispose() { } }
    public sealed class VoiceUnity : IDisposable { public VoiceUnity(V8ScriptEngine js, Mixer mixer, Transform under, bool home) { } public void Dispose() { } public void Open(int id, string servers) { } public void Talk(int id) { } public void Listen(int id) { } public void Offer(int id, int ask) { } public void Answer(int id, int ask) { } public void Local(int id, int ask, string type, string sdp) { } public void Remote(int id, int ask, string type, string sdp) { } public bool Ice(int id, string candidate, string mid, int line) => false; public string Take() => null; public void Close(int id) { } }
    public sealed class MenusUnity : IDisposable
    {
        public MenusUnity(V8ScriptEngine js, string downloads = null) { }
        public bool Open => false;
        public float Fit() => 0;
        public void Input() { }
        public void Show(bool wait = false) { }
        public void Dispose() { }
    }
}
