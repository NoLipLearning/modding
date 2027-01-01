// Was bridge/haul.ts.
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;
using TypesFrame = PaidLeave.Sim.TypesFrame;
using OfficerFrame = PaidLeave.Sim.OfficerFrame;

namespace PaidLeave.People
{
    /// Pulling somebody out of a brawl: the officer's hands on his arm, and the two of them hauling on it. Whether the hand can be on him
    /// and what it does to both bodies is worked out in Haul.cs, laid on the game's own bodies here. For the eye only: the rules say who has
    /// whom (`world.pull`), where they go and when he is loose again. Out of arm's length there is no hand on him, and none is drawn.
    /// Nothing turns itself on: `Install` hangs it on the hooks (Holds.cs), behind Cuffing.cs and Pull.cs.
    public sealed class Hauling
    {
        const int OUT = Haul.Out;
        const double ARM = (Rig.UpperArm + Rig.ForeArm) * Rig.Scale - 0.012;
        /// How far up his forearm the other hand closes: right behind the elbow.
        const double HIGH = 0.8;
        /// How high an officer's shoulders are (m).
        const double SHOULDERS = 0.98;
        /// Where the player's own hands do it, from his lens (m): low at his side, so that the man's hand isn't in front of his own face.
        /// And how far they reach from it.
        const double OWN_X = 0.44, OWN_Y = -0.3, OWN_Z = -0.62, LONG = 0.95;

        sealed class Man
        {
            public string id;
            public int n, oi = -1;
            public float[] a = new float[OUT], b = new float[OUT];
            public readonly float[] o = new float[OUT];
            public double at = -1, before = -1;
            /// On his arm: the hand by his wrist, and the one behind his elbow.
            public OnArm low, high;
            /// Is the far one within reach (0 to 1)?
            public double both;
            /// How far a partner's closed hand is from where it should be, for the checks (m).
            public double off;
            /// From him to the officer.
            public readonly Vector3 way = new Vector3();
        }

        readonly Func<World> world;
        readonly Haul host = new Haul();
        readonly Dictionary<string, Man> men = new Dictionary<string, Man>();
        /// Whose lens this computer looks through, and where that was.
        int ownOi = -1;
        readonly Vector3 ownP = new Vector3();
        readonly Quaternion ownQ = new Quaternion();
        List<TypesFrame> film;

        public Hauling(Func<World> world) => this.world = world;

        static (Vec3 pos, double yaw)? Spot(TypesFrame f, int n)
        {
            if (n == 0) return f.driver == null ? ((Vec3, double)?)null : (f.driver.pos, f.driver.yaw);
            return f.civilians == null || n > f.civilians.Count || f.civilians[n - 1] == null ? ((Vec3, double)?)null : (f.civilians[n - 1].pos, f.civilians[n - 1].yaw);
        }

        /// Worked out once a tick of the call, and shown in between, so that it is the same for everybody who watches.
        Man Go(World w, string id, TypesFrame f)
        {
            var frames = w.frames;
            if (!ReferenceEquals(frames, film))
            {
                film = frames;
                men.Clear();
                host.Clear();
            }
            men.TryGetValue(id, out var m);
            var held = DriverPull.IsHeld(w, id);
            if (m == null)
            {
                if (!held) return null;
                // A number of his own that is the same on both computers.
                men[id] = m = new Man { id = id, n = id == "driver" ? 0 : 1 + w.civilians.FindIndex(c => c.id == id), low = new OnArm(f.t), high = new OnArm(f.t) };
            }
            if (held) m.oi = (int)w.pull.held[id].oi;
            if (f.t < m.before - 0.05) m.at = -1;
            for (var i = m.at < 0 ? frames.Count - 1 : Math.Max(0, frames.Count - 15); i < frames.Count; i++)
            {
                var tick = frames[i];
                if (tick.t <= m.at + 1e-4) continue;
                var o = Cuffing.OfficerIn(tick, m.oi);
                if (!(Spot(tick, m.n) is { } p) || o == null) continue;
                double dx = o.pos.x - p.pos.x, dz = o.pos.z - p.pos.z, d = V8.Hypot(dx, dz), sin = V8.Sin(p.yaw), cos = V8.Cos(p.yaw);
                if (d == 0) d = 1e-3;
                (m.a, m.b) = (m.b, m.a);
                host.Step(m.n, tick.t, held && o.alive && o.seated != true, (float)d, (float)((dx * sin + dz * cos) / d), (float)((dx * cos - dz * sin) / d), m.b);
                m.before = m.at < 0 ? tick.t - 1 / 30.0 : m.at;
                m.at = tick.t;
            }
            if (!held && m.b[11] == 0)
            {
                men.Remove(id);
                return null;
            }
            var u = Math.Min(1, Math.Max(0, (f.t - m.before) / (m.at == m.before ? 1 : m.at - m.before)));
            for (var i = 0; i < OUT; i++) m.o[i] = (float)(m.a[i] + ((double)m.b[i] - m.a[i]) * u);
            // A side is one or the other, never in between.
            m.o[1] = m.b[1];
            return m;
        }

        static readonly Quaternion _q = new Quaternion();
        static readonly Euler _e = new Euler();
        static readonly Vector3 _a = new Vector3(), _b = new Vector3(), _to = new Vector3(), _from = new Vector3();
        static readonly Vector3 Y = new Vector3(0, 1, 0);

        static void Lean(Bones h, float[] o, int i)
        {
            h.spine.quaternion.Multiply(_q.SetFromEuler(_e.Set(o[i], o[i + 1], o[i + 2], "YXZ")));
            h.root.UpdateMatrixWorld(true);
        }
        static double Near(double spare) => Math.Max(0, Math.Min(1, spare / 0.08));

        /// The man has just been posed: he hangs on the officer's arm, and his own goes out to him.
        void Pulled(string id, IPosed who, TypesFrame f, bool free)
        {
            var w = world();
            if (!Cuffing.Live(w, f)) return;
            var m = Go(w, id, f);
            if (m == null) return;
            var (o, h) = (m.o, who.Bones);
            var by = Cuffing.OfficerIn(f, m.oi);
            if (by == null || !free)
            {
                o[0] = 0;
                return;
            }
            m.way.Set(by.pos.x - h.root.position.x, 0, by.pos.z - h.root.position.z).Normalize();
            h.root.position.AddScaledVector(m.way, o[8]);
            Lean(h, o, 2);
            double k = o[0];
            if (k == 0) return;
            var s = o[1] > 0 ? 0 : 1;
            h.arms[s].sh.GetWorldPosition(_to);
            var mine = ownOi == m.oi;
            double reach;
            if (mine)
            {
                // In the player's own view: up in front of his lens, on the side his arm is on anyway.
                var side = _a.SubVectors(_to, ownP).ApplyQuaternion(_q.Copy(ownQ).Invert()).x < 0 ? -1 : 1;
                _from.Set(OWN_X * side, OWN_Y, OWN_Z).ApplyQuaternion(ownQ).Add(ownP);
                reach = _from.DistanceTo(_to);
            }
            else
            {
                _from.Set(Cuffing.SHOULDER_X * (by.weapon != 0 ? -1 : 1), SHOULDERS, 0).ApplyAxisAngle(Y, by.yaw).Add(_a.Set(by.pos.x, by.pos.y, by.pos.z)).AddScaledVector(m.way, -o[9]);
                reach = _from.DistanceTo(_to) - ARM * 0.72;
            }
            // Stretched as far as there is something to stretch it for, and it sags less the harder they haul.
            _b.Copy(_to).Lerp(_from, Math.Min(1, Math.Min(ARM, Math.Max(0.2, reach)) / _from.DistanceTo(_to)));
            _b.y -= 0.05 * (1 - Math.Min(1, Math.Abs(o[10])));
            // With a chair in that hand he is taken above the elbow, and the chair stays where it is: not in the officer's face.
            var full = s == 1 && m.n > 0 && f.civilians != null && m.n <= f.civilians.Count && !string.IsNullOrEmpty(f.civilians[m.n - 1].hold);
            if (!full) Cuffing.Reach(h, s, _b, k);
            h.root.UpdateMatrixWorld(true);
            var arm = h.arms[s];
            var elbow = (full ? arm.sh : arm.el).GetWorldPosition(_a);
            var wrist = (full ? arm.el : arm.hand).GetWorldPosition(_b);
            void On(OnArm on, double up)
            {
                on.p.LerpVectors(wrist, elbow, up);
                on.up.SubVectors(elbow, wrist).Normalize();
                on.close = k;
            }
            On(m.low, mine ? Cuffing.UP : 0.12);
            On(m.high, HIGH);
            if (mine) m.both = Near(LONG - ownP.DistanceTo(m.high.p));
        }

        /// An officer the others see has just been posed: he leans into it, and his hands go to the man's arm as it is drawn now.
        static void Pulls(Man m, Bones h, OfficerFrame by)
        {
            h.root.position.AddScaledVector(m.way, -m.o[9]);
            Lean(h, m.o, 5);
            double k = m.o[0];
            if (k == 0) return;
            // The hand that has his wrist: his right one, or the left if there is something in it.
            var one = by.weapon != 0 ? 0 : 1;
            Cuffing.Reach(h, one, m.low.p, k);
            if (one == 1)
            {
                m.both = Near(ARM + 0.06 - h.arms[0].sh.GetWorldPosition(_a).DistanceTo(m.high.p));
                if (m.both != 0) Cuffing.Reach(h, 0, m.high.p, k * m.both);
            }
            h.root.UpdateMatrixWorld(true);
            m.off = h.arms[one].hand.GetWorldPosition(_a).DistanceTo(m.low.p);
        }

        Man His(int oi)
        {
            foreach (var m in men.Values) if (m.oi == oi && m.o[11] != 0) return m;
            return null;
        }

        public void Install()
        {
            var (body, hauled, lens) = (Holds.body, Holds.hauled, Holds.lens);
            Holds.body = (id, h, f, free, cuffed) =>
            {
                body?.Invoke(id, h, f, free, cuffed);
                if (id == 0) Pulled("driver", h, f, free && !cuffed);
            };
            Holds.bystander = Pulled;
            Holds.hauled = (oi, h, f, armed) =>
            {
                hauled?.Invoke(oi, h, f, armed);
                var (m, by) = (His(oi), Cuffing.OfficerIn(f, oi));
                if (m != null && by != null && Cuffing.Live(world(), f)) Pulls(m, h.Bones, by);
            };
            Holds.lens = (oi, cam, f) =>
            {
                lens?.Invoke(oi, cam, f);
                ownOi = oi;
                ownP.Copy(cam.position);
                ownQ.Copy(cam.quaternion);
                var m = His(oi);
                if (m == null || !Cuffing.Live(world(), f)) return;
                // He throws himself at it, and it comes up the officer's own arm.
                cam.quaternion.Multiply(_q.SetFromEuler(_e.Set(-0.035 * m.o[10], 0, 0.03 * m.o[10] * m.o[1], "XYZ")));
                cam.UpdateMatrixWorld();
            };
            Holds.haul = (oi, cam) =>
            {
                var m = His(oi);
                var w = world();
                if (m == null || m.o[0] == 0 || !Cuffing.Live(w, film[film.Count - 1])) return null;
                cam.UpdateMatrixWorld();
                var drop = 0.9 * (1 - m.o[0]);
                var armed = oi < w.officers.Count && w.officers[oi].weapon != 0;
                var low = Cuffing.HandOn(m.low, armed ? 0 : 1, cam, m.at, drop);
                return armed ? new[] { low } : new[] { low, Cuffing.HandOn(m.high, 0, cam, m.at, drop + 0.7 * (1 - m.both)) };
            };
        }

        /// For the checks: who is being hauled by whom, and how far off a partner's hand is (m).
        public IEnumerable<(string id, int oi, float[] o, double both, double off)> Now() => men.Values.Select(m => (m.id, m.oi, (float[])m.o.Clone(), m.both, m.off));
    }
}
