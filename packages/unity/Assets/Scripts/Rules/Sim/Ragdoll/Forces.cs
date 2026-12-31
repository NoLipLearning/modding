// From packages/sim/src/ragdoll/forces.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class RagdollForces
    {
        internal static readonly double H = RagdollBody.TICK / RagdollBody.SUBSTEPS;

        internal static void Kick(Ragdoll rd, double i, Vec3 d, double speed)
        {
            rd.prev[(int)(i * 3)] -= d.x * speed * H;
            rd.prev[(int)(i * 3 + 1)] -= d.y * speed * H;
            rd.prev[(int)(i * 3 + 2)] -= d.z * speed * H;
        }

        /// <summary>Adds `speed` m/s along `dir` at one particle and half of it to its bone neighbours. Wakes the body.</summary>
        public static void ApplyImpulse(Ragdoll rd, double particle, Vec3 dir, double speed)
        {
            var l = V8.Hypot(dir.x, dir.y, dir.z);
            if (!(l > 1e-9) || !Js.IsFinite(speed)) return;
            var d = new Vec3 { x = dir.x / l, y = dir.y / l, z = dir.z / l };
            rd.sleeping = false;
            rd.calmTime = 0;
            Kick(rd, particle, d, speed);
            foreach (var n in RagdollBody.NEIGHBOURS.At(particle) ?? new List<double>()) Kick(rd, n, d, speed / 2);
        }

        /// <summary>Pushes every particle by `speed` along `dir` (whole-body share of a hit).</summary>
        public static void PushBody(Ragdoll rd, Vec3 dir, double speed)
        {
            var l = V8.Hypot(dir.x, dir.y, dir.z);
            if (!(l > 1e-9) || !Js.IsFinite(speed)) return;
            rd.sleeping = false;
            rd.calmTime = 0;
            for (int i = 0; i < (double)rd.pos.Length / 3; i++)
                Kick(rd, i, new Vec3 { x = dir.x / l, y = dir.y / l, z = dir.z / l }, speed);
        }

        internal static readonly List<double> LIMBS = new List<double> {
            RagdollBody.P.head,
            RagdollBody.P.elbowL,
            RagdollBody.P.handL,
            RagdollBody.P.elbowR,
            RagdollBody.P.handR,
            RagdollBody.P.kneeL,
            RagdollBody.P.footL,
            RagdollBody.P.kneeR,
            RagdollBody.P.footR,
        };

        /// <summary>Small random jolts on the head and limbs (taser spasms).</summary>
        public static void Twitch(Ragdoll rd, Rng rng, double strength)
        {
            rd.sleeping = false;
            rd.calmTime = 0;
            foreach (var i in LIMBS.Each())
            {
                var d = new Vec3 { x = rng.Range(-1, 1), y = rng.Range(-0.3, 1), z = rng.Range(-1, 1) };
                var l = Js.Or(V8.Hypot(d.x, d.y, d.z), 1);
                Kick(rd, i, new Vec3 { x = d.x / l, y = d.y / l, z = d.z / l }, strength * rng.Range(0.3, 1));
            }
        }

        /// <summary>How far each part shakes (m) when the current runs through it. The trunk only buzzes.</summary>
        internal static readonly List<List<double>> SHAKES = new List<List<double>> {
            new List<double> { RagdollBody.P.handL, 0.022 },
            new List<double> { RagdollBody.P.handR, 0.022 },
            new List<double> { RagdollBody.P.elbowL, 0.014 },
            new List<double> { RagdollBody.P.elbowR, 0.014 },
            new List<double> { RagdollBody.P.footL, 0.016 },
            new List<double> { RagdollBody.P.footR, 0.016 },
            new List<double> { RagdollBody.P.kneeL, 0.01 },
            new List<double> { RagdollBody.P.kneeR, 0.01 },
            new List<double> { RagdollBody.P.head, 0.01 },
            new List<double> { RagdollBody.P.shoulderL, 0.007 },
            new List<double> { RagdollBody.P.shoulderR, 0.007 },
        };

        /// <summary>Nothing on a tased body moves up faster than this (m/s): he shakes on the ground, he doesn't leave it.</summary>
        internal const double MAX_UP = 0.45;

        /// <summary>
        /// A taser cycle running through the body: every muscle locked and shaking ten to thirteen times a second.
        /// Each part swings to and fro about where it is (this tick's swing takes last tick's back out), and the
        /// swings add up to nothing, so it can't throw him anywhere. It used to kick him upwards thirty times a
        /// second, and he jumped a metre in the air (Eric, Dec 23). `t` is seconds into the cycle, `held` while
        /// his muscles still keep him on his feet (they stop each swing by themselves), `up` the fastest any part
        /// may rise.
        /// </summary>
        public static void Convulse(Ragdoll rd, double t, double power, bool held, double? upGiven = null)
        {
            double up = upGiven ?? MAX_UP;
            rd.sleeping = false;
            rd.calmTime = 0;
            double Swing(double k, double a, double axis, double at)
            {
                var w = 2 * Math.PI * (10 + (k * 3 + axis) % 5 * 0.7);
                return at < 0 ? 0 : a * w * V8.Cos(w * at + k * 2.4 + axis * 1.7);
            }
            var add = SHAKES.Map(
                (pair, k) => new List<double> { 0, 1, 2 }.ConvertAll(
                    x =>
                    {
                        var size = pair[1] * power * (x == 1 ? 0.3 : 1);
                        return Swing(k, size, x, t) - (held ? 0 : Swing(k, size, x, t - RagdollBody.TICK));
                    }
                )
            );
            var mean = new List<double> { 0, 1, 2 }.ConvertAll(
                x => add.Reduce(0d, (n, v) => n + v[(int)x]) / add.Count
            );
            SHAKES.ForAll(
                (pair, k) =>
                {
                    for (int x = 0; x < 3; x++) rd.prev[(int)(pair[0] * 3 + x)] -= (add[(int)k][x] - mean[x]) * H;
                }
            );
            for (int o = 1; o < rd.pos.Length; o += 3) rd.prev[o] = Math.Max(rd.prev[o], rd.pos[o] - up * H);
        }

        /// <summary>
        /// Sets a rigid body going over about the parts it stands on (`on`): `w` radians a second toward (dx, dz),
        /// carried along by (vx, vz).
        /// </summary>
        public static void Topple(Ragdoll rd, double dx, double dz, double w, double vx, double vz, List<double> on)
        {
            double Mid(double x) => on.Reduce(0d, (sum, i) => sum + rd.pos[(int)(i * 3 + x)]) / on.Count;
            var fx = Mid(0);
            var fy = Mid(1);
            var fz = Mid(2);
            for (int o = 0; o < rd.pos.Length; o += 3)
            {
                var y = rd.pos[o + 1] - fy;
                var along = (rd.pos[o] - fx) * dx + (rd.pos[o + 2] - fz) * dz;
                rd.prev[o] = rd.pos[o] - (dx * w * y + vx) * H;
                rd.prev[o + 1] = rd.pos[o + 1] + w * along * H;
                rd.prev[o + 2] = rd.pos[o + 2] - (dz * w * y + vz) * H;
            }
        }

        /// <summary>Sets the whole body turning on the spot, `w` radians a second.</summary>
        public static void Twirl(Ragdoll rd, double w)
        {
            var px = rd.pos[(int)(RagdollBody.P.pelvis * 3)];
            var pz = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)];
            for (int o = 0; o < rd.pos.Length; o += 3)
            {
                rd.prev[o] -= (rd.pos[o + 2] - pz) * w * H;
                rd.prev[o + 2] += (rd.pos[o] - px) * w * H;
            }
        }

        /// <summary>
        /// Turns the whole body over in the air, about its own middle: `w` radians a second, head first toward (dx, dz),
        /// and `twist` radians a second about the upright.
        /// </summary>
        public static void Cartwheel(Ragdoll rd, double dx, double dz, double w, double twist = 0)
        {
            var n = (double)rd.pos.Length / 3;
            var mid = new List<double> { 0, 1, 2 }.ConvertAll(
                x => rd.pos.Reduce(0d, (sum, v, o) => o % 3 == x ? sum + v : sum) / n
            );
            rd.sleeping = false;
            rd.calmTime = 0;
            for (int o = 0; o < rd.pos.Length; o += 3)
            {
                var y = rd.pos[o + 1] - mid[1];
                var along = (rd.pos[o] - mid[0]) * dx + (rd.pos[o + 2] - mid[2]) * dz;
                rd.prev[o] -= (dx * w * y + twist * (rd.pos[o + 2] - mid[2])) * H;
                rd.prev[o + 1] += w * along * H;
                rd.prev[o + 2] -= (dz * w * y - twist * (rd.pos[o] - mid[0])) * H;
            }
        }

        /// <summary>Draws the motion of some parts (all of them: null) toward a wanted speed (m/s), `k` of the way each tick.</summary>
        public static void Steer(Ragdoll rd, List<double> parts, double k, Func<double, IStagePieceOff> want)
        {
            if (k <= 0) return;
            rd.sleeping = false;
            rd.calmTime = 0;
            foreach (var i in parts ?? Js.Range<double>((double)rd.pos.Length / 3, (_, n) => n))
            {
                var v = want(i);
                if (v == null) continue;
                new List<double?> { v.x, v.y, v.z }.ForAll(
                    (to, x) =>
                    {
                        var o = i * 3 + x;
                        if (to != null) rd.prev[(int)o] -= (to.Value * H - (rd.pos[(int)o] - rd.prev[(int)o])) * k;
                    }
                );
            }
        }

        /// <summary>Rolls a lying body over the ground about its own length, `w` radians a second.</summary>
        public static void LogRoll(Ragdoll rd, double w, double k)
        {
            double At(double i, double x) => rd.pos[(int)(i * 3 + x)];
            var a = new List<double> { 0, 1, 2 }.ConvertAll(
                x => At(RagdollBody.P.neck, x) - (At(RagdollBody.P.kneeL, x) + At(RagdollBody.P.kneeR, x)) / 2
            );
            var l = V8.Hypot(a[0], a[2]);
            if (l < 0.2) return;
            var ax = a[0] / l;
            var az = a[2] / l;
            var part1 = new List<double> { 0, 1, 2 }.ConvertAll(x => At(RagdollBody.P.pelvis, x));
            var cx = part1[0];
            var cy = part1[1];
            var cz = part1[2];
            // Sideways, off the axis, and the whole of it moves along as it turns.
            Steer(
                rd,
                null,
                k,
                i =>
                {
                    var side = (At(i, 0) - cx) * az - (At(i, 2) - cz) * ax;
                    var up = At(i, 1) - cy;
                    var v = w * (up + 0.17);
                    return (IStagePieceOff)new StagePieceOff { x = az * v, y = -w * side, z = -ax * v };
                }
            );
        }
    }
}
