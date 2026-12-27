using System;
using System.Collections;
using System.IO;
using Unity.Collections;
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

        Camera eye, sheet;
        RenderTexture view, words;
        /// Just these pictures, for a quick look (no sound).
        public int[] only = Array.Empty<int>();

        /// No window: the picture goes on a sheet in memory, and the words over it.
        public void Into(string to, Camera camera, Hud hud)
        {
            Directory.CreateDirectory(folder = to);
            Time.captureFramerate = Rate;
            wav = File.Create(Path.Combine(to, "sound.wav"));
            wav.Write(new byte[44], 0, 44);
            AudioRenderer.Start();
            eye = camera;
            view = new RenderTexture(1280, 720, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB);
            words = new RenderTexture(1280, 720, 24, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB);
            eye.targetTexture = view;
            eye.cullingMask &= ~(1 << 5);
            sheet = new GameObject("Words").AddComponent<Camera>();
            sheet.transform.position = new(0, -500, 0);
            sheet.clearFlags = CameraClearFlags.SolidColor;
            sheet.backgroundColor = Color.clear;
            sheet.cullingMask = 1 << 5;
            sheet.targetTexture = words;
            sheet.depth = 1;
            eye.enabled = sheet.enabled = false;
            hud.On(sheet);
            on = true;
            StartCoroutine(Shoot());
        }

        IEnumerator Shoot()
        {
            yield return null;
            var a = new Texture2D(1280, 720, TextureFormat.RGBA32, false);
            var b = new Texture2D(1280, 720, TextureFormat.RGBA32, false);
            while (on)
            {
                yield return null;
                if (!on) break;
                if (only.Length > 0 && Array.IndexOf(only, n) < 0) { n++; continue; }
                // Without a window nothing is drawn unless it is asked for.
                Canvas.ForceUpdateCanvases();
                eye.Render();
                Shader.SetGlobalFloat("_Plain", 1);
                sheet.Render();
                Shader.SetGlobalFloat("_Plain", 0);
                void Get(RenderTexture from, Texture2D to) { RenderTexture.active = from; to.ReadPixels(new Rect(0, 0, 1280, 720), 0, 0); RenderTexture.active = null; }
                Get(view, a);
                Get(words, b);
                var p = a.GetPixelData<Color32>(0);
                var w = b.GetPixelData<Color32>(0);
                for (var i = 0; i < p.Length; i++)
                {
                    var c = w[i];
                    if (c.a == 0) continue;
                    var o = p[i];
                    byte Mix(byte under, byte top) => (byte)Mathf.Min(255, under * (255 - c.a) / 255 + top);
                    p[i] = new Color32(Mix(o.r, c.r), Mix(o.g, c.g), Mix(o.b, c.b), 255);
                }
                File.WriteAllBytes(Path.Combine(folder, $"f{n++:00000}.jpg"), a.EncodeToJPG(92));
                var wide = AudioSettings.speakerMode == AudioSpeakerMode.Mono ? 1 : 2;
                using var heard = new NativeArray<float>(AudioRenderer.GetSampleCountForCaptureFrame() * wide, Allocator.Temp);
                if (!AudioRenderer.Render(heard)) continue;
                var raw = new byte[heard.Length * 2];
                for (var i = 0; i < heard.Length; i++)
                    BitConverter.TryWriteBytes(raw.AsSpan(i * 2), (short)(Mathf.Clamp(heard[i], -1, 1) * 32767));
                wav.Write(raw, 0, raw.Length);
            }
        }

        public void Stop()
        {
            if (!on) return;
            on = false;
            AudioRenderer.Stop();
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
