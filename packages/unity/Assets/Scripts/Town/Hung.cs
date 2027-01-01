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
        /// The names the cutaway knows the two by.
        public const string Name = "hung", Wall = "inside wall";
        /// Lower than this it stands, or may as well; closer than this two things touch.
        const double Low = 0.6, Near = 0.04, Cell = 0.7;

        sealed class Part { public Box3 box; public bool stands; }
        readonly Dictionary<(int, int), List<Part>> cells = new Dictionary<(int, int), List<Part>>();
        readonly Queue<Part> fresh = new Queue<Part>();

        static IEnumerable<(int, int)> Over(Box3 b)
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
            p.stands = box.min.y - Terrain.GroundY((box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2) < Low;
            foreach (var c in Over(box))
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
        public void Stands(double x, double y, double z, double halfX, double halfY, double halfZ) =>
            Put(new Box3(new Vector3(x - halfX, y - halfY, z - halfZ), new Vector3(x + halfX, y + halfY, z + halfZ)));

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
                foreach (var c in Over(by.box))
                    if (cells.TryGetValue(c, out var near))
                        foreach (var o in near)
                            if (!o.stands && Touch(o.box, by.box)) { o.stands = true; fresh.Enqueue(o); }
            }
            return new HashSet<BufferGeometry>(all.Where(a => !a.Item2.stands).Select(a => a.Item1));
        }
    }
}
