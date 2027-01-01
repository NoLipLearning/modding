using System;

namespace PaidLeave
{
    /// What comes in from somewhere else while the game runs, a friend's voice: one side writes, the mixer reads.
    public sealed class Wire
    {
        readonly float[] ring = new float[1 << 15];
        int from, count;
        bool flowing;
        /// How much waits before it starts, so that one late block isn't heard as a click; and the most that may wait.
        readonly int ready, most;
        float loudest;
        /// How often the voice stopped for want of more: a hole in it.
        public int Holes { get; private set; }
        /// The loudest since the last time somebody asked: tells without ears that a voice is there.
        public float Loudest() { lock (ring) { var l = loudest; loudest = 0; return l; } }

        public Wire(double rate) => (ready, most) = ((int)(rate * 0.03), (int)(rate * 0.15));

        /// `wide` channels in turn, of which the middle is kept.
        public void Write(float[] all, int wide)
        {
            lock (ring)
            {
                for (var i = 0; i + wide <= all.Length; i += wide)
                {
                    float sum = 0;
                    for (var c = 0; c < wide; c++) sum += all[i + c];
                    ring[(from + count++) & (ring.Length - 1)] = sum /= wide;
                    if (Math.Abs(sum) > loudest) loudest = Math.Abs(sum);
                    if (count == ring.Length) Skip(1);
                }
                // Whoever talks is heard now, not a second later: what piled up goes.
                if (count > most) Skip(count - ready);
            }
        }
        void Skip(int n) => (from, count) = ((from + n) & (ring.Length - 1), count - n);

        public bool Read(float[] to)
        {
            lock (ring)
            {
                if (count < (flowing ? to.Length : Math.Max(ready, to.Length))) { if (flowing) Holes++; flowing = false; return false; }
                flowing = true;
                for (var i = 0; i < to.Length; i++) to[i] = ring[(from + i) & (ring.Length - 1)];
                Skip(to.Length);
                return true;
            }
        }
    }

    /// Where the films listen in: it leads nowhere else.
    public sealed class Tap : Part
    {
        public Tap(Mixer mixer) : base(mixer) { }
        static readonly float[] nothing = new float[N];
        protected override void Turn()
        {
            if (Mixer.Taped is { } to) to(InSilent ? nothing : InL, InSilent ? nothing : InWide == 2 ? InR : InL);
        }
        // The recorder may want it again.
        protected override bool Finished => false;
    }

    /// The end of a wire in the mix. Not called Line: everything in a `PaidLeave.…` namespace would then see this one before the drawing's own
    /// `Three.Line`, and `o is Line` is silently never true (a taser's wires were drawn as triangles).
    public sealed class WireEnd : Part
    {
        public Wire Wire;
        public WireEnd(Mixer mixer) : base(mixer) { }
        protected override void Turn() => Silent = Wire == null || !Wire.Read(L);
    }
}
