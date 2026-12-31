using System;
using System.Collections.Generic;
using PaidLeave.Items;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.People
{
    /// Somebody on the screen, as Core/Views.cs, the wounds and the video use them (`HumanView` in render/humanView.ts).
    /// Every call does what the one of that name does there. A frame's lists are the rules' own: read them, never keep or change them.
    public interface IPerson : IDisposable
    {
        /// Its place and turn are set by whoever shows them. `Dispose` takes them off the scene, with everything they alone hold.
        Bones Bones { get; }
        Look Look { get; }
        /// Another skin, other clothes, other hair.
        void SetLook(Look look);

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
        void FitRoof(double t, bool inCar);
        /// A hit of strength `k` (1: a pistol round) along (`dx`, `dz`), `up` the body and to its `side`.
        void Jolt(double t, double k, double dx, double dz, double up = 1, double side = 0);

        // ---- The face ----

        void SetFace(in FaceInput f);
        /// The face turns the neck by itself, so nothing else has to.
        bool LivingFace { get; }
        /// Where a spot in a joint's space is once the face has stretched it.
        Vector3 Bent(Joint joint, Vector3 local);

        // ---- What they wear and hold ----

        /// Hats, held things and tools: `Dressed.carry`, `Dressed.tools`, `SetCuffs`, `KnockOff`, `Pierce`.
        Dressed Dressed { get; }
        void SetBare(bool on);
        void SetBareHead(bool on);
        void SetPants(bool down);
        void SetBig(bool on);
        /// Fingers in a net: "caught", "pulling" or null.
        void SetNet(string hands);
        /// Both hands shut on something that isn't theirs.
        bool Clench { get; set; }
        double HandSize { get; }
        BodyFit FitOf(string part);

        // ---- Wounds ----

        /// The moment what happens next belongs to.
        void SetClock(double t);
        void Carve(Joint joint, Vector3 local, double radius, uint seed, bool later = false);
        (Vector3 enter, Vector3 exit) Probe(Joint joint, Vector3 from, Vector3 dir, double maxDist);
        void Heal();
        void SetLost(IReadOnlyList<Sim.LostLimb> lost);
        /// True when it took a finger off. `side`: 'L' or 'R'.
        bool ShotHand(char side, Vector3 at, Vector3 dir);
        /// The part the shot meets first: `joint` or one it is joined to.
        Joint PartHit(Joint joint, Vector3 at, Vector3 dir);
        int? ColorAt(Joint joint, Vector3 local);
    }

    /// Makes people (`createHumanView`), and their shapes ahead of time.
    public interface IPeople
    {
        IPerson Make(Look look, Object3D parent);
        /// Sculpts one part these people will need. False when none is missing.
        bool Prebuild(Look look);
        /// Has all their parts sculpted on the side.
        void SculptAhead(IReadOnlyList<Look> looks);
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

    /// What `SetFace` is told.
    public struct FaceInput
    {
        /// "pain", "out", "angry" and so on; null: the painted face.
        public string mood;
        /// How far the mouth is open: what `Mouths` says for their voice (Audio).
        public int opening;
        /// `eyeState` (render/attention.ts), as it packs it.
        public int eyes;
        /// What the scene has them feel; with `mood` it makes the performance (`performanceAt` in render/expression.ts).
        public Sim.IExpressionCue expression;
        public double t;
        /// The line they are in the middle of saying.
        public PaidLeave.GameSound.Speaking? speaking;
        public bool shock, blind;
        public Seen gaze;
    }
}
