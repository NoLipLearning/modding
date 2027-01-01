using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    /// A spot in the world plus a turn about Y: parts are authored in its local space (x forward, z across).
    public sealed class BatchFrame
    {
        public double x;
        public double y;
        public double z;
        public double ry;
        public BatchFrame() { }
        public BatchFrame Copy() => (BatchFrame)MemberwiseClone();
    }

    /// Collects geometry per material and turns each pile into one mesh.
    public class Batch
    {
        internal JsMap<Material, List<BufferGeometry>> piles = new JsMap<Material, List<BufferGeometry>>();
        /// What is drawn from a distance instead: a rounded box's square-edged twin, or null for nothing at all.
        internal JsMap<BufferGeometry, BufferGeometry> square = new JsMap<BufferGeometry, BufferGeometry>();
        /// Adds `geo` at (x, y, z) in `frame`'s space (or the world), turned `ry` about Y after `rx` and `rz`.
        /// `small`: a detail too small to see past FAR, left out from there. `far`: a simpler shape
        /// standing in for it from there.
        public virtual void Add(Material mat, BufferGeometry geo, double x, double y, double z, AddOptions o = null)
        {
            o ??= new AddOptions();
            var f = o.frame;
            double c = f != null ? Math.Cos(f.ry) : 1;
            double s = f != null ? Math.Sin(f.ry) : 0;
            var m = new Matrix4().Compose(new Vector3(f != null ? f.x + x * c + z * s : x, f != null ? f.y + y : y, f != null ? f.z - x * s + z * c : z),
                new Quaternion().SetFromEuler(new Euler(o.rx ?? 0, (o.ry ?? 0) + (f?.ry ?? 0), o.rz ?? 0, "YXZ")), new Vector3(1, 1, 1));
            // Everything merges as a plain triangle list carrying only what the toon material reads.
            // A copy, so a shared (cached) geometry passed in is never moved.
            var g = PlainCopy(geo).ApplyMatrix4(m);
            if (o.small == true)
                this.square.Set(g, null);
            else if (o.far != null)
                this.square.Set(g, PlainCopy(o.far).ApplyMatrix4(m));
            else if (Js.Truthy(geo.userData.Get("rounded")))
                this.square.Set(g, PlainCopy(SquareOf(geo)).ApplyMatrix4(m));
            else if (ThinRod(geo))
                this.square.Set(g, PlainCopy(SquareOf(geo, 0.9)).ApplyMatrix4(m));
            var pile = this.piles.Get(mat);
            if (pile != null)
                pile.Push(g);
            else
                this.piles.Set(mat, new List<BufferGeometry> { g });
        }
        public void Box(Material mat, double w, double h, double d, double x, double y, double z, BatchFrame frame = null, double ry = 0, bool small = false)
        {
            this.Add(mat, PlainBox(w, h, d), x, y, z, new AddOptions { frame = frame, ry = ry, small = small });
        }
        /// A box whose faces carry texture coordinates in metres (for repeating siding and slab textures).
        public void Mbox(Material mat, double w, double h, double d, double x, double y, double z, BatchFrame frame = null, double ry = 0)
        {
            this.Add(mat, MetreBox(w, h, d), x, y, z, new AddOptions { frame = frame, ry = ry });
        }
        /// Moves everything collected so far into `to`, transformed by `m` (build at the origin, then place).
        public void MoveInto(Batch to, Matrix4 m)
        {
            foreach (var (mat, geos) in this.piles)
            {
                foreach (var g in geos)
                {
                    g.ApplyMatrix4(m);
                    if (this.square.Has(g))
                        to.square.Set(g, this.square.Get(g)?.ApplyMatrix4(m));
                }
                var pile = to.piles.Get(mat);
                if (pile != null)
                    pile.Push(geos.ToArray());
                else
                    to.piles.Set(mat, new List<BufferGeometry>(geos));
            }
            this.piles.Clear();
            this.square.Clear();
        }
        List<BufferGeometry> Parts()
        {
            var all = new List<BufferGeometry>();
            foreach (var (_, geos) in this.piles) all.AddRange(geos);
            return all;
        }
        /// These parts go into a batch of their own.
        Batch Apart(HashSet<BufferGeometry> up)
        {
            var off = new Batch();
            if (up.Count == 0) return off;
            foreach (var mat in new List<Material>(this.piles.Keys()))
            {
                var geos = this.piles.Get(mat);
                var those = geos.FindAll(up.Contains);
                if (those.Count == 0) continue;
                off.piles.Set(mat, those);
                if (those.Count == geos.Count) this.piles.Delete(mat);
                else this.piles.Set(mat, geos.FindAll(g => !up.Contains(g)));
                foreach (var g in those)
                {
                    if (!this.square.Has(g)) continue;
                    off.square.Set(g, this.square.Get(g));
                    this.square.Delete(g);
                }
            }
            return off;
        }
        /// As `Flush`, and every mesh gets this name.
        void FlushAs(string name, Object3D root, bool cast, double least)
        {
            var group = new Group();
            Flush(group, cast, least);
            group.Traverse(o => { if (o is Mesh) o.name = name; });
            if (group.children.Count != 0) root.Add(group);
        }
        /// As `Flush`, with what hangs, and what belongs to tall furniture, in meshes of their own, so that the cutaway can take away a thing whole.
        /// `onWall`: what is flat against a wall, which goes with it also where it reaches the floor.
        internal void FlushRoom(Object3D root, bool cast, double least, Hung hung, Batch onWall = null)
        {
            var off = Apart(hung.Of(Parts()));
            onWall?.MoveInto(off, new Matrix4());
            var tall = Apart(hung.TallOf(Parts()));
            FlushAs(Hung.Low, root, cast, least);
            tall.FlushAs(Hung.Tall, root, cast, least);
            off.FlushAs(Hung.Name, root, cast, least);
        }
        /// As `Flush`, with what is on the outside of walls that can be taken away (`Hung.OnWalls`) in meshes of its own.
        internal void FlushTown(Object3D root, bool cast, double least, Predicate<BufferGeometry> onWalls)
        {
            var off = Apart(new HashSet<BufferGeometry>(Parts().FindAll(onWalls)));
            Flush(root, cast, least);
            off.FlushOutside(root);
        }
        /// As `Flush`, for what is on the outside of such walls: in small tiles, so that the shops further on keep their fronts.
        internal void FlushOutside(Object3D root)
        {
            side = 24;
            FlushAs(Hung.Outside, root, true, 0);
        }
        double side = Batches.TILE;
        /// `least`: how many triangles of plain colour it takes before they are cut into map tiles.
        public virtual void Flush(Object3D root, bool cast, double least = 20000)
        {
            // Plain one-colour toon piles share one material and carry their colour per vertex, so the
            // whole town's solid colours cost one draw call (two with smooth parts) instead of one each.
            var plain = new JsMap<bool, List<BufferGeometry>>();
            foreach (var (mat, geos) in this.piles)
            {
                bool? flat = PlainFlat(mat);
                if (flat == null)
                    continue;
                var c = (mat as MeshToonMaterial).color;
                foreach (var g in geos)
                {
                    Paint(g, c);
                    var sq = this.square.Get(g);
                    if (sq != null)
                        Paint(sq, c);
                }
                var list = plain.Get(flat.Value);
                if (list != null)
                    list.Push(geos.ToArray());
                else
                    plain.Set(flat.Value, new List<BufferGeometry>(geos));
                this.piles.Delete(mat);
            }
            Mesh MakeMesh(Material mat, List<BufferGeometry> geos)
            {
                BufferGeometry merged = geos.Count == 1 ? geos[0] : BufferGeometry.Merge(geos);
                foreach (var g in geos)
                {
                    if (g != merged)
                        g.Dispose();
                }
                if (merged == null)
                    return null;
                var m = new Mesh(merged, mat);
                m.castShadow = cast && !mat.transparent;
                m.receiveShadow = !mat.transparent;
                m.renderOrder = Js.MaybeNumber(mat.userData.Get("order")) ?? 0;
                if (mat.userData.Get("sheet") != null) m.name = Hung.Sheet;
                return m;
            }
            // The shared-colour piles hold most of the town, so each is cut into map tiles: a view only
            // pays for the tiles in front of it (one merged pile spanning the town was always "in view",
            // and every new building anywhere added to every view's triangles). So are the other
            // big piles: the goods on shop shelves are thousands of small parts in a handful of shops.
            var cuts = new List<(Material, List<List<BufferGeometry>>)>();
            foreach (var (flat, geos) in plain)
                cuts.Push((PaletteMaterial(flat), Tiles(geos, least, side)));
            foreach (var (mat, geos) in this.piles)
                cuts.Push((mat, mat.transparent ? new List<List<BufferGeometry>> { geos } : Tiles(geos, Math.Min(5000, least), side)));
            foreach (var (mat, cut) in cuts)
            {
                foreach (var tile in cut)
                {
                    // A tile with rounded boxes (108 triangles each) also gets a far copy with square ones (12).
                    // Past FAR the bevels are thinner than a pixel, and they were three quarters of the town.
                    var far = cut.Count > 1 && tile.Some(g => this.square.Has(g));
                    List<BufferGeometry> farGeos = null;
                    if (far)
                    {
                        farGeos = new List<BufferGeometry>();
                        foreach (var g in tile)
                        {
                            if (!this.square.Has(g))
                                farGeos.Add(g.Clone());
                            else if (this.square.Get(g) != null)
                                farGeos.Add(this.square.Get(g));
                        }
                    }
                    var near = MakeMesh(mat, tile);
                    if (near == null)
                        continue;
                    Mesh back = farGeos?.Count > 0 ? MakeMesh(mat, farGeos) : null;
                    root.Add(farGeos != null ? (Object3D)TwoDetail(near, back) : near);
                }
            }
            this.piles.Clear();
            this.square.Clear();
        }
    }

    public static partial class Batches
    {
        /// A loose copy of `geo` as a plain triangle list with only position, normal and uv.
        public static BufferGeometry PlainCopy(BufferGeometry geo)
        {
            // Read straight across: `geo.clone()` would build a ready-made shape from scratch before copying it.
            var index = geo.index?.array;
            var g = new BufferGeometry();
            int n = index != null ? index.Length : geo.attributes["position"].count;
            foreach (var name in new List<string> { "position", "normal", "uv" })
            {
                var from = geo.attributes[name];
                int size = from?.itemSize ?? 2;
                if (from == null && name != "uv")
                    continue;
                var to = new float[n * size];
                if (from != null && index == null)
                    to.Set(from.array);
                else if (from != null)
                {
                    for (int i = 0, o = 0; i < n; i++)
                    {
                        for (int k = 0, at = index[i] * size; k < size; k++)
                            to[o++] = from.array[at++];
                    }
                }
                g.SetAttribute(name, new BufferAttribute(to, size));
            }
            return g;
        }
        /// One box as a plain triangle list, kept to size every other box from.
        internal static BufferGeometry unitBox = null;
        /// The same corners, normals and uv as `THREE.BoxGeometry(w, h, d)`, already a plain triangle list.
        public static BufferGeometry PlainBox(double w, double h, double d)
        {
            unitBox ??= PlainCopy(new BoxGeometry(1, 1, 1));
            var g = PlainCopy(unitBox);
            var p = g.attributes["position"].array;
            for (var i = 0; i < p.Length; i += 3)
            {
                p[i] = (float)(p[i] * w);
                p[i + 1] = (float)(p[i + 1] * h);
                p[i + 2] = (float)(p[i + 2] * d);
            }
            return g;
        }
        internal static readonly Beside<BufferGeometry, BatchThing> squares = new Beside<BufferGeometry, BatchThing>();
        /// The biggest side of a part of a room that nobody misses past FAR, in metres.
        public static readonly double TINY = 0.14;
        /// Whether a part of a room is too small to miss past FAR: a mug, a pen, a light switch.
        public static bool Tiny(BufferGeometry geo)
        {
            if (geo.boundingBox == null)
                geo.ComputeBoundingBox();
            var min = geo.boundingBox.min;
            var max = geo.boundingBox.max;
            return Js.Max(max.x - min.x, max.y - min.y, max.z - min.z) < TINY;
        }
        /// A can, a bottle or a table leg: a straight cylinder thin enough to pass for a square post past FAR.
        internal static bool ThinRod(BufferGeometry geo)
        {
            if (geo.GetType() != typeof(CylinderGeometry))
                return false;
            var it_1 = geo as CylinderGeometry;
            var a = it_1.radiusTop;
            var b = it_1.radiusBottom;
            var openEnded = it_1.openEnded;
            double r = Math.Max(a, b);
            if (openEnded || r > 0.12 || Math.Min(a, b) < r * 0.6)
                return false;
            geo.ComputeBoundingBox();
            var min = geo.boundingBox.min;
            var max = geo.boundingBox.max;
            return max.x - min.x < r * 2.01 && max.z - min.z < r * 2.01;
        }
        /// The square-edged box round a rounded one, worked out once per shape (again if it has been moved). `fat`: its width against the round one's.
        internal static BufferGeometry SquareOf(BufferGeometry geo, double fat = 1)
        {
            var version = geo.attributes["position"].version;
            var had = squares.Get(geo);
            if (had?.version != version)
            {
                geo.ComputeBoundingBox();
                var size = geo.boundingBox.GetSize(new Vector3());
                var at = geo.boundingBox.GetCenter(new Vector3());
                had = new BatchThing { version = version, box = PlainBox(size.x * fat, size.y, size.z * fat).Translate(at.x, at.y, at.z) };
                squares.Set(geo, had);
            }
            return had.box;
        }
        public static void Paint(BufferGeometry g, Color c)
        {
            var col = new float[(int)(g.attributes["position"].count * 3)];
            for (var i = 0; i < col.Length; i += 3)
            {
                col[i] = (float)c.r;
                col[i + 1] = (float)c.g;
                col[i + 2] = (float)c.b;
            }
            g.SetAttribute("color", new BufferAttribute(col, 3));
        }
        /// How far from a tile's middle the camera is when the tile turns square-edged, in metres.
        public static readonly double FAR = 44;
        /// Shows `near` close up and `far` from a distance. three.js picks per camera at draw time, so the
        /// bodycam and the incident video's cameras each get the right one. The meshes sit in groups because
        /// the video hides walls by switching a mesh's own `visible`, which the picker would switch back on.
        internal static LOD TwoDetail(Mesh near, Mesh far)
        {
            near.geometry.ComputeBoundingSphere();
            var at = near.geometry.boundingSphere.center;
            var lod = new LOD();
            lod.position.Set(at.x, 1.4, at.z);
            foreach (var (m, from) in new List<(Mesh, double)> { (near, 0), (far, FAR) })
            {
                var level = new Group();
                if (m != null)
                {
                    m.position.Copy(lod.position).Negate();
                    level.Add(m);
                }
                lod.AddLevel(level, from, 0.06);
            }
            return lod;
        }
        /// `least` for a town full of rooms: worth cutting early, most of it is behind you or behind a wall.
        public static readonly double BUILT_UP = 9000;
        /// Size of a map tile for the shared-colour piles, in metres.
        public const double TILE = 48;
        /// Groups geometries by the map tile their middle is in (only piles of `least` triangles or more are cut).
        public static List<List<BufferGeometry>> Tiles(List<BufferGeometry> geos, double least, double side = TILE)
        {
            double tris = 0;
            foreach (var g in geos)
                tris += g.attributes["position"].count / 3;
            if (tris < least)
                return new List<List<BufferGeometry>> { geos };
            var by = new JsMap<string, List<BufferGeometry>>();
            var c = new Vector3();
            foreach (var g in geos)
            {
                if (g.boundingBox == null)
                    g.ComputeBoundingBox();
                g.boundingBox.GetCenter(c);
                var k = $"{Js.Str(Math.Floor(c.x / side))},{Js.Str(Math.Floor(c.z / side))}";
                var list = by.Get(k);
                if (list != null)
                    list.Push(g);
                else
                    by.Set(k, new List<BufferGeometry> { g });
            }
            return new List<List<BufferGeometry>>(by.Values());
        }
        internal static readonly JsMap<bool, MeshToonMaterial> palettes = new JsMap<bool, MeshToonMaterial>();
        /// The shared white toon material that takes its colour from the vertices.
        internal static MeshToonMaterial PaletteMaterial(bool flat)
        {
            var m = palettes.Get(flat);
            if (m == null)
            {
                m = ToonUnique(new ToonOpts { color = 0xffffff, raw = true, smooth = !flat });
                m.vertexColors = true;
                palettes.Set(flat, m);
            }
            return m;
        }
        /// Whether a material is nothing but a colour on the toon ramp (so it can become vertex colour),
        /// and if so whether it is faceted. null when it has a texture, glows (unless `mayGlow`), blends or draws specially.
        public static bool? PlainFlat(Material mat, Side side = Side.Front, bool mayGlow = false)
        {
            var t = mat as MeshToonMaterial;
            if (t == null)
                return null;
            if (t.map != null || t.alphaMap != null || t.emissiveMap != null)
                return null;
            if (t.vertexColors || t.wireframe)
                return null;
            if (t.transparent || t.opacity != 1 || t.alphaTest != 0 || t.side != side)
                return null;
            if (!t.depthWrite || !t.depthTest || !t.colorWrite || t.polygonOffset || t.overAll)
                return null;
            if (!mayGlow && t.emissive.r + t.emissive.g + t.emissive.b > 0)
                return null;
            if (t.gradientMap != ToonGradient() || !t.fog || !t.toneMapped)
                return null;
            if (t.self != null)
                return null;
            return t.flatShading;
        }
        /// BoxGeometry with uv in metres: side faces run u along the wall and v up it.
        public static BufferGeometry MetreBox(double w, double h, double d)
        {
            var g = new BoxGeometry(w, h, d);
            var uv = g.attributes["uv"];
            // Face order: +x, -x, +y, -y, +z, -z; four vertices each.
            var dims = new List<(double, double)> { (d, h), (d, h), (w, d), (w, d), (w, h), (w, h) };
            dims.ForEach((a_, f) =>
                {
                    var (u, v) = a_;
                    for (var i = 0; i < 4; i++)
                        uv.SetXY(f * 4 + i, uv.GetX(f * 4 + i) * u, uv.GetY(f * 4 + i) * v);
            });
            return g;
        }
        /// One flat four-sided face a-b-c-d (counter-clockwise seen from the front), facing the way `out`
        /// points regardless of the order given. uv runs in metres: u along a-b, v along a-d.
        public static BufferGeometry QuadGeo(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 @out)
        {
            var flip = b.Clone().Sub(a).Cross(c.Clone().Sub(a)).Dot(@out) < 0;
            double u = b.DistanceTo(a);
            double v = d.DistanceTo(a);
            List<Vector3> pts = flip ? new List<Vector3> { a, c, b, a, d, c } : new List<Vector3> { a, b, c, a, c, d };
            var uvs = (flip ? new List<List<double>> { new List<double> { 0, 0 }, new List<double> { u, v }, new List<double> { u, 0 }, new List<double> { 0, 0 },
                new List<double> { 0, v }, new List<double> { u, v } } : new List<List<double>> { new List<double> { 0, 0 }, new List<double> { u, 0 }, new List<double> { u, v },
                new List<double> { 0, 0 }, new List<double> { u, v }, new List<double> { 0, v } }).Flat();
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pts.FlatMap(p => new List<double> { p.x, p.y, p.z }), 3));
            g.SetAttribute("uv", new Float32BufferAttribute(uvs, 2));
            g.ComputeVertexNormals();
            return g;
        }
        /// A flat triangle facing `out`; uv in metres from the first corner.
        public static BufferGeometry TriGeo(Vector3 a, Vector3 b, Vector3 c, Vector3 @out, Vector3 uAxis = null, Vector3 vAxis = null)
        {
            uAxis ??= new Vector3(1, 0, 0);
            vAxis ??= new Vector3(0, 1, 0);
            var flip = b.Clone().Sub(a).Cross(c.Clone().Sub(a)).Dot(@out) < 0;
            List<Vector3> pts = flip ? new List<Vector3> { a, c, b } : new List<Vector3> { a, b, c };
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pts.FlatMap(p => new List<double> { p.x, p.y, p.z }), 3));
            g.SetAttribute("uv", new Float32BufferAttribute(pts.FlatMap(p => new List<double> { p.Dot(uAxis), p.Dot(vAxis) }), 2));
            g.ComputeVertexNormals();
            return g;
        }
    }

    public sealed class AddOptions
    {
        public double? ry;
        public double? rx;
        public double? rz;
        public BatchFrame frame;
        public bool? small;
        public BufferGeometry far;
    }

    public sealed class BatchThing
    {
        public double version;
        public BufferGeometry box;
    }

}
