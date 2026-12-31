using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Models;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.CarPaint
{
    /// The shapes of a vehicle, or of a part of one: one for each material, by its name, and its wheels.
    public sealed class CarShapes { public Table<BufferGeometry> parts; public List<Axle> axles; }

    /// The shapes of Cars/Models as the drawing code takes them, and how they are hung together.
    static class CarParts
    {
        static readonly Dictionary<string, CarShapes> known = new Dictionary<string, CarShapes>();

        /// Made once each: all cars share them, and whoever bends one makes a copy first. `name`: see `Vehicles.Names`.
        public static CarShapes Of(string name)
        {
            if (known.TryGetValue(name, out var had)) return had;
            var made = Vehicles.Make(name, out var axles) ?? throw new ArgumentException($"no such vehicle: {name}");
            var to = new CarShapes { parts = new Table<BufferGeometry>(), axles = new List<Axle>() };
            foreach (var key in made.Keys)
            {
                var s = made[key];
                to.parts[key] = new BufferGeometry()
                    .SetAttribute("position", new BufferAttribute(s.At, 3)).SetAttribute("normal", new BufferAttribute(s.Out, 3)).SetAttribute("uv", new BufferAttribute(s.Uv, 2));
            }
            if (axles != null) foreach (var a in axles) to.axles.Add(new Axle { key = a.Key, r = a.R, z = a.Z });
            return known[name] = to;
        }

        /// Puts `name` into `into`: one mesh a material. A key that is a colour (`#c4231c`) is a material of that colour; `cast` says
        /// which of them throw a shadow.
        public static void Put(string name, Object3D into, Table<Material> mats = null, Func<string, bool> cast = null)
        {
            foreach (var (key, geo) in Of(name).parts)
                Materials.MakeMesh(geo, mats?[key] ?? Materials.Std(Convert.ToInt32(key.Substring(1), 16)), new Vector3(), into, cast?.Invoke(key) == true);
        }

        /// The wheels of a car, one turning piece per axle (left and right together). Parts are built where they sit on the car; the
        /// pivot, `axle:F`, is the middle of the axle, and `road:F` around it lets the body rock while the wheels stay on the road.
        public static void HangAxles(Object3D car, List<Axle> axles, Action<Object3D, string> add)
        {
            foreach (var a in axles)
            {
                var pivot = new Group { name = $"axle:{a.key}" };
                pivot.position.Set(0, a.r, a.z);
                var parts = new Group();
                parts.position.Set(0, -a.r, -a.z);
                pivot.Add(parts);
                add(parts, a.key);
                var road = new Group { name = $"road:{a.key}" };
                // A dent would make a turning wheel wobble like an egg.
                parts.Traverse(o => o.userData["noDent"] = true);
                road.Add(pivot);
                car.Add(road);
            }
        }

        /// `F:rubber` belongs to an axle, `N:trim` goes with the bumper, `L:door` is a fixed front door: which, or a blank; and the rest.
        public static (char of, string part) Cut(string key) => key.Length > 1 && key[1] == ':' ? (key[0], key.Substring(2)) : (' ', key);

        /// The same number for the same words, always (sim: `hash`).
        public static uint Hash(string s)
        {
            var h = 2166136261u;
            foreach (var c in s) h = unchecked((h ^ c) * 16777619u);
            return h;
        }
    }
}
