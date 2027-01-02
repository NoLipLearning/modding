using System;
using System.Collections.Generic;
using PaidLeave.Three;
using Light = PaidLeave.Three.Light;
using Line = PaidLeave.Three.Line;
using Points = PaidLeave.Three.Points;

namespace PaidLeave.Town
{
    /// Finds out which things of a place never move by themselves (walls, streets, trees), by running its clock for a while right after it is
    /// built, and says so on them (`Object3D.still`): the scene then needn't look at every brick again in every picture. The same test as
    /// `StillTown`'s, in numbers only, as this is done for every place. Whoever does change something in them later has to put up `changed`
    /// (`Touch`). Their paints may change at any time.
    public static class AtRest
    {
        public static int Settle(LevelView view)
        {
            // With everything they hang in: the bank's vault is a call's own piece, deep in the bank.
            var moves = new HashSet<Object3D>();
            foreach (var m in view.Moving()) for (var o = m; o != null; o = o.parent) moves.Add(o);
            var all = new List<(Object3D thing, int from, int to)>();
            view.Update(0);
            view.ShiftAt(0);
            var was = new List<double>();
            foreach (var o in view.root.children)
            {
                if (moves.Contains(o) || !Plain(o)) continue;
                var from = was.Count;
                Look(o, was);
                all.Add((o, from, was.Count));
            }
            var now = new List<double>();
            for (var i = 1; i <= 60; i++)
            {
                view.Update(i < 40 ? i * 0.173 : i * 1.37);
                view.ShiftAt(i % 11 / 10d);
                var n = 0;
                for (var j = 0; j < all.Count; j++)
                {
                    var p = all[j];
                    now.Clear();
                    Look(p.thing, now);
                    if (now.Count != p.to - p.from) continue;
                    var k = 0;
                    while (k < now.Count && now[k] == was[p.from + k]) k++;
                    if (k == now.Count) all[n++] = p;
                }
                all.RemoveRange(n, all.Count - n);
            }
            view.ShiftAt(null);
            view.Update(0);
            foreach (var p in all) p.thing.still = true;
            return all.Count;
        }

        /// Something in the town was changed from outside (hidden, moved, given another shape): everything round it is looked at again.
        public static void Touch(Object3D o) { for (; o != null; o = o.parent) if (o.still) o.changed++; }

        /// Nothing but meshes with ordinary paints: no lamps, no dots, and nothing that asks to be told before it is drawn. (Finer and rougher versions of a thing are
        /// fine: the scene picks those itself.)
        static bool Plain(Object3D top)
        {
            bool plain = true, any = false;
            top.Traverse(o =>
            {
                if (o is Light || o is Points || o is Line || o is Sprite || o.onBeforeRender != null) plain = false;
                if (!(o is Mesh m)) return;
                any = true;
                foreach (var p in m.All()) if (p is ShaderMaterial || p is ArtMaterial) plain = false;
            });
            return plain && any;
        }

        static double Seen(Material p) => p != null && p.visible && p.opacity > 0.001 ? 1 : 0;
        public static void Look(Object3D o, List<double> to)
        {
            to.Add(o.visible ? 1 : 0);
            to.Add(o.children.Count);
            to.Add(o.position.x); to.Add(o.position.y); to.Add(o.position.z);
            to.Add(o.quaternion.x); to.Add(o.quaternion.y); to.Add(o.quaternion.z); to.Add(o.quaternion.w);
            to.Add(o.scale.x); to.Add(o.scale.y); to.Add(o.scale.z);
            if (o is Mesh m && m.geometry != null)
            {
                to.Add(m.geometry.id);
                to.Add(m.geometry.attributes.position?.version ?? -1);
                if (m.materials == null) to.Add(Seen(m.material)); else foreach (var p in m.materials) to.Add(Seen(p));
                // Many of the same: the ducks on the pond swim by where each copy is, not by where the thing is.
                if (o is InstancedMesh many) { to.Add(many.count); to.Add(many.instanceMatrix.version); to.Add(many.instanceColor?.version ?? 0); }
            }
            foreach (var c in o.children) Look(c, to);
        }
    }
}
