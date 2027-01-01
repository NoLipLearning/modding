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
    public interface IPerson : IPosed, IDisposable
    {
        /// `Dispose` takes them off the scene, with everything they alone hold.
        Look Look { get; }
        /// Another skin, other clothes, other hair.
        void SetLook(Look look);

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
        /// How roughly the body is drawn from far away, 0 to 2 (`SculptBody.SetRough`).
        bool SetRough(int level, ref int made);
        /// What was last asked for. Anything worn over the body can go by it: its `geometry.instead` is what is drawn in its place.
        int Rough { get; }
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
        /// A new picture begins, most likely taken from here (`lookFrom` in render/faceRig.ts): whose faces are drawn, and how finely.
        void Begin(PerspectiveCamera camera, double seed, double t);
        IPerson Make(Look look, Object3D parent);
        /// A lone limb: hangs the sculpted meshes of somebody who looks like this on these joints only (`createSculptBody`), and gives back the meshes.
        IReadOnlyList<PaidLeave.Three.Mesh> Limb(Look look, IReadOnlyList<(Joint joint, Object3D at)> pivots);
        /// Sculpts one part these people will need. False when none is missing.
        bool Prebuild(Look look);
        /// Has all their parts sculpted on the side.
        void SculptAhead(IReadOnlyList<Look> looks);
    }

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
