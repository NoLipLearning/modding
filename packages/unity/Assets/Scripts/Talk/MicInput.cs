using System;
using PaidLeave.Front;

namespace PaidLeave.Talk
{
    /// The microphone for the lobby's own test ("say something"), as `net/voiceTest.ts` opens one with an analyser behind it.
    public sealed class MicInput : IMicInput
    {
        readonly IMicSource source;
        public MicInput(IMicSource source) => this.source = source;

        public void Open(Action<Front.IMicStream> yes, Action no)
        {
            if (!source.Here) { no(); return; }
            source.Ask(m => yes(new Listening(m)), _ => no());
        }

        sealed class Listening : Front.IMicStream
        {
            /// The last moment, the oldest first from `at`: as much as the largest analyser takes.
            readonly float[] ring = new float[32768];
            readonly IMicStream from;
            int at;
            public Listening(IMicStream from)
            {
                this.from = from;
                from.Heard += Hear;
            }
            void Hear(float[] pcm)
            {
                foreach (var v in pcm)
                {
                    ring[at] = v;
                    at = (at + 1) % ring.Length;
                }
            }
            /// `getByteTimeDomainData`: 128 (1 + v), cut to a byte.
            public void Last(byte[] to)
            {
                for (var i = 0; i < to.Length; i++)
                {
                    var v = ring[(at - to.Length + i + ring.Length) % ring.Length];
                    to[i] = (byte)Math.Max(0, Math.Min(255, 128 * (1 + v)));
                }
            }
            public void Close()
            {
                from.Heard -= Hear;
                from.Stop();
            }
        }
    }

    /// The one in the settings (ui/micUi.ts), on a `Capture` of its own.
    public sealed class MicTest : IMicCapture
    {
        readonly Capture of;
        MicTest(Capture of) => this.of = of;
        public void Open(Action<bool> then) => of.Open(then);
        public string State => of.State;
        public double Level => of.Level;
        public void Begin() => of.Begin();
        public void Decay(double dt) => of.Decay(dt);
        public void Close() => of.Close();

        /// `voices`: whose voice the replay plays, and what "Delete my voice" empties.
        public static MicUi.Hooks Hooks(IMicSource source, VoiceStore voices) => new MicUi.Hooks
        {
            CreateCapture = () => new MicTest(new Capture(source)),
            ReplayVoice = () => voices.ReplayVoice,
            SetReplayVoice = v => voices.ReplayVoice = v,
            DeleteAll = voices.DeleteAll,
        };
    }
}
