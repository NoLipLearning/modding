// From packages/shared/src/level.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public partial class XZ
    {
        public double x;
        public double z;
    }

    public sealed partial class Light
    {
        public string id;
        public string kind;
        public object color;
        public double intensity;
        public double range;
        public Vec3 pos;
        public Vec3 target;
        public double? angle;
        public double? penumbra;
        public bool? shadow;
        public string strobe;
        public double? peak;
        /// <summary>Street and shop lights: off by day, dimmer at dusk.</summary>
        public bool? nightOnly;
        /// <summary>Blinks once every 1.6 s (a mast light).</summary>
        public bool? blink;
    }

    public sealed partial class Prop
    {
        /// <summary>
        /// `model` places a glTF from the city kit by name: `params.model` (see client `render/assets.ts`).
        /// `block` is a plain greybox box, `params` { w, h, d, color, glow? }, standing on `pos`.
        /// `set` is a piece of one call's scene (`params.model`: see client `render/setKit.ts`), put there by its `stage`.
        /// `decor` is street/yard dressing from `decorateLevel` (`params.type`: bin, pole, sign, hedge, ...).
        /// </summary>
        public string kind;
        public Vec3 pos;
        public string id;
        public double? rotY;
        public double? scale;
        public Table<object> @params;
    }

    public sealed partial class SiteExtras
    {
        public Level @base;
        public List<Prop> props;
        public List<Light> lights;
    }

    public static class SharedLevel
    {
        /// <summary>
        /// Reads a level file of any known version and returns it at the current version.
        /// Throws with the zod message if the file is invalid.
        /// </summary>
        public static Level LoadLevel(object raw)
        {
            var obj = new Table<object>((Table<object>)raw);
            // Version 0 (no `version` field) has the same shape; it just gains the tag.
            if (obj["version"] == null) obj["version"] = SharedSchemas.LEVEL_VERSION;
            return Schemas.Parse<Level>(Schemas.LevelSchema, obj);
        }

        internal static double Round(double v)
        {
            var r = Js.Round(v * 1000000) / 1000000;
            return Js.IsNegativeZero(r) ? 0 : r;
        }

        /// <summary>
        /// Writes a level the way every tool should: validated, keys in schema order, numbers rounded
        /// to 6 decimals, one-space indent. Saving a loaded file gives the same text back, so an editor
        /// can round-trip files without noisy diffs.
        /// </summary>
        public static string SaveLevel(Level level)
        {
            var clean = Schemas.Parse<Level>(
                Schemas.LevelSchema,
                new Table<object>(Js.ToTable<object>(level)) { ["version"] = SharedSchemas.LEVEL_VERSION }
            );
            return $"{Json.Write(clean, 1, (_k, v) => v is double ? (object)Round((double)v) : v)}\n";
        }

        /// <summary>The ground material at (x, z), for footstep sounds.</summary>
        public static string SurfaceAt(Level level, double x, double z)
        {
            foreach (var f in level.interior?.floors ?? new List<Floor>())
            {
                var a = f.area;
                if (x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ) return f.kind;
            }
            foreach (var s in level.surfaces ?? new List<LevelSurfaces>())
            {
                var a = s.area;
                if (x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ) return s.kind;
            }
            return "grass";
        }

        internal static T MoveV<T>(T p, XZ d) where T : XZ =>
            Js.Make(Js.Copy(p), o1 =>
            {
                o1.x = p.x + d.x;
                o1.z = p.z + d.z;
            });

        internal static T MoveA<T>(T a, XZ d) where T : IAabb =>
            Js.Make(Js.Copy(a), o1 =>
            {
                o1.minX = a.minX + d.x;
                o1.maxX = a.maxX + d.x;
                o1.minZ = a.minZ + d.z;
                o1.maxZ = a.maxZ + d.z;
            });

        internal static Box MoveBox(Box b, XZ d) => new Box(b) { center = MoveV(b.center, d) };

        internal static Light MoveLight(Light l, string id, XZ d) =>
            Js.Make(new Light(l) { id = id, pos = MoveV(l.pos, d) }, o1 =>
            {
                if (l.target != null) {
                    o1.target = MoveV(l.target, d);
                }
            });

        internal static Prop MoveProp(Prop p, XZ d) => new Prop(p) { pos = MoveV(p.pos, d) };

        /// <summary>Points that only frame the menu shot of a level; they mean nothing once it is placed elsewhere.</summary>
        internal static readonly JsSet<string> MENU_POINTS = new JsSet<string>(new List<string> {
            "menuCam",
            "menuLook",
        });

        /// <summary>
        /// Expands a level's `place` list: each placed level's walls, floors, rooms, furniture, doors,
        /// collision, props and surfaces are copied in, moved by `at`. Its sites become sites of this
        /// level (named by the placement's `id`, or `id:site` when it has several), carrying the placed
        /// level's points and lamps, and its rooms only count for clearing during a call at that site.
        /// Door ids get the placement's id in front so they stay unique. Placed levels may place others.
        /// </summary>
        public static Level PlaceBuildings(Level level, Table<Level> levels, double depth = 0)
        {
            if (!Js.Truthy(level.place?.Count)) return level;
            if (depth > 4) throw new Exception($"level {level.id} places buildings more than 4 deep (a loop?)");
            var @out = new Level(level) {
                solids = new List<IAabb>(level.solids),
                colliders = new List<Box>(level.colliders),
                props = new List<Prop>(level.props),
                doors = new List<Door>(level.doors ?? new List<Door>()),
                sites = new List<Site>(level.sites ?? new List<Site>()),
                surfaces = new List<LevelSurfaces>(level.surfaces ?? new List<LevelSurfaces>()),
            };
            @out.place = null;
            foreach (var pl in level.place.Each())
            {
                var raw = levels[pl.level];
                if (raw == null) throw new Exception($"level {level.id} places \"{pl.level}\", which doesn't exist");
                var src = PlaceBuildings(raw, levels, depth + 1);
                var d = pl.at;
                var srcSites = src.sites ?? new List<Site>();
                var siteIds = srcSites.ConvertAll(s => srcSites.Count == 1 ? pl.id : $"{pl.id}:{s.id}");
                foreach (var id in siteIds)
                    if (@out.sites.Exists(s => s.id == id))
                        throw new Exception($"level {level.id} has two sites \"{id}\"");
                if (src.interior != null)
                {
                    var inside = src.interior;
                    var mine = @out.interior ?? new Interior {
                        height = inside.height,
                        ceiling = inside.ceiling,
                        walls = new List<Wall>(),
                        floors = new List<Floor>(),
                        rooms = new List<Room>(),
                        furniture = new List<Furn>(),
                    };
                    @out.interior = new Interior(mine) {
                        ceiling = mine.ceiling
                        || inside.ceiling,
                        walls = new List<Wall>(mine.walls) {
                            Js.Spread(inside.walls.ConvertAll(
                                w => new Wall(w) {
                                    from = MoveV(w.from, d),
                                    to = MoveV(w.to, d),
                                    height = w.height ?? inside.height,
                                }
                            )),
                        },
                        floors = new List<Floor>(mine.floors) {
                            Js.Spread(inside.floors.ConvertAll(f => new Floor(f) { area = MoveA(f.area, d) })),
                        },
                        rooms = new List<Room>(mine.rooms) {
                            Js.Spread(inside.rooms.ConvertAll(
                                r => Js.Make(new Room(r) { areas = r.areas.ConvertAll(a => MoveA(a, d)) }, o1 =>
                                {
                                    if (Js.Truthy(siteIds.At(0))) {
                                        o1.site = r.site ?? siteIds[0];
                                    }
                                })
                            )),
                        },
                        furniture = new List<Furn>(mine.furniture) {
                            Js.Spread(inside.furniture.ConvertAll(f => new Furn(f) { pos = MoveV(f.pos, d) })),
                        },
                    };
                }
                @out.solids.AddAll(src.solids.ConvertAll(a => MoveA(a, d)));
                @out.colliders.AddAll(src.colliders.ConvertAll(b => MoveBox(b, d)));
                @out.props.AddAll(src.props.ConvertAll(p => MoveProp(p, d)));
                @out.doors.AddAll((src.doors ?? new List<Door>()).ConvertAll(
                    dr => new Door(dr) { id = $"{pl.id}:{dr.id}", hinge = MoveV(dr.hinge, d) }
                ));
                if (src.residents != null)
                {
                    @out.residents = new List<LevelResidents>(@out.residents ?? new List<LevelResidents>()) {
                        Js.Spread(src.residents.ConvertAll(
                            r => Js.Make(new LevelResidents(r) { at = MoveV(r.at, d) }, o2 =>
                            {
                                if (r.stand != null) {
                                    o2.stand = MoveV(r.stand, d);
                                }
                            })
                        )),
                    };
                }
                @out.surfaces.InsertRange(0, new List<LevelSurfaces> { Js.Spread((src.surfaces ?? new List<LevelSurfaces>()).ConvertAll(
                    s => new LevelSurfaces(s) { area = MoveA(s.area, d) }
                )) });
                var points = new Table<Vec3>();
                foreach (var (k, p) in src.points.Entries()) if (!MENU_POINTS.Has(k)) points[k] = MoveV(p, d);
                var lamps = (src.lights ?? new List<Light>()).ConvertAll(l => MoveLight(l, $"{pl.id}:{l.id}", d));
                srcSites.ForAll(
                    (s, i) =>
                    {
                        var a = s.adds ?? new SiteAdds();
                        @out.sites.Add(
                            new Site {
                                id = siteIds[(int)i],
                                address = Js.Truthy(pl.address ?? s.address) ? pl.address ?? s.address : null,
                                kinds = pl.kinds ?? s.kinds,
                                district = Js.Truthy(pl.district ?? s.district) ? pl.district ?? s.district : null,
                                points = Js.Make(new Table<Vec3>(points), o3 =>
                                {
                                    o3.Merge(new Table<Vec3>((s.points ?? new Table<Vec3>()).Entries().ConvertAll(
                                        pair => (pair.Item1, MoveV(pair.Item2, d))
                                    )));
                                }),
                                adds = new SiteAdds {
                                    props = (a.props ?? new List<Prop>()).ConvertAll(p => MoveProp(p, d)),
                                    solids = (a.solids ?? new List<IAabb>()).ConvertAll(x => MoveA(x, d)),
                                    colliders = (a.colliders ?? new List<Box>()).ConvertAll(b => MoveBox(b, d)),
                                    lights = new List<Light> {
                                        Js.Spread(i == 0 ? lamps : new List<Light>()),
                                        Js.Spread((a.lights ?? new List<Light>()).ConvertAll(
                                            l => MoveLight(l, $"{pl.id}:{l.id}", d)
                                        )),
                                    },
                                },
                            }
                        );
                    }
                );
            }
            return @out;
        }

        internal static readonly WeakMap<object, Level> siteCache = new WeakMap<object, Level>();

        internal static readonly WeakMap<object, List<Room>> unfiltered = new WeakMap<object, List<Room>>();

        /// <summary>
        /// Every room in the level's buildings, including those `siteLevel` left out because they belong
        /// to another site. For looks only (dressing rooms the officer can walk into on any call).
        /// </summary>
        public static List<Room> EveryRoom(Level level)
        {
            if (level.interior == null) return new List<Room>();
            return unfiltered.Get(level.interior) ?? level.interior.rooms;
        }

        /// <summary>
        /// The level as a call at `site` sees it: the site's own props, collision and lamps added, and
        /// only the rooms that belong to no site or to this one. With no site, the shared level alone.
        /// The result is cached, so it can be compared by identity and its geometry is built once.
        /// </summary>
        public static Level SiteLevel(Level level, Site site)
        {
            var tagged = level.interior?.rooms.Exists(r => r.site != null) ?? false;
            var a = site?.adds;
            if (!tagged && a == null) return level;
            object key = (ILevelOrSite)site ?? level;
            var hit = siteCache.Get(key);
            if (hit != null) return hit;
            var @out = Js.Make(new Level(level) {
                props = new List<Prop>(level.props) { Js.Spread(a?.props ?? new List<Prop>()) },
                solids = new List<IAabb>(level.solids) { Js.Spread(a?.solids ?? new List<IAabb>()) },
                colliders = new List<Box>(level.colliders) { Js.Spread(a?.colliders ?? new List<Box>()) },
                lights = new List<Light>(level.lights ?? new List<Light>()) {
                    Js.Spread(a?.lights ?? new List<Light>()),
                },
            }, o1 =>
            {
                if (level.interior != null) {
                    o1.interior = new Interior(level.interior) {
                        rooms = level.interior.rooms.FindAll(r => r.site == null || r.site == site?.id),
                    };
                }
            });
            if (@out.interior != null && level.interior != null) unfiltered.Set(@out.interior, level.interior.rooms);
            siteCache.Set(key, @out);
            // The town itself is drawn exactly as on patrol: which rooms count on a call is for the rules only (`everyRoom`).
            if (site != null)
                siteExtras.Set(
                    @out,
                    new SiteExtras {
                        @base = SiteLevel(level, null),
                        props = a?.props ?? new List<Prop>(),
                        lights = a?.lights ?? new List<Light>(),
                    }
                );
            return @out;
        }

        internal static readonly WeakMap<Level, SiteExtras> siteExtras = new WeakMap<Level, SiteExtras>();

        /// <summary>
        /// For a level made by `siteLevel` for a call: the patrol map it was made from and the few things the
        /// site adds. The screen uses it to keep the town it has already built and add only the call's cars
        /// and lamps, instead of rebuilding everything (which froze the game for a moment on arrival). Null for any other level.
        /// </summary>
        public static SiteExtras SiteExtrasOf(Level level) => siteExtras.Get(level);

        /// <summary>The plate a car in traffic wears; its body type and seats are picked from it.</summary>
        public static string TrafficPlate(double? color = null) => $"KX-{Js.Str((color ?? 0) % 9000 + 1000)}";

        /// <summary>
        /// A staged site whose stopped car is the one that was really driving: its own paint and body, not
        /// the template's. It keeps the template's plate, which is the one dispatch reads out.
        /// </summary>
        public static Site WithStoppedCar(Site site, double? color = null)
        {
            if (color == null || site.adds?.props == null) return site;
            var props = site.adds.props.ConvertAll(
                p =>
                {
                    if (p.kind != "car" || p.id != "sedan") return p;
                    var part1 = p.@params ?? new Table<object>();
                    var @params = part1.Without("type");
                    return new Prop(p) {
                        @params = new Table<object>(@params) { ["color"] = color, ["was"] = TrafficPlate(color) },
                    };
                }
            );
            return new Site(site) { adds = new SiteAdds(site.adds) { props = props } };
        }

        /// <summary>
        /// A copy of a site's scene moved and turned so its `anchor` point (say the stopped car) lands on
        /// `at`, facing `yaw` (0 faces +z, the way the template is laid out). Used to stage a traffic stop
        /// wherever a car pulls over. Collision boxes are turned to the nearest quarter turn.
        /// </summary>
        public static Site MoveSite(Site template, string anchor, XZ at, double yaw, string id)
        {
            var a = template.points?[anchor];
            if (a == null) throw new Exception($"site {template.id} has no point \"{anchor}\"");
            var s = V8.Sin(yaw);
            var c = V8.Cos(yaw);
            T Tp<T>(T p) where T : XZ
            {
                var lx = p.x - a.x;
                var lz = p.z - a.z;
                return Js.Make(Js.Copy(p), o1 =>
                {
                    o1.x = at.x + lx * c + lz * s;
                    o1.z = at.z - lx * s + lz * c;
                });
            }
            var quarter = (Js.Round(yaw / (Math.PI / 2)) % 4 + 4) % 4;
            IAabb TurnBox(IAabb b)
            {
                var center = Tp(new XZ { x = (b.minX + b.maxX) / 2, z = (b.minZ + b.maxZ) / 2 });
                var part2 = Js.Truthy(quarter % 2)
                    ? new List<object> { (b.maxZ - b.minZ) / 2, (b.maxX - b.minX) / 2 }
                    : new List<object> { (b.maxX - b.minX) / 2, (b.maxZ - b.minZ) / 2 };
                var hx = part2[0];
                var hz = part2[1];
                return (IAabb)new Aabb {
                    minX = center.x - (double)hx,
                    maxX = center.x + (double)hx,
                    minZ = center.z - (double)hz,
                    maxZ = center.z + (double)hz,
                };
            }
            var ad = template.adds ?? new SiteAdds();
            return new Site {
                id = id,
                kinds = template.kinds,
                yaw = yaw,
                points = new Table<Vec3>((template.points ?? new Table<Vec3>()).Entries().ConvertAll(
                    pair => (pair.Item1, Tp(pair.Item2))
                )),
                adds = new SiteAdds {
                    props = (ad.props ?? new List<Prop>()).ConvertAll(
                        p => new Prop(p) { pos = Tp(p.pos), rotY = (p.rotY ?? 0) + yaw }
                    ),
                    solids = (ad.solids ?? new List<IAabb>()).ConvertAll(TurnBox),
                    colliders = (ad.colliders ?? new List<Box>()).ConvertAll(
                        b =>
                        {
                            var box = TurnBox(
                                new Aabb {
                                    minX = b.center.x - b.half.x,
                                    maxX = b.center.x + b.half.x,
                                    minZ = b.center.z - b.half.z,
                                    maxZ = b.center.z + b.half.z,
                                }
                            );
                            return new Box(b) {
                                center = new Vec3(b.center) {
                                    x = (box.minX + box.maxX) / 2,
                                    z = (box.minZ + box.maxZ) / 2,
                                },
                                half = new Vec3(b.half) { x = (box.maxX - box.minX) / 2, z = (box.maxZ - box.minZ) / 2 },
                            };
                        }
                    ),
                    lights = (ad.lights ?? new List<Light>()).ConvertAll(
                        l => Js.Make(new Light(l) { pos = Tp(l.pos) }, o3 =>
                        {
                            if (l.target != null) {
                                o3.target = Tp(l.target);
                            }
                        })
                    ),
                },
            };
        }
    }
}
