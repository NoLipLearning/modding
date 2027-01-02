// From packages/shared/src/interior.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>A visible, solid block built from the interior kit (a run of wall, a lintel, a piece of furniture).</summary>
    public sealed partial class Piece
    {
        public string kind;
        public Vec3 center;
        public Vec3 half;
        public object color;
        /// <summary>For furniture: which kind, and its quarter-turn rotation (0-3).</summary>
        public string furniture;
        public double? turns;
    }

    /// <summary>Everything the sim and renderer need from a level's walls and furniture, derived once.</summary>
    public sealed partial class LevelGeometry
    {
        /// <summary>Walk-blocking footprints: the level's own plus walls, windows and furniture.</summary>
        public List<IAabb> solids;
        /// <summary>Bullet- and sight-blocking boxes: the level's own plus every piece (not window glass).</summary>
        public List<Box> colliders;
        public List<Piece> pieces;
        /// <summary>Window glass panes (see-through, shoot-through).</summary>
        public List<ILevelGeometryGlass> glass;
    }

    public sealed partial class LevelGeometryGlass
    {
        public Vec3 center;
        public Vec3 half;
    }

    public sealed partial class FurnitureEntry
    {
        public double w;
        public double h;
        public double d;
        public double color;
    }

    public static class SharedInterior
    {
        public const double WALL_THICK = 0.12;

        public const double DOOR_TOP = 2.1;

        public const double WINDOW_SILL = 0.9;

        public const double WINDOW_TOP = 2;

        /// <summary>Footprint (w along X, d along Z, before rotation), height, and a default color, per furniture kind.</summary>
        public static readonly Table<FurnitureEntry> FURNITURE = new Table<FurnitureEntry> {
            ["sofa"] = new FurnitureEntry { w = 2, h = 0.85, d = 0.9, color = 0x4a4f5a },
            ["armchair"] = new FurnitureEntry { w = 0.9, h = 0.85, d = 0.9, color = 0x5a4a3e },
            ["table"] = new FurnitureEntry { w = 1.4, h = 0.75, d = 0.8, color = 0x6b4a30 },
            ["chair"] = new FurnitureEntry { w = 0.45, h = 0.9, d = 0.45, color = 0x6b4a30 },
            ["bed"] = new FurnitureEntry { w = 1.6, h = 0.55, d = 2.05, color = 0x6f7c8c },
            ["counter"] = new FurnitureEntry { w = 2.4, h = 0.92, d = 0.62, color = 0xb9b2a5 },
            ["fridge"] = new FurnitureEntry { w = 0.75, h = 1.8, d = 0.7, color = 0xd8d8d4 },
            ["stove"] = new FurnitureEntry { w = 0.76, h = 0.92, d = 0.64, color = 0x3a3a3c },
            ["tv"] = new FurnitureEntry { w = 1.2, h = 0.75, d = 0.12, color = 0x101114 },
            ["shelf"] = new FurnitureEntry { w = 1, h = 1.9, d = 0.35, color = 0x5d4632 },
            ["dresser"] = new FurnitureEntry { w = 1.2, h = 0.9, d = 0.5, color = 0x5d4632 },
            ["toilet"] = new FurnitureEntry { w = 0.4, h = 0.78, d = 0.7, color = 0xe8e8e4 },
            ["bathtub"] = new FurnitureEntry { w = 1.7, h = 0.58, d = 0.75, color = 0xe8e8e4 },
            ["sink"] = new FurnitureEntry { w = 0.6, h = 0.86, d = 0.48, color = 0xe8e8e4 },
            ["coffeeTable"] = new FurnitureEntry { w = 1.1, h = 0.42, d = 0.55, color = 0x6b4a30 },
            ["washers"] = new FurnitureEntry { w = 2.8, h = 1, d = 0.7, color = 0xe2e4e6 },
        };

        /// <summary>Quarter turns (0-3) for a rotation in radians.</summary>
        public static double QuarterTurns(double rotY = 0) => (Js.Round(rotY / (Math.PI / 2)) % 4 + 4) % 4;

        /// <summary>Splits one wall into solid runs, lintels over doors, and sill/header around windows.</summary>
        internal static void BuildWall(Wall wall, Interior interior, LevelGeometry @out)
        {
            var alongX = wall.from.z == wall.to.z;
            var len = alongX ? Math.Abs(wall.to.x - wall.from.x) : Math.Abs(wall.to.z - wall.from.z);
            double sign = (alongX ? wall.to.x - wall.from.x : wall.to.z - wall.from.z) >= 0 ? 1 : -1;
            var thick = wall.thick ?? WALL_THICK;
            var height = wall.height ?? interior.height;
            // A box covering [a, b] along the wall and [y0, y1] up it. Ends of the wall grow by half the
            //  thickness so corners close.
            ILevelGeometryGlass Box(double a, double b, double y0, double y1)
            {
                var ext0 = a <= 1e-6 ? thick / 2 : 0;
                var ext1 = b >= len - 1e-6 ? thick / 2 : 0;
                var lo = a - ext0;
                var hi = b + ext1;
                var mid = wall.from[alongX ? "x" : "z"].Value + sign * ((lo + hi) / 2);
                var halfLen = (hi - lo) / 2;
                var @fixed = alongX ? wall.from.z : wall.from.x;
                var center = alongX
                    ? new Vec3 { x = mid, y = (y0 + y1) / 2, z = @fixed }
                    : new Vec3 { x = @fixed, y = (y0 + y1) / 2, z = mid };
                var half = alongX
                    ? new Vec3 { x = halfLen, y = (y1 - y0) / 2, z = thick / 2 }
                    : new Vec3 { x = thick / 2, y = (y1 - y0) / 2, z = halfLen };
                return (ILevelGeometryGlass)new LevelGeometryGlass { center = center, half = half };
            }
            void Add(string kind, double a, double b, double y0, double y1, bool solid)
            {
                if (b - a < 1e-6 || y1 - y0 < 1e-6) return;
                var part1 = Box(a, b, y0, y1);
                var center = part1.center;
                var half = part1.half;
                @out.pieces.Add(
                    new Piece {
                        kind = kind,
                        center = center,
                        half = half,
                        color = wall.color != null ? (object)wall.color : null,
                    }
                );
                @out.colliders.Add(new Box { center = center, half = half, tag = "wall" });
                if (solid) @out.solids.Add(Footprint(center, half));
            }
            double cursor = 0;
            var openings = new List<Opening>(wall.openings ?? new List<Opening>()).SortJs((p, q) => p.at - q.at);
            foreach (var o in openings.Each())
            {
                var a = Math.Max(cursor, o.at);
                var b = Math.Min(len, o.at + o.width);
                Add("wall", cursor, a, 0, height, true);
                if (o.kind == "window")
                {
                    var sill = o.sill ?? WINDOW_SILL;
                    var top = Math.Min(height, o.top ?? WINDOW_TOP);
                    Add("sill", a, b, 0, sill, true);
                    Add("header", a, b, top, height, false);
                    var g = Box(a, b, sill, top);
                    @out.glass.Add(
                        new LevelGeometryGlass {
                            center = g.center,
                            half = Js.Make(new Vec3(g.half), o2 =>
                            {
                                o2[alongX ? "z" : "x"] = 0.01;
                            }),
                        }
                    );
                }
                else
                {
                    Add("lintel", a, b, Math.Min(height, o.top ?? DOOR_TOP), height, false);
                }
                cursor = Math.Max(cursor, b);
            }
            Add("wall", cursor, len, 0, height, true);
        }

        internal static IAabb Footprint(Vec3 c, Vec3 h) =>
            new Aabb { minX = c.x - h.x, maxX = c.x + h.x, minZ = c.z - h.z, maxZ = c.z + h.z };

        public static QuikFuel? FuelShop(Level level)
        {
            if (level.id != "neighborhood") return null;
            // SiteLevel can hide this room during another call in town.
            foreach (var room in SharedLevel.EveryRoom(level))
                if (room.id == "gs-store" && room.areas.Count == 1)
                {
                    var a = room.areas[0];
                    return new QuikFuel(a.minX, a.maxX, a.minZ, a.maxZ);
                }
            return null;
        }

        internal static readonly WeakMap<Level, LevelGeometry> cache = new WeakMap<Level, LevelGeometry>();

        /// <summary>
        /// The level's solids and colliders with the interior kit expanded into plain boxes. The level file
        /// keeps only the walls and furniture (what an editor writes); this is derived and cached per level.
        /// </summary>
        public static LevelGeometry LevelGeometry(Level level)
        {
            var hit = cache.Get(level);
            if (hit != null) return hit;
            var @out = new LevelGeometry {
                solids = new List<IAabb>(level.solids),
                colliders = new List<Box>(level.colliders),
                pieces = new List<Piece>(),
                glass = new List<ILevelGeometryGlass>(),
            };
            var inside = level.interior;
            if (inside != null)
            {
                foreach (var w in inside.walls.Each()) BuildWall(w, inside, @out);
                void Furnish(string kind, double x, double y, double z, double turns, object color)
                {
                    var spec = FURNITURE[kind];
                    var part1 = Js.Truthy(turns % 2)
                        ? new List<object> { spec.d, spec.w }
                        : new List<object> { spec.w, spec.d };
                    var w = part1[0];
                    var d = part1[1];
                    var center = new Vec3 { x = x, y = y + spec.h / 2, z = z };
                    var half = new Vec3 { x = (double)w / 2, y = spec.h / 2, z = (double)d / 2 };
                    @out.pieces.Add(
                        new Piece {
                            kind = "furniture",
                            center = center,
                            half = half,
                            furniture = kind,
                            turns = turns,
                            color = color ?? spec.color,
                        }
                    );
                    @out.colliders.Add(new Box { center = center, half = half, tag = $"furniture:{kind}" });
                    @out.solids.Add(Footprint(center, half));
                }
                foreach (var f in inside.furniture.Each())
                    Furnish(f.kind, f.pos.x, f.pos.y, f.pos.z, QuarterTurns(f.rotY ?? 0), f.color);
                if (FuelShop(level) is QuikFuel shop)
                    foreach (var f in shop.Extra())
                        Furnish(f.kind, f.x, 0, f.z, f.turns, null);
            }
            cache.Set(level, @out);
            return @out;
        }

        /// <summary>The interior room that contains (x, z), if any.</summary>
        public static string RoomAt(Level level, double x, double z)
        {
            foreach (var r in level.interior?.rooms ?? new List<Room>())
                if (r.areas.Exists(a => x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ)) return r.id;
            return null;
        }
    }
}
