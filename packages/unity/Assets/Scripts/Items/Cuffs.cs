using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    /// Handcuffs on somebody's own wrists (`wornCuffs` in cuffKit.ts): a bracelet round each and the chain between them. The bracelets ride on the
    /// forearms and the chain is laid between them every frame, so they fit any pose.
    public sealed class WornCuffs
    {
        const int STEEL = 0x8d95a3;
        /// Round the wrist, to the middle of the steel (rig units); how far a loose one hangs askew; the chain.
        const double R = 0.094, ASKEW = 0.34, DROP = 0.1;
        const int LINKS = 4;
        static BufferGeometry ring, link;
        static readonly Vector3 UP = new Vector3(0, 1, 0);
        /// The lock (x) up, the hole (y) forward.
        static readonly Matrix4 LOCK_UP = new Matrix4().MakeBasis(UP, new Vector3(0, 0, 1), new Vector3(1, 0, 0));
        readonly Vector3 a = new Vector3(), b = new Vector3(), c = new Vector3(), d = new Vector3();
        readonly Quaternion q = new Quaternion();

        /// One bracelet, its hole along y: two bars side by side round the back, one arm between them in front, and the lock.
        static BufferGeometry Bracelet()
        {
            BufferGeometry Bar(double y, double r, double from) => new TorusGeometry(R, r, 6, 16, Math.PI).RotateZ(from).RotateX(Math.PI / 2).Translate(0, y, 0).ToNonIndexed();
            return BufferGeometry.Merge(new[] { Bar(0.015, 0.0115, 0), Bar(-0.015, 0.0115, 0), Bar(0, 0.0125, Math.PI), new BoxGeometry(0.05, 0.05, 0.07).Translate(R + 0.004, 0, 0).ToNonIndexed() });
        }

        readonly Object3D root;
        readonly IReadOnlyList<Object3D> elbows;
        readonly double down;
        readonly Mesh[] rings = new Mesh[2], chain = new Mesh[LINKS];
        /// The bracelet that is not on yet: it dangles from the other.
        Mesh spare;
        bool on;
        /// They are still going on: which wrist has the first one ('L' or 'R'), and whether the second is on too.
        (char first, bool both)? half;

        /// `elbows`: the joints the forearms hang from, left and right, and how far `down` each the wrist is (rig units).
        public WornCuffs(Object3D root, IReadOnlyList<Object3D> elbows, double down) => (this.root, this.elbows, this.down) = (root, elbows, down);

        void Make()
        {
            ring ??= Bracelet();
            link ??= new TorusGeometry(0.5, 0.17, 5, 10).Scale(0.62, 1, 1);
            var steel = Style.Toon(STEEL);
            for (var i = 0; i < 2; i++)
            {
                var m = rings[i] = new Mesh(ring, steel);
                m.position.y = -down;
                m.rotation.order = "YXZ";
                m.rotation.x = i != 0 ? ASKEW : -ASKEW;
                elbows[i].Add(m);
            }
            for (var i = 0; i < LINKS; i++) root.Add(chain[i] = new Mesh(link, steel));
            root.Add(spare = new Mesh(ring, steel));
        }

        public void Set(bool want, (char first, bool both)? part = null)
        {
            if (want == on && part == null && half == null) return;
            on = want;
            half = part;
            if (on && spare == null) Make();
            if (spare == null) return;
            for (var i = 0; i < 2; i++) rings[i].visible = on && (half == null || half.Value.both || i == (half.Value.first == 'L' ? 0 : 1));
            foreach (var m in chain) m.visible = on;
            spare.visible = on && half?.both == false;
        }

        /// Turns a bracelet so its lock is on the side the chain is on, and gives the end of the chain there (in `d`).
        Vector3 Towards(Mesh m, Vector3 at)
        {
            m.parent.WorldToLocal(d.Copy(at)).Sub(m.position);
            m.rotation.y = Math.Atan2(-d.z, d.x);
            m.UpdateMatrixWorld();
            return m.LocalToWorld(d.Set(R + 0.03, 0, 0));
        }

        public void Update()
        {
            if (!on || spare == null) return;
            var one = half?.first == 'R' ? 1 : 0;
            Mesh x = rings[one], y = rings[1 - one];
            var loose = half?.both == false;
            root.UpdateWorldMatrix(true, true);
            x.GetWorldPosition(a);
            if (loose) b.Copy(a).SetY(a.y - 1);
            else y.GetWorldPosition(b);
            c.Copy(Towards(x, b));
            if (loose) b.Copy(c).SetY(c.y - DROP * root.scale.x);
            else b.Copy(Towards(y, a));
            root.WorldToLocal(a.Copy(c));
            root.WorldToLocal(b);
            var far = a.DistanceTo(b);
            // Wrists far apart (thrown about by a car): the chain has snapped.
            var whole = far < 0.5;
            d.Copy(b).Sub(a);
            if (far > 1e-4) d.DivideScalar(far);
            else d.Set(0, -1, 0);
            q.SetFromUnitVectors(UP, d);
            for (var i = 0; i < LINKS; i++)
            {
                var m = chain[i];
                m.visible = whole;
                m.position.Copy(a).Lerp(b, (i + 0.5) / LINKS);
                m.scale.Set(0.034, Math.Max(0.03, far / LINKS * 1.25), 0.034);
                m.quaternion.Copy(q);
                if (i % 2 != 0) m.RotateY(Math.PI / 2);
            }
            if (!loose) return;
            // Its lock up, at the end of the chain, flat to whoever looks at his back.
            spare.position.Copy(b).AddScaledVector(d, R + 0.03);
            spare.quaternion.SetFromRotationMatrix(LOCK_UP);
        }
    }
}
