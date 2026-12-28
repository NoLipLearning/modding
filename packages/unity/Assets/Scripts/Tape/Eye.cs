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

        /// Called while the lens is drawn: `from` is what goes to the screen.
        public static void Look(CommandBuffer cmd, RTHandle from)
        {
            if (Tapes?.Wants() is not { } wants) return;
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
                var to = Tapes.Sheet();
                r.GetData<byte>().CopyTo(to);
                Tapes.Seen(wants, to);
            });
        }
        public static void Shut() { AsyncGPUReadback.WaitAllRequests(); Tapes?.Dispose(); Tapes = null; small?.Release(); small = null; }
    }
}
