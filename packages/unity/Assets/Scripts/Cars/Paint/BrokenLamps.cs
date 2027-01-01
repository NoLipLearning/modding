using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.Style;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.CarPaint
{
    using Mesh = PaidLeave.Three.Mesh;
    using Side = PaidLeave.Three.Side;

    public sealed class Lit
    {
        public double broken;
        /// Its own rear lamps, and how bright they are when it does not brake.
        public List<(MeshToonMaterial m, double rest)> tail;
        public bool brakes;
        /// What the cracks on the windscreen were drawn from.
        public string drawn = "";
        public Mesh cracks;
        /// How bright its beam is with both lamps.
        public double? beam;
    }
    public struct Says { public double broken, crack, from; public bool brakes; }

    /// How a car's broken lamps, its cracked windscreen and its brake lights look (Lamps.cs says which and when; carLamps.ts). The bits
    /// that fall out are the scene's own chips (`CarBits`). A window that is shot out is not made here: CarWindows.cs takes it out, and
    /// the cracks go with it.
    public static class BrokenLamps
    {
        static readonly int[] CLEAR = { 0xe8f0f4, 0xbfd0da };
        static readonly int[] RED = { 0xc4201a, 0x8a1410 };
        const double BRAKES = 9;
        /// Lamps lower than this belong to a corner; the strip up on the roof does not break with it.
        const double HIGH = 1.45;
        /// Panes a windscreen can be made of.
        static readonly HashSet<string> PANE = new HashSet<string> { "glass", "glassDoor", "tint", "tint2" };
        static readonly Material socket = Std(0x08090b, 0.9);
        static readonly Material shardFront = Std(0xb9c8d0, 0.2), shardRear = Std(0x7a1512, 0.4);
        static Material line;

        /// Everything that hangs straight on the car (not its wheels, doors and what lies loose).
        static List<Mesh> Parts(Object3D group)
        {
            var all = new List<Mesh>();
            foreach (var o in group.children) if (o is Mesh m && m.geometry != null) all.Add(m);
            return all;
        }

        /// Puts out one lamp: `n` is 0 front left, 1 front right, 2 rear left, 3 rear right.
        static void Smash(Object3D group, int n, bool falls)
        {
            bool front = n < 2;
            var side = n % 2 != 0 ? -1 : 1;
            var box = new Box3();
            foreach (var m in Parts(group))
            {
                if (CarPieces.Stuff(m) != (front ? "head" : "tail")) continue;
                bool Mine(double x, double y) => x * side > 0.25 && y < HIGH;
                var cut = CarPieces.Cut(m.geometry, (x, y, _) => Mine(x, y));
                if (cut == null) continue;
                // (The shape is shared with other cars, so this one goes on with its own.)
                m.geometry =
                    CarPieces.Cut(m.geometry, (x, y, _) => !Mine(x, y)) ??
                    new BufferGeometry().SetAttribute("position", new Float32BufferAttribute(new float[0], 3));
                var hole = new Mesh(cut, socket);
                hole.name = "broken lamp";
                hole.position.Copy(m.position);
                group.Add(hole);
                cut.ComputeBoundingBox();
                box.Union(cut.boundingBox);
            }
            if (box.IsEmpty()) return;
            Vector3 size = box.GetSize(new Vector3()), mid = box.GetCenter(new Vector3());
            var way = front ? 1 : -1;
            var face = (front ? box.max.z : box.min.z) + way * 0.004;
            // Teeth of glass that stayed in its edge, no two alike.
            var teeth = new List<double>();
            for (var i = 0; i < 7; i++)
            {
                var low = i % 2 == 0;
                var x = mid.x + ((i + 0.5) / 7 - 0.5) * size.x;
                double edge = low ? box.min.y : box.max.y, len = size.y * (0.22 + ((i * 37 + n * 11) % 10) * 0.035);
                var w = size.x / 11;
                var corners = new[] { x - w, edge, x + w, edge, x + w * (((i * 5) % 3) - 1), edge + (low ? len : -len) };
                // (Seen from in front its corners go round one way, seen from behind the other.)
                var order = low == front ? new[] { 0, 1, 2 } : new[] { 1, 0, 2 };
                foreach (var k in order) { teeth.Add(corners[k * 2]); teeth.Add(corners[k * 2 + 1]); teeth.Add(face); }
            }
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(teeth, 3));
            g.ComputeVertexNormals();
            var left = new Mesh(g, front ? shardFront : shardRear);
            left.name = "broken lamp";
            group.Add(left);
            var bits = CarBits.Throw;
            if (!falls || bits == null) return;
            group.UpdateMatrixWorld();
            var from = group.LocalToWorld(new Vector3(mid.x, mid.y, face));
            var to = group.LocalToWorld(new Vector3(mid.x + side * 0.3, mid.y + 0.25, face + way)).Sub(from).Normalize();
            var seed = (int)Js.Round((from.x * 31 + from.z * 17) * 10) + n;
            bits(from, to, 12, seed, front ? CLEAR : new[] { RED[0], RED[1], CLEAR[0] }, true, 1.8, 0.8, true, "glass");
        }

        /// The faces of the windscreen as it is now, bent or not, three corners each.
        static List<Vector3[]> Windscreen(Object3D group)
        {
            var @out = new List<Vector3[]>();
            var n = new Vector3();
            foreach (var m in Parts(group))
            {
                if (!PANE.Contains(CarPieces.Stuff(m)) || m.userData.ContainsKey("door")) continue;
                m.UpdateMatrix();
                var all = m.geometry.index != null ? m.geometry.ToNonIndexed() : m.geometry;
                var pos = all.GetAttribute("position");
                for (var i = 0; i + 2 < pos.count; i += 3)
                {
                    var t = new Vector3[3];
                    for (var k = 0; k < 3; k++) t[k] = new Vector3().FromBufferAttribute(pos, i + k).ApplyMatrix4(m.matrix);
                    n.CrossVectors(t[1].Clone().Sub(t[0]), t[2].Clone().Sub(t[0]));
                    var area = n.Length() / 2;
                    n.Normalize();
                    // It looks forwards and up, and is large. (A pane that was shot out has no size at all.)
                    if (area < 0.03 || n.z < 0.3 || Math.Abs(n.x) > 0.4) continue;
                    if (t[0].z + t[1].z + t[2].z < 1) continue;
                    @out.Add(t);
                }
            }
            return @out;
        }

        /// Cracks from one spot, like a spider's web: the more, the longer and closer.
        static Mesh Crack(Object3D group, double how, double side)
        {
            var faces = Windscreen(group);
            if (faces.Count == 0) return null;
            var box = new Box3();
            foreach (var t in faces) foreach (var v in t) box.ExpandByPoint(v);
            Vector3 size = box.GetSize(new Vector3()), mid = box.GetCenter(new Vector3());
            // The glass at a spot seen from in front, or null beside it.
            Vector3 On(double x, double y)
            {
                foreach (var t in faces)
                {
                    Vector3 a = t[0], b = t[1], c = t[2];
                    var whole = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
                    if (Math.Abs(whole) < 1e-5) continue;
                    var u = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / whole;
                    var v = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / whole;
                    if (u < 0 || v < 0 || u + v > 1) continue;
                    var n = new Vector3().CrossVectors(b.Clone().Sub(a), c.Clone().Sub(a)).Normalize();
                    return new Vector3(x, y, a.z + (b.z - a.z) * u + (c.z - a.z) * v).AddScaledVector(n, 0.006);
                }
                return null;
            }
            var corners = new List<double>();
            void Draw(double x0, double y0, double x1, double y1, double w)
            {
                Vector3 a = On(x0, y0), b = On(x1, y1);
                if (a == null || b == null) return;
                var len = Js.Or(Js.Hypot(x1 - x0, y1 - y0), 1);
                double ox = ((y0 - y1) / len) * w, oy = ((x1 - x0) / len) * w;
                // (Down the slope of the glass, so that it lies in it.)
                var lean = size.z / size.y;
                double[] At(Vector3 v, double k) => new[] { v.x + ox * k, v.y + oy * k, v.z - oy * k * lean };
                double[] p = At(a, 1), q = At(a, -1), r = At(b, -1), s = At(b, 1);
                foreach (var corner in new[] { p, q, r, p, r, s }) corners.AddRange(corner);
            }
            double Dice(double n)
            {
                var v = Math.Sin(n * 127.1 + side * 31.7) * 43758.5453;
                return v - Math.Floor(v);
            }
            double cx = mid.x + side * size.x * 0.3, cy = mid.y - size.y * 0.12;
            var rays = (int)Js.Round(7 + how * 8);
            var reach = size.x * (0.16 + how * 0.7);
            const int STEPS = 9;
            var web = new List<List<(double x, double y)>>();
            for (var i = 0; i < rays; i++)
            {
                var a = ((i + Dice(i) * 0.7) / rays) * Math.PI * 2;
                double x = cx, y = cy;
                var ray = new List<(double x, double y)> { (x, y) };
                var step = (reach * (0.55 + Dice(i + 50) * 0.45)) / STEPS;
                for (var k = 0; k < STEPS; k++)
                {
                    a += (Dice(i * 13 + k) - 0.5) * 0.5;
                    double nx = x + Math.Cos(a) * step, ny = y + Math.Sin(a) * step;
                    Draw(x, y, nx, ny, 0.0055 * (1 - (double)k / (STEPS + 3)));
                    (x, y) = (nx, ny);
                    ray.Add((x, y));
                }
                web.Add(ray);
            }
            // From ray to ray, in rings that do not close everywhere.
            for (var ring = 1; ring < 2 + how * 4; ring++)
                for (var i = 0; i < rays; i++)
                {
                    if (Dice(ring * 71 + i) > 0.72) continue;
                    var p = web[i][ring];
                    var q = web[(i + 1) % rays][ring];
                    Draw(p.x, p.y, q.x, q.y, 0.0035);
                }
            if (corners.Count == 0) return null;
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(corners, 3));
            g.ComputeVertexNormals();
            line ??= ToonUnique(new ToonOpts { color = 0xe6eef2, raw = true, transparent = true, opacity = 0.8, depthWrite = false, side = Side.Double });
            var m = new Mesh(g, line);
            m.name = "cracks";
            m.userData["noDent"] = true;
            m.renderOrder = 1;
            return m;
        }

        /// The rear lamps of this car alone: an ambulance shares them with every other.
        static List<(MeshToonMaterial m, double rest)> Own(Object3D group)
        {
            var mine = new Dictionary<Material, MeshToonMaterial>();
            var values = new List<MeshToonMaterial>();
            foreach (var m in Parts(group))
            {
                if (CarPieces.Stuff(m) != "tail") continue;
                var was = m.material;
                if (!mine.ContainsKey(was))
                {
                    var copy = (MeshToonMaterial)was.Clone();
                    mine[was] = copy;
                    values.Add(copy);
                }
                m.material = mine[was];
            }
            return values.Count > 0 ? values.ConvertAll(m => (m, rest: m.emissiveIntensity)) : null;
        }

        /// One picture of one car. `bent` changes when its shape or its windows do.
        public static Lit Lit(Object3D group, Lit was, Says says, string bent)
        {
            var l = was ?? new Lit();
            if (says.broken != l.broken)
            {
                // (A car that comes with broken lamps lost their glass long ago.)
                for (var n = 0; n < 4; n++) if ((((Js.Int(says.broken) & ~Js.Int(l.broken)) >> n) & 1) != 0) Smash(group, n, was != null);
                l.broken = says.broken;
            }
            if (says.brakes != l.brakes)
            {
                l.tail ??= Own(group);
                if (l.tail != null) foreach (var (m, rest) in l.tail) m.emissiveIntensity = says.brakes ? Math.Max(BRAKES, rest) : rest;
                l.brakes = says.brakes;
            }
            var cracked = says.crack != 0 && !double.IsNaN(says.crack);
            var key = cracked ? $"{Js.Str(says.crack)} {bent}" : "";
            // (`stale`: the glass under them was bent since, see `CarDents`.)
            if (key != l.drawn || l.cracks != null && l.cracks.userData.ContainsKey("stale"))
            {
                l.drawn = key;
                l.cracks?.RemoveFromParent();
                l.cracks?.geometry.Dispose();
                l.cracks = cracked ? Crack(group, says.crack, says.from) : null;
                if (l.cracks != null) group.Add(l.cracks);
            }
            // The one beam of a patrol car comes out of the lamp that is left.
            var beam = Js.Int(l.broken) & 3;
            foreach (var o in group.children)
            {
                if (!(o is SpotLight s)) continue;
                l.beam ??= s.intensity;
                s.position.x = beam == 1 ? -0.6 : beam == 2 ? 0.6 : 0;
                s.intensity = beam == 3 ? 0 : l.beam.Value * (beam != 0 ? 0.55 : 1);
            }
            return l;
        }
    }
}
