namespace PaidLeave.Replay
{
    /// Watching while out (client/src/watch.ts): once your officer is out for the call, the bodycam switches to a
    /// partner's, and a click moves on to the next one.
    public static class Watch
    {
        /// Officer `i`'s frame (the host is `f.officer`, the rest are `f.others` in order).
        public static Officer FrameOf(Frame f, int i) => i == 0 ? f.officer : f.others != null && i > 0 && i <= f.others.Count ? f.others[i - 1] : null;

        /// You are out (not just down, waiting for a revive): the call goes on without you.
        public static bool IsOut(Officer own) => !own.alive && own.lying != true;

        /// The partner to watch: `current` while they are still up, else the next one up after it, going round (`step` 1
        /// moves on by one). -1 when nobody else is up.
        public static int Target(Frame f, int me, int current, int step = 0)
        {
            var n = 1 + (f.others?.Count ?? 0);
            bool Up(int i) => i != me && FrameOf(f, i)?.alive == true;
            if (step == 0 && current >= 0 && Up(current)) return current;
            var from = current >= 0 ? current : me;
            for (var k = 1; k <= n; k++) if (Up((from + k) % n)) return (from + k) % n;
            return -1;
        }

        /// Where a partner's bodycam sits: chest height on them, facing where they face.
        public static V3 PartnerEye(Officer o) => new V3(o.pos.x, o.pos.y + (o.seated == true ? 1.12 : o.crouch ? 0.92 : 1.35), o.pos.z);
    }
}
