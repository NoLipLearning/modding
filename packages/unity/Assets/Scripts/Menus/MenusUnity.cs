using System;
using System.Collections.Generic;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.InputSystem;

namespace PaidLeave
{
    /// The menus on Unity's screen: the only file of them that knows Unity. Make one before `coop.js` runs, and call `Show`
    /// once a picture. It uses the same shader as the on-screen display (Assets/Shaders/Hud.hlsl), so while `Open` is true
    /// do not call `HudUnity.Show`.
    public sealed class MenusUnity : IDisposable
    {
        static readonly int Sheet = Shader.PropertyToID("_HudSheet"), Box = Shader.PropertyToID("_HudBox");
        /// Unity's names for the keys a menu listens to, and a browser's.
        static readonly Dictionary<Key, string> Keys = new()
        {
            [Key.Enter] = "Enter", [Key.NumpadEnter] = "Enter", [Key.Escape] = "Escape", [Key.Tab] = "Tab", [Key.Space] = " ",
            [Key.Backspace] = "Backspace", [Key.Delete] = "Delete", [Key.Home] = "Home", [Key.End] = "End",
            [Key.LeftArrow] = "ArrowLeft", [Key.RightArrow] = "ArrowRight", [Key.UpArrow] = "ArrowUp", [Key.DownArrow] = "ArrowDown",
            [Key.V] = "v",
        };

        readonly V8ScriptEngine js;
        readonly MenuSheet sheet = new(s => GUIUtility.systemCopyBuffer = s, () => GUIUtility.systemCopyBuffer);
        Texture2D picture;
        Texture under;
        Key held;
        float again;
        bool was;

        public MenusUnity(V8ScriptEngine js)
        {
            this.js = js;
            foreach (var f in JArray.Parse(Resources.Load<TextAsset>("hud/fonts").text))
                Letters.Add((string)f["name"], (int)f["weight"], Resources.Load<TextAsset>("hud/" + (string)f["file"]).bytes);
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("menu", sheet);
            if (Keyboard.current != null) Keyboard.current.onTextInput += Typed;
        }

        dynamic Menus => js.Global.GetProperty("menus");
        public bool Open => (bool)Menus.on();

        void Typed(char c) { if (!char.IsControl(c)) Menus.type(c.ToString()); }

        public void Show(double now)
        {
            var menus = Menus;
            // A browser counts in steps of 1/96 inch: on a screen with very small dots, one step is two of them.
            var dots = Screen.dpi > 150 ? Mathf.Round(Screen.dpi / 96f * 4) / 4 : 1;
            menus.size(Screen.width / dots, Screen.height / dots, dots);
            sheet.Size = dots;
            if (Open)
            {
                if (Mouse.current is { } m)
                {
                    var at = m.position.ReadValue();
                    menus.move(at.x / dots, (Screen.height - at.y) / dots);
                    if (m.leftButton.wasPressedThisFrame) menus.button(true);
                    if (m.leftButton.wasReleasedThisFrame) menus.button(false);
                    var by = m.scroll.ReadValue().y;
                    if (by != 0) menus.wheel(-Mathf.Clamp(by, -1, 1) * 100);
                }
                if (Keyboard.current is { } k)
                    foreach (var (key, name) in Keys)
                    {
                        if (k[key].wasPressedThisFrame) (held, again) = (key, Time.unscaledTime + 0.5f);
                        else if (!(held == key && k[key].isPressed && Time.unscaledTime > again)) continue;
                        else again = Time.unscaledTime + 0.04f;
                        menus.key(name, k.shiftKey.isPressed, k.ctrlKey.isPressed || k.leftCommandKey.isPressed || k.rightCommandKey.isPressed);
                    }
                Cursor.lockState = CursorLockMode.None;
                Cursor.visible = true;
            }
            menus.frame(now);
            var open = Open;
            // The display sets its picture only once, so it is put back when the menu closes.
            if (open && !was) under = Shader.GetGlobalTexture(Sheet);
            if (was && !open)
            {
                Shader.SetGlobalTexture(Sheet, under);
                Shader.SetGlobalVector(Box, Vector4.zero);
            }
            was = open;
            if (sheet.Turn() is { } p)
            {
                if (picture == null || picture.width != p.Wide || picture.height != p.High)
                {
                    if (picture != null) UnityEngine.Object.Destroy(picture);
                    picture = new Texture2D(p.Wide, p.High, TextureFormat.RGBA32, false, true) { wrapMode = TextureWrapMode.Clamp };
                }
                picture.LoadRawTextureData(p.Dots, p.Wide * p.High * 4);
                picture.Apply(false);
            }
            if (!open || picture == null) return;
            Shader.SetGlobalTexture(Sheet, picture);
            Shader.SetGlobalVector(Box, new Vector4(1, 1, 0, 0));
        }

        public void Dispose()
        {
            if (Keyboard.current != null) Keyboard.current.onTextInput -= Typed;
            sheet.Dispose();
            if (picture != null) UnityEngine.Object.Destroy(picture);
        }
    }
}
