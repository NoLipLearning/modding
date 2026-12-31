using System;
using System.Collections.Generic;

namespace PaidLeave.Talk
{
    /// What was said: one channel.
    public sealed class Clip
    {
        public float[] samples;
        public double rate, seconds;
    }

    /// A microphone that is open.
    public interface IMicStream
    {
        double Rate { get; }
        /// Until `Stop`.
        bool Live { get; }
        /// What it hears, a small piece at a time. Each piece is the listener's to keep.
        event Action<float[]> Heard;
        void Stop();
    }

    /// Where the microphone is asked for (`navigator.mediaDevices`; MicSound.cs).
    public interface IMicSource
    {
        /// False when nothing here can have a microphone.
        bool Here { get; }
        /// One of the two is called, once: later, when the player still has to answer. `no` gets the name a browser has for
        /// it: `NotFoundError` when there is no microphone, `NotAllowedError` when the player or the computer said no.
        void Ask(Action<IMicStream> yes, Action<string> no);
    }

    /// Records what the player says while the mic key is held (mic/capture.ts), kept at 16 kHz mono, up to 8 seconds.
    /// It stays in memory only.
    public sealed class Capture
    {
        public const double MaxSeconds = 8, Rate = 16000;

        /// Average neighbouring samples down to 16 kHz.
        public static float[] Downsample(IReadOnlyList<float[]> chunks, double fromRate)
        {
            var n = 0;
            foreach (var c in chunks) n += c.Length;
            var flat = new float[n];
            var o = 0;
            foreach (var c in chunks)
            {
                c.CopyTo(flat, o);
                o += c.Length;
            }
            if (fromRate <= Rate) return flat;
            var ratio = fromRate / Rate;
            var to = new float[(int)Math.Floor(flat.Length / ratio)];
            for (var i = 0; i < to.Length; i++)
            {
                var a = (int)Math.Floor(i * ratio);
                var b = Math.Min(flat.Length, (int)Math.Floor((i + 1) * ratio));
                double s = 0;
                for (var k = a; k < b; k++) s += flat[k];
                to[i] = (float)(s / Math.Max(1, b - a));
            }
            return to;
        }

        public static double Rms(float[] a)
        {
            if (a.Length == 0) return 0;
            double s = 0;
            foreach (double v in a) s += v * v;
            return Math.Sqrt(s / a.Length);
        }

        readonly IMicSource source;
        readonly Action<IMicStream, Func<bool>> toClip;
        IMicStream stream;
        List<float[]> chunks = new List<float[]>();
        double frames, level;

        /// `toClip`: puts the microphone into the bug clip too, while the second one says so (`addMicToClip` in audio/sfx.ts).
        /// What you say with the talk key held is part of the game.
        public Capture(IMicSource source, Action<IMicStream, Func<bool>> toClip = null) => (this.source, this.toClip) = (source, toClip);

        void OnChunk(float[] c)
        {
            level = Math.Max(Rms(c) * 3, level * 0.85);
            if (!Holding || stream == null) return;
            if (frames / stream.Rate >= MaxSeconds) return;
            chunks.Add(c);
            frames += c.Length;
        }

        /// `done` hears whether the microphone is open: at once, or when the player has answered.
        public void Open(Action<bool> done = null)
        {
            if (State != "idle") { done?.Invoke(State == "ready"); return; }
            if (!source.Here)
            {
                State = "none";
                done?.Invoke(false);
                return;
            }
            State = "opening";
            source.Ask(s =>
            {
                stream = s;
                toClip?.Invoke(s, () => Holding);
                s.Heard += OnChunk;
                State = "ready";
                done?.Invoke(true);
            }, name =>
            {
                State = name == "NotFoundError" || name == "OverconstrainedError" ? "none" : "denied";
                done?.Invoke(false);
            });
        }

        /// `idle` (never asked), `opening`, `ready`, `denied` (said no) or `none` (no microphone).
        public string State { get; private set; } = "idle";
        /// 0..1 loudness of the last moments, for the level meter.
        public double Level => Math.Min(1, level);
        public bool Holding { get; private set; }

        public void Begin()
        {
            chunks = new List<float[]>();
            frames = 0;
            Holding = true;
        }

        /// Stops recording and returns what was said (null if nothing was captured).
        public Clip End()
        {
            Holding = false;
            if (stream == null || chunks.Count == 0) return null;
            var samples = Downsample(chunks, stream.Rate);
            chunks = new List<float[]>();
            return new Clip { samples = samples, rate = Rate, seconds = samples.Length / Rate };
        }

        public void Decay(double dt) => level *= Math.Max(0, 1 - dt * 4);

        public void Close()
        {
            if (stream != null) stream.Heard -= OnChunk;
            stream?.Stop();
            stream = null;
            State = "idle";
            // Or the next test starts with what is left of a loud voice, and hears one in silence.
            level = 0;
        }
    }
}
