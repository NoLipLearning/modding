using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    /// Tells what hangs on a wall or from a ceiling (posters, lamps, shelves) from what stands on the floor or on something that does.
    /// The video's circling view takes walls out of the picture, and what hangs has to go with them (Replay/Cameras/Cutaway.cs).
    public sealed class Hung
    {
        /// The names the cutaway knows them by: what hangs; walls and ceilings; street props; furniture too tall to see over, with all that is
        /// in and on it; everything else that stands in a room; what is on
        /// the outside of a wall; a sheet of glass or a sign in something that stands outdoors.
        public const string Name = "hung", Wall = "inside wall", Props = "streetProps", Tall = "tall furniture", Low = "low furniture", Outside = "outside of a wall", Sheet = "sheet";
        /// Taller than this is too tall to see over.
        const double Over = 1.7;
        /// From here up it belongs to the ceiling.
        const double Beam = 2.9;
        /// Lower than this it stands, or may as well; closer than this two things touch.
        const double Floor = 0.6, Near = 0.04, Cell = 0.7;

        sealed class Part { public Box3 box; public bool stands; }
        readonly Dictionary<(int, int), List<Part>> cells = new Dictionary<(int, int), List<Part>>();
        readonly Queue<Part> fresh = new Queue<Part>();
        readonly List<Box3> tall = new List<Box3>(), told = new List<Box3>();

        /// `floor`: how high the floor is, for a room not yet in its place. Without it the ground tells.
        public Hung(double? floor = null) { this.floor = floor; }
        readonly double? floor;

        static IEnumerable<(int, int)> Cells(Box3 b)
        {
            for (var i = (int)Math.Floor((b.min.x - Near) / Cell); i <= (int)Math.Floor((b.max.x + Near) / Cell); i++)
                for (var j = (int)Math.Floor((b.min.z - Near) / Cell); j <= (int)Math.Floor((b.max.z + Near) / Cell); j++)
                    yield return (i, j);
        }
        static bool Touch(Box3 a, Box3 b) =>
            a.min.x < b.max.x + Near && b.min.x < a.max.x + Near && a.min.y < b.max.y + Near && b.min.y < a.max.y + Near && a.min.z < b.max.z + Near && b.min.z < a.max.z + Near;

        Part Put(Box3 box)
        {
            var p = new Part { box = box };
            p.stands = box.min.y - (floor ?? Terrain.GroundY((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2)) < Floor;
            foreach (var c in Cells(box))
            {
                if (!cells.TryGetValue(c, out var all)) cells[c] = all = new List<Part>();
                all.Add(p);
                // Something that stands already may hold it up.
                if (!p.stands) p.stands = all.Any(o => o.stands && Touch(o.box, box));
            }
            if (p.stands) fresh.Enqueue(p);
            return p;
        }

        /// A thing that stands in the room, drawn by somebody else.
        public void Stands(double x, double y, double z, double halfX, double halfY, double halfZ)
        {
            var box = new Box3(new Vector3(x - halfX, y - halfY, z - halfZ), new Vector3(x + halfX, y + halfY, z + halfZ));
            Put(box);
            if (halfY * 2 > Over) tall.Add(box); else told.Add(box);
        }

        /// Which of these parts, none of which hangs, belong to something tall: a bookcase, its books and what lies on top.
        internal HashSet<BufferGeometry> TallOf(List<BufferGeometry> parts)
        {
            foreach (var g in parts)
            {
                var b = g.boundingBox;
                if (b.max.y - b.min.y > Over && b.max.x - b.min.x < 3 && b.max.z - b.min.z < 3) tall.Add(b);
            }
            var with = new HashSet<BufferGeometry>(parts.Where(g =>
            {
                var b = g.boundingBox;
                return tall.Exists(t => b.min.x > t.min.x - 0.12 && b.max.x < t.max.x + 0.12 && b.min.z > t.min.z - 0.12 && b.max.z < t.max.z + 0.12);
            }));
            if (with.Count == 0) return with;
            // And what nothing else holds up: the long rails of a cell's bars.
            var rest = new Hung(floor);
            foreach (var b in told) rest.Put(b);
            // (The beams of a ceiling are not a pillar's, they stay with the ceiling.)
            with.UnionWith(rest.Of(parts.Where(g => !with.Contains(g))).Where(g => g.boundingBox.min.y - (floor ?? 0) < Beam));
            return with;
        }

        /// Tall things apart from each other: a pillar, a row of cells, the panels of a wall. What touches is one thing.
        internal static List<HashSet<BufferGeometry>> Each(HashSet<BufferGeometry> tall)
        {
            var all = new List<(Box3 box, HashSet<BufferGeometry> with)>();
            foreach (var g in tall)
            {
                var b = g.boundingBox;
                var with = new HashSet<BufferGeometry> { g };
                foreach (var (_, other) in all.FindAll(o => Touch(o.box, b))) with.UnionWith(other);
                all.RemoveAll(o => with.Contains(First(o.with)));
                foreach (var o in with) all.Add((o.boundingBox, with));
            }
            return all.Select(o => o.with).Distinct().ToList();
        }
        static BufferGeometry First(HashSet<BufferGeometry> all) { foreach (var g in all) return g; return null; }

        /// Whether a part outdoors is on a wall of a place that can be walked into: corner stones, window frames, a cornice.
        internal static Predicate<BufferGeometry> OnWalls(Sim.Level level)
        {
            // A lamp over a back door reaches further out than a window frame.
            const double Out = 0.4, Arm = 1.2, Side = 8;
            var at = new Dictionary<(int, int), List<Box3>>();
            IEnumerable<(int, int)> Of(Box3 b)
            {
                for (var i = (int)Math.Floor(b.min.x / Side); i <= (int)Math.Floor(b.max.x / Side); i++)
                    for (var j = (int)Math.Floor(b.min.z / Side); j <= (int)Math.Floor(b.max.z / Side); j++) yield return (i, j);
            }
            foreach (var w in level.interior?.walls ?? new List<Sim.Wall>())
            {
                var r = (w.thick ?? 0.12) / 2 + Arm;
                var box = new Box3(new Vector3(Math.Min(w.from.x, w.to.x) - r, -1, Math.Min(w.from.z, w.to.z) - r),
                    new Vector3(Math.Max(w.from.x, w.to.x) + r, (w.height ?? level.interior.height) + 1.2, Math.Max(w.from.z, w.to.z) + r));
                foreach (var c in Of(box))
                {
                    if (!at.TryGetValue(c, out var all)) at[c] = all = new List<Box3>();
                    all.Add(box);
                }
            }
            return g =>
            {
                if (g.boundingBox == null) g.ComputeBoundingBox();
                var b = g.boundingBox;
                var lamp = b.min.y > 1.5 && b.max.y < 3.2 && b.max.x - b.min.x < 0.7 && b.max.z - b.min.z < 0.7;
                bool In(Box3 w, double less) => b.min.x > w.min.x + less && b.max.x < w.max.x - less && b.min.z > w.min.z + less && b.max.z < w.max.z - less && b.max.y < w.max.y;
                // In one wall's box from end to end, so it is in every cell it touches: one is enough.
                return at.TryGetValue(((int)Math.Floor(b.min.x / Side), (int)Math.Floor(b.min.z / Side)), out var all)
                    && all.Exists(w => In(w, Arm - Out) || lamp && In(w, 0));
            };
        }

        /// Which of these parts hang. What was told before holds them up too.
        public HashSet<BufferGeometry> Of(IEnumerable<BufferGeometry> parts)
        {
            var all = new List<(BufferGeometry, Part)>();
            foreach (var g in parts)
            {
                if (g.boundingBox == null) g.ComputeBoundingBox();
                all.Add((g, Put(g.boundingBox)));
            }
            while (fresh.Count > 0)
            {
                var by = fresh.Dequeue();
                foreach (var c in Cells(by.box))
                    if (cells.TryGetValue(c, out var near))
                        foreach (var o in near)
                            if (!o.stands && Touch(o.box, by.box)) { o.stands = true; fresh.Enqueue(o); }
            }
            return new HashSet<BufferGeometry>(all.Where(a => !a.Item2.stands).Select(a => a.Item1));
        }
    }
}
