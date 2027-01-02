using System;
using System.Collections.Generic;
using System.Globalization;
using PaidLeave.Sim;
using PaidLeave.Three;
using Light = PaidLeave.Three.Light;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.DayLook;
using static PaidLeave.Town.EdgeKit;
using static PaidLeave.Town.GroundKit;
using static PaidLeave.Town.InteriorViews;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.JailKit;
using static PaidLeave.Town.MarketKit;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.ParkKit;
using static PaidLeave.Town.RaccoonPlace;
using static PaidLeave.Town.SetKit;
using static PaidLeave.Town.ShopKit;
using static PaidLeave.Town.SignKit;
using static PaidLeave.Town.Sky;
using static PaidLeave.Town.SpareLampss;
using static PaidLeave.Town.StreetKit;
using static PaidLeave.Town.StreetProps;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.Terrain;
using static PaidLeave.Town.TimeOfDay;
using static PaidLeave.Town.WorldDetails;
using static PaidLeave.Town.WorldLongGuns;
using static PaidLeave.Town.WorldTex;

namespace PaidLeave.Town
{
    /// Only these things (a call's own cars and lamps), put into a level that already stands.
    public sealed class Additions
    {
        public List<Prop> props;
        public List<Sim.Light> lights;
        public Group parent;
        public SpareLamps lamps;
    }

    /// The visible world, built from the level file: sky, ground, streets, buildings, rooms, lamps and doors.
    /// Light intensities are physical units (three r155+), tuned so the scene matches the prototype's look after auto-exposure.
    public sealed class LevelView
    {
        /// How often (ms) an indoor lamp redraws its shadow while the camera is near it.
        public const double LAMP_SHADOW_MS = 125;
        /// How much brighter the asphalt is by day (dusk gets part of it).
        const double DAY_ROAD = 3.5;

        /// The original night look, for levels that don't set `env`.
        static readonly LevelEnv DEFAULT_ENV = new LevelEnv
        {
            background = (double)0x020307,
            fog = new LevelEnvFog { color = (double)0x05070c, density = 0.028 },
            hemi = new LevelEnvHemi { sky = (double)0x1c2638, ground = (double)0x060606, intensity = 1.1 },
            moon = new LevelEnvMoon { color = (double)0x6c7fa8, intensity = 0.38, pos = new Vec3 { x = -30, y = 40, z = -20 } },
        };

        public readonly Scene scene;
        /// Everything this level added to the scene.
        public readonly Group root = new Group();
        /// A dropped pistol and a dropped knife (the rules drop `y = 0.02`), and each long gun a suspect can drop.
        public readonly Group groundGun, groundKnife;
        public readonly Table<Group> groundBig;
        /// One hinge group per `level.doors` entry; rotation.y = rotY + swing angle.
        public readonly List<Group> doors = new List<Group>();
        /// Dark lamps kept for the calls on this map; null for a call's own additions.
        public readonly SpareLamps lamps;
        /// The suspect's car door, when the level has a sedan.
        public Group sedanDoor => sedan?.door;
        /// The size last passed to `SetShadowMapSize`.
        public double shadowMapSize { get; private set; } = 1024;

        readonly Level level;
        readonly Additions only;
        readonly double maxAniso;
        readonly string time = RenderTime();
        /// Streetlights, signs and windows: off by day, on at dusk and night.
        readonly bool day;
        readonly bool sunUp;
        readonly LevelEnv env;
        readonly DirectionalLight moon;
        readonly Vector3 sunDir;
        /// One batch for every set-piece kit, so pieces that share a material draw in one call.
        readonly Batch props = new Batch();
        readonly Scatter scatter = new Scatter();
        /// What moves or flickers by itself, by the time in seconds.
        readonly List<Action<double>> updates = new List<Action<double>>();
        readonly ParkView park;
        readonly Mesh flat;

        sealed class Failing { public PointLight light; public MeshToonMaterial head; public double peak, seed; }
        sealed class Strobe { public Light light; public bool red; public double peak; }
        sealed class Blinker { public Light light; public double peak; }
        sealed class CallPiece { public string id; public SetView view; public bool hidden; }
        /// Streetlamps on their way out: they stutter and drop out now and then.
        readonly List<Failing> failing = new List<Failing>();
        readonly List<Strobe> strobes = new List<Strobe>();
        readonly List<Blinker> blinkers = new List<Blinker>();
        readonly List<CallPiece> pieces = new List<CallPiece>();
        readonly List<Light> shadowLights = new List<Light>(), borrowed = new List<Light>();
        readonly Dictionary<Light, double> lastDrawn = new Dictionary<Light, double>();
        /// Things lying in the stopped car.
        readonly List<Group> riders = new List<Group>();
        readonly List<Object3D> streetProps = new List<Object3D>();
        readonly Dictionary<string, CarView> parked = new Dictionary<string, CarView>();
        CarView patrol, sedan;
        /// Whether the stopped car is one of the moving ones here: its windows then come with its place.
        bool driven;
        /// The call has a barrier that moves: the town's own is hidden near it.
        bool movingArm, armHidden;

        static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);
        static double Hash2(double a, double b)
        {
            var v = V8.Sin(a * 127.1 + b * 311.7) * 43758.5453;
            return v - Math.Floor(v);
        }
        /// How the rules name a car that is parked there.
        public static string ParkedKey(Vector3 p) => $"at:{Js.Fixed(p.x, 1)},{Js.Fixed(p.z, 1)}";

        public LevelView(Level level, double maxAniso, Scene scene, NightLook look = null, Additions only = null)
        {
            (this.level, this.maxAniso, this.scene, this.only) = (level, maxAniso, scene, only);
            SetWorldAniso(maxAniso);
            SetTerrain(level);
            // A shift set at day or dusk swaps in the town's daytime sky and light; otherwise the level's own
            // (night for the town, the story calls' own skies, where a strong "moon" is the sun).
            env = time != null && time != "night" ? SharedTimeOfDay.TOWN_ENVS[time] : level.env ?? DEFAULT_ENV;
            sunUp = time != null ? time != "night" : env.moon.intensity >= 1.5;
            day = time != null ? time == "day" : env.moon.intensity >= 1.5;
            // A shift modifier can change the night's colours (never a daytime sky's).
            var tint = sunUp ? null : look;
            sunDir = V(env.moon.pos.x, env.moon.pos.y, env.moon.pos.z).Normalize();
            moon = new DirectionalLight(tint != null ? new Color(tint.moon) : Js.Paint(env.moon.color), env.moon.intensity * (tint?.moonGain ?? 1));
            moon.position.Set(env.moon.pos.x, env.moon.pos.y, env.moon.pos.z);

            // Everything the level adds lives under one group, so switching levels removes it in one go.
            root.name = $"level:{level.id}";
            (only?.parent ?? (Object3D)scene).Add(root);
            if (only == null)
            {
                BuildSkyAndLight(tint);
                if ((level.ground ?? "route") == "route") BuildRoute();
                else
                {
                    BuildLot();
                    BuildStreets();
                    updates.Add(BuildEdges(level, root, props).update);
                    updates.Add(BuildShops(level, root, props).update);
                    BuildMarket(level, props);
                    park = BuildPark(level, root, props);
                    updates.Add(park.update);
                }
                updates.Add(BuildInterior(level, root, maxAniso)?.update);
            }
            foreach (var p in only?.props ?? level.props) Place(p);
            scatter.Flush(root);
            if (only == null) updates.Add(BuildWorldDetail(level, root, maxAniso, props).update);
            if (level.interior != null) props.FlushTown(root, true, BUILT_UP, Hung.OnWalls(level));
            else props.Flush(root, true);
            if (only == null) lamps = CreateSpareLamps(level, root);
            foreach (var l in only?.lights ?? level.lights ?? new List<Sim.Light>()) AddLight(l);

            groundGun = Dropped("pistol");
            groundKnife = Dropped("knife");
            groundBig = new Table<Group> { ["shotgun"] = Dropped("shotgun"), ["rifle"] = Dropped("rifle"), ["lmg"] = Dropped("lmg") };
            var own = patrol?.lightMats;
            DimLit(root, LitLevel(), new JsSet<Material>(own != null ? new List<Material> { own.red, own.blue } : new List<Material>()));
            // No shadow map (Low): flat shapes on the ground away from the sun instead.
            flat = sunUp && only == null ? FlatShadows(level, env.moon.pos.At()) : null;
            if (flat != null)
            {
                flat.visible = false;
                root.Add(flat);
            }
            if (only == null)
                foreach (var d in level.doors ?? new List<Door>()) AddDoor(d);
            // The street props' files take a moment in the browser, so they come last, and as bright by day as at night.
            if (streetProps.Count > 0) GlueProps(streetProps, root);
        }

        void BuildSkyAndLight(NightLook tint)
        {
            scene.background = tint != null ? new Color(tint.background) : Js.Paint(env.background);
            var fog = Js.Paint(env.fog.color);
            if (tint != null) fog.Lerp(new Color(tint.fog), tint.fogMix);
            // A night level (or a shift's day or dusk) gets the sky dome, and its haze is the sky's horizon colour.
            var colors = time == "day" ? DAY_SKY : time == "dusk" ? DUSK_SKY : sunUp ? null : SkyFor(tint);
            var dome = colors != null ? BuildSky(colors, env.moon.pos.At()) : null;
            if (dome != null)
            {
                fog.Copy(dome.fog);
                scene.background = dome.fog.Clone();
                root.Add(dome.mesh);
            }
            scene.fog = new FogExp2(new Color(fog.GetHex()), env.fog.density * (sunUp ? 1 : STYLE_LIGHT.fogDensity) * (tint?.fogGain ?? 1));

            // The chunky style reads a brighter purple-blue night than the levels were authored for.
            var sky = Js.Paint(env.hemi.sky);
            if (!sunUp) sky.Lerp(new Color(STYLE_LIGHT.hemiSky), STYLE_LIGHT.hemiSkyMix);
            if (tint != null) sky.Lerp(new Color(tint.sky), tint.skyMix);
            root.Add(new HemisphereLight(sky, Js.Paint(env.hemi.ground), env.hemi.intensity * (sunUp ? 1 : STYLE_LIGHT.hemiIntensity) * (tint?.hemiGain ?? 1)));
            root.Add(moon);
            if (!sunUp) return;

            // The sun casts shadows (long ones at dusk). A shift's sun follows the camera with a tighter box; a story call's
            // covers its whole scene.
            moon.castShadow = true;
            var cam = moon.shadow.camera;
            var reach = time != null ? 50 : 70;
            cam.left = cam.bottom = -reach;
            cam.right = cam.top = reach;
            cam.near = 1;
            cam.far = 260;
            moon.shadow.mapSize.Set(2048, 2048);
            // Less than this brings the shadow a little nearer to the feet, and dotted stripes on every sunlit wall.
            moon.shadow.bias = -0.0006;
            // (Walls the sun only grazes, like the side of an ambulance, still got ragged light patches without this.)
            moon.shadow.normalBias = 0.06;
            root.Add(moon.target);
        }

        /// Lays a sheet of the level's own ground flat; it is drawn before the layers on it and everything else.
        void Lay(BufferGeometry shape, Material paint, Vector3 at)
        {
            var sheet = MakeMesh(shape, paint, at, root, false);
            sheet.rotation.x = -Math.PI / 2;
            sheet.renderOrder = GROUND_ORDER;
        }

        /// The grass under everything, drawn a touch further off than it is: it lies only a centimetre below the
        /// road, and on squares this big the depth is not worked out finely enough to keep that apart, so the road
        /// came out green in blocks.
        static MeshToonMaterial Under(Texture map, double color) =>
            ToonUnique(new ToonOpts { map = map, color = color, polygonOffset = true, polygonOffsetFactor = 2, polygonOffsetUnits = 4 });

        /// Painted lines are textured strips: mip-mapping fades them with distance instead of aliasing.
        Mesh Line(bool dash, double hex, double length, Vector3 at)
        {
            var strip = MakeMesh(new PlaneGeometry(0.5, length), ToonUnique(new ToonOpts
            {
                map = LineRun(dash, length), color = hex, transparent = true, depthWrite = false,
                polygonOffset = true, polygonOffsetFactor = -2, polygonOffsetUnits = -2,
            }), at, root, false);
            strip.rotation.x = -Math.PI / 2;
            return strip;
        }

        /// The original roadside scene.
        void BuildRoute()
        {
            var grass = NoiseTex(28, 36, 22, 26, 256, 0, maxAniso);
            grass.repeat.Set(60, 60);
            Lay(new PlaneGeometry(320, 320), Under(grass, 0x9aa08f), V(0, -0.01, 30));
            var road = NoiseTex(44, 44, 46, 34, 512, 40, maxAniso);
            road.repeat.Set(2, 50);
            Lay(new PlaneGeometry(8.4, 260), ToonUnique(new ToonOpts { map = road, color = 0xb8b8b8 }), V(0, 0, 30));
            var stones = NoiseTex(58, 54, 48, 60, 256, 0, maxAniso);
            stones.repeat.Set(2, 80);
            var gravel = ToonUnique(new ToonOpts { map = stones, color = 0x9a958c });
            foreach (var side in new[] { -1, 1 }) Lay(new PlaneGeometry(2.6, 260), gravel, V(side * 5.5, 0.002, 30));
            Line(true, 0xc9a12a, 255, V(0, 0.006, 32.5));
            foreach (var x in new[] { -4.05, 4.05 }) Line(false, 0xcfd2d6, 260, V(x, 0.006, 30));
        }

        /// A plain dark lot around a building, sized to the level, with its hills.
        void BuildLot()
        {
            var b = level.bounds;
            var size = Math.Max(200, Math.Max(b.maxX - b.minX + 60, b.maxZ - b.minZ + 60));
            var lot = NoiseTex(40, 42, 36, 18, 256, 8, maxAniso);
            lot.repeat.Set(size / 5, size / 5);
            double midX = (b.minX + b.maxX) / 2, midZ = (b.minZ + b.maxZ) / 2;
            // Hill country is all leaf litter lying on this: lower and in smaller squares there, or it shows
            // through the leaves in big dark patches.
            var (y, squares) = level.terrain != null ? (-0.05, 40) : (-0.01 - (level.roof?.drop ?? 0), 1);
            Lay(DryGround(level, size, squares), Under(lot, 0x6f9a68), V(midX, y, midZ));
            var hill = HillGeometry(level);
            if (hill != null) MakeMesh(hill, ToonUnique(new ToonOpts { color = 0xffffff, raw = true, vertexColors = true }), V(0, 0, 0), root, false);
            if (!(level.hills?.Count > 0)) return;

            var grass = ToonUnique(new ToonOpts { map = lot, color = 0x6f9a68, vertexColors = true });
            // A mesh for each quarter of town, so the hills behind you are not drawn.
            foreach (var east in new[] { false, true })
                foreach (var south in new[] { false, true })
                {
                    var quarter = level.hills.Filter(h => h.x > midX == east && h.z > midZ == south);
                    var knolls = KnollGeometry(level, new TerrainLot { x = midX, z = midZ, size = size }, quarter);
                    if (knolls != null) MakeMesh(knolls, grass, V(0, 0, 0), root, false);
                }
            DressKnolls(level, props);
        }

        /// Roads, sidewalks and gravel from the level's `surfaces`. Roads get a dashed yellow centre line along their long side.
        void BuildStreets()
        {
            var road = NoiseTex(44, 44, 46, 34, 512, 40, maxAniso);
            // Slabs cover the sidewalks now; this picture is only here because it moves the dice every later one is thrown with.
            NoiseTex(70, 70, 68, 20, 256, 10, maxAniso);
            var gravel = NoiseTex(58, 54, 48, 60, 256, 0, maxAniso);
            foreach (var s in level.surfaces ?? new List<LevelSurfaces>())
            {
                if (s.kind != "road" && s.kind != "concrete" && s.kind != "gravel") continue;
                var a = s.area;
                double w = a.maxX - a.minX, d = a.maxZ - a.minZ, midX = (a.minX + a.maxX) / 2, midZ = (a.minZ + a.maxZ) / 2;
                var slabs = s.kind == "concrete";
                var map = (slabs ? SlabTex() : s.kind == "road" ? road : gravel).Clone();
                if (slabs) map.repeat.Set(w / 1.5, d / 1.5);
                else map.repeat.Set(Math.Max(1, w / 4), Math.Max(1, d / 4));
                // Asphalt is built for lamplight; in sunlight the same dark mix reads as black, so it greys up by day.
                var color = slabs ? new Color(0x96948e) : s.kind == "gravel" ? new Color(0x9a958c) : new Color(0xb8b8b8).MultiplyScalar(1 + (1 - LitLevel()) * DAY_ROAD);
                Lay(new PlaneGeometry(w, d), ToonUnique(new ToonOpts { map = map, color = color }), V(midX, slabs ? 0.008 : s.kind == "road" ? 0.004 : 0.006, midZ));
                // Back lanes (under 7 m) and unnamed joining pieces get no centre line.
                if (s.kind != "road" || string.IsNullOrEmpty(s.name) || Math.Min(w, d) < 7) continue;
                // One strip with a dash texture (mip-mapped, so it fades with distance rather than flickering).
                var strip = Line(true, 0xc9a12a, Math.Max(w, d) - 6, V(midX, 0.01, midZ));
                if (d < w) strip.rotation.z = Math.PI / 2;
            }
            BuildGround(level, root);
        }

        /// Everything the level file lists by hand.
        void Place(Prop p)
        {
            double x = p.pos.x, y = p.pos.y, z = p.pos.z;
            var prm = p.@params ?? new Table<object>();
            double Num(string k, double not = 0) => prm[k] == null ? not : Js.Number(prm[k]);
            bool Set(string k) => Js.Truthy(prm[k]);
            switch (p.kind)
            {
                case "streetlight": StreetLight(x, z, prm["dir"] != null && Num("dir") == -1 ? -1 : 1, prm["color"] is double c ? c : (double?)null, Set("dead"), Set("fake"), Set("flicker")); break;
                case "tree":
                    // `h` makes it a tall fir that many metres high; without it, a yard tree of size `s`.
                    if (prm["h"] is double h) Fir(props, x, z, h, Hash2(x, z) * 100, Set("low"));
                    else AddTree(props, x, z, Num("s"), Hash2(x, z), GroundY(x, z));
                    break;
                case "mailbox": AddMailbox(props, new BatchFrame { x = x, y = 0, z = z, ry = x < 0 ? Math.PI / 2 : -Math.PI / 2 }, 0x2a3a5a); break;
                case "trashcan": AddBin(props, new BatchFrame { x = x, y = 0, z = z, ry = x < 0 ? Math.PI / 2 : -Math.PI / 2 }, 0x1f4a32); break;
                case "fence": scatter.Fence(new BatchFrame { x = x, y = 0, z = 0, ry = 0 }, Num("from"), Num("to"), Hash2(x, 3) < 0.5 ? 0xe8e4d8 : 0xb8c8d8, props); break;
                case "prop":
                {
                    var name = Js.Str(prm["model"]);
                    // These come apart when they are hit: they are drawn with the mess (messView.ts).
                    if (name == "hydrant" || name == "fruit_stand") break;
                    var m = StreetModels.LoadStreetProp(name, maxAniso);
                    if (m == null) break;
                    m.position.Set(x, y, z);
                    m.rotation.y = p.rotY ?? 0;
                    if (Js.Truthy(p.scale)) m.scale.MultiplyScalar(p.scale.Value);
                    streetProps.Add(m);
                    break;
                }
                case "block": Block(p, prm); break;
                case "set":
                {
                    var model = Js.Str(prm["model"]);
                    var piece = BuildSet(model, prm);
                    if (piece == null) break;
                    piece.group.position.Set(x, y, z);
                    piece.group.rotation.y = p.rotY ?? 0;
                    root.Add(piece.group);
                    piece.group.scale.SetScalar(Num("scale", 1));
                    piece.group.visible = !Set("gone");
                    if (!string.IsNullOrEmpty(p.id)) pieces.Add(new CallPiece { id = p.id, view = piece, hidden = Set("gone") });
                    if (ROOMS.Has(model))
                    {
                        // The station's signs and lamps are pictures and glowing shapes of their own (other rooms: `BakeRoom`); the walls they are on can be taken away.
                        foreach (var o in piece.group.children)
                            if (model.StartsWith("station") && o is Mesh && string.IsNullOrEmpty(o.name) && new Box3().SetFromObject(o).min.y > y + 0.6) o.name = Hung.Name;
                        root.Add(RoomUpClose(piece.group));
                    }
                    if (Set("rides")) riders.Add(piece.group);
                    if (model == "crossingArm") movingArm = true;
                    break;
                }
                case "car":
                {
                    if (Loose.car == null) break;
                    var view = Loose.car(Js.Read<CarParams>(prm), root);
                    view.group.position.Set(x, y, z);
                    view.group.rotation.y = p.rotY ?? 0;
                    parked[ParkedKey(p.pos.At())] = view;
                    if (p.id == "patrol") patrol = view;
                    if (p.id == "sedan") sedan = view;
                    break;
                }
                // A `house` is built (walls, roof, windows, porch) by the world-detail pass; for `model` see StreetModels.
            }
        }

        static readonly MeshBasicMaterial fakePool = new MeshBasicMaterial
        {
            color = 0xffa860, transparent = true, opacity = 0.22, depthWrite = false, blending = Blending.Additive,
            polygonOffset = true, polygonOffsetFactor = -4, polygonOffsetUnits = -4,
        };
        MeshBasicMaterial pool;

        /// A streetlamp. Its arm points +x unless `dir` is -1; `color` tints it by district, `flicker` makes it stutter,
        /// `dead` leaves it dark.
        void StreetLight(double x, double z, int dir, double? color, bool dead, bool fake, bool flicker)
        {
            var pole = Std(0x3a3d42, 0.6, 0.5);
            props.Add(pole, new CylinderGeometry(0.09, 0.13, 7, 10), x, 3.5, z);
            props.Box(pole, 2.4, 0.1, 0.12, x + dir * 1.2, 6.9, z);
            var dark = day || dead;
            var head = ToonUnique(new ToonOpts { color = 0x221a10, emissive = color ?? 0xffd6a0, emissiveIntensity = dark ? 0 : 3.2 });
            MakeMesh(new BoxGeometry(0.6, 0.14, 0.3), head, V(x + dir * 2.3, 6.82, z), root, false);
            if (dark) return;
            if (fake)
            {
                // A back-street lamp: no real light (they cost), just a warm pool on the ground. Each level has its own paint
                // for it, because daylight turns it down for good (`DimLit`).
                var light = new Mesh(new CircleGeometry(5, 20), pool ??= (MeshBasicMaterial)fakePool.Clone());
                light.rotation.x = -Math.PI / 2;
                light.position.Set(x + dir * 2.3, 0.04, z);
                light.renderOrder = 2;
                root.Add(light);
                return;
            }
            var lamp = new PointLight(new Color(color ?? 0xffa860), 320, 30, 2);
            lamp.position.Set(x + dir * 2.3, 6.5, z);
            root.Add(lamp);
            if (flicker) failing.Add(new Failing { light = lamp, head = head, peak = 320, seed = Hash2(x, z) * 10 });
        }

        /// A plain box standing on its spot (canopies, pumps, signs); `glow` makes it a lit panel.
        void Block(Prop p, Table<object> prm)
        {
            double Size(string k) => Js.Or(prm[k] == null ? 0 : Js.Number(prm[k]), 1);
            double w = Size("w"), h = Size("h"), d = Size("d");
            var glow = Js.Truthy(prm["glow"]) ? Js.Number(prm["glow"]) : (double?)null;
            var color = prm["color"] == null ? 0x777777 : Js.Number(prm["color"]);
            var shape = new BoxGeometry(w, h, d);
            Mesh box;
            if (prm["text"] is string text)
            {
                // A lit sign: the lettering on its two big faces, unlit so it reads at night.
                var sign = new MeshBasicMaterial { map = SignTexture(text, prm["glow"] == null ? 0xffd060 : Js.Number(prm["glow"]), Math.Max(w, d) / h) };
                box = new Mesh(shape, SignFaces(w, h, d, sign, Std(0x1a1b22, 0.8)));
            }
            else if (prm["stripes"] is List<object> stripes)
                // Awning canvas: stripes across the width, on every face.
                box = new Mesh(shape, ToonUnique(new ToonOpts { map = StripeTexture(Js.Number(stripes[0]), Js.Number(stripes[1]), Math.Max(4, Js.Round(Math.Max(w, d) / 0.6))), color = 0xffffff, raw = true }));
            else
                // A lit panel has its own material: `Std` shares one per colour, so lighting that up lit the back
                // and edges of every other sign in town (the storage yard's was a blank white board).
                box = new Mesh(shape, glow != null ? ToonUnique(new ToonOpts { color = color, emissive = glow, emissiveIntensity = 1.6 }) : Std(color, 0.8));
            box.position.Set(p.pos.x, p.pos.y + h / 2, p.pos.z);
            box.castShadow = box.receiveShadow = true;
            box.rotation.Set(prm["tiltX"] == null ? 0 : Js.Number(prm["tiltX"]), p.rotY ?? 0, prm["tilt"] == null ? 0 : Js.Number(prm["tilt"]));
            root.Add(box);
        }

        /// A lamp of the level or of a call: a spare one if there is one.
        void AddLight(Sim.Light l)
        {
            var lit = LitLevel();
            if (l.nightOnly == true && lit == 0) return;
            var spare = only?.lamps?.take(l);
            if (spare != null) borrowed.Add(spare);
            var light = spare ?? (l.kind == "spot"
                ? new SpotLight(Js.Paint(l.color), l.intensity, l.range, l.angle ?? 0.5, l.penumbra ?? 0.5, 2)
                : (Light)new PointLight(Js.Paint(l.color), l.intensity, l.range, 2));
            light.name = l.id;
            light.position.Set(l.pos.x, l.pos.y, l.pos.z);
            if (spare == null) root.Add(light);
            if (light is SpotLight spot)
            {
                var to = l.target.At() ?? V(l.pos.x, 0, l.pos.z);
                spot.target.position.Set(to.x, to.y, to.z);
                if (spare == null) root.Add(spot.target);
            }
            if (l.shadow == true)
            {
                light.castShadow = true;
                light.shadow.bias = -0.0004;
                shadowLights.Add(light);
            }
            if (l.nightOnly == true) light.intensity *= lit;
            // The patrol car's own lamp: at full strength in sunlight it burns a face out to plain white.
            if (l.id.EndsWith("takedown", StringComparison.Ordinal)) light.intensity *= LampLevel();
            if (!string.IsNullOrEmpty(l.strobe)) strobes.Add(new Strobe { light = light, red = l.strobe == "red", peak = l.peak ?? 80 });
            if (l.blink == true) blinkers.Add(new Blinker { light = light, peak = light.intensity });
        }

        Group Dropped(string kind)
        {
            var g = new Group();
            var isLong = kind != "pistol" && kind != "knife";
            var m = isLong ? LyingLongGun(kind, $"dropped:{kind}") : BuildItem(kind);
            // As big as it was in his hands.
            if (isLong) m.scale.SetScalar(1.7);
            m.position.y = -0.02;
            g.Add(m);
            g.visible = false;
            root.Add(g);
            return g;
        }

        void AddDoor(Door d)
        {
            var g = new Group();
            g.position.Set(d.hinge.x, 0, d.hinge.z);
            g.rotation.y = d.rotY + (d.open == true ? d.openAngle : 0);
            if (d.bars == true) g.Add(UpClose(CellDoor(d.width)));
            else if (d.kind == "gate")
            {
                var wood = Std(0x3a3128, 0.95);
                foreach (var y in new[] { 0.4, 0.9 }) MakeMesh(new BoxGeometry(d.width, 0.07, 0.05), wood, V(d.width / 2, y, 0), g);
                for (var k = 0; k <= 3; k++) MakeMesh(new BoxGeometry(0.06, 1.05, 0.06), wood, V(d.width * k / 3, 0.53, 0), g);
            }
            else
            {
                // It goes with its wall when a camera looks through that.
                MakeMesh(new BoxGeometry(d.width, 2.05, 0.05), Std(d.color ?? 0x4a3524, 0.7), V(d.width / 2, 1.03, 0), g).name = Hung.Name;
                // The wedge an officer kicks under one that won't stay open: out of sight until then.
                var wedge = MakeMesh(new BoxGeometry(0.09, 0.06, 0.34), Std(0xf08a24, 0.8), V(d.width - 0.16, 0.035, 0), g);
                wedge.name = "wedge";
                wedge.visible = false;
            }
            root.Add(g);
            doors.Add(g);
        }

        void TownArms(bool shown)
        {
            armHidden = !shown;
            scene.Traverse(o =>
            {
                if (o.name == "laneArm" && Math.Abs(o.position.z + 82) < 6) o.visible = shown;
            });
        }

        /// Moves the call's own pieces (see SetKit): what acts have changed, and the time.
        public void ApplyPieces(Table<PieceState> state, double t)
        {
            if (movingArm && !armHidden) TownArms(false);
            foreach (var p in pieces)
            {
                var s = state?[p.id];
                p.view.group.visible = s != null ? s.set != "gone" : !p.hidden;
                p.view.update?.Invoke(s?.set, s != null ? t - s.t : t, t);
            }
        }

        /// Puts the stopped car where it has driven to, with its window as far up as it is (a call where it can leave).
        public void PlaceStopCar(Vector3 pos, double yaw, double window = 0, double glass = 0)
        {
            driven = true;
            if (sedan != null)
            {
                sedan.group.position.Copy(pos);
                sedan.group.rotation.y = yaw;
                sedan.setWindow?.Invoke(window);
                sedan.setGlass?.Invoke(glass);
            }
            foreach (var r in riders)
            {
                r.position.Copy(pos);
                r.rotation.y = yaw;
            }
        }

        /// Takes out the windows shot out of the parked cars (`Frame.glass`).
        public void BreakGlass(Table<double> broken)
        {
            foreach (var (at, view) in parked)
                if (view != sedan || !driven) view.setGlass?.Invoke(broken == null ? 0 : broken[at]);
        }

        /// The church sign, by how far the shift is (0 to 1); null outside a shift.
        public void ShiftAt(double? k) => park?.shiftAt(k);

        /// Everything that goes by the clock: light bars, flickering TV windows, ducks. `t` is mission (or replay) time in seconds.
        public void Update(double t)
        {
            var on = Math.Sin(t * 44) > -0.2;
            var ph = t * 1.6 % 1;
            double r = ph < 0.5 && on ? 1 : 0, b = ph >= 0.5 && on ? 1 : 0;
            var bar = Views.Flashing.Bar(t);
            foreach (var s in strobes) s.light.intensity = (s.red ? bar.red : bar.blue) * s.peak;
            foreach (var l in blinkers) l.light.intensity = t % 1.6 < 0.8 ? l.peak : 0;
            if (patrol?.lightMats != null)
            {
                patrol.lightMats.red.emissiveIntensity = r * 9;
                patrol.lightMats.blue.emissiveIntensity = b * 11;
            }
            foreach (var u in updates) u?.Invoke(t);
            foreach (var f in failing)
            {
                var k = t + f.seed;
                // The bulb stutters; what it throws on the street only goes out now and then, or the whole street would flash.
                var works = Math.Sin(k * 0.7) > -0.75;
                var lit = works && Math.Sin(k * 31) + Math.Sin(k * 17) > -1.1;
                f.light.intensity = !works ? 0 : lit ? f.peak : f.peak * 0.85;
                f.head.emissiveIntensity = lit ? 3.2 : 0.1;
            }
        }

        /// Just before a picture is drawn from `eye`; `now` is the real time in ms.
        /// A point light's shadow re-renders the whole scene six times, and the map-wide merged meshes
        /// reach into every face: two indoor lamps cost more than the rest of the frame. Their shadows are
        /// mostly walls and furniture, so they redraw a few times a second near the lamp (people's shadows
        /// still move) and not at all once the camera is well away. The last map is kept either way.
        public void BeforeDraw(Vector3 eye, double now)
        {
            // The sun's shadow covers the 50 m around the camera, moving in whole shadow-map texels so the
            // edges don't crawl as you walk.
            if (sunUp && time != null && only == null)
            {
                var step = 100 / moon.shadow.mapSize.x;
                double x = Js.Round(eye.x / step) * step, z = Js.Round(eye.z / step) * step;
                moon.target.position.Set(x, 0, z);
                moon.position.Set(x + sunDir.x * 120, sunDir.y * 120, z + sunDir.z * 120);
                moon.target.UpdateMatrixWorld();
            }
            var at = new Vector3();
            foreach (var l in shadowLights)
            {
                if (!(l is PointLight)) continue;
                l.shadow.autoUpdate = false;
                var since = lastDrawn.TryGetValue(l, out var last) ? now - last : (double?)null;
                if (!ShadowDue(eye.DistanceTo(l.GetWorldPosition(at)), l.distance, since)) continue;
                l.shadow.needsUpdate = true;
                lastDrawn[l] = now;
            }
        }

        /// Whether an indoor lamp's shadow map should redraw this frame: always the first time, every
        /// `LAMP_SHADOW_MS` while the camera is within the lamp's range (plus a margin), never when farther.
        public static bool ShadowDue(double dist, double range, double? sinceMs)
        {
            if (sinceMs == null) return true;
            return dist < (range > 0 ? range : 20) + 6 && sinceMs >= LAMP_SHADOW_MS;
        }

        public void SetShadowMapSize(double size)
        {
            shadowMapSize = size;
            if (flat != null) flat.visible = size == 0;
            foreach (var l in shadowLights) l.shadow.mapSize.Set(size, size);
        }

        /// What hangs straight under the place and moves, or may change, by something else than the clock.
        public IEnumerable<Object3D> Moving()
        {
            foreach (var p in pieces) yield return p.view.group;
            foreach (var r in riders) yield return r;
            foreach (var d in doors) yield return d;
            foreach (var c in parked.Values) yield return c.group;
            yield return groundGun;
            yield return groundKnife;
            foreach (var (_, g) in groundBig) yield return g;
            if (flat != null) yield return flat;
            foreach (var o in root.children) if (o.GetObjectByName("laneArm") != null) yield return o;
        }

        /// Takes the level out of the scene.
        public void Dispose()
        {
            if (movingArm) TownArms(true);
            foreach (var l in borrowed) only.lamps.giveBack(l);
            root.RemoveFromParent();
        }
    }
}
