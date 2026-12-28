using UnityEngine;
using UnityEngine.Experimental.Rendering;
using UnityEngine.Rendering;

namespace PaidLeave
{
    /// Hands the finished picture, with the display on it and without the menus, to the films (Tapes.cs). It is asked for behind
    /// the game's back: the graphics card sends it a few pictures later and nobody waits.
    public static class Eye
    {
        public static Tapes Tapes;
        static RTHandle small;

        static readonly int Sheet = Shader.PropertyToID("_HudSheet"), Box = Shader.PropertyToID("_HudBox");
        static RTHandle clean;
        static Texture2D nothing;

        /// Called while the lens is drawn: `to` is what goes to the screen, made of `seen` with the first pass of `lens`.
        public static void Look(CommandBuffer cmd, RTHandle to, RTHandle seen, Material lens)
        {
            if (Tapes == null) return;
            if (Tapes.Wants() is { } wants) Send(cmd, to, dots => Tapes.Seen(wants, dots));
            if (Tapes.Ask() is not { } owed) return;
            // A clip gets a display of its own, and the menu that is on the screen now is not in it: the lens once more without.
            var d = to.rt.descriptor;
            if (clean == null || clean.rt.width != d.width || clean.rt.height != d.height)
            {
                clean?.Release();
                clean = RTHandles.Alloc(d.width, d.height, d.graphicsFormat, name: "Clip picture");
            }
            if (nothing == null) { nothing = new Texture2D(1, 1, TextureFormat.RGBA32, false, true); nothing.SetPixel(0, 0, Color.clear); nothing.Apply(); }
            var (sheet, box) = (Shader.GetGlobalTexture(Sheet), Shader.GetGlobalVector(Box));
            var size = Mathf.Min(d.width / 1280f, d.height / 720f);
            cmd.SetGlobalTexture(Sheet, nothing);
            // Where the page would be: a blurred face is found by it.
            cmd.SetGlobalVector(Box, new Vector4(1280 * size / d.width, 720 * size / d.height, 0, 0));
            Blitter.BlitCameraTexture(cmd, seen, clean, RenderBufferLoadAction.DontCare, RenderBufferStoreAction.Store, lens, 0);
            if (sheet != null) cmd.SetGlobalTexture(Sheet, sheet);
            cmd.SetGlobalVector(Box, box);
            Send(cmd, clean, dots => Tapes.Give(owed, dots));
        }

        static void Send(CommandBuffer cmd, RTHandle from, System.Action<byte[]> to)
        {
            small ??= RTHandles.Alloc(Tapes.Wide, Tapes.High, GraphicsFormat.B8G8R8A8_SRGB, name: "Film picture");
            // On a screen of another shape the display is 16 to 9 in the middle, and that is what is filmed.
            var s = from.rt;
            var size = Mathf.Min(s.width / 16f, s.height / 9f);
            var part = new Vector2(16 * size / s.width, 9 * size / s.height);
            // The graphics card hands it over from the bottom, and a film counts from the top.
            cmd.SetRenderTarget(small);
            Blitter.BlitTexture(cmd, from, new Vector4(part.x, -part.y, (1 - part.x) / 2, (1 + part.y) / 2), 0, true);
            cmd.RequestAsyncReadback(small.rt, 0, GraphicsFormat.B8G8R8A8_SRGB, r =>
            {
                if (r.hasError || Tapes == null) return;
                var dots = Tapes.Sheet();
                r.GetData<byte>().CopyTo(dots);
                to(dots);
            });
        }
        public static void Shut() { AsyncGPUReadback.WaitAllRequests(); Tapes?.Dispose(); Tapes = null; small?.Release(); clean?.Release(); small = clean = null; }
    }
}
