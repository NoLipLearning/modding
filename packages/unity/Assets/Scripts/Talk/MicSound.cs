using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Talk
{
    /// The computer's microphone, as the game has it (`IMic` in Mic/Listener.cs, whose file needs the script engine).
    public interface IMicrophone
    {
        /// `asking`, `on`, `none` (there is no microphone) or `denied` (the player or the computer said no).
        string State { get; }
        int Rate { get; }
        void Open();
        void Close();
        /// What came in since the last time, at most as much as fits: how many samples.
        int Read(float[] to);
    }

    /// One microphone for everybody in the game who listens (the sound half of packages/unity/bridge/mic.ts).
    public sealed class MicSound : IMicSource
    {
        /// The pieces a browser's worklet gets: the level meter falls by so much per piece, so their size shows.
        public const int Block = 128;

        sealed class Stream : IMicStream
        {
            readonly MicSound from;
            float[] kept;
            int n;
            public Stream(MicSound from) => (this.from, kept, Rate) = (from, new float[from.block], from.mic.Rate);

            public double Rate { get; }
            public bool Live { get; private set; } = true;
            public event Action<float[]> Heard;

            public void Take(float[] pcm, int count)
            {
                if (Heard == null) return;
                for (var i = 0; i < count; i++)
                {
                    kept[n++] = pcm[i];
                    if (n < kept.Length) continue;
                    var full = kept;
                    (kept, n) = (new float[full.Length], 0);
                    Heard?.Invoke(full);
                }
            }

            public void Stop()
            {
                if (!Live) return;
                Live = false;
                from.open.Remove(this);
                // The light beside the camera goes off when nobody listens any more.
                if (from.open.Count == 0 && from.asking.Count == 0) from.mic.Close();
            }
        }

        readonly IMicrophone mic;
        readonly int block;
        readonly float[] some = new float[8192];
        readonly List<Stream> open = new List<Stream>();
        readonly List<(Action<IMicStream> yes, Action<string> no)> asking = new List<(Action<IMicStream>, Action<string>)>();

        /// `mic`: null when there can't be one here.
        public MicSound(IMicrophone mic, int block = Block) => (this.mic, this.block) = (mic, block);

        public bool Here => mic != null;

        public void Ask(Action<IMicStream> yes, Action<string> no)
        {
            asking.Add((yes, no));
            if (open.Count == 0) mic.Open();
        }

        /// At the start of a picture: what the microphone has to tell.
        public void Pump()
        {
            if (mic == null) return;
            var answers = new List<Action>();
            if (asking.Count > 0 && mic.State != "asking")
            {
                var state = mic.State;
                foreach (var (yes, no) in asking)
                {
                    if (state == "on")
                    {
                        var s = new Stream(this);
                        open.Add(s);
                        answers.Add(() => yes(s));
                    }
                    else answers.Add(() => no(state == "none" ? "NotFoundError" : "NotAllowedError"));
                }
                asking.Clear();
            }
            if (open.Count > 0)
                for (var n = some.Length; n == some.Length;)
                {
                    n = mic.Read(some);
                    if (n <= 0) continue;
                    foreach (var s in open.ToList()) if (s.Live) s.Take(some, n);
                }
            // Only now: what came in before the answer is nobody's.
            foreach (var a in answers) a();
        }
    }
}
