using System.Collections.Generic;

namespace PaidLeave.People
{
    /// Somebody who can be posed: a whole person (`IPerson`), or only the bones (`Poser`).
    public interface IPosed
    {
        /// Its place and turn are set by whoever shows them.
        Bones Bones { get; }

        // ---- Posing. One of these three each picture, then `Update`. ----

        void ApplyPose(IReadOnlyList<double> pose);
        /// Eased and brought to life: walking, breathing, the head going after things.
        void ApplyLivePose(IReadOnlyList<double> pose, in LifeInput f);
        /// Every joint where the rules' skeleton says.
        void ApplySkeleton(Sim.Skeleton skeleton, double t);
        /// The joints were moved by something else: the next pose begins by putting them back.
        void MarkFree();
        /// Once a picture, after posing, with the time of the game or of the recording.
        void Update(double t);
        /// Sits them low enough in a car that nothing on their head meets the roof.
        /// `seat` and `ahead` (the way the car points): their arms stay in the room that seat has. Without `seat` the arms are left alone.
        void FitRoof(double t, bool inCar, SeatRoom.Seat? seat = null, double ahead = 0);
        /// A hit of strength `k` (1: a pistol round) along (`dx`, `dz`), `up` the body and to its `side`.
        void Jolt(double t, double k, double dx, double dz, double up = 1, double side = 0);
    }

    /// What `ApplyLivePose` is told (`LifeInput` in render/life.ts). Anything left out is null, false or nought.
    public struct LifeInput
    {
        public double t;
        /// "suspect:0", a bystander's id, "medic:1".
        public string who;
        public double x, z, yaw;
        /// Where to look, null: straight ahead.
        public Seen lookAt;
        /// How high their own eyes are.
        public double? eyes;
        /// The hands are busy: walk with the legs only.
        public bool armsHeld;
        /// Seconds since the taser got them.
        public double? tased;
        /// Knocked off balance: seconds since, how much of it is left, and 1 for blinded by spray.
        public IReadOnlyList<double?> reel;
        /// "L" or "R".
        public string limp;
        /// Shot in these arms: "L", "R" or "LR".
        public string hurtArms;
        public bool handsFull;
        public Sim.Stride stride;
        public double? listeningSince;
        public string personality;
        /// How loud they speak, 0 to 3.
        public int voice;
        public IReadOnlyList<string> fingers;
        public string folded;
        /// In a call's conversation: the body acts too.
        public bool acting, actingOff, actingHolds;
        /// "jump" or "freeze", and since when.
        public string take;
        public double takeAt;
    }

    /// Something to look at. `head`: how far the head comes round for it, 0 to 1; the eyes do the rest.
    public sealed class Seen { public double x, z; public double? y, head; }
}
