// From packages/sim/src/mess.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Kerbside
    {
        public string kind;
        public double yaw;
    }

    /// <summary>One that was hit: when, and the way the car was going (m/s).</summary>
    public sealed partial class Knocked
    {
        public double x;
        public double z;
        public string kind;
        public double yaw;
        public double at;
        public double vx;
        public double vz;
    }

    public sealed partial class MessRulesMess
    {
        public List<Knocked> knocked;
        /// <summary>The cars that have slid already: each does it once, and there is an end to it.</summary>
        public List<string> slid;
        /// <summary>Somebody of ours started it.</summary>
        public bool? ours;
        /// <summary>When dispatch gets round to it.</summary>
        public double? callAt;
        public bool? told;
    }

    /// <summary>A car sliding: where from, how far on and over, how far round, how long it takes.</summary>
    public sealed partial class Slide
    {
        public double at;
        public double x;
        public double z;
        public double yaw;
        public double on;
        public double over;
        public double turn;
        public double secs;
        /// <summary>How long its driver sits there after it (s).</summary>
        public double sits;
    }

    public sealed partial class Mess
    {
        /// <summary>How long a hydrant spouts, and the road stays wet after that (s).</summary>
        public double spouts;
        public double dries;
        /// <summary>How long fruit is worth slipping on, before it is only a stain (s).</summary>
        public double fruit;
        /// <summary>Middle of the slippery part, out from the kerb, how wide it gets (m), and how long that takes (s).</summary>
        public double @out;
        public double wide;
        public double spreads;
        /// <summary>Cars that can slide on one mess.</summary>
        public double slides;
        /// <summary>Slower than this it just drives through (m/s).</summary>
        public double grip;
        /// <summary>Hit slower than this, they stay up (m/s).</summary>
        public double knock;
    }

    public sealed partial class MessLines
    {
        public string ours;
        public string theirs;
    }

    public sealed partial class Shape15
    {
        public double x;
        public double z;
        public string kind;
        public double yaw;
        public double vx;
        public double vz;
    }

    public static class MessRules
    {
        public static readonly Mess MESS = new Mess {
            spouts = 75,
            dries = 12,
            fruit = 60,
            @out = 4.5,
            wide = 7.5,
            spreads = 7,
            slides = 4,
            grip = 3.5,
            knock = 1.6,
        };

        /// <summary>Half a stand's length along the kerb and half its depth (m).</summary>
        public static readonly XZ STAND_HALF = new XZ { x = 0.95, z = 0.42 };

        internal const double HYDRANT_R = 0.2;

        /// <summary>How often a shift has a driver who isn't looking, and when he comes at the earliest (s).</summary>
        internal const double UNPROMPTED = 0.6;

        internal static readonly List<double> SOONEST = new List<double> { 50, 170 };

        /// <summary>He does it where you can see it: this far from an officer (m).</summary>
        internal static readonly List<double> SEEN = new List<double> { 9, 55 };

        public static readonly MessLines MESS_LINES = new MessLines {
            ours = "Twelve, the hydrant and the fruit. Was that you?",
            theirs = "Twelve, I've got a hydrant down and fruit on the road. Were you there for that?",
        };

        internal static readonly WeakMap<Level, List<Kerbside>> found = new WeakMap<Level, List<Kerbside>>();

        /// <summary>Every hydrant and fruit stand in the level, always in the same order.</summary>
        public static List<Kerbside> Kerbsides(Level level)
        {
            var list = found.Get(level);
            if (list == null)
            {
                list = new List<Kerbside>();
                foreach (var p in level.props)
                {
                    object model = p.@params?["model"];
                    var at = new CotSpot { x = p.pos.x, z = p.pos.z, yaw = p.rotY ?? 0 };
                    if (p.kind == "decor"
                        && Js.Same(p.@params?["type"], "hydrant")
                        || p.kind == "prop"
                        && Js.Same(model, "hydrant"))
                    {
                        list.Add(
                            Js.Make(new Kerbside { kind = "hydrant" }, o1 =>
                            {
                                o1.Assign(at);
                            })
                        );
                    }
                    else if (p.kind == "prop" && Js.Same(model, "fruit_stand"))
                    {
                        list.Add(
                            Js.Make(new Kerbside { kind = "stand" }, o2 =>
                            {
                                o2.Assign(at);
                            })
                        );
                    }
                }
                found.Set(level, list);
            }
            return list;
        }

        /// <summary>(By where it is: a call's level has its own list.)</summary>
        internal static bool? Down(World world, Kerbside it) =>
            world.mess?.knocked.Exists(k => k.x == it.x && k.z == it.z);

        /// <summary>Where the road is slippery because of this one, and how far out; nothing when it is over.</summary>
        internal static Keep Patch(World world, Knocked k)
        {
            var age = world.t - k.at;
            var lasts = k.kind == "hydrant" ? MESS.spouts + MESS.dries : MESS.fruit;
            if (age < 0.6 || age > lasts) return null;
            return new Keep {
                x = k.x + V8.Sin(k.yaw) * MESS.@out,
                z = k.z + V8.Cos(k.yaw) * MESS.@out,
                r = MESS.wide * Math.Min(1, Math.Sqrt(age / MESS.spreads)),
            };
        }

        /// <summary>Whether a car here has nothing under its tyres to hold on to.</summary>
        public static bool Slippery(World world, XZ p)
        {
            return world.mess?.knocked.Exists(
                k =>
                {
                    var wet = Patch(world, k);
                    return wet != null
                    && V8.Hypot(p.x - wet.x, p.z - wet.z) < wet.r;
                }
            ) == true;
        }

        /// <summary>How near a point is to a car's bodywork (m, 0 inside it).</summary>
        internal static double Gap(IGapCar car, XZ p)
        {
            var half = car.half ?? VehicleRules.CAR_HALF;
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            var dx = p.x - car.pos.x;
            var dz = p.z - car.pos.z;
            return V8.Hypot(
                Math.Max(0, Math.Abs(dx * c - dz * s) - half.x),
                Math.Max(0, Math.Abs(dx * s + dz * c) - half.z)
            );
        }

        /// <summary>Whether this car, standing like this, has it.</summary>
        internal static bool Touches(IGapCar car, Kerbside it)
        {
            if (Math.Abs(it.x - car.pos.x) + Math.Abs(it.z - car.pos.z) > 8) return false;
            if (it.kind == "hydrant") return Gap(car, it) < HYDRANT_R;
            var s = V8.Sin(it.yaw);
            var c = V8.Cos(it.yaw);
            return new List<double> { -0.6, 0, 0.6 }.Exists(
                k => Gap(car, new XZ { x = it.x + c * k, z = it.z - s * k }) < STAND_HALF.z
            );
        }

        /// <summary>Down it goes.</summary>
        internal static void Knock(World world, Kerbside it, XZ v, bool ours)
        {
            var m = world.mess ??= new MessRulesMess { knocked = new List<Knocked>(), slid = new List<string>() };
            m.knocked.Add(new Knocked(it) { at = world.t, vx = v.x, vz = v.z });
            if (ours) m.ours = true;
            world.events.Add(
                new SimEvent { t = world.t, type = "mess", what = it.kind, at = new Vec3 { x = it.x, y = 0, z = it.z } }
            );
            // Both ends of it have gone: somebody rings it in.
            if (m.told != true && m.knocked.Exists(a => a.kind != it.kind && V8.Hypot(a.x - it.x, a.z - it.z) < 25))
            {
                m.told = true;
                m.callAt = world.t + 5;
            }
            if (it.kind != "stand") return;
            // Whoever is right by the stand goes over with it.
            var speed = Js.Or(V8.Hypot(v.x, v.z), 1);
            foreach (var p in CarHit.OnFoot(world))
                if (p.kind != "officer" && p.kind != "suspect" && V8.Hypot(p.pos.x - it.x, p.pos.z - it.z) < 1.3)
                    CarHit.BowlOver(world, p, new XZ { x = v.x / speed, z = v.z / speed }, 3, "skid");
        }

        internal static double Ease(double k) => k * k * (3 - 2 * k);

        /// <summary>Where a sliding car is `t` seconds into it.</summary>
        internal static CotSpot Along(Slide s, double t)
        {
            var k = Math.Min(1, t / s.secs);
            // It loses speed evenly all the way.
            var u = 1 - (1 - k) * (1 - k);
            var sin = V8.Sin(s.yaw);
            var cos = V8.Cos(s.yaw);
            var over = s.over * Ease(u);
            return new CotSpot {
                x = s.x + sin * s.on * u - cos * over,
                z = s.z + cos * s.on * u + sin * over,
                yaw = s.yaw + s.turn * Ease(u),
            };
        }

        /// <summary>A slide that ends well: clear of walls, of other cars and of officers all the way.</summary>
        internal static bool Clear(World world, Vehicle car, Slide s)
        {
            var ghost = new Vehicle(car) { pos = new Vec3(car.pos) };
            var officers = world.officers.FindAll(o => o.alive && o.seated != true);
            for (double t = 0; t <= s.secs; t += 0.1)
            {
                var p = Along(s, t);
                ghost.pos = new Vec3 { x = p.x, y = car.pos.y, z = p.z };
                ghost.yaw = p.yaw;
                if (VehicleRules.CarBlocked(world, ghost)) return false;
                if (officers.Exists(o => Gap(ghost, o.pos) < 1.2)) return false;
                foreach (var c in world.cars)
                    if (c != car && V8.Hypot(c.pos.x - p.x, c.pos.z - p.z) < 4.4) return false;
            }
            return true;
        }

        /// <summary>Ends up `past` metres beyond it, back end first, having been round `turn`; it has to be hit on the way.</summary>
        internal static Slide SlideInto(World world, Vehicle car, Kerbside it, List<double> turns)
        {
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            var dx = it.x - car.pos.x;
            var dz = it.z - car.pos.z;
            var ahead = dx * s + dz * c;
            var side = -dx * c + dz * s;
            // On the driver's own side of the road, and far enough on to be sideways by the time it is there.
            if (ahead < 5 || ahead > 19 || side < 2 || side > 6) return null;
            foreach (var turn in turns.Each())
            {
                foreach (var past in new List<double> { 1.6, 0.8, 0 })
                {
                    var on = ahead + past;
                    // Square across the road its tail reaches out 2.4 m; straight on, its flank 0.95.
                    var reach = Js.Truthy(turn) ? VehicleRules.CAR_HALF.z : VehicleRules.CAR_HALF.x;
                    var over = side - reach + (it.kind == "hydrant" ? 0.1 : -0.05);
                    var slide = new Slide {
                        at = world.t,
                        x = car.pos.x,
                        z = car.pos.z,
                        yaw = car.yaw,
                        on = on,
                        over = over,
                        turn = turn,
                        secs = 2 * on / Math.Max(5, Math.Abs(car.speed)),
                        sits = 2.6,
                    };
                    var hit = false;
                    for (double t = 0; t <= slide.secs
                    && !hit; t += 0.05)
                    {
                        var p = Along(slide, t);
                        hit = Touches(new GapCar(car) { pos = new Vec3 { x = p.x, y = 0, z = p.z }, yaw = p.yaw }, it);
                    }
                    if (hit && Clear(world, car, slide)) return slide;
                }
            }
            return null;
        }

        /// <summary>Quarter of the way round with its tail to the kerb, or three quarters, the long way.</summary>
        internal static readonly List<double> ROUND = new List<double> { -Math.PI * 1.5, Math.PI / 2 };

        /// <summary>A car in traffic is on it: into the next thing along, or if there is nothing left, right round once.</summary>
        internal static void Slides(World world, Vehicle car, double i)
        {
            var m = world.mess;
            if (m.slid.Count >= MESS.slides || m.slid.Contains(car.id) || Math.Abs(car.speed) < MESS.grip) return;
            if (!Slippery(world, car.pos)) return;
            var turns = Js.Truthy((world.seed + i) % 2) ? ROUND : new List<double> { ROUND[1], ROUND[0] };
            Slide slide = null;
            Kerbsides(world.level).ForAll(
                it =>
                {
                    if (slide == null && Down(world, it) != true && V8.Hypot(it.x - car.pos.x, it.z - car.pos.z) < 21)
                        slide = SlideInto(world, car, it, turns);
                }
            );
            if (slide == null)
            {
                // Nothing for it to hit. (Not in a bend: it would be off the road.)
                var spin = new Slide {
                    at = world.t,
                    x = car.pos.x,
                    z = car.pos.z,
                    yaw = car.yaw,
                    on = 9,
                    over = 0,
                    turn = Math.PI * 2,
                    secs = 18 / Math.Max(6, car.speed),
                    sits = 1.4,
                };
                if (Math.Abs(car.steer) > 0.08 || !Clear(world, car, spin)) return;
                slide = spin;
            }
            m.slid.Add(car.id);
            car.slide = slide;
            world.events.Add(new SimEvent { t = world.t, type = "carSkid", id = car.id, at = new Vec3(car.pos) });
        }

        /// <summary>One tick of a slide. True while there is one: nobody is driving.</summary>
        public static bool Sliding(World world, Vehicle car)
        {
            var s = car.slide;
            if (s == null) return false;
            var t = world.t - s.at;
            if (car.ai == null || car.ai.mode != "drive" || t > s.secs + s.sits || car.rail != null)
            {
                car.slide = null;
                car.speed = 0;
                return false;
            }
            var p = Along(s, t);
            var was = new XZ { x = car.pos.x, z = car.pos.z };
            // Somebody walked in front of it, or parked there: it stops where it is.
            var ghost = new Vehicle(car) { pos = new Vec3(car.pos) { x = p.x, z = p.z }, yaw = p.yaw };
            var blocked = t < s.secs && (VehicleRules.CarBlocked(world, ghost) || world.officers.Exists(
                o => o.alive
                && o.seated != true
                && Gap(ghost, o.pos) < 0.45
            ));
            if (blocked)
            {
                s.x = was.x;
                s.z = was.z;
                s.yaw = car.yaw;
                s.on = 0;
                s.over = 0;
                s.turn = 0;
                s.at = world.t - s.secs;
                car.speed = 0;
                return true;
            }
            car.pos.x = p.x;
            car.pos.z = p.z;
            car.yaw = SharedMath.WrapAngle(p.yaw);
            car.steer = t < s.secs && Js.Truthy(s.turn) ? -Js.Sign(s.turn) * 0.45 : 0;
            var v = new XZ { x = (p.x - was.x) / Types.DT, z = (p.z - was.z) / Types.DT };
            var speed = V8.Hypot(v.x, v.z);
            // What the wheels and the people about go by.
            car.speed = speed * V8.Cos(V8.Atan2(v.x, v.z) - car.yaw);
            if (speed > 1)
                foreach (var q in CarHit.OnFoot(world))
                    if (q.kind != "officer" && q.kind != "suspect" && Gap(car, q.pos) < 0.3)
                        CarHit.BowlOver(
                            world,
                            q,
                            new XZ { x = v.x / speed, z = v.z / speed },
                            Math.Min(5, speed),
                            "skid"
                        );
            return true;
        }

        /// <summary>A car with a player at the wheel is going too fast for the water or the fruit under it (see `vehicle.ts`).</summary>
        public static bool NoGrip(World world, Vehicle car) =>
            world.mess != null
            && Math.Abs(car.speed) > MESS.grip * 1.5
            && Slippery(world, car.pos);

        /// <summary>A driver who isn't looking: some shifts, once, and only where one of you can see it.</summary>
        internal static void Unprompted(World world)
        {
            if (world.mess != null
                || world.opts.patrol != true
                || world.pursuit != null
                || world.mission.tut != null
                || world.opts.horde == true)
                return;
            var dice = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x6d355), 0));
            if (dice.Next() > UNPROMPTED || world.t < SOONEST[0] + dice.Next() * (SOONEST[1] - SOONEST[0])) return;
            var first = dice.Next() < 0.6 ? "hydrant" : "stand";
            var all = Kerbsides(world.level);
            foreach (var car in world.cars.Each())
            {
                if (car.ai?.mode != "drive"
                    || Js.Truthy(car.ai.off)
                    || Js.Truthy(car.ai.rageT)
                    || car.slide != null
                    || car.speed < 6)
                    continue;
                if (Math.Abs(car.steer) > 0.06) continue;
                foreach (var it in all.Each())
                {
                    if (it.kind != first || V8.Hypot(it.x - car.pos.x, it.z - car.pos.z) > 21) continue;
                    // Only where it will set off something else.
                    if (!all.Exists(o => o.kind != first && V8.Hypot(o.x - it.x, o.z - it.z) < 20)) continue;
                    var near = Js.Min(
                        world.officers.FindAll(o => o.alive).ConvertAll(o => V8.Hypot(o.pos.x - it.x, o.pos.z - it.z))
                    );
                    if (near < SEEN[0] || near > SEEN[1]) continue;
                    var slide = SlideInto(world, car, it, new List<double> { 0 });
                    if (slide == null) continue;
                    world.mess = new MessRulesMess {
                        knocked = new List<Knocked>(),
                        slid = new List<string> { car.id },
                    };
                    car.slide = slide;
                    return;
                }
            }
        }

        /// <summary>Once a tick, after the cars have moved.</summary>
        public static void UpdateMess(World world)
        {
            var all = Kerbsides(world.level);
            if (all.Count == 0) return;
            Unprompted(world);
            foreach (var car in world.cars.Each())
            {
                var v = car.speed;
                if (Math.Abs(v) < MESS.knock && car.slide == null) continue;
                var ours = car.ai == null
                && car.seats[0] >= 0;
                var way = car.slide != null ? car.slide.yaw : car.yaw + (car.drift ?? 0);
                all.ForAll(
                    it =>
                    {
                        if (Down(world, it) == true || !Touches(car, it)) return;
                        var s = car.slide != null ? Math.Max(3, Math.Abs(v)) : v;
                        Knock(world, it, new XZ { x = V8.Sin(way) * s, z = V8.Cos(way) * s }, ours);
                        if (ours) car.speed *= 0.85;
                    }
                );
            }
            var m = world.mess;
            if (m == null) return;
            world.cars.ForAll(
                (car, i) =>
                {
                    if (car.ai?.mode == "drive" && car.slide == null && car.rail == null && !Js.Truthy(car.flats))
                        Slides(world, car, i);
                }
            );
            if (m.callAt != null && world.t >= m.callAt.Value)
            {
                m.callAt = null;
                if (world.opts.patrol == true && world.pursuit == null)
                    MissionRules.Radio(world, m.ours == true ? MESS_LINES.ours : MESS_LINES.theirs);
            }
        }

        /// <summary>Stands that are still up are solid to people on foot.</summary>
        public static void RoundStands(World world, XZ p, double r)
        {
            Kerbsides(world.level).ForAll(
                it =>
                {
                    if (it.kind != "stand"
                        || Math.Abs(p.x - it.x) + Math.Abs(p.z - it.z) > 3
                        || Down(world, it) == true)
                        return;
                    var s = V8.Sin(it.yaw);
                    var c = V8.Cos(it.yaw);
                    var dx = p.x - it.x;
                    var dz = p.z - it.z;
                    var lx = dx * c - dz * s;
                    var lz = dx * s + dz * c;
                    var ox = STAND_HALF.x + r - Math.Abs(lx);
                    var oz = STAND_HALF.z + r - Math.Abs(lz);
                    if (ox <= 0 || oz <= 0) return;
                    if (ox < oz) lx = (STAND_HALF.x + r) * Js.Or(Js.Sign(lx), 1);
                    else lz = (STAND_HALF.z + r) * Js.Or(Js.Sign(lz), 1);
                    p.x = it.x + lx * c + lz * s;
                    p.z = it.z - lx * s + lz * c;
                }
            );
        }

        /// <summary>The same mess in another world (patrol to call and back), on its clock.</summary>
        public static void MoveMess(World from, World to)
        {
            if (from.mess == null) return;
            var by = to.t - from.t;
            to.mess = new MessRulesMess(from.mess) {
                slid = new List<string>(from.mess.slid),
                knocked = from.mess.knocked.ConvertAll(k => new Knocked(k) { at = k.at + by }),
            };
            to.mess.callAt = null;
        }

        public static List<FrameMess> MessFrame(World world)
        {
            return world.mess.knocked.ConvertAll(
                arg =>
                {
                    var k = new Shape15(arg);
                    return new FrameMess(k) { age = world.t - arg.at };
                }
            );
        }
    }
}
