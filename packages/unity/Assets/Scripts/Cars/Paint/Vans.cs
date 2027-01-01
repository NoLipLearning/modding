using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Models;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.Style;

namespace PaidLeave.CarPaint
{
    using Side = PaidLeave.Three.Side;

    /// The stretcher.
    public sealed class GurneyView
    {
        public Group group;
        /// How high its mattress is over its wheels (m): the legs fold. Whether somebody is belted onto it, and has their drip on its pole.
        public Action<double, bool, bool> set;
    }

    /// Medic 7 with its stretcher, Engine 1, and the railway's truck. Their lamps only glow.
    public static partial class PaintedCars
    {
        static Table<Material> medic, engine;
        static Table<Material> MedicMats() => medic ??= new Table<Material>
        {
            ["white"] = Std(0xeeeee8), ["counter"] = Std(0xb9c0c6), ["trim"] = Std(0x23262c), ["seam"] = Std(0x9a9d9f), ["dark"] = Std(0x101216),
            ["chrome"] = Std(0xb4bac4), ["plate"] = Std(0x858c96), ["rubber"] = Std(0x111114), ["seat"] = Std(0x3b414c), ["pad"] = Std(0x2f5fa8),
            ["stripe"] = Std(0xc4231a), ["amber2"] = Std(0xe6b422), ["oxygen"] = Std(0x3f9a5c), ["tint"] = Std(0x1c2a36), ["glint"] = Std(0x8fb0c8),
            ["glass"] = Toon(0x9fc0d2, new ToonOpts { transparent = true, opacity = 0.22, depthWrite = false }),
            ["tint2"] = Toon(0x7fa0b2, new ToonOpts { transparent = true, opacity = 0.25, depthWrite = false, side = Side.Double }),
            ["amber"] = Glow(0xff9a1a, 0xff8010, 0.5), ["clear"] = Glow(0xe4ecff, 0xcfdcff, 0.4), ["lamp"] = Glow(0xfffbef, 0xfff3d8, 1.6),
            ["screen"] = Glow(0x0c2a22, 0x1a6a50, 0.6), ["trace"] = Glow(0x60ff90, 0x50ff80, 2), ["head"] = Glow(0xfff2d0, 0xffe9b8, 3), ["tail"] = Glow(0x5a0a08, 0xff1a10, 0.5),
        };
        static Table<Material> EngineMats() => engine ??= new Table<Material>
        {
            ["paint"] = Std(0xb81f18), ["white"] = Std(0xf1efe6), ["gold"] = Std(0xd9a531), ["trim"] = Std(0x23262c), ["dark"] = Std(0x0a0b0d),
            ["chrome"] = Std(0xb4bac4), ["slat"] = Std(0x9aa1ab), ["plate"] = Std(0x858c96), ["rubber"] = Std(0x111114), ["tint"] = Std(0x15202b),
            ["glint"] = Std(0x6f8ea8), ["hose"] = Std(0xd9cda6), ["hose2"] = Std(0xc9a53a), ["wood"] = Std(0x9a6a38), ["red2"] = Std(0xd02a1c),
            ["amber"] = Glow(0xff9a1a, 0xff8010, 0.5), ["clear"] = Glow(0xe4ecff, 0xcfdcff, 0.4), ["head"] = Glow(0xfff2d0, 0xffe9b8, 3), ["tail"] = Glow(0x5a0a08, 0xff1a10, 0.5),
        };
        static MeshToonMaterial Glow(int color, int light, double k) => Toon(color, new ToonOpts { emissive = light, emissiveIntensity = k });
        /// Of a light bar: one for each vehicle, since each blinks by itself.
        static MeshToonMaterial Beacon(int color, int light) => ToonUnique(new ToonOpts { color = color, emissive = light, emissiveIntensity = 0 });

        static readonly HashSet<string> medicGlows = new HashSet<string> { "glass", "tint2", "glint", "red", "white2", "amber", "clear", "lamp", "head", "tail", "screen" };
        static readonly HashSet<string> engineGlows = new HashSet<string> { "glint", "red", "white2", "amber", "clear", "head", "tail" };

        static Material VanShadow() => ToonUnique(new ToonOpts { map = CarPictures.VanShadow(), raw = true, transparent = true, opacity = 0.8, depthWrite = false, polygonOffset = true, polygonOffsetFactor = -4 });
        static Material medicShade, engineShade;
        /// The dark patch under it, as every car has.
        static void Shade(Object3D to, double w, double l, Material m)
        {
            var shade = new Mesh(new PlaneGeometry(w, l), m) { name = "shade" };
            shade.rotation.x = -Math.PI / 2;
            shade.position.y = 0.012;
            shade.userData["noDent"] = true;
            to.Add(shade);
        }
        /// Its shapes, then its wheels.
        static void Fill(string name, Object3D into, Action<Object3D, char, string, BufferGeometry> put)
        {
            var all = CarParts.Of(name);
            foreach (var (k, geo) in all.parts)
            {
                var (of, key) = CarParts.Cut(k);
                if (of != 'F' && of != 'B') put(into, of, key, geo);
            }
            CarParts.HangAxles(into, all.axles, (to, at) =>
            {
                foreach (var (k, geo) in all.parts)
                {
                    var (of, key) = CarParts.Cut(k);
                    if (of == at[0]) put(to, ' ', key, geo);
                }
            });
        }

        static Table<Material> plainSigns, funnySigns, engineSigns;
        /// `plain`: only what a real one says, for a real call that is played straight.
        public static CarView Ambulance(Object3D parent = null, bool plain = false)
        {
            var group = new Group { name = "ambulance" };
            parent?.Add(group);
            var red = Beacon(0x8c0d0a, 0xff1010);
            var blue = Beacon(0xc9ced6, 0xffffff);
            var m = new Table<Material>().Merge(MedicMats());
            m["red"] = red;
            m["white2"] = blue;
            void Put(Object3D to, char of, string key, BufferGeometry geo)
            {
                // (Each has its own copy of its windows: one that is shot out is not gone from the next ambulance.)
                var o = new Mesh(CarWindows.IsGlass(key) ? geo.Clone() : geo, m[key] ?? m["trim"]) { name = key == "white" && to == group ? "ambulanceBox" : $"ambulance:{key}" };
                if (key == "glass" || key == "tint2") o.userData["part"] = key;
                if (of == 'N') o.userData["bumper"] = true;
                o.castShadow = !medicGlows.Contains(key);
                o.receiveShadow = m[key]?.transparent != true;
                to.Add(o);
            }
            void Plane(Object3D into, Material mat, double w, double h, double x, double y, double z, double ry, double rx = 0)
            {
                var o = new Mesh(new PlaneGeometry(w, h), mat) { receiveShadow = true };
                o.position.Set(x, y, z);
                o.rotation.Set(rx, ry, 0, "YXZ");
                o.userData["w"] = w;
                o.userData["h"] = h;
                into.Add(o);
            }
            Fill("ambulance", group, Put);
            Shade(group, 3.4, 7.2, medicShade ??= VanShadow());
            var s = plain ? plainSigns ??= CarPictures.AmbulanceSigns(true) : funnySigns ??= CarPictures.AmbulanceSigns(false);
            // (Just off the box, which is 1.03 to either side.)
            foreach (var side in Shapes.Kit.Sides) Plane(group, s["side"], 3.2, 1.25, side * 1.038, 1.6, -1.17, side * Math.PI / 2);
            Plane(group, s["nose"], 1.3, 0.244, 0, 1.322, 2.42, 0, -1.32);
            Plane(group, s["over"], 1.26, 0.18, 0, 2.29, 0.558, 0);
            Plane(group, s["inside"], 0.6, 0.15, 0, 2.25, 0.485, Math.PI);
            Group Hinge(string name, string shape, double x, double z)
            {
                var hinge = new Group { name = name };
                hinge.position.Set(x, 0, z);
                Fill(shape, hinge, Put);
                group.Add(hinge);
                return hinge;
            }
            var (back, front) = (Models.Ambulance.DOOR, Models.Ambulance.CAB_DOOR);
            var doors = new List<Group>();
            var cabs = new List<Group>();
            foreach (var side in new[] { 1, -1 })
            {
                doors.Add(Hinge("ambulanceDoor", $"ambulance back {side}", side * back.x, back.z));
                Plane(doors[doors.Count - 1], s[side > 0 ? "left" : "right"], back.w - 0.06, 0.86, -side * (back.w / 2), 1.06, -0.03, Math.PI);
            }
            foreach (var side in new[] { 1, -1 })
            {
                cabs.Add(Hinge("ambulanceCabDoor", $"ambulance cab {side}", side * front.x, front.z));
                Plane(cabs[cabs.Count - 1], s["cab"], 0.5, 0.5, side * 0.008, 0.93, -0.42, side * Math.PI / 2);
            }
            var setGlass = CarWindows.Setter(group, "ambulance", out var pane);
            return new CarView
            {
                group = group, red = red, blue = blue, setGlass = setGlass, pane = pane,
                openBack = (l, r) => { doors[0].rotation.y = -l; doors[1].rotation.y = r; },
                openCab = (l, r) => { cabs[0].rotation.y = -l; cabs[1].rotation.y = r; },
            };
        }

        static Material burntShell, burntDark, burntGone;
        static readonly Dictionary<Texture, Material> burntSigns = new Dictionary<Texture, Material>();
        static readonly HashSet<string> shell = new HashSet<string> { "white", "counter", "chrome", "plate", "stripe", "pad" };
        static readonly HashSet<string> gone = new HashSet<string> { "red", "white2", "amber", "clear", "lamp", "head", "tail", "screen", "trace" };
        /// An ambulance burnt out: everything on it black, its glass and lamps gone, and what it said on the side still just about legible.
        public static void Burn(Object3D van)
        {
            burntShell ??= ToonUnique(new ToonOpts { color = 0x3a3531, raw = true });
            burntDark ??= ToonUnique(new ToonOpts { color = 0x1b1918, raw = true });
            burntGone ??= ToonUnique(new ToonOpts { color = 0x100f0f, raw = true });
            van.Traverse(o =>
            {
                if (o.name == "ambulanceDoor") o.visible = false;
                if (o.name == "ambulanceCabDoor")
                {
                    // One is lying in the road; the other hangs by a hinge.
                    if (o.position.x < 0) o.visible = false;
                    else o.rotation.Set(0.1, -1.5, 0.12);
                }
                if (!(o is Mesh m)) return;
                var was = m.material;
                var key = m.name.Substring(m.name.IndexOf(':') + 1);
                var named = m.name.IndexOf(':') >= 0;
                if (o.userData.ContainsKey("part")) m.visible = false;
                else if (was.map != null && was.alphaTest != 0)
                {
                    if (!burntSigns.TryGetValue(was.map, out var sign))
                        burntSigns[was.map] = sign = ToonUnique(new ToonOpts { map = was.map, color = 0x5d544c, transparent = true, alphaTest = 0.3 });
                    m.material = sign;
                }
                else if (was.map != null) return;
                else if (m.name == "ambulanceBox" || (named && shell.Contains(key))) m.material = burntShell;
                else m.material = named && gone.Contains(key) ? burntGone : burntDark;
            });
        }

        /// The stretcher. It is pushed from -z; the head end, with its pillow, goes first (+z).
        public static GurneyView Gurney(Object3D parent = null)
        {
            const double LEG = 1.18;
            var group = new Group { name = "gurney" };
            parent?.Add(group);
            var m = MedicMats();
            Group Part(string name)
            {
                var g = new Group { name = $"gurney:{name}" };
                foreach (var (key, geo) in CarParts.Of($"gurney {name}").parts) g.Add(new Mesh(geo, m[key]) { castShadow = true, receiveShadow = true });
                group.Add(g);
                return g;
            }
            Part("base");
            var bed = Part("bed");
            var drip = Part("drip");
            bed.Add(drip);
            var belts = Part("belts");
            bed.Add(belts);
            // Two pairs of crossed legs.
            var one = CarParts.Of("gurney leg").parts["chrome"];
            var legs = new List<(Mesh o, int t)>();
            foreach (var t in new[] { 1, -1 })
                foreach (var s in Shapes.Kit.Sides)
                {
                    var o = new Mesh(one, m["chrome"]) { castShadow = true };
                    o.position.x = s * (t > 0 ? 0.21 : 0.18);
                    group.Add(o);
                    legs.Add((o, t));
                }
            void Set(double deck, bool load, bool hung)
            {
                bed.position.y = deck;
                belts.visible = load;
                drip.visible = hung;
                var h = Math.Max(0.02, deck - 0.09 - 0.15);
                var tilt = Math.Asin(Math.Min(0.95, h / LEG));
                foreach (var (o, t) in legs)
                {
                    o.position.y = 0.15 + h / 2;
                    o.rotation.x = t * tilt;
                }
            }
            Set(0.74, false, false);
            return new GurneyView { group = group, set = Set };
        }

        public static CarView FireEngine(Object3D parent = null)
        {
            var group = new Group { name = "fireEngine" };
            parent?.Add(group);
            var red = Beacon(0x8c0d0a, 0xff1010);
            var blue = Beacon(0xc9ced6, 0xffffff);
            var m = new Table<Material>().Merge(EngineMats());
            m["red"] = red;
            m["white2"] = blue;
            Fill("fire engine", group, (to, of, key, geo) =>
            {
                var o = new Mesh(geo, m[key] ?? m["trim"]) { name = $"engine:{key}", castShadow = !engineGlows.Contains(key), receiveShadow = true };
                if (of == 'N') o.userData["bumper"] = true;
                to.Add(o);
            });
            Shade(group, 3.6, 8.6, engineShade ??= VanShadow());
            var s = engineSigns ??= CarPictures.EngineSigns();
            void Plane(string sign, double w, double h, double x, double y, double z, double ry)
            {
                var o = new Mesh(new PlaneGeometry(w, h), s[sign]) { receiveShadow = true };
                o.position.Set(x, y, z);
                o.rotation.Set(0, ry, 0);
                group.Add(o);
            }
            // (Just off its sides, which are 1.08 from the middle, and its back, at -3.42.)
            foreach (var side in Shapes.Kit.Sides)
            {
                Plane("band", 1.85, 0.13, side * 1.098, 1.74, -1.83, side * Math.PI / 2);
                Plane("door", 0.5, 0.5, side * 1.098, 0.88, 1.12, side * Math.PI / 2);
            }
            Plane("back", 1.3, 1.1, 0, 1.28, -3.475, Math.PI);
            Plane("nose", 0.7, 0.088, 0, 1.385, 3.425, 0);
            return new CarView { group = group, red = red, blue = blue };
        }

        /// The pickup that comes down a closed line on its own little rail wheels. Its tyres ride on top of the rails, this high (m).
        public const double RAIL_TOP = 0.3;
        public static CarView RailTruck(Object3D parent = null)
        {
            var view = Car(new CarLook { color = 0xe07818, headOn = true, plate = "MOW-117", type = "pickup" }, parent);
            var k = new PartKit();
            const int steel = 0x6d7278;
            foreach (var z in new[] { 2.62, -2.62 })
            {
                k.Box(steel, (1.3, 0.09, 0.09), (0, 0.28, z));
                foreach (var x in new[] { -0.72, 0.72 })
                {
                    k.Tube(0x9aa0a8, (0.17, 0.17, 0.09), (x, 0.17, z), (0, 0, Math.PI / 2), 14);
                    k.Tube(steel, (0.22, 0.22, 0.03), (x * 0.92, 0.17, z), (0, 0, Math.PI / 2), 14);
                    k.Box(steel, (0.08, 0.36, 0.08), (x * 0.75, 0.42, z * 0.97), (z > 0 ? -0.3 : 0.3, 0, 0));
                }
            }
            // A bar over the cab for the beacon, and a couple of cones in the back.
            k.Box(0x26282c, (1.2, 0.05, 0.12), (0, 1.63, -0.1));
            foreach (var x in new[] { -0.45, 0.0, 0.45 })
            {
                k.Box(0xe8641c, (0.32, 0.03, 0.32), (x, 1.06, -1.9));
                k.Tube(0xe8641c, (0.03, 0.12, 0.5), (x, 1.32, -1.9));
                k.Tube(0xf4f1ea, (0.065, 0.085, 0.1), (x, 1.36, -1.9));
            }
            view.beacon = Beacon(0xff9a20, 0xff8a10);
            k.Add(view.beacon, new CylinderGeometry(0.1, 0.12, 0.17, 12), (0, 1.74, -0.1));
            view.group.Add(k.Build("railTruck"));
            return view;
        }
    }
}
