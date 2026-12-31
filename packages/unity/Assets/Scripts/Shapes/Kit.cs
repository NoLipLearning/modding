using System;
using System.Collections.Generic;

namespace PaidLeave.Shapes
{
    /// A pair of wheels that turns: its parts are kept under `Key:material`, its middle is `R` up and at `Z`.
    public readonly struct Axle
    {
        public readonly string Key;
        public readonly double R, Z;
        public Axle(string key, double r, double z) { Key = key; R = r; Z = z; }
    }

    /// A bag of baked parts, put together per material: a car is a handful of shapes (one a material) instead of a few
    /// hundred boxes, and every car of its kind shares them.
    public sealed class Kit
    {
        readonly List<string> keys = new List<string>();
        readonly Dictionary<string, List<Solid>> parts = new Dictionary<string, List<Solid>>();
        public readonly List<Axle> Axles = new List<Axle>();
        string on = "";

        public static P3 V(double x, double y, double z) => new P3(x, y, z);
        /// The right (-1) and the left (1) of a car.
        public static readonly int[] Sides = { -1, 1 };

        /// Whatever `draw` adds belongs to a pair of wheels and turns with them.
        public void Axle(string key, double r, double z, Action draw)
        {
            if (!Axles.Exists(a => a.Key == key)) Axles.Add(new Axle(key, r, z));
            Under($"{key}:", draw);
        }
        /// Whatever `draw` adds goes where the bumper goes, should that ever come off: kept under `N:material`.
        public void Bumper(Action draw) => Under("N:", draw);
        void Under(string name, Action draw) { on = name; draw(); on = ""; }

        public void Put(string key, Solid s)
        {
            key = on + key;
            if (!parts.TryGetValue(key, out var list)) { keys.Add(key); parts[key] = list = new List<Solid>(); }
            list.Add(s.Loose());
        }
        public void Put(string key, Solid s, Place at) => Put(key, s.Loose().Move(at));

        public void Box(string key, double w, double h, double d, double x, double y, double z, double rx = 0, double ry = 0, double rz = 0) =>
            Put(key, Solid.Box(w, h, d), Place.Set(x, y, z, rx, ry, rz));
        /// A cylinder whose axis runs along x (a wheel) unless `rz` says otherwise.
        public void Cyl(string key, double r, double h, int seg, double x, double y, double z, double rx = 0, double ry = 0, double rz = Math.PI / 2) =>
            Put(key, Solid.Cylinder(r, r, h, seg), Place.Set(x, y, z, rx, ry, rz));
        /// A box from point `a` to point `b` (pillars).
        public void Strut(string key, P3 a, P3 b, double w, double d) =>
            Put(key, Solid.Box(w, d, (b - a).Length), Place.Along((b - a).Unit, (a + b) * 0.5));
        /// A flat four-sided face, wound so it faces the way `to` points.
        public void Quad(string key, P3 a, P3 b, P3 c, P3 d, P3 to)
        {
            var l = P3.Dot(P3.Cross(b - a, c - a), to) >= 0 ? new[] { a, b, c, a, c, d } : new[] { a, c, b, a, d, c };
            var s = new Solid { At = new float[18], Uv = new float[12] };
            for (var i = 0; i < 6; i++) { s.At[i * 3] = (float)l[i].X; s.At[i * 3 + 1] = (float)l[i].Y; s.At[i * 3 + 2] = (float)l[i].Z; }
            Put(key, s.Smooth());
        }

        /// One shape for each material, in the order they first came up. The bag is empty then.
        public Built Build()
        {
            var to = new Built();
            foreach (var k in keys) to.Add(k, Solid.Together(parts[k]));
            keys.Clear();
            parts.Clear();
            return to;
        }
    }

    /// What came out of a bag: a shape for each material, in order.
    public sealed class Built
    {
        public readonly List<string> Keys = new List<string>();
        readonly Dictionary<string, Solid> by = new Dictionary<string, Solid>();
        public Solid this[string key] => by[key];
        public void Add(string key, Solid s) { Keys.Add(key); by.Add(key, s); }
    }
}
