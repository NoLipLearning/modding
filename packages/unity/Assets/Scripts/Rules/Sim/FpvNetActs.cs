// From packages/sim/src/fpvNetActs.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FlatResult
    {
        public double l;
    }

    public static class FpvNetActs
    {
        /// <summary>
        /// What goes on around somebody in the drone's net. First they blunder about on their feet inside it, then they are
        /// down and fight it: flop like a fish, ride a bicycle that isn't there, roll themselves in deeper, sit up and wear
        /// it as a tent. The other one comes back and tries four ways to get it off, none of them good: heave at it, run
        /// round and unwind it, drag them along by the ankles, and a foot on them and pull.
        /// </summary>
        public static readonly List<string> RESCUES = new List<string> { "haul", "unwind", "legs", "boot" };

        /// <summary>Seconds one try takes, and how many it takes.</summary>
        public const double TRY_S = 1.4;

        public const double TRIES = 2;

        /// <summary>On their feet in it before they go over, and blind under it when it lands on the wrong one (seconds).</summary>
        public const double TANGLE_S = 1.25;

        public const double HOOD_S = 2;

        /// <summary>Running on in it, and then off with it over the head in one go (seconds).</summary>
        public const double NETRUN_S = 2;

        public const double PEEL_S = 1.1;

        /// <summary>In a net and still on their feet, running.</summary>
        public static bool RunsInNet(string m) => m == "netrun" || m == "peel";

        /// <summary>Each way of fighting it lasts this long.</summary>
        internal const double FIT_S = 1.7;

        /// <summary>Pulls per second (radians).</summary>
        internal const double PULL = 7;

        public static double PullAt(double t) => (1 - V8.Cos(t * PULL)) / 2;

        internal static readonly List<double> TENT = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.24,
                ["spineX"] = 0.25,
                ["headX"] = -0.1,
                ["hipLx"] = -1.35,
                ["kneeL"] = 0.5,
                ["hipRx"] = -1.35,
                ["kneeR"] = 0.5,
                ["shLx"] = -2.5,
                ["shLz"] = 0.5,
                ["elL"] = -0.5,
                ["shRx"] = -2.5,
                ["shRz"] = -0.5,
                ["elR"] = -0.5,
            }
        );

        internal static Vec3 At(Ragdoll rd, double i) =>
            new Vec3 { x = rd.pos[(int)(i * 3)], y = rd.pos[(int)(i * 3 + 1)], z = rd.pos[(int)(i * 3 + 2)] };

        internal static Vec3 Feet(Ragdoll rd)
        {
            var a = At(rd, RagdollBody.P.footL);
            var b = At(rd, RagdollBody.P.footR);
            return new Vec3 { x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = (a.z + b.z) / 2 };
        }

        /// <summary>One step from `a` toward `b`, flat.</summary>
        internal static FlatResult Flat(Vec3 a, Vec3 b)
        {
            var l = V8.Hypot(b.x - a.x, b.z - a.z);
            return l > 1e-4
                ? new FlatResult { x = (b.x - a.x) / l, z = (b.z - a.z) / l, l = l }
                : new FlatResult { x = 0, z = 1, l = 0 };
        }

        /// <summary>Moves the body of whoever lies in a net this tick (acting as them). False when they are not in one.</summary>
        public static bool NetBody(World world, Ragdoll rd)
        {
            var f = world.fpv;
            var i = world.si;
            var r = i < 2 ? f?.runners.At(i) : null;
            if (f == null || !Js.Truthy(r?.net)) return false;
            rd.drive = null;
            rd.sleeping = false;
            rd.calmTime = 0;
            var mate = f.runners[(int)(1 - i)];
            if (mate.mode == "help")
                Pulled(world, rd, RESCUES[(int)mate.v], world.t - mate.at, FpvRules.Who(world, 1 - i).pos);
            else Fit(world, rd, world.t - r.net - TANGLE_S - 0.5, r.fit);
            return true;
        }

        /// <summary>Fighting it alone.</summary>
        internal static void Fit(World world, Ragdoll rd, double t, double first)
        {
            if (t < 0) return;
            Strain(world, rd, t);
            var k = (first + Math.Floor(t / FIT_S)) % 4;
            var u = t % FIT_S;
            var floor = SharedTerrain.HeightAt(
                world.level,
                rd.pos[(int)(RagdollBody.P.pelvis * 3)],
                rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)]
            );
            // A breath between two of them.
            if (u > FIT_S - 0.25) return;
            if (k != 3 && rd.pos[(int)(RagdollBody.P.head * 3 + 1)] > floor + 0.5)
            {
                // Still sitting up from the tent: over sideways, or they stay folded up like a parked chair.
                var s = V8.Sin(world.driver.yaw + 1.3);
                var c = V8.Cos(world.driver.yaw + 1.3);
                RagdollForces.Steer(
                    rd,
                    new List<double> {
                        RagdollBody.P.head,
                        RagdollBody.P.neck,
                        RagdollBody.P.shoulderL,
                        RagdollBody.P.shoulderR,
                    },
                    0.35,
                    _1 => (IStagePieceOff)new StagePieceOff { x = s * 2.2, y = -1.2, z = c * 2.2 }
                );
            }
            else if (k == 0)
            {
                // A fish on a deck: both ends up, then the middle.
                var ends = V8.Sin(u * 11) > 0;
                IStagePieceOff Up(double i) =>
                    rd.pos[(int)(i * 3 + 1)] < floor + 0.55
                        ? (IStagePieceOff)new StagePieceOff { x = null, y = 1.9, z = null }
                        : null;
                RagdollForces.Steer(
                    rd,
                    ends
                        ? new List<double> {
                            RagdollBody.P.head,
                            RagdollBody.P.neck,
                            RagdollBody.P.kneeL,
                            RagdollBody.P.kneeR,
                            RagdollBody.P.footL,
                            RagdollBody.P.footR,
                        }
                        : new List<double> { RagdollBody.P.pelvis, RagdollBody.P.hipL, RagdollBody.P.hipR },
                    0.22,
                    Up
                );
            }
            else if (k == 1)
            {
                // Legs going round and round.
                var along = Flat(At(rd, RagdollBody.P.neck), At(rd, RagdollBody.P.pelvis));
                Vec3 Turn(double i)
                {
                    var a = u * 15 + (i == RagdollBody.P.footR || i == RagdollBody.P.kneeR ? Math.PI : 0);
                    var v = i == RagdollBody.P.kneeL || i == RagdollBody.P.kneeR ? 1.6 : 2.8;
                    var low = rd.pos[(int)(i * 3 + 1)] < floor + 0.2 ? 1.2 : 0;
                    return new Vec3 {
                        x = along.x * V8.Cos(a) * v,
                        y = V8.Sin(a) * v * 0.8 + low,
                        z = along.z * V8.Cos(a) * v,
                    };
                }
                RagdollForces.Steer(
                    rd,
                    new List<double> {
                        RagdollBody.P.kneeL,
                        RagdollBody.P.footL,
                        RagdollBody.P.kneeR,
                        RagdollBody.P.footR,
                    },
                    0.3,
                    a2 => Turn(a2)
                );
            }
            else if (k == 2)
            {
                // Rolling out of it, which rolls them in. Then the other way.
                RagdollForces.LogRoll(rd, u < FIT_S * 0.55 ? 6.5 : -6.5, 0.22);
            }
            else
            {
                var x = rd.pos[(int)(RagdollBody.P.pelvis * 3)];
                var z = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)];
                var target = RagdollBody.ParticlesFromSkeleton(
                    SkeletonRules.ForwardKinematics(
                        TENT,
                        new Vec3 { x = x, y = floor, z = z },
                        world.driver.yaw + 0.35 * V8.Sin(u * 9)
                    )
                );
                rd.drive = new RagdollDrive { target = target, strength = u < 1.05 ? 0.9 : 0 };
            }
        }

        /// <summary>
        /// Trying to get their hands out: one arm shoves out against the net as far as it goes, shakes there, and the net
        /// snaps it back. Then the other one.
        /// </summary>
        internal static void Strain(World world, Ragdoll rd, double t, double k = 1)
        {
            var neck = At(rd, RagdollBody.P.neck);
            var across = Flat(At(rd, RagdollBody.P.shoulderR), At(rd, RagdollBody.P.shoulderL));
            foreach (var item in new List<List<double>> {
                new List<double> { RagdollBody.P.handL, 1 },
                new List<double> { RagdollBody.P.handR, -1 },
            })
            {
                var hand = item[0];
                var side = item[1];
                var u = (t * 0.95 + (side > 0 ? 0 : 0.5)) % 1;
                var h = At(rd, hand);
                var floor = SharedTerrain.HeightAt(world.level, h.x, h.z);
                // Out to the side and up, or back in to the chest.
                var @out = new Vec3 {
                    x = neck.x + across.x * side * 0.42,
                    y = floor + 0.5,
                    z = neck.z + across.z * side * 0.42,
                };
                var to = u < 0.7 ? @out : new Vec3(neck) { y = neck.y - 0.05 };
                var shake = u > 0.35 && u < 0.7 ? V8.Sin(t * 43) * 0.9 : 0;
                double by = u < 0.7 ? 6 : 11;
                RagdollForces.Steer(
                    rd,
                    new List<double> { hand },
                    0.35 * k,
                    _1 => (IStagePieceOff)new StagePieceOff {
                        x = SharedMath.Clamp((to.x - h.x) * by, -3, 3) + shake * across.x,
                        y = SharedMath.Clamp((to.y - h.y) * by, -3, 3) + shake * 0.6,
                        z = SharedMath.Clamp((to.z - h.z) * by, -3, 3) + shake * across.z,
                    }
                );
            }
        }

        /// <summary>Being helped. `by`: where the helper stands, `t` seconds into this try.</summary>
        internal static void Pulled(World world, Ragdoll rd, string how, double t, Vec3 by)
        {
            var ease = SharedMath.Clamp(t / 0.3, 0, 1);
            var tug = V8.Sin(t * PULL) > 0 ? PullAt(t) : 0;
            var to = Flat(At(rd, RagdollBody.P.pelvis), by);
            if (how != "legs") Strain(world, rd, t, 0.8);
            if (how == "haul")
            {
                // Jerked along, and turned over by every pull like a carpet.
                RagdollForces.LogRoll(rd, 7 * tug * (Js.Truthy(Math.Floor(t * PULL / 6.283) % 2) ? -1 : 1), 0.2 * tug);
                if (to.l > 0.75)
                    RagdollForces.Steer(
                        rd,
                        null,
                        0.16 * tug,
                        _1 => (IStagePieceOff)new StagePieceOff { x = to.x * 2.4, y = null, z = to.z * 2.4 }
                    );
            }
            else if (how == "unwind")
            {
                SpinOnFloor(rd, 6.5 * ease);
            }
            else if (how == "legs")
            {
                // The ankles are up at the helper's waist, and the rest comes along behind.
                var hold = new Vec3 { x = by.x - to.x * 0.42, y = by.y + 0.5, z = by.z - to.z * 0.42 };
                Vec3 Pull(double i)
                {
                    var p = At(rd, i);
                    double k = 7;
                    var side = i == RagdollBody.P.footL ? 0.07 : -0.07;
                    return new Vec3 {
                        x = SharedMath.Clamp((hold.x + to.z * side - p.x) * k, -3.5, 3.5),
                        y = SharedMath.Clamp((hold.y - p.y) * k, -3, 3),
                        z = SharedMath.Clamp((hold.z - to.x * side - p.z) * k, -3.5, 3.5),
                    };
                }
                RagdollForces.Steer(
                    rd,
                    new List<double> { RagdollBody.P.footL, RagdollBody.P.footR },
                    0.6 * ease,
                    a2 => Pull(a2)
                );
                // Both hands scrabbling at the ground.
                IStagePieceOff Claw(double i) =>
                    new StagePieceOff {
                        x = -to.x * V8.Sin(t * 16 + i) * 2,
                        y = null,
                        z = -to.z * V8.Sin(t * 16 + i) * 2,
                    };
                RagdollForces.Steer(rd, new List<double> { RagdollBody.P.handL, RagdollBody.P.handR }, 0.2, Claw);
            }
            else
            {
                // Up by the net, and dropped again.
                var top = by.y + 0.62;
                IStagePieceOff Lift(double i) =>
                    rd.pos[(int)(i * 3 + 1)] < top
                        ? (IStagePieceOff)new StagePieceOff { x = null, y = 2.6, z = null }
                        : null;
                RagdollForces.Steer(
                    rd,
                    new List<double> {
                        RagdollBody.P.head,
                        RagdollBody.P.neck,
                        RagdollBody.P.shoulderL,
                        RagdollBody.P.shoulderR,
                    },
                    0.4 * tug,
                    Lift
                );
            }
        }

        /// <summary>Round and round on the spot, on whatever side they lie.</summary>
        internal static void SpinOnFloor(Ragdoll rd, double w)
        {
            var px = rd.pos[(int)(RagdollBody.P.pelvis * 3)];
            var pz = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)];
            RagdollForces.Steer(
                rd,
                null,
                0.3,
                i => (IStagePieceOff)new StagePieceOff {
                    x = (rd.pos[(int)(i * 3 + 2)] - pz) * w,
                    y = null,
                    z = -(rd.pos[(int)(i * 3)] - px) * w,
                }
            );
        }

        /// <summary>How far the body reaches from its middle that way (m): nobody stands in the one they are helping.</summary>
        internal static double Reach(Ragdoll rd, Vec3 mid, XZ way)
        {
            var far = 0.3;
            for (int o = 0; rd != null
            && o < rd.pos.Length; o += 3)
            {
                var x = rd.pos[o] - mid.x;
                var z = rd.pos[o + 2] - mid.z;
                // Only what lies in the way, not an arm out to the side.
                if (Math.Abs(x * way.z - z * way.x) < 0.35) far = Math.Max(far, x * way.x + z * way.z);
            }
            return far;
        }

        /// <summary>Where the helper goes during a try (acting as them), and which way they look.</summary>
        public static double HelperWalk(World world, Fpv f, double i)
        {
            var r = f.runners[(int)i];
            var d = world.driver;
            var you = FpvRules.Who(world, 1 - i);
            var rd = you.ragdoll;
            var mid = rd != null ? At(rd, RagdollBody.P.pelvis) : you.pos;
            var t = world.t - r.at;
            var how = RESCUES[(int)r.v];
            double Look() => V8.Atan2(mid.x - d.pos.x, mid.z - d.pos.z);
            d.pathAt = Math.Min(d.pathAt, world.t);
            if (how == "unwind")
            {
                var a = V8.Atan2(d.pos.x - mid.x, d.pos.z - mid.z) + 0.6;
                var to = new Vec3 { x = mid.x + V8.Sin(a) * 1.25, y = 0, z = mid.z + V8.Cos(a) * 1.25 };
                return DriverActions.Chase(world, to, 4.4);
            }
            Vec3 to1 = null;
            if (how == "boot")
            {
                var off = Flat(mid, d.pos);
                var far = Reach(rd, mid, off) + 0.34;
                to1 = new Vec3 { x = mid.x + off.x * far, y = 0, z = mid.z + off.z * far };
            }
            else
            {
                var end = rd != null ? Feet(rd) : mid;
                var @out = Flat(mid, how == "legs" && t < 0.35 ? end : d.pos);
                // Dragging: always a step further back than the body has come.
                var far = how == "legs" ? (t < 0.35 ? 0.95 : 1.45) : Reach(rd, mid, @out) + 0.42 + 0.2 * PullAt(t);
                to1 = new Vec3 { x = mid.x + @out.x * far, y = 0, z = mid.z + @out.z * far };
            }
            if (SharedMath.Dist2d(d.pos, to1) > 0.08)
                DriverActions.Chase(world, to1, how == "legs" && t > 0.35 ? 1.7 : 3.4);
            return Look();
        }

        /// <summary>Blundering about in it on their feet (acting as them): the way they were going, and never straight.</summary>
        public static double Blunder(World world, double speed, double swerve)
        {
            var d = world.driver;
            var yaw = d.yaw + swerve * V8.Sin(world.t * 5.2);
            var to = new Vec3 { x = d.pos.x + V8.Sin(yaw) * 0.8, y = 0, z = d.pos.z + V8.Cos(yaw) * 0.8 };
            d.pathAt = Math.Min(d.pathAt, world.t);
            return DriverActions.Chase(world, to, speed);
        }
    }
}
