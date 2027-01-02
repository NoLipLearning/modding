// A takedown while the officer has hold of somebody on his feet (Rules/Sim/Scuffle.cs, "tackle"): the officer's hands on his arms, both of them
// swaying with it, and the officer's lens on him. For the eye only, like Hauling.cs: the rules say where the two are and who is winning.
// Nothing turns itself on: `Install` hangs it on the hooks (Holds.cs), behind Hauling.cs.
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;
using TypesFrame = PaidLeave.Sim.TypesFrame;

namespace PaidLeave.People
{
    public sealed class Clinch
    {
        /// How long the hands take to get there and to let go (s).
        const double ON_S = 0.14, OFF_S = 0.16;
        /// How far down his upper arm they close, from the shoulder (0) to the elbow (1).
        const double DOWN = 0.72;
        /// How far his lens backs off so that a head is not in it (m), and how much of the way it turns to him.
        const double BACK = 0.62, LOOKS = 0.75;
        /// The lens comes forward again slower than the hands let go (s), and waits before it does (`STAYS` - 1 of them): he is out from under it first, on the ground or round behind.
        const double NEAR_S = 0.7, STAYS = 1.8;
        /// The glove lies on his sleeve, not in it (m).
        const double SKIN = 0.055;

        int id = -1, oi = -1;
        double k, eye, back, last = -1, pull;
        World call;
        readonly OnArm[] hands = { new OnArm(0), new OnArm(0) };
        /// The same as the officer himself sees them: on top of the sleeve.
        readonly OnArm[] on = { new OnArm(0), new OnArm(0) };
        readonly Vector3 chest = new Vector3(), way = new Vector3();
        readonly Func<World> world;
        public Clinch(Func<World> world) => this.world = world;

        static readonly Vector3 _a = new Vector3(), _b = new Vector3(), Y = new Vector3(0, 1, 0);
        static readonly Quaternion _q = new Quaternion();
        static readonly Euler _e = new Euler();
        static readonly Matrix4 _m = new Matrix4();
        static double Ease(double x) => x * x * (3 - 2 * x);

        void Body(int n, IPosed who, TypesFrame f, bool free, bool cuffed)
        {
            var w = world();
            if (!Cuffing.Live(w, f)) return;
            if (w != call) (call, id, k, eye, last) = (w, -1, 0, 0, -1);
            var g = w.scuffle;
            var holds = g != null && g.kind == "tackle" && g.si == n;
            if (holds && id != n) (id, oi, k, eye, back, last) = (n, (int)g.oi, 0, 0, 0, f.t);
            if (id != n) return;
            oi = holds ? (int)g.oi : oi;
            var dt = Math.Max(0, Math.Min(0.1, f.t - last));
            last = f.t;
            k = Math.Max(0, Math.Min(1, k + (holds ? dt / ON_S : -dt / OFF_S)));
            var slips = g != null && g.kind == "slip" && g.si == n;
            eye = Math.Max(0, holds || slips ? eye < 1 ? Math.Min(1, eye + dt / ON_S) : STAYS : eye - dt / NEAR_S);
            if (!holds && k == 0 && eye == 0) { id = -1; return; }
            var by = Cuffing.OfficerIn(f, oi);
            if (by == null) return;
            // He throws his shoulders about, hardest right after a yank.
            var since = holds ? f.t - g.lastYank : 9;
            pull = (0.25 + 1.1 * Math.Exp(-Math.Max(0, since) * 3.5)) * (holds ? 0.5 + 0.5 * g.grit : 0.3);
            var h = who.Bones;
            if (free)
            {
                h.spine.quaternion.Multiply(_q.SetFromEuler(_e.Set(V8.Sin(f.t * 7.3 + n) * 0.06 * pull, V8.Sin(f.t * 9.1 + n) * 0.3 * pull, V8.Sin(f.t * 6.1 + n) * 0.14 * pull, "YXZ")));
                h.root.UpdateMatrixWorld(true);
            }
            h.spine.GetWorldPosition(chest);
            way.Set(by.pos.x - chest.x, 0, by.pos.z - chest.z);
            if (way.LengthSq() < 1e-4) way.Set(0, 0, 1);
            way.Normalize();
            // No further back than the wall behind the officer lets him.
            var room = Raycast.Raycast_(w, new Vec3 { x = by.pos.x, y = by.pos.y + 1.2, z = by.pos.z }, new Vec3 { x = way.x, y = 0, z = way.z }, BACK + 0.15)?.dist ?? 9;
            back += (Math.Max(0, Math.Min(BACK, room - 0.15)) - back) * Math.Min(1, dt * 12);
            // The arm on the officer's right is for his right hand, whichever of the man's own it is.
            var right = _a.Set(way.z, 0, -way.x);
            double Side(int s) => h.arms[s].sh.GetWorldPosition(_b).Sub(chest).Dot(right);
            var first = Side(0) > Side(1) ? 0 : 1;
            for (var i = 0; i < 2; i++)
            {
                var arm = h.arms[i == 1 ? first : 1 - first];
                arm.sh.GetWorldPosition(_a);
                arm.el.GetWorldPosition(_b);
                hands[i].p.LerpVectors(_a, _b, DOWN);
                hands[i].up.SubVectors(_a, _b).Normalize();
                hands[i].close = Ease(k);
            }
        }

        bool Mine(int n, TypesFrame f) => id >= 0 && n == oi && k > 0 && Cuffing.Live(world(), f);

        public void Install()
        {
            var (body, hauled, lens, haul) = (Holds.body, Holds.hauled, Holds.lens, Holds.haul);
            Holds.body = (n, h, f, free, cuffed) =>
            {
                body?.Invoke(n, h, f, free, cuffed);
                Body(n, h, f, free, cuffed);
            };
            Holds.hauled = (n, h, f, armed) =>
            {
                hauled?.Invoke(n, h, f, armed);
                if (!Mine(n, f)) return;
                var e = Ease(k);
                h.Bones.spine.quaternion.Multiply(_q.SetFromEuler(_e.Set(0.3 * e, V8.Sin(f.t * 9.1 + id) * 0.16 * pull * e, 0, "YXZ")));
                h.Bones.root.UpdateMatrixWorld(true);
                for (var i = 0; i < (armed ? 1 : 2); i++) Cuffing.Reach(h.Bones, i, hands[i].p, e);
            };
            Holds.lens = (n, cam, f) =>
            {
                lens?.Invoke(n, cam, f);
                if (id < 0 || n != oi || eye <= 0 || !Cuffing.Live(world(), f)) return;
                var e = Ease(Math.Min(1, eye));
                cam.position.AddScaledVector(way, back * e);
                _m.LookAt(cam.position, _a.Copy(chest).SetY(chest.y + 0.2), Y);
                cam.quaternion.Slerp(_q.SetFromRotationMatrix(_m), e * LOOKS);
                cam.quaternion.Multiply(_q.SetFromEuler(_e.Set(V8.Sin(f.t * 7.3) * 0.02 * pull * e, V8.Sin(f.t * 9.1) * 0.03 * pull * e, V8.Sin(f.t * 8.2) * 0.05 * pull * e, "XYZ")));
                cam.UpdateMatrixWorld();
            };
            Holds.haul = (n, cam) =>
            {
                var w = world();
                if (w == null || w.frames.Count == 0 || !Mine(n, w.frames[w.frames.Count - 1])) return haul?.Invoke(n, cam);
                cam.UpdateMatrixWorld();
                var drop = 0.7 * (1 - Ease(k));
                var armed = n < w.officers.Count && w.officers[n].weapon != 0;
                for (var i = 0; i < 2; i++)
                {
                    on[i].p.Copy(hands[i].p).AddScaledVector(_a.SubVectors(cam.position, hands[i].p).Normalize(), SKIN);
                    on[i].up.Copy(hands[i].up);
                    on[i].close = hands[i].close;
                }
                var left = Cuffing.HandOn(on[0], 0, cam, last, drop);
                return armed ? new[] { left } : new[] { left, Cuffing.HandOn(on[1], 1, cam, last, drop) };
            };
        }
    }
}
