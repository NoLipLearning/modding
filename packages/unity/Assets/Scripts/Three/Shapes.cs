using System;
using System.Collections.Generic;
using PaidLeave.Shapes;

namespace PaidLeave.Three
{
    /// A list of numbers, so many to a corner. Stored as they are drawn (float), worked out in doubles.
    public class BufferAttribute : Remembered
    {
        public float[] array;
        public readonly int itemSize;
        public bool normalized;
        public int version;
        public int count => array.Length / itemSize;
        public bool needsUpdate { set { if (value) version++; } }
        public BufferAttribute(float[] array, double itemSize, bool normalized = false) { this.array = array; this.itemSize = (int)itemSize; this.normalized = normalized; }
        public BufferAttribute(List<double> list, double itemSize)
        {
            this.itemSize = (int)itemSize;
            array = new float[list.Count];
            for (var i = 0; i < array.Length; i++) array[i] = (float)list[i];
        }
        public BufferAttribute(double[] list, double itemSize) : this(new List<double>(list), itemSize) { }
        public double GetX(double i) => array[(int)i * itemSize];
        public double GetX(int i) => array[i * itemSize];
        public double GetY(double i) => array[(int)i * itemSize + 1];
        public double GetY(int i) => array[i * itemSize + 1];
        public double GetZ(double i) => array[(int)i * itemSize + 2];
        public double GetZ(int i) => array[i * itemSize + 2];
        public double GetW(double i) => array[(int)i * itemSize + 3];
        public BufferAttribute SetX(double i, double v) { array[(int)i * itemSize] = (float)v; return this; }
        public BufferAttribute SetY(double i, double v) { array[(int)i * itemSize + 1] = (float)v; return this; }
        public BufferAttribute SetZ(double i, double v) { array[(int)i * itemSize + 2] = (float)v; return this; }
        public BufferAttribute SetXY(double i, double x, double y) { var k = (int)i * itemSize; array[k] = (float)x; array[k + 1] = (float)y; return this; }
        public BufferAttribute SetXYZ(double i, double x, double y, double z) { var k = (int)i * itemSize; array[k] = (float)x; array[k + 1] = (float)y; array[k + 2] = (float)z; return this; }
        public BufferAttribute SetXYZ(int i, double x, double y, double z) { var k = i * itemSize; array[k] = (float)x; array[k + 1] = (float)y; array[k + 2] = (float)z; return this; }
        public BufferAttribute SetXYZW(double i, double x, double y, double z, double w) { SetXYZ(i, x, y, z); array[(int)i * itemSize + 3] = (float)w; return this; }
        public double GetComponent(double i, double k) => array[(int)i * itemSize + (int)k];
        public BufferAttribute SetComponent(double i, double k, double v) { array[(int)i * itemSize + (int)k] = (float)v; return this; }
        public BufferAttribute Clone() => new BufferAttribute((float[])array.Clone(), itemSize, normalized);
        public BufferAttribute SetUsage(object how) => this;
    }
    public class Float32BufferAttribute : BufferAttribute
    {
        public Float32BufferAttribute(List<double> list, double itemSize) : base(list, itemSize) { }
        public Float32BufferAttribute(double[] list, double itemSize) : base(list, itemSize) { }
        public Float32BufferAttribute(float[] list, double itemSize) : base((float[])list.Clone(), itemSize) { }
    }

    /// The lists of a shape by name, in the order they were given.
    public sealed class Attributes : Dictionary<string, BufferAttribute>
    {
        /// One that is not there is null.
        public new BufferAttribute this[string k] { get => Get(k); set { base[k] = value; changed++; } }
        /// Goes up with every list that is put in or taken out, so that whoever draws it need not look them all up again.
        public int changed;
        public new bool Remove(string k) { changed++; return base.Remove(k); }
        public new void Add(string k, BufferAttribute a) { changed++; base.Add(k, a); }
        public new void Clear() { changed++; base.Clear(); }
        BufferAttribute Get(string k) => TryGetValue(k, out var a) ? a : null;
        void Set(string k, BufferAttribute a) { if (a == null) Remove(k); else this[k] = a; }
        public BufferAttribute position { get => Get("position"); set => Set("position", value); }
        public BufferAttribute normal { get => Get("normal"); set => Set("normal", value); }
        public BufferAttribute uv { get => Get("uv"); set => Set("uv", value); }
        public BufferAttribute color { get => Get("color"); set => Set("color", value); }
    }

    /// Which corners, three to a triangle.
    public sealed class Index
    {
        public int[] array;
        public Index(int[] array) { this.array = array; }
        public int count => array.Length;
        public int GetX(double i) => array[(int)i];
        public Index Clone() => new Index((int[])array.Clone());
    }

    /// Triangles: what everything that is drawn is made of.
    public class BufferGeometry : Remembered
    {
        public sealed class Part { public int start, count, materialIndex; }
        static int made;
        public readonly int id = System.Threading.Interlocked.Increment(ref made);
        public string name = "";
        internal object drawer;
        /// Drawn in place of this one, for somebody far away; everything else still asks this one.
        public BufferGeometry instead;
        public Index index;
        public Attributes attributes = new Attributes();
        public List<Part> groups = new List<Part>();
        public Box3 boundingBox;
        public Sphere boundingSphere;
        public Dictionary<string, object> userData = new Dictionary<string, object>();
        /// The first so many corners are drawn, or all.
        public double drawCount = double.PositiveInfinity;

        public BufferAttribute GetAttribute(string k) => attributes.TryGetValue(k, out var a) ? a : null;
        public BufferGeometry SetAttribute(string k, BufferAttribute a) { attributes[k] = a; return this; }
        public BufferGeometry DeleteAttribute(string k) { attributes.Remove(k); return this; }
        public bool HasAttribute(string k) => attributes.ContainsKey(k);
        public Index GetIndex() => index;
        public BufferGeometry SetIndex(Index i) { index = i; return this; }
        public BufferGeometry SetIndex(List<int> i) { index = new Index(i.ToArray()); return this; }
        public BufferGeometry SetIndex(List<double> l)
        {
            var a = new int[l.Count];
            for (var i = 0; i < a.Length; i++) a[i] = (int)l[i];
            index = new Index(a);
            return this;
        }
        public void AddGroup(double start, double count, double material = 0) => groups.Add(new Part { start = (int)start, count = (int)count, materialIndex = (int)material });
        public void ClearGroups() => groups = new List<Part>();
        public void SetDrawRange(double start, double count) { if (start != 0) throw new ArgumentException("drawing starts at the first corner"); drawCount = count; }
        public void Dispose() => Drawn.Drop(ref drawer);

        public BufferGeometry ApplyMatrix4(Matrix4 m)
        {
            var v = new Vector3();
            if (attributes.position is { } p)
            {
                for (var i = 0; i < p.count; i++) { v.FromBufferAttribute(p, i).ApplyMatrix4(m); p.SetXYZ(i, v.x, v.y, v.z); }
                p.needsUpdate = true;
            }
            if (attributes.normal is { } n)
            {
                var turn = new Matrix3().GetNormalMatrix(m);
                for (var i = 0; i < n.count; i++) { v.FromBufferAttribute(n, i).ApplyNormalMatrix(turn); n.SetXYZ(i, v.x, v.y, v.z); }
                n.needsUpdate = true;
            }
            if (boundingBox != null) ComputeBoundingBox();
            if (boundingSphere != null) ComputeBoundingSphere();
            return this;
        }
        public BufferGeometry ApplyQuaternion(Quaternion q) => ApplyMatrix4(new Matrix4().MakeRotationFromQuaternion(q));
        public BufferGeometry RotateX(double a) => ApplyMatrix4(new Matrix4().MakeRotationX(a));
        public BufferGeometry RotateY(double a) => ApplyMatrix4(new Matrix4().MakeRotationY(a));
        public BufferGeometry RotateZ(double a) => ApplyMatrix4(new Matrix4().MakeRotationZ(a));
        public BufferGeometry Translate(double x, double y, double z) => ApplyMatrix4(new Matrix4().MakeTranslation(x, y, z));
        public BufferGeometry Scale(double x, double y, double z) => ApplyMatrix4(new Matrix4().MakeScale(x, y, z));
        public BufferGeometry LookAt(Vector3 at) { var o = new Object3D(); o.LookAt(at); o.UpdateMatrix(); return ApplyMatrix4(o.matrix); }
        public BufferGeometry Center()
        {
            ComputeBoundingBox();
            var c = boundingBox.GetCenter(new Vector3()).Negate();
            return Translate(c.x, c.y, c.z);
        }
        public BufferGeometry SetFromPoints(List<Vector3> points)
        {
            var l = new List<double>();
            foreach (var p in points) { l.Add(p.x); l.Add(p.y); l.Add(p.z); }
            return SetAttribute("position", new Float32BufferAttribute(l, 3));
        }
        public void ComputeBoundingBox() { boundingBox ??= new Box3(); boundingBox.SetFromBufferAttribute(attributes.position); }
        public void ComputeBoundingSphere()
        {
            boundingSphere ??= new Sphere();
            var p = attributes.position;
            if (p == null) return;
            box.SetFromBufferAttribute(p).GetCenter(boundingSphere.center);
            double far = 0, x = boundingSphere.center.x, y = boundingSphere.center.y, z = boundingSphere.center.z;
            var at = p.array;
            for (int k = 0, step = p.itemSize; k + step <= at.Length; k += step)
            {
                double dx = x - at[k], dy = y - at[k + 1], dz = z - at[k + 2], d = dx * dx + dy * dy + dz * dz;
                if (!(d <= far)) far = d;
            }
            boundingSphere.radius = Math.Sqrt(far);
        }
        [ThreadStatic] static Box3 working;
        static Box3 box => working ??= new Box3();
        /// Normals from the triangles as they lie; corners that are shared get the middle of their faces.
        public void ComputeVertexNormals()
        {
            var p = attributes.position;
            if (p == null) return;
            var n = attributes.normal;
            if (n == null || n.count != p.count) SetAttribute("normal", n = new BufferAttribute(new float[p.count * 3], 3));
            else Array.Clear(n.array, 0, n.array.Length);
            float[] at = p.array, to = n.array;
            int size = p.itemSize, wide = n.itemSize;
            var order = index?.array;
            var many = order?.Length ?? p.count / 3 * 3;
            for (var i = 0; i + 2 < many; i += 3)
            {
                int ia = i, ib = i + 1, ic = i + 2;
                if (order != null) { ia = order[ia]; ib = order[ib]; ic = order[ic]; }
                int a = ia * size, b = ib * size, c = ic * size;
                double bx = at[b], by = at[b + 1], bz = at[b + 2];
                double cx = at[c] - bx, cy = at[c + 1] - by, cz = at[c + 2] - bz, ax = at[a] - bx, ay = at[a + 1] - by, az = at[a + 2] - bz;
                double x = cy * az - cz * ay, y = cz * ax - cx * az, z = cx * ay - cy * ax;
                a = ia * wide; b = ib * wide; c = ic * wide;
                to[a] = (float)(to[a] + x); to[a + 1] = (float)(to[a + 1] + y); to[a + 2] = (float)(to[a + 2] + z);
                to[b] = (float)(to[b] + x); to[b + 1] = (float)(to[b + 1] + y); to[b + 2] = (float)(to[b + 2] + z);
                to[c] = (float)(to[c] + x); to[c + 1] = (float)(to[c + 1] + y); to[c + 2] = (float)(to[c + 2] + z);
            }
            NormalizeNormals();
            n.needsUpdate = true;
        }
        public void NormalizeNormals()
        {
            var n = attributes.normal;
            var l = n.array;
            for (int k = 0, step = n.itemSize; k + step <= l.Length; k += step)
            {
                double x = l[k], y = l[k + 1], z = l[k + 2], r = Math.Sqrt(x * x + y * y + z * z);
                r = 1 / (r == 0 ? 1 : r);
                l[k] = (float)(x * r); l[k + 1] = (float)(y * r); l[k + 2] = (float)(z * r);
            }
        }
        /// Every triangle with corners of its own.
        public BufferGeometry ToNonIndexed()
        {
            if (index == null) return this;
            var to = new BufferGeometry();
            foreach (var (k, a) in attributes)
            {
                var w = a.itemSize;
                var l = new float[index.count * w];
                for (var i = 0; i < index.count; i++) Array.Copy(a.array, index.array[i] * w, l, i * w, w);
                to.SetAttribute(k, new BufferAttribute(l, w, a.normalized));
            }
            foreach (var g in groups) to.AddGroup(g.start, g.count, g.materialIndex);
            return to;
        }
        public BufferGeometry Clone() => new BufferGeometry().Copy(this);
        public BufferGeometry Copy(BufferGeometry o)
        {
            name = o.name;
            index = o.index?.Clone();
            attributes = new Attributes();
            foreach (var (k, a) in o.attributes) attributes[k] = a.Clone();
            groups = new List<Part>();
            foreach (var g in o.groups) AddGroup(g.start, g.count, g.materialIndex);
            boundingBox = o.boundingBox?.Clone();
            boundingSphere = o.boundingSphere == null ? null : new Sphere(o.boundingSphere.center.Clone(), o.boundingSphere.radius);
            (drawCount, userData) = (o.drawCount, o.userData);
            return this;
        }

        /// All of them as one shape, or null if they don't hold the same lists.
        public static BufferGeometry Merge(IReadOnlyList<BufferGeometry> all, bool parts = false)
        {
            var first = all[0];
            var to = new BufferGeometry();
            int corners = 0, indices = 0, at = 0;
            for (var i = 0; i < all.Count; i++)
            {
                var g = all[i];
                if ((g.index != null) != (first.index != null) || g.attributes.Count != first.attributes.Count) return null;
                foreach (var (k, a) in first.attributes) if (g.GetAttribute(k) is not { } b || b.itemSize != a.itemSize || b.normalized != a.normalized) return null;
                corners += g.attributes.position.count;
                indices += g.index?.count ?? 0;
                if (!parts) continue;
                var n = g.index?.count ?? g.attributes.position.count;
                to.AddGroup(at, n, i);
                at += n;
            }
            if (first.index != null)
            {
                var l = new int[indices];
                int k = 0, from = 0;
                foreach (var g in all)
                {
                    foreach (var i in g.index.array) l[k++] = i + from;
                    from += g.attributes.position.count;
                }
                to.index = new Index(l);
            }
            foreach (var (k, a) in first.attributes)
            {
                var l = new float[corners * a.itemSize];
                at = 0;
                foreach (var g in all) { var s = g.attributes[k].array; Array.Copy(s, 0, l, at, s.Length); at += s.Length; }
                to.SetAttribute(k, new BufferAttribute(l, a.itemSize, a.normalized));
            }
            return to;
        }

        /// A shape as it is being made, corner by corner.
        protected sealed class Making
        {
            public readonly List<float> at = new List<float>(), way = new List<float>(), uv = new List<float>();
            public readonly List<int> faces = new List<int>();
            public int count => at.Count / 3;
            public void Corner(double x, double y, double z, double nx, double ny, double nz, double u, double v)
            {
                at.Add((float)x); at.Add((float)y); at.Add((float)z);
                way.Add((float)nx); way.Add((float)ny); way.Add((float)nz);
                uv.Add((float)u); uv.Add((float)v);
            }
            public void Face(int a, int b, int c) { faces.Add(a); faces.Add(b); faces.Add(c); }
            /// Squares between rows of `wide` + 1 corners.
            public void Grid(int from, int wide, int high)
            {
                for (var j = 0; j < high; j++)
                    for (var i = 0; i < wide; i++)
                    {
                        int a = from + i + (wide + 1) * j, b = a + wide + 1;
                        Face(a, b, a + 1);
                        Face(b, b + 1, a + 1);
                    }
            }
        }
        protected void Take(Making m, bool faces = true)
        {
            if (faces) index = new Index(m.faces.ToArray());
            attributes.position = new BufferAttribute(m.at.ToArray(), 3);
            attributes.normal = new BufferAttribute(m.way.ToArray(), 3);
            attributes.uv = new BufferAttribute(m.uv.ToArray(), 2);
        }
    }

    // The makers: the same corners in the same order as the ones of three.js.

    /// A box with rounded edges and corners, the one from three.js's extras. With no segments it is a plain unit box.
    public class RoundedBoxGeometry : BoxGeometry
    {
        public RoundedBoxGeometry(double width = 1, double height = 1, double depth = 1, int segments = 2, double radius = 0.1)
            : base(1, 1, 1, segments * 2 + 1, segments * 2 + 1, segments * 2 + 1)
        {
            var total = segments * 2 + 1;
            radius = Math.Min(Math.Min(width / 2, height / 2), Math.Min(depth / 2, radius));
            if (total == 1) return;
            var loose = ToNonIndexed();
            index = null;
            foreach (var part in new[] { "position", "normal", "uv" }) SetAttribute(part, loose.attributes[part]);
            float[] at = attributes["position"].array, facing = attributes["normal"].array, uv = attributes["uv"].array;
            double bx = width / 2 - radius, by = height / 2 - radius, bz = depth / 2 - radius, half = 0.5 / total;
            var faceTris = at.Length / 6;
            for (int i = 0, j = 0; i < at.Length; i += 3, j += 2)
            {
                double x = at[i], y = at[i + 1], z = at[i + 2];
                var n = new Vector3(x - Math.Sign(x) * half, y - Math.Sign(y) * half, z - Math.Sign(z) * half).Normalize();
                at[i] = (float)(bx * Math.Sign(x) + n.x * radius);
                at[i + 1] = (float)(by * Math.Sign(y) + n.y * radius);
                at[i + 2] = (float)(bz * Math.Sign(z) + n.z * radius);
                facing[i] = (float)n.x; facing[i + 1] = (float)n.y; facing[i + 2] = (float)n.z;
                double u, v;
                switch (i / faceTris)
                {
                    case 0: { var f = new Vector3(1, 0, 0); u = Across(f, n, 2, 1, radius, depth); v = 1 - Across(f, n, 1, 2, radius, height); break; }
                    case 1: { var f = new Vector3(-1, 0, 0); u = 1 - Across(f, n, 2, 1, radius, depth); v = 1 - Across(f, n, 1, 2, radius, height); break; }
                    case 2: { var f = new Vector3(0, 1, 0); u = 1 - Across(f, n, 0, 2, radius, width); v = Across(f, n, 2, 0, radius, depth); break; }
                    case 3: { var f = new Vector3(0, -1, 0); u = 1 - Across(f, n, 0, 2, radius, width); v = 1 - Across(f, n, 2, 0, radius, depth); break; }
                    case 4: { var f = new Vector3(0, 0, 1); u = 1 - Across(f, n, 0, 1, radius, width); v = 1 - Across(f, n, 1, 0, radius, height); break; }
                    default: { var f = new Vector3(0, 0, -1); u = Across(f, n, 0, 1, radius, width); v = 1 - Across(f, n, 1, 0, radius, height); break; }
                }
                uv[j] = (float)u; uv[j + 1] = (float)v;
            }
        }

        /// How far across the picture a corner is (axes: 0 is x, 1 is y, 2 is z).
        static double Across(Vector3 face, Vector3 normal, int uvAxis, int gone, double radius, double side)
        {
            double arc = 2 * Math.PI * radius / 4, middle = Math.Max(side - 2 * radius, 0);
            var n = new Vector3(gone == 0 ? 0 : normal.x, gone == 1 ? 0 : normal.y, gone == 2 ? 0 : normal.z).Normalize();
            double ofArc = 0.5 * arc / (arc + middle), turned = 1 - n.AngleTo(face) / (Math.PI / 4);
            var along = uvAxis == 0 ? n.x : uvAxis == 1 ? n.y : n.z;
            return Math.Sign(along) == 1 ? turned * ofArc : middle / (arc + middle) + ofArc + ofArc * (1 - turned);
        }
    }

    public class BoxGeometry : BufferGeometry
    {
        public BoxGeometry(double w = 1, double h = 1, double d = 1, double nx = 1, double ny = 1, double nz = 1)
        {
            var m = new Making();
            // `at` turns (across, down, out) into (x, y, z).
            void Side(int part, double wide, double high, double deep, double gridX, double gridY, int us, int vs, Func<double, double, double, (double, double, double)> at)
            {
                int gx = (int)gridX, gy = (int)gridY, from = m.count, first = m.faces.Count;
                double sw = wide / gx, sh = high / gy, hw = wide / 2, hh = high / 2, hd = deep / 2;
                var (ox, oy, oz) = at(0, 0, deep > 0 ? 1 : -1);
                for (var j = 0; j <= gy; j++)
                    for (var i = 0; i <= gx; i++)
                    {
                        var (x, y, z) = at((i * sw - hw) * us, (j * sh - hh) * vs, hd);
                        m.Corner(x, y, z, ox, oy, oz, (double)i / gx, 1 - (double)j / gy);
                    }
                m.Grid(from, gx, gy);
                AddGroup(first, m.faces.Count - first, part);
            }
            Side(0, d, h, w, nz, ny, -1, -1, (u, v, o) => (o, v, u));
            Side(1, d, h, -w, nz, ny, 1, -1, (u, v, o) => (o, v, u));
            Side(2, w, d, h, nx, nz, 1, 1, (u, v, o) => (u, o, v));
            Side(3, w, d, -h, nx, nz, 1, -1, (u, v, o) => (u, o, v));
            Side(4, w, h, d, nx, ny, 1, -1, (u, v, o) => (u, v, o));
            Side(5, w, h, -d, nx, ny, -1, -1, (u, v, o) => (u, v, o));
            Take(m);
        }
    }
    /// Flat, facing +z.
    public class PlaneGeometry : BufferGeometry
    {
        public PlaneGeometry(double w = 1, double h = 1, double across = 1, double down = 1)
        {
            int nx = (int)across, ny = (int)down;
            double sw = w / nx, sh = h / ny;
            var m = new Making();
            for (var j = 0; j <= ny; j++)
                for (var i = 0; i <= nx; i++)
                    m.Corner(i * sw - w / 2, -(j * sh - h / 2), 0, 0, 0, 1, (double)i / nx, 1 - (double)j / ny);
            m.Grid(0, nx, ny);
            Take(m);
        }
    }
    /// Standing along y, `top` and `foot` wide (radius).
    public class CylinderGeometry : BufferGeometry
    {
        public readonly double radiusTop, radiusBottom;
        public readonly bool openEnded;
        public CylinderGeometry(double top = 1, double foot = 1, double h = 1, double around = 32, double along = 1, bool open = false, double from = 0, double turn = Math.PI * 2)
        {
            (radiusTop, radiusBottom, openEnded) = (top, foot, open);
            int seg = (int)Math.Floor(around), rows = (int)Math.Floor(along);
            var m = new Making();
            var slope = (foot - top) / h;
            for (var j = 0; j <= rows; j++)
            {
                var v = (double)j / rows;
                var r = v * (foot - top) + top;
                for (var i = 0; i <= seg; i++)
                {
                    var u = (double)i / seg;
                    var a = u * turn + from;
                    double s = Math.Sin(a), c = Math.Cos(a);
                    var n = new Vector3(s, slope, c).Normalize();
                    m.Corner(r * s, -v * h + h / 2, r * c, n.x, n.y, n.z, u, 1 - v);
                }
            }
            for (var i = 0; i < seg; i++)
                for (var j = 0; j < rows; j++)
                {
                    int a = j * (seg + 1) + i, b = a + seg + 1;
                    if (top > 0 || j != 0) m.Face(a, b, a + 1);
                    if (foot > 0 || j != rows - 1) m.Face(b, b + 1, a + 1);
                }
            AddGroup(0, m.faces.Count, 0);
            void Lid(double r, int up)
            {
                int mid = m.count, first = m.faces.Count;
                for (var i = 0; i < seg; i++) m.Corner(0, h / 2 * up, 0, 0, up, 0, 0.5, 0.5);
                for (var i = 0; i <= seg; i++)
                {
                    var a = (double)i / seg * turn + from;
                    double c = Math.Cos(a), s = Math.Sin(a);
                    m.Corner(r * s, h / 2 * up, r * c, 0, up, 0, c * 0.5 + 0.5, s * 0.5 * up + 0.5);
                }
                for (var i = 0; i < seg; i++)
                    if (up > 0) m.Face(mid + seg + i, mid + seg + i + 1, mid + i);
                    else m.Face(mid + seg + i + 1, mid + seg + i, mid + i);
                AddGroup(first, m.faces.Count - first, up > 0 ? 1 : 2);
            }
            if (!open && top > 0) Lid(top, 1);
            if (!open && foot > 0) Lid(foot, -1);
            Take(m);
        }
    }
    public class ConeGeometry : CylinderGeometry
    {
        public ConeGeometry(double r = 1, double h = 1, double around = 32, double along = 1, bool open = false, double from = 0, double turn = Math.PI * 2) : base(0, r, h, around, along, open, from, turn) { }
    }
    public class SphereGeometry : BufferGeometry
    {
        public SphereGeometry(double r = 1, double around = 32, double down = 16, double from = 0, double turn = Math.PI * 2, double top = 0, double drop = Math.PI)
        {
            int wide = Math.Max(3, (int)Math.Floor(around)), high = Math.Max(2, (int)Math.Floor(down));
            var end = Math.Min(top + drop, Math.PI);
            var m = new Making();
            for (var j = 0; j <= high; j++)
            {
                var v = (double)j / high;
                var y = r * Math.Cos(top + v * drop);
                var ring = Math.Sqrt(r * r - y * y);
                var shift = j == 0 && top == 0 ? 0.5 / wide : j == high && end == Math.PI ? -0.5 / wide : 0;
                for (var i = 0; i <= wide; i++)
                {
                    var u = (double)i / wide;
                    var a = from + u * turn;
                    var p = new Vector3(-ring * Math.Cos(a), y, ring * Math.Sin(a));
                    var n = p.Clone().Normalize();
                    m.Corner(p.x, p.y, p.z, n.x, n.y, n.z, u + shift, 1 - v);
                }
            }
            for (var j = 0; j < high; j++)
                for (var i = 0; i < wide; i++)
                {
                    int b = j * (wide + 1) + i, a = b + 1, c = b + wide + 1, d = c + 1;
                    if (j != 0 || top > 0) m.Face(a, b, d);
                    if (j != high - 1 || end < Math.PI) m.Face(b, c, d);
                }
            Take(m);
        }
    }
    /// A ring, or `arc` of one, standing in x and y: `r` to the middle of the tube, `tube` thick (radius).
    public class TorusGeometry : BufferGeometry
    {
        public TorusGeometry(double r = 1, double tube = 0.4, double round = 12, double length = 48, double arc = Math.PI * 2)
        {
            int around = (int)Math.Floor(round), along = (int)Math.Floor(length);
            var m = new Making();
            for (var j = 0; j <= around; j++)
            {
                var v = (double)j / around * (Math.PI * 2);
                for (var i = 0; i <= along; i++)
                {
                    var u = (double)i / along * arc;
                    var p = new Vector3((r + tube * Math.Cos(v)) * Math.Cos(u), (r + tube * Math.Cos(v)) * Math.Sin(u), tube * Math.Sin(v));
                    var n = p.Clone().Sub(new Vector3(r * Math.Cos(u), r * Math.Sin(u), 0)).Normalize();
                    m.Corner(p.x, p.y, p.z, n.x, n.y, n.z, (double)i / along, (double)j / around);
                }
            }
            for (var j = 1; j <= around; j++)
                for (var i = 1; i <= along; i++)
                {
                    int a = (along + 1) * j + i - 1, b = (along + 1) * (j - 1) + i - 1;
                    m.Face(a, b, a + 1);
                    m.Face(b, b + 1, a + 1);
                }
            Take(m);
        }
    }
    /// A flat disc, or a slice of one, facing +z.
    public class CircleGeometry : BufferGeometry
    {
        public CircleGeometry(double r = 1, double around = 32, double from = 0, double turn = Math.PI * 2)
        {
            var seg = (int)Math.Max(3, around);
            var m = new Making();
            m.Corner(0, 0, 0, 0, 0, 1, 0.5, 0.5);
            for (var i = 0; i <= seg; i++)
            {
                var a = from + (double)i / seg * turn;
                double x = r * Math.Cos(a), y = r * Math.Sin(a);
                m.Corner(x, y, 0, 0, 0, 1, (x / r + 1) / 2, (y / r + 1) / 2);
            }
            for (var i = 1; i <= seg; i++) m.Face(i, i + 1, 0);
            Take(m);
        }
    }
    /// A flat ring facing +z.
    public class RingGeometry : BufferGeometry
    {
        public RingGeometry(double inner = 0.5, double outer = 1, double around = 32, double rings = 1, double from = 0, double turn = Math.PI * 2)
        {
            int seg = (int)Math.Max(3, around), rows = (int)Math.Max(1, rings);
            var m = new Making();
            var r = inner;
            var step = (outer - inner) / rows;
            for (var j = 0; j <= rows; j++, r += step)
                for (var i = 0; i <= seg; i++)
                {
                    var a = from + (double)i / seg * turn;
                    double x = r * Math.Cos(a), y = r * Math.Sin(a);
                    m.Corner(x, y, 0, 0, 0, 1, (x / outer + 1) / 2, (y / outer + 1) / 2);
                }
            m.Grid(0, seg, rows);
            Take(m);
        }
    }
    /// An outline (how far out, how high) turned round y, as on a lathe.
    public class LatheGeometry : BufferGeometry
    {
        public LatheGeometry(List<Vector2> line, double around = 12, double from = 0, double turn = Math.PI * 2)
        {
            var seg = (int)Math.Floor(around);
            turn = Math.Max(0, Math.Min(Math.PI * 2, turn));
            var m = new Making();
            var last = line.Count - 1;
            var ways = new Vector3[line.Count];
            var was = new Vector3();
            for (var j = 0; j <= last; j++)
            {
                if (j == last && j > 0) { ways[j] = was.Normalize(); break; }
                var n = new Vector3(line[j + 1].y - line[j].y, -(line[j + 1].x - line[j].x), 0);
                ways[j] = (j == 0 ? n.Clone() : n.Clone().Add(was)).Normalize();
                was = n;
            }
            for (var i = 0; i <= seg; i++)
            {
                var a = from + i * (1.0 / seg) * turn;
                double s = Math.Sin(a), c = Math.Cos(a);
                for (var j = 0; j <= last; j++)
                    m.Corner(line[j].x * s, line[j].y, line[j].x * c, ways[j].x * s, ways[j].y, ways[j].x * c, (double)i / seg, (double)j / last);
            }
            for (var i = 0; i < seg; i++)
                for (var j = 0; j < last; j++)
                {
                    int a = j + i * line.Count, b = a + line.Count;
                    m.Face(a, b, a + 1);
                    m.Face(b + 1, a + 1, b);
                }
            Take(m);
        }
    }
    /// A rod with round ends, standing along y.
    public class CapsuleGeometry : BufferGeometry
    {
        public CapsuleGeometry(double r = 1, double h = 1, double ends = 4, double around = 8, double along = 1)
        {
            h = Math.Max(0, h);
            int cap = Math.Max(1, (int)Math.Floor(ends)), seg = Math.Max(3, (int)Math.Floor(around)), mid = Math.Max(1, (int)Math.Floor(along));
            var m = new Making();
            double arc = Math.PI / 2 * r, whole = 2 * arc + h;
            var rows = cap * 2 + mid;
            for (var j = 0; j <= rows; j++)
            {
                double y, out_, up, gone;
                if (j <= cap)
                {
                    var k = (double)j / cap;
                    var a = k * Math.PI / 2;
                    (y, out_, up, gone) = (-h / 2 - r * Math.Cos(a), r * Math.Sin(a), -r * Math.Cos(a), k * arc);
                }
                else if (j <= cap + mid)
                {
                    var k = (double)(j - cap) / mid;
                    (y, out_, up, gone) = (-h / 2 + k * h, r, 0, arc + k * h);
                }
                else
                {
                    var k = (double)(j - cap - mid) / cap;
                    var a = k * Math.PI / 2;
                    (y, out_, up, gone) = (h / 2 + r * Math.Sin(a), r * Math.Cos(a), r * Math.Sin(a), arc + h + k * arc);
                }
                var v = Math.Max(0, Math.Min(1, gone / whole));
                var shift = j == 0 ? 0.5 / seg : j == rows ? -0.5 / seg : 0;
                for (var i = 0; i <= seg; i++)
                {
                    var u = (double)i / seg;
                    var a = u * Math.PI * 2;
                    double x = -out_ * Math.Cos(a), z = out_ * Math.Sin(a);
                    var n = new Vector3(x, up, z).Normalize();
                    m.Corner(x, y, z, n.x, n.y, n.z, u + shift, v);
                }
                if (j == 0) continue;
                for (var i = 0; i < seg; i++)
                {
                    int a = (j - 1) * (seg + 1) + i, b = a + seg + 1;
                    m.Face(a, a + 1, b);
                    m.Face(a + 1, b + 1, b);
                }
            }
            Take(m);
        }
    }

    public class PolyhedronGeometry : BufferGeometry
    {
        public PolyhedronGeometry(double[] points, int[] faces, double radius = 1, double fine = 0)
        {
            var cols = (int)fine + 1;
            var all = new List<Vector3>();
            Vector3 At(int i) => new Vector3(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]);
            for (var f = 0; f < faces.Length; f += 3)
            {
                Vector3 a = At(faces[f]), b = At(faces[f + 1]), c = At(faces[f + 2]);
                var v = new Vector3[cols + 1][];
                for (var i = 0; i <= cols; i++)
                {
                    v[i] = new Vector3[cols - i + 1];
                    Vector3 aj = a.Clone().Lerp(c, (double)i / cols), bj = b.Clone().Lerp(c, (double)i / cols);
                    for (var j = 0; j <= cols - i; j++) v[i][j] = j == 0 && i == cols ? aj : aj.Clone().Lerp(bj, (double)j / (cols - i));
                }
                for (var i = 0; i < cols; i++)
                    for (var j = 0; j < 2 * (cols - i) - 1; j++)
                    {
                        var k = j / 2;
                        if (j % 2 == 0) { all.Add(v[i][k + 1]); all.Add(v[i + 1][k]); all.Add(v[i][k]); }
                        else { all.Add(v[i][k + 1]); all.Add(v[i + 1][k + 1]); all.Add(v[i + 1][k]); }
                    }
            }
            for (var i = 0; i < all.Count; i++) all[i] = all[i].Clone().Normalize().MultiplyScalar(radius);
            static double Round(Vector3 v) => Math.Atan2(v.z, -v.x);
            var uv = new double[all.Count * 2];
            for (var i = 0; i < all.Count; i++)
            {
                var p = all[i];
                uv[i * 2] = Round(p) / 2 / Math.PI + 0.5;
                uv[i * 2 + 1] = 1 - (Math.Atan2(-p.y, Math.Sqrt(p.x * p.x + p.z * p.z)) / Math.PI + 0.5);
            }
            for (var i = 0; i < all.Count; i += 3)
            {
                var way = Round(all[i].Clone().Add(all[i + 1]).Add(all[i + 2]).DivideScalar(3));
                for (var k = i; k < i + 3; k++)
                {
                    if (way < 0 && uv[k * 2] == 1) uv[k * 2] = 0;
                    if (all[k].x == 0 && all[k].z == 0) uv[k * 2] = way / 2 / Math.PI + 0.5;
                }
                double x0 = uv[i * 2], x1 = uv[i * 2 + 2], x2 = uv[i * 2 + 4];
                if (Math.Max(Math.Max(x0, x1), x2) <= 0.9 || Math.Min(Math.Min(x0, x1), x2) >= 0.1) continue;
                for (var k = i; k < i + 3; k++) if (uv[k * 2] < 0.2) uv[k * 2] += 1;
            }
            var m = new Making();
            for (var i = 0; i < all.Count; i++) { var p = all[i]; m.Corner(p.x, p.y, p.z, p.x, p.y, p.z, uv[i * 2], uv[i * 2 + 1]); }
            Take(m, false);
            if (cols == 1) ComputeVertexNormals(); else NormalizeNormals();
        }
        protected static readonly double T = (1 + Math.Sqrt(5)) / 2, R = 1 / T;
    }
    public class IcosahedronGeometry : PolyhedronGeometry
    {
        static readonly double[] P = { -1, T, 0, 1, T, 0, -1, -T, 0, 1, -T, 0, 0, -1, T, 0, 1, T, 0, -1, -T, 0, 1, -T, T, 0, -1, T, 0, 1, -T, 0, -1, -T, 0, 1 };
        static readonly int[] F = { 0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1 };
        public IcosahedronGeometry(double radius = 1, double fine = 0) : base(P, F, radius, fine) { }
    }
    public class DodecahedronGeometry : PolyhedronGeometry
    {
        static readonly double[] P =
        {
            -1, -1, -1, -1, -1, 1, -1, 1, -1, -1, 1, 1, 1, -1, -1, 1, -1, 1, 1, 1, -1, 1, 1, 1,
            0, -R, -T, 0, -R, T, 0, R, -T, 0, R, T, -R, -T, 0, -R, T, 0, R, -T, 0, R, T, 0, -T, 0, -R, T, 0, -R, -T, 0, R, T, 0, R,
        };
        static readonly int[] F =
        {
            3, 11, 7, 3, 7, 15, 3, 15, 13, 7, 19, 17, 7, 17, 6, 7, 6, 15, 17, 4, 8, 17, 8, 10, 17, 10, 6, 8, 0, 16, 8, 16, 2, 8, 2, 10,
            0, 12, 1, 0, 1, 18, 0, 18, 16, 6, 10, 2, 6, 2, 13, 6, 13, 15, 2, 16, 18, 2, 18, 3, 2, 3, 13, 18, 1, 9, 18, 9, 11, 18, 11, 3,
            4, 14, 12, 4, 12, 0, 4, 0, 8, 11, 9, 5, 11, 5, 19, 11, 19, 7, 19, 5, 14, 19, 14, 4, 19, 4, 17, 1, 12, 14, 1, 14, 5, 1, 5, 9,
        };
        public DodecahedronGeometry(double radius = 1, double fine = 0) : base(P, F, radius, fine) { }
    }
    public class TetrahedronGeometry : PolyhedronGeometry
    {
        public TetrahedronGeometry(double radius = 1, double fine = 0) : base(new double[] { 1, 1, 1, -1, -1, 1, -1, 1, -1, 1, -1, -1 }, new[] { 2, 1, 0, 0, 3, 2, 1, 3, 0, 2, 3, 1 }, radius, fine) { }
    }
    public class OctahedronGeometry : PolyhedronGeometry
    {
        public OctahedronGeometry(double radius = 1, double fine = 0) : base(new double[] { 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 1, 0, 0, -1 }, new[] { 0, 2, 4, 0, 4, 3, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 3, 1, 3, 4, 1, 4, 2 }, radius, fine) { }
    }

    /// A smooth line through some points.
    public sealed class CatmullRomCurve3
    {
        const int Fine = 200;
        public readonly List<Vector3> points;
        readonly bool closed;
        readonly string kind;
        readonly double pull;
        double[] lengths;
        public CatmullRomCurve3(List<Vector3> points, bool closed = false, string curveType = "centripetal", double tension = 0.5) { this.points = points; this.closed = closed; kind = curveType; pull = tension; }

        static double On(double a, double b, double t0, double t1, double t)
        {
            double t2 = t * t, t3 = t2 * t;
            return a + t0 * t + (-3 * a + 3 * b - 2 * t0 - t1) * t2 + (2 * a - 2 * b + t0 + t1) * t3;
        }
        public Vector3 GetPoint(double t, Vector3 to = null)
        {
            to ??= new Vector3();
            var l = points.Count;
            var p = (l - (closed ? 0 : 1)) * t;
            var i = (int)Math.Floor(p);
            var w = p - i;
            if (closed) i += i > 0 ? 0 : ((int)Math.Floor((double)Math.Abs(i) / l) + 1) * l;
            else if (w == 0 && i == l - 1) { i = l - 2; w = 1; }
            var p0 = closed || i > 0 ? points[(i - 1) % l] : new Vector3().SubVectors(points[0], points[1]).Add(points[0]);
            Vector3 p1 = points[i % l], p2 = points[(i + 1) % l];
            var p3 = closed || i + 2 < l ? points[(i + 2) % l] : new Vector3().SubVectors(points[l - 1], points[l - 2]).Add(points[l - 1]);
            if (kind == "catmullrom")
            {
                double Even(double a, double b, double c, double d) => On(b, c, pull * (c - a), pull * (d - b), w);
                return to.Set(Even(p0.x, p1.x, p2.x, p3.x), Even(p0.y, p1.y, p2.y, p3.y), Even(p0.z, p1.z, p2.z, p3.z));
            }
            var pow = kind == "chordal" ? 0.5 : 0.25;
            double d0 = Math.Pow(p0.DistanceToSquared(p1), pow), d1 = Math.Pow(p1.DistanceToSquared(p2), pow), d2 = Math.Pow(p2.DistanceToSquared(p3), pow);
            if (d1 < 1e-4) d1 = 1;
            if (d0 < 1e-4) d0 = d1;
            if (d2 < 1e-4) d2 = d1;
            double Bend(double a, double b, double c, double d) => On(b, c, ((b - a) / d0 - (c - a) / (d0 + d1) + (c - b) / d1) * d1, ((c - b) / d1 - (d - b) / (d1 + d2) + (d - c) / d2) * d1, w);
            return to.Set(Bend(p0.x, p1.x, p2.x, p3.x), Bend(p0.y, p1.y, p2.y, p3.y), Bend(p0.z, p1.z, p2.z, p3.z));
        }
        public List<Vector3> GetPoints(double pieces = 5) { var l = new List<Vector3>(); for (var i = 0; i <= pieces; i++) l.Add(GetPoint(i / pieces)); return l; }
        /// Where along the line's own count (`GetPoint`) so much of its length lies.
        double Along(double u)
        {
            if (lengths == null)
            {
                lengths = new double[Fine + 1];
                var last = GetPoint(0);
                for (var i = 1; i <= Fine; i++) { var now = GetPoint((double)i / Fine); lengths[i] = lengths[i - 1] + now.DistanceTo(last); last = now; }
            }
            var far = u * lengths[Fine];
            int low = 0, high = Fine;
            while (low <= high)
            {
                var mid = low + (high - low) / 2;
                var d = lengths[mid] - far;
                if (d < 0) low = mid + 1; else if (d > 0) high = mid - 1; else { high = mid; break; }
            }
            if (lengths[high] == far) return (double)high / Fine;
            return (high + (far - lengths[high]) / (lengths[high + 1] - lengths[high])) / Fine;
        }
        public double GetLength() { Along(0); return lengths[Fine]; }
        public Vector3 GetPointAt(double u, Vector3 to = null) => GetPoint(Along(u), to);
        public Vector3 GetTangent(double t, Vector3 to = null) => (to ?? new Vector3()).Copy(GetPoint(Math.Min(1, t + 0.0001))).Sub(GetPoint(Math.Max(0, t - 0.0001))).Normalize();
        public Vector3 GetTangentAt(double u, Vector3 to = null) => GetTangent(Along(u), to);

        public (Vector3[] normals, Vector3[] binormals) Frames(int pieces, bool round)
        {
            Vector3[] t = new Vector3[pieces + 1], n = new Vector3[pieces + 1], b = new Vector3[pieces + 1];
            for (var i = 0; i <= pieces; i++) t[i] = GetTangentAt((double)i / pieces);
            double x = Math.Abs(t[0].x), y = Math.Abs(t[0].y), z = Math.Abs(t[0].z), least = double.MaxValue;
            var way = new Vector3();
            if (x <= least) { least = x; way.Set(1, 0, 0); }
            if (y <= least) { least = y; way.Set(0, 1, 0); }
            if (z <= least) way.Set(0, 0, 1);
            var v = new Vector3().CrossVectors(t[0], way).Normalize();
            n[0] = new Vector3().CrossVectors(t[0], v);
            b[0] = new Vector3().CrossVectors(t[0], n[0]);
            for (var i = 1; i <= pieces; i++)
            {
                n[i] = n[i - 1].Clone();
                v.CrossVectors(t[i - 1], t[i]);
                if (v.Length() > 2.220446049250313e-16)
                {
                    v.Normalize();
                    n[i].ApplyMatrix4(new Matrix4().MakeRotationAxis(v, Math.Acos(Math.Max(-1, Math.Min(1, t[i - 1].Dot(t[i]))))));
                }
                b[i] = new Vector3().CrossVectors(t[i], n[i]);
            }
            if (!round) return (n, b);
            var twist = Math.Acos(Math.Max(-1, Math.Min(1, n[0].Dot(n[pieces])))) / pieces;
            if (t[0].Dot(v.CrossVectors(n[0], n[pieces])) > 0) twist = -twist;
            for (var i = 1; i <= pieces; i++)
            {
                n[i].ApplyMatrix4(new Matrix4().MakeRotationAxis(t[i], twist * i));
                b[i].CrossVectors(t[i], n[i]);
            }
            return (n, b);
        }
    }
    public class TubeGeometry : BufferGeometry
    {
        public TubeGeometry(CatmullRomCurve3 path, double pieces = 64, double radius = 1, double around = 8, bool closed = false)
        {
            int along = (int)pieces, seg = (int)around;
            var (n, b) = path.Frames(along, closed);
            var m = new Making();
            for (var j = 0; j <= along; j++)
            {
                var k = j == along && closed ? 0 : j;
                var p = path.GetPointAt((double)k / along);
                for (var i = 0; i <= seg; i++)
                {
                    var a = (double)i / seg * Math.PI * 2;
                    double s = Math.Sin(a), c = -Math.Cos(a);
                    var w = new Vector3(c * n[k].x + s * b[k].x, c * n[k].y + s * b[k].y, c * n[k].z + s * b[k].z).Normalize();
                    m.Corner(p.x + radius * w.x, p.y + radius * w.y, p.z + radius * w.z, w.x, w.y, w.z, (double)j / along, (double)i / seg);
                }
            }
            for (var j = 1; j <= along; j++)
                for (var i = 1; i <= seg; i++)
                {
                    int a = (seg + 1) * (j - 1) + i - 1, d = (seg + 1) * j + i - 1;
                    m.Face(a, d, a + 1);
                    m.Face(d, d + 1, a + 1);
                }
            Take(m);
        }
    }

    /// A flat outline, with holes in it.
    public class Shape
    {
        public readonly Outline line = new Outline();
        public readonly List<Shape> holes = new List<Shape>();
        double x, y;
        bool begun;
        public Shape() { }
        public Shape(List<Vector2> points) { MoveTo(points[0].x, points[0].y); for (var i = 1; i < points.Count; i++) LineTo(points[i].x, points[i].y); }
        public Shape MoveTo(double x, double y) { line.MoveTo(x, y); (this.x, this.y) = (x, y); return this; }
        public Shape LineTo(double x, double y) { line.LineTo(x, y); return To(x, y); }
        public Shape QuadraticCurveTo(double cx, double cy, double x, double y) { line.CurveTo(cx, cy, x, y); return To(x, y); }
        public Shape BezierCurveTo(double ax, double ay, double bx, double by, double x, double y) { line.CurveTo(ax, ay, bx, by, x, y); return To(x, y); }
        /// From where the line is now.
        public Shape Arc(double cx, double cy, double r, double from, double to, bool clockwise = false) => Absarc(cx + x, cy + y, r, from, to, clockwise);
        public Shape Absarc(double cx, double cy, double r, double from, double to, bool clockwise = false) => Absellipse(cx, cy, r, r, from, to, clockwise);
        public Shape Absellipse(double cx, double cy, double rx, double ry, double from, double to, bool clockwise = false)
        {
            line.Oval(cx, cy, rx, ry, from, to, clockwise);
            var end = line.End;
            return To(end.X, end.Y);
        }
        public Shape ClosePath() { if (begun) line.Close(); return this; }
        Shape To(double x, double y) { begun = true; (this.x, this.y) = (x, y); return this; }
        public List<Vector2> GetPoints(double fine = 12) => line.Points((int)fine).ConvertAll(p => new Vector2(p.X, p.Y));
    }
    public sealed class Path : Shape { public Path() { } public Path(List<Vector2> points) : base(points) { } }

    public class ShapeGeometry : BufferGeometry
    {
        public ShapeGeometry(Shape shape, double fine = 12) : this(new List<Shape> { shape }, fine, false) { }
        public ShapeGeometry(List<Shape> shapes, double fine = 12) : this(shapes, fine, true) { }
        ShapeGeometry(List<Shape> shapes, double fine, bool parts)
        {
            var m = new Making();
            for (var i = 0; i < shapes.Count; i++)
            {
                var (points, faces) = shapes[i].line.Flat((int)fine, shapes[i].holes.ConvertAll(h => h.line));
                int from = m.count, first = m.faces.Count;
                foreach (var p in points) m.Corner(p.X, p.Y, 0, 0, 0, 1, p.X, p.Y);
                foreach (var f in faces) m.faces.Add(f + from);
                if (parts) AddGroup(first, m.faces.Count - first, i);
            }
            Take(m);
        }
    }
    public sealed class ExtrudeOptions
    {
        public double curveSegments = 12, depth = 1, bevelThickness = 0.2, bevelOffset, bevelSegments = 3, steps = 1;
        public double? bevelSize;
        public bool bevelEnabled = true;
    }
    /// An outline pushed out along +z.
    public class ExtrudeGeometry : BufferGeometry
    {
        public ExtrudeGeometry(Shape shape, ExtrudeOptions o)
        {
            if (o.steps != 1) throw new ArgumentException("pushed out in one go");
            shape.line.Holes.Clear();
            foreach (var h in shape.holes) shape.line.Holes.Add(h.line);
            var on = o.bevelEnabled;
            var s = shape.line.Push(o.depth, on ? o.bevelThickness : 0, on ? o.bevelSize ?? o.bevelThickness - 0.1 : 0, on ? o.bevelOffset : 0, on ? (int)o.bevelSegments : 0, (int)o.curveSegments);
            attributes.position = new BufferAttribute(s.At, 3);
            attributes.uv = new BufferAttribute(s.Uv, 2);
            attributes.normal = new BufferAttribute(s.Out, 3);
        }
    }
}
