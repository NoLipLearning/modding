using System;
using System.Collections.Generic;
using System.Diagnostics;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Views;
using IPerson = PaidLeave.People.IPerson;

namespace PaidLeave.Core
{
    /// In a big crowd (Rules/Sim/Mobs.cs) not everybody is posed anew in every picture: the nearest are, the rest some thirty or fifteen times a
    /// second, and whoever is behind the lens hardly ever. No picture poses more than `Most` of the others, or a slow computer would have to pose all
    /// of them every time and get slower still: whoever has waited longest for their distance goes first. Everybody still goes where the rules have them in every picture. Only for what is drawn.
    public sealed class Glances
    {
        /// This many of the nearest are always posed, if they are this near (m).
        const int NEAREST = 8;
        const double BESIDE = 6;
        /// ... or this near, of a crew that is at work.
        const double CLOSE = 3;
        /// So many of the others at most in one picture, by the quality that is set (`AppUnity`): 12 for High.
        public static int Most = 12;
        /// From here on, and from here on (m), less often still.
        const double NEAR = 12, FAR = 24;
        /// In a blow-up suit there is little to see of a pose: only so many are always posed, and nearer ones than these (m) some thirty times a second.
        const int SUITED = 5;
        const double SUIT_FAR = 10;
        /// From here on (m, seen as through the chest camera) fewer corners will do. A little nearer than that before all of them are back.
        static readonly double[] Rough = { 4.5, 11 };
        const double Back = 0.88;
        /// How much may be made for that in one picture (`SculptBody.SetRough`).
        const int Making = 16;
        int making;
        /// How much smaller things look than through a lens of 70 degrees.
        double lens;
        /// The same for distances squared, and never more than 1: through the wide chest camera nobody is posed less often for it.
        double zoom = 1;

        /// How long a pose may stand (s), a little under 1/30, 1/20, 1/12 and 1/4.
        /// Whoever keeps still can wait longer than whoever moves (`Still`), and only this many of them are so near that they are posed every time.
        const int STILL = 2;
        const double SOON = 0.031, REST = 0.12, NEXT = 0.048, LATER = 0.08, UNSEEN = 0.25, AWAY = 1.5, RISES = 1.6;

        sealed class One
        {
            public double t = double.NegativeInfinity, wall, gap;
            /// How far off (m, squared), and how far off it looks: nearer through a zoom.
            public double far, seen;
            public string pose;
            public bool phone;
            /// How they stood when they were posed last, in the rules' own angles.
            public readonly List<double> stood = new List<double>();
            public double yaw, x, z;
            public bool still;
            /// What they showed on their face, and since when: something new is never waited for.
            public (string name, double from) felt;
            /// When they last lay on the ground. For `RISES` seconds after that they turn as a whole, and a kept pose would stand at an odd angle.
            public double down = double.NegativeInfinity;
            public bool Rises(double t, bool lies) { if (lies) down = t; return Math.Abs(t - down) < RISES; }
            public int i, rough;
            public bool now, unseen, changed, suited;
            public bool Away => unseen && far > 100 && Unseen.Behind(who.Bones.root);
            public double due;
            public bool settled;
            public Action late;
            public IPerson who;
        }
        readonly List<One> all = new List<One>();
        readonly List<One> byDistance = new List<One>();
        readonly Action<int, TypesFrame> pose;
        readonly List<One> waiting = new List<One>();
        static readonly Comparison<One> longest = (a, b) => a.due != b.due ? b.due.CompareTo(a.due) : a.i.CompareTo(b.i);
        static readonly Comparison<One> nearer = (a, b) => a.far != b.far ? a.far.CompareTo(b.far) : a.i.CompareTo(b.i);
        TypesFrame now;
        double wall;
        /// Real seconds; a check that wants the same pictures every time puts its own here.
        public static Func<double> Clock = () => Stopwatch.GetTimestamp() / (double)Stopwatch.Frequency;
        /// Off: everybody in every picture, to measure what it saves.
        public static bool On = true;
        /// How many were posed in this picture (for the checks).
        public int Posed { get; private set; }
        /// ... and in all of them so far.
        public static long All;

        /// Where somebody's limp body is drawn in this picture, if that is not where the rules have it.
        readonly Func<int, TypesFrame, IReadOnlyList<double>> lies;
        public Glances(Action<int, TypesFrame> pose, Func<int, TypesFrame, IReadOnlyList<double>> lies) => (this.pose, this.lies) = (pose, lies);

        int strolled;
        double eyeX, eyeZ;
        public void Begin(TypesFrame f, PerspectiveCamera camera, IReadOnlyList<CivilianDef> defs)
        {
            now = f;
            (eyeX, eyeZ) = (camera.position.x, camera.position.z);
            Posed = strolled = 0;
            making = Making;
            lens = Math.Tan(camera.fov * Math.PI / 360) / Math.Tan(35 * Math.PI / 180);
            zoom = Math.Min(1, lens * lens);
            wall = Clock();
            byDistance.Clear();
            var n = f.civilians?.Count ?? 0;
            for (var i = 0; i < n; i++)
            {
                if (i >= defs.Count || !Mobs.Is(defs[i].id) && !(defs[i].id.Length > 1 && defs[i].id[0] == 'h' && char.IsDigit(defs[i].id[1]))) { if (i < all.Count) all[i] = null; continue; }
                while (all.Count <= i) all.Add(null);
                var s = all[i];
                if (s == null)
                {
                    all[i] = s = new One { i = i };
                    var mine = s;
                    s.late = () => { Done(mine); pose(mine.i, now); };
                }
                s.still = Still(s, f.civilians[i], f);
                var p = f.civilians[i].pos;
                double dx = p.x - camera.position.x, dz = p.z - camera.position.z;
                s.seen = (s.far = dx * dx + dz * dz) * zoom;
                // (Who swells, flies or has no air left is looked at like anybody else.)
                s.suited = f.civilians[i].air is > 0.9 and < 1.1 && Items.Inflatable.KindOf(f.civilians[i].wear) != null;
                byDistance.Add(s);
            }
            People.FaceRig.Afar = Gather.On || byDistance.Count > 0;
            byDistance.Sort(nearer);
            (People.FaceRig.PerPicture, People.FaceRig.Patience) = On && byDistance.Count > 12 ? (3, 0.5) : (7, 0.25);
            waiting.Clear();
            for (var k = 0; k < byDistance.Count; k++)
            {
                var s = byDistance[k];
                s.now = s.who == null || f.t < s.t || k < (s.suited ? SUITED : s.still ? STILL : NEAREST) && s.seen < BESIDE * BESIDE;
                if (s.now) continue;
                s.unseen = Unseen.Is(s.who.Bones.root, s.who.Bones.neck);
                // By the game's time and by the real one: a slowed down replay must not go in steps.
                var old = Math.Max(f.t - s.t, wall - s.wall);
                var wait = s.Away ? AWAY : s.unseen ? UNSEEN : s.seen > (s.suited ? SUIT_FAR * SUIT_FAR : FAR * FAR) ? LATER : s.seen > NEAR * NEAR ? NEXT : SOON;
                // Only breathing, blinking and looking about is left to see of somebody who stands there: one step less often.
                if (s.still && !s.suited && !s.unseen) wait = wait == LATER ? REST : wait == NEXT ? LATER : s.seen > BESIDE * BESIDE ? NEXT : SOON;
                s.due = old / wait;
                if (s.due >= 1) waiting.Add(s);
            }
            waiting.Sort(longest);
            for (var k = 0; k < waiting.Count && k < Most; k++) waiting[k].now = true;
        }

        /// Nothing worth seeing has changed since they were posed: they don't walk, and no joint has turned further than a few degrees.
        bool Still(One s, FrameCivilians c, TypesFrame f)
        {
            const double TURNED = 0.06, ROLLED = 0.004;
            if (c.body == null && (c.stride != null || Math.Abs(c.yaw - s.yaw) > TURNED)) return false;
            var (at, much) = c.body != null ? (lies(s.i, f) ?? c.body, ROLLED) : (c.pose, TURNED);
            if (at == null || at.Count != s.stood.Count) return false;
            for (var i = 0; i < at.Count; i++) if (Math.Abs(at[i] - s.stood[i]) > much) return false;
            return true;
        }
        static (string, double) Felt(FrameCivilians c) => c.expression == null ? default : (c.expression.name, c.expression.from);

        void Roughen(IPerson h, One s)
        {
            var far = Math.Sqrt(s.far) * lens;
            var level = far > Rough[1] * (s.rough > 1 ? Back : 1) ? 2 : far > Rough[0] * (s.rough > 0 ? Back : 1) ? 1 : 0;
            h.Bones.root.rough = level;
            s.changed = !(s.settled && level == s.rough && s.who == h);
            if (!s.changed) return;
            s.rough = level;
            // Somebody new is made ready at once, so that their whole body need not go to the graphics card first.
            if (s.who != h) making = int.MaxValue;
            s.settled = h.SetRough(level, ref making);
            if (s.who != h) making = 0;
        }

        /// Passers-by, in the same way: simpler when far away, and then not posed anew in every picture. True: this one keeps the pose they have.
        public bool Waits(IPerson h, FrameWalkers w, int i, TypesFrame f, PerspectiveCamera camera, Action<int, TypesFrame, double> pose)
        {
            if (!On) return false;
            if (!passers.TryGetValue(h, out var s))
            {
                passers.Add(h, s = new One());
                var mine = s;
                s.late = () => { var gap = Math.Min(0.3, Math.Max(0, now.t - mine.t)); (mine.t, mine.wall) = (now.t, wall); (mine.who.Bones.root.held, mine.who.Bones.root.away) = (false, false); if (now.walkers != null && mine.i < now.walkers.Count) pose(mine.i, now, gap); };
            }
            double dx = w.pos.x - camera.position.x, dz = w.pos.z - camera.position.z;
            (s.far, s.i) = (dx * dx + dz * dz, i);
            s.seen = s.far * zoom;
            Roughen(h, s);
            var plain = s.who == h && w.down != true && w.body == null && string.IsNullOrEmpty(w.who) && !s.Rises(f.t, w.down == true || w.body != null) && s.pose == w.pose;
            (s.who, s.pose) = (h, w.pose);
            if (plain && f.t >= s.t)
            {
                s.unseen = Unseen.Is(h.Bones.root, h.Bones.neck);
                // Only so many of these in one picture as well, but nobody waits twice as long as they should.
                var due = Math.Max(f.t - s.t, wall - s.wall) / (s.Away ? AWAY : s.unseen ? UNSEEN : s.seen > FAR * FAR ? LATER : s.seen > NEAR * NEAR ? NEXT : s.seen > BESIDE * BESIDE ? SOON : 1e-9);
                if (due < 1 || due < 2 && strolled >= Most)
                {
                    h.Bones.root.position.Set(w.pos.x, PaidLeave.People.Hills.Y(w.pos.x, w.pos.z) + (w.ride ?? w.up ?? 0), w.pos.z);
                    h.Bones.root.rotation.Set(0, w.yaw, 0);
                    Hold(h, s);
                    if (s.unseen) Unseen.LeaveOut(h.Bones.root, h.Bones.neck, s.late);
                    return true;
                }
            }
            (s.gap, s.t, s.wall) = (f.t - s.t, f.t, wall);
            if (plain) strolled++;
            (h.Bones.root.alive, h.Bones.root.held, h.Bones.root.away) = (true, false, false);
            return false;
        }
        /// The fire crew and the medics, in the same way: a whole crew in long coats cost as much as a crowd. `plain`: they stand or walk, and do not lie, fall
        /// or ride. `doing`: what they are at; something new is never waited for. True: they keep the pose they have and are only put where the rules have them.
        /// `again` poses them after all, if the picture turns out to show them.
        public bool Rests(IPerson h, bool plain, string doing, double x, double y, double z, double yaw, TypesFrame f, Action again)
        {
            if (!On) return false;
            if (!passers.TryGetValue(h, out var s)) passers.Add(h, s = new One());
            double dx = x - eyeX, dz = z - eyeZ;
            s.seen = (s.far = dx * dx + dz * dz) * zoom;
            Roughen(h, s);
            var risen = !s.Rises(f.t, !plain);
            var same = plain && risen && s.who == h && s.pose == doing && f.t >= s.t;
            (s.who, s.pose) = (h, doing);
            if (same)
            {
                s.unseen = Unseen.Is(h.Bones.root, h.Bones.neck);
                // Whoever stays where they are, and only works with their hands, can wait a step longer: no foot slides.
                double mx = x - s.x, mz = z - s.z;
                var stays = mx * mx + mz * mz < 0.0004 && Math.Abs(yaw - s.yaw) < 0.06;
                var wait = s.Away ? AWAY : s.unseen ? UNSEEN : s.seen > FAR * FAR ? stays ? REST : LATER : s.seen > NEAR * NEAR ? stays ? LATER : NEXT
                    : s.seen > BESIDE * BESIDE ? stays ? NEXT : SOON : stays && s.seen > CLOSE * CLOSE ? SOON : 1e-9;
                var due = Math.Max(f.t - s.t, wall - s.wall) / wait;
                if (due < 1 || due < 2 && strolled >= Most)
                {
                    h.Bones.root.position.Set(x, y, z);
                    h.Bones.root.rotation.Set(0, yaw, 0);
                    Hold(h, s);
                    if (s.unseen) Unseen.LeaveOut(h.Bones.root, h.Bones.neck, () => { Fresh(h, s, f); (s.x, s.z, s.yaw) = (x, z, yaw); again(); });
                    return true;
                }
            }
            Fresh(h, s, f);
            (s.x, s.z, s.yaw) = (x, z, yaw);
            if (same) strolled++;
            return false;
        }
        void Fresh(IPerson h, One s, TypesFrame f)
        {
            (s.gap, s.t, s.wall) = (f.t - s.t, f.t, wall);
            (h.Bones.root.alive, h.Bones.root.held, h.Bones.root.away) = (true, false, false);
        }
        /// How long since this one was posed (s), for how far their legs have gone.
        public double Gap(IPerson h, double gap) => On && passers.TryGetValue(h, out var s) && s.gap > gap && s.gap < 0.3 ? s.gap : gap;
        readonly System.Runtime.CompilerServices.ConditionalWeakTable<IPerson, One> passers = new System.Runtime.CompilerServices.ConditionalWeakTable<IPerson, One>();

        void Done(One s)
        {
            (s.t, s.wall) = (now.t, wall);
            if (s.who != null) (s.who.Bones.root.alive, s.who.Bones.root.held, s.who.Bones.root.away) = (true, false, false);
            Posed++;
            All++;
            if (now.civilians == null || s.i >= now.civilians.Count || s.who == null) return;
            var c = now.civilians[s.i];
            s.yaw = c.yaw;
            s.felt = Felt(c);
            s.stood.Clear();
            if ((c.body != null ? lies(s.i, now) ?? c.body : c.pose) is { } at) s.stood.AddRange(at);
        }
        /// Nothing about them changes until they are posed again (Core/SceneList.cs says the same about them as before).
        static void Hold(IPerson h, One s) => (h.Bones.root.alive, h.Bones.root.held, h.Bones.root.away) = (true, !s.changed, s.Away);

        /// Keeps the pose they have. Whoever falls, gets up, or just took something out is always posed.
        public bool Skips(IPerson h, int i, TypesFrame f)
        {
            if (!On || i >= all.Count || all[i] is not { } s || f.civilians == null || i >= f.civilians.Count) return false;
            Roughen(h, s);
            var c = f.civilians[i];
            var lies = c.body != null;
            var still = !c.gone && (!s.Rises(f.t, lies) || lies && s.still) && c.phone == s.phone && Felt(c) == s.felt;
            // Somebody new, who stands there as they were made.
            if (s.who != h) still = false;
            (s.phone, s.who) = (c.phone, h);
            if (still && !s.now)
            {
                Hold(h, s);
                if (s.unseen) Unseen.LeaveOut(h.Bones.root, h.Bones.neck, s.late);
                return true;
            }
            Done(s);
            return false;
        }

        public void Move(IPerson h, FrameCivilians c)
        {
            var root = h.Bones.root;
            root.visible = true;
            // Whoever lies there is where their limbs are.
            if (c.body != null) return;
            root.position.Set(c.pos.x, c.pos.y, c.pos.z);
            root.rotation.Set(0, c.yaw, 0);
        }
    }
}
