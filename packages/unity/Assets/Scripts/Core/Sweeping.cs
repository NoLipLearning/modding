using System;

namespace PaidLeave.Core
{
    /// When to look for memory nobody has any more, and for how long in one picture. Left to itself, Unity does that in the middle of whatever
    /// asks for memory: with a gigabyte to look through, every part of the riot's pictures then took three to five times as long, for most of the
    /// time. So it is told to leave that alone, and a little is done at the end of each picture (SweepUnity.cs). Knows nothing of Unity.
    public sealed class Sweeping
    {
        const long MB = 1 << 20;
        /// New memory (bytes) after which a round begins, and after which everything stops for one: it must never run out.
        readonly long room, most;
        /// What was in use after the last round.
        long low = -1;
        public bool Running { get; private set; }
        public int Rounds { get; private set; }
        public int Stops { get; private set; }

        /// `ram`: what the computer has, in MB.
        public Sweeping(int ram) => (room, most) = (Math.Clamp(ram / 40, 64, 192) * MB, Math.Clamp(ram / 8, 384, 1536) * MB);

        /// How many thousandths of a second this picture gives to it: 0 none, below 0: stop everything and do all of it.
        public double Share(long used)
        {
            // Somebody else had it swept, or it is the first time.
            if (low < 0 || used < low) low = used;
            var grown = used - low;
            if (grown > most) { Stops++; return -1; }
            if (!Running && grown < room) return 0;
            Running = true;
            // It must be done sooner than the next round is due: the more there is, the longer.
            return Math.Min(12, 3 + Math.Max(0, grown - room) / MB / 48d);
        }
        /// A round is done.
        public void Done(long used) { Rounds++; (low, Running) = (used, false); }
    }
}
