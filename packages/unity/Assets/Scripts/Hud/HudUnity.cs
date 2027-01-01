using System;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace PaidLeave
{
    /// Puts today's on-screen display on Unity's screen: the only file of the display that knows Unity.
    /// Make one after `play.js` has been loaded, call `Show` once a picture after the stage has drawn, and mix it in
    /// last with `OverPicture` (Assets/Shaders/Hud.hlsl).
    public sealed class HudUnity : IDisposable
    {
        static readonly int Sheet = Shader.PropertyToID("_HudSheet"), Box = Shader.PropertyToID("_HudBox");
        readonly HudSheet sheet = new(1);
        Texture2D picture;

        /// For the game without a script engine (Core/AppUnity.cs).
        public HudUnity()
        {
            foreach (var f in JArray.Parse(Resources.Load<TextAsset>("hud/fonts").text))
                Letters.Add((string)f["name"], (int)f["weight"], Resources.Load<TextAsset>("hud/" + (string)f["file"]).bytes);
        }
        /// The display while the page is C# and no script draws it: whoever draws it gives it to `Take` of this.
        public DisplayUnder UnderPage() => new DisplayUnder(sheet);

        public HudUnity(V8ScriptEngine js) : this()
        {
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("hud", sheet);
        }

        /// A call's display drawn in C# (`--native-hud`), onto the same sheet, or under the page. The script finds it as `hosts.display`.
        public void Native(V8ScriptEngine js, MenuSheet menus)
        {
            Front.Pen.Wide = sheet.Wide;
            Front.Pen.Forget();
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("display", new Front.PlayDisplay(sheet.Take, menus.Below));
        }

        /// While the page is C# (`--native-menus`): whatever draws the display does it by way of `DisplayUnder`, which knows when it goes
        /// under the page. `native`: C# draws it (`--native-hud`).
        public DisplayUnder UnderPage(V8ScriptEngine js, bool native)
        {
            var under = new DisplayUnder(sheet);
            var hosts = (ScriptObject)js.Global.GetProperty("hosts");
            hosts.SetProperty("hud", under);
            // The page takes it from `Below` by itself, so nothing is hung under it here.
            if (native) hosts.SetProperty("display", new Front.PlayDisplay(under.Take, (id, orders, words, size) => { }));
            return under;
        }

        /// `wait`: for a film, where every picture has to have its own display. A game shows it one picture late.
        public void Show(bool wait = false)
        {
            // The layout is 16 to 9. On another shape of screen it sits in the middle, as large as it goes.
            var size = Mathf.Max(0.25f, Mathf.Min(Game.Size.x / 1280f, Game.Size.y / 720f));
            sheet.Size = size;
            Shader.SetGlobalVector(Box, new Vector4(1280 * size / Game.Size.x, 720 * size / Game.Size.y, 0, 0));
            if (sheet.Turn(wait) is not { } p) return;
            if (picture == null || picture.width != p.Wide || picture.height != p.High)
            {
                if (picture != null) UnityEngine.Object.Destroy(picture);
                // Its colours are mixed as they stand, the way a browser does, so Unity must not turn them into light.
                picture = new Texture2D(p.Wide, p.High, TextureFormat.RGBA32, false, true) { wrapMode = TextureWrapMode.Clamp };
                Shader.SetGlobalTexture(Sheet, picture);
            }
            picture.LoadRawTextureData(p.Dots, p.Wide * p.High * 4);
            picture.Apply(false);
        }

        public void Dispose()
        {
            Shader.SetGlobalVector(Box, Vector4.zero);
            // Nothing may still point at the picture that goes.
            Shader.SetGlobalTexture(Sheet, Texture2D.blackTexture);
            sheet.Dispose();
            if (picture != null) UnityEngine.Object.Destroy(picture);
        }
    }
}
