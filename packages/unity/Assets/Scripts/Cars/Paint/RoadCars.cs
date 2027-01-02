using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Models;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.Style;
using Traffic = PaidLeave.Models.Traffic;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.CarPaint
{
    using Livery = PaidLeave.Front.Livery;
    using Locker = PaidLeave.Front.Locker;

    /// Ordinary cars and the patrol's: paint, plates, lettering, cabin and trunk.
    public static partial class PaintedCars
    {
        static Table<Material> shared;
        /// Materials every car shares, built once.
        static Table<Material> CarMats() => shared ??= new Table<Material>
        {
            ["trim"] = Std(0x1c1e23), ["dark"] = Std(0x07080a), ["chrome"] = Std(0xa6acb6), ["rim"] = Std(0x9ca2ac), ["rubber"] = Std(0x0b0b0d),
            ["amber"] = Toon(0xff9a1a, new ToonOpts { emissive = 0xff8010, emissiveIntensity = 0.5 }),
            ["clear"] = Toon(0xe4ecff, new ToonOpts { emissive = 0xcfdcff, emissiveIntensity = 0.4 }),
            ["push"] = Std(0x3a3f4a),
            // Clear enough to see the seats, dash and driver through. Faces and blood are see-through pictures too: glass that writes
            // depth wipes them off whoever is behind it.
            ["glass"] = Pane(0x1a2630, 0.2),
            // The work truck's wind-up window: enough sky in it to see that it is shut.
            ["glint"] = Pane(0xe4f2ff, 0.42), ["pane"] = Pane(0x9fc0d8, 0.34),
            ["white"] = Std(0xf2f3f6),
            // The work truck's: blacked-out back glass, a primer panel, the strap and tape holding it together.
            ["tint"] = Std(0x0c1016), ["tintSuv"] = Std(0x0b0c0e),
            // The patrol SUV's: a rear door window you can see a face through, and the plastic bench.
            ["tint2"] = Pane(0x0c1016, 0.72), ["seat"] = Std(0x3a3c42),
            ["primer"] = Std(0x7d7f80), ["strap"] = Std(0xe07818), ["tape"] = Std(0xb01818), ["paper"] = Std(0xe8e4d8),
            ["bumper"] = Std(0x2b2d33), ["bumperP"] = Std(0x15161a),
            ["ground"] = ToonUnique(new ToonOpts { map = CarPictures.GroundShadow(), raw = true, transparent = true, opacity = 0.85, depthWrite = false, polygonOffset = true, polygonOffsetFactor = -4 }),
        };
        static MeshToonMaterial Pane(int color, double opacity) => ToonUnique(new ToonOpts { color = color, raw = true, transparent = true, opacity = opacity, depthWrite = false });
        /// Lies on the panel it is painted on.
        static MeshToonMaterial Decal(Texture map) => ToonUnique(new ToonOpts { map = map, polygonOffset = true, polygonOffsetFactor = -2, polygonOffsetUnits = -2 });

        static Material sheet;
        static Material TrimSheet() => sheet ??= ToonUnique(new ToonOpts { map = CarPictures.TrimSheet() });
        static readonly int[] seats = { 0xa56b42, 0x546d80, 0x817b70 };

        sealed class LiveryMats { public Material paint, door, front, rear; }
        /// The patrol car's paint and door pictures per livery, built once each.
        static readonly Dictionary<string, LiveryMats> liveries = new Dictionary<string, LiveryMats>();
        /// The patrol SUV's own paint: all dark, gold lettering. Not in the locker; it comes with the car.
        static Livery SuvLivery()
        {
            var l = Locker.Liveries[0];
            return new Livery("patrolSuv", l.Name, l.Blurb, l.Rank, 0x151922, 0x151922, "#12151f", "#e8c25a", "#8d9098", l.Badge, l.Name1, l.Name2, l.Tag, l.Motto1, l.Motto2, l.Footer);
        }
        static LiveryMats Mats(string id)
        {
            if (liveries.TryGetValue(id, out var m)) return m;
            var l = id == "patrolSuv" ? SuvLivery() : Locker.LiveryOf(id);
            return liveries[id] = new LiveryMats { paint = Std(l.Paint), door = Std(l.Door), front = Decal(CarPictures.DoorFrontTex(l)), rear = Decal(CarPictures.DoorRearTex(l)) };
        }
        /// The patrol car livery (`Locker.Liveries`) for cars built from now on.
        public static string CurrentLivery { get; private set; } = "classic";
        public static void SetLivery(string id) => CurrentLivery = Array.Exists(Locker.Liveries, l => l.Id == id) ? id : "classic";

        static readonly Dictionary<string, Material> plates = new Dictionary<string, Material>(), units = new Dictionary<string, Material>();
        /// One picture for each plate.
        static Material PlateMat(string plate) => plates.TryGetValue(plate, out var m) ? m : plates[plate] = ToonUnique(new ToonOpts { map = PlateTex(plate) });
        static Material UnitMat(string unit) => units.TryGetValue(unit, out var m) ? m : units[unit] = Decal(CarPictures.UnitTex(unit));

        static readonly HashSet<string> casts = new HashSet<string> { "paint", "door", "rubber", "trim", "bumper", "dark" };
        /// Adds a car's merged parts to `into`, each with the material `mat` has for its key: null leaves it out.
        static void AddParts(Object3D into, Table<BufferGeometry> geos, Func<char, string, Material> mat)
        {
            foreach (var (k, geo) in geos)
            {
                var (of, part) = CarParts.Cut(k);
                if (!(mat(of, part) is { } m)) continue;
                // Glass panes get their own copy of the shared shape, so a shot-out pane can be collapsed.
                var me = new Mesh(CarWindows.IsGlass(part) ? geo.Clone() : geo, m) { castShadow = casts.Contains(part), receiveShadow = true };
                me.userData["part"] = part;
                // (Which front door it belongs to: the one on the car's left, or on its right.)
                if (of == 'L' || of == 'R') me.userData["door"] = of == 'R' ? 1 : -1;
                // (Goes where the bumper goes.)
                if (of == 'N') me.userData["bumper"] = true;
                into.Add(me);
            }
        }
        /// A flat picture on the side of a car.
        static Mesh DecalPlane(double w, double h, Material m, double x, double y, double z, Object3D parent, double ry)
        {
            var p = MakeMesh(new PlaneGeometry(w, h), m, new Vector3(x, y, z), parent, false);
            p.rotation.y = ry;
            p.receiveShadow = false;
            return p;
        }

        static readonly string[] civilian = { "sedan", "pickup", "hatch" };
        /// The body type a car is drawn with (sim: `bodyTypeOf`).
        public static string TypeOf(CarLook p) =>
            p.police ? (p.type == "patrolSuv" ? p.type : "sedan")
            : Js.Truthy(p.type) && p.type != "patrolSuv" ? p.type
            : civilian[CarParts.Hash($"{p.was ?? p.plate ?? "HC-0000"}/{Js.Str(p.color)}") % 3];

        public static CarView Car(CarLook p, Object3D parent = null, Vector3 pos = null)
        {
            var g = new Group();
            if (pos != null) g.position.Copy(pos);
            g.userData["car"] = new Dictionary<string, object> { ["paint"] = p.color };
            parent?.Add(g);
            var sh = CarMats();
            var plate = p.plate ?? "HC-0000";
            var type = TypeOf(p);
            bool suv = type == "patrolSuv", truck = type == "workTruck";
            var lv = p.police ? Mats(suv ? "patrolSuv" : CurrentLivery) : null;
            var paint = lv != null ? lv.paint : Std(p.color);
            var head = ToonUnique(new ToonOpts { color = suv ? 0x4a4e55 : 0xb8bfc4, emissive = 0xfff2d8, emissiveIntensity = p.headOn ? 7 : 0 });
            var tail = ToonUnique(new ToonOpts { color = 0x2a0505, emissive = 0xff1a10, emissiveIntensity = p.tailOn ? 3.5 : 0.3 });
            var red = p.police ? ToonUnique(new ToonOpts { color = 0x330000, emissive = 0xff1010, emissiveIntensity = 0 }) : null;
            var blue = p.police ? ToonUnique(new ToonOpts { color = 0x000033, emissive = 0x1a40ff, emissiveIntensity = 0 }) : null;
            var door = lv != null ? lv.door : paint;
            Material Of(string k) => k switch
            {
                "lining" => sh["trim"],
                "buckle" => Std(0xb42922),
                "details" => TrimSheet(),
                "fabric" => truck ? Std(0x5f5e5c) : Std(seats[CarParts.Hash(p.was ?? plate) % 3]),
                "paint" => paint,
                "door" => door,
                "sill" => lv != null ? lv.door : sh["trim"],
                "bumper" => p.police ? sh["bumperP"] : sh["bumper"],
                "head" => head,
                "tail" => tail,
                "red" => red,
                "blue" => blue,
                "tint" => suv ? sh["tintSuv"] : sh["tint"],
                "glassDoor" => suv ? sh["tint2"] : sh["glass"],
                _ => sh[k],
            };

            var geo = Body(type, p.police);
            // `L:` and `R:` parts are the fixed front doors (the driver's is missing when the car has an opening one).
            // `F:` and `B:` parts are the wheels, which turn.
            AddParts(g, geo.body, (of, k) => of == 'F' || of == 'B' || (of == 'R' && p.door) ? null : Of(k));
            CarParts.HangAxles(g, geo.axles, (into, at) => AddParts(into, geo.body, (of, k) => of == at[0] ? Of(k) : null));

            // Plates: rear on every car, front where there's no push bar (there screwed to the bumper: it goes where that goes).
            var plateMat = PlateMat(plate);
            var rear = MakeMesh(new PlaneGeometry(0.52, 0.26), plateMat, new Vector3(0, truck ? 0.6 : 0.72, truck ? -3.07 : suv ? -2.385 : -2.372), g, false);
            rear.rotation.y = Math.PI;
            if (!p.police)
                MakeMesh(new PlaneGeometry(0.52, 0.26), plateMat, new Vector3(0, truck ? 0.6 : 0.46, truck ? 3.03 : 2.406), g, false).userData["part"] = "frontPlate";

            if (p.police) Cabin(g, suv);
            else if (!truck) Belongings(g, $"{p.was ?? p.plate ?? ""}:{Js.Str(p.color)}");
            // Planted on the road: a dark underbody fills the see-through gap under the sills, and a soft contact shadow sits under the
            // whole car.
            if (!truck) CarParts.Put("chassis", g, new Table<Material> { ["dark"] = sh["dark"] });
            var shadow = MakeMesh(new PlaneGeometry(truck ? 2.7 : 2.5, truck ? 6.7 : 5.4), sh["ground"], new Vector3(0, 0.015, 0), g, false);
            shadow.name = "shade";
            shadow.rotation.x = -Math.PI / 2;
            shadow.renderOrder = -1;
            shadow.receiveShadow = false;
            var view = new CarView { group = g, head = head, tail = tail, red = red, blue = blue };

            if (p.police)
            {
                // Door lettering, and the unit number on the roof and the trunk.
                foreach (var s in Shapes.Kit.Sides)
                {
                    if (s < 0 || !p.door) DecalPlane(1.02, 0.51, lv.front, s * 0.951, 0.66, Traffic.Hinge(type).Z - 0.575, g, s * Math.PI / 2).userData["door"] = s;
                    if (!suv || s > 0) DecalPlane(0.9, 0.45, lv.rear, s * 0.951, 0.66, -0.81, g, s * Math.PI / 2);
                }
                var number = System.Text.RegularExpressions.Regex.Match(plate, "[0-9]+");
                var unit = number.Success ? number.Value.TrimStart('0') : "";
                var um = UnitMat(unit == "" ? "12" : unit);
                void Unit(double w, double y, double z)
                {
                    var d = MakeMesh(new PlaneGeometry(w, w), um, new Vector3(0, y, z), g, false);
                    d.rotation.Set(-Math.PI / 2, Math.PI, 0, "YXZ");
                    d.receiveShadow = false;
                }
                Unit(0.5, (suv ? Suv.SUV_ROOF : Models.Body.CAR_ROOF) + 0.004, -0.85);
                if (!suv)
                {
                    Unit(0.36, 0.99, -2.0);
                    Trunk(view, paint, um);
                }
                if (geo.rearDoor != null)
                {
                    var rd = new Group();
                    rd.position.Set(Suv.SUV_REAR_DOOR.X, Suv.SUV_REAR_DOOR.Y, Suv.SUV_REAR_DOOR.Z);
                    g.Add(rd);
                    AddParts(rd, geo.rearDoor, (_, k) => Of(k));
                    DecalPlane(0.9, 0.45, lv.rear, -0.021, 0.04, -0.49, rd, -Math.PI / 2);
                    view.rearDoor = rd;
                }
            }
            if (p.door)
            {
                var pivot = new Group();
                var at = Traffic.Hinge(type);
                pivot.position.Set(at.X, at.Y, at.Z);
                g.Add(pivot);
                AddParts(pivot, geo.door, (_, k) => k == "glassDoor" ? sh[truck ? "pane" : "glass"] : Of(k));
                if (p.police) DecalPlane(1.02, 0.51, lv.front, 0.0305, 0.04, -0.575, pivot, Math.PI / 2);
                view.door = pivot;
                var pane = truck ? pivot.children.Find(o => (string)o.userData["part"] == "glassDoor") : null;
                if (pane != null)
                {
                    view.setWindow = shut =>
                    {
                        var k = Math.Min(1, Math.Max(0, shut));
                        // It leans in a little as it goes up, but never so far out that it shows through the door.
                        pane.position.Set(0.04 * (1 - k), -0.72 * (1 - k), 0);
                        pane.visible = k > 0.03;
                    };
                    view.setWindow(0);
                }
            }
            view.setGlass = CarWindows.Setter(g, type, out view.pane);
            if (type == "pickup")
            {
                // Something in the bed, the same every time for this truck.
                var h = CarParts.Hash(plate);
                var crate = Std(0x9b7a4e);
                var tarp = Std(new[] { 0x2b4a7a, 0x7a3b2b, 0x3b6a3f }[h % 3]);
                if (h % 3 != 2) CarParts.Put("bed crate", g, new Table<Material> { ["crate"] = crate }, _ => true);
                CarParts.Put("bed tarp", g, new Table<Material> { ["tarp"] = tarp }, _ => true);
            }
            return view;
        }

        /// The patrol car's trunk: a lid hinged at the back window, and what is inside: two spike strips, a pair of cones, the first-aid
        /// bag and a box of donuts. The inside is only shown while the lid is up.
        static void Trunk(CarView v, Material paint, Material unit)
        {
            const double DECK = 0.992;
            v.lid = new Group();
            v.lid.position.Set(0, DECK + 0.012, -1.62);
            v.group.Add(v.lid);
            CarParts.Put("trunk lid", v.lid, new Table<Material> { ["paint"] = paint, ["unit"] = unit }, k => k == "paint");
            v.inside = new Group { visible = false };
            v.group.Add(v.inside);
            CarParts.Put("trunk", v.inside, null, k => k == "#c4202a");
            v.strips = new List<Group>();
            foreach (var z in new[] { -1.8, -1.95 })
            {
                var s = new Group();
                s.position.Set(-0.2, DECK + 0.01 + 0.035, z);
                v.inside.Add(s);
                v.strips.Add(s);
                CarParts.Put("trunk strip", s);
            }
        }

        static Table<Material> cabin;
        /// The patrol's cabin: seats, dials, laptop and cage.
        static void Cabin(Object3D g, bool suv)
        {
            cabin ??= new Table<Material>
            {
                ["trim"] = Std(0x1b1c1f), ["seat"] = Std(0x2a2b30), ["carpet"] = Std(0x111214), ["dash"] = Std(0x18191c),
                ["gauge"] = ToonUnique(new ToonOpts { color = 0x000000, emissive = 0xffffff, emissiveMap = CarPictures.GaugeTex(), emissiveIntensity = 0.5 }),
                ["screen"] = ToonUnique(new ToonOpts { color = 0x0a0c10, emissive = 0x9fd2ff, emissiveIntensity = 0.18 }),
                ["mdt"] = ToonUnique(new ToonOpts { color = 0x000000, emissive = 0xffffff, emissiveMap = CarPictures.MdtTex(), emissiveIntensity = 0.45 }),
                ["chrome"] = Std(0x9aa0a8), ["frame"] = Std(0x0e0f11), ["plex"] = Pane(0x9aa4ae, 0.18),
            };
            CarParts.Put(suv ? "cabin patrolSuv" : "cabin patrol", g, cabin);
            if (!SteeringGrip.On) return;
            var column = new Group { name = "steering column" };
            column.position.Set(SteeringGrip.X, SteeringGrip.Y, SteeringGrip.Z);
            column.rotation.x = SteeringGrip.Tilt;
            var rim = new Group { name = "steering rim" };
            g.Add(column);
            column.Add(rim);
            rim.Add(new Mesh(new TorusGeometry(SteeringGrip.Radius, .018, 10, 40), cabin["trim"]));
            rim.Add(new Mesh(new BoxGeometry(.33, .032, .022), cabin["trim"]));
            var spoke = new Mesh(new BoxGeometry(.035, .16, .022), cabin["trim"]);
            spoke.position.y = -.08;
            rim.Add(spoke);
            var horn = new Mesh(new CylinderGeometry(.054, .059, .05, 12), cabin["trim"]);
            horn.rotation.x = Math.PI / 2;
            rim.Add(horn);
            var stitch = new Mesh(new BoxGeometry(.016, .037, .037), Std(0xc9a65c));
            stitch.position.y = SteeringGrip.Radius;
            rim.Add(stitch);
        }

        /// A few things left lying around in an ordinary car, the same every time for this one.
        static void Belongings(Object3D g, string key)
        {
            var h = CarParts.Hash(key);
            var n = 2 + h % 3;
            var picked = new List<int>();
            for (var i = 0; picked.Count < n && i < 16; i++)
            {
                var which = (int)((h >> (i * 2)) % Models.Cabin.Things);
                if (!picked.Contains(which)) picked.Add(which);
            }
            // Keep large items from occupying the same seat.
            if (picked.Contains(5)) picked.Remove(4);
            if (picked.Contains(1)) picked.Remove(6);
            foreach (var k in picked) CarParts.Put($"thing {k}", g);
        }

        /// What slides about on a patrol car's dashboard (Dash.cs moves it), where it lies when the car stands: a ticket nobody wrote up,
        /// a coffee and two donuts.
        static List<Group> DashStuff(Object3D car)
        {
            Group Thing(string name, double x, int icing = 0)
            {
                var g = new Group();
                CarParts.Put(name, g, icing == 0 ? null : new Table<Material> { ["icing"] = Std(icing) });
                g.position.Set(x, 1.06, 0.8);
                // Tipped about the car's length; a flat sheet stays flat.
                g.rotation.Set(0, name == "dash paper" ? 0.3 : 0, 0, "ZYX");
                car.Add(g);
                return g;
            }
            return new List<Group> { Thing("dash paper", -0.5), Thing("dash cup", -0.08), Thing("dash donut", 0.06, 0xf07fb4), Thing("dash donut", 0.18, 0x5b3420) };
        }
    }
}
