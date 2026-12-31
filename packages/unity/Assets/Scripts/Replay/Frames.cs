using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// The moment between two recorded ones (client/src/video/frames.ts). What cannot be half one thing and half another
    /// comes from the earlier frame.
    public static class Frames
    {
        /// Number of the last frame at or before `t`.
        public static int Index(IReadOnlyList<Frame> frames, double t)
        {
            int lo = 0, hi = frames.Count - 1;
            while (lo < hi)
            {
                var m = (lo + hi + 1) >> 1;
                if (frames[m].t <= t) lo = m; else hi = m - 1;
            }
            return lo;
        }

        static double[] Mix(double[] p, double[] q, double k)
        {
            var o = new double[p.Length];
            for (var j = 0; j < o.Length; j++) o[j] = q != null && j < q.Length ? Num.Lerp(p[j], q[j], k) : p[j];
            return o;
        }
        /// A limp body between two frames. In only one of them (going down, getting up): as the earlier one has it.
        static double[] Limp(double[] p, double[] q, double k) => p == null || q == null || ReferenceEquals(p, q) ? p : Mix(p, q, k);
        /// Going limp, or getting up, happens on one frame: the way they face means another thing on either side of it.
        static double Steady(object p, object q, double k) => p == null == (q == null) ? k : 0;
        static double Turn(double a, double b, double k) => a + Num.Wrap(b - a) * k;
        static T At<T>(List<T> l, int i) where T : class => l != null && i < l.Count ? l[i] : null;

        static Officer Between(Officer a, Officer b, double at)
        {
            var k = Steady(a.body, b.body, at);
            return a.With(o =>
            {
                o.pos = V3.Lerp(a.pos, b.pos, k);
                o.yaw = Turn(a.yaw, b.yaw, k);
                o.pitch = Num.Lerp(a.pitch, b.pitch, k);
                o.aimBlend = Num.Lerp(a.aimBlend, b.aimBlend, k);
                o.recoil = Num.Lerp(a.recoil, b.recoil, k);
                o.lean = Num.Lerp(a.lean ?? 0, b.lean ?? 0, k);
                o.body = Limp(a.body, b.body, k);
            });
        }

        /// The stride between two frames. Starting or stopping counts as a swing growing or dying away.
        static Stride Between(Stride a, Stride b, double k)
        {
            if (a == null && b == null) return null;
            var p = a ?? b.With(s => s.amt = 0);
            var q = b ?? a.With(s => s.amt = 0);
            return p.With(s => (s.phase, s.amt) = (Num.Lerp(p.phase, q.phase, k), Num.Lerp(p.amt, q.amt, k)));
        }
        static double[] Still(double[] pose, Stride s)
        {
            var o = (double[])pose.Clone();
            if (s != null) FromRules.Swing(o, s, -1);
            return o;
        }
        /// Legs in the middle of a stride go round with it, not straight across.
        static (double[], Stride) Between(double[] a, Stride sa, double[] b, Stride sb, double k)
        {
            var pose = Mix(Still(a, sa), Still(b, sb), k);
            var stride = Between(sa, sb, k);
            if (stride != null) FromRules.Swing(pose, stride);
            return (pose, stride);
        }

        static Suspect Between(Suspect a, Suspect b, double at)
        {
            var k = Steady(a.ragdoll, b.ragdoll, at);
            return a.With(o =>
            {
                o.pos = V3.Lerp(a.pos, b.pos, k);
                o.yaw = Turn(a.yaw, b.yaw, k);
                (o.pose, o.stride) = Between(a.pose, a.stride, b.pose, b.stride, k);
                o.doorAngle = Num.Lerp(a.doorAngle, b.doorAngle, k);
                o.ragdoll = Limp(a.ragdoll, b.ragdoll, k);
            });
        }

        /// No car goes faster than this (m/s). Old parts of a long recording keep only one frame a second.
        const double CarFastest = 90;
        /// The same car `dt` seconds on. Usually the one in the same place in the list; when one ahead of it has driven off
        /// for good, everybody behind it moves up, and it is the one nearest to where it was heading.
        static Car Same(Car c, List<Car> was, List<Car> next, int j, double dt)
        {
            bool Alike(Car n, double x, double z, double far) =>
                n != null && n.ambulance == c.ambulance && n.engine == c.engine && n.police == c.police && Num.Hypot(n.pos.x - x, n.pos.z - z) < far;
            var reach = CarFastest * dt;
            if (next?.Count == was.Count && Alike(next[j], c.pos.x, c.pos.z, reach)) return next[j];
            if (next == null) return c;
            var run = (c.speed ?? 0) * dt;
            double hx = c.pos.x + Math.Sin(c.yaw) * run, hz = c.pos.z + Math.Cos(c.yaw) * run;
            return next.Where(n => Alike(n, hx, hz, Math.Min(reach, 10))).OrderBy(n => Num.Hypot(n.pos.x - hx, n.pos.z - hz)).FirstOrDefault() ?? c;
        }

        /// The recording at time `t`; null when it is empty.
        public static Frame At(IReadOnlyList<Frame> frames, double t)
        {
            if (frames.Count == 0) return null;
            var i = Index(frames, t);
            Frame a = frames[i], b = frames[Math.Min(i + 1, frames.Count - 1)];
            var k = b.t > a.t ? Math.Min(1, Math.Max(0, (t - a.t) / (b.t - a.t))) : 0;
            var on = t - a.t;
            return a.With(f =>
            {
                f.t = t;
                // The old code leaves out whatever it does not know.
                f.rest = null;
                f.atShot = t == a.t ? a.atShot : null;
                f.officer = Between(a.officer, b.officer, k);
                f.others = a.others?.Select((o, j) => Between(o, At(b.others, j) ?? o, k)).ToList();
                f.driver = Between(a.driver, b.driver, k);
                f.extras = a.extras?.Select((x, j) => Between(x, At(b.extras, j) ?? x, k)).ToList();
                f.doors = (a.doors ?? new List<double>()).Select((v, j) => b.doors != null && j < b.doors.Count ? Num.Lerp(v, b.doors[j], k) : v).ToList();
                if (a.fleet != null) f.fleet = Between(a.fleet, b.fleet, k);
                f.crashes = a.crashes?.Select(c => c.With(x => x.age += on)).ToList();
                f.mess = a.mess?.Select(m => m.With(x => x.age += on)).ToList();
                f.ram = a.ram?.With(x => x.age += on);
                f.cars = a.cars?.Select((c, j) =>
                {
                    var n = Same(c, a.cars, b.cars, j, b.t - a.t);
                    return c.With(x => (x.pos, x.yaw) = (V3.Lerp(c.pos, n.pos, k), Turn(c.yaw, n.yaw, k)));
                }).ToList();
                f.walkers = a.walkers?.Select((w, j) => Between(w, At(b.walkers, j) ?? w, k)).ToList();
                f.civilians = a.civilians?.Select((c, j) => Between(c, At(b.civilians, j), k)).ToList();
                if (a.ems != null) f.ems = Between(a.ems, b.ems, k);
                if (a.k9 != null) f.k9 = Between(a.k9, b.k9, k);
                if (a.swarm != null) f.swarm = FromRules.SwarmBetween(a.swarm, b.swarm, k);
                if (a.fpv != null) f.fpv = FromRules.FpvBetween(a.fpv, b.fpv, k);
                if (a.fireWays != null) f.fireWays = Ways(a.fireWays, b.fireWays, k);
                if (a.fireCrew != null) f.fireCrew = Between(a.fireCrew, b.fireCrew, k);
            });
        }

        static Walker Between(Walker w, Walker n, double at)
        {
            var k = Steady(w.body, n.body, at);
            // As the old code: `ride`, and anything new, does not get through; false and nought are left out.
            return new Walker
            {
                pos = V3.Lerp(w.pos, n.pos, k), yaw = Turn(w.yaw, n.yaw, k), phase = Num.Lerp(w.phase, n.phase, k),
                down = w.down == true ? true : (bool?)null, pose = string.IsNullOrEmpty(w.pose) ? null : w.pose, cuffs = w.cuffs == true ? true : (bool?)null,
                job = w.job, who = string.IsNullOrEmpty(w.who) ? null : w.who, up = w.up == 0 ? null : w.up, body = Limp(w.body, n.body, k),
            };
        }

        static Civilian Between(Civilian c, Civilian n, double at)
        {
            if (n == null || n.gone != c.gone) return c;
            var k = Steady(c.body, n.body, at);
            return c.With(o =>
            {
                (o.pos, o.yaw) = (V3.Lerp(c.pos, n.pos, k), Turn(c.yaw, n.yaw, k));
                (o.pose, o.stride) = Between(c.pose, c.stride, n.pose, n.stride, k);
                o.body = Limp(c.body, n.body, k);
            });
        }

        /// The handler goes between two frames; the dog stays as recorded.
        static K9 Between(K9 a, K9 b, double at)
        {
            if (b == null) return a;
            K9.Handler p = a.handler, q = b.handler;
            var k = Steady(p.body, q.body, at);
            return a.With(o => o.handler = p.With(h => (h.pos, h.yaw, h.body) = (V3.Lerp(p.pos, q.pos, k), Turn(p.yaw, q.yaw, k), Limp(p.body, q.body, k))));
        }

        static Fleet Between(Fleet a, Fleet b, double k) => a.With(f => f.drones = a.drones.Select(d =>
        {
            var n = b?.drones.Find(x => x.kind == d.kind);
            return n == null ? d : d.With(o => (o.pos, o.yaw) = (V3.Lerp(d.pos, n.pos, k), Turn(d.yaw, n.yaw, k)));
        }).ToList());

        /// What flies, rolls and gets carried moves between two frames; the rest of the burning ground stays as recorded.
        static JToken Ways(JToken a, JToken b, double k)
        {
            if (b == null) return a;
            JObject Moved(JToken from, JToken to, params string[] names)
            {
                var o = new JObject();
                foreach (var p in (JObject)from) o[p.Key] = p.Value;
                foreach (var n in names) o[n] = Num.Lerp((double)from[n], (double)to[n], k);
                return o;
            }
            JArray Each(string list, params string[] names) => new JArray(a[list].Select(e =>
                b[list].FirstOrDefault(x => (double)x["n"] == (double)e["n"]) is JToken n ? Moved(e, n, names) : e));
            var w = Moved(a, b);
            w["embers"] = Each("embers", "x", "y", "z");
            w["tyres"] = Each("tyres", "x", "z", "roll");
            if (a["sheet"] is JObject s && b["sheet"] is JObject s2) w["sheet"] = Moved(s, s2, "x", "z", "y", "down", "open");
            return w;
        }

        static FireCrew Between(FireCrew a, FireCrew b, double at) => a.With(c =>
        {
            c.men = a.men.Select(m =>
            {
                var n = b?.men.Find(x => x.i == m.i);
                if (n == null) return m;
                var k = Steady(m.body, n.body, at);
                return m.With(o =>
                {
                    (o.x, o.z, o.yaw) = (Num.Lerp(m.x, n.x, k), Num.Lerp(m.z, n.z, k), Turn(m.yaw, n.yaw, k));
                    if (n.act == m.act) o.since = Num.Lerp(m.since, n.since, k);
                    o.body = Limp(m.body, n.body, k);
                });
            }).ToList();
            // A hose in an officer's hands goes with them; one that got away goes along the ground.
            c.held = a.held?.Select(h =>
            {
                var n = b?.held?.Find(x => x.man == h.man && x.oi == h.oi);
                return n == null ? h : h.With(o =>
                {
                    (o.x, o.z, o.yaw) = (Num.Lerp(h.x, n.x, at), Num.Lerp(h.z, n.z, at), Turn(h.yaw, n.yaw, at));
                    if (h.load is double l) o.load = Num.Lerp(l, n.load ?? l, at);
                });
            }).ToList();
        });

        static Ems Between(Ems a, Ems b, double k) => a.With(e =>
        {
            e.medics = a.medics.Select(m =>
            {
                var n = b?.medics.Find(x => x.i == m.i) ?? m;
                var at = Steady(m.body, n.body, k);
                return m.With(o =>
                {
                    (o.pos, o.yaw, o.pose) = (V3.Lerp(m.pos, n.pos, at), Turn(m.yaw, n.yaw, at), Mix(m.pose, n.pose, at));
                    if ((m.up ?? 0) != 0 || (n.up ?? 0) != 0) o.up = Num.Lerp(m.up ?? 0, n.up ?? 0, at);
                    o.body = Limp(m.body, n.body, at);
                });
            }).ToList();
            if (a.gurney is Ems.Gurney g && b?.gurney is Ems.Gurney h)
                e.gurney = new Ems.Gurney
                {
                    up = Num.Lerp(g.up ?? 0, h.up ?? 0, k), load = g.load == true ? true : (bool?)null, tilt = Num.Lerp(g.tilt ?? 0, h.tilt ?? 0, k),
                    deck = Num.Lerp(g.deck, h.deck, k), pos = V3.Lerp(g.pos, h.pos, k), yaw = Turn(g.yaw, h.yaw, k),
                };
        });

        /// How it stood when a shot went off, before the hit made anybody fall or drop anything.
        public static Frame AtShot(Frame f)
        {
            var s = f.atShot;
            if (s == null) return f;
            if (s.si == 0) return f.With(o => (o.driver, o.groundGun) = (s.driver, s.groundGun));
            if (At(f.extras, s.si - 1) == null) return f;
            return f.With(o => (o.extras, o.groundGun) = (f.extras.Select((d, i) => i == s.si - 1 ? s.driver : d).ToList(), s.groundGun));
        }
    }
}
