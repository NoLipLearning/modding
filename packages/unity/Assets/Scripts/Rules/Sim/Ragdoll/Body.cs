// From packages/sim/src/ragdoll/body.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class RagdollBodyShape
    {
        public double head;
        public double neck;
        public double pelvis;
        public double shoulderL;
        public double elbowL;
        public double handL;
        public double shoulderR;
        public double elbowR;
        public double handR;
        public double hipL;
        public double kneeL;
        public double footL;
        public double hipR;
        public double kneeR;
        public double footR;
    }

    /// <summary>
    /// Flesh between the joints: a spot on the line through two of them (`a * wa + b * wb`) and how thick it is.
    /// With only the joints solid, a table edge went in between a hip and a neck, and the fingers (past the wrist)
    /// into the counter (Eric, Dec 24: nothing goes through bodies).
    /// </summary>
    public sealed partial class Flesh
    {
        public double a;
        public double b;
        public double wa;
        public double wb;
        public double r;
    }

    /// <summary>Limits keep the distance within [min, max] × the reference length (chain length or rest distance).</summary>
    public sealed partial class Constraint
    {
        public double a;
        public double b;
        public string kind;
        public double min;
        public double max;
        /// <summary>The joints between `a` and `b`: the reference length is measured along them (-1 is ignored).</summary>
        public List<double> chain;
        /// <summary>Style looseness widens this limit (false for the neck: a head can't sink into the chest).</summary>
        public bool? loosen;
        /// <summary>The minimum while muscles drive the body (getting up needs a deeper bend than a limp body shows).</summary>
        public double? driveMin;
    }

    public sealed partial class Ragdoll
    {
        public double[] pos;
        public double[] prev;
        /// <summary>Distance of every constraint at creation (index-aligned with CONSTRAINTS).</summary>
        public double[] rest;
        /// <summary>Reference length for limits: chain length for limbs, else the rest distance.</summary>
        public double[] @ref;
        public RagdollStyle style;
        public double stiffUntil;
        public bool sleeping;
        public double calmTime;
        public bool handsBehind;
        /// <summary>
        /// Muscles: while set, every particle is pulled toward `target` (particle positions of a pose),
        /// `strength` 0-1. A tased suspect fighting to get up uses it to push himself onto hands and knees.
        /// </summary>
        public RagdollDrive drive;
        /// <summary>1 for the joints of a wounded arm or leg: they hang fully loose and no muscle moves them.</summary>
        public byte[] limp;
        /// <summary>A taser cycle running through them.</summary>
        public TaseRun tased;
        /// <summary>World time they started to fall, awake: they fight it (see `brace.ts`).</summary>
        public double? brace;
        public bool settledOnce;
        /// <summary>Came to rest against others: how many limp bodies were close by then (see `limpCars.ts`).</summary>
        public double? piled;
        /// <summary>Seconds they have been rolling about on somebody, or in cuffs.</summary>
        public double? pileTime;
        /// <summary>Seconds the hands have been on their way behind the back, or there.</summary>
        public double? behindFor;
        /// <summary>Stood on the road once, right after going limp (see `standOn` in the solver).</summary>
        public bool? stood;
        /// <summary>Ticks since it was last up on a car, and how hard it has hit one this tick (m/s): see `carSolid.ts`.</summary>
        public double? onCar;
        /// <summary>Seconds they have lain on a car that has stopped.</summary>
        public double? draped;
        public double? thump;
        /// <summary>A taser cycle just ended: when one leg still kicks out once (world time).</summary>
        public double? late;
        /// <summary>Positions at the end of the previous tick (sleep detection).</summary>
        public double[] lastTick;
    }

    public sealed partial class RagdollDrive
    {
        public double[] target;
        public double strength;
    }

    public static class RagdollBody
    {
        /// <summary>Particle indices.</summary>
        public static readonly RagdollBodyShape P = new RagdollBodyShape {
            head = 0,
            neck = 1,
            pelvis = 2,
            shoulderL = 3,
            elbowL = 4,
            handL = 5,
            shoulderR = 6,
            elbowR = 7,
            handR = 8,
            hipL = 9,
            kneeL = 10,
            footL = 11,
            hipR = 12,
            kneeR = 13,
            footR = 14,
        };

        public const double PARTICLE_COUNT = 15;

        /// <summary>
        /// As thick as the body that is drawn round each joint. They used to be thinner than that, and every body that
        /// lay down was sunk into the floor: the chest 8 cm, the head 10, the toes 12 (Eric, Dec 24).
        /// </summary>
        public static readonly List<double> PARTICLE_RADIUS = new List<double> {
            0.27,
            0.165,
            0.17,
            0.1,
            0.09,
            0.08,
            0.1,
            0.09,
            0.08,
            0.13,
            0.115,
            0.05,
            0.13,
            0.115,
            0.05,
        }.ConvertAll(r => r * SkeletonRules.BODY_SCALE);

        /// <summary>A foot lying on its side or its toes needs this much more room under it than a sole that stands.</summary>
        public static readonly double FOOT_LYING = 0.06 * SkeletonRules.BODY_SCALE;

        /// <summary>From the elbow to the middle of the fingers, in forearms, and how thick a hand is (m, half).</summary>
        public const double FINGERS = 2.2;

        public static readonly double PALM = 0.06 * SkeletonRules.BODY_SCALE;

        internal static Flesh Between(double a, double b, double wb, double r) =>
            new Flesh { a = a, b = b, wa = 1 - wb, wb = wb, r = r * SkeletonRules.BODY_SCALE };

        public static readonly List<Flesh> FLESH = new List<Flesh> {
            Between(P.head, P.neck, 0.5, 0.18),
            Between(P.neck, P.pelvis, 0.33, 0.165),
            Between(P.neck, P.pelvis, 0.67, 0.165),
            Between(P.hipL, P.kneeL, 0.5, 0.12),
            Between(P.hipR, P.kneeR, 0.5, 0.12),
            Between(P.kneeL, P.footL, 0.5, 0.08),
            Between(P.kneeR, P.footR, 0.5, 0.08),
            Between(P.shoulderL, P.elbowL, 0.5, 0.08),
            Between(P.shoulderR, P.elbowR, 0.5, 0.08),
            new Flesh { a = P.elbowL, b = P.handL, wa = 1 - FINGERS, wb = FINGERS, r = PALM },
            new Flesh { a = P.elbowR, b = P.handR, wa = 1 - FINGERS, wb = FINGERS, r = PALM },
        };

        public static readonly double TICK = 1d / 30;

        public const double SUBSTEPS = 4;

        public const double ITERATIONS = 10;

        public static readonly List<List<double>> BONES = new List<List<double>> {
            new List<double> { P.head, P.neck },
            new List<double> { P.neck, P.pelvis },
            new List<double> { P.neck, P.shoulderL },
            new List<double> { P.neck, P.shoulderR },
            new List<double> { P.shoulderL, P.elbowL },
            new List<double> { P.elbowL, P.handL },
            new List<double> { P.shoulderR, P.elbowR },
            new List<double> { P.elbowR, P.handR },
            new List<double> { P.pelvis, P.hipL },
            new List<double> { P.pelvis, P.hipR },
            new List<double> { P.hipL, P.kneeL },
            new List<double> { P.kneeL, P.footL },
            new List<double> { P.hipR, P.kneeR },
            new List<double> { P.kneeR, P.footR },
        };

        /// <summary>Cross-braces that make the torso a rigid box.</summary>
        internal static readonly List<List<double>> BRACES = new List<List<double>> {
            new List<double> { P.shoulderL, P.hipR },
            new List<double> { P.shoulderR, P.hipL },
            new List<double> { P.shoulderL, P.hipL },
            new List<double> { P.shoulderR, P.hipR },
            new List<double> { P.shoulderL, P.shoulderR },
            new List<double> { P.hipL, P.hipR },
            new List<double> { P.shoulderL, P.pelvis },
            new List<double> { P.shoulderR, P.pelvis },
        };

        /// <summary>Joint limits so elbows, knees and the neck can't fold to absurd angles.</summary>
        internal static readonly List<Constraint> LIMITS = new List<Constraint> {
            new Constraint {
                a = P.handL,
                b = P.shoulderL,
                kind = "limit",
                min = 0.35,
                max = 1,
                chain = new List<double> { P.elbowL, -1 },
            },
            new Constraint {
                a = P.handR,
                b = P.shoulderR,
                kind = "limit",
                min = 0.35,
                max = 1,
                chain = new List<double> { P.elbowR, -1 },
            },
            new Constraint {
                a = P.footL,
                b = P.hipL,
                kind = "limit",
                min = 0.72,
                max = 1,
                chain = new List<double> { P.kneeL, -1 },
                loosen = false,
                driveMin = 0.45,
            },
            new Constraint {
                a = P.footR,
                b = P.hipR,
                kind = "limit",
                min = 0.72,
                max = 1,
                chain = new List<double> { P.kneeR, -1 },
                loosen = false,
                driveMin = 0.45,
            },
            new Constraint { a = P.head, b = P.pelvis, kind = "limit", min = 0.94, max = 1.05, loosen = false },
            new Constraint { a = P.head, b = P.shoulderL, kind = "limit", min = 0.8, max = 1.22, loosen = false },
            new Constraint { a = P.head, b = P.shoulderR, kind = "limit", min = 0.8, max = 1.22, loosen = false },
            new Constraint {
                a = P.kneeL,
                b = P.hipR,
                kind = "limit",
                min = 0.7,
                max = 1.18,
                loosen = false,
                driveMin = 0.45,
            },
            new Constraint {
                a = P.kneeR,
                b = P.hipL,
                kind = "limit",
                min = 0.7,
                max = 1.18,
                loosen = false,
                driveMin = 0.45,
            },
            new Constraint {
                a = P.kneeL,
                b = P.neck,
                kind = "limit",
                min = 0.64,
                max = 1.1,
                chain = new List<double> { P.hipL, P.pelvis },
                loosen = false,
                driveMin = 0.4,
            },
            new Constraint {
                a = P.kneeR,
                b = P.neck,
                kind = "limit",
                min = 0.64,
                max = 1.1,
                chain = new List<double> { P.hipR, P.pelvis },
                loosen = false,
                driveMin = 0.4,
            },
            new Constraint {
                a = P.handL,
                b = P.pelvis,
                kind = "tuck",
                min = 0,
                max = 0.62,
                chain = new List<double> { P.elbowL, P.shoulderL, P.neck },
            },
            new Constraint {
                a = P.handR,
                b = P.pelvis,
                kind = "tuck",
                min = 0,
                max = 0.62,
                chain = new List<double> { P.elbowR, P.shoulderR, P.neck },
            },
            new Constraint {
                a = P.footL,
                b = P.footR,
                kind = "tuck",
                min = 0,
                max = 0.45,
                chain = new List<double> { P.kneeL, P.hipL, P.pelvis, P.hipR, P.kneeR },
            },
        };

        /// <summary>How much of a tuck's error is taken up each solver pass.</summary>
        public const double TUCK_PULL = 0.05;

        public static readonly List<Constraint> CONSTRAINTS = new List<Constraint>(BONES.ConvertAll(
            pair => new Constraint { a = pair[0], b = pair[1], kind = "bone", min = 1, max = 1 }
        )) {
            Js.Spread(BRACES.ConvertAll(
                pair => new Constraint { a = pair[0], b = pair[1], kind = "brace", min = 1, max = 1 }
            )),
            Js.Spread(LIMITS),
        };

        /// <summary>Particles joined by a bone to each particle (impulses spread half to these).</summary>
        public static readonly List<List<double>> NEIGHBOURS = Js.Range<List<double>>(
            PARTICLE_COUNT,
            (_, i) => BONES.FlatMap(
                pair => pair[0] == i
                    ? new List<double> { pair[1] }
                    : pair[1] == i ? new List<double> { pair[0] } : new List<double>()
            )
        );

        /// <summary>Particle positions for a skeleton. Head and feet sit on their bone axes (see ragdollSkeleton).</summary>
        public static double[] ParticlesFromSkeleton(Skeleton s)
        {
            var @out = new double[(int)(PARTICLE_COUNT * 3)];
            void Set(double i, Vec3 v)
            {
                @out[(int)(i * 3)] = v.x;
                @out[(int)(i * 3 + 1)] = v.y;
                @out[(int)(i * 3 + 2)] = v.z;
            }
            Vec3 Off(Joint j, double y)
            {
                var o = SkeletonRules.Apply(j.R, new Vec3 { x = 0, y = y * SkeletonRules.BODY_SCALE, z = 0 });
                return new Vec3 { x = j.p.x + o.x, y = j.p.y + o.y, z = j.p.z + o.z };
            }
            Set(P.head, Off(s.neck, SkeletonRules.RIG.headY));
            Set(P.neck, s.neck.p);
            Set(P.pelvis, s.hips.p);
            Set(P.shoulderL, s.shoulderL.p);
            Set(P.elbowL, s.elbowL.p);
            Set(P.handL, s.handL.p);
            Set(P.shoulderR, s.shoulderR.p);
            Set(P.elbowR, s.elbowR.p);
            Set(P.handR, s.handR.p);
            Set(P.hipL, s.hipL.p);
            Set(P.kneeL, s.kneeL.p);
            Set(P.footL, Off(s.kneeL, -SkeletonRules.RIG.shin));
            Set(P.hipR, s.hipR.p);
            Set(P.kneeR, s.kneeR.p);
            Set(P.footR, Off(s.kneeR, -SkeletonRules.RIG.shin));
            return @out;
        }

        public static double ParticleDistance(double[] pos, double a, double b)
        {
            return V8.Hypot(
                pos[(int)(a * 3)] - pos[(int)(b * 3)],
                pos[(int)(a * 3 + 1)] - pos[(int)(b * 3 + 1)],
                pos[(int)(a * 3 + 2)] - pos[(int)(b * 3 + 2)]
            );
        }

        /// <summary>
        /// Builds a ragdoll from the animated body at this tick (`now`) and the previous tick (`prev`),
        /// so the body carries on moving instead of freezing when it goes limp.
        /// </summary>
        public static Ragdoll CreateRagdoll(Skeleton now, Skeleton prev, RagdollStyle style)
        {
            var pos = ParticlesFromSkeleton(now);
            var before = ParticlesFromSkeleton(prev);
            var h = TICK / SUBSTEPS;
            var p = new double[pos.Length];
            for (int i = 0; i < PARTICLE_COUNT; i++)
            {
                var vx = (pos[i * 3] - before[i * 3]) / TICK;
                var vy = (pos[i * 3 + 1] - before[i * 3 + 1]) / TICK;
                var vz = (pos[i * 3 + 2] - before[i * 3 + 2]) / TICK;
                var sp = V8.Hypot(vx, vy, vz);
                if (sp > style.maxSpeed)
                {
                    var k = style.maxSpeed / sp;
                    vx *= k;
                    vy *= k;
                    vz *= k;
                }
                p[i * 3] = pos[i * 3] - vx * h;
                p[i * 3 + 1] = pos[i * 3 + 1] - vy * h;
                p[i * 3 + 2] = pos[i * 3 + 2] - vz * h;
            }
            var rest = new double[CONSTRAINTS.Count];
            var @ref = new double[CONSTRAINTS.Count];
            CONSTRAINTS.ForAll(
                (c, i) =>
                {
                    rest[(int)i] = ParticleDistance(pos, c.a, c.b);
                    if (c.chain == null) @ref[(int)i] = rest[(int)i];
                    else
                    {
                        var path = new List<double> { c.a, Js.Spread(c.chain.FindAll(k => k >= 0)), c.b };
                        double sum = 0;
                        for (int k = 1; k < path.Count; k++) sum += ParticleDistance(pos, path[k - 1], path[k]);
                        @ref[(int)i] = sum;
                    }
                }
            );
            return new Ragdoll {
                pos = pos,
                prev = p,
                rest = rest,
                @ref = @ref,
                style = style,
                stiffUntil = 0,
                sleeping = false,
                calmTime = 0,
                handsBehind = false,
                drive = null,
                limp = new byte[(int)PARTICLE_COUNT],
                settledOnce = false,
                lastTick = pos.Slice(),
            };
        }

        /// <summary>The shape he is in now is the shape a rigid body holds from here on.</summary>
        public static void LockShape(Ragdoll rd)
        {
            CONSTRAINTS.ForAll(
                (c, i) =>
                {
                    if (c.kind == "limit") rd.rest[(int)i] = ParticleDistance(rd.pos, c.a, c.b);
                }
            );
        }
    }
}
