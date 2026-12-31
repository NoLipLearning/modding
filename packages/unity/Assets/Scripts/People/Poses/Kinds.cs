using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// How somebody is moving (`Gait` in render/steps.ts), worked out by `Life`, used by `Steps`.
    public sealed class Gait
    {
        public double t;
        /// Time jumped: stand them there afresh.
        public bool fresh = true;
        public bool moving;
        /// Smoothed velocity in the world, and its size.
        public double vx, vz, speed;
        /// 0 is the left foot down right under them; it goes up by 2 pi a stride.
        public double phase;
        /// 0 walking, 1 running.
        public double run;
        public string limp;
        /// How unsteady they are, 0 to 1.
        public double loose;
    }

    /// Where somebody looks (world). `head`: how much of the way the head goes (left out: all of it).
    public sealed class LookAt
    {
        public double x, z;
        public double? y, head;
    }

    /// Off balance: seconds since, how much is left (1 to 0), and whether it is spray in the eyes.
    public readonly struct Reel
    {
        public readonly double since, left;
        public readonly bool blind;
        public Reel(double since, double left, bool blind = false) => (this.since, this.left, this.blind) = (since, left, blind);
        public static Reel? Of(List<double?> r) => r == null || r.Count < 2 ? (Reel?)null : new Reel(r[0] ?? 0, r[1] ?? 0, r.Count > 2 && r[2] is { } b && b != 0);
    }

    /// A start at something: `kind` is "jump" or "freeze".
    public sealed class Take { public double at; public string kind; }
    public sealed class ActingWish { public bool off, holding; public Take take; }
    public sealed class Listener { public double since; public string personality; }

    /// What a body is told each picture (`LifeInput` in render/life.ts).
    public sealed class LifeInput
    {
        public double t, x, z, yaw;
        /// Their name in the frame's lists (`suspect:0`, a bystander's id).
        public string who;
        public LookAt lookAt;
        public double? eyes;
        public bool armsHeld, handsFull;
        /// Seconds since the taser got them.
        public double? tased;
        public Reel? reel;
        public string limp, hurtArms;
        public PaidLeave.Sim.Stride stride;
        public Listener listener;
        public double voice;
        /// The gesture each hand is making, left and right (a null inside: none).
        public IReadOnlyList<string> fingers;
        /// foldArms, hugSelf, signing, call, hugBag, holdL or holdR.
        public string folded;
        public ActingWish acting;
        public LifeInput Clone() => (LifeInput)MemberwiseClone();
    }

    /// One blow, as `Blow` in render/moves.ts.
    public struct Blow
    {
        public double t, k, dx, dz, up, side;
    }

    /// A body with weight (`Mover` in render/moves.ts).
    public interface IMover
    {
        void Hit(in Blow b);
        /// What to add in this picture (the places are in `Sway`), or null.
        float[] Step(LifeInput f, IReadOnlyList<double> pose, Gait g);
        void Reset();
    }

    /// Where each number of `IMover.Step` is.
    public static class Sway { public const int X = 0, Z = 1, Sink = 2, Spine = 3, Neck = 6, Arms = 9, HipRoll = 15; }

    /// Something solid that arms and guns stay out of (`Solid` in render/offWalls.ts).
    public sealed class Solid
    {
        public double x, y, z, hx, hy, hz, sin, cos = 1;
        public bool open, car, seat, glass;
    }

    /// What hangs from the fist: where, its points in that thing's space, how it rests in the hand, and whether it is hugged to the chest.
    public sealed class Hung
    {
        public Object3D spot;
        public IReadOnlyList<Vector3> shell;
        public Quaternion rest;
        public bool hugged;
    }

    /// What the posing has to know of the body it moves and of what is in its hands. The body, the hands and the held things say it.
    public interface IBodyParts
    {
        /// How far outside a part a spot is, in that joint's space (rig units; below 0: in it).
        double Depth(string part, Vector3 at);
        /// What the arms stay out of: the shape of the head and chest.
        PaidLeave.Sculpting.Variant Shape { get; }
        void SetAnkle(int side, Quaternion q);
        /// The bag in the hand, or null.
        Hung Hanging();
        /// Corners of a small thing in the right hand, in the hand's space.
        IReadOnlyList<Vector3> PropCorners();
        /// The ends of whatever is in the fist, in `Bones.held`'s space.
        IReadOnlyList<Vector3> Ends();
        /// phoneEar, foodBagArm... or null.
        string Held { get; }
        /// What is in the hand has got there: its size is its own.
        bool Settled { get; }
        /// A helmet or a bun: the head can't lie flat on the ground.
        bool HardHead { get; }
        /// The points that stick out furthest on the head and hat, in the neck's space, and the highest anything on it gets when they nod (`HeadShape`).
        IReadOnlyList<Vector3> HeadOutline();
        double Crown();
        /// The pen in the left hand, for somebody signing.
        void ShowPen(bool on);
    }
}
