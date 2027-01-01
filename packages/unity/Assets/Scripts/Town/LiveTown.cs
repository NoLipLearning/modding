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
    /// The rest of a place, which moves or changes: doors, set pieces, lamps, blinking signs, the sky; and what a call adds to a place
    /// that already stands. It goes by the clock and by what the call says of it. `StillTown` has the part that never changes.
    /// As long as the old side has the same things too, it finds its own by their order and says which ones it leaves to us (`Take`).
    public sealed class LiveTown
    {
        /// How many numbers `Move` takes for each thing.
        public const int Row = 12;

        public readonly LevelView view;
        /// What hangs straight under the place and is not still, in order, and what it is, counted before anything was taken from it.
        readonly List<Object3D> things = new List<Object3D>();
        /// Three numbers for each: its sort, its meshes and its corners. The same as `sorted` in bridge/town.ts.
        public readonly double[] what;

        public LiveTown(LevelView view, ICollection<Object3D> still = null)
        {
            this.view = view;
            var all = new List<double>();
            foreach (var o in view.root.children.ToArray())
            {
                if (still?.Contains(o) == true) { o.RemoveFromParent(); continue; }
                int sort = Sort(o), meshes = 0, corners = 0;
                var dots = false;
                o.Traverse(x =>
                {
                    dots |= x is Points || x is Sprite || x is Light;
                    if (x is Mesh m && !(x is Points || x is Sprite || x is Line) && m.geometry?.attributes.position is { } at) { meshes++; corners += at.count; }
                });
                // What a lamp points at stays where it is: there is nothing to draw.
                if (sort == 0 && meshes == 0 && !dots) continue;
                things.Add(o);
                all.AddRange(new double[] { sort, meshes, corners });
                o.RemoveFromParent();
            }
            what = all.ToArray();
        }
        static int Sort(Object3D o) => o is PointLight ? 1 : o is SpotLight ? 2 : o is HemisphereLight ? 3 : o is DirectionalLight ? 4 : o is Light ? 5 : 0;

        /// From now on these are drawn from here. Gives back their meshes, in order.
        public List<Object3D> Take(IEnumerable<int> which)
        {
            var meshes = new List<Object3D>();
            foreach (var i in which)
            {
                view.root.Add(things[i]);
                things[i].Traverse(o => { if (o is Mesh && !(o is Points || o is Sprite || o is Line)) meshes.Add(o); });
            }
            return meshes;
        }
        /// None of them is taken any more.
        public void Release() { foreach (var o in things) if (o.parent == view.root) view.root.Remove(o); }

        /// Things that the call itself puts somewhere (a door, a gun on the ground, a thing in a car that drives): number, whether it is
        /// to be seen, where it is, how it is turned, how large it is.
        public void Move(double[] rows, int n)
        {
            for (var r = 0; r < n; r++)
            {
                var at = r * Row;
                var o = things[(int)rows[at]];
                o.visible = rows[at + 1] != 0;
                o.position.Set(rows[at + 2], rows[at + 3], rows[at + 4]);
                o.quaternion.Set(rows[at + 5], rows[at + 6], rows[at + 7], rows[at + 8]);
                o.scale.Set(rows[at + 9], rows[at + 10], rows[at + 11]);
            }
        }

        /// The wedge an officer kicked under this door, or took away again.
        public void Wedge(int door, bool there)
        {
            var wedge = view.doors[door].GetObjectByName("wedge");
            if (wedge != null) wedge.visible = there;
        }
    }
}
