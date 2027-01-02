using System;
using System.Collections.Generic;
using System.Diagnostics;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using Maker = PaidLeave.Sculpting.Shapes;
using Index = PaidLeave.Three.Index;

namespace PaidLeave.People
{
    using Part = PaidLeave.Sculpting.Part;
    /// One untouched part of a body with its lists as they are drawn (`Built` in body.ts). Everybody shaped the same shares it.
    public sealed class Built
    {
        public readonly Part part;
        public readonly BufferAttribute position, normal, skinIndex, skinWeight;
        public readonly Index index;
        public readonly Sphere sphere;
        /// The same with far fewer corners, once it was needed (Rough.cs).
        internal readonly Rough[] afar = new Rough[Rough.Cells.Length];
        public Built(Part p)
        {
            part = p;
            position = new BufferAttribute(p.mesh.position, 3);
            normal = new BufferAttribute(p.mesh.normal, 3);
            index = Corners(p.mesh.index);
            sphere = new Sphere(new Vector3(p.ball[0], p.ball[1], p.ball[2]), p.ball[3]);
            if (p.bones == null) return;
            skinIndex = new BufferAttribute(BodyPaints.Floats(p.bones, false), 4);
            skinWeight = new BufferAttribute(p.weights, 4);
        }
        internal static Index Corners(uint[] from)
        {
            var to = new int[from.Length];
            Buffer.BlockCopy(from, 0, to, 0, to.Length * 4);
            return new Index(to);
        }
    }

    /// One part as a helper hands it over: its shape, and the picture of its clothes (null for a part without any).
    public sealed class ShapeAnswer
    {
        public string key, tileKey;
        public Built built;
        public byte[] tile;
    }

    /// The parts everybody's body is put together from, made once and kept (the first half of body.ts). For the game's own thread, except where it says otherwise.
    public static class BodyShapes
    {
        /// Whoever makes the shapes; it may be asked from any thread.
        public static Maker Maker = new Maker();
        /// Quality for bodies made from now on (already built bodies keep theirs).
        public static bool Low;
        static readonly Stopwatch watch = Stopwatch.StartNew();
        /// Milliseconds, like the browser's `performance.now`.
        public static Func<double> Now = () => watch.Elapsed.TotalMilliseconds;
        /// Has a look's clothes painted beside the game; false when nobody can. Null: nobody.
        public static Func<Look, bool, bool> Painter = SculptAhead.Paint;

        static readonly Dictionary<string, Built> cache = new Dictionary<string, Built>();
        static readonly Dictionary<string, byte[]> tiles = new Dictionary<string, byte[]>();
        /// When the last picture of clothes was made while the game ran: they are spread out over everybody.
        internal static double bakedAt;

        static int carves;
        static double lastMs, maxMs, totalMs;
        internal static void Carved(double ms)
        {
            carves += 1;
            lastMs = ms;
            totalMs += ms;
            if (ms > maxMs) maxMs = ms;
        }
        /// How many untouched parts are kept, and what carving (dig plus new surface) has cost so far.
        public static (int cached, int carves, double lastMs, double maxMs, double avgMs) Stats => (cache.Count, carves, lastMs, maxMs, carves != 0 ? totalMs / carves : 0);

        /// Builds a look's shapes that aren't there yet, one a call (a big head takes a moment). True while there was one.
        public static bool Prebuild(Look c)
        {
            var v = Variant.For(c);
            foreach (var seg in Segment.All)
            {
                if (!cache.ContainsKey(seg.Key(v, Low))) Get(seg, v, Low);
                else if (!tiles.ContainsKey(seg.TileKey(v, Low))) Tile(seg, v, Low);
                else continue;
                return true;
            }
            return false;
        }
        public static Built Get(Segment seg, Variant v, bool low)
        {
            var key = seg.Key(v, low);
            if (!cache.TryGetValue(key, out var b)) Rough.Ahead(cache[key] = b = new Built(Maker.Get(seg, v, low, true)));
            return b;
        }
        /// The part's clothes pixel by pixel, made once for everyone dressed the same.
        internal static byte[] Tile(Segment seg, Variant v, bool low)
        {
            var key = seg.TileKey(v, low);
            if (tiles.TryGetValue(key, out var t)) return t;
            Get(seg, v, low);
            return tiles[key] = Maker.Tile(seg, v, low, true);
        }
        internal static bool TryTile(string key, out byte[] tile) => tiles.TryGetValue(key, out tile);
        internal static bool HasTile(string key) => tiles.ContainsKey(key);

        static ShapeAnswer Answer(Segment seg, Variant v, bool low) =>
            new ShapeAnswer { key = seg.Key(v, low), tileKey = seg.TileKey(v, low), built = new Built(Maker.Get(seg, v, low, false)), tile = Maker.Tile(seg, v, low, false) };
        /// Builds a look's parts one after another, for whoever takes them. Any thread.
        public static IEnumerable<ShapeAnswer> ShapesOf(Look c, bool low)
        {
            var v = Variant.For(c);
            foreach (var seg in Segment.All) yield return Answer(seg, v, low);
        }
        /// Only the parts that wear a picture of clothes, a part of everybody in turn; a right limb wears the left one's. Any thread.
        public static IEnumerable<ShapeAnswer> ClothesOf(IReadOnlyList<Look> looks, bool low)
        {
            var sent = new HashSet<string>();
            foreach (var seg in Segment.All)
            {
                if (seg.painted < 0) continue;
                for (var i = 0; i < looks.Count; i++)
                {
                    var v = Variant.For(looks[i]);
                    if (sent.Add(seg.TileKey(v, low))) yield return Answer(seg, v, low);
                }
            }
        }
        /// Takes in a part made elsewhere, unless it has been needed and made here since.
        public static void Adopt(ShapeAnswer a)
        {
            if (!cache.ContainsKey(a.key)) Rough.Ahead(cache[a.key] = a.built);
            if (!tiles.ContainsKey(a.tileKey)) tiles[a.tileKey] = a.tile;
        }
        /// Whether every part of this look is there.
        public static bool HasShapes(Look c)
        {
            var v = Variant.For(c);
            foreach (var seg in Segment.All) if (!cache.ContainsKey(seg.Key(v, Low)) || !tiles.ContainsKey(seg.TileKey(v, Low))) return false;
            return true;
        }
        /// Whether somebody with this look can be put together without sculpting anything; the clothes may still be painted beside the game.
        public static bool HasBody(Look c)
        {
            var v = Variant.For(c);
            foreach (var seg in Segment.All) if (!cache.ContainsKey(seg.Key(v, Low))) return false;
            return true;
        }
        /// Sculpts one part that `HasBody` still misses.
        public static void PrebuildBody(Look c)
        {
            var v = Variant.For(c);
            foreach (var seg in Segment.All)
            {
                if (cache.ContainsKey(seg.Key(v, Low))) continue;
                Get(seg, v, Low);
                return;
            }
        }
        /// Whether the picture of this look's clothes can be put together.
        public static bool HasClothes(Look c, bool? low = null)
        {
            var v = Variant.For(c);
            foreach (var seg in Segment.All) if (seg.painted >= 0 && !tiles.ContainsKey(seg.TileKey(v, low ?? Low))) return false;
            return true;
        }

        /// How wide each build's torso is drawn.
        public static double BuildWidth(string build) => build switch { "slim" => 0.9, "heavy" => 1.06, "stocky" => 1.12, _ => 1 };
        internal const double SpineWide = 1.36;
        /// The chunky body: how much wider (x and z) and how much shorter or taller (y) each sculpted part is drawn on the short-limbed skeleton. The
        /// head and hands grow whole. `Carve` and `Probe` undo these, so a wound lands where the round hit.
        public static (double wide, double high) Chunk(Segment.Kind part)
        {
            switch (part)
            {
                case Segment.Kind.Neck: return (2, 2);
                case Segment.Kind.Spine: return (SpineWide, 0.9);
                case Segment.Kind.Hips: return (1.5, 1);
                case Segment.Kind.Shoulder: return (1.5, 0.72);
                case Segment.Kind.Elbow: return (1.6, 0.72);
                case Segment.Kind.Hand: return (2.2 * Rig.HandSize, 2.2 * Rig.HandSize);
                case Segment.Kind.Thigh: return (1.5, 0.52);
                default: return (1.85, 0.58);
            }
        }
        /// How a part of this body is drawn: the chunky body, or its big-head caricature.
        public static (double wide, double high) ChunkOf(Segment.Kind part, BigKind big)
        {
            var (w, h) = Chunk(part);
            if (big == BigKind.none) return (w, h);
            var k = BigHeads.Scale(big, part);
            // Trunks and limbs only get fatter or thinner: how long they are belongs to the skeleton.
            return part == Segment.Kind.Neck || part == Segment.Kind.Hand ? (w * k, h * k) : (w * k, h);
        }

        internal static Look Copy(Look c) => new Look
        {
            skin = c.skin, top = c.top, bottom = c.bottom, hair = c.hair, vest = c.vest, gloves = c.gloves, strapped = c.strapped, barefoot = c.barefoot, bare = c.bare,
            old = c.old, big = c.big, woman = c.woman, outfit = c.outfit, outfitName = c.outfitName, build = c.build, hat = c.hat, hairdo = c.hairdo, left = c.left, right = c.right,
        };

        /// As if the game had just started (for the comparison).
        internal static void Reset()
        {
            cache.Clear();
            tiles.Clear();
            (carves, lastMs, maxMs, totalMs, bakedAt, Low) = (0, 0, 0, 0, 0, false);
        }
    }
}
