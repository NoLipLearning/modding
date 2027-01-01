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
    /// second, and whoever is behind the lens hardly ever. Everybody still goes where the rules have them in every picture. Only for what is drawn.
    public sealed class Glances
    {
        /// This many of the nearest are always posed.
        const int NEAREST = 16;
        /// So many after them (m, and people) get half the pictures, the rest a quarter.
        const int NEAR = 44;
        const double FAR = 24;
        /// From here on (m, seen as through the chest camera) fewer corners will do. A little nearer than that before all of them are back.
        static readonly double[] Rough = { 4.5, 11 };
        const double Back = 0.88;
        /// How much may be made for that in one picture (`SculptBody.SetRough`).
        const int Making = 16;
        int making;
        /// How much smaller things look than through a lens of 70 degrees.
        double lens;

        /// How long a pose may stand (s), a little under 1/30, 1/15 and 1/4.
        const double SOON = 0.031, LATER = 0.064, UNSEEN = 0.25;

        sealed class One
        {
            public double t = double.NegativeInfinity, wall, far;
            public bool lay, phone;
            public int rank, i, rough;
            public bool settled;
            public Action late;
            public IPerson who;
        }
        readonly List<One> all = new List<One>();
        readonly List<One> byDistance = new List<One>();
        readonly Action<int, TypesFrame> pose;
        static readonly Comparison<One> nearer = (a, b) => a.far != b.far ? a.far.CompareTo(b.far) : a.i.CompareTo(b.i);
        TypesFrame now;
        double wall;
        /// Off: everybody in every picture, to measure what it saves.
        public static bool On = true;
        /// How many were posed in this picture (for the checks).
        public int Posed { get; private set; }

        public Glances(Action<int, TypesFrame> pose) => this.pose = pose;

        public void Begin(TypesFrame f, PerspectiveCamera camera, IReadOnlyList<CivilianDef> defs)
        {
            now = f;
            Posed = 0;
            making = Making;
            lens = Math.Tan(camera.fov * Math.PI / 360) / Math.Tan(35 * Math.PI / 180);
            wall = Stopwatch.GetTimestamp() / (double)Stopwatch.Frequency;
            byDistance.Clear();
            var n = f.civilians?.Count ?? 0;
            for (var i = 0; i < n; i++)
            {
                if (i >= defs.Count || !Mobs.Is(defs[i].id)) { if (i < all.Count) all[i] = null; continue; }
                while (all.Count <= i) all.Add(null);
                var s = all[i];
                if (s == null)
                {
                    all[i] = s = new One { i = i };
                    var mine = s;
                    s.late = () => { Done(mine); pose(mine.i, now); };
                }
                var p = f.civilians[i].pos;
                double dx = p.x - camera.position.x, dz = p.z - camera.position.z;
                s.far = dx * dx + dz * dz;
                byDistance.Add(s);
            }
            byDistance.Sort(nearer);
            for (var k = 0; k < byDistance.Count; k++) byDistance[k].rank = k;
        }

        void Roughen(IPerson h, One s)
        {
            var far = Math.Sqrt(s.far) * lens;
            var level = far > Rough[1] * (s.rough > 1 ? Back : 1) ? 2 : far > Rough[0] * (s.rough > 0 ? Back : 1) ? 1 : 0;
            if (s.settled && level == s.rough && s.who == h) return;
            s.rough = level;
            // Somebody new is made ready at once, so that their whole body need not go to the graphics card first.
            if (s.who != h) making = int.MaxValue;
            s.settled = h.SetRough(level, ref making);
            if (s.who != h) making = 0;
        }

        void Done(One s)
        {
            (s.t, s.wall) = (now.t, wall);
            Posed++;
        }

        /// Keeps the pose they have. Whoever lies, falls, or just took something out is always posed.
        public bool Skips(IPerson h, int i, TypesFrame f)
        {
            if (!On || i >= all.Count || all[i] is not { } s || f.civilians == null || i >= f.civilians.Count) return false;
            Roughen(h, s);
            var c = f.civilians[i];
            var lies = c.body != null;
            var still = !c.gone && !lies && !s.lay && c.phone == s.phone && c.expression == null;
            // Somebody new, who stands there as they were made.
            if (s.who != h) still = false;
            (s.lay, s.phone, s.who) = (lies, c.phone, h);
            if (still && s.rank >= NEAREST && f.t >= s.t)
            {
                // By the game's time and by the real one: a slowed down replay must not go in steps.
                var old = Math.Max(f.t - s.t, wall - s.wall);
                var unseen = Unseen.Is(h.Bones.root, h.Bones.neck);
                if (old < (unseen ? UNSEEN : s.rank < NEAR && s.far < FAR * FAR ? SOON : LATER))
                {
                    if (unseen) Unseen.LeaveOut(h.Bones.root, h.Bones.neck, s.late);
                    return true;
                }
            }
            Done(s);
            return false;
        }

        public void Move(IPerson h, FrameCivilians c)
        {
            var root = h.Bones.root;
            root.visible = true;
            root.position.Set(c.pos.x, c.pos.y, c.pos.z);
            root.rotation.Set(0, c.yaw, 0);
        }
    }
}
