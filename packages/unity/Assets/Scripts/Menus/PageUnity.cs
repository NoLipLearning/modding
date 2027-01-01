using System;
using System.IO;
using Newtonsoft.Json.Linq;
using PaidLeave.Front;
using UnityEngine;
using UnityEngine.InputSystem;

namespace PaidLeave
{
    /// The C# page (Front/Page) on Unity's screen, with the mouse and the keys: what MenusUnity.cs is for the page that runs as a script.
    /// Only one of the two may be there. Make one, put what belongs in the page into it, and then once a picture: `Input`, the
    /// game's own turn, `Show`. What the game behind the page wants to hear is in `PageWindow` (`Held`, `GameMove` and so on).
    public sealed class PageUnity : IDisposable
    {
        static readonly int Sheet = Shader.PropertyToID("_HudSheet"), Box = Shader.PropertyToID("_HudBox");
        static readonly Front.Sheet Nothing = new() { Width = 1280, Height = 720 };

        readonly MenuSheet sheet = new(s => GUIUtility.systemCopyBuffer = s, () => GUIUtility.systemCopyBuffer);
        readonly FilmsUnity films;
        readonly Func<double> wall = () => Time.unscaledTimeAsDouble;
        Texture2D picture;
        Texture under;
        Key held;
        float again;
        bool was, locked;

        /// The on-screen display, painted under the page while something of the page is up.
        public Front.Sheet Below = Nothing;
        /// The clock of the page in seconds. A film puts its own here.
        public Func<double> Now;

        /// Opens the game's whole page (index.html and styles.css, from `page.json`). `downloads`: where what the player saves goes,
        /// if not to their own Downloads. `rolls`: with the films in the menus.
        public PageUnity(string downloads = null, bool rolls = true)
        {
            Now = wall;
            if (downloads != null) sheet.Downloads = downloads;
            foreach (var f in JArray.Parse(Resources.Load<TextAsset>("hud/fonts").text))
                Letters.Add((string)f["name"], (int)f["weight"], Resources.Load<TextAsset>("hud/" + (string)f["file"]).bytes);
            var folder = Rules.Files;
            sheet.File = f => Path.Combine(folder, f) is var p && File.Exists(p) ? File.ReadAllBytes(p) : null;
            films = new FilmsUnity(sheet, Front.Film.Heard, rolls);
            Clock.Fault = Debug.LogException;
            Front.Pen.Wide = sheet.Wide;
            Front.Pen.Forget();
            var to = new PageSheet(sheet);
            (Doc.Host, Painting.Host) = (to, to);
            Doc.Open(Json.Parse(Rules.Text("page.json")));
            PageWindow.Open();
            Fit();
            if (Keyboard.current != null) Keyboard.current.onTextInput += Typed;
            Application.focusChanged += Focus;
        }

        /// The sheet the page is painted on: it also knows the clipboard and the player's Downloads.
        internal MenuSheet Page => sheet;

        /// Something of the page is on the screen: then this shows the display too, and `HudUnity.Show` must not be called.
        public bool Open => PageWindow.Painted;

        static void Typed(char c) { if (!char.IsControl(c)) PageWindow.Type(c.ToString()); }
        static void Focus(bool here) { if (!here) PageWindow.Away(); }

        /// Tells the page how large the picture is. Gives the dots of the screen for each unit a browser counts in.
        public float Fit()
        {
            var dots = Game.Size.x == Screen.width && Screen.dpi > 150 ? Mathf.Round(Screen.dpi / 96f * 4) / 4 : 1;
            PageWindow.Size(Game.Size.x / dots, Game.Size.y / dots, dots);
            return sheet.Size = dots;
        }

        /// The page's alarms, the mouse and the keys, before the game has its turn.
        public void Input()
        {
            var dots = Fit();
            Clock.Ring(Now() * 1000);
            if (sheet.Picked() is { } text) Doc.Picked(text);
            if (Mouse.current is { } m)
            {
                var (at, by) = (m.position.ReadValue(), m.delta.ReadValue());
                PageWindow.Move(at.x / dots, (Game.Size.y - at.y) / dots, by.x / dots, -by.y / dots);
                Button(0, m.leftButton);
                Button(1, m.middleButton);
                Button(2, m.rightButton);
                var turn = m.scroll.ReadValue().y;
                if (turn != 0) PageWindow.Wheel(-Mathf.Clamp(turn, -1, 1) * 100);
            }
            if (Keyboard.current is not { } k) return;
            var (shift, ctrl) = (k.shiftKey.isPressed, k.ctrlKey.isPressed || k.leftCommandKey.isPressed || k.rightCommandKey.isPressed);
            foreach (var key in k.allKeys)
            {
                if (key == null) continue;
                var code = key.keyCode;
                if (key.wasReleasedThisFrame) PageWindow.Key(MenusUnity.Name(code), false, shift, ctrl);
                var repeat = false;
                if (key.wasPressedThisFrame) (held, again) = (code, Time.unscaledTime + 0.5f);
                else if (held != code || !key.isPressed || Time.unscaledTime < again) continue;
                else (again, repeat) = (Time.unscaledTime + 0.04f, true);
                PageWindow.Key(MenusUnity.Name(code), true, shift, ctrl, repeat);
            }
        }
        static void Button(int n, UnityEngine.InputSystem.Controls.ButtonControl b)
        {
            if (b.wasPressedThisFrame) PageWindow.Button(n, true);
            if (b.wasReleasedThisFrame) PageWindow.Button(n, false);
        }

        /// The page on the screen, after the game had its turn. `wait`: for a film, where every picture has to have its own page.
        public void Show(bool wait = false)
        {
            // The game holds the mouse while you play, and lets go of it for a menu.
            var hold = PageWindow.Held();
            if (hold != locked)
            {
                locked = hold;
                Cursor.lockState = hold ? CursorLockMode.Locked : CursorLockMode.None;
                Cursor.visible = !hold;
            }
            PageWindow.Paint(Now(), Below);
            Front.Film.TellAll();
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
            (Doc.Host, Painting.Host) = (null, null);
            Shader.SetGlobalVector(Box, Vector4.zero);
            Shader.SetGlobalTexture(Sheet, Texture2D.blackTexture);
            films.Dispose();
            sheet.Dispose();
            if (picture != null) UnityEngine.Object.Destroy(picture);
        }
    }
}
