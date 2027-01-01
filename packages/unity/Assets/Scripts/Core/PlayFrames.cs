using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    using Player = PaidLeave.Sim.Player;
    using Stride = PaidLeave.Sim.Stride;
    /// The picture between two ticks (video/frames.ts), made with the types of the rules. The bodycam video has its own, for recordings
    /// it read from a file (Replay/Frames.cs).
    public static class PlayFrames
    {
        /// Index of the last frame at or before t (binary search).
        public static double FrameIndex(List<TypesFrame> frames, double t)
        {
            double lo = 0;
            double hi = frames.Count - 1;
            while (lo < hi)
            {
                var m = Js.Shr(lo + hi + 1, 1);
                if (frames[(int)m].t <= t) lo = m;
                else hi = m - 1;
            }
            return lo;
        }

        internal static Vec3 Lv(Vec3 a, Vec3 b, double k) =>
            new Vec3 {
                x = SharedMath.Lerp(a.x, b.x, k),
                y = SharedMath.Lerp(a.y, b.y, k),
                z = SharedMath.Lerp(a.z, b.z, k),
            };

        /// A limp body between two frames. In only one of them (going down, getting up): as the earlier one has it.
        internal static List<double> Limp(List<double> p, List<double> q, double k) =>
            p != null && q != null && q != p ? p.Map((v, j) => SharedMath.Lerp(v, q.At(j) ?? v, k)) : p;
        /// Going limp, or getting up, happens on one frame: which way they face and how they stand is then a
        /// different thing on either side of it, so they stay as the earlier frame has them.
        internal static double Steady(object p, object q, double k) => !Js.Truthy(p) == !Js.Truthy(q) ? k : 0;

        internal static OfficerFrame LerpOfficer(OfficerFrame a, OfficerFrame b, double at)
        {
            var k = Steady(a.body, b.body, at);
            return Js.Make(new OfficerFrame(a) {
                pos = Lv(a.pos, b.pos, k),
                yaw = a.yaw + SharedMath.WrapAngle(b.yaw - a.yaw) * k,
                pitch = SharedMath.Lerp(a.pitch, b.pitch, k),
                aimBlend = SharedMath.Lerp(a.aimBlend, b.aimBlend, k),
                recoil = SharedMath.Lerp(a.recoil, b.recoil, k),
                lean = SharedMath.Lerp(a.lean, b.lean, k),
            }, o1 =>
            {
                o1.body = Limp(a.body, b.body, k);
            });
        }

        /// The stride between two frames. Starting or stopping counts as a swing growing or dying away.
        internal static Stride StrideAt(Stride a, Stride b, double k)
        {
            if (a == null && b == null) return null;
            var p = a ?? new Stride(b) { amt = 0 };
            var q = b ?? new Stride(a) { amt = 0 };
            return new Stride(p) {
                phase = SharedMath.Lerp(p.phase, q.phase, k),
                amt = SharedMath.Lerp(p.amt, q.amt, k),
            };
        }

        /// The pose between two frames. Legs in the middle of a stride go round with it, not straight across.
        internal static (List<double>, Stride) Between(List<double> a, Stride sa, List<double> b, Stride sb, double k)
        {
            List<double> Still(List<double> p, Stride s)
            {
                var to = p.Slice();
                if (s != null) Gait.Swing(to, s, -1);
                return to;
            }
            var (p1, q) = (Still(a, sa), Still(b, sb));
            var pose = p1.Map((v, j) => SharedMath.Lerp(v, q.At(j) ?? v, k));
            var stride = StrideAt(sa, sb, k);
            if (stride != null) Gait.Swing(pose, stride);
            return (pose, stride);
        }

        internal static SightRulesBody LerpSuspect(SightRulesBody a, SightRulesBody b, double at)
        {
            var k = Steady(a.ragdoll, b.ragdoll, at);
            return Js.Make(new SightRulesBody(a) {
                pos = Lv(a.pos, b.pos, k),
                yaw = a.yaw + SharedMath.WrapAngle(b.yaw - a.yaw) * k,
            }, o1 =>
            {
                (o1.pose, o1.stride) = Between(a.pose, a.stride, b.pose, b.stride, k);
                o1.doorAngle = SharedMath.Lerp(a.doorAngle, b.doorAngle, k);
                o1.ragdoll = a.ragdoll != null
                && b.ragdoll != null
                    ? a.ragdoll.Map((v, j) => SharedMath.Lerp(v, b.ragdoll.At(j) ?? v, k))
                    : a.ragdoll;
            });
        }

        /// No car goes faster than this (m/s). Old parts of a long recording keep only one frame a second.
        internal const double CAR_FASTEST = 90;
        /// The same car in the next frame, `dt` seconds on. Usually the one in the same place in the list; when one
        /// ahead of it has driven off for good (an ambulance, a passing truck) everybody behind it moves up, and it
        /// is the one nearest to where it was heading.
        internal static FrameCars SameCar(FrameCars c, List<FrameCars> was, List<FrameCars> next, double j, double dt)
        {
            bool Alike(FrameCars n, double x, double z, double far) =>
                n != null
                && n.ambulance == c.ambulance
                && n.engine == c.engine
                && n.police == c.police
                && V8.Hypot(n.pos.x - x, n.pos.z - z) < far;
            var far1 = CAR_FASTEST * dt;
            if (next?.Count == was.Count && Alike(next.At(j), c.pos.x, c.pos.z, far1)) return next[(int)j];
            var run = c.speed * dt;
            var x1 = c.pos.x + V8.Sin(c.yaw) * run;
            var z1 = c.pos.z + V8.Cos(c.yaw) * run;
            double Off(FrameCars n) => V8.Hypot(n.pos.x - x1, n.pos.z - z1);
            var near = next?.FindAll(n => Alike(n, x1, z1, Math.Min(far1, 10)));
            return near?.SortJs((p, q) => Off(p) - Off(q)).At(0) ?? c;
        }

        /// Interpolated frame at time t; discrete fields come from the earlier frame.
        public static TypesFrame FrameAt(List<TypesFrame> frames, double t)
        {
            if (frames.Count == 0) return null;
            var i = FrameIndex(frames, t);
            var a = frames[(int)i];
            var b = frames[(int)Math.Min(i + 1, frames.Count - 1)];
            var at = b.t > a.t ? Math.Min(1, Math.Max(0, (t - a.t) / (b.t - a.t))) : 0;
            return new TypesFrame {
                t = t,
                atShot = a.atShot != null && t == a.t ? a.atShot : null,
                officer = LerpOfficer(a.officer, b.officer, at),
                others = a.others != null ? a.others.Map((o, j) => LerpOfficer(o, b.others?.At(j) ?? o, at)) : null,
                driver = LerpSuspect(a.driver, b.driver, at),
                extras = a.extras != null ? a.extras.Map((x, j) => LerpSuspect(x, b.extras?.At(j) ?? x, at)) : null,
                groundGun = a.groundGun,
                doors = (a.doors ?? new List<double>()).Map((v, j) => SharedMath.Lerp(v, b.doors?.At(j) ?? v, at)),
                wedged = a.wedged,
                lifted = a.lifted,
                reels = a.reels,
                limps = a.limps,
                arms = a.arms,
                strips = a.strips,
                glass = a.glass,
                fleet = a.fleet != null ? LerpFleet(a.fleet, b.fleet, at) : null,
                roadwork = a.roadwork,
                crashes = a.crashes != null
                    ? a.crashes.ConvertAll(c => new FrameCrashes(c) { age = c.age + (t - a.t) })
                    : null,
                mess = a.mess != null ? a.mess.ConvertAll(m => new FrameMess(m) { age = m.age + (t - a.t) }) : null,
                ram = a.ram != null ? new FrameRam(a.ram) { age = a.ram.age + (t - a.t) } : null,
                cars = a.cars != null
                    ? a.cars.Map(
                        (c, j) =>
                        {
                            var n = SameCar(c, a.cars, b.cars, j, b.t - a.t);
                            return new FrameCars(c) {
                                pos = Lv(c.pos, n.pos, at),
                                yaw = c.yaw + SharedMath.WrapAngle(n.yaw - c.yaw) * at,
                            };
                        }
                    )
                    : null,
                walkers = a.walkers != null
                    ? a.walkers.Map(
                        (w, j) =>
                        {
                            var n = b.walkers?.At(j) ?? w;
                            var k = Steady(w.body, n.body, at);
                            return Js.Make(new FrameWalkers {
                                pos = Lv(w.pos, n.pos, k),
                                yaw = w.yaw + SharedMath.WrapAngle(n.yaw - w.yaw) * k,
                                phase = SharedMath.Lerp(w.phase, n.phase, k),
                                down = w.down == true ? true : (bool?)null,
                                pose = Js.Truthy(w.pose) ? w.pose : null,
                                cuffs = w.cuffs == true ? true : (bool?)null,
                                job = w.job != null ? w.job : (double?)null,
                                who = Js.Truthy(w.who) ? w.who : null,
                                up = Js.Truthy(w.up) ? w.up : (double?)null,
                            }, o1 =>
                            {
                                o1.body = Limp(w.body, n.body, k);
                            });
                        }
                    )
                    : null,
                civilians = a.civilians != null
                    ? a.civilians.Map(
                        (c, j) =>
                        {
                            var n = b.civilians?.At(j);
                            if (n == null || n.gone != c.gone) return c;
                            var k = Steady(c.body, n.body, at);
                            return Js.Make(new FrameCivilians(c) {
                                pos = Lv(c.pos, n.pos, k),
                                yaw = c.yaw + SharedMath.WrapAngle(n.yaw - c.yaw) * k,
                            }, o2 =>
                            {
                                (o2.pose, o2.stride) = Between(c.pose, c.stride, n.pose, n.stride, k);
                                o2.body = Limp(c.body, n.body, k);
                                if (c.air is { } air && n.air is { } then) o2.air = air + (then - air) * k;
                            });
                        }
                    )
                    : null,
                pieces = a.pieces,
                litter = a.litter,
                acting = a.acting,
                ems = a.ems != null ? LerpEms(a.ems, b.ems, at) : null,
                k9 = a.k9 != null ? LerpK9(a.k9, b.k9, at) : null,
                critters = a.critters,
                swarm = a.swarm != null ? SwarmRules.SwarmBetween(a.swarm, b.swarm, at) : null,
                fpv = a.fpv != null ? FpvRules.FpvBetween(a.fpv, b.fpv, at) : null,
                fires = a.fires,
                fireLines = a.fireLines,
                fireWays = a.fireWays != null ? LerpWays(a.fireWays, b.fireWays, at) : null,
                fireCrew = a.fireCrew != null ? LerpCrew(a.fireCrew, b.fireCrew, at) : null,
            };
        }

        /// The handler goes between two frames; the dog stays as recorded.
        internal static FrameK9 LerpK9(FrameK9 a, FrameK9 b, double at)
        {
            if (b == null) return a;
            var p = a.handler;
            var q = b.handler;
            var k = Steady(p.body, q.body, at);
            return new FrameK9(a) {
                handler = Js.Make(new FrameK9Handler(p) {
                    pos = Lv(p.pos, q.pos, k),
                    yaw = p.yaw + SharedMath.WrapAngle(q.yaw - p.yaw) * k,
                }, o1 =>
                {
                    o1.body = Limp(p.body, q.body, k);
                }),
            };
        }

        internal static FrameFleet LerpFleet(FrameFleet a, FrameFleet b, double k)
        {
            return new FrameFleet(a) {
                drones = a.drones.ConvertAll(
                    d =>
                    {
                        var n = b?.drones.Find(x => x.kind == d.kind);
                        return n != null
                            ? new FrameFleetDrones(d) {
                                pos = Lv(d.pos, n.pos, k),
                                yaw = d.yaw + SharedMath.WrapAngle(n.yaw - d.yaw) * k,
                            }
                            : d;
                    }
                ),
            };
        }

        /// What flies, rolls and gets carried moves between two frames; the rest stays as recorded.
        internal static WaysFrame LerpWays(WaysFrame a, WaysFrame b, double k)
        {
            if (b == null) return a;
            var s = b.sheet;
            return Js.Make(new WaysFrame(a) {
                embers = a.embers.ConvertAll(
                    e =>
                    {
                        var n = b.embers.Find(x => x.n == e.n);
                        return n != null
                            ? new WaysFrameEmbers(e) {
                                x = SharedMath.Lerp(e.x, n.x, k),
                                y = SharedMath.Lerp(e.y, n.y, k),
                                z = SharedMath.Lerp(e.z, n.z, k),
                            }
                            : e;
                    }
                ),
                tyres = a.tyres.ConvertAll(
                    o =>
                    {
                        var n = b.tyres.Find(x => x.n == o.n);
                        return n != null
                            ? new WaysFrameTyres(o) {
                                x = SharedMath.Lerp(o.x, n.x, k),
                                z = SharedMath.Lerp(o.z, n.z, k),
                                roll = SharedMath.Lerp(o.roll, n.roll, k),
                            }
                            : o;
                    }
                ),
            }, o1 =>
            {
                if (a.sheet != null && s != null) {
                    o1.sheet = new WaysFrameSheet(a.sheet) {
                        x = SharedMath.Lerp(a.sheet.x, s.x, k),
                        z = SharedMath.Lerp(a.sheet.z, s.z, k),
                        y = SharedMath.Lerp(a.sheet.y, s.y, k),
                        down = SharedMath.Lerp(a.sheet.down, s.down, k),
                        open = SharedMath.Lerp(a.sheet.open, s.open, k),
                    };
                }
            });
        }

        internal static FrameFireCrew LerpCrew(FrameFireCrew a, FrameFireCrew b, double at)
        {
            return Js.Make(new FrameFireCrew(a) {
                men = a.men.ConvertAll(
                    m =>
                    {
                        var n = b?.men.Find(x => x.i == m.i);
                        if (n == null) return m;
                        var k = Steady(m.body, n.body, at);
                        return Js.Make(new FrameFireCrewMen(m) {
                            x = SharedMath.Lerp(m.x, n.x, k),
                            z = SharedMath.Lerp(m.z, n.z, k),
                            yaw = m.yaw + SharedMath.WrapAngle(n.yaw - m.yaw) * k,
                            @for = n.act == m.act ? SharedMath.Lerp(m.@for, n.@for, k) : m.@for,
                        }, o1 =>
                        {
                            o1.body = Limp(m.body, n.body, k);
                        });
                    }
                ),
            }, o2 =>
            {
                if (a.held != null) {
                    o2.held = a.held.ConvertAll(h => LerpHose(h, b?.held, at));
                }
            });
        }

        /// A hose in an officer's hands goes with them; one that got away goes along the ground.
        internal static HeldHose LerpHose(HeldHose h, List<HeldHose> next, double at)
        {
            var n = next?.Find(x => x.man == h.man && x.oi == h.oi);
            if (n == null) return h;
            return Js.Make(new HeldHose(h) {
                x = SharedMath.Lerp(h.x, n.x, at),
                z = SharedMath.Lerp(h.z, n.z, at),
                yaw = h.yaw + SharedMath.WrapAngle(n.yaw - h.yaw) * at,
            }, o1 =>
            {
                if (!(h.load == null)) {
                    o1.load = SharedMath.Lerp(h.load.Value, (n.load ?? h.load).Value, at);
                }
            });
        }

        internal static FrameEms LerpEms(FrameEms a, FrameEms b, double k)
        {
            return new FrameEms(a) {
                medics = a.medics.ConvertAll(
                    m =>
                    {
                        var n = b?.medics.Find(x => x.i == m.i) ?? m;
                        var at = Steady(m.body, n.body, k);
                        return Js.Make(new FrameEmsMedics(m) {
                            pos = Lv(m.pos, n.pos, at),
                            yaw = m.yaw + SharedMath.WrapAngle(n.yaw - m.yaw) * at,
                            pose = m.pose.Map((v, q) => SharedMath.Lerp(v, n.pose.At(q) ?? v, at)),
                        }, o1 =>
                        {
                            if (Js.Truthy(m.up)
                            || Js.Truthy(n.up)) {
                                o1.up = SharedMath.Lerp(m.up ?? 0, n.up ?? 0, at);
                            }
                            if (m.down == true) {
                                o1.down = true;
                            }
                            o1.body = Limp(m.body, n.body, at);
                        });
                    }
                ),
                gurney = a.gurney != null
                && b?.gurney != null
                    ? new FrameEmsGurney {
                        up = SharedMath.Lerp(a.gurney.up ?? 0, b.gurney.up ?? 0, k),
                        load = a.gurney.load == true ? true : (bool?)null,
                        tilt = SharedMath.Lerp(a.gurney.tilt ?? 0, b.gurney.tilt ?? 0, k),
                        deck = SharedMath.Lerp(a.gurney.deck, b.gurney.deck, k),
                        pos = Lv(a.gurney.pos, b.gurney.pos, k),
                        yaw = a.gurney.yaw + SharedMath.WrapAngle(b.gurney.yaw - a.gurney.yaw) * k,
                    }
                    : a.gurney,
            };
        }

        // Preserve ordinary post-impact playback, even when seeking back across the hold.
        public static TypesFrame ShotFrame(TypesFrame f)
        {
            var s = f.atShot;
            if (s == null) return f;
            if (!Js.Truthy(s.si)) return new TypesFrame(f) { driver = s.driver, groundGun = s.groundGun };
            if (f.extras?.At(s.si - 1) == null) return f;
            return new TypesFrame(f) {
                extras = f.extras.Map((d, i) => i == s.si - 1 ? s.driver : d),
                groundGun = s.groundGun,
            };
        }
    }
}
