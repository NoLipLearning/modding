// Was bridge/balance.ts.
using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.People
{
    /// Where the film has somebody in one tick.
    public sealed class Spot
    {
        public double x, z, yaw;
        public IReadOnlyList<double> pose;
    }

    /// People with weight: shoved, hit, stopping dead, limping. Worked out in `PaidLeave.Balance` and laid on the game's own
    /// bodies by whoever poses them. For the eye only: the rules say where everybody is, and nothing here is read by them or
    /// sent to anybody. Nothing turns itself on: whoever wants it gives a body one of these.
    ///
    /// Everybody is worked out once a tick, from the film, and a picture between two ticks shows what is between them. So it comes
    /// out the same for both players, however many pictures a second each of them sees.
    public sealed class Weight : IMover
    {
        const int IN = 21;
        /// How long somebody is worked out after the last thing that threw him about (s). Whoever just stands or strolls costs nothing.
        const double AWAKE_S = 2.2;
        /// What wakes him: his speed changing by this much at once (m/s), or turning this fast (rad/s).
        const double SPEED = 0.45, TURN = 2.5;
        /// Running round a bend, pulling this hard to the side (m/s2), and further than this from every officer nobody sees it (m).
        const double BEND = 2.5, FARTHEST = 35;
        /// Changing speed by this much in the very tick somebody shoves: it was him who was shoved (m/s).
        const double PUSHED = 3;
        /// As long as anybody could be behind: further back it starts afresh (s).
        const double LATE = 0.5;
        const double SAME = 1e-4;
        /// Half as wide as a body, for walls (m).
        const double WIDE = 0.25;
        /// Used to it: people who carry a gun, or work beside them, only blink and duck their heads (share of it).
        const double TRAINED = 0.4;
        /// What one has to hear of it to move at all.
        const double FAINT = 0.12;
        /// Until it is noticed (s), and how fast it gets there (m/s).
        const double NOTICE = 0.05, SOUND = 340;

        /// Every shove and every punch that landed, from the rules' own list, so that a copy that missed a few ticks has them too.
        struct Told
        {
            public double t;
            /// Who the punch landed on, or null: not a punch.
            public string who;
            public double side;
            /// How hard it was: 1 the old hook.
            public double hard;
            public int oi;
            public int? yank;
            /// Whose yank it was: a suspect's number.
            public int si;
        }
        /// Something loud: where, how loud (1: a shot), how far off it still makes people jump (m), who made it and who it hit.
        struct Bang
        {
            public double t, x, z, k, far;
            public string by, hit;
        }

        static readonly PaidLeave.Balance host = new PaidLeave.Balance();
        static int bodies;
        /// The call's film: a copy put right by the server is another world, with the same film.
        static List<TypesFrame> film;
        /// What was last drawn, for the checks.
        static readonly Dictionary<int, float[]> last = new Dictionary<int, float[]>();
        static readonly List<Told> told = new List<Told>();
        static readonly List<Bang> bangs = new List<Bang>();
        static double heard = -1;

        readonly Func<World> world;
        readonly int who = ++bodies;
        /// After the tick before this picture, after the one it is on its way to, and what it shows.
        float[] a = new float[16], b = new float[16];
        readonly float[] @out = new float[16];
        readonly float[] now = new float[IN];
        /// The tick before, so that he wakes up where he was.
        readonly float[] was = new float[IN];
        /// The tick he is worked out to, and the one before it.
        double at = -1, before = -1;
        double until = -1;
        bool on;
        readonly List<Blow> blows = new List<Blow>();
        double vx, vz;
        /// How far over his hips lean.
        double posed;

        public Weight(Func<World> world) => this.world = world;

        static double At(IReadOnlyList<double> list, int i, double otherwise) => i < list.Count ? list[i] : otherwise;

        /// What in the rules' list goes bang. Nobody in the horde ducks: there are too many shots, and too many of them.
        static Bang? Loud(World w, SimEvent e)
        {
            var t = e.t;
            if (w.horde != null) return null;
            Vec3 SpotOf(double? oi)
            {
                var i = (int)(oi ?? 0);
                return (i >= 0 && i < w.officers.Count ? w.officers[i]?.pos : null) ?? w.officer.pos;
            }
            switch (e.type)
            {
                case "shot":
                    {
                        var h = e.hit as Hit;
                        var hit = h?.kind == "driver" ? "suspect:" + Js.Str(h.si ?? 0) : h?.kind == "civilian" ? h.id : null;
                        var by = e.by as string == "officer" ? "officer:" + Js.Str(e.oi ?? 0) : "suspect:" + Js.Str(e.si ?? 0);
                        var from = (XZ)e.from;
                        return new Bang { t = t, x = from.x, z = from.z, k = 1, far = 26, by = by, hit = hit };
                    }
                case "grab":
                    {
                        if (e.phase != "bang") return null;
                        var p = SpotOf(e.oi);
                        return new Bang { t = t, x = p.x, z = p.z, k = 1, far = 26, by = "officer:" + Js.Str(e.oi ?? 0) };
                    }
                case "door":
                    {
                        var d = e.how == "kick" || e.how == "slam" ? w.level.doors?.Find(x => x.id == e.id) : null;
                        return d != null ? new Bang { t = t, x = d.hinge.x, z = d.hinge.z, k = e.how == "kick" ? 0.8 : 0.5, far = 8 } : (Bang?)null;
                    }
                case "crash":
                case "rammed":
                    return new Bang { t = t, x = e.pos.x, z = e.pos.z, k = 0.8, far = 20 };
                case "emsBoom":
                    return new Bang { t = t, x = e.at.x, z = e.at.z, k = 1.1, far = 60 };
                default:
                    return null;
            }
        }

        /// A share of a tenth of a second that is his own, the same for both players.
        static double Own(string name, double t)
        {
            var n = (long)Math.Floor(t * 30 + 0.5);
            for (var i = 0; i < name.Length; i++) n = (n * 31 + name[i]) % 9973;
            return (n % 97) / 97.0;
        }

        static void Listen(World w)
        {
            var now = w.frames[w.frames.Count - 1].t;
            if (now <= heard) return;
            for (var i = w.events.Count - 1; i >= 0; i--)
            {
                var e = w.events[i];
                if (e.t <= heard + SAME) break;
                if (Loud(w, e) is { } bang) bangs.Add(bang);
                if (e.type == "shove" && Js.Truthy(e.hit)) told.Add(new Told { t = e.t });
                // Torn off the officer's gun he is pushed back like by a shove; and every yank goes through the two of them.
                if (e.type == "grab" && e.phase == "win") told.Add(new Told { t = e.t });
                if (e.type == "grab" && e.phase == "yank") told.Add(new Told { t = e.t, yank = (int)(e.oi ?? 0) });
                if (e.type == "scuffle" && e.phase == "yank") told.Add(new Told { t = e.t, yank = (int)(e.oi ?? 0), si = (int)(e.si ?? 0) });
                if (e.type == "punch" && e.phase == "land" && Js.Truthy(e.hit) && e.by as string == "officer" && Js.Truthy(e.target))
                    told.Add(new Told { t = e.t, hard = Combo.Weight(e.kind as string), who = e.target == "driver" ? "suspect:" + Js.Str(e.si ?? 0) : e.target, side = e.hand == "L" ? -0.1 : 0.1, oi = (int)(e.oi ?? 0) });
            }
            heard = now;
            told.RemoveAll(x => !(x.t > now - LATE));
            bangs.RemoveAll(x => !(x.t > now - LATE));
        }

        static OfficerFrame Other(TypesFrame f, int oi) => f.others != null && oi - 1 >= 0 && oi - 1 < f.others.Count ? f.others[oi - 1] : null;

        /// Where the film has somebody in one tick, or null: then the picture has to do.
        public static Spot SpotOf(World w, TypesFrame f, string who)
        {
            if (string.IsNullOrEmpty(who)) return null;
            var n = -1;
            if (who.StartsWith("suspect:", StringComparison.Ordinal) && !int.TryParse(who.Substring(8), out n)) n = -1;
            if (n >= 0)
            {
                var d = n != 0 ? (f.extras != null && n - 1 < f.extras.Count ? f.extras[n - 1] : null) : f.driver;
                return d != null ? new Spot { x = d.pos.x, z = d.pos.z, yaw = d.yaw, pose = d.pose } : null;
            }
            var ci = w.civilians.FindIndex(x => x.id == who);
            var c = f.civilians != null && ci >= 0 && ci < f.civilians.Count ? f.civilians[ci] : null;
            if (c != null) return new Spot { x = c.pos.x, z = c.pos.z, yaw = c.yaw, pose = c.pose };
            for (var i = 0; i < (f.walkers?.Count ?? 0); i++)
                if (Raycast.WalkerId(i) == who)
                {
                    var p = f.walkers[i];
                    return new Spot { x = p.pos.x, z = p.pos.z, yaw = p.yaw };
                }
            return null;
        }

        /// Carried on past the rules' spot, he stops at a wall like anybody else.
        static void Clear(World w, float[] at, float[] o)
        {
            if ((double)Math.Abs(o[0]) + Math.Abs(o[1]) < 0.04) return;
            var p = new Vec3 { x = (double)at[0] + o[0], y = 0, z = (double)at[1] + o[1] };
            double x = p.x, z = p.z;
            PaidLeave.Sim.Player.Collide(p, WIDE, StopCar.GeometryNow(w).solids, PersonalSpace.ANYWHERE);
            // Where the rules have him closer to it than that, that is where he is.
            var free = new Vec3 { x = at[0], y = 0, z = at[1] };
            PaidLeave.Sim.Player.Collide(free, WIDE, StopCar.GeometryNow(w).solids, PersonalSpace.ANYWHERE);
            o[0] = (float)(o[0] + (p.x - x - (free.x - at[0])));
            o[1] = (float)(o[1] + (p.z - z - (free.z - at[1])));
        }

        void Sleep()
        {
            if (on) host.Forget(who);
            on = false;
            last.Remove(who);
            Array.Clear(a, 0, a.Length);
            Array.Clear(b, 0, b.Length);
        }

        /// Everything `Fill` can say of him in the tick at `t`; what only the drawing knows is as in this picture.
        void Fill(World w, TypesFrame tick, in LifeInput f, IReadOnlyList<double> drawn, Gait g)
        {
            var p = SpotOf(w, tick, f.who);
            if (p == null || V8.Hypot(p.x - f.x, p.z - f.z) > 1.5) p = new Spot { x = f.x, z = f.z, yaw = f.yaw };
            var pose = p.pose ?? drawn;
            var up = f.tased == null && At(pose, 0, 0) > 0.8 && Math.Abs(At(pose, 1, 0)) < 0.3;
            var limp = g.limp ?? f.limp ?? "";
            var dead = f.hurtArms ?? "";
            now[0] = (float)p.x;
            now[1] = (float)p.z;
            now[2] = (float)p.yaw;
            now[3] = up ? 1 : 0;
            now[4] = g.moving ? 1 : 0;
            now[5] = (float)g.phase;
            now[6] = (float)g.speed;
            now[7] = (float)g.run;
            now[8] = limp.Contains("L") ? 1 : 0;
            now[9] = limp.Contains("R") ? 1 : 0;
            var reel = f.reel;
            var blind = reel != null && reel.Count > 2 && Js.Truthy(reel[2]);
            now[10] = reel != null && !blind ? (float)Math.Min(1, reel.Count > 1 ? reel[1] ?? 0 : 0) : 0;
            now[11] = f.armsHeld || blind ? 1 : 0;
            now[12] = dead.Contains("L") ? 1 : 0;
            now[13] = dead.Contains("R") ? 1 : 0;
            for (var i = 0; i < 6; i++) now[14 + i] = (float)At(pose, 6 + i, 0);
            now[20] = (float)At(pose, 0, 1);
            posed = At(pose, 1, 0);
        }

        /// One tick on.
        void Tick(World w, TypesFrame frame, in LifeInput f)
        {
            var name = f.who;
            var t = frame.t;
            var dt = t - at;
            (a, b) = (b, a);
            double nx = ((double)now[0] - was[0]) / dt, nz = ((double)now[1] - was[1]) / dt;
            var thrown = V8.Hypot(nx - vx, nz - vz);
            var turned = (double)now[2] - was[2];
            var spin = Math.Abs(V8.Atan2(V8.Sin(turned), V8.Cos(turned))) / dt;
            var k = 1 - V8.Exp(-14 * dt);
            vx += (nx - vx) * k;
            vz += (nz - vz) * k;
            foreach (var e in told)
            {
                if (e.t <= at + SAME || e.t > t + SAME) continue;
                if (e.yank is { } yank)
                {
                    var his = name == "suspect:" + Js.Str((double)e.si);
                    var o = yank != 0 ? Other(frame, yank) : frame.officer;
                    var d = (e.si == 0 ? frame.driver : frame.extras != null && e.si <= frame.extras.Count ? frame.extras[e.si - 1] : null)?.pos;
                    if (o == null || d == null || (!his && name != "officer:" + Js.Str((double)yank))) continue;
                    var l = Js.Or(V8.Hypot(d.x - o.pos.x, d.z - o.pos.z), 1);
                    blows.Add(new Blow { t = e.t, k = his ? 0.4 : 0.3, dx = (d.x - o.pos.x) / l, dz = (d.z - o.pos.z) / l, up = 1, side = 0 });
                    continue;
                }
                if (e.who == null && thrown > PUSHED) blows.Add(new Blow { t = e.t, k = 0, dx = 0, dz = 0, up = 1, side = 0 });
                if (e.who != null && e.who == name)
                {
                    // Told by the picture as well (`jolt`): the rules' own word counts.
                    var when = e.t;
                    blows.RemoveAll(x => !(Math.Abs(x.t - when) > SAME));
                    var o = e.oi != 0 ? Other(frame, e.oi) : frame.officer;
                    double dx = o != null ? now[0] - o.pos.x : 0, dz = o != null ? now[1] - o.pos.z : 0;
                    var l = Js.Or(V8.Hypot(dx, dz), 1);
                    blows.Add(new Blow { t = e.t, k = 1.3 * e.hard, dx = dx / l, dz = dz / l, up = 1.5, side = e.side });
                }
            }
            var starts = new List<(double s, double k, double dx, double dz)>();
            // Somebody on the ground, or folded over, has nowhere left to duck to.
            var upright = f.tased == null && now[20] > 0.3 && Math.Abs(posed) < 0.3;
            foreach (var e in bangs)
            {
                if (e.t <= at + SAME || e.t > t + SAME || !upright || string.IsNullOrEmpty(name) || name == e.by || name == e.hit)
                    continue;
                double dx = now[0] - e.x, dz = now[1] - e.z;
                var d = V8.Hypot(dx, dz);
                var calm = name.StartsWith("officer:", StringComparison.Ordinal) || name == Others.HANDLER ? TRAINED : 1;
                var loud = d < e.far ? e.k * calm * (1 - 0.8 * (d / e.far)) * (0.85 + 0.3 * Own(name, e.t + 1)) : 0;
                if (loud < FAINT) continue;
                var l = Js.Or(d, 1);
                starts.Add((e.t + NOTICE + d / SOUND + Own(name, e.t) * 0.09, loud, dx / l, dz / l));
                until = Math.Max(until, e.t + AWAKE_S);
            }
            foreach (var x in blows) until = Math.Max(until, x.t + AWAKE_S);
            var hurt = (now[4] != 0 && (now[8] != 0 || now[9] != 0)) || now[12] != 0 || now[13] != 0 || now[10] != 0 || now[20] < 0.85;
            var pace = V8.Hypot(nx, nz);
            var bends = pace > 2 && pace < 9 && pace * spin > BEND;
            bool Sees(OfficerFrame o) => V8.Hypot(o.pos.x - now[0], o.pos.z - now[1]) < FARTHEST;
            var seen = Sees(frame.officer);
            for (var i = 0; !seen && i < (frame.others?.Count ?? 0); i++) seen = Sees(frame.others[i]);
            if ((seen && (thrown > SPEED || spin > TURN || bends)) || hurt) until = Math.Max(until, t + AWAKE_S);
            if (t > until)
            {
                Sleep();
                blows.Clear();
            }
            else
            {
                if (!on) host.Step(who, at, was, b);
                on = true;
                foreach (var x in blows) host.Hit(who, x.t, (float)x.k, (float)x.dx, (float)x.dz, (float)x.up, (float)x.side);
                blows.Clear();
                foreach (var (s, loud, dx, dz) in starts) host.Startle(who, s, (float)loud, (float)dx, (float)dz);
                host.Step(who, t, now, b);
                Clear(w, now, b);
            }
            Array.Copy(now, was, IN);
            (before, at) = (at, t);
        }

        public void Hit(in Blow x) => blows.Add(x);

        public void Reset()
        {
            Sleep();
            at = before = until = -1;
            blows.Clear();
        }

        public float[] Step(in LifeInput f, IReadOnlyList<double> pose, Gait g)
        {
            var w = world();
            // Frames of a video of the call are older than the call itself: those are drawn as ever.
            if (w == null || w.frames.Count < 2 || f.t < w.t - 0.2) return null;
            var frames = w.frames;
            if (!ReferenceEquals(frames, film))
            {
                film = frames;
                host.Clear();
                last.Clear();
                told.Clear();
                bangs.Clear();
                heard = f.t - LATE;
            }
            Listen(w);
            if (at < 0 || f.t < before - SAME || f.t > at + LATE)
            {
                Sleep();
                var i = frames.Count - 1;
                while (i > 0 && frames[i].t > f.t + SAME) i--;
                Fill(w, frames[i], f, pose, g);
                Array.Copy(now, was, IN);
                at = before = frames[i].t;
                (vx, vz) = g.moving ? (V8.Sin(f.yaw) * g.speed, V8.Cos(f.yaw) * g.speed) : (0.0, 0.0);
            }
            if (at < f.t - SAME)
            {
                var i = frames.Count;
                while (i > 0 && frames[i - 1].t > at + SAME) i--;
                for (; i < frames.Count && at < f.t - SAME; i++)
                {
                    Fill(w, frames[i], f, pose, g);
                    Tick(w, frames[i], f);
                }
            }
            if (!on) return null;
            var u = at > before ? Math.Min(1, Math.Max(0, (f.t - before) / (at - before))) : 1;
            for (var i = 0; i < 16; i++) @out[i] = (float)(a[i] + ((double)b[i] - a[i]) * u);
            last[who] = @out;
            return @out;
        }

        /// For the checks: what was last drawn of everybody who is being worked out.
        public static List<(int who, float[] @out)> Weighed()
        {
            var all = new List<(int, float[])>();
            foreach (var pair in last) all.Add((pair.Key, (float[])pair.Value.Clone()));
            return all;
        }
    }
}
