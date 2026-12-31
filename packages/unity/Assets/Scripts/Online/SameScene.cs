namespace PaidLeave.Online
{
    public static class SameScene
    {
        /// Whether two copies are of the same call (or both the town between calls): a resync, not a move to somewhere else.
        public static bool Same(IWorld a, IWorld b) => a != null && a.Patrol == b.Patrol && a.IncidentId == b.IncidentId && a.Seed == b.Seed;

        /// How many of a world's events are already in the past for somebody who has just come to it. A co-op call under way is
        /// joined where it is: every old shot and line at once would be a wall of noise.
        public static int EventsPast(IWorld w, bool coop) => coop && w.T > 2 ? w.EventCount : 0;
    }
}
