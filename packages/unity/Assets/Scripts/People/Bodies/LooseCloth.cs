using System;
using System.Collections.Generic;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using Mesh = PaidLeave.Three.Mesh;

namespace PaidLeave.People
{
    /// Loose cloth (a robe's skirt, an apron's, a ski mask): too big to be shot off in one piece, so a round goes through it and leaves a ragged, bloody
    /// hole (clothHoles.ts). The holes are cut by the paint, and the way out is as big as the hole in the body behind it.
    public static class LooseCloth
    {
        const int Max = 8;
        sealed class Holes
        {
            public PersonPaint.Holes cuts;
            public Material plain;
            public PersonPaint cut;
            public Action before, sized;
            public int next;
        }
        /// The material a face-bent one was made from, any other as it is (`unbent` in faceBend.ts). The holes go in underneath the bend.
        public static Func<Material, Material> Unbent = m => m;

        /// Marks a worn mesh as cloth that takes holes. `trims` (hems sewn on it) get the same holes as the cloth.
        public static void AsCloth(Object3D m, params Mesh[] trims)
        {
            m.userData["cloth"] = true;
            if (trims.Length > 0) m.userData["trims"] = trims;
            foreach (var t in trims) t.userData["cloth"] = t.userData["trim"] = true;
        }
        public static bool IsCloth(Object3D m) => m.userData.TryGetValue("cloth", out var on) && on is true;
        static Holes In(Mesh m) => m.userData.TryGetValue("holes", out var o) ? (Holes)o : null;

        static Holes Open(Mesh m)
        {
            if (In(m) is { } was) return was;
            var plain = Unbent(m.material);
            var cut = BodyPaints.Copy(plain);
            // (three.js leaves this out of a copy of a toon material.)
            if (plain is MeshToonMaterial) cut.flatShading = false;
            var cuts = new PersonPaint.Holes { kind = 1, at = new Vector4[Max] };
            for (var i = 0; i < Max; i++) cuts.at[i] = new Vector4();
            cut.holes = cuts;
            cut.side = Three.Side.Double;
            var holes = new Holes { cuts = cuts, plain = plain, cut = cut, before = m.onBeforeRender };
            // A big head's trunk is fitted after this: its size is read for every picture.
            cuts.size.Copy(m.scale);
            m.onBeforeRender = holes.sized = () =>
            {
                holes.before?.Invoke();
                cuts.size.Copy(m.scale);
            };
            m.material = cut;
            m.userData["holes"] = holes;
            return holes;
        }

        static readonly Vector3 from = new Vector3(), corner = new Vector3(), p = new Vector3();
        static readonly List<Hit> hits = new List<Hit>();
        /// Puts a hole in `m` wherever the shot passes through it: `rin` metres the first time, `rout` after that.
        public static void Pierce(Mesh m, Vector3 at, Vector3 dir, double rin, double rout)
        {
            if (Sculpting.Gore.Shown.oldest || m.userData.ContainsKey("trim")) return;
            m.UpdateWorldMatrix(true, false);
            from.Copy(at).AddScaledVector(dir, -0.4);
            Through(m, from, dir, 1.2);
            double last = -1;
            var rest = m.geometry.GetAttribute("rest");
            var trims = m.userData.TryGetValue("trims", out var sewn) ? (Mesh[])sewn : null;
            for (var i = 0; i < hits.Count; i++)
            {
                var h = hits[i];
                if (h.distance - last < 0.03) continue; // the two faces of one thin sheet
                last = h.distance;
                m.WorldToLocal(p.Set(h.x, h.y, h.z));
                if (rest != null)
                {
                    p.Set(0, 0, 0);
                    p.AddScaledVector(corner.FromBufferAttribute(rest, h.a), h.ka);
                    p.AddScaledVector(corner.FromBufferAttribute(rest, h.b), h.kb);
                    p.AddScaledVector(corner.FromBufferAttribute(rest, h.c), h.kc);
                }
                p.Multiply(m.scale);
                Cut(m, (i != 0 ? rout : rin) / Rig.Scale);
                if (trims != null) foreach (var t in trims) Cut(t, (i != 0 ? rout : rin) / Rig.Scale);
            }
        }
        static void Cut(Mesh m, double r)
        {
            var o = Open(m);
            o.cuts.at[o.next % Max].Set(p.x, p.y, p.z, r);
            o.next++;
            o.cuts.count = Math.Min(Max, o.next);
        }

        /// How many holes are in it.
        public static int HolesIn(Mesh m) => In(m)?.cuts.count ?? 0;
        /// Whole again, or taken off for good: gives the material back.
        public static void Mend(Mesh m)
        {
            var o = In(m);
            if (o == null) return;
            o.cut.Dispose();
            m.material = o.plain;
            if (m.onBeforeRender == o.sized) m.onBeforeRender = o.before;
            m.userData.Remove("holes");
        }
        /// The same person dressed again (the grill call's big heads): the holes go with them.
        public static void CopyHoles(Mesh old, Mesh now)
        {
            var o = In(old);
            if (o == null) return;
            var n = Open(now);
            for (var i = 0; i < Max; i++) n.cuts.at[i].Copy(o.cuts.at[i]);
            n.next = o.next;
            n.cuts.count = o.cuts.count;
        }

        // ---- three.js' `Raycaster.intersectObject` on one mesh, both faces -------------------------------

        struct Hit { public double distance, x, y, z, ka, kb, kc; public int a, b, c; }
        static readonly Vector3 origin = new Vector3(), way = new Vector3(), va = new Vector3(), vb = new Vector3(), vc = new Vector3(), spot = new Vector3(), world = new Vector3(), middle = new Vector3();
        static readonly Matrix4 inverse = new Matrix4();
        static void Through(Mesh m, Vector3 start, Vector3 dir, double far)
        {
            hits.Clear();
            var g = m.geometry;
            if (g.boundingSphere == null) g.ComputeBoundingSphere();
            var e = m.matrixWorld.elements;
            middle.Copy(g.boundingSphere.center).ApplyMatrix4(m.matrixWorld);
            var radius = g.boundingSphere.radius * Math.Sqrt(Math.Max(Math.Max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6]), e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
            if (!(middle.DistanceToSquared(start) <= radius * radius))
            {
                if (radius < 0) return;
                spot.SubVectors(middle, start);
                double tca = spot.Dot(dir), d2 = spot.Dot(spot) - tca * tca, r2 = radius * radius;
                if (d2 > r2) return;
                double thc = Math.Sqrt(r2 - d2), t0 = tca - thc, t1 = tca + thc;
                if (t1 < 0) return;
                spot.Copy(start).AddScaledVector(dir, t0 < 0 ? t1 : t0);
                if (start.DistanceToSquared(spot) > far * far) return;
            }
            inverse.Copy(m.matrixWorld).Invert();
            origin.Copy(start).ApplyMatrix4(inverse);
            way.Copy(dir).TransformDirection(inverse);
            if (g.boundingBox != null && !Meets(g.boundingBox)) return;
            var (index, places) = (g.index, g.attributes.position);
            if (index == null && places == null) return;
            var end = Math.Min(index != null ? index.count : places.count, g.drawCount);
            for (var i = 0; i < end; i += 3)
            {
                int a = index != null ? index.GetX(i) : i, b = index != null ? index.GetX(i + 1) : i + 1, c = index != null ? index.GetX(i + 2) : i + 2;
                va.FromBufferAttribute(places, a);
                vb.FromBufferAttribute(places, b);
                vc.FromBufferAttribute(places, c);
                if (!Crosses(va, vb, vc)) continue;
                var distance = start.DistanceTo(world.Copy(spot).ApplyMatrix4(m.matrixWorld));
                if (distance < 0 || distance > far) continue;
                var h = new Hit { distance = distance, x = world.x, y = world.y, z = world.z, a = a, b = b, c = c };
                (h.ka, h.kb, h.kc) = Shares();
                var at = hits.Count;
                while (at > 0 && hits[at - 1].distance > distance) at--;
                hits.Insert(at, h);
            }
        }
        /// `Ray.intersectBox`.
        static bool Meets(Box3 box)
        {
            double ix = 1 / way.x, iy = 1 / way.y, iz = 1 / way.z;
            double tmin = ((ix >= 0 ? box.min.x : box.max.x) - origin.x) * ix, tmax = ((ix >= 0 ? box.max.x : box.min.x) - origin.x) * ix;
            double ymin = ((iy >= 0 ? box.min.y : box.max.y) - origin.y) * iy, ymax = ((iy >= 0 ? box.max.y : box.min.y) - origin.y) * iy;
            if (tmin > ymax || ymin > tmax) return false;
            if (ymin > tmin || double.IsNaN(tmin)) tmin = ymin;
            if (ymax < tmax || double.IsNaN(tmax)) tmax = ymax;
            double zmin = ((iz >= 0 ? box.min.z : box.max.z) - origin.z) * iz, zmax = ((iz >= 0 ? box.max.z : box.min.z) - origin.z) * iz;
            if (tmin > zmax || zmin > tmax) return false;
            if (zmax < tmax || double.IsNaN(tmax)) tmax = zmax;
            return !(tmax < 0);
        }
        /// `Ray.intersectTriangle`, from both sides; where, goes in `spot`.
        static bool Crosses(Vector3 a, Vector3 b, Vector3 c)
        {
            double dx = way.x, dy = way.y, dz = way.z;
            double aox = a.x - origin.x, aoy = a.y - origin.y, aoz = a.z - origin.z, box = b.x - origin.x, boy = b.y - origin.y, boz = b.z - origin.z;
            double cox = c.x - origin.x, coy = c.y - origin.y, coz = c.z - origin.z, adx = Math.Abs(dx), ady = Math.Abs(dy), adz = Math.Abs(dz);
            double dkx, dky, dkz, akx, aky, akz, bkx, bky, bkz, ckx, cky, ckz;
            bool turn;
            if (adx >= ady && adx >= adz)
            {
                (dkz, akz, bkz, ckz) = (dx, aox, box, cox);
                (dkx, akx, bkx, ckx, dky, aky, bky, cky) = (dy, aoy, boy, coy, dz, aoz, boz, coz);
                turn = !(dx >= 0);
            }
            else if (ady >= adz)
            {
                (dkz, akz, bkz, ckz) = (dy, aoy, boy, coy);
                (dkx, akx, bkx, ckx, dky, aky, bky, cky) = (dz, aoz, boz, coz, dx, aox, box, cox);
                turn = !(dy >= 0);
            }
            else
            {
                (dkz, akz, bkz, ckz) = (dz, aoz, boz, coz);
                (dkx, akx, bkx, ckx, dky, aky, bky, cky) = (dx, aox, box, cox, dy, aoy, boy, coy);
                turn = !(dz >= 0);
            }
            if (turn) (dkx, akx, bkx, ckx, dky, aky, bky, cky) = (dky, aky, bky, cky, dkx, akx, bkx, ckx);
            if (dkz == 0) return false;
            double sx = dkx / dkz, sy = dky / dkz, sz = 1 / dkz;
            double ax = akx - sx * akz, ay = aky - sy * akz, bx = bkx - sx * bkz, by = bky - sy * bkz, cx = ckx - sx * ckz, cy = cky - sy * ckz;
            double u = cx * by - cy * bx, v = ax * cy - ay * cx, w = bx * ay - by * ax;
            if ((u < 0 || v < 0 || w < 0) && (u > 0 || v > 0 || w > 0)) return false;
            var det = u + v + w;
            if (det == 0) return false;
            var t = sz * (u * akz + v * bkz + w * ckz);
            if (det > 0 ? t < 0 : t > 0) return false;
            spot.Copy(origin).AddScaledVector(way, t / det);
            return true;
        }
        /// `Triangle.getBarycoord` of `spot`: how much of each corner it is.
        static (double, double, double) Shares()
        {
            double ax = vc.x - va.x, ay = vc.y - va.y, az = vc.z - va.z, bx = vb.x - va.x, by = vb.y - va.y, bz = vb.z - va.z, px = spot.x - va.x, py = spot.y - va.y, pz = spot.z - va.z;
            double d00 = ax * ax + ay * ay + az * az, d01 = ax * bx + ay * by + az * bz, d02 = ax * px + ay * py + az * pz, d11 = bx * bx + by * by + bz * bz, d12 = bx * px + by * py + bz * pz;
            var denom = d00 * d11 - d01 * d01;
            if (denom == 0) return (0, 0, 0);
            double k = 1 / denom, u = (d11 * d02 - d01 * d12) * k, v = (d00 * d12 - d01 * d02) * k;
            return (1 - u - v, v, u);
        }
    }
}
