using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.InputSystem;

namespace PaidLeave
{
    /// The game's page on Unity's screen, and the mouse and keys for the whole game: the only file of the menus that knows Unity.
    /// Make one before `game.js` runs. Once a picture: `Input`, then `stage.draw`, then `Show`. It uses the same shader as the
    /// on-screen display (Assets/Shaders/Hud.hlsl), and paints that along with the page: while `Open`, do not call `HudUnity.Show`.
    public sealed class MenusUnity : IDisposable
    {
        static readonly int Sheet = Shader.PropertyToID("_HudSheet"), Box = Shader.PropertyToID("_HudBox");
        /// What a browser calls a key, where Unity has another name for it.
        static readonly Dictionary<Key, string> Names = new()
        {
            [Key.LeftArrow] = "ArrowLeft", [Key.RightArrow] = "ArrowRight", [Key.UpArrow] = "ArrowUp", [Key.DownArrow] = "ArrowDown",
            [Key.LeftShift] = "ShiftLeft", [Key.RightShift] = "ShiftRight", [Key.LeftCtrl] = "ControlLeft", [Key.RightCtrl] = "ControlRight",
            [Key.LeftAlt] = "AltLeft", [Key.RightAlt] = "AltRight", [Key.LeftMeta] = "MetaLeft", [Key.RightMeta] = "MetaRight",
            [Key.LeftBracket] = "BracketLeft", [Key.RightBracket] = "BracketRight", [Key.Equals] = "Equal",
            [Key.NumpadPlus] = "NumpadAdd", [Key.NumpadMinus] = "NumpadSubtract", [Key.NumpadPeriod] = "NumpadDecimal",
        };
        internal static string Name(Key k) =>
            Names.TryGetValue(k, out var name) ? name : k >= Key.A && k <= Key.Z ? "Key" + k : k.ToString();

        /// What the browser game's desktop app gives it (packages/client/src/desktop.ts): with this there is a Quit button.
        public sealed class Desktop
        {
            public string platform => RuntimeInformation.IsOSPlatform(OSPlatform.OSX) ? "darwin" : "win32";
            public void quit() => Application.Quit();
            public void setFullScreen(bool on) => Screen.fullScreen = on;
        }

        readonly V8ScriptEngine js;
        readonly MenuSheet sheet = new(s => GUIUtility.systemCopyBuffer = s, () => GUIUtility.systemCopyBuffer);
        readonly FilmsUnity films;
        Texture2D picture;
        Texture under;
        Key held;
        float again;
        bool was, locked;

        /// `downloads`: where what the player saves goes, if not to their own Downloads.
        public MenusUnity(V8ScriptEngine js, string downloads = null)
        {
            if (downloads != null) sheet.Downloads = downloads;
            this.js = js;
            foreach (var f in JArray.Parse(Resources.Load<TextAsset>("hud/fonts").text))
                Letters.Add((string)f["name"], (int)f["weight"], Resources.Load<TextAsset>("hud/" + (string)f["file"]).bytes);
            // The pictures on the cards and the films (build/films.mjs), under the names they have in packages/client/public.
            var folder = Rules.Files;
            sheet.File = f => Path.Combine(folder, f) is var p && File.Exists(p) ? File.ReadAllBytes(p) : null;
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("menu", sheet);
            films = new FilmsUnity(sheet, (roll, what) => Door.InvokeMethod("roll", roll, what));
            js.AddHostObject("ciDesktop", new Desktop());
            if (Keyboard.current != null) Keyboard.current.onTextInput += Typed;
            Application.focusChanged += Focus;
        }

        /// The sheet the page is painted on: a call's display goes under it.
        internal MenuSheet Page => sheet;
        ScriptObject Door => (ScriptObject)js.Global.GetProperty("game");
        /// False while a film fills the screen: the 3D behind it need not be drawn then.
        public bool Scene => (bool)Door.InvokeMethod("scene");
        /// Something of the page is on the screen.
        public bool Open => (bool)Door.InvokeMethod("shows");

        void Typed(char c) { if (!char.IsControl(c)) Door.InvokeMethod("type", c.ToString()); }
        void Focus(bool here) { if (!here) Door.InvokeMethod("away"); }

        /// Tells the page how large the picture is.
        public float Fit()
        {
            // A browser counts in steps of 1/96 inch: on a screen with very small dots, one step is two of them.
            var dots = PaidLeave.Game.Size.x == Screen.width ? (float)Front.PageWindow.Dots(PaidLeave.Game.Size.x, PaidLeave.Game.Size.y, Screen.dpi, Application.platform is RuntimePlatform.OSXPlayer or RuntimePlatform.OSXEditor) : 1;
            Door.InvokeMethod("size", PaidLeave.Game.Size.x / dots, PaidLeave.Game.Size.y / dots, dots);
            return sheet.Size = dots;
        }

        /// The mouse and the keys, before the game has its turn.
        public void Input()
        {
            var game = Door;
            var dots = Fit();
            if (sheet.Picked() is { } text) game.InvokeMethod("picked", text);
            if (Mouse.current is { } m)
            {
                var (at, by) = (m.position.ReadValue(), m.delta.ReadValue());
                var (dx, dy) = Front.PageWindow.Came(by.x, by.y, Application.platform is RuntimePlatform.OSXPlayer or RuntimePlatform.OSXEditor);
                game.InvokeMethod("move", at.x / dots, (Game.Size.y - at.y) / dots, dx, dy);
                var n = 0;
                foreach (var b in new[] { m.leftButton, m.middleButton, m.rightButton })
                {
                    if (b.wasPressedThisFrame) game.InvokeMethod("button", n, true);
                    if (b.wasReleasedThisFrame) game.InvokeMethod("button", n, false);
                    n++;
                }
                var turn = m.scroll.ReadValue().y;
                if (turn != 0) game.InvokeMethod("wheel", -Mathf.Clamp(turn, -1, 1) * 100);
            }
            if (Keyboard.current is not { } k) return;
            var more = (ScriptObject)js.Evaluate("({})");
            more.SetProperty("shift", k.shiftKey.isPressed);
            more.SetProperty("ctrl", k.ctrlKey.isPressed || k.leftCommandKey.isPressed || k.rightCommandKey.isPressed);
            foreach (var key in k.allKeys)
            {
                if (key == null) continue;
                var code = key.keyCode;
                if (key.wasReleasedThisFrame) game.InvokeMethod("key", Name(code), false, more);
                if (key.wasPressedThisFrame) (held, again) = (code, Time.unscaledTime + 0.5f);
                else if (held != code || !key.isPressed || Time.unscaledTime < again) continue;
                else
                {
                    again = Time.unscaledTime + 0.04f;
                    more.SetProperty("repeat", true);
                }
                game.InvokeMethod("key", Name(code), true, more);
                more.SetProperty("repeat", false);
            }
        }

        /// The page on the screen, after the game had its turn (`stage.draw`).
        public void Show(bool wait = false)
        {
            var game = Door;
            // The game holds the mouse while you play, and lets go of it for a menu.
            var hold = (bool)game.InvokeMethod("held");
            if (hold != locked)
            {
                locked = hold;
                Cursor.lockState = hold ? CursorLockMode.Locked : CursorLockMode.None;
                Cursor.visible = !hold;
            }
            var open = Open;
            // The display sets its picture only once, so it is put back when the page is gone.
            if (open && !was) under = Shader.GetGlobalTexture(Sheet);
            if (was && !open)
            {
                Shader.SetGlobalTexture(Sheet, under);
                Shader.SetGlobalVector(Box, Vector4.zero);
            }
            was = open;
            if (sheet.Turn(wait) is { } p)
            {
                if (picture == null || picture.width != p.Wide || picture.height != p.High)
                {
                    if (picture != null) UnityEngine.Object.Destroy(picture);
                    picture = new Texture2D(p.Wide, p.High, TextureFormat.RGBA32, false, true) { wrapMode = TextureWrapMode.Clamp };
                }
                picture.LoadRawTextureData(p.Dots, p.Wide * p.High * 4);
                picture.Apply(false);
            }
            films.Turn();
            if (!open || picture == null) return;
            Shader.SetGlobalTexture(Sheet, films.Under(picture));
            Shader.SetGlobalVector(Box, new Vector4(1, 1, 0, 0));
        }

        public void Dispose()
        {
            if (Keyboard.current != null) Keyboard.current.onTextInput -= Typed;
            Application.focusChanged -= Focus;
            films.Dispose();
            sheet.Dispose();
            if (picture != null) UnityEngine.Object.Destroy(picture);
        }
    }
}
