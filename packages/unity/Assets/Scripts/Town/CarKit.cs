using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    /// A pair of wheels that turns: its parts are kept under `key:material`, its middle is `r` up and at `z`.
    public sealed class Axle
    {
        public string key;
        public double r;
        public double z;
    }

    /// A bag of baked parts, merged per material key: a car is built from a handful of merged meshes
    /// (one per material) instead of a few hundred boxes, and the merged geometry is shared by every
    /// car of the same type.
    public class Kit
    {
        public readonly JsMap<string, List<BufferGeometry>> parts = new JsMap<string, List<BufferGeometry>>();
        public readonly List<Axle> axles = new List<Axle>();
        internal string on = "";
        /// Whatever `draw` adds belongs to a pair of wheels and turns with them (wheels.ts).
        public void Axle(Axle a, Action draw)
        {
            if (!this.axles.Some(o => o.key == a.key))
                this.axles.Push(a);
            this.on = $"{a.key}:";
            draw();
            this.on = "";
        }
        /// Whatever `draw` adds goes where the bumper goes, should that ever come off: kept under `N:material`.
        public void Bumper(Action draw)
        {
            this.on = "N:";
            draw();
            this.on = "";
        }
        public void Put(string key, BufferGeometry geo, Matrix4 m = null)
        {
            BufferGeometry g = geo.index != null ? geo.ToNonIndexed() : geo;
            if (g != geo)
                geo.Dispose();
            if (m != null)
                g.ApplyMatrix4(m);
            // Only what the toon material reads, so every part merges.
            foreach (var name in Js.Keys(g.attributes))
            {
                if (!new List<string> { "position", "normal", "uv" }.Has(name))
                    g.DeleteAttribute(name);
            }
            g = g.Clone();
            var at = this.on + key;
            var list = this.parts.Get(at);
            if (list == null)
                this.parts.Set(at, (list = new List<BufferGeometry>()));
            list.Push(g);
        }
        public Matrix4 Xf(double x, double y, double z, double rx = 0, double ry = 0, double rz = 0)
        {
            return new Matrix4().Compose(new Vector3(x, y, z), new Quaternion().SetFromEuler(new Euler(rx, ry, rz, "YXZ")), new Vector3(1, 1, 1));
        }
        public void Box(string key, double w, double h, double d, double x, double y, double z, double rx = 0, double ry = 0, double rz = 0)
        {
            this.Put(key, new BoxGeometry(w, h, d), this.Xf(x, y, z, rx, ry, rz));
        }
        /// A cylinder whose axis runs along x (a wheel) unless `rz` says otherwise.
        public void Cyl(string key, double r, double h, double seg, double x, double y, double z, double rx = 0, double ry = 0, double rz = Math.PI / 2)
        {
            this.Put(key, new CylinderGeometry(r, r, h, seg), this.Xf(x, y, z, rx, ry, rz));
        }
        /// A box from point `a` to point `b` (pillars).
        public void Strut(string key, Vector3 a, Vector3 b, double w, double d)
        {
            var dir = b.Clone().Sub(a);
            double len = dir.Length();
            var q = new Quaternion().SetFromUnitVectors(new Vector3(0, 0, 1), dir.Normalize());
            var m = new Matrix4().Compose(a.Clone().Add(b).MultiplyScalar(0.5), q, new Vector3(1, 1, 1));
            this.Put(key, new BoxGeometry(w, d, len), m);
        }
        /// A flat four-sided face, wound so it faces the way `out` points (no double-sided material needed).
        public void Quad(string key, Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 @out)
        {
            var n = b.Clone().Sub(a).Cross(c.Clone().Sub(a));
            List<Vector3> pts = n.Dot(@out) >= 0 ? new List<Vector3> { a, b, c, a, c, d } : new List<Vector3> { a, c, b, a, d, c };
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pts.FlatMap(p => new List<double> { p.x, p.y, p.z }), 3));
            g.SetAttribute("uv", new Float32BufferAttribute(new double[12], 2));
            g.ComputeVertexNormals();
            this.Put(key, g);
        }
        /// The merged geometry for each material key.
        public Table<BufferGeometry> Build()
        {
            var @out = new Table<BufferGeometry>();
            foreach (var (k, list) in this.parts)
            {
                var g = BufferGeometry.Merge(list);
                foreach (var p in list)
                    p.Dispose();
                if (g != null)
                    @out[k] = g;
            }
            this.parts.Clear();
            return @out;
        }
    }
}
