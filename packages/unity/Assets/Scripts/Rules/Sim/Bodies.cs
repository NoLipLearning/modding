// From packages/sim/src/bodies.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// One way of being hit and falling for everyone who is not a suspect: bystanders, rioters, passers-by,
    /// medics and firefighters (Eric, Dec 23: "why don't some systems translate across characters"). It is the
    /// suspect's own limp body and the same knock-back (`hitBody`), kept by the id a round finds a person by.
    /// The taser is one of the ways (`tase`, see `ragdoll/tase.ts`), and the only one that partners go down by.
    /// A new kind of person needs one more case in `personAt`, and nothing else here.
    ///
    /// Whoever fells somebody calls `dropPerson` and marks them down as before.
    /// </summary>
    public sealed partial class Fallen
    {
        public Ragdoll rd;
        /// <summary>World time they start getting up again (missing: they stay down).</summary>
        public double? upAt;
    }

    /// <summary>Where somebody was at the end of the last tick, and how fast they were going (m/s).</summary>
    public sealed partial class Going
    {
        public double x;
        public double z;
        public double vx;
        public double vz;
    }

    /// <summary>What hit them and which way it was going.</summary>
    public sealed partial class Blow
    {
        public double part;
        public Vec3 dir;
        public string weapon;
        /// <summary>A car: not knocked back but thrown (see `Drop`), and whether it killed them.</summary>
        public BlowThrown thrown;
        public bool? dead;
    }

    public sealed partial class BlowThrown
    {
        public Vec3 vel;
        public double? at;
    }

    public sealed partial class Drop
    {
        public string zone;
        /// <summary>A round, a beanbag: knocked back the way a suspect is.</summary>
        public Blow blow;
        /// <summary>Thrown: the whole body goes at `vel` (m/s, up as well), and the part hit first (`P`) goes ahead of it.</summary>
        public BlowThrown thrown;
        public bool? dead;
        /// <summary>They get to their feet again: after this many seconds, or `WINDED_S`.</summary>
        public object up;
    }

    public sealed partial class BodiesPerson
    {
        public Vec3 pos;
        public double yaw;
        /// <summary>Standing on something: this far off the ground (m).</summary>
        public double? up;
        public object pose;
    }

    public sealed partial class BodiesFound
    {
        public IBodiesPerson who;
        /// <summary>Lying there, as far as the rest of the game is concerned.</summary>
        public bool down;
        public Func<List<double>> pose;
        /// <summary>An officer: `yaw` is where the player looks, the other way round from everybody else's.</summary>
        public bool? officer;
    }

    public sealed partial class HitAgainArg
    {
        public Blow blow;
        public string by;
        public bool dead;
    }

    public sealed partial class BodyFrameResult
    {
        public List<double> body;
    }

    public static class Bodies
    {
        /// <summary>Seconds on the ground before somebody who is only winded starts to get up.</summary>
        public const double WINDED_S = 5;

        /// <summary>Slack on the ground after a taser before they start to.</summary>
        internal const double SLACK_S = 0.8;

        /// <summary>Pushing up onto hands and knees takes this long, and never longer than `RISE_MOST`.</summary>
        internal const double RISE_S = 1.3;

        internal const double RISE_MOST = 3;

        /// <summary>Faster than this (m/s) was somebody being put somewhere, not running.</summary>
        internal const double FASTEST = 7;

        internal static double Numbered(string id, string kind) => id.Starts(kind) ? Js.Num(id.Slice(kind.Length)) : -1;

        internal static BodiesFound PersonAt(World world, string id)
        {
            var wi = Numbered(id, "walker:");
            if (wi >= 0)
            {
                var w = world.walkers.At(wi);
                return w != null ? new BodiesFound {
                    who = w,
                    down = w.down == true,
                    pose = () => w.post != null ? Residents.PostBody(world.level, w) : SkeletonRules.POSES["idle"],
                } : null;
            }
            var mi = Numbered(id, "medic:");
            if (mi >= 0)
            {
                var m = world.ems?.medics.At(mi);
                return m != null
                && !m.gone
                    ? new BodiesFound { who = m, down = m.down == true, pose = () => m.pose }
                    : null;
            }
            var fi = Numbered(id, "fire:");
            if (fi >= 0)
            {
                var m = world.fireCrew?.men.At(fi);
                return m != null
                && !m.gone
                    ? new BodiesFound {
                        who = m,
                        down = m.act == "down"
                        || m.act == "fallen"
                        || m.act == "tased",
                        pose = () => FireCrewPose.CrewPose(m.act, world.t - m.since, fi),
                    }
                    : null;
            }
            if (id == Others.HANDLER)
            {
                var k = world.k9;
                return k != null
                && k.phase != "waiting"
                && k.phase != "gone"
                    ? new BodiesFound {
                        who = k.handler,
                        down = k.handler.down == true,
                        pose = () => SkeletonRules.POSES["idle"],
                    }
                    : null;
            }
            var oi = Numbered(id, "officer:");
            if (oi >= 0)
            {
                var o = world.officers.At(oi);
                return o != null ? new BodiesFound {
                    who = o,
                    down = o.down != null
                    || !o.alive,
                    pose = () => SkeletonRules.POSES["idle"],
                    officer = true,
                } : null;
            }
            var c = world.civilians.Find(x => x.id == id);
            return c != null
            && c.state != "gone"
                ? new BodiesFound { who = c, down = c.state == "down", pose = () => c.pose }
                : null;
        }

        /// <summary>Somebody's limp body, if they are one now.</summary>
        public static Skeleton BodyOf(World world, string id)
        {
            var b = world.bodies?[id];
            return b != null ? RagdollSkeleton.RagdollSkeleton_(b.rd) : null;
        }

        /// <summary>Where the hips of that body are (`BodyOf(...).hips.p`).</summary>
        internal static Vec3 PelvisOf(Ragdoll rd)
        {
            var i = (int)(RagdollBody.P.pelvis * 3);
            return new Vec3 { x = rd.pos[i], y = rd.pos[i + 1], z = rd.pos[i + 2] };
        }

        /// <summary>
        /// Somebody goes limp from how they are standing (or running), or the body on the ground is hit again.
        /// Call it before the pose they are in is taken away. `up` lets them get to their feet again later.
        /// </summary>
        public static void DropPerson(World world, string id, string kind, Drop opts = null)
        {
            opts ??= new Drop();
            var p = PersonAt(world, id);
            if (p == null) return;
            var who = p.who;
            var yaw = p.officer == true ? who.yaw + Math.PI : who.yaw;
            var g = p.down ? null : world.going?[id];
            var lying = world.bodies?[id] != null || Math.Abs(p.pose().At(1) ?? 0) > 0.6;
            var b = world.bodies?[id];
            if (b == null)
            {
                var pose = p.pose();
                Skeleton At(double dt)
                {
                    var x = who.pos.x - (g?.vx ?? 0) * dt;
                    var z = who.pos.z - (g?.vz ?? 0) * dt;
                    return SkeletonRules.ForwardKinematics(
                        pose,
                        new Vec3 {
                            x = x,
                            y = SharedTerrain.HeightAt(world.level, x, z) + (p.officer == true ? 0 : who.up ?? 0),
                            z = z,
                        },
                        yaw
                    );
                }
                b = new Fallen {
                    rd = RagdollBody.CreateRagdoll(At(0), At(RagdollBody.TICK), RagdollControl.StyleOf(world)),
                };
                (world.bodies ??= new Table<Fallen>())[id] = b;
            }
            var rd = b.rd;
            rd.drive = null;
            var winded = kind == "tase" ? TasedRules.TASED.cycle + SLACK_S : WINDED_S;
            if (Js.Truthy(opts.up)) b.upAt = world.t + (Js.Same(opts.up, true) ? winded : (double)opts.up);
            else b.upAt = null;
            if (kind == "tase")
            {
                RagdollTase.Shock(
                    world,
                    rd,
                    new Shocked { id = id, yaw = yaw, pose = p.pose(), vx = g?.vx ?? 0, vz = g?.vz ?? 0, lying = lying }
                );
                return;
            }
            if ((kind == "fall" || kind == "takedown") && opts.dead != true && opts.blow?.dead != true && !lying)
                RagdollBrace.StartBrace(rd, world.t);
            var zone = opts.zone ?? "torso";
            var blow = opts.blow;
            if (blow != null && blow.thrown == null && blow.part >= 3)
                RagdollControl.LimpLimbs(rd, k => blow.part == 3 + k * 2 || blow.part == 4 + k * 2);
            var thrown = opts.thrown ?? blow?.thrown;
            var push = blow != null && thrown == null ? RagdollControl.ShotPush(
                world,
                zone,
                blow.part,
                blow.dir,
                opts.dead != true,
                blow.weapon ?? "pistol"
            ) : null;
            RagdollControl.HitBody(
                world,
                rd,
                kind,
                RagdollControl.HorizontalAwayFromOfficer(world, who.pos),
                push ?? null
            );
            if (thrown != null)
            {
                var vel = thrown.vel;
                var at = thrown.at;
                var speed = V8.Hypot(vel.x, vel.y, vel.z);
                RagdollForces.PushBody(rd, vel, speed);
                if (at != null) RagdollForces.ApplyImpulse(rd, at.Value, vel, speed * 0.6);
            }
        }

        /// <summary>How each thing puts somebody down.</summary>
        public static readonly Table<string> FALLS = new Table<string> {
            ["pistol"] = "shot",
            ["beanbag"] = "beanbag",
            ["spray"] = "beanbag",
            ["taser"] = "tase",
            ["car"] = "fall",
            ["fist"] = "takedown",
        };

        /// <summary>
        /// Somebody already on the ground is hit again: the body jolts. A round, or one hit too many (`dead`), means
        /// they stay there; for somebody who was only winded that is news, so it is logged as a hit of its own.
        /// </summary>
        public static void HitAgain(World world, string id, string zone, string weapon, HitAgainArg arg)
        {
            // Strapped to the gurney: there is nowhere to fall.
            if (weapon == "spray" || world.ems?.held == true && world.ems.patient == id) return;
            var winded = world.bodies?[id]?.upAt != null;
            var up = winded && weapon != "pistol" && !arg.dead;
            DropPerson(world, id, FALLS[weapon], new Drop { zone = zone, blow = arg.blow, dead = arg.dead, up = up });
            // Finished off where they lay counts too: the review used to say a dead bystander had recovered.
            var killed = arg.dead && !Protest.StaysDown(world) && !world.events.Exists(
                e => e.type == "civilianHit"
                && e.id == id
                && e.dead == true
            );
            if (winded && !up || killed)
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "civilianHit",
                        id = id,
                        zone = zone,
                        dead = arg.dead,
                        by = arg.by,
                        weapon = weapon,
                        again = !winded
                        && world.events.Exists(e => e.type == "civilianHit" && e.id == id && Js.Same(e.by, arg.by))
                            ? true
                            : (bool?)null,
                    }
                );
        }

        /// <summary>The body is no longer theirs to lie in: lifted onto the gurney, or cleared away.</summary>
        public static void ClearPerson(World world, string id)
        {
            if (world.bodies != null) world.bodies.Remove(id);
        }

        /// <summary>Which way the head lies from the hips.</summary>
        internal static double HeadWay(Ragdoll rd) =>
            V8.Atan2(
                rd.pos[(int)(RagdollBody.P.head * 3)] - rd.pos[(int)(RagdollBody.P.pelvis * 3)],
                rd.pos[(int)(RagdollBody.P.head * 3 + 2)] - rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)]
            );

        /// <summary>How far ahead (radians) of where it is an arm is asked to go on its way round him.</summary>
        internal const double ROUND = 1.2;

        /// <summary>
        /// Somebody who rolls off his back leaves his arms behind, and the straight way to the ground before him is through his own shoulder:
        /// there the arm stayed, folded over his back, until he was up. So it goes out to the side and round.
        /// </summary>
        internal static void ArmsRound(Ragdoll rd, IList<double> target)
        {
            static Vec3 At(IList<double> p, double i) => new Vec3 { x = p[(int)i * 3], y = p[(int)i * 3 + 1], z = p[(int)i * 3 + 2] };
            static Vec3 Less(Vec3 a, Vec3 b) => new Vec3 { x = a.x - b.x, y = a.y - b.y, z = a.z - b.z };
            static double Dot(Vec3 a, Vec3 b) => a.x * b.x + a.y * b.y + a.z * b.z;
            static Vec3 Unit(Vec3 a) { var l = Js.Or(V8.Hypot(a.x, a.y, a.z), 1); return new Vec3 { x = a.x / l, y = a.y / l, z = a.z / l }; }
            var along = Unit(Less(At(rd.pos, RagdollBody.P.neck), At(rd.pos, RagdollBody.P.pelvis)));
            var wide = Less(At(rd.pos, RagdollBody.P.shoulderL), At(rd.pos, RagdollBody.P.shoulderR));
            var k = Dot(wide, along);
            wide = Unit(new Vec3 { x = wide.x - along.x * k, y = wide.y - along.y * k, z = wide.z - along.z * k });
            // Where his chest points.
            var ahead = new Vec3 { x = wide.y * along.z - wide.z * along.y, y = wide.z * along.x - wide.x * along.z, z = wide.x * along.y - wide.y * along.x };
            for (var s = 0; s < 2; s++)
            {
                var (sh, el, ha) = s == 0 ? (RagdollBody.P.shoulderL, RagdollBody.P.elbowL, RagdollBody.P.handL) : (RagdollBody.P.shoulderR, RagdollBody.P.elbowR, RagdollBody.P.handR);
                var from = At(rd.pos, sh);
                var hand = Less(At(rd.pos, ha), from);
                double side = Dot(hand, wide) * (s == 0 ? 1 : -1), front = Dot(hand, ahead);
                // Before him, or across his chest.
                if (front > 0 && side < 0) continue;
                var a = V8.Atan2(side, front);
                if (a < 0) a += Math.PI * 2;
                if (a < ROUND) continue;
                a -= ROUND;
                double x = V8.Sin(a) * (s == 0 ? 1 : -1), z = V8.Cos(a);
                foreach (var (i, far) in new[] { (el, 0.2), (ha, 0.37) })
                {
                    target[(int)i * 3] = from.x + (wide.x * x + ahead.x * z) * far;
                    target[(int)i * 3 + 1] = from.y + (wide.y * x + ahead.y * z) * far;
                    target[(int)i * 3 + 2] = from.z + (wide.z * x + ahead.z * z) * far;
                }
            }
        }

        /// <summary>Pushing up onto hands and knees, in heaves, like the suspect does. True once they are there.</summary>
        internal static bool Rise(World world, Ragdoll rd, double s)
        {
            var x = rd.pos[(int)(RagdollBody.P.pelvis * 3)];
            var z = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)];
            if (Mayhem.Apart) Mayhem.Aside(world, rd, ref x, ref z);
            if (Smash.On) Smash.Clear(world, ref x, ref z);
            var target = RagdollBody.ParticlesFromSkeleton(
                SkeletonRules.ForwardKinematics(
                    SkeletonRules.POSES["crawl"],
                    new Vec3 { x = x, y = SharedTerrain.HeightAt(world.level, x, z), z = z },
                    HeadWay(rd)
                )
            );
            if (Mayhem.Apart) ArmsRound(rd, target);
            rd.limp.Fill(0);
            rd.drive = new RagdollDrive { target = target, strength = Math.Min(1, 0.4 + s / RISE_S) };
            rd.sleeping = false;
            // Whoever lies on him rolls off, instead of him getting up through them.
            if (Mayhem.Apart) foreach (var o in LimpCars.LimpBeside(world, rd)) o.sleeping = false;
            if (world.rngFx.Next() < 0.1) RagdollForces.Twitch(rd, world.rngFx, rd.style.twitch * 0.3);
            double off = 0;
            for (int i = 0; i < target.Length; i++) off = Math.Max(off, Math.Abs(rd.pos[i] - target[i]));
            return s > RISE_MOST || s > RISE_S && off < 0.2;
        }

        /// <summary>Room (m) round somebody who is getting up: not inside the table they fell over, or halfway into a wall.</summary>
        internal const double UP_ROOM = 0.3;

        /// <summary>Back up, starting on hands and knees.</summary>
        internal static void StandUp(World world, string id, Ragdoll rd)
        {
            var who = PersonAt(world, id)?.who;
            if (who != null)
                Player.Collide(who.pos, UP_ROOM, StopCar.GeometryNow(world).solids, PersonalSpace.ANYWHERE);
            ClearPerson(world, id);
            // Only somebody unhurt has the time for another go, and the medics have somebody to see to.
            var sways = Woozy.Woozy_(world, id, rd.brace != null && world.bleeds?[id] == null && !id.Starts("medic:"));
            var yaw = HeadWay(rd);
            if (who != null) RisingRules.StartRising(world, id, new Somebody { pos = who.pos, yaw = yaw });
            var w = world.walkers.At(Numbered(id, "walker:"));
            if (w != null)
            {
                w.yaw = yaw;
                w.down = null;
                var x = world.officer.pos.x;
                var z = world.officer.pos.z;
                // Swaying they are on their feet, not down behind their hands: they run once they can.
                w.react = new Reaction {
                    mode = sways ? "flee" : "duck",
                    delay = 0,
                    t = sways ? 6 : 1.2,
                    then = 6,
                    speed = 3,
                    from = new XZ { x = x, z = z },
                };
                return;
            }
            var m = world.ems?.medics.At(Numbered(id, "medic:"));
            if (m != null)
            {
                // Back to work: they carry on with whatever they were doing.
                m.yaw = yaw;
                m.pose = SkeletonRules.POSES["crawl"].Slice();
                m.blend = SkeletonRules.POSES["crawl"].Slice();
                m.down = null;
                return;
            }
            if (id == Others.HANDLER && world.k9 != null)
            {
                world.k9.handler.yaw = yaw;
                world.k9.handler.down = null;
                return;
            }
            var c = world.civilians.Find(q => q.id == id);
            if (c == null) return;
            c.yaw = yaw;
            c.pose = SkeletonRules.POSES["crawl"].Slice();
            c.blend = SkeletonRules.POSES["crawl"].Slice();
            CiviliansAi.CivUp(world, c);
        }

        internal static List<(string, Vec3)> Everyone(World world) =>
            new List<(string, Vec3)>(world.civilians.ConvertAll(
                c => (c.id, c.pos)
            )) {
                Js.Spread(world.officers.Map((o, i) => ($"officer:{Js.Str(i)}", o.pos))),
                Js.Spread(world.walkers.Map((w, i) => ($"walker:{Js.Str(i)}", w.pos))),
                Js.Spread(world.k9 != null
                    ? new List<(string, Vec3)> { (Others.HANDLER, world.k9.handler.pos) }
                    : new List<(string, Vec3)>()),
                Js.Spread((world.ems?.medics ?? new List<Medic>()).Map((m, i) => ($"medic:{Js.Str(i)}", m.pos))),
                Js.Spread((world.fireCrew?.men ?? new List<FireMan>()).Map((m, i) => ($"fire:{Js.Str(i)}", m.pos))),
            };

        /// <summary>A partner is pulled along by whoever drags them: the body goes where they were put.</summary>
        internal static void DragAlong(Ragdoll rd, Vec3 to)
        {
            var dx = to.x - rd.pos[(int)(RagdollBody.P.pelvis * 3)];
            var dz = to.z - rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)];
            if (V8.Hypot(dx, dz) < 1e-6) return;
            foreach (var at in new List<double[]> { rd.pos, rd.prev, rd.lastTick })
            {
                for (int o = 0; o < at.Length; o += 3)
                {
                    at[o] += dx;
                    at[o + 2] += dz;
                }
            }
            rd.sleeping = false;
        }

        /// <summary>One tick for every body on the ground, after everyone has moved.</summary>
        public static void StepBodies(World world)
        {
            var going = new Table<Going>();
            foreach (var item in Everyone(world))
            {
                var id = item.Item1;
                var part1 = item.Item2;
                var x = part1.x;
                var z = part1.z;
                var was = world.going?[id];
                var vx = was != null ? (x - was.x) / RagdollBody.TICK : 0;
                var vz = was != null ? (z - was.z) / RagdollBody.TICK : 0;
                var real = V8.Hypot(vx, vz) < FASTEST;
                going[id] = new Going { x = x, z = z, vx = real ? vx : 0, vz = real ? vz : 0 };
            }
            world.going = going;
            RisingRules.StepRising(world, id => (IStepRisingFindResult)PersonAt(world, id));
            if (world.bodies == null) return;
            Func<double, double, double> hill = SharedTerrain.Hilly(world.level)
                ? (Func<double, double, double>)((x, z) => SharedTerrain.HeightAt(world.level, x, z))
                : null;
            foreach (var (id, b) in world.bodies.Entries())
            {
                var p = PersonAt(world, id);
                // Gone, driven away, or the slot is somebody new.
                if (p?.down != true)
                {
                    // A firefighter gets up in his own time (`fireCrew.ts`).
                    if (p != null && b.upAt != null && id.Starts("fire:")) Woozy.Woozy_(world, id, false);
                    ClearPerson(world, id);
                    continue;
                }
                var rd = b.rd;
                // Nobody gets to their feet on a car: they have to come off it first.
                if (b.upAt != null && LimpCars.OnCar(rd)) b.upAt = Math.Max(b.upAt.Value, world.t + LimpCars.OFF_CAR_S);
                if (Mayhem.Apart && b.upAt != null && Mayhem.Waits(world, id, b)) b.upAt = world.t + 0.5;
                if (b.upAt != null && world.t >= b.upAt.Value && Rise(world, rd, world.t - b.upAt.Value))
                {
                    StandUp(world, id, rd);
                    continue;
                }
                if (p.officer == true) DragAlong(rd, p.who.pos);
                if (rd.tased != null) RagdollTase.ShockStep(world, rd);
                RagdollBrace.BraceStep(
                    rd,
                    world.t,
                    SharedTerrain.HeightAt(
                        world.level,
                        rd.pos[(int)(RagdollBody.P.pelvis * 3)],
                        rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)]
                    )
                );
                LimpCars.DropOff(world, rd);
                if (rd.sleeping) continue;
                var part2 = LimpCars.LimpAmong(world, rd);
                var colliders = part2.colliders;
                var cars = part2.cars;
                RagdollSolver.StepRagdoll(
                    rd,
                    RagdollBody.TICK,
                    world.t,
                    colliders,
                    world.level.bounds,
                    world.rngFx,
                    hill,
                    cars,
                    false,
                    LimpCars.LimpBeside(world, rd)
                );
                var x = rd.pos[(int)(RagdollBody.P.pelvis * 3)];
                var z = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)];
                p.who.pos.x = x;
                p.who.pos.z = z;
                // Lying down, a person's head is behind them: what the ambulance crew goes by.
                if (p.officer != true && !(rd.tased != null && !rd.tased.over)) p.who.yaw = HeadWay(rd) + Math.PI;
            }
        }

        /// <summary>A body at rest is the same in every frame, so the recording keeps one copy of it.</summary>
        internal static readonly WeakMap<Ragdoll, List<double>> resting = new WeakMap<Ragdoll, List<double>>();

        /// <summary>For the picture.</summary>
        public static BodyFrameResult BodyFrame(World world, string id)
        {
            var rd = world.bodies?[id]?.rd;
            if (rd == null) return new BodyFrameResult();
            var body = resting.Get(rd);
            var had = body != null;
            if (body == null || !rd.sleeping)
            {
                body = Js.From<double, double>(rd.pos, v => Js.Round(v * 10000) / 10000);
                if (rd.sleeping) resting.Set(rd, body);
                else if (had) resting.Delete(rd);
            }
            return new BodyFrameResult { body = body };
        }
    }
}
