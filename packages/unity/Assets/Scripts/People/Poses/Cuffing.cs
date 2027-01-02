// Was bridge/grip.ts.
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Items;
using PaidLeave.Sim;
using PaidLeave.Three;
using TypesFrame = PaidLeave.Sim.TypesFrame;
using OfficerFrame = PaidLeave.Sim.OfficerFrame;

namespace PaidLeave.People
{
    /// A hand of the officer's own on somebody's forearm: where, and which way its elbow lies (world), and how shut it is.
    public sealed class OnArm
    {
        public readonly Vector3 p = new Vector3(), up = new Vector3(0, 1, 0);
        public double close, turn, t;
        public bool over;
        public OnArm(double t) => this.t = t;
    }

    /// An officer's hands on the wrists of whoever is being cuffed, and that person's arms while he fights it: worked out in Grip.cs, laid
    /// on the game's own bodies here. For the eye only: the rules say how far the cuffing is (`cuffProg`) and how it ends, and both stay
    /// where the rules have them. Nothing turns itself on: `Install` hangs it on the hooks (Holds.cs), before Pull.cs and Hauling.cs.
    public sealed class Cuffing
    {
        /// As near as cuffs can be put on (interactions.ts), m.
        const double REACH = 1.9;
        const double UPPER = Rig.UpperArm * Rig.Scale, FORE = Rig.ForeArm * Rig.Scale;
        /// From the hands' work to the officer's lens: back towards him, and up (m).
        const double BACK = 0.4, LENS_UP = 0.42, LOW = 0.62, HIGH = 1.32;
        /// An officer's shoulders from his lens, level (m): out, down, behind.
        internal const double SHOULDER_X = Rig.ShoulderX * Rig.Scale, SHOULDER_Y = 0.33, SHOULDER_Z = 0.1;
        /// How long he takes to bend down to it and to come up again (s).
        const double DOWN_S = 0.28, UP_S = 0.4;
        /// How fast his lens goes after a man who goes down meanwhile (per s).
        const double FOLLOW = 10;
        /// How far up the forearm the hand closes, as in Grip.cs.
        internal const double UP = 0.32;

        sealed class Held
        {
            public int id, oi;
            public double t, w, prog;
            /// The officer's right hand has the arm on that side of him, whichever of the man's own it is.
            public bool crossed, over;
            /// The cuffs are coming off: the same hands and the same way, and the bracelets open one after the other.
            public bool off;
            /// Are his arms ours to move?
            public bool free;
            public readonly float[] o = new float[Grip.Out];
            /// Where his lens is going, what it looks at, and the way there.
            public readonly Vector3 lens = new Vector3(), look = new Vector3(), way = new Vector3();
            /// The officer's hands and the forearm under each. World.
            public OnArm[] hands;
        }
        /// Whoever an officer has or has just had hold of: that body stays out of his lens until he has come up again.
        sealed class Close { public Bones body; public double t, last, w; public readonly Vector3 way = new Vector3(); }
        /// From the lens to his skin at the least (m), how long after the cuffs are on, and how long it takes to come and to go (s).
        const double KEEP = 0.27, AFTER = 1, COME = 0.12, GO = 0.4;

        /// The rules' own progress per officer at the last tick and how fast it goes, so that it runs on between ticks.
        sealed class Went { public double t, p, rate; }

        readonly Func<World> world;
        readonly Grip host = new Grip();
        readonly Dictionary<int, Held> all = new Dictionary<int, Held>();
        readonly Dictionary<int, Went> went = new Dictionary<int, Went>();
        readonly Dictionary<int, Close> close = new Dictionary<int, Close>();
        World call;

        public Cuffing(Func<World> world) => this.world = world;

        /// Frames of a video of the call are older than the call itself: those show what the rules had.
        internal static bool Live(World w, TypesFrame f) => w != null && w.frames.Count > 1 && f.t > w.t - 0.2;
        internal static OfficerFrame OfficerIn(TypesFrame f, int oi) => oi == 0 ? f.officer : f.others != null && oi > 0 && oi <= f.others.Count ? f.others[oi - 1] : null;
        internal static double Ease(double k) => k * k * (3 - 2 * k);

        double Progress(World w, int oi, double t)
        {
            var o = w.officers[oi];
            if (!went.TryGetValue(oi, out var g)) went[oi] = g = new Went { t = w.t, p = o.cuffProg };
            if (w.t != g.t)
            {
                g.rate = o.cuffProg > g.p && g.p >= 0 ? (o.cuffProg - g.p) / (w.t - g.t) : 0;
                (g.t, g.p) = (w.t, o.cuffProg);
            }
            return o.alive && o.cuffProg > 0 ? Math.Max(0.001, o.cuffProg - (w.t - t) * g.rate) : 0;
        }

        /// How far the cuffs are off: a tap of the key (StreetStop.TAP) is not that yet.
        static double Off(double prog) => Math.Max(0, (prog - StreetStop.TAP) / (1 - StreetStop.TAP));

        static Driver Suspect(World w, int id) => id == 0 ? w.driver : id <= w.extras.Count ? w.extras[id - 1] : null;
        static Vec3 Spot(World w, int id) => id < Holds.WALKER_ID ? Suspect(w, id)?.pos : id - Holds.WALKER_ID < w.walkers.Count ? w.walkers[id - Holds.WALKER_ID].pos : null;
        static bool InCuffs(World w, int id) => id < Holds.WALKER_ID ? Suspect(w, id)?.state == "cuffed" : StreetStop.InCuffs(w.walkers[id - Holds.WALKER_ID]);
        static double Far(Vec3 a, Vec3 b) => V8.Hypot(a.x - b.x, a.z - b.z);

        /// The officer who has hold of `id`: the rules take whoever is nearest to him.
        static int Holder(World w, int id)
        {
            var d = Spot(w, id);
            if (d == null) return -1;
            if (id >= Holds.WALKER_ID)
            {
                var by = (int)(w.walkers[id - Holds.WALKER_ID].stop?.by ?? -1);
                return by >= 0 && by < w.officers.Count && w.officers[by].cuffProg > 0 && Far(d, w.officers[by].pos) < REACH ? by : -1;
            }
            for (var i = 0; i < w.officers.Count; i++)
            {
                var o = w.officers[i];
                if (!o.alive || o.cuffProg <= 0 || Far(d, o.pos) > REACH) continue;
                if (w.walkers.Any(x => x.stop != null && x.stop.by == i && Far(x.pos, o.pos) < REACH)) continue;
                var mine = Far(d, o.pos);
                if (Far(w.driver.pos, o.pos) >= mine && w.extras.All(x => Far(x.pos, o.pos) >= mine)) return i;
            }
            return -1;
        }

        /// How hard he fights it, 0 to 1.
        static double Fight(World w, int id, double prog)
        {
            if (id >= Holds.WALKER_ID) return w.walkers[id - Holds.WALKER_ID].stop?.mood == "stand" ? 0.45 : 0.2;
            var d = Suspect(w, id);
            if (d.state == "struggling" || w.scuffle?.si == id) return 1;
            var sour = Math.Max(0, Math.Min(0.6, (60 - d.compliance) / 80)) + (d.temper.kind == "hostile" ? 0.25 : 0);
            // He is about to rip himself loose, and it shows a moment before.
            var tears = id == 0 && DriverTwists.HasTwist(w, "pullAway") ? Math.Max(0, prog - 0.2) * 2.6 : 0;
            return Math.Min(1, 0.15 + sour + tears);
        }

        readonly float[] _in = new float[Grip.In];
        static readonly Quaternion _q = new Quaternion(), _qi = new Quaternion(), _to = new Quaternion();
        static readonly Vector3 _o = new Vector3(), _v = new Vector3(), _a = new Vector3(), _b = new Vector3();
        static readonly Euler _e = new Euler();
        static readonly Matrix4 _m = new Matrix4();
        static readonly Vector3 Y = new Vector3(0, 1, 0);

        /// Points a man's arm (0 left, 1 right): the elbow and the wrist, both in the space of his chest (m). `k`: how much of it.
        static void Aim(Bones h, int s, Vector3 elbow, Vector3 wrist, double k)
        {
            var arm = h.arms[s];
            _a.Copy(arm.sh.position).MultiplyScalar(Rig.Scale);
            var (q, bend) = FoldArms.Solve((elbow.x - _a.x, elbow.y - _a.y, elbow.z - _a.z), (wrist.x - elbow.x, wrist.y - elbow.y, wrist.z - elbow.z));
            arm.sh.quaternion.Slerp(q, k);
            // A loose body's elbow turns any way; a posed one only bends.
            arm.el.quaternion.Slerp(_q.SetFromAxisAngle(_a.Set(1, 0, 0), bend), k);
        }

        /// Wrists behind the back: the hands hang side by side instead of running into each other.
        static void Apart(Bones h)
        {
            var chest = h.spine;
            chest.UpdateWorldMatrix(true, true);
            chest.GetWorldPosition(_o);
            _qi.Copy(chest.GetWorldQuaternion(_q)).Invert();
            for (var s = 0; s < 2; s++)
            {
                var (hand, el) = (h.arms[s].hand, h.arms[s].el);
                var at = hand.GetWorldPosition(_v).Sub(_o).ApplyQuaternion(_qi);
                var k = Math.Min(1, Math.Max(0, (-at.z - 0.1) / 0.1)) * Math.Min(1, Math.Max(0, (0.34 - Math.Abs(at.x)) / 0.14));
                if (k == 0) continue;
                _a.Set(s == 0 ? 0.06 : -0.06, -1, -0.12).Normalize().ApplyQuaternion(_q).ApplyQuaternion(el.GetWorldQuaternion(_to).Invert());
                // No further than a wrist goes without the thumb ending up in the sleeve.
                hand.quaternion.Identity().Slerp(_to.SetFromUnitVectors(_b.Set(0, -1, 0), _a), k * 0.6);
            }
        }

        void Body(int id, IPosed who, TypesFrame f, bool free, bool cuffed)
        {
            var w = world();
            if (!Live(w, f))
            {
                all.Clear();
                return;
            }
            if (Hang(w, id, who, f, free, cuffed)) free = true;
            if (all.TryGetValue(id, out var g))
            {
                if (!close.TryGetValue(g.oi, out var c)) close[g.oi] = c = new Close { last = f.t };
                c.body = who.Bones;
                if (!g.over) c.t = f.t;
                c.way.Copy(g.way);
            }
            if (free && (cuffed || all.ContainsKey(id))) Apart(who.Bones);
        }

        bool Hang(World w, int id, IPosed who, TypesFrame f, bool free, bool cuffed)
        {
            if (w != call)
            {
                call = w;
                all.Clear();
                went.Clear();
                close.Clear();
                host.Clear();
            }
            all.TryGetValue(id, out var g);
            var oi = g != null && !g.over && g.oi < w.officers.Count && w.officers[g.oi].cuffProg != 0 ? g.oi : Holder(w, id);
            // In cuffs already and a key in the lock. A tap of the key is for something else, so not at once.
            bool Key() => cuffed && id >= Holds.WALKER_ID && oi >= 0 && Off(Progress(w, oi, f.t)) > 0;
            if (g == null && (oi < 0 || cuffed && !Key())) return false;
            Held again = null;
            if (g != null && (g.t > f.t || f.t - g.t > 0.4 || g.over && oi >= 0 && (!cuffed || Key())))
            {
                // Hold of him again before the officer had come up: on from where his lens is.
                if (g.t <= f.t && f.t - g.t <= 0.4 && g.oi == oi) again = g;
                all.Remove(id);
                g = null;
                if (oi < 0 || cuffed && !Key()) return false;
            }
            var off = g?.off ?? cuffed;
            var prog = g?.over == true || cuffed && !off ? 0 : oi >= 0 ? Progress(w, oi, f.t) : 0;
            if (off) prog = Off(prog);
            var by = OfficerIn(f, g?.oi ?? oi);
            if (by == null || Spot(w, id) == null) return false;
            var h = who.Bones;
            var chest = h.spine;
            chest.UpdateWorldMatrix(true, true);
            chest.GetWorldPosition(_o);
            chest.GetWorldQuaternion(_q);
            _qi.Copy(_q).Invert();
            // A loose body flat on its chest: the arms can be had. On its back they are left where they are, and only the hands go there.
            free = free || _a.Set(0, 0, 1).ApplyQuaternion(_q).y < (g?.free == true ? -0.2 : -0.5);
            if (g == null) all[id] = g = new Held { id = id, oi = oi, t = f.t, hands = new[] { new OnArm(f.t), new OnArm(f.t) }, free = free, off = off, w = again?.w ?? 0 };
            if (again != null)
            {
                g.look.Copy(again.look);
                g.lens.Copy(again.lens);
            }
            var dt = f.t - (again ?? g).t;
            (g.t, g.free) = (f.t, free);
            if (prog > 0)
            {
                // Where the work is: behind his back, on the officer's side of him.
                _v.Set(by.pos.x - _o.x, 0, by.pos.z - _o.z);
                if (_v.LengthSq() < 1e-4) _v.Set(V8.Sin(by.yaw), 0, V8.Cos(by.yaw));
                g.way.Copy(_v.Normalize());
                // Whose arm is whose is settled before a hand has closed: he may still be going down when it starts.
                var fresh = g.prog == 0 || prog < 0.19;
                var upright = _a.Set(0, 1, 0).ApplyQuaternion(_q).y > 0.6;
                _look.Copy(g.look);
                _lens.Copy(g.lens);
                var back = BACK;
                // On the ground: from the side of him, not over his head.
                if (!upright)
                {
                    var side = _b.Set(1, 0, 0).ApplyQuaternion(_q).SetY(0).Normalize();
                    var on = g.way.MultiplyScalar(0.35).Dot(side) < 0 ? -1 : 1;
                    g.way.AddScaledVector(side, on).Normalize();
                    // A medic bent over him too: at the other end of his back from the medic, or their heads meet. Further still
                    // on this same side, with a counter or a wall across from them.
                    var medic = w.ems?.medics.Find(m => !m.gone && m.seat == null && V8.Hypot(m.pos.x - _o.x, m.pos.z - _o.z) < 1.3);
                    var along = 0.2;
                    if (medic != null)
                    {
                        _v.Set(medic.pos.x - _o.x, 0, medic.pos.z - _o.z);
                        // And his head further back: a brim and a bun need room too.
                        back = BACK + 0.15;
                        along = _v.Dot(_a) > -0.4 ? -0.5 : _v.Dot(side) * on < 0.2 ? 0.2 : 0.4;
                    }
                    g.look.Copy(_o).Add(_a.MultiplyScalar(along)).SetY(_o.y + 0.1);
                }
                else g.look.Copy(_o).AddScaledVector(g.way, 0.2).SetY(_o.y + 0.22);
                g.lens.Copy(g.look).AddScaledVector(g.way, back);
                g.lens.y = Math.Max(by.pos.y + LOW, Math.Min(by.pos.y + HIGH, g.look.y + LENS_UP));
                // From standing over him to down beside him in one move, not from one picture to the next.
                if (g.w > 0)
                {
                    var k2 = 1 - Math.Exp(-dt * FOLLOW);
                    g.look.Copy(_look.Lerp(g.look, k2));
                    g.lens.Copy(_lens.Lerp(g.lens, k2));
                }
                if (fresh && upright && w.opts.handsOn != true) g.crossed = _b.Set(-g.way.z, 0, g.way.x).ApplyQuaternion(_qi).x < 0;
                else if (fresh && !upright)
                {
                    // The officer's hand on the head's side goes over to the far arm, so that his own two never cross.
                    var near = _b.Copy(g.way).ApplyQuaternion(_qi).x > 0;
                    var head = _b.Set(g.way.z, 0, -g.way.x).ApplyQuaternion(_qi).y > 0;
                    g.crossed = head != near;
                }
                g.prog = prog;
                // His hands drop out of the way first, and then the lens goes in.
                if (prog > 0.1) g.w = Math.Min(1, g.w + dt / DOWN_S);
            }
            else
            {
                g.over = true;
                g.w = Math.Max(0, g.w - dt / UP_S);
            }
            var yaw = V8.Atan2(g.way.x, g.way.z);
            var drop = V8.Atan2(g.look.y - g.lens.y, BACK);
            _in[0] = (float)Fight(w, id, g.prog);
            _in[1] = free ? 1 : 0;
            // The picture runs a little behind the rules: for one or two of them they are on and it does not know yet. That is not torn loose.
            var done = cuffed || g.over && InCuffs(w, id);
            _in[2] = off && !done ? 2 : done ? 1 : 0;
            (_in[3], _in[4], _in[5]) = ((float)UPPER, (float)FORE, (float)((UPPER + FORE) * 1.2));
            // Crossed, Grip sees him in a mirror: the arm it calls the left one is his right.
            var flip = g.crossed ? -1 : 1;
            int Side(int i) => g.crossed ? 1 - i : i;
            void Put(int at)
            {
                _v.Sub(_o).ApplyQuaternion(_qi);
                (_in[at], _in[at + 1], _in[at + 2]) = ((float)_v.x * flip, (float)_v.y, (float)_v.z);
            }
            for (var i = 0; i < 2; i++)
            {
                var arm = h.arms[Side(i)];
                arm.sh.GetWorldPosition(_v);
                Put(6 + i * 3);
                arm.el.GetWorldPosition(_v);
                Put(12 + i * 6);
                arm.hand.GetWorldPosition(_v);
                Put(15 + i * 6);
                // His chest leans with what he looks down at, less than his head does.
                _v.Set(SHOULDER_X * (i != 0 ? 1 : -1), -SHOULDER_Y, SHOULDER_Z).ApplyEuler(_e.Set(drop * 0.4, yaw, 0, "YXZ")).Add(g.lens);
                Put(24 + i * 3);
            }
            (_in[30], _in[31]) = ((float)((h.neck.position.y + Rig.HeadY) * Rig.Scale), 0.25f);
            host.Hold(id, f.t, (float)prog, off || free && id < Holds.WALKER_ID && Suspect(w, id).handsBehind, _in, g.o);
            var o = g.o;
            if (o[27] == 0)
            {
                if (g.w == 0) all.Remove(id);
                return free;
            }
            double k = o[25];
            for (var i = 0; i < 6; i++) o[i * 3 + (i > 3 ? 3 : 0)] *= flip;
            if (g.crossed) (o[13], o[14]) = (-o[13], -o[14]);
            if (free)
            {
                chest.quaternion.Multiply(_q.SetFromEuler(_e.Set(o[12] * k, o[13] * k, o[14] * k, "YXZ")));
                for (var i = 0; i < 2; i++) Aim(h, Side(i), At(_v, o, i * 6), At(_b, o, i * 6 + 3), k);
                chest.UpdateWorldMatrix(true, true);
                chest.GetWorldPosition(_o);
                chest.GetWorldQuaternion(_q);
            }
            for (var i = 0; i < 2; i++)
            {
                var hand = g.hands[i];
                At(hand.p, o, 15 + i * 3).ApplyQuaternion(_q).Add(_o);
                h.arms[Side(i)].el.GetWorldPosition(_a);
                h.arms[Side(i)].hand.GetWorldPosition(_b);
                hand.up.SubVectors(_a, _b).Normalize();
                hand.close = o[21 + i];
                // Once closed, on the forearm exactly as it is drawn.
                if (prog > 0) hand.p.Lerp(_v.Copy(_b).Lerp(_a, UP), hand.close);
            }
            if (off && !g.over && who is IPerson freed)
            {
                // The left one opens first, then the right one; the chain hangs from the one that is still shut.
                if (o[24] != 0) freed.Dressed.SetCuffs(false);
                else if (o[23] != 0) freed.Dressed.SetCuffs(true, (g.crossed ? 'L' : 'R', false));
            }
            else if (!off && !cuffed && who is IPerson person)
            {
                bool l = o[23] != 0, r = o[24] != 0;
                if (done) person.Dressed.SetCuffs(true);
                else if (l || r) person.Dressed.SetCuffs(true, (g.crossed ? 'R' : 'L', r));
                else person.Dressed.SetCuffs(false);
            }
            return free;
        }
        static Vector3 At(Vector3 to, float[] o, int i) => to.Set(o[i], o[i + 1], o[i + 2]);

        Held Mine(int oi)
        {
            foreach (var g in all.Values) if (g.oi == oi && g.w > 0) return g;
            return null;
        }

        static readonly Vector3 _look = new Vector3(), _lens = new Vector3(), _near = new Vector3(), _far = new Vector3(), _off = new Vector3();
        /// Out of a round bar between two joints, if the lens is nearer to it than `keep`.
        static void Out(Vector3 lens, Object3D a, double ay, Object3D b, double by, double thick, double keep, Vector3 way)
        {
            a.LocalToWorld(_near.Set(0, ay, 0));
            b.LocalToWorld(_far.Set(0, by, 0)).Sub(_near);
            var k = Math.Max(0, Math.Min(1, _off.SubVectors(lens, _near).Dot(_far) / Math.Max(1e-9, _far.LengthSq())));
            _off.SubVectors(lens, _near.AddScaledVector(_far, k));
            var far = _off.Length();
            if (far >= thick + keep) return;
            // Away from him, and back the way the officer came, so that somebody who drops forward goes down in front of the lens.
            _off.MultiplyScalar(1 / Math.Max(1e-4, far)).AddScaledVector(way, 0.5);
            _off.y += 0.25;
            lens.AddScaledVector(_off.Normalize(), thick + keep - far);
        }

        /// However he goes down, and whoever he is: no part of him comes through the lens.
        void Clear(int oi, Object3D cam, TypesFrame f)
        {
            if (!close.TryGetValue(oi, out var c)) return;
            var on = f.t - c.t < AFTER;
            var dt = Math.Max(0, Math.Min(0.1, f.t - c.last));
            c.last = f.t;
            c.w = Math.Max(0, Math.Min(1, c.w + (on ? dt / COME : -dt / GO)));
            if (!on && c.w == 0 || f.t < c.t - 0.2)
            {
                close.Remove(oi);
                return;
            }
            var (h, keep) = (c.body, KEEP * Ease(c.w));
            h.root.UpdateMatrixWorld(true);
            for (var i = 0; i < 4; i++)
            {
                Out(cam.position, h.neck, 0.1, h.neck, Rig.HeadY, 0.2, keep, c.way);
                Out(cam.position, h.hips, 0, h.neck, 0, 0.17, keep, c.way);
                foreach (var a in h.arms) Out(cam.position, a.sh, 0, a.el, 0, 0.07, keep * 0.6, c.way);
                foreach (var l in h.legs) Out(cam.position, l.hip, 0, l.knee, 0, 0.09, keep, c.way);
            }
            cam.UpdateMatrixWorld();
        }

        void Lens(int oi, Object3D cam, TypesFrame f)
        {
            if (!Live(world(), f)) return;
            Bend(oi, cam, f);
            Clear(oi, cam, f);
        }

        void Bend(int oi, Object3D cam, TypesFrame f)
        {
            var g = Mine(oi);
            if (g == null) return;
            var k = Ease(g.w);
            cam.position.Lerp(g.lens, k);
            // He looks at what his hands do; the player's own look still moves it a little.
            _m.LookAt(cam.position, g.look, Y);
            cam.quaternion.Slerp(_to.SetFromRotationMatrix(_m), k * 0.85);
            // What the other one does to him comes up through his arms.
            var jerk = g.over ? 0 : g.o[26] * 0.02;
            cam.quaternion.Multiply(_to.SetFromEuler(_e.Set(V8.Sin(f.t * 31) * jerk, V8.Sin(f.t * 23) * jerk, V8.Sin(f.t * 27) * jerk * 1.5, "XYZ")));
            cam.UpdateMatrixWorld();
        }

        static readonly Vector3 _x = new Vector3(), _y = new Vector3(), _z = new Vector3(), _w = new Vector3();
        /// How long a hand takes to roll over to the other grip (s).
        const double ROLL_S = 0.18;
        static double[] Mix(double[] a, double[] b, double k)
        {
            var to = new double[a.Length];
            for (var i = 0; i < to.Length; i++) to[i] = a[i] + (b[i] - a[i]) * k;
            return to;
        }
        /// Round something as thick as a sleeve: half way between reaching and holding a bar.
        static readonly double[] ROUND = Mix(HandPoses.POSES["reach"], HandPoses.POSES["hook"], 0.3);

        /// That hand before his lens, `i` 0 his left one. `t`: now; `drop`: still so far below (m); `open`: its fingers before they shut.
        internal static HandPose HandOn(OnArm h, int i, Object3D cam, double t, double drop, string open = "reach", string holds = null)
        {
            _qi.Copy(cam.quaternion).Invert();
            _w.Set(0, 0, -1).ApplyQuaternion(cam.quaternion);
            var flip = i != 0 ? 1 : -1;
            // From above: palm down on the forearm, thumb towards his hand, fingers over it and down the far side.
            _y.Set(SHOULDER_X * flip * 0.6, -SHOULDER_Y, SHOULDER_Z).ApplyQuaternion(cam.quaternion).Add(cam.position);
            _z.SubVectors(h.p, _y).Normalize();
            // The back of the hand to the lens: pointing away from it, the sleeve would lie over the hand that does the work.
            _z.MultiplyScalar(0.4).Add(_w);
            _z.y -= 0.2;
            _x.Set(flip, 0, 0).ApplyQuaternion(cam.quaternion).Lerp(h.up, 0.25 + 0.75 * h.close).Normalize();
            _z.AddScaledVector(_x, -_z.Dot(_x)).Normalize();
            _x.MultiplyScalar(-flip);
            _y.CrossVectors(_z, _x);
            // Fingers never down the picture, or the arm comes from above and lies over everything: with his hand away
            // from the officer the thumb goes towards his elbow instead. It rolls round there, it does not jump.
            var down = _v.Copy(_y).ApplyQuaternion(_qi).y;
            if (down < -0.35) h.over = true;
            else if (down > 0.1) h.over = false;
            var dt = Math.Min(0.1, Math.Max(0, t - h.t));
            h.t = t;
            h.turn = Math.Max(0, Math.Min(1, h.turn + (h.over ? dt : -dt) / ROLL_S));
            if (h.turn != 0)
            {
                _x.ApplyAxisAngle(_z, flip * Math.PI * Ease(h.turn));
                _y.CrossVectors(_z, _x);
            }
            _to.SetFromRotationMatrix(_m.MakeBasis(_x, _y, _z));
            _v.Copy(h.p).AddScaledVector(_y, -0.07).AddScaledVector(_z, -0.075 * (0.4 + 0.6 * h.close));
            cam.WorldToLocal(_v).MultiplyScalar(1 / Sleeve.ARMS_SCALE);
            _v.y -= drop;
            _to.Premultiply(_qi);
            return new HandPose
            {
                side = i != 0 ? "R" : "L", x = _v.x, y = _v.y, z = _v.z, q = new[] { _to.x, _to.y, _to.z, _to.w },
                fingers = Mix(HandPoses.POSES[open], ROUND, h.close), holds = holds,
            };
        }

        IReadOnlyList<HandPose> Hands(int oi, Object3D cam)
        {
            var g = Mine(oi);
            if (g == null || g.over) return null;
            cam.UpdateMatrixWorld();
            // Up from below as he bends down to it, not through whatever is in front of the lens.
            var drop = 1.2 * (1 - Ease(Math.Min(1, Math.Max(0, g.prog - 0.05) / 0.17)));
            if (g.off)
                // A little key between finger and thumb, and the cuffs in his hand once both are open.
                return new[]
                {
                    HandOn(g.hands[0], 0, cam, g.t, drop),
                    HandOn(g.hands[1], 1, cam, g.t, drop, g.hands[1].close < 0.5 ? "pinch" : "reach", g.o[24] != 0 ? "cuffs" : null),
                };
            var cuffs = g.o[24] == 0;
            return new[]
            {
                HandOn(g.hands[0], 0, cam, g.t, drop),
                HandOn(g.hands[1], 1, cam, g.t, drop, cuffs && g.hands[1].close < 0.5 ? "pinch" : "reach", cuffs && g.o[23] == 0 ? "cuffs" : null),
            };
        }

        /// A partner's own arm (0 left, 1 right), bent so that his hand is on it.
        internal static void Reach(Bones h, int s, Vector3 to, double k)
        {
            var chest = h.spine;
            chest.UpdateWorldMatrix(true, true);
            chest.GetWorldPosition(_o);
            _qi.Copy(chest.GetWorldQuaternion(_q)).Invert();
            var S = h.arms[s].sh.position.Clone().MultiplyScalar(Rig.Scale);
            var way = to.Clone().Sub(_o).ApplyQuaternion(_qi).Sub(S);
            var d = Math.Min(UPPER + FORE - 0.004, Math.Max(0.12, way.Length()));
            way.Normalize();
            var along = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d);
            var pole = new Vector3(s == 0 ? 0.7 : -0.7, -1, -0.2);
            pole.AddScaledVector(way, -pole.Dot(way)).Normalize();
            var E = S.Clone().AddScaledVector(way, along).AddScaledVector(pole, Math.Sqrt(Math.Max(0, UPPER * UPPER - along * along)));
            Aim(h, s, E, S.AddScaledVector(way, d), k);
        }

        public void Install()
        {
            Holds.body = Body;
            Holds.lens = Lens;
            Holds.hands = Hands;
            Holds.at = (oi, f) =>
            {
                var g = Mine(oi);
                var o = OfficerIn(f, oi);
                if (g == null || o == null || !Live(world(), f)) return null;
                var k = Ease(g.w);
                // The lens is on his chest, a little ahead of the middle of him.
                double x = g.lens.x + g.way.x * 0.02, z = g.lens.z + g.way.z * 0.02;
                var yaw = V8.Atan2(g.way.x, g.way.z);
                return new Hold
                {
                    x = o.pos.x + (x - o.pos.x) * k, z = o.pos.z + (z - o.pos.z) * k, yaw = o.yaw + V8.Atan2(V8.Sin(yaw - o.yaw), V8.Cos(yaw - o.yaw)) * k,
                    w = k, down = Math.Max(0, Math.Min(1, (1.25 - (g.lens.y - o.pos.y)) / 0.5)),
                };
            };
            Holds.mate = (oi, who) =>
            {
                var g = Mine(oi);
                if (g == null || g.over) return;
                var k = Ease(g.w);
                if (k != 0) for (var i = 0; i < 2; i++) Reach(who.Bones, i, g.hands[i].p, k);
            };
        }

        /// For the checks: who is held, by whom, and how far each closed hand is from the forearm it holds.
        public IEnumerable<(int id, int oi, double w, bool over, float[] o)> Now() => all.Values.Select(g => (g.id, g.oi, g.w, g.over, (float[])g.o.Clone()));
    }
}
