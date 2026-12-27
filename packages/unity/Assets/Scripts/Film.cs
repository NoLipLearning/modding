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

        public void Into(string to)
        {
            Directory.CreateDirectory(folder = to);
            Time.captureFramerate = Rate;
            wav = File.Create(Path.Combine(to, "sound.wav"));
            wav.Write(new byte[44], 0, 44);
            AudioRenderer.Start();
            on = true;
            StartCoroutine(Shoot());
        }

        IEnumerator Shoot()
        {
            var end = new WaitForEndOfFrame();
            while (on)
            {
                yield return end;
                if (!on) break;
                var shot = ScreenCapture.CaptureScreenshotAsTexture();
                File.WriteAllBytes(Path.Combine(folder, $"f{n++:00000}.jpg"), shot.EncodeToJPG(92));
                Destroy(shot);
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
