using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Style;
using Regex = System.Text.RegularExpressions.Regex;
using RegexOptions = System.Text.RegularExpressions.RegexOptions;

namespace PaidLeave.Town
{
    public sealed class StillCarsStillCar
    {
        public double color;
        public string type;
        public bool? police;
        /// Its front wheels are gone and it stands on blocks.
        public bool? wreck;
        public bool? headOn;
    }

    public static partial class StillCars
    {
        /// Cars that never drive: the car lot, the carports, the police yard, the wrecks. They have the same bodies as the
        /// traffic, poured into the town's own batch, because a full car model costs about 70 draws. The glass is dark, so
        /// the inside is left out.
        internal static Table<Material> shared = null;
        internal static Table<Material> Mats()
        {
            if (shared != null)
                return shared;
            var black = Toon(0x1a1b22);
            var metal = Toon(0x9ca2ac);
            var glass = ToonUnique(new ToonOpts { color = 0x1c2630, raw = true });
            shared = new Table<Material> { ["dark"] = black, ["trim"] = black, ["sill"] = black, ["rubber"] = black, ["push"] = black, ["bumper"] = Toon(0x2b2d33), ["chrome"] = metal, ["rim"] = metal, ["clear"] = metal, ["glass"] = glass, ["glassDoor"] = glass, ["tint"] = glass, ["head"] = Toon(0xb8bfc4), ["tail"] = Toon(0x8a1410), ["amber"] = Toon(0xc8741a), ["red"] = Toon(0xd02a2a), ["blue"] = Toon(0x2a52d0), ["headOn"] = ToonUnique(new ToonOpts { color = 0xfff6d8, emissive = 0xfff2c0, emissiveIntensity = 2, raw = true }), ["blocks"] = Toon(0x8a8478) };
            return shared;
        }
        /// From afar one plain roller does for the two tyres of an axle; the car's dark belly hides its middle.
        internal static BufferGeometry Tyres(Axle a) => (a != null ? new CylinderGeometry(0.34, 0.34, 1.96, 10).RotateZ(Math.PI / 2).Translate(0, a.r, a.z) : null);
        /// And one straight bar, front to back, for the two bumpers with their angled corners.
        internal static BufferGeometry Bumpers() => new BoxGeometry(1.72, 0.23, 4.78).Translate(0, 0.46, 0);
        /// The merged shapes of a kind of car, one a material, and its wheels: the same ones the driven cars have.
        static readonly Dictionary<string, (List<(string key, BufferGeometry geo)> body, List<Axle> axles)> bodies = new Dictionary<string, (List<(string, BufferGeometry)>, List<Axle>)>();
        static (List<(string key, BufferGeometry geo)> body, List<Axle> axles) Body(string type, bool police)
        {
            var name = $"car {type}{(police ? " police" : "")}";
            if (bodies.TryGetValue(name, out var had)) return had;
            var made = Models.Vehicles.Make(name, out var wheels);
            var body = new List<(string, BufferGeometry)>();
            foreach (var key in made.Keys)
            {
                var g = new BufferGeometry();
                g.SetAttribute("position", new BufferAttribute(made[key].At, 3));
                g.SetAttribute("normal", new BufferAttribute(made[key].Out, 3));
                g.SetAttribute("uv", new BufferAttribute(made[key].Uv, 2));
                body.Add((key, g));
            }
            return bodies[name] = (body, wheels.ConvertAll(w => new Axle { key = w.Key, r = w.R, z = w.Z }));
        }
        public static void StillCar(Batch b, BatchFrame f, StillCarsStillCar car)
        {
            var m = Mats();
            var paint = Toon(car.color);
            var one = new Batch();
            // What a car still shows from across the town; the rest of it is thinner than a pixel there.
            var bold = new JsSet<string>(new List<string> { "paint", "door", "glass", "glassDoor", "bumper", "rubber", "tail", "red", "blue" });
            var (body, axles) = Body(car.type ?? "sedan", car.police == true);
            foreach (var (key, geo) in body)
            {
                if (car.wreck == true && key.StartsWith("F:"))
                    continue;
                var part = key.Swap(new Regex(@"^[LRFB]:"), "");
                // The cabin's own walls and dashboard: nobody sees them through dark glass.
                if (part == "lining")
                    continue;
                Material mat = part == "paint" ? (Material)paint : part == "door" ? (Material)(car.police == true ? Toon(0xf2f2ee) : paint) : part == "head" && car.headOn == true ? m["headOn"] : m[part];
                BufferGeometry far = part == "bumper" ? Bumpers() : Tyres(axles.Find(a => key == $"{a.key}:rubber"));
                if (mat != null)
                    one.Add(mat, geo, 0, 0, 0, new AddOptions { small = !bold.Has(part), far = far });
            }
            // The traffic's wheel faces are a picture; here a hub with three bars does (one piece through both wheels).
            if (car.police != true)
            {
                foreach (var a in axles)
                {
                    if (car.wreck == true && a.key == "F")
                        continue;
                    one.Add(m["rim"], new CylinderGeometry(0.21, 0.21, 1.985, 12), 0, a.r, a.z, new AddOptions { rz = Math.PI / 2, far = new CylinderGeometry(0.21, 0.21, 1.985, 8) });
                    for (var i = 0; i < 3; i++)
                        one.Add(m["dark"], new BoxGeometry(1.995, 0.36, 0.04), 0, a.r, a.z, new AddOptions { rx = (i * Math.PI) / 3, small = true });
                }
            }
            one.Box(m["dark"], 1.62, 0.2, 4.1, 0, 0.27, 0);
            if (car.wreck == true)
            {
                foreach (var s in new List<double> { -1, 1 })
                    one.Box(m["blocks"], 0.4, 0.26, 0.45, s * 0.62, 0.13, 1.45);
            }
            one.MoveInto(b, new Matrix4().MakeRotationY(f.ry).SetPosition(f.x, f.y, f.z));
        }
    }

    public sealed class A
    {
        public double r;
        public double z;
    }

}
