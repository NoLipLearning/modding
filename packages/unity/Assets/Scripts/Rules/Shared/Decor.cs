// From packages/shared/src/decor.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Box
    {
        public Vec3 center;
        public Vec3 half;
        public string tag;
    }

    public sealed partial class Aabb
    {
        public double minX;
        public double maxX;
        public double minZ;
        public double maxZ;
    }

    /// <summary>
    /// Street furniture and yard dressing for a level, placed deterministically along its sidewalks
    /// and around its houses: bins, mailboxes, hydrants, utility poles, street signs, benches,
    /// hedges, driveway cars, planters. Large pieces also get collision (`colliders` + `solids`), so the
    /// officer and pedestrians go around them. Returns the level unchanged if it has nothing to dress.
    /// Run after `placeBuildings`; the result is what both the sim and the renderer use.
    /// </summary>
    public sealed partial class Building
    {
        public IAabb area;
        public double h;
        public string facing;
        public double wall;
        public double? trim;
        public double? floors;
        public string sign;
        public double? signGlow;
        public string sub;
        public List<double> awning;
        /// <summary>A painted band of diagonal stripes in two colours along the top of the front.</summary>
        public List<double> band;
        public string parapet;
        /// <summary>`own`: no ground floor glass painted on; the place built into it has real windows.</summary>
        public string windows;
        /// <summary>Split the front into this many rooms, each with its own door (motel) or roll-up door.</summary>
        public double? rooms;
        public bool? rollups;
        /// <summary>Room numbers (from 1): the one with a flickering TV, and the one with tape across the door.</summary>
        public double? tv;
        public double? taped;
        /// <summary>A covered walkway on posts along the front.</summary>
        public bool? walkway;
        /// <summary>
        /// A building you can walk into: a placed interior (\`place\`) fills its footprint, so the
        /// shell is not a solid block and the walls you see are the interior's own.
        /// </summary>
        public bool? hollow;
        /// <summary>Its walk-in inside was made by `openUp` (walls with real door and window holes), not placed.</summary>
        public bool? shell;
        /// <summary>
        /// Rooms (numbered from 1, like the painted numbers) you can walk into: a placed interior fills
        /// each one, so that room has no solid block, painted door or window; the rest stay solid.
        /// </summary>
        public List<double> open;
        /// <summary>
        /// A slice of the building you can walk into, from one world x to another (n/s fronts) or z
        /// (e/w fronts), across its whole depth: a placed interior fills it (the station lobby).
        /// </summary>
        public List<double> cut;
        /// <summary>Where the door is along the front, as a world x (n/s fronts) or z (e/w fronts). Default: the middle.</summary>
        public double? door;
        public List<BuildingNotes> notes;
    }

    public sealed partial class Parts
    {
        public IAabb area;
        public double h;
    }

    public sealed partial class Keep
    {
        public double x;
        public double z;
        public double r;
    }

    public sealed partial class Prm
    {
        public double? w;
        public double? d;
    }

    public static class SharedDecor
    {
        /// <summary>Small seeded generator so the same level always gets the same dressing (sim and render agree).</summary>
        public static Func<double> SeededRng(string seed)
        {
            var h = 2166136261d;
            for (int i = 0; i < seed.Length; i++) h = Js.Imul(Js.Xor32(h, seed.CodeAt(i)), 16777619);
            var a = Js.Ushr(h, 0);
            return () =>
            {
                a = Js.Ushr(a + 0x6d2b79f5, 0);
                var t = Js.Imul(Js.Xor32(a, Js.Ushr(a, 15)), Js.Or32(1, a));
                t = Js.Xor32(t + Js.Imul(Js.Xor32(t, Js.Ushr(t, 7)), Js.Or32(61, t)), t);
                return Js.Ushr(Js.Xor32(t, Js.Ushr(t, 14)), 0) / 4294967296d;
            };
        }

        internal const double STOP_SIGN_MIN_ROAD = 60;

        internal static readonly List<double> BIN_COLORS = new List<double> { 0x1f3a2a, 0x24324a, 0x2c2c30, 0x3a2f1c };

        /// <summary>
        /// The parts of a shopfront building that are solid: the whole footprint; or, for a motel row with
        /// some rooms open (`open`), each run of closed rooms; or the footprint either side of a `cut`. Rooms run along the front in the same order
        /// the renderer numbers them, so room 1 is on the front's left as you face the building.
        /// </summary>
        public static List<IAabb> SolidParts(Building b)
        {
            var a = b.area;
            var alongX = b.facing == "n" || b.facing == "s";
            if (b.cut != null)
            {
                var c0 = Js.Min(b.cut);
                var c1 = Js.Max(b.cut);
                var lo = alongX ? a.minX : a.minZ;
                var hi = alongX ? a.maxX : a.maxZ;
                IAabb Part(double p0, double p1) =>
                    alongX ? (IAabb)new Aabb(a) { minX = p0, maxX = p1 } : new Aabb(a) { minZ = p0, maxZ = p1 };
                return new List<IAabb> {
                    Js.Spread(c0 > lo ? new List<IAabb> { Part(lo, c0) } : new List<IAabb>()),
                    Js.Spread(c1 < hi ? new List<IAabb> { Part(c1, hi) } : new List<IAabb>()),
                };
            }
            if (!Js.Truthy(b.open?.Count) || !Js.Truthy(b.rooms)) return new List<IAabb> { a };
            var lo1 = alongX ? a.minX : a.minZ;
            var hi1 = alongX ? a.maxX : a.maxZ;
            var rw = (hi1 - lo1) / b.rooms.Value;
            // Facing n or w, room 1 sits at the high end of the axis; facing s or e, at the low end.
            var fromHi = b.facing == "n" || b.facing == "w";
            List<double> Span(double i) =>
                fromHi
                    ? new List<double> { hi1 - (i + 1) * rw, hi1 - i * rw }
                    : new List<double> { lo1 + i * rw, lo1 + (i + 1) * rw };
            var @out = new List<IAabb>();
            List<double> run = null;
            void Flush()
            {
                if (run == null) return;
                @out.Add(
                    alongX
                        ? (IAabb)new Aabb(a) { minX = run[0], maxX = run[1] }
                        : new Aabb(a) { minZ = run[0], maxZ = run[1] }
                );
                run = null;
            }
            for (int i = 0; i < b.rooms.Value; i++)
            {
                if (b.open.Contains(i + 1))
                {
                    Flush();
                    continue;
                }
                var part1 = Span(i);
                var s0 = part1[0];
                var s1 = part1[1];
                run = run != null
                    ? new List<double> { Math.Min(run[0], s0), Math.Max(run[1], s1) }
                    : new List<double> { s0, s1 };
            }
            Flush();
            return @out;
        }

        /// <summary>Shopfront buildings block like any wall: their footprints become solids and bullet colliders.</summary>
        internal static Level WithBuildings(Level level)
        {
            // A hollow one (a shop you can walk into) gets its walls from its placed interior instead, and so
            // do the open rooms of a motel row.
            var parts = (level.buildings ?? new List<Building>()).FindAll(
                b => b.hollow != true
            ).FlatMap(b => SolidParts(b).ConvertAll(area => new Parts { area = area, h = b.h }));
            if (parts.Count == 0) return level;
            return new Level(level) {
                solids = new List<IAabb>(level.solids) { Js.Spread(parts.ConvertAll(p => (IAabb)new Aabb(p.area))) },
                colliders = new List<Box>(level.colliders) {
                    Js.Spread(parts.ConvertAll(
                        arg => new Box {
                            center = new Vec3 {
                                x = (arg.area.minX + arg.area.maxX) / 2,
                                y = arg.h / 2,
                                z = (arg.area.minZ + arg.area.maxZ) / 2,
                            },
                            half = new Vec3 {
                                x = (arg.area.maxX - arg.area.minX) / 2,
                                y = arg.h / 2,
                                z = (arg.area.maxZ - arg.area.minZ) / 2,
                            },
                            tag = "wall",
                        }
                    )),
                },
            };
        }

        /// <summary>
        /// The things `tools/fill-town.py` stood around town are left out while it is decorated and put back after it. One
        /// more object would otherwise shift the dice, and every hedge, sign and parked car in town with them.
        /// </summary>
        public static Level DecorateLevel(Level input)
        {
            var filled = input.colliders.FindAll(c => c.tag == "townprop");
            bool IsFill(Prop p) => Js.Truthy(p.@params?["fill"]);
            if (filled.Count == 0 && !input.props.Exists(IsFill)) return Dressed(input);
            bool Under(IAabb s) =>
                filled.Exists(
                    arg => Math.Abs(s.minX - arg.center.x + arg.half.x) < 0.01
                    && Math.Abs(s.maxX - arg.center.x - arg.half.x) < 0.01
                    && Math.Abs(s.minZ - arg.center.z + arg.half.z) < 0.01
                    && Math.Abs(s.maxZ - arg.center.z - arg.half.z) < 0.01
                );
            var @out = Dressed(
                new Level(input) {
                    props = input.props.FindAll(p => !IsFill(p)),
                    colliders = input.colliders.FindAll(c => c.tag != "townprop"),
                    solids = input.solids.FindAll(s => !Under(s)),
                }
            );
            return new Level(@out) {
                props = new List<Prop>(@out.props) { Js.Spread(input.props.FindAll(IsFill)) },
                colliders = new List<Box>(@out.colliders) { Js.Spread(filled) },
                solids = new List<IAabb>(input.solids.FindAll(Under)) { Js.Spread(@out.solids) },
            };
        }

        internal static Level Dressed(Level input)
        {
            // Every building opens up first (walk-in insides); its old footprint still keeps street dressing out.
            var level = WithBuildings(SharedOpenUp.OpenUp(input));
            var surfaces = level.surfaces ?? new List<LevelSurfaces>();
            var houses = level.props.FindAll(p => p.kind == "house");
            if (surfaces.Count == 0 && houses.Count == 0) return level;
            Func<double> rand = SeededRng(level.id);
            double Between(double a, double b) => a + (b - a) * rand();
            var props = new List<Prop>();
            var colliders = new List<Box>();
            var solids = new List<IAabb>();
            var roads = surfaces.FindAll(s => s.kind == "road");
            var walks = level.walks ?? new List<Walk>();
            // Spots that must stay open: scene points (cars, suspects, officers) and door hinges.
            var keep = new List<Keep>();
            foreach (var s in level.sites ?? new List<Site>())
            {
                foreach (var p in (s.points ?? new Table<Vec3>()).Values())
                    keep.Add(new Keep { x = p.x, z = p.z, r = 3.5 });
                foreach (var p in s.adds?.props ?? new List<Prop>())
                    keep.Add(new Keep { x = p.pos.x, z = p.pos.z, r = 3.5 });
            }
            foreach (var p in level.points.Values()) keep.Add(new Keep { x = p.x, z = p.z, r = 3.5 });
            foreach (var d in level.doors ?? new List<Door>())
                keep.Add(new Keep { x = d.hinge.x, z = d.hinge.z, r = 1.6 });
            foreach (var p in level.props)
                if (p.kind != "house") keep.Add(new Keep { x = p.pos.x, z = p.pos.z, r = 1 });
            var bays = ServiceAprons(level);
            var allSolids = new List<IAabb>(level.solids) {
                Js.Spread((level.sites ?? new List<Site>()).FlatMap(s => s.adds?.solids ?? new List<IAabb>())),
                Js.Spread(SharedOpenUp.OpenedFootprints(level)),
                Js.Spread(solids),
            };

            double SegDist(double px, double pz, double ax, double az, double bx, double bz)
            {
                var dx = bx - ax;
                var dz = bz - az;
                var t = Math.Max(0, Math.Min(1, ((px - ax) * dx + (pz - az) * dz) / Js.Or(dx * dx + dz * dz, 1)));
                return V8.Hypot(px - (ax + t * dx), pz - (az + t * dz));
            }
            // Is a (hx × hz) footprint at (x, z) clear of walls, roads, walking lines and scene points?
            bool Free(double x, double z, double hx, double hz, bool onRoad = false)
            {
                var b = level.bounds;
                if (x - hx < b.minX + 1 || x + hx > b.maxX - 1 || z - hz < b.minZ + 1 || z + hz > b.maxZ - 1)
                    return false;
                var m = 0.7;
                foreach (var s in allSolids)
                    if (x + hx > s.minX - m && x - hx < s.maxX + m && z + hz > s.minZ - m && z - hz < s.maxZ + m)
                        return false;
                if (!onRoad)
                {
                    foreach (var r in roads)
                    {
                        var a = r.area;
                        if (x + hx > a.minX - 0.1
                            && x - hx < a.maxX + 0.1
                            && z + hz > a.minZ - 0.1
                            && z - hz < a.maxZ + 0.1)
                            return false;
                    }
                }
                // Reserve the two service aprons through the pavement to the kerb.
                foreach (var a in bays)
                    if (x + hx > a.minX && x - hx < a.maxX && z + hz > a.minZ && z - hz < a.maxZ) return false;
                // The last waypoint leads back to the first, just as in the traffic simulation.
                foreach (var w in walks.Each())
                {
                    for (int i = 0; i < w.points.Count; i++)
                    {
                        var a = w.points[i];
                        var c = w.points[(int)((double)(i + 1) % w.points.Count)];
                        if (SegDist(x, z, a.x, a.z, c.x, c.z) < Math.Max(hx, hz) + 0.85) return false;
                    }
                }
                foreach (var k in keep) if (V8.Hypot(x - k.x, z - k.z) < k.r + Math.Max(hx, hz)) return false;
                return true;
            }
            // Is a square footprint (half size `h`) at (x, z) clear of every road?
            bool OffRoad(double x, double z, double h) =>
                roads.TrueForAll(
                    r =>
                    {
                        var a = r.area;
                        return !(x + h > a.minX - 0.1
                        && x - h < a.maxX + 0.1
                        && z + h > a.minZ - 0.1
                        && z - h < a.maxZ + 0.1);
                    }
                );
            void Put(string type, double x, double z, double rotY, Vec3 half, Table<object> @params = null)
            {
                @params ??= new Table<object>();
                props.Add(
                    new Prop {
                        kind = "decor",
                        pos = new Vec3 { x = x, y = 0, z = z },
                        rotY = rotY,
                        @params = Js.Make(new Table<object> { ["type"] = type }, o1 =>
                        {
                            o1.Merge(@params);
                        }),
                    }
                );
                if (half == null) return;
                // The footprint turns with the prop; only quarter turns matter for these shapes.
                var q = Math.Abs(V8.Sin(rotY)) > 0.7;
                var hx = q ? half.z : half.x;
                var hz = q ? half.x : half.z;
                colliders.Add(
                    new Box {
                        center = new Vec3 { x = x, y = half.y, z = z },
                        half = new Vec3 { x = hx, y = half.y, z = hz },
                        tag = type,
                    }
                );
                var s = new Aabb { minX = x - hx, maxX = x + hx, minZ = z - hz, maxZ = z + hz };
                solids.Add(s);
                allSolids.Add(s);
            }

            // --- Sidewalks: furniture along each long strip that borders a road -----------------------
            double poleLine = 0;
            double benches = 0;
            foreach (var s in surfaces.Each())
            {
                if (s.kind != "concrete" && s.kind != "gravel") continue;
                var a = s.area;
                var w = a.maxX - a.minX;
                var d = a.maxZ - a.minZ;
                var alongZ = d >= w;
                var len = alongZ ? d : w;
                if (len < 40) continue;
                var lo = alongZ ? a.minZ : a.minX;
                var perpMin = alongZ ? a.minX : a.minZ;
                var perpMax = alongZ ? a.maxX : a.maxZ;
                double Touches(LevelSurfaces r)
                {
                    var ra = r.area;
                    var rMin = alongZ ? ra.minX : ra.minZ;
                    var rMax = alongZ ? ra.maxX : ra.maxZ;
                    var oLo = alongZ ? ra.minZ : ra.minX;
                    var oHi = alongZ ? ra.maxZ : ra.maxX;
                    var hit = oHi > lo
                    && oLo < lo + len;
                    if (hit && Math.Abs(rMax - perpMin) < 0.3) return (double)-1;
                    if (hit && Math.Abs(rMin - perpMax) < 0.3) return 1d;
                    return 0d;
                }
                // Road on the strip's min side (-1) or max side (+1); the dressing goes on the far edge.
                var road = roads.Find(r => Touches(r) != 0);
                if (road == null) continue;
                var side = Touches(road);
                var outer = side < 0
                    ? perpMax - (s.kind == "gravel" ? -0.6 : 0.5)
                    : perpMin + (s.kind == "gravel" ? -0.6 : 0.5);
                var face = side;
                XZ At(double t, double off = 0)
                {
                    var perp = outer - side * off;
                    return alongZ ? new XZ { x = perp, z = t } : new XZ { x = t, z = perp };
                }
                var toRoad = alongZ ? (face < 0 ? -Math.PI / 2 : Math.PI / 2) : face < 0 ? Math.PI : 0;
                var along = alongZ ? 0 : Math.PI / 2;
                // Utility poles on a steady spacing, so wires can run between neighbours.
                var line = $"pole{Js.Str(poleLine++)}";
                double pi = 0;
                for (double t = lo + 6; t < lo + len - 4; t += 34)
                {
                    foreach (var j in new List<double> { 0, 2.5, -2.5, 5, -5 })
                    {
                        var p = At(t + j, s.kind == "gravel" ? 0 : 0.15);
                        if (!Free(p.x, p.z, 0.3, 0.3)) continue;
                        Put(
                            "pole",
                            p.x,
                            p.z,
                            along,
                            new Vec3 { x = 0.15, y = 4.2, z = 0.15 },
                            new Table<object> { ["line"] = line, ["i"] = pi++ }
                        );
                        break;
                    }
                }
                if (s.kind == "gravel") continue;
                for (double t = lo + 3; t < lo + len - 3; t += Between(7, 15))
                {
                    var p = At(t);
                    var r = rand();
                    if (r < 0.34)
                    {
                        var q = At(t, 0.1);
                        if (!Free(q.x, q.z, 0.8, 0.5)) continue;
                        var pair = rand() < 0.5;
                        var c = BIN_COLORS[(int)Math.Floor(rand() * BIN_COLORS.Count)];
                        Put(
                            "bin",
                            p.x,
                            p.z,
                            toRoad,
                            new Vec3 { x = 0.36, y = 0.5, z = 0.36 },
                            new Table<object> { ["color"] = c }
                        );
                        var off = alongZ ? new XZ { x = 0, z = 0.8 } : new XZ { x = 0.8, z = 0 };
                        // The recycling bin sits beside the first: only where that spot is off the road too.
                        if (pair && OffRoad(p.x + off.x, p.z + off.z, 0.36))
                        {
                            Put(
                                "bin",
                                p.x + off.x,
                                p.z + off.z,
                                toRoad,
                                new Vec3 { x = 0.36, y = 0.5, z = 0.36 },
                                new Table<object> { ["color"] = (double)0x1d3f6e, ["recycle"] = 1d }
                            );
                        }
                    }
                    else if (r < 0.58)
                    {
                        if (Free(p.x, p.z, 0.3, 0.3))
                            Put(
                                "mailbox",
                                p.x,
                                p.z,
                                toRoad,
                                new Vec3 { x = 0.15, y = 0.6, z = 0.25 },
                                new Table<object> {
                                    ["color"] = new List<double> {
                                        0x1c2a4a,
                                        0x2a2a2a,
                                        0x5a1f1a,
                                    }.At(Math.Floor(rand() * 3)),
                                }
                            );
                    }
                    else if (r < 0.72)
                    {
                        if (Free(p.x, p.z, 0.3, 0.3))
                            Put(
                                "hydrant",
                                p.x,
                                p.z,
                                toRoad,
                                new Vec3 { x = 0.22, y = 0.4, z = 0.22 },
                                new Table<object>()
                            );
                    }
                }
                // A bus-stop bench on the longest strips, facing the road.
                if (benches < 3 && Math.Abs(len) > 150)
                {
                    var t = lo + len * (Js.Truthy(benches % 2) ? 0.62 : 0.35);
                    var p = At(t, 0.05);
                    if (Free(p.x, p.z, 1, 0.8))
                    {
                        Put("bench", p.x, p.z, toRoad, new Vec3 { x = 0.9, y = 0.45, z = 0.4 }, new Table<object>());
                        var o = At(t + 1.6, 0.05);
                        if (Free(o.x, o.z, 0.2, 0.2))
                            Put(
                                "sign",
                                o.x,
                                o.z,
                                toRoad,
                                new Vec3 { x = 0.1, y = 1.4, z = 0.1 },
                                new Table<object> { ["sign"] = "bus" }
                            );
                    }
                    benches++;
                }
            }

            // --- Intersections: a street-name blade on one corner, a stop sign on another ----------------
            double Long(LevelSurfaces r) => Math.Max(r.area.maxX - r.area.minX, r.area.maxZ - r.area.minZ);
            var vert = roads.FindAll(
                r => r.area.maxZ - r.area.minZ >= STOP_SIGN_MIN_ROAD
                && r.area.maxZ - r.area.minZ > r.area.maxX - r.area.minX
            );
            var horiz = roads.FindAll(
                r => r.area.maxX - r.area.minX >= STOP_SIGN_MIN_ROAD
                && r.area.maxX - r.area.minX > r.area.maxZ - r.area.minZ
            );
            string NameOf(LevelSurfaces r) => r.name ?? "Route 9";
            foreach (var v in vert.Each())
            {
                foreach (var h in horiz.Each())
                {
                    var V = v.area;
                    var H = h.area;
                    if (Long(v) < 1 || V.minZ > H.minZ || V.maxZ < H.maxZ) continue;
                    // A horizontal road ending short of this street has no junction here.
                    if (H.maxX < V.minX || H.minX > V.maxX) continue;
                    var names = new List<string> { NameOf(v), NameOf(h) };
                    // Keep blades on the approach they name when a street changes name at a junction.
                    // Try both verges, so a single hydrant or shop door does not erase the junction.
                    var sides = new List<double>();
                    if (H.maxX > V.maxX) sides.Add(V.maxX + 1.7);
                    if (H.minX < V.minX) sides.Add(V.minX - 1.7);
                    // Keep the west approach stop clear even when moving a name plate.
                    var x = V.minX - 1.7;
                    var z = H.minZ - 1.7;
                    if (H.minX < V.minX && Free(x, z, 0.2, 0.2))
                        Put(
                            "sign",
                            x,
                            z,
                            -Math.PI / 2,
                            new Vec3 { x = 0.1, y = 1.4, z = 0.1 },
                            new Table<object> { ["sign"] = "stop" }
                        );
                    var corner = sides.FlatMap(
                        x1 => new List<double> {
                            H.maxZ + 1.7,
                            H.minZ - 1.7,
                            H.maxZ + 3.4,
                            H.minZ - 3.4,
                        }.ConvertAll(z1 => new XZ { x = x1, z = z1 })
                    ).Find(p => Free(p.x, p.z, 0.2, 0.2));
                    if (corner != null)
                        Put(
                            "sign",
                            corner.x,
                            corner.z,
                            0,
                            new Vec3 { x = 0.1, y = 1.4, z = 0.1 },
                            new Table<object> { ["sign"] = "name", ["names"] = names }
                        );
                }
            }

            // --- Yards: hedges or low fences, driveway cars, planters and a bike ---------------------------
            double cars = 0;
            foreach (var h in houses.Each())
            {
                var prm = Js.FromTable<Prm>(h.@params ?? new Table<object>());
                var hw = prm.w ?? 8;
                var hd = prm.d ?? 8;
                // Laid out in the house's own space (front +x, door 1 m toward -z of centre), then turned to
                // face its street: houses turn in quarter turns, so boxes stay boxes.
                var qc = Js.Round(V8.Cos(h.rotY ?? 0));
                var qs = Js.Round(V8.Sin(h.rotY ?? 0));
                XZ W(double lx, double lz) =>
                    new XZ { x = h.pos.x + lx * qc + lz * qs, z = h.pos.z - lx * qs + lz * qc };
                // World half-sizes of a local (hx, hz) box.
                XZ Half(double hx, double hz) => qc != 0 ? new XZ { x = hx, z = hz } : new XZ { x = hz, z = hx };
                var fx = hw / 2;
                double doorZ = -1;
                var r = rand();
                var style = rand() < 0.5 ? "hedge" : "picket";
                if (r < 0.7)
                {
                    var from = -hd / 2;
                    var to = doorZ - 1.1;
                    var len = to - from;
                    var c = W(fx + 1.5, (from + to) / 2);
                    var hh = Half(0.3, len / 2);
                    if (len > 1 && Free(c.x, c.z, hh.x, hh.z, true))
                        Put(
                            "hedge",
                            c.x,
                            c.z,
                            h.rotY ?? 0,
                            new Vec3 { x = 0.3, y = 0.4, z = len / 2 },
                            new Table<object> { ["len"] = len, ["style"] = style }
                        );
                }
                if (cars < 6 && rand() < 0.55)
                {
                    var part2 = W(fx + 3.3, 3.2);
                    var x = part2.x;
                    var z = part2.z;
                    var hh = Half(1, 2.5);
                    if (Free(x, z, hh.x, hh.z, true))
                    {
                        var flipped = rand() < 0.5;
                        var flip = (flipped ? Math.PI : 0) + (h.rotY ?? 0);
                        var colors = new List<double> { 0x6d7480, 0x7a2a2a, 0x2a3a5a, 0x8a8576, 0x2d4a3a };
                        props.Add(
                            new Prop {
                                kind = "car",
                                pos = new Vec3 { x = x, y = 0, z = z },
                                rotY = flip,
                                @params = new Table<object> {
                                    ["color"] = colors.At(Math.Floor(rand() * colors.Count)),
                                    ["plate"] = $"HC-{Js.Str(1000 + Math.Floor(rand() * 8999))}",
                                },
                            }
                        );
                        // The car's long axis runs along the house's z; the cabin sits a little toward its back.
                        var cab = W(fx + 3.3, 3.2 - 0.25 * (flipped ? -1 : 1));
                        var body = Half(0.92, 2.36);
                        var top = Half(0.8, 1.15);
                        colliders.Add(
                            new Box {
                                center = new Vec3 { x = x, y = 0.62, z = z },
                                half = new Vec3 { x = body.x, y = 0.42, z = body.z },
                                tag = "car",
                            }
                        );
                        colliders.Add(
                            new Box {
                                center = new Vec3 { x = cab.x, y = 1.24, z = cab.z },
                                half = new Vec3 { x = top.x, y = 0.29, z = top.z },
                                tag = "car",
                            }
                        );
                        var sh = Half(0.95, 2.4);
                        var sol = new Aabb { minX = x - sh.x, maxX = x + sh.x, minZ = z - sh.z, maxZ = z + sh.z };
                        solids.Add(sol);
                        allSolids.Add(sol);
                        cars++;
                    }
                }
                // Small clutter has no collision.
                if (rand() < 0.8)
                    props.Add(
                        new Prop {
                            kind = "decor",
                            pos = new Vec3(W(fx + 0.5, doorZ - 1)) { y = 0 },
                            rotY = h.rotY ?? 0,
                            @params = new Table<object> { ["type"] = "planter" },
                        }
                    );
                if (rand() < 0.5)
                    props.Add(
                        new Prop {
                            kind = "decor",
                            pos = new Vec3(W(fx + 0.5, doorZ + 1)) { y = 0 },
                            rotY = h.rotY ?? 0,
                            @params = new Table<object> { ["type"] = "planter" },
                        }
                    );
                if (rand() < 0.35)
                    props.Add(
                        new Prop {
                            kind = "decor",
                            pos = new Vec3(W(fx + Between(1.8, 2.6), -hd / 2 + Between(0.8, 1.6))) { y = 0 },
                            rotY = Between(0, Math.PI),
                            @params = new Table<object> {
                                ["type"] = "bike",
                                ["color"] = new List<double> { 0xb02a2a, 0x2a6ab0, 0xd0a020 }.At(Math.Floor(rand() * 3)),
                            },
                        }
                    );
            }

            if (props.Count == 0) return level;
            return new Level(level) {
                props = new List<Prop>(level.props) { Js.Spread(props) },
                colliders = new List<Box>(level.colliders) { Js.Spread(colliders) },
                solids = new List<IAabb>(level.solids) { Js.Spread(solids) },
            };
        }

        /// <summary>Frontages of the east-facing civic garages, from the doors to the nearest parallel street.</summary>
        public static List<IAabb> ServiceAprons(Level level)
        {
            var aprons = new List<IAabb>();
            foreach (var b in level.buildings ?? new List<Building>())
            {
                if (b.facing != "e" || b.sign != "FIRE & EMS" && b.sign != "PUBLIC WORKS") continue;
                var a = b.area;
                var w = a.maxZ - a.minZ;
                var road = (level.surfaces ?? new List<LevelSurfaces>()).Find(
                    s => s.kind == "road"
                    && s.area.minX >= a.maxX
                    && s.area.minX - a.maxX <= 6
                    && s.area.minZ <= a.minZ
                    && s.area.maxZ >= a.maxZ
                );
                if (road != null)
                    aprons.Add(
                        new Aabb {
                            minX = a.maxX,
                            maxX = road.area.minX,
                            minZ = a.minZ + w * 0.06,
                            maxZ = a.minZ + w * 0.73,
                        }
                    );
            }
            return aprons;
        }
    }
}
