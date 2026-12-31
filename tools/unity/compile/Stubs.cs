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
    public sealed class VoiceUnity : IDisposable { public VoiceUnity(V8ScriptEngine js, Mixer mixer, Transform under, bool home) { } public void Dispose() { }
        public void Open(int id, string servers) { } public void Talk(int id) { } public void Listen(int id) { } public void Offer(int id, int ask) { }
        public void Answer(int id, int ask) { } public void Local(int id, int ask, string type, string sdp) { } public void Remote(int id, int ask, string type, string sdp) { }
        public bool Ice(int id, string candidate, string mid, int line) => false; public string Take() => ""; public void Close(int id) { }
    }
}
namespace UnityEngine.InputSystem
{
    using Controls;
    public enum Key
    {
        None, Space, Enter, Tab, Backquote, A, Z = A + 25, Digit1, LeftShift, RightShift, LeftAlt, RightAlt, LeftCtrl, RightCtrl, LeftMeta, RightMeta, Escape,
        LeftArrow, RightArrow, UpArrow, DownArrow, LeftBracket, RightBracket, Equals, NumpadPlus, NumpadMinus, NumpadPeriod,
    }
    public sealed class Vector2Control { public Vector2 ReadValue() => default; }
    public sealed class Mouse
    {
        public static Mouse current => null;
        public Vector2Control position, delta, scroll;
        public ButtonControl leftButton, middleButton, rightButton;
    }
    public sealed class Keyboard
    {
        public static Keyboard current => null;
        public event Action<char> onTextInput { add { } remove { } }
        public ButtonControl shiftKey, ctrlKey;
        public KeyControl leftCommandKey, rightCommandKey;
        public System.Collections.Generic.IReadOnlyList<KeyControl> allKeys;
    }
}
namespace UnityEngine.InputSystem.Controls
{
    public class ButtonControl { public bool isPressed, wasPressedThisFrame, wasReleasedThisFrame; }
    public sealed class KeyControl : ButtonControl { public Key keyCode; }
}
