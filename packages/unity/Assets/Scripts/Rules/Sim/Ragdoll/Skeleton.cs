// From packages/sim/src/ragdoll/skeleton.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class RagdollSkeleton
    {
        internal static Vec3 Sub(Vec3 a, Vec3 b) => new Vec3 { x = a.x - b.x, y = a.y - b.y, z = a.z - b.z };

        internal static Vec3 Add(Vec3 a, Vec3 b) => new Vec3 { x = a.x + b.x, y = a.y + b.y, z = a.z + b.z };

        internal static Vec3 Mul(Vec3 a, double k) => new Vec3 { x = a.x * k, y = a.y * k, z = a.z * k };

        internal static double Dot(Vec3 a, Vec3 b) => a.x * b.x + a.y * b.y + a.z * b.z;

        internal static Vec3 Cross(Vec3 a, Vec3 b) =>
            new Vec3 { x = a.y * b.z - a.z * b.y, y = a.z * b.x - a.x * b.z, z = a.x * b.y - a.y * b.x };

        internal static double Len(Vec3 a) => V8.Hypot(a.x, a.y, a.z);

        internal static Vec3 Norm(Vec3 a, Vec3 fallback)
        {
            var l = Len(a);
            return l > 1e-9 ? Mul(a, 1 / l) : fallback;
        }

        /// <summary>`v` with its component along unit `axis` removed, normalised (fallback when degenerate).</summary>
        internal static Vec3 Orth(Vec3 v, Vec3 axis, Vec3 fallback)
        {
            return Norm(Sub(v, Mul(axis, Dot(v, axis))), fallback);
        }

        /// <summary>Rotation whose columns are X, Y, Z (row-major Mat3, like forwardKinematics).</summary>
        internal static List<double> Frame(Vec3 x, Vec3 y)
        {
            var z = Cross(x, y);
            return new List<double> { x.x, y.x, z.x, x.y, y.y, z.y, x.z, y.z, z.z };
        }

        internal static Vec3 ColX(List<double> R) => new Vec3 { x = R[0], y = R[3], z = R[6] };

        internal static Vec3 ColY(List<double> R) => new Vec3 { x = R[1], y = R[4], z = R[7] };

        internal static Vec3 ColZ(List<double> R) => new Vec3 { x = R[2], y = R[5], z = R[8] };

        internal static Vec3 AnyPerp(Vec3 y) =>
            Math.Abs(y.x) < 0.9
                ? Orth(new Vec3 { x = 1, y = 0, z = 0 }, y, new Vec3 { x = 0, y = 0, z = 1 })
                : Orth(new Vec3 { x = 0, y = 0, z = 1 }, y, new Vec3 { x = 1, y = 0, z = 0 });

        /// <summary>Joint frame from a Y direction and the parent's X (parallel transport keeps twist stable).</summary>
        internal static Joint Child(Vec3 p, Vec3 yDir, Vec3 parentX)
        {
            var y = Norm(yDir, new Vec3 { x = 0, y = 1, z = 0 });
            var x = Orth(parentX, y, AnyPerp(y));
            return new Joint { p = p, R = Frame(x, y) };
        }

        /// <summary>Bent less than this (sine of the elbow) an arm may be turned any way round; from the second on, the bend says how.</summary>
        internal static readonly List<double> BENDS = new List<double> { 0.08, 0.28 };

        /// <summary>
        /// The upper arm turned so that its elbow bends the way elbows do. A limp arm knows where its elbow and its hand
        /// are and not how it is turned, and taken from the chest alone it was as often as not bent inside out: 148 degrees
        /// the wrong way, which then went right round (the long way) in the first picture of getting up.
        /// </summary>
        internal static Joint UpperArm(Vec3 shoulder, Vec3 elbow, Vec3 hand, Vec3 chestX)
        {
            var j = Child(shoulder, Sub(shoulder, elbow), chestX);
            var y = ColY(j.R);
            var fore = Norm(Sub(elbow, hand), y);
            var hinge = Cross(fore, y);
            var bent = Len(hinge);
            var u = Math.Min(1, Math.Max(0, (bent - BENDS[0]) / (BENDS[1] - BENDS[0])));
            if (!Js.Truthy(u)) return j;
            var k = u * u * (3 - 2 * u);
            var x = Add(Mul(ColX(j.R), 1 - k), Mul(hinge, k / bent));
            return new Joint { p = j.p, R = Frame(Orth(x, y, ColX(j.R)), y) };
        }

        /// <summary>
        /// Nobody lies with his nose through the floor: the further the face points at the ground, the further the head
        /// is turned to the side, until he lies on his cheek. By the time it points halfway down it has turned most of the
        /// way: the chin and the nose reach further out than the back of the head does.
        /// </summary>
        internal const double CHEEK = 1.5;

        internal static Joint CheekDown(Joint j)
        {
            var down = Math.Max(0, -ColZ(j.R).y);
            var u = Math.Min(1, down / 0.8);
            var a = CHEEK * u * u * (3 - 2 * u);
            var x = ColX(j.R);
            var z = ColZ(j.R);
            var side = Add(Mul(x, V8.Cos(a)), Mul(z, -V8.Sin(a)));
            return new Joint { p = j.p, R = Frame(side, ColY(j.R)) };
        }

        /// <summary>
        /// Skeleton (joint positions and rotations) for ragdoll particles. Reproduces forwardKinematics
        /// exactly for untwisted poses, so the switch to ragdoll has no pop, hit volumes keep working and
        /// wound offsets stay on the right body part. Works from recorded particle arrays too (replay).
        /// </summary>
        public static Skeleton RagdollSkeleton_(object src)
        {
            var a = Js.NumbersOf(src);
            Vec3 Q(double i) => new Vec3 { x = a.At(i * 3) ?? 0, y = a.At(i * 3 + 1) ?? 0, z = a.At(i * 3 + 2) ?? 0 };
            var pelvis = Q(RagdollBody.P.pelvis);
            var neck = Q(RagdollBody.P.neck);
            var hipLp = Q(RagdollBody.P.hipL);
            var hipRp = Q(RagdollBody.P.hipR);
            var shLp = Q(RagdollBody.P.shoulderL);
            var shRp = Q(RagdollBody.P.shoulderR);

            var hx = Norm(Sub(hipLp, hipRp), new Vec3 { x = 1, y = 0, z = 0 });
            var midHips = Mul(Add(hipLp, hipRp), 0.5);
            var lift = Sub(pelvis, midHips);
            var hy = Len(Sub(lift, Mul(hx, Dot(lift, hx)))) >= 0.02
                ? Orth(lift, hx, new Vec3 { x = 0, y = 1, z = 0 })
                : Orth(Sub(neck, pelvis), hx, AnyPerp(hx));
            var hips = new Joint { p = pelvis, R = Frame(hx, hy) };

            var spineP = Add(pelvis, Mul(hy, SkeletonRules.RIG.spineY * SkeletonRules.BODY_SCALE));
            var sx = Norm(Sub(shLp, shRp), hx);
            var sy = Orth(Sub(neck, spineP), sx, hy);
            var spine = new Joint { p = spineP, R = Frame(sx, sy) };

            var neckJ = CheekDown(Child(neck, Sub(Q(RagdollBody.P.head), neck), sx));
            var shoulderL = UpperArm(shLp, Q(RagdollBody.P.elbowL), Q(RagdollBody.P.handL), sx);
            var elbowL = Child(
                Q(RagdollBody.P.elbowL),
                Sub(Q(RagdollBody.P.elbowL), Q(RagdollBody.P.handL)),
                ColX(shoulderL.R)
            );
            var shoulderR = UpperArm(shRp, Q(RagdollBody.P.elbowR), Q(RagdollBody.P.handR), sx);
            var elbowR = Child(
                Q(RagdollBody.P.elbowR),
                Sub(Q(RagdollBody.P.elbowR), Q(RagdollBody.P.handR)),
                ColX(shoulderR.R)
            );
            var hipL = Child(hipLp, Sub(hipLp, Q(RagdollBody.P.kneeL)), hx);
            var kneeL = Child(
                Q(RagdollBody.P.kneeL),
                Sub(Q(RagdollBody.P.kneeL), Q(RagdollBody.P.footL)),
                ColX(hipL.R)
            );
            var hipR = Child(hipRp, Sub(hipRp, Q(RagdollBody.P.kneeR)), hx);
            var kneeR = Child(
                Q(RagdollBody.P.kneeR),
                Sub(Q(RagdollBody.P.kneeR), Q(RagdollBody.P.footR)),
                ColX(hipR.R)
            );
            Joint Foot(Joint knee, double i) =>
                new Joint {
                    p = Add(
                        Q(i),
                        SkeletonRules.Apply(
                            knee.R,
                            new Vec3 { x = 0, y = 0, z = SkeletonRules.RIG.footZ * SkeletonRules.BODY_SCALE }
                        )
                    ),
                    R = knee.R,
                };

            return new Skeleton {
                root = new Joint { p = new Vec3 { x = pelvis.x, y = 0, z = pelvis.z }, R = hips.R },
                hips = hips,
                spine = spine,
                neck = neckJ,
                shoulderL = shoulderL,
                elbowL = elbowL,
                handL = new Joint { p = Q(RagdollBody.P.handL), R = elbowL.R },
                shoulderR = shoulderR,
                elbowR = elbowR,
                handR = new Joint { p = Q(RagdollBody.P.handR), R = elbowR.R },
                hipL = hipL,
                kneeL = kneeL,
                footL = Foot(kneeL, RagdollBody.P.footL),
                hipR = hipR,
                kneeR = kneeR,
                footR = Foot(kneeR, RagdollBody.P.footR),
            };
        }
    }
}
