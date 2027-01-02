// From packages/sim/src/ragdoll/tase.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class TaseFalls
    {
        public double way;
        public string via;
        public double? spin;
    }

    /// <summary>One taser cycle in a body.</summary>
    public sealed partial class TaseRun
    {
        public string fall;
        /// <summary>When it began for the fall, and for the shaking (another cycle starts only the shaking again).</summary>
        public double at;
        public double zap;
        /// <summary>Seconds locked on their feet, and then on their knees or their backside.</summary>
        public double @lock;
        public double low;
        public double yaw;
        /// <summary>Which way they go over (world), how fast it starts (radians a second) and how fast they turn.</summary>
        public double way;
        public double speed;
        public double spin;
        public List<double> pose;
        /// <summary>The pose they drop to first, if they do.</summary>
        public List<double> lowPose;
        public double vx;
        public double vz;
        public bool over;
        /// <summary>The shape they locked in, and which way up that is by now (`holdShape` in solver.ts).</summary>
        public List<double> shape;
        public List<double> turn;
        /// <summary>Was propped up against something, and is sliding down it.</summary>
        public bool? slid;
        /// <summary>What they do before they go over (`RagdollTase.ACTS`), if anything.</summary>
        public string act;
    }

    /// <summary>Whoever it is, as they were when the probes landed.</summary>
    public sealed partial class Shocked
    {
        public string id;
        public double yaw;
        public List<double> pose;
        public double vx;
        public double vz;
        /// <summary>On the ground already: they lock as they lie.</summary>
        public bool lying;
    }

    public static class RagdollTase
    {
        /// <summary>
        /// The taser on a limp body, whoever's it is: suspects (`control.ts`) and everyone else (`bodies.ts`). The
        /// rule is the same for all of them, every time (see `tased.ts`): locked, shaking, over, shaking on the
        /// ground. How it LOOKS is dealt from a deck, so no two in a row are alike (Eric, Dec 23: "dont make every
        /// taser fall the same", "remember funny comes from the ragdolls").
        /// </summary>
        public static readonly Table<TaseFalls> TASE_FALLS = new Table<TaseFalls> {
            ["back"] = new TaseFalls { way = Math.PI },
            ["face"] = new TaseFalls { way = 0 },
            ["left"] = new TaseFalls { way = Math.PI / 2 },
            ["right"] = new TaseFalls { way = -Math.PI / 2 },
            ["knees"] = new TaseFalls { way = 0, via = "knees" },
            ["seat"] = new TaseFalls { way = Math.PI, via = "seat" },
            ["spin"] = new TaseFalls { way = 0, spin = 5.5 },
        };

        internal static readonly List<string> DECK = TASE_FALLS.Keys();

        /// <summary>The most a runner is carried along (m/s).</summary>
        internal const double CARRY = 2.6;

        /// <summary>Getting from their feet to their knees or their backside (s).</summary>
        internal const double DROP_S = 0.3;

        /// <summary>How long going over may take (s) before the body counts as down.</summary>
        internal const double GOING_OVER = 1.3;

        /// <summary>Not lying down yet: the head is this high (m).</summary>
        internal const double PROPPED = 0.45;

        /// <summary>Where the arms lock (indexes of a pose: shoulders 6, 7, 9, 10, elbows 8, 11).</summary>
        internal static readonly List<Action<List<double>, List<double>, bool>> ARMS = new List<Action<List<double>, List<double>, bool>> {
            ((_1, _2, _3) =>
            {
            }),
            ((p, _4, _5) => (p[6], p[7], p[8], p[9], p[10], p[11]) = (0.1, 0.1, -0.08, 0.1, -0.1, -0.08)),
            ((p, _, onFace) =>
            {
                var up = onFace ? -2.9 : -1.45;
                (p[6], p[7], p[8], p[9], p[10], p[11]) = (up, 0.08, -0.08, up, -0.08, -0.08);
            }),
            ((p, _6, _7) => (p[6], p[7], p[8]) = (-0.4, 1.5, -0.1)),
            ((p, from, _8) =>
            {
                for (int i = 6; i < 12; i++) p.Put(i, from.At(i) ?? p[i]);
            }),
        };

        /// <summary>
        /// Before going over, now and then (Eric, Jan 2: "could be a little bit more funny but not too much"). All of
        /// it stiff as a board and with both feet on the ground:
        ///  - timber: leans slowly the wrong way, like a felled tree, and then goes over the other way;
        ///  - teeter: rocks to and fro, further each time;
        ///  - waddle: shuffles ahead a few steps like a penguin.
        /// </summary>
        internal static readonly List<string> ACTS = new List<string> { "timber", "teeter", "waddle" };

        /// <summary>A few sillier ways to lock the arms, for the wilder falls.</summary>
        internal static readonly List<Action<List<double>>> SILLY = new List<Action<List<double>>> {
            // A scarecrow.
            p => (p[6], p[7], p[8], p[9], p[10], p[11]) = (0, 1.45, -0.08, 0, -1.45, -0.08),
            // Hailing a cab.
            p => (p[6], p[7], p[8], p[9], p[10], p[11]) = (0.1, 0.1, -0.08, -2.8, -0.12, -0.08),
            // Half a robot: one forearm up, one straight ahead.
            p => (p[6], p[7], p[8], p[9], p[10], p[11]) = (-1.4, 0.25, -1.5, 0.05, -0.15, -1.5),
            // Hands on the hips, cross with somebody.
            p => (p[6], p[7], p[8], p[9], p[10], p[11]) = (0.45, 1.1, -1.25, 0.45, -1.1, -1.25),
        };

        /// <summary>How far they lean (radians) `s` seconds into an act of `all` seconds, toward where they will fall. A waddle leans sideways.</summary>
        internal static double Lean(string act, double s, double all)
        {
            var u = Math.Max(0, Math.Min(1, s / all));
            if (act == "timber")
                return u < 0.7 ? -0.17 * V8.Sin(Math.PI / 2 * u / 0.7) : -0.17 + 0.27 * (u - 0.7) / 0.3;
            if (act == "teeter") return 0.17 * u * V8.Sin(2 * Math.PI * 1.75 * u + Math.PI / 2);
            return 0.11 * Math.Min(1, 4 * Math.Min(u, 1 - u)) * V8.Sin(2 * Math.PI * 2.6 * s);
        }

        /// <summary>Leans a standing body over its own feet, a stiff board, toward (dx, dz). The lower foot stays on the ground.</summary>
        internal static void Tip(double[] to, double x, double y, double z, double dx, double dz, double a)
        {
            double Low() => Math.Min(to[(int)(RagdollBody.P.footL * 3 + 1)], to[(int)(RagdollBody.P.footR * 3 + 1)]);
            var (sin, cos, was) = (V8.Sin(a), V8.Cos(a), Low());
            for (int o = 0; o < to.Length; o += 3)
            {
                var up = to[o + 1] - y;
                var along = (to[o] - x) * dx + (to[o + 2] - z) * dz;
                var far = along * cos + up * sin - along;
                to[o] += dx * far;
                to[o + 1] = y + up * cos - along * sin;
                to[o + 2] += dz * far;
            }
            var sunk = was - Low();
            for (int o = 1; o < to.Length; o += 3) to[o] += sunk;
        }

        /// <summary>The current is off and they are slack, and then one leg still has something to say.</summary>
        public static void LastKick(Ragdoll rd)
        {
            var left = rd.late.Value % 0.02 < 0.01;
            rd.late = null;
            var (hip, knee, foot) = left
                ? (RagdollBody.P.hipL, RagdollBody.P.kneeL, RagdollBody.P.footL)
                : (RagdollBody.P.hipR, RagdollBody.P.kneeR, RagdollBody.P.footR);
            if (rd.limp[(int)knee] != 0 || rd.limp[(int)foot] != 0) return;
            // Out along the shin, and up a little.
            var d = new Vec3 {
                x = rd.pos[(int)(foot * 3)] - rd.pos[(int)(hip * 3)],
                y = 0,
                z = rd.pos[(int)(foot * 3 + 2)] - rd.pos[(int)(hip * 3 + 2)],
            };
            var l = V8.Hypot(d.x, d.z);
            if (l < 0.05) return;
            d = new Vec3 { x = d.x / l * 0.5, y = 0.85, z = d.z / l * 0.5 };
            rd.calmTime = 0;
            RagdollForces.Kick(rd, knee, d, 1.7);
            RagdollForces.Kick(rd, foot, d, 3.2);
        }

        /// <summary>Shuffled the same way on every machine: each deck deals every fall once, and never the last one twice running.</summary>
        public static string DealFall(double seed, double n)
        {
            List<string> Deck(double d)
            {
                var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(seed, Js.Imul(d + 1, 2654435761d)), 0));
                var @out = DECK.Slice();
                for (int i = @out.Count - 1; i > 0; i--)
                {
                    var j = Math.Floor(rng.Next() * (i + 1));
                    (@out[i], @out[(int)j]) = (@out[(int)j], @out[i]);
                }
                return @out;
            }
            var d1 = Math.Floor(n / DECK.Count);
            var now = Deck(d1);
            var before = d1 > 0 ? Deck(d1 - 1) : new List<string>();
            if (now.At(0) == before.FromEnd(1)) (now[0], now[1]) = (now[1], now[0]);
            return now[(int)(n % DECK.Count)];
        }

        /// <summary>The probes land. The body is one already, standing as they stood.</summary>
        public static void Shock(World w, Ragdoll rd, Shocked who)
        {
            rd.limp.Fill(0);
            rd.sleeping = false;
            // Wires in them while they are still on their feet from the last cycle: it goes on where it was.
            if (rd.tased != null && !rd.tased.over)
            {
                rd.tased.zap = w.t;
                return;
            }
            var n = w.tases ?? 0;
            var rng = RngRules.CreateRng(
                Js.Ushr(Js.Xor32(Js.Xor32(w.seed, Js.Imul(n + 1, 2246822507d)), Unsteady.SeedOf(who.id)), 0)
            );
            if (!who.lying) w.tases = n + 1;
            var fall = DealFall(w.seed, n);
            var f = TASE_FALLS[fall];
            double side = rng.Next() < 0.5 ? -1 : 1;
            var pose = TasedRules.LockedPose(who.pose);
            // One who was kneeling or crouching goes over as he is.
            var low = Js.Truthy(f.via) && (who.pose.At(0) ?? 1) > 0.8 && !who.lying ? f.via : null;
            rng.Pick(ARMS)(pose, who.pose, f.way == 0);
            List<double> lowPose = null;
            if (Js.Truthy(low))
            {
                lowPose = pose.Slice();
                if (low == "knees")
                    (lowPose[0], lowPose[13], lowPose[15]) = (SkeletonRules.POSES["kneel"][0], 1.57, 1.57);
                else
                {
                    // Leaning back already.
                    (lowPose[0], lowPose[1]) = (0.16, -0.3);
                    (lowPose[12], lowPose[13], lowPose[14], lowPose[15]) = (-1.5, 0, -1.5, 0);
                }
            }
            var go = V8.Hypot(who.vx, who.vz);
            var k = Math.Min(1, CARRY / Math.Max(CARRY, go));
            // Now and then somebody stands there a good while longer, thinking about it.
            var frozen = rng.Next() < 0.25 ? rng.Range(0.35, 0.6) : 0;
            rd.tased = new TaseRun {
                fall = fall,
                at = w.t,
                zap = w.t,
                @lock = who.lying ? 0 : rng.Range(0.35, 0.65) + (Js.Truthy(low) ? 0 : frozen),
                low = Js.Truthy(low) ? DROP_S + rng.Range(0.15, 0.45) : 0,
                yaw = who.yaw,
                way = who.yaw + f.way + (Js.Truthy(f.spin) ? rng.Range(0, 2 * Math.PI) : rng.Range(-0.3, 0.3)),
                speed = who.lying ? 0 : rng.Range(1.3, 2.1) * (low == "seat" ? 1.8 : 1),
                spin = (f.spin ?? rng.Range(0, 0.8)) * side,
                pose = pose,
                lowPose = lowPose != null ? lowPose : null,
                vx = who.vx * k,
                vz = who.vz * k,
                over = false,
                turn = new List<double> { 0, 0, 0, 1 },
            };
            if (!Mayhem.On || who.lying) return;
            // (Drawn last, so that the rest falls the way it always did.)
            if (rng.Next() < 0.4) rng.Pick(SILLY)(pose);
            if (lowPose != null || Js.Truthy(f.spin) || go > 1 || (who.pose.At(0) ?? 1) < 0.8 || rng.Next() < 0.35) return;
            rd.tased.act = rng.Pick(ACTS);
            rd.tased.@lock = rng.Range(0.95, 1.25);
        }

        /// <summary>The shape a body has now: where each of its stiff parts is, from their middle.</summary>
        internal static List<double> ShapeOf(Ragdoll rd)
        {
            var at = RagdollSolver.RIGID.ConvertAll(
                i => new List<double> { 0, 1, 2 }.ConvertAll(x => rd.pos[(int)(i * 3 + x)])
            );
            var mid = new List<double> { 0, 1, 2 }.ConvertAll(
                x => at.Reduce(0d, (sum, p) => sum + p[(int)x]) / at.Count
            );
            return at.FlatMap(p => p.Map((v, x) => v - mid[(int)x]));
        }

        /// <summary>Whether it has them on the ground by now: a stiff body lying down needs less work to stay stiff.</summary>
        public static bool Landed(TaseRun z, double t) => t > z.at + z.@lock + z.low + GOING_OVER;

        /// <summary>The current stops: they go slack.</summary>
        public static void Release(Ragdoll rd, double t)
        {
            // Once on the ground and quiet, one last kick.
            if (Mayhem.On && rd.tased?.over == true && Landed(rd.tased, t)) rd.late = t + 0.3 + rd.tased.@lock * 0.2;
            rd.tased = null;
            rd.drive = null;
            rd.stiffUntil = Math.Min(rd.stiffUntil, t);
        }

        /// <summary>Down and shaking, they stay where they fell: a stiff body would shiver itself across the road.</summary>
        internal static void StayPut(Ragdoll rd)
        {
            var n = (double)rd.pos.Length / 3;
            foreach (var x in new List<double> { 0, 2 })
            {
                double drift = 0;
                for (double o = x; o < rd.pos.Length; o += 3) drift += (rd.pos[(int)o] - rd.prev[(int)o]) / n;
                for (double o = x; o < rd.pos.Length; o += 3) rd.prev[(int)o] += drift;
            }
        }

        /// <summary>One tick of the current: held up by their own locked muscles, then over they go, then shaking on the ground.</summary>
        public static void ShockStep(World w, Ragdoll rd)
        {
            var z = rd.tased;
            var s = w.t - z.at;
            var run = w.t - z.zap;
            if (run >= TasedRules.TASED.cycle)
            {
                Release(rd, w.t);
                return;
            }
            var headX = rd.pos[(int)(RagdollBody.P.head * 3)];
            var headZ = rd.pos[(int)(RagdollBody.P.head * 3 + 2)];
            var held = s < z.@lock + z.low;
            if (held)
            {
                // A runner's last steps carry them a little before they lock.
                var go = 0.18 * V8.Exp(-s * 7);
                var x = rd.pos[(int)(RagdollBody.P.pelvis * 3)] + z.vx * go;
                var zz = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)] + z.vz * go;
                // The ones who spin start turning before they tip.
                var turn = Math.Abs(z.spin) > 1 ? Math.Max(0, s - z.@lock + 0.35) : 0;
                var yaw = z.yaw + z.spin * turn * 0.7;
                var pose = z.lowPose != null && s >= z.@lock ? z.lowPose : z.pose;
                if (z.act != null)
                {
                    // Leaning, the hips are not above the feet: go by the feet.
                    x = (rd.pos[(int)(RagdollBody.P.footL * 3)] + rd.pos[(int)(RagdollBody.P.footR * 3)]) / 2;
                    zz = (rd.pos[(int)(RagdollBody.P.footL * 3 + 2)] + rd.pos[(int)(RagdollBody.P.footR * 3 + 2)]) / 2;
                    if (z.act == "waddle")
                    {
                        x += V8.Sin(z.yaw) * 0.45 * RagdollBody.TICK;
                        zz += V8.Cos(z.yaw) * 0.45 * RagdollBody.TICK;
                    }
                }
                var ground = SharedTerrain.HeightAt(w.level, x, zz);
                var target = RagdollBody.ParticlesFromSkeleton(
                    SkeletonRules.ForwardKinematics(pose, new Vec3 { x = x, y = ground, z = zz }, yaw)
                );
                if (z.act != null)
                {
                    var side = z.act == "waddle" ? z.yaw + Math.PI / 2 : z.way;
                    Tip(target, x, ground, zz, V8.Sin(side), V8.Cos(side), Lean(z.act, s, z.@lock));
                }
                rd.drive = new RagdollDrive { target = target, strength = 1 };
            }
            else
            {
                rd.drive = null;
                if (!z.over)
                {
                    z.over = true;
                    RagdollBody.LockShape(rd);
                    z.shape = ShapeOf(rd);
                    if (Js.Truthy(z.speed))
                    {
                        var on = z.fall == "knees" && z.lowPose != null ? KNEES : z.lowPose != null ? SEAT : FEET;
                        RagdollForces.Topple(rd, V8.Sin(z.way), V8.Cos(z.way), z.speed, z.vx * 0.25, z.vz * 0.25, on);
                        RagdollForces.Twirl(rd, z.spin);
                    }
                }
                // Propped up against a car or a wall: the knees give, and they slide down it, still shaking.
                if (Landed(z, w.t)
                    && rd.pos[(int)(RagdollBody.P.head * 3 + 1)] - SharedTerrain.HeightAt(
                        w.level,
                        headX,
                        headZ
                    ) > PROPPED)
                    z.slid = true;
                rd.stiffUntil = z.slid == true ? w.t : z.zap + TasedRules.TASED.cycle;
            }
            if (Landed(z, w.t)) StayPut(rd);
            // Tipping off the knees or the seat, the other end of a stiff body has to come up.
            var rises = z.lowPose != null && z.over && !Landed(z, w.t);
            RagdollForces.Convulse(
                rd,
                run,
                TasedRules.TasedPower(run) * rd.style.twitch,
                held,
                rises ? 3 : (double?)null
            );
        }

        internal static readonly List<double> FEET = new List<double> { RagdollBody.P.footL, RagdollBody.P.footR };

        internal static readonly List<double> KNEES = new List<double> { RagdollBody.P.kneeL, RagdollBody.P.kneeR };

        internal static readonly List<double> SEAT = new List<double> { RagdollBody.P.pelvis };
    }
}
