// From packages/shared/src/openUp.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Interior
    {
        /// <summary>Ceiling height for walls that don't set their own.</summary>
        public double height;
        public bool ceiling;
        public List<Wall> walls;
        public List<Floor> floors;
        /// <summary>Named areas for room clearing; a room can be several boxes (an L-shaped hall).</summary>
        public List<Room> rooms;
        public List<Furn> furniture;
    }

    public sealed partial class Wall
    {
        public XZ from;
        public XZ to;
        public double? thick;
        public double? height;
        public List<Opening> openings;
        public object color;
    }

    public sealed partial class Opening
    {
        public double at;
        public double width;
        public string kind;
        public double? sill;
        public double? top;
    }

    public sealed partial class Floor
    {
        public IAabb area;
        public string kind;
        public object color;
        /// <summary>The inside of a shop or house whose outside its own kit draws (made by `openUp`): no extra cornice or roof deck.</summary>
        public bool? shell;
    }

    public sealed partial class Room
    {
        public string id;
        public string name;
        public List<IAabb> areas;
        /// <summary>False for places the officer passes through but doesn't clear (a building hallway).</summary>
        public bool? clearable;
        /// <summary>Only counts for room clearing while a call runs at this site (a placed building's rooms).</summary>
        public string site;
        /// <summary>Dressed from floor to ceiling by its own piece (the police station): no posters, rugs or lamps added.</summary>
        public bool? own;
    }

    public sealed partial class Furn
    {
        public string kind;
        public Vec3 pos;
        /// <summary>Turns in quarter turns only (0, ±π/2, π); anything else is rounded to the nearest.</summary>
        public double? rotY;
        public object color;
    }

    public sealed partial class Door
    {
        public string id;
        public Vec3 hinge;
        public double width;
        public double rotY;
        public double openAngle;
        public bool? open;
        public string kind;
        /// <summary>A gate drawn as a cell door: steel bars from the floor to over your head.</summary>
        public bool? bars;
        /// <summary>Locked doors don't open with X; a kick breaks them open.</summary>
        public bool? locked;
        /// <summary>What it is painted (left out: dark wood).</summary>
        public double? color;
    }

    /// <summary>Everything one building adds.</summary>
    public sealed partial class Out
    {
        public List<Wall> walls;
        public List<Floor> floors;
        public List<Room> rooms;
        public List<Furn> furniture;
        public List<Door> doors;
    }

    public sealed partial class ShopWin
    {
        public double w;
        public double sill;
        public double top;
    }

    public sealed partial class Inner
    {
        public double x0;
        public double x1;
        public double z0;
        public double z1;
    }

    public sealed partial class HouseParams
    {
        public double? w;
        public double? d;
        public bool? inside;
        public bool? open;
    }

    /// <summary>
    /// A building's own frame: origin `(x, z)`, turned `ry` (quarter turns only). Local +x is out of
    /// the front, local z runs along it. Everything below is authored in local space and turned here.
    /// </summary>
    public sealed class Frame
    {
        public double c;

        public double s;

        public double x;
        public double z;
        public double ry;
        public Frame(double x, double z, double ry)
        {
            this.x = x;
            this.z = z;
            this.ry = ry;
            this.c = Js.Round(V8.Cos(ry));
            this.s = Js.Round(V8.Sin(ry));
        }

        public XZ P(double lx, double lz)
        {
            return new XZ {
                x = SharedOpenUp.R6(this.x + lx * this.c + lz * this.s),
                z = SharedOpenUp.R6(this.z - lx * this.s + lz * this.c),
            };
        }

        public IAabb Box(double x0, double x1, double z0, double z1)
        {
            var a = this.P(x0, z0);
            var b = this.P(x1, z1);
            return new Aabb {
                minX = Math.Min(a.x, b.x),
                maxX = Math.Max(a.x, b.x),
                minZ = Math.Min(a.z, b.z),
                maxZ = Math.Max(a.z, b.z),
            };
        }
    }

    public static class SharedOpenUp
    {
        /// <summary>Wall thickness used for the made-up insides (matches the interior kit's default).</summary>
        internal const double T = 0.12;

        internal static double R6(double v)
        {
            var r = Js.Round(v * 1000000) / 1000000;
            return Js.IsNegativeZero(r) ? 0 : r;
        }

        /// <summary>Turn of a shopfront's local frame (local +x points out of the front), as the shop kit uses.</summary>
        public static readonly Table<double?> FRONT_TURN = new Table<double?> {
            ["e"] = 0,
            ["n"] = -Math.PI / 2,
            ["w"] = Math.PI,
            ["s"] = Math.PI / 2,
        };

        internal static double uid = 0;

        /// <summary>A wall in local space from (x0, z0) to (x1, z1) (one coordinate shared), openings measured from the first end.</summary>
        internal static void Wall(
            Frame f,
            Out @out,
            double x0,
            double z0,
            double x1,
            double z1,
            double? color,
            List<Opening> openings = null,
            double? height = null
        )
        {
            openings ??= new List<Opening>();
            var len = V8.Hypot(x1 - x0, z1 - z0);
            var ok = openings.FindAll(
                o => o.at >= 0.05
                && o.at + o.width <= len - 0.05
            ).ConvertAll(o => new Opening(o) { at = R6(o.at), width = R6(o.width) });
            @out.walls.Add(
                new Wall {
                    from = f.P(x0, z0),
                    to = f.P(x1, z1),
                    height = height != null ? height : (double?)null,
                    openings = ok.Count != 0 ? ok : null,
                    color = color != null ? (object)color : null,
                }
            );
        }

        /// <summary>A hinged door in a wall that runs along local z at `x`, filling [z0, z0 + w].</summary>
        internal static void DoorAlongZ(
            Frame f,
            Out @out,
            string id,
            double x,
            double z0,
            double w,
            bool locked = false
        )
        {
            // Closed, the panel runs along local +z, which is world (s, c); a door at rotY r lies along (cos r, -sin r).
            var rotY = R6(V8.Atan2(-f.c, f.s));
            @out.doors.Add(
                new Door {
                    id = id,
                    hinge = new Vec3(f.P(x, z0)) { y = 0 },
                    width = w,
                    rotY = rotY,
                    openAngle = 1.570796,
                    kind = "door",
                    locked = locked ? true : (bool?)null,
                }
            );
        }

        /// <summary>`turn`: the way its front looks, in local space: 0 is +z, π/2 is +x (out of the building's front). `y`: what it stands on.</summary>
        internal static void Furn(Frame f, Out @out, string kind, double lx, double lz, double turn = 0, double y = 0)
        {
            @out.furniture.Add(new Furn { kind = kind, pos = new Vec3(f.P(lx, lz)) { y = y }, rotY = R6(turn + f.ry) });
        }

        internal static string ShopKind(Building b)
        {
            var s = $"{(b.sign ?? "")} {(b.sub ?? "")}".ToUpperInvariant();
            if (Js.Re(@"RESTROOM", "").IsMatch(s)) return "restroom";
            if (Js.Re(@"BURGER|DONUT|DINER|PIZZA|TACO", "").IsMatch(s)) return "food";
            if (Js.Re(@"TYRE|TIRE|AUTO|GARAGE", "").IsMatch(s)) return "garage";
            if (Js.Re(@"LEASE", "").IsMatch(s)) return "empty";
            if (Js.Re(@"PAID LEAVE|POLICE", "").IsMatch(s)) return "station";
            if (Js.Re(@"WASH •|LAUNDR", "").IsMatch(s)) return "laundry";
            if (Js.Re(@"BAIL|LOAN|OFFICE|INSURANCE|LAW|TOWN HALL|CLINIC|UNION HALL|ARGUS|SCHOOL|PUBLIC WORKS|FIRE & EMS", "").IsMatch(s))
                return "office";
            return "shop";
        }

        internal static string TitleCase(string s) =>
            s.ToLowerInvariant().Replace1(Js.Re(@"\(.*?\)", "g"), "").Trim().Replace1(
                Js.Re(@"\b\w", "g"),
                c => c.ToUpperInvariant()
            );

        /// <summary>
        /// Ground-floor shop windows along the front, where the shop kit paints them: [centre, width]
        /// in local z. Kept in step with `building()` in the client's shop kit.
        /// </summary>
        public static List<double> ShopWindows(double W, double door)
        {
            var step = 3.2;
            var n = Math.Max(1, Math.Floor((W - 1.2) / step));
            var @out = new List<double>();
            for (int i = 0; i < n; i++)
            {
                var z = -((n - 1) * step) / 2 + i * step;
                if (n == 1 && door != 0) z = door > 0 ? door - 2 : door + 2;
                if (Math.Abs(z - door) < (n == 1 ? 1.9 : 2.6)) continue;
                @out.Add(z);
            }
            return @out;
        }

        public static readonly ShopWin SHOP_WIN = new ShopWin { w = 2.6, sill = 0.7, top = 2.6 };

        /// <summary>
        /// One walk-in shop in a box: local front face at x = 0, back at x = -D, sides at z = ±W/2, the door
        /// centred at local z `door`. Windows are cut where the shop kit paints them (unless boarded).
        /// </summary>
        internal static void ShopShell(
            Frame f,
            Out @out,
            double W,
            double D,
            double door,
            Building b,
            string name,
            Func<double> rand,
            bool windows
        )
        {
            var kind = ShopKind(b);
            var col = b.wall;
            var h = b.h;
            var fx = -T / 2;
            var bx = -D + T / 2;
            var hz = W / 2 - T / 2;
            var dw = kind == "garage" ? 1.4 : 1.2;
            var d0 = Math.Max(-hz + 0.3, Math.Min(hz - 0.3 - dw, door - dw / 2));
            var front = new List<Opening> { new Opening { at = d0 + hz, width = dw, kind = "door" } };
            if (windows && b.windows != "boarded")
            {
                foreach (var wz in ShopWindows(W, door))
                {
                    // Keep the actual doorway clear even when a narrow shop clamps the hinge inward.
                    var clearance = Math.Abs(wz - (d0 + dw / 2)) - dw / 2;
                    var w = Math.Min(Math.Min(SHOP_WIN.w, 2 * (hz - Math.Abs(wz) - 0.1)), 2 * (clearance - 0.11));
                    if (w < 0.5) continue;
                    front.Add(
                        new Opening {
                            at = wz - w / 2 + hz,
                            width = w,
                            kind = "window",
                            sill = SHOP_WIN.sill,
                            top = SHOP_WIN.top,
                        }
                    );
                }
            }
            // Windows and the door must not overlap one another.
            front.SortJs((a, c) => a.at - c.at);
            var fronts = front.Filter(
                (o, i) => i == 0
                || o.at >= front[(int)(i - 1)].at + front[(int)(i - 1)].width + 0.1
            );
            Wall(f, @out, fx, -hz, fx, hz, col, fronts, h);
            Wall(f, @out, bx, -hz, bx, hz, col, new List<Opening>(), h);
            Wall(f, @out, fx, -hz, bx, -hz, col, new List<Opening>(), h);
            Wall(f, @out, fx, hz, bx, hz, col, new List<Opening>(), h);
            DoorAlongZ(f, @out, $"shell{Js.Str(uid++)}", fx, d0, dw);

            // A back room behind a partition, when there is depth for one.
            var inner = new Inner { x0 = -D + T, x1 = -T, z0 = -W / 2 + T, z1 = W / 2 - T };
            var deep = D >= 6.5 && W >= 3.5;
            var px = deep ? -D * 0.66 : inner.x0;
            var backDoorZ = door > 0 ? inner.z0 + 0.4 : inner.z1 - 1.3;
            if (deep)
                Wall(
                    f,
                    @out,
                    px,
                    -hz,
                    px,
                    hz,
                    0xd2c8b4,
                    new List<Opening> { new Opening { at = backDoorZ + hz, width = 0.9, kind = "door" } }
                );
            var floorKind = kind == "garage"
            || kind == "empty"
                ? "concrete"
                : kind == "office" || kind == "station" ? "carpet" : "tile";
            @out.floors.Add(
                new Floor { area = f.Box(inner.x0, inner.x1, inner.z0, inner.z1), kind = floorKind, shell = true }
            );
            var id = $"shell-{name.ToLowerInvariant().Replace1(Js.Re(@"[^a-z0-9]+", "g"), "-")}-{Js.Str(uid++)}";
            var frontRoom = kind == "restroom" ? "Restroom" : kind == "station" ? "Squad room" : $"{name} shop";
            @out.rooms.Add(
                new Room {
                    id = id,
                    name = frontRoom,
                    areas = new List<IAabb> { f.Box(px + T / 2, inner.x1, inner.z0, inner.z1) },
                    clearable = false,
                }
            );
            if (deep)
                @out.rooms.Add(
                    new Room {
                        id = $"{id}-back",
                        name = kind == "food" ? "Back kitchen" : "Back office",
                        areas = new List<IAabb> { f.Box(inner.x0, px - T / 2, inner.z0, inner.z1) },
                        clearable = false,
                    }
                );

            // Furniture. Keep a clear lane from the door to the back-room door.
            double away = door > 0 ? -1 : 1;
            var sideZ = away * (W / 2 - T - 0.35);
            // Against the same wall, for things turned a quarter (their width runs across the room).
            var sideZ2 = away * (W / 2 - T - 0.62);
            // Backs to that wall, fronts to the room.
            var inward = away > 0 ? Math.PI : 0;
            void Span(double a, double b2, double step, Action<double> fn)
            {
                for (double x = a; x >= b2; x -= step) fn(x);
            }
            switch (kind)
            {
                case "restroom":
                {
                    foreach (var z in new List<double> { -(W / 2 - 0.7), W / 2 - 0.7 })
                        Furn(f, @out, "toilet", inner.x0 + 0.4, z, Math.PI / 2);
                    Furn(f, @out, "sink", -0.6 - T, sideZ, away > 0 ? Math.PI : 0);
                    break;
                }
                case "food":
                    Furn(f, @out, "counter", px + 0.9, 0, Math.PI / 2);
                    Span(
                        -1.6,
                        px + 2.4,
                        2.4,
                        x =>
                        {
                            var tz = away * (W / 2 - T - 0.85);
                            Furn(f, @out, "table", x, tz, Math.PI / 2);
                            Furn(f, @out, "chair", x + 0.65, tz, -Math.PI / 2);
                            Furn(f, @out, "chair", x - 0.65, tz, Math.PI / 2);
                        }
                    );
                    if (deep)
                    {
                        Furn(f, @out, "stove", inner.x0 + 0.45, sideZ2, Math.PI / 2);
                        Furn(f, @out, "fridge", inner.x0 + 0.45, sideZ2 - away * 1, Math.PI / 2);
                    }
                    break;
                case "office":
                case "station":
                    Span(
                        -1.8,
                        px + 1.2,
                        2.2,
                        x =>
                        {
                            Furn(f, @out, "table", x, sideZ - away * 0.4);
                            Furn(f, @out, "chair", x, sideZ - away * 1.05, Math.PI - inward);
                        }
                    );
                    Furn(f, @out, "shelf", px + 0.3, sideZ2, Math.PI / 2);
                    if (deep) Furn(f, @out, "dresser", inner.x0 + 0.3, 0, Math.PI / 2);
                    break;
                case "garage":
                    Span(-1, px + 0.8, 1.3, x => Furn(f, @out, "shelf", x, sideZ, inward));
                    Furn(f, @out, "counter", -1.6, -away * (W / 2 - T - 0.4), 0);
                    // Workbenches along the back wall, clear of the counter end.
                    for (double z = -W / 2 + 3; z < W / 2 - 2.5; z += 3.2)
                        Furn(f, @out, "table", inner.x0 + 0.5, z, Math.PI / 2);
                    break;
                case "laundry":
                    // Washers along the partition up to the back door, an island of them on the dryers' side of the way in,
                    // folding tables on the other, chairs to wait in; the dryers are in the wall (`dressRooms`).
                    for (double z = -away * (W / 2 - 3.1); away * z < W / 2 - 3.6; z += away * 2.8)
                        Furn(f, @out, "washers", px + T / 2 + 0.37, z, Math.PI / 2);
                    if (W > 12 && px < -5.5)
                    {
                        var mid = (px + inner.x1) / 2 + 0.35;
                        foreach (var s in new List<double> { 1, -1 })
                            Furn(f, @out, "washers", mid + s * 0.355, -away * (W / 4 - 0.4), s * Math.PI / 2);
                        foreach (var z in new List<double> { 2.2, 3.65 })
                            Furn(f, @out, "table", mid, away * z, Math.PI / 2);
                    }
                    Span(-2.2, px + 1.4, 0.9, x => Furn(f, @out, "chair", x, away * (W / 2 - T - 0.3), inward));
                    break;
                case "empty":
                    // A lonely chair and one shelf nobody took. FOR LEASE (STILL).
                    Furn(f, @out, "chair", -D / 2, 0, rand() * 3);
                    Furn(f, @out, "shelf", px + 0.3, sideZ2, Math.PI / 2);
                    break;
                default:
                {
                    // Shelves down the far wall, a counter beside the door lane, more shelves in the middle when wide.
                    Span(-1, px + 0.9, 1.25, x => Furn(f, @out, "shelf", x, sideZ, inward));
                    var lim = W / 2 - 1.4;
                    Furn(f, @out, "counter", -1.6, Math.Max(-lim, Math.Min(lim, door + away * 1.9)), 0);
                    if (W > 7) Span(-3.4, px + 1.4, 1.25, x => Furn(f, @out, "shelf", x, away * (W / 4), inward));
                    if (deep)
                    {
                        Furn(f, @out, "shelf", inner.x0 + 0.25, sideZ2, Math.PI / 2);
                        Furn(f, @out, "table", (px + inner.x0) / 2, 0);
                    }
                    break;
                }
            }
        }

        /// <summary>A motel room (row with `rooms`): door and window in the front, a bathroom at the back.</summary>
        internal static void MotelRoom(Frame f, Out @out, double z0, double z1, double D, Building b, double n)
        {
            var col = b.wall;
            var rw = z1 - z0;
            var zc = (z0 + z1) / 2;
            var fx = -T / 2;
            var bx = -D + T / 2;
            var dz = zc - rw * 0.2;
            var wz = zc + rw * 0.22;
            var dw = 0.95;
            Wall(
                f,
                @out,
                fx,
                z0,
                fx,
                z1,
                col,
                new List<Opening> {
                    new Opening { at = dz - dw / 2 - z0, width = dw, kind = "door" },
                    new Opening { at = wz - 0.65 - z0, width = 1.3, kind = "window", sill = 1.05, top = 2.05 },
                },
                b.h
            );
            Wall(f, @out, bx, z0, bx, z1, col, new List<Opening>(), b.h);
            DoorAlongZ(f, @out, $"motel{Js.Str(uid++)}", fx, dz - dw / 2, dw);
            var bath = Math.Min(2.3, D * 0.32);
            var pbx = -D + bath;
            Wall(
                f,
                @out,
                pbx,
                z0,
                pbx,
                z1,
                0xc8d4b0,
                new List<Opening> { new Opening { at = 0.3, width = 0.8, kind = "door" } }
            );
            var inner = new Inner { x0 = -D + T, x1 = -T, z0 = z0 + T / 2, z1 = z1 - T / 2 };
            @out.floors.Add(
                new Floor {
                    area = f.Box(pbx, inner.x1, inner.z0, inner.z1),
                    kind = "carpet",
                    color = (double)0x8a6a5a,
                    shell = true,
                }
            );
            @out.floors.Add(new Floor { area = f.Box(inner.x0, pbx, inner.z0, inner.z1), kind = "tile", shell = true });
            var id = $"shell-motel-{Js.Str(uid++)}";
            @out.rooms.Add(
                new Room {
                    id = id,
                    name = $"Room {Js.Str(n)}",
                    areas = new List<IAabb> { f.Box(pbx + T / 2, inner.x1, inner.z0, inner.z1) },
                    clearable = false,
                }
            );
            @out.rooms.Add(
                new Room {
                    id = $"{id}-bath",
                    name = $"Room {Js.Str(n)} bathroom",
                    areas = new List<IAabb> { f.Box(inner.x0, pbx - T / 2, inner.z0, inner.z1) },
                    clearable = false,
                }
            );
            // Bed against the side wall opposite the door, a TV on a dresser facing it (clear of the bathroom door).
            var bedZ = z1 - T - 1.05;
            Furn(f, @out, "bed", (pbx + -T) / 2 - 0.2, bedZ, Math.PI / 2);
            var tvX = (pbx - T) / 2 - 0.2;
            Furn(f, @out, "dresser", tvX, z0 + T + 0.3, 0);
            Furn(f, @out, "tv", tvX, z0 + T + 0.3, 0, SharedInterior.FURNITURE["dresser"].h);
            Furn(f, @out, "toilet", inner.x0 + 0.4, z1 - T - 0.5, Math.PI / 2);
            Furn(f, @out, "sink", inner.x0 + 0.35, z1 - T - 1.3, Math.PI / 2);
        }

        internal static readonly List<string> JUNK = new List<string> {
            "sofa",
            "armchair",
            "dresser",
            "shelf",
            "tv",
            "table",
            "bed",
            "fridge",
        };

        /// <summary>A storage unit: the roll-up door is up, and someone's whole life is stacked inside.</summary>
        internal static void StorageUnit(
            Frame f,
            Out @out,
            double z0,
            double z1,
            double D,
            Building b,
            double n,
            Func<double> rand
        )
        {
            var rw = z1 - z0;
            var gap = rw - 0.6;
            var fx = -T / 2;
            var bx = -D + T / 2;
            Wall(
                f,
                @out,
                fx,
                z0,
                fx,
                z1,
                b.wall,
                new List<Opening> {
                    new Opening { at = 0.3, width = gap, kind = "gap", top = Math.Min(2.4, b.h - 0.4) },
                },
                b.h
            );
            Wall(f, @out, bx, z0, bx, z1, b.wall, new List<Opening>(), b.h);
            var inner = new Inner { x0 = -D + T, x1 = -T, z0 = z0 + T / 2, z1 = z1 - T / 2 };
            @out.floors.Add(
                new Floor { area = f.Box(inner.x0, inner.x1, inner.z0, inner.z1), kind = "concrete", shell = true }
            );
            @out.rooms.Add(
                new Room {
                    id = $"shell-unit-{Js.Str(uid++)}",
                    name = $"Storage unit {Js.Str(n)}",
                    areas = new List<IAabb> { f.Box(inner.x0, inner.x1, inner.z0, inner.z1) },
                    clearable = false,
                }
            );
            // Things stacked along the back wall, one after another while they fit; the middle stays clear.
            var z = inner.z0 + 0.1;
            for (int i = 0; i < 4; i++)
            {
                var k = JUNK[(int)Math.Floor(rand() * JUNK.Count)];
                var fz = SharedInterior.FURNITURE[k];
                // Turned a quarter: its width runs along the wall, its depth out from it.
                if (z + fz.w > inner.z1 - 0.1) break;
                Furn(f, @out, k, inner.x0 + fz.d / 2 + 0.05, z + fz.w / 2, Math.PI / 2);
                z += fz.w + 0.15;
            }
        }

        /// <summary>Side walls between rooms of a row: one per boundary, none next to a room with a placed inside.</summary>
        internal static void RowWalls(
            Frame f,
            Out @out,
            List<double> edges,
            List<bool> made,
            double D,
            double color,
            double h
        )
        {
            var fx = -T / 2;
            var bx = -D + T / 2;
            for (int i = 0; i < edges.Count; i++)
            {
                var left = i > 0 ? made[i - 1] : false;
                var right = i < made.Count ? made[i] : false;
                if (!left && !right) continue;
                // A room with its own placed inside has its own wall here.
                var placedLeft = i > 0
                && made.At(i - 1) != true;
                var placedRight = i < made.Count
                && made.At(i) != true;
                if (placedLeft || placedRight) continue;
                Wall(f, @out, fx, edges[i], bx, edges[i], color, new List<Opening>(), h);
            }
        }

        /// <summary>Shopfronts, motel rows and storage rows: an inside for everything that was a solid block.</summary>
        internal static Building OpenBuilding(Building b, Out @out, Func<double> rand)
        {
            if (b.hollow == true) return b;
            var a = b.area;
            var alongX = b.facing == "n" || b.facing == "s";
            var W = alongX ? a.maxX - a.minX : a.maxZ - a.minZ;
            var D = alongX ? a.maxZ - a.minZ : a.maxX - a.minX;
            var cx = (a.minX + a.maxX) / 2;
            var cz = (a.minZ + a.maxZ) / 2;
            var fr = new Table<XZ> {
                ["n"] = new XZ { x = cx, z = a.maxZ },
                ["s"] = new XZ { x = cx, z = a.minZ },
                ["e"] = new XZ { x = a.maxX, z = cz },
                ["w"] = new XZ { x = a.minX, z = cz },
            }[b.facing];
            var f = new Frame(fr.x, fr.z, FRONT_TURN[b.facing].Value);
            // Local z for a world coordinate along the front (x for n/s fronts, z for e/w).
            double Along(double p) => alongX ? f.s * (p - f.x) : f.c * (p - f.z);
            var name = TitleCase(b.sign ?? "Shop");

            if (Js.Truthy(b.rooms))
            {
                var n = b.rooms;
                var rw = W / n.Value;
                var open = new JsSet<double>(b.open ?? new List<double>());
                var edges = new List<double>();
                for (int i = 0; i <= n.Value; i++) edges.Add(-W / 2 + i * rw);
                var made = new List<bool>();
                for (int i = 0; i < n.Value; i++)
                {
                    var placed = open.Has(i + 1);
                    made.Add(!placed);
                    if (placed) continue;
                    var z0 = edges[i];
                    var z1 = edges[i + 1];
                    if (b.rollups == true) StorageUnit(f, @out, z0, z1, D, b, i + 1, rand);
                    else MotelRoom(f, @out, z0, z1, D, b, i + 1);
                }
                RowWalls(f, @out, edges, made, D, b.wall, b.h);
                return new Building(b) { open = Js.Range<double>(n.Value, (_, i) => i + 1), shell = true };
            }

            if (b.cut != null)
            {
                // The station: the lobby slice is placed; each wing either side gets its own door.
                var c0 = Js.Min(b.cut);
                var c1 = Js.Max(b.cut);
                var lo = alongX ? a.minX : a.minZ;
                var hi = alongX ? a.maxX : a.maxZ;
                foreach (var item in new List<List<double>> {
                    new List<double> { lo, c0 },
                    new List<double> { c1, hi },
                })
                {
                    var p0 = item[0];
                    var p1 = item[1];
                    if (p1 - p0 < 3) continue;
                    var l0 = Along(p0);
                    var l1 = Along(p1);
                    var zc = (l0 + l1) / 2;
                    var pw = Math.Abs(l1 - l0);
                    var g = new Frame(f.x + zc * f.s, f.z + zc * f.c, f.ry);
                    ShopShell(g, @out, pw, D, 0, b, name, rand, false);
                }
                return new Building(b) { hollow = true, shell = true };
            }

            var door = b.door == null ? 0 : Along(b.door.Value);
            ShopShell(f, @out, W, D, door, b, name, rand, true);
            return new Building(b) { hollow = true, shell = true };
        }

        /// <summary>A house: living room at the front, kitchen and bedroom at the back. Front is local +x, door at z = -1.</summary>
        internal static void OpenHouse(Prop p, Out @out, Func<double> rand)
        {
            var prm = Js.FromTable<HouseParams>(p.@params ?? new Table<object>());
            var w = prm.w ?? 8;
            var d = prm.d ?? 8;
            var f = new Frame(p.pos.x, p.pos.z, p.rotY ?? 0);
            // Inside the siding (drawn by the house kit), so the two never fight.
            var e = 0.18;
            var fx = w / 2 - e;
            var bx = -w / 2 + e;
            var hz = d / 2 - e;
            double col = 0xd9cfbc;
            var H = 3.2;
            var door0 = -1.5;
            Wall(
                f,
                @out,
                fx,
                -hz,
                fx,
                hz,
                col,
                new List<Opening> { new Opening { at = door0 + hz, width = 1, kind = "door" } },
                H
            );
            Wall(f, @out, bx, -hz, bx, hz, col, new List<Opening>(), H);
            Wall(f, @out, fx, -hz, bx, -hz, col, new List<Opening>(), H);
            Wall(f, @out, fx, hz, bx, hz, col, new List<Opening>(), H);
            DoorAlongZ(f, @out, $"house{Js.Str(uid++)}", fx, door0, 1);
            // Partition between the living room and the back rooms, with a hall gap and a bedroom door.
            var px = -0.4;
            var inner = new Inner { x0 = bx + T / 2, x1 = fx - T / 2, z0 = -hz + T / 2, z1 = hz - T / 2 };
            var kz = 0.4;
            Wall(
                f,
                @out,
                px,
                -hz,
                px,
                hz,
                col,
                new List<Opening> {
                    new Opening { at = 0.5, width = 1.3, kind = "gap", top = 2.3 },
                    new Opening { at = kz + 0.6 + hz, width = 0.9, kind = "door" },
                }
            );
            Wall(f, @out, px, kz, bx, kz, col);
            @out.floors.Add(new Floor { area = f.Box(px, inner.x1, inner.z0, inner.z1), kind = "wood", shell = true });
            @out.floors.Add(new Floor { area = f.Box(inner.x0, px, inner.z0, kz), kind = "tile", shell = true });
            @out.floors.Add(new Floor { area = f.Box(inner.x0, px, kz, inner.z1), kind = "carpet", shell = true });
            var id = $"shell-house-{Js.Str(uid++)}";
            @out.rooms.Add(
                new Room {
                    id = id,
                    name = "Living room",
                    areas = new List<IAabb> { f.Box(px + T / 2, inner.x1, inner.z0, inner.z1) },
                    clearable = false,
                }
            );
            @out.rooms.Add(
                new Room {
                    id = $"{id}-k",
                    name = "Kitchen",
                    areas = new List<IAabb> { f.Box(inner.x0, px - T / 2, inner.z0, kz - T / 2) },
                    clearable = false,
                }
            );
            @out.rooms.Add(
                new Room {
                    id = $"{id}-b",
                    name = "Bedroom",
                    areas = new List<IAabb> { f.Box(inner.x0, px - T / 2, kz + T / 2, inner.z1) },
                    clearable = false,
                }
            );
            // Living room: the TV on a dresser beside the bedroom door, the sofa under the front window looking at it, an
            // armchair by the side wall, and a table to eat at on the kitchen side.
            var tvZ = Math.Min((kz + 1.5 + hz) / 2, hz - T - 0.65);
            Furn(f, @out, "dresser", px + T / 2 + 0.28, tvZ, Math.PI / 2);
            Furn(f, @out, "tv", px + T / 2 + 0.28, tvZ, Math.PI / 2, SharedInterior.FURNITURE["dresser"].h);
            Furn(f, @out, "sofa", fx - T / 2 - 0.5, Math.Min(tvZ, hz - T - 1.05), -Math.PI / 2);
            if (rand() < 0.6) Furn(f, @out, "armchair", (px + fx) / 2, hz - T / 2 - 0.5, Math.PI);
            Furn(f, @out, "table", fx - 1.15, -hz + T / 2 + 0.45, 0);
            Furn(f, @out, "chair", fx - 1.15, -hz + T / 2 + 1.1, Math.PI);
            // Kitchen: fridge in the corner, the counter along the back wall, a small table in the middle.
            var kx = inner.x0 + 0.35;
            Furn(f, @out, "fridge", kx + 0.05, -hz + T / 2 + 0.45, Math.PI / 2);
            Furn(f, @out, "counter", kx, -hz + 2.2, Math.PI / 2);
            if (px - inner.x0 > 3.2)
            {
                var tx = (px + inner.x0) / 2 + 0.5;
                var tz = (kz - hz) / 2 + 0.3;
                Furn(f, @out, "table", tx, tz, Math.PI / 2);
                Furn(f, @out, "chair", tx + 0.6, tz, -Math.PI / 2);
            }
            // Bedroom: bed against the back wall, a dresser.
            Furn(f, @out, "bed", inner.x0 + 1.1, Math.Min(inner.z1 - 0.9, kz + 1.6), Math.PI / 2);
            if (inner.z1 - kz > 3) Furn(f, @out, "dresser", px - 0.9, inner.z1 - 0.3, Math.PI);
        }

        /// <summary>
        /// The level with every solid building opened up. Returns it unchanged when it has nothing to open.
        /// Solids and colliders that were a house's footprint are taken out (its walls stand in for them).
        /// </summary>
        public static Level OpenUp(Level input)
        {
            var houses = input.props.FindAll(
                p => p.kind == "house"
                && Js.FromTable<HouseParams>(p.@params)?.inside != true
            );
            var buildings = input.buildings ?? new List<Building>();
            if (houses.Count == 0 && !buildings.Exists(b => b.hollow != true)) return input;
            uid = 0;
            Func<double> rand = SharedDecor.SeededRng($"{input.id}:open");
            var @out = new Out {
                walls = new List<Wall>(),
                floors = new List<Floor>(),
                rooms = new List<Room>(),
                furniture = new List<Furn>(),
                doors = new List<Door>(),
            };
            var newBuildings = buildings.ConvertAll(b => OpenBuilding(b, @out, rand));
            var footprints = new List<IAabb>();
            var props = input.props.ConvertAll(
                p =>
                {
                    if (p.kind != "house" || Js.FromTable<HouseParams>(p.@params)?.inside == true) return p;
                    OpenHouse(p, @out, rand);
                    footprints.Add(HouseFootprint(p));
                    return new Prop(p) { @params = new Table<object>(p.@params) { ["open"] = true } };
                }
            );
            bool Same(IAabb a, IAabb b) =>
                Math.Abs(a.minX - b.minX) < 0.05
                && Math.Abs(a.maxX - b.maxX) < 0.05
                && Math.Abs(a.minZ - b.minZ) < 0.05
                && Math.Abs(a.maxZ - b.maxZ) < 0.05;
            var solids = input.solids.FindAll(s => !footprints.Exists(fp => Same(s, fp)));
            var colliders = input.colliders.FindAll(
                c =>
                {
                    if (c.tag != "house") return true;
                    var bx = new Aabb {
                        minX = c.center.x - c.half.x,
                        maxX = c.center.x + c.half.x,
                        minZ = c.center.z - c.half.z,
                        maxZ = c.center.z + c.half.z,
                    };
                    return !footprints.Exists(fp => Same(bx, fp));
                }
            );
            var inside = input.interior ?? new Interior {
                height = 3.2,
                ceiling = true,
                walls = new List<Wall>(),
                floors = new List<Floor>(),
                rooms = new List<Room>(),
                furniture = new List<Furn>(),
            };
            return new Level(input) {
                solids = solids,
                colliders = colliders,
                props = props,
                buildings = newBuildings,
                doors = new List<Door>(input.doors ?? new List<Door>()) { Js.Spread(@out.doors) },
                interior = new Interior(inside) {
                    walls = new List<Wall>(inside.walls) { Js.Spread(@out.walls) },
                    floors = new List<Floor>(inside.floors) { Js.Spread(@out.floors) },
                    rooms = new List<Room>(inside.rooms) { Js.Spread(@out.rooms) },
                    furniture = new List<Furn>(inside.furniture) { Js.Spread(@out.furniture) },
                },
            };
        }

        /// <summary>A house's footprint on the map (houses turn in quarter turns, so it stays a box).</summary>
        public static IAabb HouseFootprint(Prop p)
        {
            var prm = Js.FromTable<HouseParams>(p.@params ?? new Table<object>());
            var f = new Frame(p.pos.x, p.pos.z, p.rotY ?? 0);
            var w = prm.w ?? 8;
            var d = prm.d ?? 8;
            return f.Box(-w / 2, w / 2, -d / 2, d / 2);
        }

        /// <summary>Every opened building's footprint: what stays off-limits to street dressing (bins, hedges).</summary>
        public static List<IAabb> OpenedFootprints(Level level)
        {
            return new List<IAabb>((level.buildings ?? new List<Building>()).FindAll(
                b => b.shell == true
            ).ConvertAll(b => b.area)) {
                Js.Spread(level.props.FindAll(
                    p => p.kind == "house"
                    && Js.FromTable<HouseParams>(p.@params)?.open == true
                ).ConvertAll(HouseFootprint)),
            };
        }
    }
}
