// Was render/impacts.ts.
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.People
{
    using Vector3 = PaidLeave.Three.Vector3;
    using Js = PaidLeave.Town.Js;
    using Points = PaidLeave.Three.Points;
    using Line = PaidLeave.Three.Line;
    using Hit = PaidLeave.Sim.Hit;

    /// Bullet damage to the world. A round that lands on a wall, a car, a window or a bin chips it: a dark crater (or a dented hole with a
    /// bare-metal ring), a burst of debris in the colour of what was hit, and a puff of dust. Car windows take a bullet hole with cracks,
    /// and a few hits in one pane blow it out. Every random choice comes from the event, so replays and the video rebuild the same damage.
    public sealed class Impacts
    {
        static readonly Vector3 Z = new Vector3(0, 0, 1);
        static readonly Matrix4 ZERO = new Matrix4().MakeScale(0, 0, 0);
        /// Glass hits one pane takes before it goes.
        const int PaneHits = 3;
        /// What a broken window comes down as.
        static readonly int[] SHARDS = { 0xd6ecf6, 0xa8d0e2, 0xeef8fc };

        // ---- Decal pool ----

        sealed class Decals
        {
            readonly InstancedMesh mesh;
            readonly int cap;
            readonly string[] keys;
            int head;
            readonly Matrix4 m = new Matrix4();
            readonly Quaternion q = new Quaternion(), sp = new Quaternion();

            public Decals(Object3D scene, Texture tex, int cap, double emissive = 0)
            {
                this.cap = cap;
                var paint = new ToonOpts { map = tex, raw = true, transparent = true, depthWrite = false, polygonOffset = true, polygonOffsetFactor = -4, polygonOffsetUnits = -4 };
                if (emissive > 0) (paint.emissive, paint.emissiveIntensity) = (0xaebccc, emissive);
                mesh = new InstancedMesh(new PlaneGeometry(1, 1), Style.ToonUnique(paint), cap) { frustumCulled = false, renderOrder = 2 };
                for (var i = 0; i < cap; i++) mesh.SetMatrixAt(i, ZERO);
                scene.Add(mesh);
                keys = new string[cap];
            }

            /// Puts a decal on a surface. `key` lets a whole group of decals be dropped.
            public void Add(Vector3 at, Vector3 n, double size, double spin, string key = null)
            {
                var i = head++ % cap;
                q.SetFromUnitVectors(Z, n);
                q.Multiply(sp.SetFromAxisAngle(Z, spin));
                mesh.SetMatrixAt(i, m.Compose(at, q, new Vector3(size, size, size)));
                keys[i] = key;
                mesh.instanceMatrix.needsUpdate = true;
            }
            public void Drop(string key)
            {
                for (var i = 0; i < cap; i++)
                    if (keys[i] == key) { mesh.SetMatrixAt(i, ZERO); keys[i] = null; }
                mesh.instanceMatrix.needsUpdate = true;
            }
            public void Reset()
            {
                for (var i = 0; i < cap; i++) mesh.SetMatrixAt(i, ZERO);
                Array.Clear(keys, 0, cap);
                mesh.instanceMatrix.needsUpdate = true;
                head = 0;
            }
        }

        // ---- What was hit ----

        /// Colours to fall back on when the shot can't be matched to a drawn surface, in the order of `Surface`.
        static readonly int[] FALLBACK = { 0x8a8478, 0x7a5a3a, 0x3a4a44, 0x3f6a38, 0x6a665e, 0x6d7480, 0xb0b6c0, 0x17171b, 0xc4e2ee };
        static readonly Regex WOOD = new Regex("^(door:|pole|bench|fence|pillar|canopy)"), PROP = new Regex("^(bin|trashcan|mailbox|hydrant|sign|pump|planter|block)");

        static Surface? SurfaceOf(string tag)
        {
            if (tag == "ground") return Surface.Ground;
            if (tag == "car") return Surface.Paint;
            if (tag == "hedge" || tag == "tree") return Surface.Plant;
            if (WOOD.IsMatch(tag)) return Surface.Wood;
            if (PROP.IsMatch(tag)) return Surface.Prop;
            return tag != "" ? Surface.Wall : (Surface?)null;
        }

        /// The drawn surface at a hit.
        public sealed class Found
        {
            public Vector3 point, normal;
            public Color colour;
            /// Car part ("paint", "glass", "rubber") when the mesh is one.
            public string part;
            public bool car;
            public double? carPaint;
            /// Which pane of which glass mesh, when it was glass.
            public Mesh glass;
            public int pane;
        }

        /// Meshes a round can hit: no lights, billboards, glowing lamps or see-through window film.
        static List<Mesh> Targets(Object3D root)
        {
            var to = new List<Mesh>();
            root.Traverse(o =>
            {
                if (!(o is Mesh m) || !m.visible || m is Line || m is LineSegments || m is Points) return;
                // The sky (a small ball in the middle of the map) has no plain colour, and no round can chip it.
                if (m.materials != null || m.material?.color == null) return;
                to.Add(m);
            });
            return to;
        }
        static readonly Func<Mesh, bool> Chippable = m =>
        {
            var mat = m.material;
            // A material that glows black does not glow.
            var glows = mat.emissiveIntensity > 0.3 && ((mat.emissive?.GetHex() ?? 0) != 0 || mat.emissiveMap != null);
            return Js.Truthy(m.userData.Get("part")) || !mat.transparent && !glows;
        };

        /// Measures what never moves in a place while that is being made (`AtRest`).
        public static void Ready(Object3D root)
        {
            foreach (var o in root.children)
                if (o.still) o.Traverse(p => { if (p is Mesh m && m.materials == null) Rays.Ready(m.geometry); });
        }

        /// Casts along the shot against the level's meshes, and takes the first face within a hand's width of where the rules say the round
        /// stopped (their boxes are rougher than what is drawn). `dir` is one long.
        public static Found Probe(Object3D root, Vector3 p, Vector3 dir)
        {
            const double back = 0.5;
            foreach (var h in Rays.Cast(Targets(root), p.Clone().AddScaledVector(dir, -back), dir, back + 0.3, Chippable))
            {
                if (h.distance < back - 0.4) continue;
                var mesh = h.mesh;
                var w = mesh.matrixWorld.Clone();
                var many = mesh as InstancedMesh;
                if (many != null)
                {
                    var one = new Matrix4();
                    many.GetMatrixAt(h.copy, one);
                    w.Multiply(one);
                }
                var normal = h.normal.Clone().TransformDirection(w);
                if (normal.Dot(dir) > 0) normal.Negate();
                var colour = mesh.material.color.Clone();
                static void Times(Color c, BufferAttribute by, int i) { c.r *= by.GetX(i); c.g *= by.GetY(i); c.b *= by.GetZ(i); }
                if (many?.instanceColor != null) Times(colour, many.instanceColor, h.copy);
                // Rooms are drawn as one white mesh with the paint in its corners: without this every wall chipped white.
                if (mesh.material.vertexColors && mesh.geometry.attributes.color is { } corners) Times(colour, corners, h.corner);
                Object3D car = mesh;
                while (car != null && !car.userData.ContainsKey("car")) car = car.parent;
                var part = mesh.userData.Get("part") as string;
                var glass = part == "glass" || part == "glassDoor";
                return new Found
                {
                    point = h.point, normal = normal, colour = colour, part = part, car = car != null,
                    carPaint = (car?.userData.Get("car") as Dictionary<string, object>)?.Get("paint") is { } paint ? Js.Number(paint) : (double?)null,
                    glass = glass ? mesh : null, pane = h.face >> 1,
                };
            }
            return null;
        }

        sealed class Pane { public Mesh mesh; public int first, hits; public bool broken; public Vector3[] was; }

        public readonly IChips chips;
        readonly Func<Object3D> root;
        readonly Decals craters, dents, webs;
        readonly Dictionary<string, Pane> panes = new Dictionary<string, Pane>();
        int marks;

        public Impacts(Object3D scene, Func<Object3D> root, IChips chips)
        {
            (this.root, this.chips) = (root, chips);
            craters = new Decals(scene, ImpactArt.Crater(), 140);
            dents = new Decals(scene, ImpactArt.Dent(), 70);
            webs = new Decals(scene, ImpactArt.Web(), 40, 0.35);
        }

        static Vector3[] Corners(Pane p)
        {
            var to = new Vector3[6];
            for (var i = 0; i < 6; i++) to[i] = new Vector3().FromBufferAttribute(p.mesh.geometry.attributes.position, p.first + i);
            return to;
        }
        static void Move(Pane p, Func<int, Vector3> to)
        {
            var pos = p.mesh.geometry.attributes.position;
            for (var i = 0; i < 6; i++) { var v = to(i); pos.SetXYZ(p.first + i, v.x, v.y, v.z); }
            pos.needsUpdate = true;
            // The town stands still: it has to be told.
            AtRest.Touch(p.mesh);
        }
        static Vector3 Middle(Vector3[] all)
        {
            var c = new Vector3();
            foreach (var v in all) c.Add(v);
            return c.MultiplyScalar(1 / 6.0);
        }

        static Vector3 Lift(Vector3 p, Vector3 n, double k) => p.Clone().AddScaledVector(n, k);
        static int Dusty(Color c) => c.Clone().Lerp(new Color((double)0xb0acc0), 0.4).MultiplyScalar(0.85).GetHex();
        /// Chip colours: the surface's own, a darker and a lighter shade of it.
        static List<int> Shades(Color c, params int[] extra)
        {
            var l = new List<int> { c.GetHex(), c.Clone().MultiplyScalar(0.7).GetHex(), c.Clone().MultiplyScalar(1.25).GetHex() };
            l.AddRange(extra);
            return l;
        }

        /// One shot that hit the world. `fly` false (seeking) skips the dust and puts the debris at rest.
        public void Hit(SimEvent e, bool fly)
        {
            if (e.type != "shot" || !(e.hit is Hit h) || h.kind != "world") return;
            Vector3 p = h.p.At(), n0 = h.n.At().Normalize();
            // The round's real heading: misses are re-aimed after the event's `dir` is set.
            var dir = p.Clone().Sub(((Vec3)e.from).At());
            if (dir.LengthSq() < 1e-6) dir = ((Vec3)e.dir).At();
            dir.Normalize();
            var seed = Liquid.Hash32(e.t, h.p.x, h.p.y, h.p.z);
            var a = seed;
            double R() => Sculpting.Sums.Next(ref a);
            var tag = h.tag ?? "";
            var lvl = root();
            var found = tag == "ground" || lvl == null ? null : Probe(lvl, p, dir);
            var at = found?.point ?? p;
            var n = found?.normal ?? n0;
            var surface = SurfaceOf(tag) ?? Surface.Wall;
            if (found?.car == true || tag == "car")
                switch (found?.part)
                {
                    case "glass": case "glassDoor": surface = Surface.Glass; break;
                    case "rubber": surface = Surface.Tyre; break;
                    case "chrome": case "rim": case "bumper": case "trim": surface = Surface.Metal; break;
                    default: surface = Surface.Paint; break;
                }
            var colour = found?.colour ?? new Color((double)FALLBACK[(int)surface]);
            if (surface == Surface.Paint && found?.carPaint is double paint && found.part != "dark") colour = new Color(paint);
            // A chip from a dark surface still has to be seen at night.
            var hsl = colour.GetHSL();
            if (hsl.l < 0.16) colour.SetHSL(hsl.h, hsl.s, 0.16);
            var spin = R() * Math.PI * 2;
            var off = Lift(at, n, 0.006);
            uint one = Liquid.Hash32(seed, 1), two = Liquid.Hash32(seed, 2);
            marks++;

            switch (surface)
            {
                case Surface.Wall:
                case Surface.Wood:
                case Surface.Plant:
                    if (surface != Surface.Plant || tag == "tree") craters.Add(off, n, 0.46 + R() * 0.12, spin);
                    var bare = surface == Surface.Wood ? Shades(colour, 0xc8a070) : surface == Surface.Wall ? Shades(colour, 0xd8d2c4) : Shades(colour);
                    chips.Throw(at, n, surface == Surface.Plant ? 9 : 16, one, bare, fly, 2.6, 1, surface);
                    if (fly && surface != Surface.Plant) chips.Puff(at, n, surface == Surface.Wood ? 2 : 3, two, Dusty(colour));
                    break;
                case Surface.Prop:
                case Surface.Metal:
                    dents.Add(off, n, 0.21 + R() * 0.05, spin);
                    chips.Throw(at, n, 8, one, Shades(colour, 0xd0d5de), fly, 2.8, 0.75, surface);
                    if (fly) chips.Puff(at, n, 1, two, Dusty(colour));
                    break;
                case Surface.Paint:
                    dents.Add(off, n, 0.26 + R() * 0.07, spin);
                    chips.Throw(at, n, 8, one, Shades(colour, 0xd8dce4, 0xd8dce4), fly, 2.8, 0.75, surface);
                    break;
                case Surface.Tyre:
                    craters.Add(off, n, 0.2, spin);
                    chips.Throw(at, n, 5, one, Shades(new Color((double)0x1e1e24)), fly, 1.8, 0.9, surface);
                    if (fly) chips.Puff(at, n, 1, two, 0x6a6670);
                    break;
                case Surface.Glass:
                    Pane rec = null;
                    string key = null;
                    if (found?.glass != null)
                    {
                        key = found.glass.id + ":" + found.pane;
                        if (!panes.TryGetValue(key, out rec)) panes[key] = rec = new Pane { mesh = found.glass, first = found.pane * 6 };
                    }
                    if (rec?.broken == true) break;
                    if (rec != null && ++rec.hits >= PaneHits)
                    {
                        rec.was = Corners(rec);
                        var mid = Middle(rec.was);
                        Move(rec, _ => mid);
                        rec.broken = true;
                        webs.Drop(key);
                        // The whole pane comes down: shards from across it.
                        var world = new List<Vector3>();
                        foreach (var v in rec.was) world.Add(v.Clone().ApplyMatrix4(rec.mesh.matrixWorld));
                        chips.Throw(mid.Clone().ApplyMatrix4(rec.mesh.matrixWorld), n, 22, Liquid.Hash32(seed, 3), SHARDS, fly, 1.8, 0.9, surface, world);
                    }
                    else
                    {
                        // Sized to sit inside a side window; a few hits in one pane still bring it down.
                        webs.Add(Lift(at, n, 0.008), n, 0.5 + R() * 0.14, spin, key);
                        chips.Throw(at, n, 4, one, SHARDS, fly, 1.5, 0.6, surface);
                    }
                    break;
                case Surface.Ground:
                    craters.Add(Lift(p, n0, 0.012), n0, 0.22 + R() * 0.08, spin);
                    chips.Throw(p, n0, 6, one, Shades(colour), fly, 1.8, 0.7, surface);
                    if (fly) chips.Puff(p, n0, 3, two, Dusty(colour));
                    break;
            }
        }

        /// A car window going (`carGlass`): it comes down in pieces.
        public void Glass(SimEvent e, bool fly) =>
            chips.Throw(e.p.At(), ((Vec3)e.n).At(), 22, Liquid.Hash32(Js.Round(e.t * 100), Js.Round(e.p.x * 100)), SHARDS, fly, 1.8, 0.9, Surface.Glass);

        /// A burst of pepper spray: a trail of orange puffs from a little way out of the nozzle to where it ends.
        public void Spray(SimEvent e)
        {
            var a = ((Vec3)e.a).At();
            var u = e.b.At().Sub(a);
            var len = u.Length();
            if (len == 0) len = 1;
            u.DivideScalar(len);
            for (var k = 0; k < 4; k++)
            {
                var at = a.Clone().AddScaledVector(u, Math.Min(len, 0.9 + k * 0.7));
                at.y -= 0.15;
                chips.Puff(at, new Vector3(u.x, u.y + 0.15, u.z), 1, Liquid.Hash32(Js.Round(e.t * 100), k), k % 2 != 0 ? 0x9a4a1a : 0xb8703a);
            }
        }

        public void Update(double dt) => chips.Update(dt);
        public void Reset()
        {
            chips.Reset();
            craters.Reset();
            dents.Reset();
            webs.Reset();
            foreach (var p in panes.Values) if (p.was != null) Move(p, i => p.was[i]);
            panes.Clear();
            marks = 0;
        }
        /// Marks on show, shot-out panes among them.
        public int Count => marks;
    }
}
