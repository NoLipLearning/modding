// From packages/sim/src/emsDoors.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Hinge
    {
        public HingeBack back;
        public HingeBack cab;
    }

    public sealed partial class HingeBack
    {
        public double x;
        public double z;
        public double handle;
        public double edge;
        public double y;
    }

    public sealed partial class StandSpot
    {
        public double? turn;
    }

    public sealed partial class StandGrips
    {
        public string hand;
        public double leaf;
        public double r;
        public double y;
        public double k;
    }

    public static class EmsDoors
    {
        /// <summary>How far the back doors and the cab doors swing (radians).</summary>
        public const double OPEN = 2.1;

        public const double CAB_OPEN = 1.3;

        public static readonly double BACK = -VehicleRules.AMBULANCE_HALF.z;

        /// <summary>Where each hinge is, and how far along the door its handle and its edge are (m). As drawn: `ambulanceShape.ts`.</summary>
        public static readonly Hinge HINGE = new Hinge {
            back = new HingeBack { x = 0.99, z = -2.92, handle = 0.88, edge = 0.96, y = 1.24 },
            cab = new HingeBack { x = 0.98, z = 1.47, handle = 0.61, edge = 0.75, y = 1.2 },
        };

        /// <summary>A spot on a door that is open this far, `r` along it from the hinge, in the ambulance's own frame.</summary>
        public static XZ OnLeaf(double leaf, double angle, double r)
        {
            double s = Js.Truthy(leaf % 2) ? -1 : 1;
            var sin = V8.Sin(angle);
            var cos = V8.Cos(angle);
            if (leaf < 2) return new XZ { x = s * (HINGE.back.x - cos * r), z = HINGE.back.z - sin * r };
            return new XZ { x = s * (HINGE.cab.x + sin * r), z = HINGE.cab.z - cos * r };
        }

        public static double LeafAt(Vehicle car, double leaf) => car.leaves?.At(leaf) ?? 0;

        /// <summary>Swings one. `rear` stays what the rest of the game reads: how far the gap at the back is open.</summary>
        public static void Swing(Vehicle car, double leaf, double angle)
        {
            var all = (car.leaves ?? new List<double> { 0, 0, 0, 0 }).Slice();
            all.Put(leaf, angle < 0.005 ? 0 : angle);
            if (all.Exists(x => Js.Truthy(x))) car.leaves = all;
            else car.leaves = null;
            var gap = Math.Min(all[0], all[1]);
            if (Js.Truthy(gap)) car.rear = gap;
            else car.rear = null;
        }

        /// <summary>A door nobody has hold of any more (they were knocked down beside it, or it is being driven off) falls shut.</summary>
        public static void LetFall(Vehicle car, List<Medic> medics)
        {
            if (car.leaves == null || car.wreck != null) return;
            foreach (var leaf in new List<double> { 2, 3 })
            {
                var on = medics.Exists(m => m.door != null && !m.gone && m.door.side == (leaf == 2 ? 1 : -1));
                if (!on && Js.Truthy(LeafAt(car, leaf))) Swing(car, leaf, LeafAt(car, leaf) - 2.5 * Types.DT);
            }
        }

        internal static readonly double UPPER = SkeletonRules.RIG.upperArm * SkeletonRules.BODY_SCALE;

        internal static readonly double FORE = SkeletonRules.RIG.foreArm * SkeletonRules.BODY_SCALE;

        /// <summary>
        /// Turns one arm of `pose` so that its hand is at `to` (world), as near as it reaches, `k` of the way from how it
        /// hung. The pose's own order: up and down at the shoulder, then out, then the elbow.
        /// </summary>
        public static void Reach(List<double> pose, Vec3 at, double yaw, string hand, Vec3 to, double k = 1)
        {
            var sk = SkeletonRules.ForwardKinematics(pose, at, yaw);
            var from = hand == "L" ? sk.shoulderL.p : sk.shoulderR.p;
            var R = sk.spine.R;
            var d = new List<double> { to.x - from.x, to.y - from.y, to.z - from.z };
            // Into the chest's own frame (its rotation the other way round).
            var part1 = new List<double> { 0, 1, 2 }.ConvertAll(
                i => R[(int)i] * d[0] + R[(int)(3 + i)] * d[1] + R[(int)(6 + i)] * d[2]
            );
            var x = part1[0];
            var y = part1[1];
            var z = part1[2];
            var far = Math.Max(0.08, Math.Min(UPPER + FORE - 0.004, V8.Hypot(x, y, z)));
            var s = far / Js.Or(V8.Hypot(x, y, z), 1);
            var cos = (far * far - UPPER * UPPER - FORE * FORE) / (2 * UPPER * FORE);
            var el = -V8.Acos(Math.Max(-1, Math.Min(1, cos)));
            var down = UPPER + FORE * V8.Cos(el);
            var fwd = -FORE * V8.Sin(el);
            var @out = V8.Asin(Math.Max(-1, Math.Min(1, x * s / down)));
            var up = V8.Atan2(z * s, y * s) - V8.Atan2(fwd, -down * V8.Cos(@out));
            up = SharedMath.WrapAngle(up);
            // Up past the front, never round the back.
            if (up > 1.2) up -= Math.PI * 2;
            double n = hand == "L" ? 6 : 9;
            new List<double> { up, @out, el }.ForAll(
                (v, i) => pose.Put(n + i, (pose.At(n + i) ?? 0) * (1 - k) + v * k)
            );
        }

        /// <summary>Has them stand at a spot in the ambulance's frame, turned `turn` from the way it faces, in this pose.</summary>
        public static void Stand(
            World world,
            Vehicle car,
            Medic m,
            IStandSpot spot,
            string act,
            List<StandGrips> grips = null
        )
        {
            grips ??= new List<StandGrips>();
            m.pos = new Vec3(VehicleRules.CarPoint(car, (XZ)spot)) { y = 0 };
            m.yaw = SharedMath.WrapAngle(car.yaw + (spot.turn ?? 0));
            m.path = new List<Vec3>();
            m.goal = null;
            if (m.act != act) m.since = world.t;
            m.act = act;
            var pose = EmsPose.MedicPose(act, world.t - m.since).Slice();
            foreach (var g in grips.Each()) Hold(car, m, pose, g);
            EmsCrew.Settle(m, pose, grips.Count != 0 ? 26 : 10);
        }

        /// <summary>A hand on a door: `r` along it from its hinge, `y` up.</summary>
        public static void Hold(Vehicle car, Medic m, List<double> pose, StandGrips g)
        {
            if (g.k <= 0) return;
            var p = VehicleRules.CarPoint(car, OnLeaf(g.leaf, LeafAt(car, g.leaf), g.r));
            Reach(pose, new Vec3(m.pos) { y = m.up ?? 0 }, m.yaw, g.hand, new Vec3(p) { y = g.y }, EmsPose.Ease(g.k));
        }
    }
}
