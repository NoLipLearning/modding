// From packages/sim/src/emsPatient.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Suspects2
    {
        public Driver d;
        public string id;
    }

    /// <summary>Where each medic goes to see to the patient, and the way the gurney points beside them (its head end first).</summary>
    public sealed partial class Stations
    {
        /// <summary>The one who treats: beside the chest, or in front of somebody standing.</summary>
        public Vec3 treat;
        public double treatFace;
        /// <summary>The one with the gurney.</summary>
        public Vec3 push;
        public double gurneyYaw;
        /// <summary>The way the patient's head points.</summary>
        public double head;
    }

    public sealed partial class CotSpotResult
    {
        public Vec3 push;
        public double yaw;
    }

    public sealed partial class Layouts
    {
        public double perp;
        public double gap;
        public double kneel;
    }

    public sealed partial class Shape12
    {
        public bool polite;
        public double perp;
        public double gap;
        public double kneel;
    }

    public static class EmsPatient
    {
        /// <summary>
        /// Who the ambulance crew (see `ems.ts`) has come for, where they are, and whether the crew can go to them.
        /// Anybody can be a patient, by the id everything else knows them by: 'driver', 'extra1', a bystander's id,
        /// 'walker:3', 'fire:2' or 'officer:1'.
        /// </summary>
        internal static readonly List<string> LYING = new List<string> { "down", "prone", "cuffed", "tased" };

        internal static readonly List<string> SUBDUED = new List<string> {
            "down",
            "prone",
            "cuffed",
            "tased",
            "kneeling",
        };

        /// <summary>Everybody the crew has seen to, this one included.</summary>
        internal static bool Cared(World world, string id) =>
            world.ems != null
            && (world.ems.seen.Contains(id)
            || world.ems.patient == id
            && Js.Truthy(world.ems.outcome));

        /// <summary>The medics have seen to the suspect whose turn it is (he stops getting worse; an overdose comes round).</summary>
        public static bool EmsCared(World world) =>
            Cared(world, Js.Truthy(world.si) ? $"extra{Js.Str(world.si)}" : "driver");

        /// <summary>The suspect with this id, outside anybody's turn.</summary>
        public static Driver SuspectOf(World world, string id)
        {
            if (id == "driver") return world.driver;
            var n = Js.Exec(Js.Re(@"^extra(\d+)$", ""), id ?? "");
            return n != null ? world.extras.At(Js.Num(n.At(1)) - 1) : null;
        }

        public static Civilian CivOf(World world, string id) =>
            Js.Truthy(id) ? world.civilians.Find(c => c.id == id) : null;

        /// <summary>`walker:3` and the like: the one with that number in a list.</summary>
        internal static T Nth<T>(string id, string kind, List<T> list) where T : class =>
            id?.Starts($"{kind}:") == true ? list?.At(Js.Num(id.Slice(kind.Length + 1))) : null;

        public static Walker WalkerOf(World world, string id) => Nth(id, "walker", world.walkers);

        public static FireMan FiremanOf(World world, string id) => Nth(id, "fire", world.fireCrew?.men);

        public static Officer OfficerOf(World world, string id) => Nth(id, "officer", world.officers);

        internal static bool Badly(World world, Driver d) =>
            !d.escaped
            && (d.wounded
            || d.hp < 100
            || d.slump == "overdose"
            || d == world.driver
            && world.incident.roles.driver.startsDown == true);

        /// <summary>Only tased or winded: they get to their feet by themselves.</summary>
        internal static bool GetsUp(World world, string id) => world.bodies?[id]?.upAt != null;

        /// <summary>
        /// Who the crew goes to next: an officer who is down, then whoever is hurt and alive, then somebody who was
        /// hit in a fight, and the dead last. Null when nobody (else) needs them.
        /// </summary>
        public static string PickPatient(World world, List<string> seen = null)
        {
            seen ??= new List<string>();
            var suspects = new List<Driver> {
                world.driver,
                Js.Spread(world.extras),
            }.Map((d, i) => new Suspects2 { d = d, id = Js.Truthy(i) ? $"extra{Js.Str(i)}" : "driver" });
            bool Left(string id) => !seen.Contains(id);
            var fire = world.fireCrew?.men ?? new List<FireMan>();
            var hit = world.events.FindAll(x => x.type == "brawlHit" && Js.Same(x.by, "driver")).FromEnd(1);
            var beaten = hit?.type == "brawlHit" ? CivOf(world, hit.id) : null;
            var order = new List<string> {
                Js.Spread(world.officers.FlatMap(
                    (o, i) => o.down != null
                    && o.down.tased != true
                    && o.down.winded != true
                        ? new List<string> { $"officer:{Js.Str(i)}" }
                        : new List<string>()
                )),
                Js.Spread(suspects.FlatMap(
                    arg => arg.d.hp > 0 && Badly(world, arg.d) ? new List<string> { arg.id } : new List<string>()
                )),
                Js.Spread(world.civilians.FlatMap(
                    c => c.state == "down" && c.hp > 0 ? new List<string> { c.id } : new List<string>()
                )),
                Js.Spread(StreetHurt(world)),
                Js.Spread(fire.FlatMap(
                    (m, i) => m.act == "down" && !m.gone ? new List<string> { $"fire:{Js.Str(i)}" } : new List<string>()
                )),
                Js.Spread(beaten != null
                && beaten.state != "gone"
                && beaten.state != "down"
                    ? new List<string> { beaten.id }
                    : new List<string>()),
                Js.Spread(suspects.FlatMap(
                    arg => arg.d.hp <= 0 && !arg.d.escaped ? new List<string> { arg.id } : new List<string>()
                )),
                Js.Spread(world.civilians.FlatMap(
                    c => c.state == "down" && c.hp <= 0 ? new List<string> { c.id } : new List<string>()
                )),
            };
            return order.Find(Left);
        }

        /// <summary>People hurt in the street. Between calls the nearest to an officer first, and nobody across the whole town.</summary>
        internal static List<string> StreetHurt(World world)
        {
            double Near(double i) =>
                Js.Min(
                    world.officers.ConvertAll(
                        o => o.away == true
                            ? double.PositiveInfinity
                            : SharedMath.Dist2d(o.pos, world.walkers[(int)i].pos)
                    )
                );
            var ids = world.walkers.FlatMap(
                (w, i) => w.down == true
                && !GetsUp(world, $"walker:{Js.Str(i)}")
                    ? new List<double> { i }
                    : new List<double>()
            );
            var mine = world.opts.patrol == true
                ? ids.FindAll(i => Near(i) < AROUND).SortJs(
                    (a, b) => Js.Truthy(Js.Let(Near(a) - Near(b), out var t1)) ? t1 : a - b
                )
                : ids;
            return mine.ConvertAll(i => $"walker:{Js.Str(i)}");
        }

        /// <summary>Between calls the crew sees to whoever is hurt this near an officer (m).</summary>
        internal const double AROUND = 70;

        /// <summary>Man or woman, so the crew says "he" or "she" about the right person.</summary>
        public static string SexOf(World world, string id)
        {
            if (id == "driver") return world.incident.roles.driver.look?.sex;
            var c = world.incident.civilians?.Find(x => x.id == id);
            return c?.sex ?? c?.look?.sex;
        }

        public static Vec3 PatientPos(World world, string id)
        {
            return ((IAny2)((IAny2)((IAny)((ICivilianOrDriverOrWalker)((ICivilianOrDriver)SuspectOf(
                world,
                id
            ) ?? CivOf(world, id)) ?? WalkerOf(world, id)) ?? FiremanOf(
                world,
                id
            )) ?? OfficerOf(world, id)) ?? (world.opts.patrol == true ? (IAny2)world.officer : world.driver)).pos;
        }

        /// <summary>The patient is lying on the ground (rather than standing, kneeling or in a car).</summary>
        public static bool Lying(World world, string id)
        {
            var d = SuspectOf(world, id);
            if (d != null) return d.ragdoll != null || LYING.Contains(d.state);
            var c = CivOf(world, id);
            return c != null ? c.state == "down" : true;
        }

        public static bool DeadNow(World world, string id) =>
            (((ICivilianOrDriver)SuspectOf(world, id) ?? CivOf(world, id))?.hp ?? 1) <= 0;

        /// <summary>
        /// Metres before the ambulance would be on top of somebody lying in the road (`dir` 1 forward, -1 back).
        /// `clearOfPeople` only knows about the ones on their feet, and it drove off over the man it had just covered.
        /// </summary>
        public static double ClearOfBodies(World world, Vehicle car, double dir)
        {
            var ids = new List<string> {
                Js.Spread(new List<Driver> {
                    world.driver,
                    Js.Spread(world.extras),
                }.FlatMap(
                    (d, i) => d.state == "in_car"
                    || d.escaped
                        ? new List<string>()
                        : new List<string> { Js.Truthy(i) ? $"extra{Js.Str(i)}" : "driver" }
                )),
                Js.Spread(world.civilians.FlatMap(
                    c => c.state == "down" ? new List<string> { c.id } : new List<string>()
                )),
                Js.Spread(world.walkers.FlatMap(
                    (w, i) => w.down == true ? new List<string> { $"walker:{Js.Str(i)}" } : new List<string>()
                )),
                Js.Spread(world.officers.FlatMap(
                    (o, i) => o.down != null ? new List<string> { $"officer:{Js.Str(i)}" } : new List<string>()
                )),
                Js.Spread((world.fireCrew?.men ?? new List<FireMan>()).FlatMap(
                    (m, i) => m.act == "down" && !m.gone ? new List<string> { $"fire:{Js.Str(i)}" } : new List<string>()
                )),
            };
            var s = V8.Sin(car.yaw);
            var c1 = V8.Cos(car.yaw);
            var half = car.half ?? VehicleRules.CAR_HALF;
            var clear = double.PositiveInfinity;
            foreach (var id in ids.Each())
            {
                if (world.ems?.taken.Contains(id) == true || !Lying(world, id)) continue;
                var p = PatientPos(world, id);
                var dx = p.x - car.pos.x;
                var dz = p.z - car.pos.z;
                var along = (dx * s + dz * c1) * dir;
                if (along > 0 && Math.Abs(dx * c1 - dz * s) < half.x + BODY_R)
                    clear = Math.Min(clear, along - half.z - BODY_R);
            }
            return Math.Max(0, clear);
        }

        /// <summary>Someone lying down reaches about this far from their hips (m).</summary>
        internal const double BODY_R = 0.8;

        /// <summary>
        /// For looking at the crew at work in the preview (and never in a game): the driver out of his car, then in
        /// the road in some state or other with the officer a few steps off.
        /// </summary>
        public static void StagePatient(World world, string what)
        {
            var d = world.driver;
            if (what == "out")
            {
                d.exitAt = 0;
                return;
            }
            if (what != "od") d.pos = new Vec3 { x = d.pos.x + 2.4, y = 0, z = d.pos.z - 1 };
            world.officer.pos = new Vec3 { x = d.pos.x + 3, y = 0, z = d.pos.z - 2 };
            // Down the way anybody really goes down: limp.
            d.prevPos = new Vec3(d.pos);
            if (what == "hurt" || what == "dead") RagdollControl.StartRagdoll(world, "shot");
            if (what == "hurt")
            {
                d.state = "down";
                d.wounded = true;
                d.hp = 70;
            }
            if (what == "dead")
            {
                d.state = "down";
                d.wounded = true;
                d.hp = 0;
            }
        }

        /// <summary>Which way their head points from their hips, lying down.</summary>
        public static double HeadDir(World world, string id)
        {
            var d = SuspectOf(world, id);
            var rd = d != null ? d.ragdoll : Js.Truthy(id) ? world.bodies?[id]?.rd : null;
            if (rd != null)
            {
                Vec3 At(double p) => new Vec3 { x = rd.pos[(int)(p * 3)], y = 0, z = rd.pos[(int)(p * 3 + 2)] };
                return EmsCrew.Towards(At(RagdollBody.P.pelvis), At(RagdollBody.P.head));
            }
            if (d != null) return d.state == "down" ? d.yaw + Math.PI : d.yaw;
            var o = OfficerOf(world, id);
            if (o != null) return o.yaw;
            var x = (ICivilianOrFireManOrWalker)((ICivilianOrWalker)CivOf(
                world,
                id
            ) ?? WalkerOf(world, id)) ?? FiremanOf(world, id);
            return (x?.yaw ?? 0) + Math.PI;
        }

        /// <summary>Somebody on the call could still hurt the crew: armed, running, fighting, or meaning to.</summary>
        internal static bool Threat(Driver x)
        {
            if (x.escaped || x.hp <= 0) return false;
            if (x.gunOut || x.knifeOut || Js.Truthy(x.brawl)) return true;
            if (x.state == "reaching" || x.state == "armed" || x.state == "flee") return true;
            return x.intent == "fight" && !SUBDUED.Contains(x.state) && !(x.state == "in_car" && Js.Truthy(x.slump));
        }

        /// <summary>Whoever they have come for has got up, or means to do something else: there is nobody to treat.</summary>
        public static bool UpAgain(World world, string id)
        {
            var o = OfficerOf(world, id);
            if (o != null) return o.down == null;
            var w = WalkerOf(world, id);
            if (w != null) return w.down != true;
            var m = FiremanOf(world, id);
            if (m != null) return m.act != "down";
            var d = SuspectOf(world, id);
            if (d != null) return Threat(d);
            return CivOf(world, id)?.state == "gone";
        }

        /// <summary>The medics come in only once nobody is a danger and nobody has fired for a few seconds.</summary>
        public static bool SceneSafe(World world)
        {
            if (world.events.Exists(x => x.type == "shot" && world.t - x.t < 8)) return false;
            return !new List<Driver> { world.driver, Js.Spread(world.extras) }.Exists(Threat);
        }

        /// <summary>Lying on the stretcher or carried there, the hands still behind them if they are in handcuffs.</summary>
        internal static List<double> Lying(World world, string id, List<double> pose) =>
            SuspectOf(world, id)?.state == "cuffed" ? EmsPose.Bound(pose) : pose;

        /// <summary>They are on the stretcher: put there, `up` metres off the ground, in this pose.</summary>
        public static void LayOn(World world, string id, Vec3 at, double up, double yaw, List<double> pose)
        {
            var pos = new Vec3 { x = at.x, y = at.y + up, z = at.z };
            if (world.ems != null) world.ems.lifted = up;
            var d = (ICivilianOrDriver)SuspectOf(world, id) ?? CivOf(world, id);
            if (d != null)
            {
                d.pos = pos;
                d.yaw = yaw;
                d.pose = pose.Slice();
                d.blend = pose.Slice();
                return;
            }
            var w = (IFireManOrWalker)WalkerOf(world, id) ?? FiremanOf(world, id);
            if (w == null) return;
            w.pos = new Vec3(at);
            w.yaw = yaw;
            w.ride = up;
        }

        /// <summary>Out of sight: where the patient is kept once the doors of the ambulance are shut.</summary>
        public const double HIDDEN_Y = -20;

        public static void TakeAway(World world, string id, Vec3 at)
        {
            var c = CivOf(world, id);
            if (c != null) c.state = "gone";
            var m = FiremanOf(world, id);
            if (m != null) m.gone = true;
            var d = SuspectOf(world, id);
            if (d != null) d.pos = new Vec3(at) { y = HIDDEN_Y };
            var w = WalkerOf(world, id);
            if (w != null) w.ride = HIDDEN_Y;
        }

        /// <summary>Room to stand there: no wall, and no car nearer than `room`.</summary>
        internal static bool Free(World world, Vec3 p, double room) =>
            EmsCrew.Standable(world, p)
            && world.cars.TrueForAll(c => EmsCrew.Clearance(c, p) > room);

        /// <summary>Room for the whole length of the stretcher with its middle at `g`, not only for its middle, and nobody under it.</summary>
        public static bool CotFits(World world, Vec3 g, double yaw) =>
            Free(world, g, 0.35)
            && EmsCrew.CotIn(world, g, yaw) < 0.04
            && !CotPath.CotAcross(world, g, yaw)
            && CotPath.OverThem(CotPath.LyingAbout(world), g, yaw) < 0.06;

        /// <summary>There is a way there on foot from the ambulance (and not only a wall in between).</summary>
        internal static bool Reached(World world, Vec3 p) =>
            Nav.FindPath(world.level, world.ems?.@base ?? p, p) != null;

        internal static readonly List<double> ROUND = new List<double> {
            0,
            0.6,
            -0.6,
            1.2,
            -1.2,
            1.8,
            -1.8,
            2.5,
            -2.5,
            Math.PI,
        };

        /// <summary>
        /// Where the stretcher is left, pointing at them from a little way off: which way from `p`, and how far from
        /// them whoever pushes it stands. On the side the crew comes from if it fits there, all of it: their own
        /// ambulance is often right behind (it was left standing in the hood of it).
        /// </summary>
        internal static CotSpotResult CotSpot(World world, Vec3 p, double toBase)
        {
            var spots = ROUND.FlatMap(
                r => new List<double> { 3.4, 2.7, 4.2 }.ConvertAll(far => new Long { r = toBase + r, far = far })
            );
            Vec3 At(Long s) => EmsCrew.Ahead(p, s.r, s.far - EmsCrew.GURNEY_REACH);
            var stand = spots.FindAll(s => Free(world, EmsCrew.Ahead(p, s.r, s.far), 0.3) && Free(world, At(s), 0.35));
            var there = stand.FindAll(s => Reached(world, EmsCrew.Ahead(p, s.r, s.far)));
            var good = there.Find(s => CotFits(world, At(s), s.r));
            if (good == null)
            {
                // No room to point it at them: near them whichever way round it fits, in the next room if need be.
                var turns = Js.Range<double>(8, (_, i) => i * Math.PI / 4);
                foreach (var far in new List<double> { 1.6, 2.2, 2.8, 3.4 })
                {
                    foreach (var r in ROUND.Each())
                    {
                        foreach (var turn in turns.Each())
                        {
                            var g = EmsCrew.Ahead(p, toBase + r, far);
                            var push = EmsCrew.Ahead(g, turn, -EmsCrew.GURNEY_REACH);
                            if (CotFits(world, g, turn) && Free(world, push, 0.3) && Reached(world, push))
                                return new CotSpotResult { push = push, yaw = turn };
                        }
                    }
                }
            }
            var s1 = ((good ?? there.At(0)) ?? stand.At(0)) ?? new Long { r = toBase, far = 3.4 };
            return new CotSpotResult { push = EmsCrew.Ahead(p, s1.r, s1.far), yaw = s1.r + Math.PI };
        }

        public static Stations Stations(World world, EmsCall e)
        {
            var p = PatientPos(world, e.patient);
            var toBase = EmsCrew.Towards(p, e.@base);
            var d = SuspectOf(world, e.patient);
            if (d?.state == "in_car")
            {
                var door = (d == world.driver ? Points.PointAt(
                    world,
                    "driverDoor"
                ) : null) ?? EmsCrew.Ahead(p, toBase, 1.2);
                var back = EmsCrew.Towards(door, e.@base);
                var spot = CotSpot(world, door, back);
                return new Stations {
                    treat = door,
                    push = spot.push,
                    treatFace = EmsCrew.Towards(door, p),
                    gurneyYaw = spot.yaw,
                    head = back,
                };
            }
            if (Lying(world, e.patient))
            {
                var head = SharedMath.WrapAngle(HeadDir(world, e.patient));
                // The gurney goes alongside, on the side the crew came from, and the first medic kneels across the
                // patient; against a wall or a car, the medic kneels on the gurney's side instead.
                var near = head + Math.PI / 2;
                if (V8.Cos(near - toBase) < 0) near += Math.PI;
                var layouts = new List<Layouts> {
                    new Layouts { perp = near, gap = 1.05, kneel = -0.62 },
                    new Layouts { perp = near + Math.PI, gap = 1.05, kneel = -0.62 },
                    new Layouts { perp = near, gap = 1.7, kneel = 0.62 },
                    new Layouts { perp = near + Math.PI, gap = 1.7, kneel = 0.62 },
                };
                // Not in the face of an officer who is down there with them, if there is another way.
                foreach (var l in new List<Layouts>(layouts) {
                    Js.Spread(layouts),
                }.Map((x, i) => new Shape12(x) { polite = i < layouts.Count }))
                {
                    var g = EmsCrew.Ahead(p, l.perp, l.gap);
                    var push = EmsCrew.Ahead(g, head, -EmsCrew.GURNEY_REACH);
                    // Level with the chest, not the hips.
                    var treat = EmsCrew.Ahead(EmsCrew.Ahead(p, l.perp, l.kneel), head, 0.3);
                    if (l.polite && !(EmsBeside.NobodyAt(world, treat) && EmsBeside.NobodyKneels(world, treat))) continue;
                    if (!EmsBeside.Reaches(world, p, treat)) continue;
                    if (CotFits(world, g, head)
                        && Free(world, push, 0.3)
                        && Free(world, treat, 0.1)
                        && Reached(world, push))
                        return new Stations {
                            treat = treat,
                            push = push,
                            treatFace = head + Math.PI / 2 + (V8.Sin(l.perp - head) * l.kneel > 0 ? Math.PI : 0),
                            gurneyYaw = head,
                            head = head,
                        };
                }
                // Wedged in somewhere: from whichever side there is room, and the stretcher as near as it will go.
                var part1 = EmsBeside.KneelBeside(world, p, head, toBase);
                var treat1 = part1.at;
                var treatFace = part1.face;
                var spot = CotSpot(world, p, toBase);
                return new Stations {
                    treat = treat1,
                    push = spot.push,
                    treatFace = treatFace,
                    gurneyYaw = spot.yaw,
                    head = head,
                };
            }
            // Standing: round to where they can look them in the eye; or, with no room there, from the way in.
            var yaw = ((ICivilianOrDriverOrWalker)((ICivilianOrDriver)SuspectOf(
                world,
                e.patient
            ) ?? CivOf(world, e.patient)) ?? WalkerOf(world, e.patient))?.yaw;
            var side = yaw == null
                ? (double?)null
                : new List<double> { 0, 0.5, -0.5 }.ConvertAll(
                    r => yaw.Value + r
                ).First(r => Free(world, EmsCrew.Ahead(p, r, 0.8), 0.15));
            var from = side ?? toBase;
            var spot1 = CotSpot(world, p, toBase);
            return new Stations {
                treat = EmsCrew.Ahead(p, from, 0.8),
                push = spot1.push,
                treatFace = from + Math.PI,
                gurneyYaw = spot1.yaw,
                head = toBase,
            };
        }
    }
}
