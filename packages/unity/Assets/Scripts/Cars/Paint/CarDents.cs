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
    /// bent beside the picture, on a thread of its own, and shows it a few pictures later.
    public sealed class CarDents
    {
        sealed class Part { public Mesh mesh; public BufferGeometry was; public string[] names; public Metal metal; public Matrix4 to; }
        sealed class Job { public Object3D car; public float[] hits; public double half; public List<Part> parts; public Task work; public int left = LATER; }
        /// So many pictures after the hit the new metal is there: always as many, so that a film of it comes out the same.
        const int LATER = 4;
        readonly List<Job> jobs = new List<Job>();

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

        /// Another picture: puts on what is due.
        public void Picture() { foreach (var j in jobs.ToArray()) if (--j.left <= 0) Finish(j); }
        public bool Bending(Object3D car) => jobs.Exists(j => j.car == car);
        /// The car is gone.
        public void Forget(Object3D car) => jobs.RemoveAll(j => j.car == car);
    }
}
