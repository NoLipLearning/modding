// Was render/holds.ts.
using System;
using System.Collections.Generic;
using PaidLeave.Three;
using TypesFrame = PaidLeave.Sim.TypesFrame;

namespace PaidLeave.People
{
    /// `down`: how far he bends to it, 0 to 1.
    public struct Hold
    {
        public double x, z, yaw, w, down;
    }

    /// Hands that have hold of somebody, worked out by something other than the drawing itself. For the eye only: the rules
    /// still say how far the cuffing is and how it ends. With nothing set, everything is drawn as ever.
    /// A camera is the thing it is drawn from; a hand pose is whatever draws the officer's hands.
    public static class Holds
    {
        public const int WALKER_ID = 1000;

        /// Somebody has just been posed: `id` is a suspect's number, or a passer-by's plus `WALKER_ID`.
        public static Action<int, IPosed, TypesFrame, bool, bool> body;
        /// The same for a bystander, by the call's own name for him.
        public static Action<string, IPosed, TypesFrame, bool> bystander;
        /// Officer `oi`'s own camera: down and in to where the hands work.
        public static Action<int, Object3D, TypesFrame> lens;
        /// His own two hands, or null: as before.
        public static Func<int, Object3D, IReadOnlyList<object>> hands;
        /// His own hands on somebody he is hauling out of a fight, or null.
        public static Func<int, Object3D, IReadOnlyList<object>> haul;
        /// Where officer `oi` stands meanwhile, seen by the others, and how much (0 to 1) of it is this.
        public static Func<int, TypesFrame, Hold?> at;
        /// He has just been posed: his arms.
        public static Action<int, IPosed> mate;
        /// Somebody has hold of officer `oi`'s gun: where it goes in his hands (`o` as in Tug.cs), or null.
        public static Func<int, TypesFrame, float[]> pull;
        /// The front of that gun as it is drawn now, the muzzle along -z: the other one's hands close on it.
        public static Action<Matrix4> grabbed;
        /// The same for officer `oi` as the others see him, once he is posed. `armed`: does he still have it?
        public static Action<int, IPosed, TypesFrame, bool> hauled;

        // What the drawing calls. With nothing set, nothing happens.
        public static void Body(int id, IPosed who, TypesFrame f, bool free, bool cuffed) => body?.Invoke(id, who, f, free, cuffed);
        public static void Bystander(string id, IPosed who, TypesFrame f, bool free) => bystander?.Invoke(id, who, f, free);
        public static Hold? At(int officer, TypesFrame f) => at?.Invoke(officer, f);
        public static void Mate(int officer, IPosed who) => mate?.Invoke(officer, who);
        public static void Hauled(int officer, IPosed who, TypesFrame f, bool armed) => hauled?.Invoke(officer, who, f, armed);

        /// A standing officer's pose, bent over somebody's hands: on his haunches for a man on his knees.
        public static List<double> BentTo(IReadOnlyList<double> pose, Hold hold)
        {
            double w = hold.w, down = hold.down;
            var to = new List<double>(pose.Count);
            for (var i = 0; i < pose.Count; i++)
            {
                var v = pose[i];
                double? want = i == 0 ? 0.97 - 0.55 * down : i == 2 ? 0.25 + 0.2 * down : i == 4 ? 0.2 : (double?)null;
                to.Add(want == null ? v : v + (want.Value - v) * w);
            }
            return to;
        }
    }
}
