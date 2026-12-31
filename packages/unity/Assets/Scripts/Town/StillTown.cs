using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;
using Light = PaidLeave.Three.Light;
using Line = PaidLeave.Three.Line;
using Points = PaidLeave.Three.Points;

namespace PaidLeave.Town
{
    /// The part of a place that never moves or changes (walls, streets, trees, furniture), built here and drawn from here,
    /// while the script engine still draws the rest: doors, lamps, set pieces, blinking signs, cars.
    /// Each thing that hangs straight under the place is one `Piece`. The old side has the same things in the same order, so
    /// it finds its own by number, looks whether they really are the same, and says which ones it leaves to us (`Take`).
    public sealed class StillTown
    {
        public sealed class Piece
        {
            public Object3D thing;
            /// Its number under the place, and in the group there that it hangs in (-1: in none).
            public int index, inner;
            /// How many meshes and corners it has, and a sum of some of its corners.
            public int meshes, corners;
            public double sum;
        }

        /// What goes under one of SceneList's roots.
        public readonly Group group = new Group { name = "still town", still = true };
        public readonly List<Piece> pieces = new List<Piece>();
        /// Everything else of the same place.
        public readonly LiveTown live;
        public readonly Level level;
        /// The meshes of what was taken, in the order in which the old side counts its own.
        readonly List<Object3D> taken = new List<Object3D>();
        readonly HashSet<int> hidden = new HashSet<int>();

        /// `knock`: the old side knocks tables about (bridge/limp.ts), so it goes on drawing them and what stands on them.
        public StillTown(Level level, double maxAniso, NightLook look, bool knock)
        {
            // Built all the same and then thrown away. The same tables as `TABLES` in limp.ts.
            Func<Sim.Piece, Object3D, Batch> aside = (p, _) => knock && (p.furniture == "table" || p.furniture == "coffeeTable") ? new Batch() : null;
            var (piece, onTop) = (Loose.piece, Loose.onTop);
            if (knock && piece == null) Loose.piece = Loose.onTop = aside;
            this.level = level;
            var view = new LevelView(level, maxAniso, new Scene(), look);
            (Loose.piece, Loose.onTop) = (piece, onTop);
            var moves = new HashSet<Object3D>(view.Moving());
            var before = new Dictionary<Object3D, List<object>>();
            var all = new List<Piece>();
            for (var i = 0; i < view.root.children.Count; i++)
            {
                var o = view.root.children[i];
                if (moves.Contains(o)) continue;
                all.Add(new Piece { thing = o, index = i, inner = -1 });
                if (Bundle(o)) for (var k = 0; k < o.children.Count; k++) all.Add(new Piece { thing = o.children[k], index = i, inner = k });
            }
            view.Update(0);
            foreach (var p in all) if (Plain(p.thing)) before[p.thing] = Look(p.thing);
            // Whatever differs at one of these times is alive. The odd steps make blinking things show both their faces.
            for (var i = 1; i <= 60; i++)
            {
                view.Update(i < 40 ? i * 0.173 : i * 1.37);
                view.ShiftAt((i % 11) / 10d);
                foreach (var p in all) if (before.TryGetValue(p.thing, out var was) && !was.SequenceEqual(Look(p.thing))) before.Remove(p.thing);
            }
            // What stands still as a whole goes as a whole.
            foreach (var p in all) if (before.ContainsKey(p.thing) && (p.inner < 0 || !before.ContainsKey(p.thing.parent))) pieces.Add(Measured(p));
            // Counted with everything in it, as the old side counts its own; what stands still goes to `group` when it is taken.
            live = new LiveTown(view, new HashSet<Object3D>(pieces.Where(p => p.inner < 0).Select(p => p.thing)));
        }

        /// A plain group around things that could as well hang straight under the place.
        static bool Bundle(Object3D o)
        {
            o.UpdateMatrix();
            return o is Group && o.visible && o.matrix.elements.SequenceEqual(new Matrix4().elements);
        }

        /// Nothing but meshes with ordinary paints: no lamps, no dots, and nothing that asks to be told before it is drawn.
        static bool Plain(Object3D top)
        {
            var plain = true;
            var any = false;
            top.Traverse(o =>
            {
                if (o is Light || o is Points || o is Line || o is Sprite || o.onBeforeRender != null) plain = false;
                if (!(o is Mesh m)) return;
                any = true;
                foreach (var p in m.All()) if (p is ShaderMaterial || p is ArtMaterial) plain = false;
            });
            return plain && any;
        }

        /// Everything about it that something could change.
        static List<object> Look(Object3D top)
        {
            var all = new List<object>();
            void Paint(Texture t) { all.Add(t); if (t != null) { all.Add(t.source.version); all.Add(t.offset.x); all.Add(t.offset.y); } }
            top.Traverse(o =>
            {
                all.Add(o.visible);
                all.Add(o.children.Count);
                all.Add((o.position.x, o.position.y, o.position.z));
                all.Add((o.quaternion.x, o.quaternion.y, o.quaternion.z, o.quaternion.w));
                all.Add((o.scale.x, o.scale.y, o.scale.z));
                if (!(o is Mesh m)) return;
                all.Add(m.geometry);
                all.Add(m.geometry.attributes.position.version);
                foreach (var p in m.All())
                {
                    all.Add((p.visible, p.opacity, p.emissiveIntensity));
                    all.Add((p.color?.r, p.color?.g, p.color?.b));
                    all.Add((p.emissive?.r, p.emissive?.g, p.emissive?.b));
                    Paint(p.map);
                    Paint(p.emissiveMap);
                }
            });
            return all;
        }

        /// The same sum as `measured` in bridge/town.ts.
        static Piece Measured(Piece p)
        {
            var top = p.thing;
            p.sum = top.position.x + 2 * top.position.y + 3 * top.position.z;
            top.Traverse(o =>
            {
                if (!(o is Mesh m)) return;
                var at = m.geometry.attributes.position;
                p.meshes++;
                p.corners += at.count;
                if (at.count == 0) return;
                foreach (var i in new[] { 0, at.count / 2, at.count - 1 }) p.sum += at.GetX(i) + 2 * at.GetY(i) + 3 * at.GetZ(i);
            });
            return p;
        }

        /// From now on these (places in `pieces`) are drawn from here. Gives back how many meshes they have.
        public int Take(IEnumerable<int> which)
        {
            var before = taken.Count;
            foreach (var i in which)
            {
                group.Add(pieces[i].thing);
                pieces[i].thing.Traverse(o => { if (o is Mesh) taken.Add(o); });
            }
            group.changed++;
            return taken.Count - before;
        }

        /// Nothing is taken any more, so that the same place can be taken again.
        public void Release()
        {
            Hide(Array.Empty<int>());
            group.Clear();
            taken.Clear();
            group.visible = true;
        }

        /// Only these of the taken meshes are out of the picture: a replay takes away what stands between its camera and the people.
        public void Hide(IEnumerable<int> which)
        {
            var now = new HashSet<int>(which);
            if (now.SetEquals(hidden)) return;
            foreach (var i in hidden) taken[i].visible = true;
            hidden.Clear();
            foreach (var i in now) if (taken[i].visible) { taken[i].visible = false; hidden.Add(i); }
            group.changed++;
        }
    }
}
