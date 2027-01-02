// From packages/sim/src/ragdoll/control.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>`sweep`: it takes the feet out from under them as well.</summary>
    public sealed partial class Push
    {
        public double particle;
        public Vec3 dir;
        public double speed;
        public bool? sweep;
    }

    public sealed partial class Sweep
    {
        public double up;
        public List<double> over;
    }

    public static class RagdollControl
    {
        /// <summary>Hit-volume part index → the particle an impulse lands on.</summary>
        public static readonly List<double> PART_TO_PARTICLE = new List<double> {
            RagdollBody.P.head,
            RagdollBody.P.neck,
            RagdollBody.P.pelvis,
            RagdollBody.P.elbowL,
            RagdollBody.P.handL,
            RagdollBody.P.elbowR,
            RagdollBody.P.handR,
            RagdollBody.P.kneeL,
            RagdollBody.P.footL,
            RagdollBody.P.kneeR,
            RagdollBody.P.footR,
        };

        /// <summary>Base knock-back speed (m/s) per body zone, before style and weapon multipliers.</summary>
        internal static readonly Table<double?> ZONE_SPEED = new Table<double?> {
            ["head"] = 3.2,
            ["torso"] = 2.6,
            ["arm"] = 1.4,
            ["leg"] = 1.8,
        };

        /// <summary>How hard each weapon throws a body. Shotgun is for later weapons.</summary>
        public static readonly Table<double?> WEAPON_POWER = new Table<double?> {
            ["pistol"] = 1,
            ["shotgun"] = 3,
            ["rifle"] = 1.6,
            ["beanbag"] = 1.5,
        };

        /// <summary>Fraction of a hit's knock-back given to the whole body.</summary>
        internal const double BODY_SHARE = 0.25;

        /// <summary>The loose joints of each limb, in wound order: left arm, right arm, left leg, right leg.</summary>
        internal static readonly List<List<double>> LIMB_PARTICLES = new List<List<double>> {
            new List<double> { RagdollBody.P.elbowL, RagdollBody.P.handL },
            new List<double> { RagdollBody.P.elbowR, RagdollBody.P.handR },
            new List<double> { RagdollBody.P.kneeL, RagdollBody.P.footL },
            new List<double> { RagdollBody.P.kneeR, RagdollBody.P.footR },
        };

        /// <summary>A beanbag folds people in half (m/s); a shotgun lifts them (m/s) and turns them over (radians a second).</summary>
        internal const double FOLD = 1.6;

        internal static readonly Sweep SWEEP = new Sweep { up = 2.3, over = new List<double> { 1, 4.2 } };

        internal static readonly List<double> SPIN_PARTS = new List<double> {
            RagdollBody.P.handL,
            RagdollBody.P.handR,
            RagdollBody.P.footL,
            RagdollBody.P.footR,
            RagdollBody.P.head,
        };

        public static RagdollStyle StyleOf(World w) => w.opts.ragdoll ?? RagdollStyles.DEFAULT_RAGDOLL_STYLE;

        /// <summary>Hidden roll: most hits look realistic, some are over the top. Cosmetic rng only.</summary>
        internal static double Drama(World w) => w.rngFx.Next() < StyleOf(w).dramaChance ? StyleOf(w).dramaBoost : 1;

        public static Vec3 HorizontalAwayFromOfficer(World w, Vec3 at)
        {
            var dx = at.x - w.officer.pos.x;
            var dz = at.z - w.officer.pos.z;
            var l = Js.Or(V8.Hypot(dx, dz), 1);
            return new Vec3 { x = dx / l, y = 0, z = dz / l };
        }

        internal static void Spin(World w, Ragdoll rd, double boost)
        {
            var a = w.rngFx.Range(0, Math.PI * 2);
            RagdollForces.ApplyImpulse(
                rd,
                w.rngFx.Pick(SPIN_PARTS),
                new Vec3 { x = V8.Cos(a), y = 0.4, z = V8.Sin(a) },
                StyleOf(w).spin * 2 * boost
            );
        }

        /// <summary>
        /// Turns the driver into a ragdoll (or jolts the one he already is). Returns false while he is in
        /// or getting out of the car (no ragdoll there). He stays a ragdoll unless he fights his way back up
        /// after a tase (driver/struggle.ts).
        /// </summary>
        public static bool StartRagdoll(World w, string kind, Push push = null)
        {
            var d = w.driver;
            if (d.state == "in_car" || d.state == "exiting") return false;
            var style = StyleOf(w);
            if (kind == "tase") return Tased(w);
            if (d.ragdoll == null)
            {
                d.ragdoll = RagdollBody.CreateRagdoll(
                    Raycast.DriverSkeleton(w),
                    SkeletonRules.ForwardKinematics(d.prevPose, d.prevPos, d.prevYaw),
                    style
                );
                d.ragdolled = true;
                if ((kind == "fall" || kind == "takedown") && d.hp > 0) RagdollBrace.StartBrace(d.ragdoll, w.t);
            }
            var rd = d.ragdoll;
            // The joints of a wounded arm or leg go fully loose: a shot arm flops while the rest still holds.
            if (kind != "beanbag")
                LimpLimbs(rd, k => (d.wounds.At(3 + k * 2) ?? 0) + (d.wounds.At(4 + k * 2) ?? 0) > 0);
            HitBody(w, rd, kind, HorizontalAwayFromOfficer(w, d.pos), push);
            return true;
        }

        /// <summary>Which of the four limbs (left arm, right arm, left leg, right leg) hang fully loose.</summary>
        public static void LimpLimbs(Ragdoll rd, Func<double, bool> hurt)
        {
            LIMB_PARTICLES.ForAll(
                (ps, k) =>
                {
                    foreach (var p in ps.Each()) rd.limp[(int)p] = (byte)(hurt(k) ? 1 : 0);
                }
            );
        }

        /// <summary>
        /// What a hit does to a limp body, whoever it belongs to: suspects (above) and everyone else
        /// (`bodies.ts`). `away` points from the officer to them.
        /// </summary>
        public static void HitBody(World w, Ragdoll rd, string kind, Vec3 away, Push push = null)
        {
            var style = StyleOf(w);
            var boost = Drama(w);
            // Hit by something else while the current was in him: the body is loose again.
            if (rd.tased != null)
            {
                rd.tased = null;
                rd.stiffUntil = 0;
                rd.drive = null;
            }
            if (kind == "beanbag")
            {
                // The wind knocked out of him: he folds and goes over away from the officer.
                RagdollForces.ApplyImpulse(rd, RagdollBody.P.head, away, 1.6 * style.impulse);
                if (push == null) return;
                // Square in the gut: the seat goes back, the feet and the hands stay behind, and down he sits.
                foreach (var p in new List<double> {
                    RagdollBody.P.footL,
                    RagdollBody.P.footR,
                    RagdollBody.P.handL,
                    RagdollBody.P.handR,
                })
                    RagdollForces.ApplyImpulse(rd, p, push.dir, -FOLD * boost);
                RagdollForces.ApplyImpulse(rd, RagdollBody.P.pelvis, push.dir, FOLD * boost);
            }
            if (kind == "takedown")
                RagdollForces.ApplyImpulse(rd, RagdollBody.P.neck, away, 2.5 * style.impulse * boost);
            // On the ground already there is nobody to knock over: he jolts and slides. A shotgun used to throw him up to the windows.
            if (push != null && Mayhem.On && Flat(w, rd))
                push = new Push(push) { dir = new Vec3 { x = push.dir.x, y = push.dir.y * 0.4, z = push.dir.z }, speed = push.speed * 0.6, sweep = null };
            if (push != null)
            {
                RagdollForces.ApplyImpulse(rd, push.particle, push.dir, push.speed * boost);
                // Where it landed shapes the fall: a head or shoulder hit spins the body, a hip hit folds it.
                var side = new Vec3 { x = -push.dir.z, y = 0, z = push.dir.x };
                if (push.particle == RagdollBody.P.head
                    || push.particle == RagdollBody.P.elbowL
                    || push.particle == RagdollBody.P.elbowR)
                {
                    var left = push.particle == RagdollBody.P.elbowL
                    || push.particle == RagdollBody.P.head
                    && push.dir.x > 0;
                    RagdollForces.ApplyImpulse(
                        rd,
                        left ? RagdollBody.P.shoulderR : RagdollBody.P.shoulderL,
                        new Vec3 { x = -push.dir.x, y = 0, z = -push.dir.z },
                        push.speed * boost * 0.5
                    );
                    RagdollForces.ApplyImpulse(
                        rd,
                        left ? RagdollBody.P.shoulderL : RagdollBody.P.shoulderR,
                        side,
                        push.speed * boost * 0.25
                    );
                }
                else if (push.particle == RagdollBody.P.pelvis)
                {
                    RagdollForces.ApplyImpulse(
                        rd,
                        RagdollBody.P.head,
                        new Vec3 { x = -push.dir.x, y = -0.2, z = -push.dir.z },
                        push.speed * boost * 0.6
                    );
                }
                // A share of every hit moves the whole body, so the fall reads as a fluid knock-back.
                RagdollForces.PushBody(rd, push.dir, push.speed * boost * BODY_SHARE);
                // A shotgun takes people off their feet: up and back, onto the seat of their pants or right over.
                if (push.sweep == true)
                {
                    RagdollForces.PushBody(rd, new Vec3 { x = 0, y = 1, z = 0 }, SWEEP.up * Math.Sqrt(boost));
                    RagdollForces.Cartwheel(
                        rd,
                        push.dir.x,
                        push.dir.z,
                        w.rngFx.Range(SWEEP.over[0], SWEEP.over[1]) * Math.Sqrt(boost)
                    );
                }
            }
            Spin(w, rd, boost);
        }

        /// <summary>The taser (see `tase.ts`): the suspect's body, as he stands, gets the shock everybody gets.</summary>
        internal static bool Tased(World w)
        {
            var d = w.driver;
            var lying = d.ragdoll != null || Math.Abs(d.pose.At(1) ?? 0) > 0.6;
            d.ragdoll ??= RagdollBody.CreateRagdoll(
                Raycast.DriverSkeleton(w),
                SkeletonRules.ForwardKinematics(d.prevPose, d.prevPos, d.prevYaw),
                StyleOf(w)
            );
            d.ragdolled = true;
            RagdollTase.Shock(
                w,
                d.ragdoll,
                new Shocked {
                    id = $"driver:{Js.Str(w.si)}",
                    yaw = d.yaw,
                    pose = d.pose,
                    vx = (d.pos.x - d.prevPos.x) / Types.DT,
                    vz = (d.pos.z - d.prevPos.z) / Types.DT,
                    lying = lying,
                }
            );
            return true;
        }

        /// <summary>Down already: his seat is on the ground, or he lies over something, his neck no higher than that over his hips.</summary>
        internal static bool Flat(World w, Ragdoll rd)
        {
            var hips = (int)(RagdollBody.P.pelvis * 3);
            var y = rd.pos[hips + 1];
            return y - SharedTerrain.HeightAt(w.level, rd.pos[hips], rd.pos[hips + 2]) < 0.45
                || rd.pos[(int)(RagdollBody.P.neck * 3) + 1] - y < SITTING_UP;
        }

        /// <summary>Knock-back for a bullet hit at `part` along `dir`. `fall` (non-fatal knock-down) is gentler.</summary>
        public static Push ShotPush(World w, string zone, double part, Vec3 dir, bool fall, string weapon = "pistol")
        {
            var l = Js.Or(V8.Hypot(dir.x, dir.z), 1);
            var speed = StyleOf(w).impulse * ZONE_SPEED[zone].Value * WEAPON_POWER[weapon].Value * (fall ? 0.6 : 1);
            return new Push {
                particle = PART_TO_PARTICLE.At(part) ?? RagdollBody.P.neck,
                dir = new Vec3 { x = dir.x / l, y = 0.25, z = dir.z / l },
                speed = speed,
                sweep = weapon == "shotgun" ? true : (bool?)null,
            };
        }

        /// <summary>Seconds a cuffed body is kept awake while the cuffs go on, so the wrists get drawn together.</summary>
        public const double CUFF_SETTLE_S = 1;

        /// <summary>The rare tantrum: how long he spins on the spot, and how fast at full tilt (radians a second).</summary>
        public const double CUFF_TANTRUM_S = 4;

        internal const double TANTRUM_SPIN = 9;

        /// <summary>Same answer on every machine for this call and suspect: about 1 in 20 spin when cuffed.</summary>
        public static bool CuffTantrum(World w)
        {
            var h = Js.Xor32(Js.Xor32(Js.Ushr(w.seed, 0), 2654435769d), Js.Imul(w.si + 1, 2654435761d));
            h = Js.Ushr(Js.Imul(Js.Xor32(h, Js.Ushr(h, 15)), 2246822507d), 0);
            return h % 20 == 0;
        }

        /// <summary>
        /// Eric (Dec 18): keep the spinning joke, just not the bug. About 1 in 20 cuffed suspects throws a
        /// tantrum: he spins on the spot around his hips, winds up, then winds down and stops by
        /// CUFF_TANTRUM_S. Each tick steers every part's sideways motion toward the turn, so it can't run away.
        /// </summary>
        internal static void TantrumSpin(World w)
        {
            var rd = w.driver.ragdoll;
            var t = w.driver.t;
            var ease = Math.Min(Math.Min(1, t / 0.6), (CUFF_TANTRUM_S - t) / 1.2);
            var turn = (Js.Truthy(w.seed % 2) ? -1 : 1) * TANTRUM_SPIN * Math.Max(0, ease);
            var px = rd.pos[(int)(RagdollBody.P.pelvis * 3)];
            var pz = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)];
            // The solver's step is a quarter tick, and motion is position minus previous position.
            var h = Types.DT / 4;
            for (int o = 0; o < rd.pos.Length; o += 3)
            {
                var rx = rd.pos[o] - px;
                var rz = rd.pos[o + 2] - pz;
                var want = new XZ { x = -rz * turn * h, z = rx * turn * h };
                var vx = rd.pos[o] - rd.prev[o];
                var vz = rd.pos[o + 2] - rd.prev[o + 2];
                rd.prev[o] = rd.pos[o] - (vx + (want.x - vx) * 0.6);
                rd.prev[o + 2] = rd.pos[o + 2] - (vz + (want.z - vz) * 0.6);
            }
        }

        /// <summary>Neck this near (m) over the hips: sitting up, not lying.</summary>
        internal const double SITTING_UP = 0.25;

        /// <summary>Per tick while ragdolled: step physics, taser twitches, cuffs, follow the body, report settling.</summary>
        public static void UpdateRagdollFollow(World w)
        {
            var d = w.driver;
            var rd = d.ragdoll;
            if (rd == null) return;
            DriverStruggle.StruggleDrive(w);
            // The whole cycle shakes him, easing off as the charge runs down.
            if (rd.tased != null)
            {
                if (d.state == "tased") RagdollTase.ShockStep(w, rd);
                else RagdollTase.Release(rd, w.t);
            }
            // Told to put them behind his back, he does that lying down too, cuffs or no cuffs.
            var behind = d.state == "cuffed" || d.inCuffs == true || d.state == "prone" && d.handsBehind;
            if (behind && !rd.handsBehind) rd.sleeping = false;
            rd.handsBehind = behind;
            // Eric (Dec 18): cuffed suspects spun without end every time. The cuffs now only chain the wrists
            // together (see handsBehind in solver.ts), so the body comes to rest by itself.
            var tantrum = d.state == "cuffed" && CuffTantrum(w) && d.t < CUFF_TANTRUM_S;
            if (rd.handsBehind && (d.t < CUFF_SETTLE_S || tantrum)) rd.sleeping = false;
            if (tantrum) TantrumSpin(w);
            if (tantrum && d.t < Types.DT * 1.5) DriverActions.DriverSay(w, "I'm not resisting! I'm SPINNING!", true);
            Func<double, double, double> hill = SharedTerrain.Hilly(w.level)
                ? (Func<double, double, double>)((x, z) => SharedTerrain.HeightAt(w.level, x, z))
                : null;
            var part1 = LimpCars.LimpAmong(w, rd);
            var colliders = part1.colliders;
            var cars = part1.cars;
            var held = rd.handsBehind && !tantrum;
            RagdollBrace.BraceStep(
                rd,
                w.t,
                SharedTerrain.HeightAt(
                    w.level,
                    rd.pos[(int)(RagdollBody.P.pelvis * 3)],
                    rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)]
                )
            );
            LimpCars.DropOff(w, rd);
            if (!rd.sleeping)
                RagdollSolver.StepRagdoll(
                    rd,
                    Types.DT,
                    w.t,
                    colliders,
                    w.level.bounds,
                    w.rngFx,
                    hill,
                    cars,
                    held,
                    LimpCars.LimpBeside(w, rd)
                );
            var px = rd.pos[(int)(RagdollBody.P.pelvis * 3)];
            var pz = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)];
            d.pos = new Vec3 { x = px, y = SharedTerrain.HeightAt(w.level, px, pz), z = pz };
            // Sitting up, his head is over his hips and points nowhere: he keeps the way he had instead of turning on the spot.
            if (V8.Hypot(
                    rd.pos[(int)(RagdollBody.P.neck * 3)] - px,
                    rd.pos[(int)(RagdollBody.P.neck * 3 + 2)] - pz
                ) > SITTING_UP)
                d.yaw = V8.Atan2(
                    rd.pos[(int)(RagdollBody.P.head * 3)] - px,
                    rd.pos[(int)(RagdollBody.P.head * 3 + 2)] - pz
                );
            if (rd.settledOnce && !d.settledLogged)
            {
                d.settledLogged = true;
                w.events.Add(new SimEvent { t = w.t, type = "settled", pos = new Vec3(d.pos), bleed = w.driver.bleed });
            }
        }
    }
}
