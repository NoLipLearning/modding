using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.CarPaint
{
    using Mesh = PaidLeave.Three.Mesh;

    /// Pushes a car's panels in where it was hit (dents.ts; the sums themselves are `PanelDents` for a car and `Metal` for the tall ones).
    /// Every mesh gets its own copy of its shape, so other cars built from the same parts stay straight. An ambulance or a fire engine is
    /// bent beside the picture, on a thread of its own, and shows it a few pictures later. With `Smash.On` every car is, by `Folds`.
    public sealed class CarDents
    {
        sealed class Part { public Mesh mesh; public BufferGeometry was; public string[] names; public Metal metal; public Matrix4 to; }
        sealed class Job { public Object3D car; public float[] hits; public double half; public List<Part> parts; public Task work; public int left = LATER; }
        /// So many pictures after the hit the new metal is there: always as many, so that a film of it comes out the same.
        const int LATER = 4;
        readonly List<Job> jobs = new List<Job>();

        sealed class Sheet { public Mesh mesh; public BufferGeometry was; public Matrix4 to; public Folds folds; }
        /// A hard crash: the shapes that are being folded, and all meshes the car had then.
        sealed class Wreck { public Object3D car; public Creases how; public List<(double x, double z, double deep)> dents; public List<Sheet> sheets; public HashSet<Mesh> seen; public Task work; public int left = LATER; }
        readonly List<Wreck> wrecks = new List<Wreck>();

        /// Every mesh of the car that can bend, and where it sits on the car.
        static void Each(Object3D car, Action<Mesh, Matrix4> with)
        {
            car.UpdateMatrixWorld(true);
            var home = car.matrixWorld.Clone().Invert();
            car.Traverse(o =>
            {
                if (o is Mesh m && !(o is InstancedMesh) && !o.userData.ContainsKey("noDent") && m.geometry?.GetAttribute("position") != null) with(m, home.Clone().Multiply(m.matrixWorld));
            });
        }
        static void Wear(Mesh m, BufferGeometry geo)
        {
            geo.boundingBox = null;
            geo.ComputeBoundingSphere();
            m.geometry = geo;
            m.userData["ownShape"] = true;
        }

        /// `bigHalf`: half the length of a tall one, null for an ordinary car.
        public void Hit(Object3D car, List<VehicleDents> dents, double? bigHalf)
        {
            if (bigHalf is { } half) { Tall(car, dents, half); return; }
            var hits = dents.ConvertAll(d => (d.x, d.z, d.deep)).ToArray();
            Each(car, (m, to) =>
            {
                var back = to.Clone().Invert();
                BufferGeometry geo = null;
                BufferAttribute at = m.geometry.GetAttribute("position"), new_ = null;
                var v = new Vector3();
                for (var i = 0; i < at.count; i++)
                {
                    v.Set(at.GetX(i), at.GetY(i), at.GetZ(i)).ApplyMatrix4(to);
                    var p = PanelDents.Bend(new ShotPoint(v.x, v.y, v.z), hits);
                    if (p.X == v.x && p.Y == v.y && p.Z == v.z) continue;
                    if (geo == null) new_ = (geo = m.geometry.Clone()).GetAttribute("position");
                    v.Set(p.X, p.Y, p.Z).ApplyMatrix4(back);
                    new_.SetXYZ(i, v.x, v.y, v.z);
                }
                if (geo == null) return;
                geo.ComputeVertexNormals();
                Wear(m, geo);
            });
        }

        /// Could a hit reach it? Its box on the car against where the metal bends and is cut, with a little to spare.
        static bool Near(BufferGeometry shape, Matrix4 to, List<VehicleDents> dents, double half)
        {
            var at = shape.GetAttribute("position");
            Vector3 v = new Vector3(), min = new Vector3().SetScalar(double.PositiveInfinity), max = new Vector3().SetScalar(double.NegativeInfinity);
            for (var i = 0; i < at.count; i++) { v.Set(at.GetX(i), at.GetY(i), at.GetZ(i)).ApplyMatrix4(to); min.Min(v); max.Max(v); }
            static double Out(double x, double a, double b) => Math.Max(0, Math.Max(a - x, x - b));
            foreach (var d in dents)
                if (Math.Abs(d.z) > half - 0.5) { if ((d.z > 0 ? max.z : -min.z) > half - 1.3) return true; }
                else if (v.Set(Out(d.x, min.x, max.x), Out(0.95, min.y, max.y), Out(d.z, min.z, max.z)).Length() < 1.2) return true;
            return false;
        }

        static Part Made(Mesh m, Matrix4 to, float[] hits, double half)
        {
            var was = m.geometry;
            var names = new List<string>(was.attributes.Keys);
            names.Remove("position");
            var metal = new Metal(was.GetAttribute("position").array, was.index?.array, (double[])to.elements.Clone(), (double[])to.Clone().Invert().elements.Clone(), hits, half);
            foreach (var n in names) metal.Has(was.GetAttribute(n).array, was.GetAttribute(n).itemSize);
            return new Part { mesh = m, was = was, names = names.ToArray(), metal = metal, to = to };
        }

        void Tall(Object3D car, List<VehicleDents> dents, double half)
        {
            // Hit again before the last hit shows: that one first.
            foreach (var j in jobs.FindAll(j => j.car == car)) Finish(j);
            var hits = new float[dents.Count * 3];
            for (var i = 0; i < dents.Count; i++) (hits[i * 3], hits[i * 3 + 1], hits[i * 3 + 2]) = ((float)dents[i].x, (float)dents[i].z, (float)dents[i].deep);
            var parts = new List<Part>();
            Each(car, (m, to) =>
            {
                var was = m.geometry;
                if (!Near(was, to, dents, half)) return;
                parts.Add(Made(m, to, hits, half));
            });
            jobs.Add(new Job { car = car, hits = hits, half = half, parts = parts, work = Task.Run(() => { foreach (var p in parts) p.metal.Bend(); }) });
        }

        void Finish(Job j)
        {
            jobs.Remove(j);
            j.work.Wait();
            foreach (var was in j.parts)
            {
                var p = was;
                // (Something was cut off it in the meantime: what is left is bent now.)
                if (p.mesh.geometry != p.was) (p = Made(p.mesh, p.to, j.hits, j.half)).metal.Bend();
                var n = p.metal.corners;
                if (n == 0) continue;
                BufferAttribute Take(int which) => new BufferAttribute(p.metal.made[which].all, p.metal.made[which].size);
                // Cut finer it has other corners, all of it new; otherwise only its places and normals are.
                var geo = n < 0 ? new BufferGeometry() : p.was.Clone();
                geo.SetAttribute("position", Take(0));
                if (n < 0) for (var k = 0; k < p.names.Length; k++) geo.SetAttribute(p.names[k], Take(k + 1));
                geo.SetAttribute("normal", Take(n < 0 ? p.names.Length + 1 : 1));
                Wear(p.mesh, geo);
            }
        }

        // ---- with `Smash.On` ----

        static List<(double, double, double)> Bare(List<VehicleDents> dents) => dents.ConvertAll(d => (d.x, d.z, d.deep));
        static Sheet Flat(Mesh m, Matrix4 to, Creases how)
        {
            var was = m.geometry;
            // (A window is taken out by the numbers of its corners, a shape of several paints is painted by them: those are not cut finer, nor is the shadow under it.)
            var folds = new Folds(was.index?.array, (double[])to.elements.Clone(), (double[])to.Clone().Invert().elements.Clone(), how, was.groups.Count > 0 || Pane(m, how) || m.name == "shade", was is PlaneGeometry || m.userData.ContainsKey("sheet"), Proud(CarPieces.Stuff(m)));
            foreach (var (name, a) in was.attributes) folds.Has(name, a.array, a.itemSize);
            return new Sheet { mesh = m, was = was, to = to, folds = folds };
        }
        /// What lies on what at the ends of a car: the sheet metal, dark holes in it, then lamps and bright work.
        static double Proud(string stuff) => stuff switch { "paint" => 0, "white" => 0, "door" => 0, "" => 0, "dark" => 0.014, "trim" => 0.014, "bumper" => 0.014, _ => 0.03 };
        static bool Pane(Mesh m, Creases how) => how.panes && CarWindows.IsGlass(CarPieces.Stuff(m));

        /// A hard crash: every car folds beside the picture. `kind`: see `Creases.Of`.
        public void Fold(Object3D car, List<VehicleDents> dents, string kind)
        {
            foreach (var j in wrecks.FindAll(j => j.car == car)) Finish(j);
            var w = new Wreck { car = car, how = Creases.Of(kind), dents = Bare(dents), sheets = new List<Sheet>(), seen = new HashSet<Mesh>() };
            Each(car, (m, to) =>
            {
                // (A window may be shot out while this is worked out: it waits, it is only a few corners.)
                if (Pane(m, w.how)) return;
                w.seen.Add(m);
                w.sheets.Add(Flat(m, to, w.how));
            });
            w.work = Task.Run(() => Parallel.ForEach(w.sheets, s => s.folds.Bend(w.dents)));
            wrecks.Add(w);
        }

        void Finish(Wreck w)
        {
            wrecks.Remove(w);
            w.work.Wait();
            foreach (var s in w.sheets)
            {
                if (s.mesh.geometry == s.was) Put(s);
                // (Something was cut off it in the meantime: what is left is folded now.)
                else Now(s.mesh, s.to, w.how, w.dents);
            }
            // The windows, and what was hung on it since: the hole of a broken lamp.
            Each(w.car, (m, to) => { if (!w.seen.Contains(m)) Now(m, to, w.how, w.dents); });
            // The cracks lie on the windscreen as it was.
            foreach (var o in w.car.children) if (o.name == "cracks") o.userData["stale"] = true;
        }
        static void Now(Mesh m, Matrix4 to, Creases how, List<(double, double, double)> dents)
        {
            var s = Flat(m, to, how);
            s.folds.Bend(dents);
            Put(s);
        }
        static void Put(Sheet s)
        {
            if (s.folds.made == null) return;
            var geo = new BufferGeometry();
            foreach (var l in s.folds.made) geo.SetAttribute(l.name, new BufferAttribute(l.all, l.size, s.was.GetAttribute(l.name)?.normalized ?? false));
            foreach (var g in s.was.groups) geo.AddGroup(g.start, g.count, g.materialIndex);
            var b = s.folds.ball;
            geo.boundingSphere = new Sphere(new Vector3(b[0], b[1], b[2]), b[3]);
            var own = s.mesh.userData.ContainsKey("ownShape");
            s.mesh.geometry = geo;
            s.mesh.userData["ownShape"] = true;
            if (s.was is PlaneGeometry) s.mesh.userData["sheet"] = true;
            if (own) s.was.Dispose();
        }
        /// Something hung on a car that had crashed before: folded as the car is there.
        public void Late(Object3D car, IEnumerable<Mesh> late, List<VehicleDents> dents, string kind)
        {
            if (Bending(car)) return;
            var mine = new HashSet<Mesh>(late);
            Each(car, (m, to) => { if (mine.Contains(m)) Now(m, to, Creases.Of(kind), Bare(dents)); });
        }

        /// Another picture: puts on what is due.
        public void Picture()
        {
            foreach (var j in jobs.ToArray()) if (--j.left <= 0) Finish(j);
            // One car a picture, and only what is ready: nobody waits for the metal unless it is very late.
            foreach (var w in wrecks.ToArray())
            {
                if (--w.left > 0 || !w.work.IsCompleted && w.left > -Patience) continue;
                Finish(w);
                break;
            }
        }
        /// So many pictures more it may take (half a second in a film).
        const int Patience = 15;
        public bool Bending(Object3D car) => jobs.Exists(j => j.car == car) || wrecks.Exists(w => w.car == car);
        /// The car is gone.
        public void Forget(Object3D car)
        {
            jobs.RemoveAll(j => j.car == car);
            wrecks.RemoveAll(w => w.car == car);
        }
    }
}
