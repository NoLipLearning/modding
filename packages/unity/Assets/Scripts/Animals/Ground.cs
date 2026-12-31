using System;
using System.Collections.Generic;
using static PaidLeave.Animals.Sums;

namespace PaidLeave.Animals
{
    /// The ground of the level, its walls and the cars, as far as an animal that walks or falls meets them. The browser hands
    /// the level over once and the cars with every picture in which an animal lies about.
    public sealed class Ground
    {
        struct Area
        {
            public double x0, x1, z0, z1;
            public bool Holds(double x, double z) => x > x0 && x < x1 && z > z0 && z < z1;
        }
        struct Hump { public double x, z, rx, rz, h; }
        /// A box of the level: its middle and half its size.
        public struct Box
        {
            public double x, y, z, hx, hy, hz;
        }
        /// A car: its middle, its outline from the side (ahead of the middle, height) and half its width low down and at the roof.
        public sealed class Car
        {
            public double x, z, yaw, speed, low, high, along, sin, cos;
            public double[] line = Array.Empty<double>();
        }

        /// How far below the streets the sea lies (m).
        const double Sea = -1.1;
        public bool Hilly { get; private set; }
        bool roofed, grid;
        double drop, gridX, gridZ, cell;
        Area roof;
        Area[] water = Array.Empty<Area>(), piers = Array.Empty<Area>();
        Hump[] humps = Array.Empty<Hump>();
        int rows, cols;
        double[] heights = Array.Empty<double>();

        const double Square = 6;
        readonly Dictionary<long, Box[]> walls = new Dictionary<long, Box[]>();
        static readonly Box[] nothing = Array.Empty<Box>();
        public readonly List<Car> Cars = new List<Car>();
        readonly List<Car> spare = new List<Car>();

        /// `a` from `i`: 0 for flat ground. Or 1, then whether there is a roof (its area and how far down the street is), the water
        /// and the piers (how many, their areas), the humps (how many; x, z, rx, rz, h) and the grid (columns, rows, x, z, cell, heights).
        public void Level(double[] a, int i)
        {
            Hilly = a[i++] != 0;
            if (!Hilly) return;
            Area Next()
            {
                var r = new Area { x0 = a[i], x1 = a[i + 1], z0 = a[i + 2], z1 = a[i + 3] };
                i += 4;
                return r;
            }
            roofed = a[i++] != 0;
            roof = Next();
            drop = a[i++];
            water = new Area[(int)a[i++]];
            for (var k = 0; k < water.Length; k++) water[k] = Next();
            piers = new Area[(int)a[i++]];
            for (var k = 0; k < piers.Length; k++) piers[k] = Next();
            humps = new Hump[(int)a[i++]];
            for (var k = 0; k < humps.Length; k++, i += 5) humps[k] = new Hump { x = a[i], z = a[i + 1], rx = a[i + 2], rz = a[i + 3], h = a[i + 4] };
            cols = (int)a[i++];
            rows = (int)a[i++];
            grid = cols > 0;
            (gridX, gridZ, cell) = (a[i], a[i + 1], a[i + 2]);
            heights = new double[cols * rows];
            Array.Copy(a, i + 3, heights, 0, heights.Length);
        }

        /// The level's boxes: how many, each one (x, y, z, hx, hy, hz), then the squares of ground: how many, and for each its key, how
        /// many boxes stand near it and which.
        public void Walls(double[] a, int i)
        {
            walls.Clear();
            var all = new Box[(int)a[i++]];
            for (var k = 0; k < all.Length; k++, i += 6) all[k] = new Box { x = a[i], y = a[i + 1], z = a[i + 2], hx = a[i + 3], hy = a[i + 4], hz = a[i + 5] };
            var squares = (int)a[i++];
            for (var k = 0; k < squares; k++)
            {
                var key = (long)a[i++];
                var here = new Box[(int)a[i++]];
                for (var n = 0; n < here.Length; n++) here[n] = all[(int)a[i++]];
                walls[key] = here;
            }
        }
        public Box[] WallsBy(double x, double z) => walls.TryGetValue((long)Floor(x / Square) * 4096 + (long)Floor(z / Square), out var here) ? here : nothing;

        /// The cars of this picture: how many, and for each x, z, yaw, speed, low, high, along, how many points its outline has and those.
        public int Traffic(double[] a, int i)
        {
            spare.AddRange(Cars);
            Cars.Clear();
            var n = (int)a[i++];
            for (var k = 0; k < n; k++)
            {
                Car c;
                if (spare.Count > 0) { c = spare[spare.Count - 1]; spare.RemoveAt(spare.Count - 1); }
                else c = new Car();
                (c.x, c.z, c.yaw, c.speed, c.low, c.high, c.along) = (a[i], a[i + 1], a[i + 2], a[i + 3], a[i + 4], a[i + 5], a[i + 6]);
                (c.sin, c.cos) = (Sin(c.yaw), Cos(c.yaw));
                var points = (int)a[i + 7] * 2;
                if (c.line.Length != points) c.line = new double[points];
                Array.Copy(a, i + 8, c.line, 0, points);
                i += 8 + points;
                Cars.Add(c);
            }
            return i;
        }

        /// How high the ground is (m).
        public double Height(double x, double z)
        {
            if (!Hilly) return 0;
            if (roofed)
            {
                if (!(x >= roof.x0 && x <= roof.x1 && z >= roof.z0 && z <= roof.z1) && drop != 0) return -drop;
            }
            else if (OverWater(x, z)) return Sea;
            double y = 0;
            foreach (var k in humps)
            {
                double u = (x - k.x) / k.rx, v = (z - k.z) / k.rz, d = 1 - u * u - v * v;
                if (d > 0) y += k.h * d * d;
            }
            return grid ? y + Grid(x, z) : y;
        }
        bool OverWater(double x, double z)
        {
            var wet = false;
            foreach (var a in water) wet |= a.Holds(x, z);
            if (!wet) return false;
            foreach (var a in piers) if (a.Holds(x, z)) return false;
            return true;
        }
        double Grid(double x, double z)
        {
            double u = (x - gridX) / cell, v = (z - gridZ) / cell;
            if (!(u >= 0 && v >= 0 && u <= cols - 1 && v <= rows - 1)) return 0;
            int i = (int)Min(cols - 2, Floor(u)), j = (int)Min(rows - 2, Floor(v));
            double a = u - i, b = v - j;
            int near = j * cols + i, far = near + cols;
            return (heights[near] * (1 - a) + heights[near + 1] * a) * (1 - b) + (heights[far] * (1 - a) + heights[far + 1] * a) * b;
        }

        /// How an animal on its feet leans with the hill under it: over the length of its body, not one spot.
        public Turn Slope(double x, double z, double reach) => Turn.Between(V3.Up, new V3(
            Height(x - reach, z) - Height(x + reach, z),
            2 * reach,
            Height(x, z - reach) - Height(x, z + reach)).Unit);
    }

    /// The ground round a spot, in an animal's own lengths and counted from that spot.
    public struct Floors
    {
        readonly Ground ground;
        readonly double x, z, size, at;
        public Floors(Ground ground, double x, double z, double size)
        {
            this.ground = ground.Hilly ? ground : null;
            (this.x, this.z, this.size) = (x, z, size);
            at = ground.Height(x, z);
        }
        public double At(double px, double pz) => ground == null ? 0 : (ground.Height(x + px * size, z + pz * size) - at) / size;
    }

    /// What a falling animal's loose body runs into: the cars in the shape they are drawn in, and the boxes of the level.
    public sealed class Meets
    {
        /// One loose point, or something as small.
        public struct Loose
        {
            public double x, y, z, vx, vy, vz;
        }
        /// Lower than this the car's nose goes over it (m).
        const double Under = 0.42;
        const double Rub = 0.02;
        /// The curve of a fast car's nose sends it up no harder than this (m/s).
        const double UpMost = 5.6;
        /// Bounce off sheet metal, and the most a point is moved out of it at once.
        const double Spring = 0.28, Push = 0.16;

        readonly Ground ground;
        readonly double fromX, fromZ, size, foot;
        readonly List<Ground.Car> cars = new List<Ground.Car>();
        readonly List<Ground.Box> boxes = new List<Ground.Box>();
        bool low;

        public Meets(Ground ground, double x, double z, double size)
        {
            this.ground = ground;
            (fromX, fromZ, this.size) = (x, z, size);
            foot = ground.Height(x, z);
        }

        /// Once a picture. True: a moving car is upon it, so it must not sleep.
        public bool Look(double x, double z, double y, bool awake)
        {
            double wx = fromX + x * size, wz = fromZ + z * size, wy = foot + y * size;
            cars.Clear();
            boxes.Clear();
            var going = false;
            foreach (var c in ground.Cars)
                if (Hypot(c.x - wx, c.z - wz) < c.along + 1.6)
                {
                    cars.Add(c);
                    going |= Abs(c.speed) > 0.3;
                }
            low = y * size < Under;
            if (awake)
                foreach (var s in ground.WallsBy(wx, wz))
                    if (Abs(s.x - wx) < s.hx + 1.2 && Abs(s.z - wz) < s.hz + 1.2 && Abs(s.y - wy) < s.hy + 1) boxes.Add(s);
            return going;
        }

        /// Once a small step. `h`: how long that is; `left`: how much of the picture is still to come (s).
        public void Meet(double[] p, double[] o, double[] r, double h, double left)
        {
            if (cars.Count == 0 && boxes.Count == 0) return;
            var v = size / h;
            for (var i = 0; i < r.Length; i++)
            {
                int a = i * 3, n = a + 1, d = a + 2;
                var ball = r[i] * size;
                Loose b;
                b.x = fromX + p[a] * size;
                b.z = fromZ + p[d] * size;
                // Counted from the ground, like the cars here: the hill is put under both when they are drawn.
                b.y = p[n] * size;
                b.vx = (p[a] - o[a]) * v;
                b.vy = (p[n] - o[n]) * v;
                b.vz = (p[d] - o[d]) * v;
                var hit = false;
                if (!(low && b.y < Under))
                    foreach (var c in cars)
                    {
                        var back = left * c.speed;
                        if (!OnCar(c, c.x - c.sin * back, c.z - c.cos * back, ref b, ball)) continue;
                        hit = true;
                        b.vy = Min(b.vy, UpMost);
                        double cx = c.sin * c.speed, cz = c.cos * c.speed;
                        b.vx += (cx - b.vx) * Rub;
                        b.vz += (cz - b.vz) * Rub;
                    }
                foreach (var s in boxes) hit = OffBox(s, ref b, ball, h, foot) || hit;
                if (!hit) continue;
                p[a] = (b.x - fromX) / size;
                p[n] = b.y / size;
                p[d] = (b.z - fromZ) / size;
                o[a] = p[a] - b.vx / v;
                o[n] = p[n] - b.vy / v;
                o[d] = p[d] - b.vz / v;
            }
        }

        /// How deep a ball at (lx, ly, lz) in the car's own frame is in the metal, and the way out.
        static double Touch(Ground.Car c, double lx, double ly, double lz, double r, out V3 way)
        {
            var line = c.line;
            var n = line.Length / 2;
            double best = double.PositiveInfinity, bz = 0, by = 1;
            var inside = false;
            for (var i = 0; i < n; i++)
            {
                double az = line[i * 2], ay = line[i * 2 + 1];
                var last = i == n - 1;
                var e = last ? 0 : i + 1;
                double ez = line[e * 2], ey = line[e * 2 + 1];
                if (ay > ly != ey > ly && lz < (ez - az) * (ly - ay) / (ey - ay) + az) inside = !inside;
                // The floor pan: nobody is pushed out through it.
                if (last) continue;
                double dz = ez - az, dy = ey - ay;
                var k = Min(1, Max(0, ((lz - az) * dz + (ly - ay) * dy) / (dz * dz + dy * dy)));
                double oz = lz - (az + dz * k), oy = ly - (ay + dy * k);
                var d = Hypot(oz, oy);
                if (d >= best) continue;
                best = d;
                // Square on to the panel, or away from its corner.
                var l = Hypot(dz, dy);
                if (d < 1e-6 || (k > 0 && k < 1)) (bz, by) = (dy / l, -dz / l);
                else (bz, by) = (oz / d, oy / d);
                if ((k == 0 || k == 1) && oz * (dy / l) + oy * (-dz / l) < 0 && d >= 1e-6) (bz, by) = (-bz, -by);
            }
            var top = Min(1, Max(0, (ly - 1) / 0.5));
            var wide = c.low + (c.high - c.low) * top;
            var flank = wide + r - Abs(lx);
            var over = (inside ? best : -best) + r;
            if (flank < over)
            {
                way = new V3(lx < 0 ? -1 : 1, 0, 0);
                return flank;
            }
            way = new V3(0, by, bz);
            return over;
        }

        /// A ball against one car's metal, the car being at (x, z) at that moment. True: it touches.
        static bool OnCar(Ground.Car c, double x, double z, ref Loose b, double r)
        {
            double dx = b.x - x, dz = b.z - z;
            if (Abs(dx) + Abs(dz) > c.along * 2 + 1) return false;
            double s = c.sin, k = c.cos;
            var depth = Touch(c, dx * k - dz * s, b.y, dx * s + dz * k, r, out var t);
            if (depth <= 0) return false;
            double nx = t.x * k + t.z * s, nz = t.z * k - t.x * s, ny = t.y;
            double vx = b.vx - s * c.speed, vy = b.vy, vz = b.vz - k * c.speed;
            var into = vx * nx + vy * ny + vz * nz;
            if (into < 0)
            {
                var hop = into * (1 + (into < -1.5 ? Spring : 0));
                vx -= nx * hop;
                vy -= ny * hop;
                vz -= nz * hop;
            }
            b.vx = vx + s * c.speed;
            b.vy = vy;
            b.vz = vz + k * c.speed;
            var move = Min(Push, depth);
            b.x += nx * move;
            b.y += ny * move;
            b.z += nz * move;
            return true;
        }

        /// Out of the side of a box it came in by, with a small bounce.
        static bool OffBox(in Ground.Box s, ref Loose b, double r, double h, double foot)
        {
            var at = new V3(b.x, b.y, b.z);
            var speed = new V3(b.vx, b.vy, b.vz);
            var mid = new V3(s.x, s.y - foot, s.z);
            var half = new V3(s.hx, s.hy, s.hz);
            var best = double.PositiveInfinity;
            var way = -1;
            double side = 1;
            for (var k = 0; k < 3; k++)
            {
                var off = at[k] - mid[k];
                var was = off - speed[k] * h;
                var room = half[k] + r;
                var deep = room - Abs(off);
                if (deep <= 0) return false;
                double sign = was < 0 ? -1 : 1;
                // The side it was still clear of a moment ago is the one it came in by.
                var cost = Abs(was) >= room - 0.02 ? deep - 9 : room - off * sign;
                if (cost < best) (best, way, side) = (cost, k, sign);
            }
            if (way < 0) return false;
            at[way] = mid[way] + side * (half[way] + r);
            if (speed[way] * side < 0) speed[way] *= -0.3;
            for (var k = 0; k < 3; k++) if (k != way) speed[k] *= 0.985;
            (b.x, b.y, b.z, b.vx, b.vy, b.vz) = (at.x, at.y, at.z, speed.x, speed.y, speed.z);
            return true;
        }
    }
}
