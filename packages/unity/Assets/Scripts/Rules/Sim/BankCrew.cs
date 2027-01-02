namespace PaidLeave.Sim
{
    public static class BankCrew
    {
        /// The two robbers work as a team. Off until the rest of the bank is built and Eric has said yes: `--new-bank`.
        public static bool On;
        static bool Ready(Driver d) => BankChoice.Fighting(d.state, d.gunOut, d.hp, d.ragdoll != null);

        // AsSuspect swaps the lead and first extra for the second shooter's turn.
        internal static bool Active(World w) => On && w.incident.id == "bank-heist" &&
            (w.si == 0 || w.si == 1) && w.extras.Count > 0 && Ready(w.driver) && Ready(w.extras[0]);

        internal static int Contact(World w, out Vec3 approach)
        {
            approach = null;
            var front = Points.PointAt(w, "doorSpot");
            var rear = Points.PointAt(w, "storeExit");
            if (front == null || rear == null) return -1;
            var a = Raycast.Above(w, w.driver.pos, SkeletonRules.CHEST_Y);
            var b = Raycast.Above(w, w.extras[0].pos, SkeletonRules.CHEST_Y);
            int f = -1, r = -1;
            double nearF = double.PositiveInfinity, nearR = double.PositiveInfinity;
            for (int i = 0; i < w.officers.Count; i++)
            {
                var o = w.officers[i];
                if (!o.alive || o.away == true) continue;
                var eye = Player.EyeOf(o);
                if (!Raycast.LineOfSight(w, a, eye) && !Raycast.LineOfSight(w, b, eye)) continue;
                var gap = SharedMath.Dist2d(o.pos, w.driver.pos);
                if (BankChoice.Front(SharedMath.Dist2d(o.pos, front), SharedMath.Dist2d(o.pos, rear)))
                {
                    if (gap < nearF) { nearF = gap; f = i; }
                }
                else if (gap < nearR) { nearR = gap; r = i; }
            }
            var pick = BankChoice.Select(w.si == 0, f, r);
            if (pick >= 0) approach = pick == f ? front : rear;
            return pick;
        }
    }
}
