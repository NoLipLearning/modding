using System.Collections.Generic;
using System.Runtime.CompilerServices;

namespace PaidLeave.Replay
{
    /// The 3D reconstruction's cutaway (client/src/video/cutaway.ts): any piece of the level between the orbiting camera and
    /// the people it is showing is hidden for that picture. Sight lines run both ways, so a wall the camera has swung
    /// inside is caught too (its faces only show from outside).
    public sealed class Cutaway : ICutaway
    {
        /// Seconds between looking again while the camera orbits.
        public const double Every = 0.12;

        /// A big shape in pieces of this many corners, each with its own box, so a sight line skips nearly all of it.
        const int Piece = 192;
        sealed class Pieces { public int of; public List<Box> all; }
        static readonly ConditionalWeakTable<SceneShape, Pieces> pieces = new ConditionalWeakTable<SceneShape, Pieces>();
        static List<Box> PiecesOf(SceneShape g)
        {
            if (pieces.TryGetValue(g, out var known) && known.of == g.version) return known.all;
            pieces.Remove(g);
            var all = new List<Box>();
            var n = g.Corners;
            for (var i = 0; i < n; i += Piece)
            {
                var b = Box.Empty;
                for (var j = i; j < n && j < i + Piece; j++) b.Hold(g.Corner(j));
                all.Add(b);
            }
            pieces.Add(g, new Pieces { of = g.version, all = all });
            return all;
        }

        /// Does the sight line meet the thing?
        bool Meets(SceneThing m, SightLine ray)
        {
            hits.Clear();
            var g = m.shape;
            var whole = g.start == 0 && g.count == SceneShape.All;
            if (g.Corners <= Piece * 4 || !whole || m.copies != null || m.posed != null)
            {
                ray.Meet(m, hits, g.start, g.count);
                return hits.Count > 0;
            }
            var local = ray.Local(m.world);
            var all = PiecesOf(g);
            for (var i = 0; i < all.Count && hits.Count == 0; i++) if (local.Meets(all[i])) ray.Meet(m, hits, i * Piece, Piece);
            return hits.Count > 0;
        }

        /// How far round the people a room reaches (m).
        const double Around = 10;

        readonly SceneThing level;
        readonly List<SceneThing> hidden = new List<SceneThing>(), last = new List<SceneThing>();
        /// What may still be hidden in this picture.
        readonly List<SceneThing> tall = new List<SceneThing>();
        readonly List<Hit> hits = new List<Hit>();
        public Cutaway(SceneThing level) { this.level = level; }

        /// Walls, buildings, trees and roofs: taller than a person, or up overhead. Cars, furniture and the ground stay, so
        /// the scene still reads (a hidden car would leave its driver floating).
        static bool IsTall(SceneThing m) => m.name.StartsWith(Town.Hung.Tall, System.StringComparison.Ordinal);
        static bool Blocks(SceneThing m)
        {
            if (m.name == Town.Hung.Low) return false;
            if (IsTall(m)) return true;
            var box = m.shape.Bounds.Moved(m.world);
            return box.max.y - box.min.y > 1.9 || box.min.y > 1.9;
        }

        void Cast(V3 from, V3 to)
        {
            var way = to - from;
            var len = way.Length();
            if (len < 0.01) return;
            var ray = new SightLine(from, way * (1 / len)) { far = len };
            // Only what could be hidden is asked, and nothing twice.
            tall.RemoveAll(m =>
            {
                if (!Meets(m, ray)) return false;
                m.visible = false;
                hidden.Add(m);
                return true;
            });
        }

        /// Hides what stands between `cam` and each of `targets`, until `Restore`.
        public void Clear(V3 cam, IReadOnlyList<V3> targets)
        {
            level.UpdateWorld();
            tall.Clear();
            foreach (var o in level.Everything()) if (o.IsMesh && o.visible && Blocks(o)) tall.Add(o);
            foreach (var t in targets)
            {
                Cast(cam, t);
                Cast(t, cam);
            }
            // One thing is in several meshes, one for each kind of paint: a jukebox's glass and its glowing posts go with its body, the books
            // with their bookcase, and a bus stop's glass with its posts.
            Whole(Town.Hung.Props, Town.Hung.Props);
            // (In a room with furniture of its own each tall thing has a name of its own.)
            names.Clear();
            foreach (var o in hidden) if (IsTall(o)) names.Add(o.name);
            foreach (var name in names) Whole(name, name);
            Whole("", Town.Hung.Sheet);
            // With a wall or a ceiling gone, its posters, windows and lamps would hang in the air. Some of those are things of their own
            // that nobody named: small, well off the floor, and in the room or just outside it.
            var rooms = new List<Box>();
            var any = false;
            foreach (var o in hidden)
            {
                if (o.name != Town.Hung.Wall) continue;
                any = true;
                var b = o.shape.Bounds.Moved(o.world);
                if (b.max.y - b.min.y > 1.5) rooms.Add(b);
            }
            if (!any) return;
            // The fronts of the houses further on stay.
            bool Near(Box b)
            {
                foreach (var t in targets) if (b.min.x < t.x + Around && b.max.x > t.x - Around && b.min.z < t.z + Around && b.max.z > t.z - Around) return true;
                return false;
            }
            foreach (var o in level.Everything())
            {
                if (!o.visible || !(o.name == Town.Hung.Name || o.IsMesh && (o.name == Town.Hung.Outside ? Near(o.shape.Bounds.Moved(o.world)) : Floats(o, rooms, Near)))) continue;
                o.visible = false;
                hidden.Add(o);
            }
        }
        /// With something called `gone` hidden, all that is called `too` and is at the same spot is hidden as well.
        void Whole(string gone, string too)
        {
            away.Clear();
            foreach (var o in hidden) if (o.name == gone) away.Add(o.shape.Bounds.Moved(o.world));
            if (away.Count == 0) return;
            foreach (var o in level.Everything())
            {
                if (!o.visible || !o.IsMesh || o.name != too) continue;
                var b = o.shape.Bounds.Moved(o.world);
                if (!away.Exists(p => b.min.x < p.max.x && b.max.x > p.min.x && b.min.z < p.max.z && b.max.z > p.min.z)) continue;
                o.visible = false;
                hidden.Add(o);
            }
        }
        readonly HashSet<string> names = new HashSet<string>();
        readonly List<Box> away = new List<Box>();
        static bool Floats(SceneThing m, List<Box> rooms, System.Func<Box, bool> near)
        {
            if (rooms.Count == 0 || m.name == Town.Hung.Low || IsTall(m)) return false;
            var b = m.shape.Bounds.Moved(m.world);
            double wide = b.max.x - b.min.x, deep = b.max.z - b.min.z;
            if (b.IsEmpty) return false;
            // A shop's own sign and awning are long and narrow.
            if (System.Math.Max(wide, deep) > 3 && (System.Math.Min(wide, deep) > 1.6 || System.Math.Max(wide, deep) > 14 || !near(b))) return false;
            return rooms.Exists(r => b.min.y > r.min.y + 1.15 && b.min.x > r.min.x - 1.5 && b.max.x < r.max.x + 1.5 && b.min.z > r.min.z - 1.5 && b.max.z < r.max.z + 1.5);
        }

        /// What was in the way stays away for this many times of looking, so that nothing blinks while the camera passes it.
        const int Linger = 9;
        readonly Dictionary<SceneThing, int> stays = new Dictionary<SceneThing, int>();
        readonly List<V3> looks = new List<V3>();
        const double Close = 1.6;
        static readonly double[] Sides = { -0.6, -0.3, 0, 0.3, 0.6 }, Downs = { 0.2, 0.9 };
        readonly List<SceneThing> over = new List<SceneThing>();
        /// `Clear` for a camera on its way round. `fresh`: it has only just begun.
        public void Circle(V3 cam, IReadOnlyList<V3> targets, bool fresh)
        {
            if (fresh) stays.Clear();
            // Also what the lens all but touches, though the people can be seen past it.
            looks.Clear();
            looks.AddRange(targets);
            var mid = new V3();
            foreach (var t in targets) mid = mid + t * (1.0 / targets.Count);
            double ahead = System.Math.Atan2(mid.x - cam.x, mid.z - cam.z);
            foreach (var down in Downs) foreach (var side in Sides) looks.Add(new V3(cam.x + System.Math.Sin(ahead + side) * Close, cam.y - down, cam.z + System.Math.Cos(ahead + side) * Close));
            Clear(cam, looks);
            foreach (var o in hidden) stays[o] = Linger;
            over.Clear();
            foreach (var o in stays.Keys) if (o.visible) over.Add(o);
            foreach (var o in over)
            {
                if (--stays[o] <= 0) { stays.Remove(o); continue; }
                o.visible = false;
                hidden.Add(o);
            }
        }

        /// Hides again what the last `Clear` hid, without a single sight line: the camera moves only a little between
        /// pictures, so they are cast a few times a second (`Every`).
        public void Again()
        {
            foreach (var o in last)
            {
                if (!o.visible) continue;
                o.visible = false;
                hidden.Add(o);
            }
        }

        /// Shows everything `Clear` or `Again` hid (and remembers it for `Again`).
        public void Restore()
        {
            foreach (var o in hidden) o.visible = true;
            last.Clear();
            last.AddRange(hidden);
            hidden.Clear();
        }
    }
}
