using System;
using System.Collections;
using System.IO;
using UnityEngine;

namespace PaidLeave
{
    /// Films the game frame by frame, however slow the computer is: numbered pictures and one sound file.
    public sealed class Film : MonoBehaviour
    {
        const int Rate = 30;
        string folder;
        int n;
        FileStream wav;
        bool on;

        Camera eye;
        SoundUnity sound;
        RenderTexture view, flat;
        /// Just these pictures, for a quick look (no sound).
        public int[] only = Array.Empty<int>();
        /// Or one picture when somebody asks for it, by this name.
        public bool asked;
        public string take;

        /// No window: the picture goes on a sheet in memory. The display is already in it (Lens.shader).
        public void Into(string to, Camera camera, SoundUnity heard)
        {
            Directory.CreateDirectory(folder = to);
            Time.captureFramerate = Rate;
            wav = File.Create(Path.Combine(to, "sound.wav"));
            wav.Write(new byte[44], 0, 44);
            (eye, sound, on) = (camera, heard, true);
            // As fine as the screen's own: in a plain picture nothing could be brighter than white, and no lamp would glow.
            view = new RenderTexture(1280, 720, 24, RenderTextureFormat.ARGBHalf, RenderTextureReadWrite.Linear);
            flat = new RenderTexture(1280, 720, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB);
            eye.targetTexture = view;
            eye.enabled = false;
            StartCoroutine(Shoot());
        }

        IEnumerator Shoot()
        {
            var a = new Texture2D(1280, 720, TextureFormat.RGBA32, false);
            while (on)
            {
                yield return null;
                if (!on) break;
                if (asked && take == null) { if (Eye.Tapes?.Going == true) eye.Render(); n++; continue; }
                if (only.Length > 0 && Array.IndexOf(only, n) < 0) { n++; continue; }
                // Without a window nothing is drawn unless it is asked for.
                eye.Render();
                Graphics.Blit(view, flat);
                RenderTexture.active = flat;
                a.ReadPixels(new Rect(0, 0, 1280, 720), 0, 0);
                RenderTexture.active = null;
                File.WriteAllBytes(Path.Combine(folder, (take ?? $"f{n:00000}") + ".jpg"), a.EncodeToJPG(92));
                n++;
                take = null;
                if (asked) continue;
                if (only.Length > 0) continue;
                var some = sound.Film(1.0 / Rate);
                var raw = new byte[some.Length * 2];
                for (var i = 0; i < some.Length; i++)
                    BitConverter.TryWriteBytes(raw.AsSpan(i * 2), (short)(Mathf.Clamp(some[i], -1, 1) * 32767));
                wav.Write(raw, 0, raw.Length);
            }
        }

        public void Stop()
        {
            if (!on) return;
            on = false;
            var size = (int)wav.Length - 44;
            var rate = AudioSettings.outputSampleRate;
            wav.Position = 0;
            using var w = new BinaryWriter(wav);
            w.Write("RIFF".ToCharArray()); w.Write(size + 36); w.Write("WAVEfmt ".ToCharArray());
            w.Write(16); w.Write((short)1); w.Write((short)2); w.Write(rate); w.Write(rate * 4); w.Write((short)4); w.Write((short)16);
            w.Write("data".ToCharArray()); w.Write(size);
        }
    }
}
