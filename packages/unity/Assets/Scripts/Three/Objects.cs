using System;
using System.Collections.Generic;

namespace PaidLeave.Three
{
    /// What stands where: a tree of things, each placed by the one it hangs from. The names are three.js' own.
    public class Object3D
    {
        static int made;
        public readonly int id = System.Threading.Interlocked.Increment(ref made);
        public string name = "";
        public Object3D parent;
        public readonly List<Object3D> children = new List<Object3D>();
        public readonly Vector3 position = new Vector3(), scale = new Vector3(1, 1, 1), up = new Vector3(0, 1, 0);
        public readonly Euler rotation = new Euler();
        public readonly Quaternion quaternion = new Quaternion();
        public readonly Matrix4 matrix = new Matrix4(), matrixWorld = new Matrix4();
        public bool matrixAutoUpdate = true, matrixWorldAutoUpdate = true, matrixWorldNeedsUpdate;
        public bool visible = true, castShadow, receiveShadow, frustumCulled = true;
        public double renderOrder;
        public readonly Dictionary<string, object> userData = new Dictionary<string, object>();
        /// Called just before this is drawn.
        public Action onBeforeRender;
        /// This and everything under it neither moves nor changes until `changed` goes up; it is then not even looked at.
        public bool still;
        public int changed;
        /// Somebody of a crowd: never Unity's to keep, and while `held` they and all they wear are as in the last picture, only moved as one
        /// with this. Nothing under it is looked at then.
        public bool alive, held;
        /// Behind the lens, and so far off that not even their shadow is in the picture: left out of it.
        public bool away;
        /// How roughly they are drawn (0 to 2): what is tiny throws no shadow then, or is left out.
        public int rough;
        /// What Core/SceneList.cs knows about it from the picture before.
        internal object drawer;

        public Object3D()
        {
            rotation.changed = () => quaternion.SetFromEuler(rotation, false);
            quaternion.changed = () => rotation.SetFromQuaternion(quaternion, null, false);
        }

        public Object3D Add(params Object3D[] all)
        {
            foreach (var o in all)
            {
                o.RemoveFromParent();
                o.parent = this;
                children.Add(o);
            }
            return this;
        }
        public Object3D Remove(params Object3D[] all) { foreach (var o in all) if (children.Remove(o)) o.parent = null; return this; }
        public Object3D RemoveFromParent() { parent?.Remove(this); return this; }
        public Object3D Clear() { foreach (var o in children) o.parent = null; children.Clear(); return this; }
        public void Traverse(Action<Object3D> f) { f(this); for (var i = 0; i < children.Count; i++) children[i].Traverse(f); }
        public void TraverseVisible(Action<Object3D> f)
        {
            if (!visible) return;
            f(this);
            for (var i = 0; i < children.Count; i++) children[i].TraverseVisible(f);
        }
        public Object3D GetObjectByName(string n)
        {
            if (name == n) return this;
            foreach (var c in children) if (c.GetObjectByName(n) is { } o) return o;
            return null;
        }

        public void UpdateMatrix() { matrix.Compose(position, quaternion, scale); matrixWorldNeedsUpdate = true; }
        void Place() { if (!matrixWorldAutoUpdate) return; if (parent == null) matrixWorld.Copy(matrix); else matrixWorld.MultiplyMatrices(parent.matrixWorld, matrix); }
        public void UpdateMatrixWorld(bool force = false)
        {
            if (matrixAutoUpdate) UpdateMatrix();
            if (matrixWorldNeedsUpdate || force) { Place(); matrixWorldNeedsUpdate = false; force = true; }
            for (var i = 0; i < children.Count; i++) children[i].UpdateMatrixWorld(force);
        }
        public void UpdateWorldMatrix(bool parents, bool below, bool force = false)
        {
            if (parents) parent?.UpdateWorldMatrix(true, false);
            if (matrixAutoUpdate) UpdateMatrix();
            if (matrixWorldNeedsUpdate || force) { Place(); matrixWorldNeedsUpdate = false; force = true; }
            if (below) foreach (var c in children) c.UpdateWorldMatrix(false, true, force);
        }
        public Object3D ApplyMatrix4(Matrix4 m)
        {
            if (matrixAutoUpdate) UpdateMatrix();
            matrix.Premultiply(m);
            matrix.Decompose(position, quaternion, scale);
            return this;
        }
        public Vector3 GetWorldPosition(Vector3 to) { UpdateWorldMatrix(true, false); return to.SetFromMatrixPosition(matrixWorld); }
        public Quaternion GetWorldQuaternion(Quaternion to) { UpdateWorldMatrix(true, false); matrixWorld.Decompose(new Vector3(), to, new Vector3()); return to; }
        public Vector3 LocalToWorld(Vector3 v) { UpdateWorldMatrix(true, false); return v.ApplyMatrix4(matrixWorld); }
        public Vector3 WorldToLocal(Vector3 v) { UpdateWorldMatrix(true, false); return v.ApplyMatrix4(matrixWorld.Clone().Invert()); }
        static readonly Vector3 AxisX = new Vector3(1, 0, 0), AxisY = new Vector3(0, 1, 0), AxisZ = new Vector3(0, 0, 1);
        public Object3D RotateOnAxis(Vector3 axis, double a) { quaternion.Multiply(new Quaternion().SetFromAxisAngle(axis, a)); return this; }
        public Object3D RotateX(double a) => RotateOnAxis(AxisX, a);
        public Object3D RotateY(double a) => RotateOnAxis(AxisY, a);
        public Object3D RotateZ(double a) => RotateOnAxis(AxisZ, a);
        public void LookAt(double x, double y, double z) => LookAt(new Vector3(x, y, z));
        public void LookAt(Vector3 at)
        {
            UpdateWorldMatrix(true, false);
            var here = new Vector3().SetFromMatrixPosition(matrixWorld);
            var m = this is Light ? new Matrix4().LookAt(here, at, up) : new Matrix4().LookAt(at, here, up);
            quaternion.SetFromRotationMatrix(m);
            if (parent == null) return;
            var q = new Quaternion();
            parent.matrixWorld.Decompose(new Vector3(), q, new Vector3());
            quaternion.Premultiply(q.Invert());
        }

        protected virtual Object3D Blank() => new Object3D();
        /// Another one just like it. Shapes and materials are shared, as in three.js.
        public virtual Object3D Clone(bool below = true)
        {
            var o = Blank();
            o.name = name;
            o.up.Copy(up);
            o.position.Copy(position);
            o.rotation.order = rotation.order;
            o.quaternion.Copy(quaternion);
            o.scale.Copy(scale);
            o.matrix.Copy(matrix);
            o.matrixWorld.Copy(matrixWorld);
            (o.matrixAutoUpdate, o.matrixWorldAutoUpdate, o.matrixWorldNeedsUpdate) = (matrixAutoUpdate, matrixWorldAutoUpdate, matrixWorldNeedsUpdate);
            (o.visible, o.castShadow, o.receiveShadow, o.frustumCulled, o.renderOrder) = (visible, castShadow, receiveShadow, frustumCulled, renderOrder);
            foreach (var (k, v) in userData) o.userData[k] = v;
            if (below) foreach (var c in children) o.Add(c.Clone());
            return o;
        }
    }

    public class Group : Object3D { protected override Object3D Blank() => new Group(); }
    public class Scene : Object3D { public object background; public FogExp2 fog; }
    public class FogExp2 { public Color color; public double density; public FogExp2(Color color, double density = 0.00025) { this.color = color.Clone(); this.density = density; } }

    public class Mesh : Object3D
    {
        public BufferGeometry geometry;
        /// One material, or one for each part of the shape in `materials`.
        public Material material;
        public List<Material> materials;
        /// How much thicker it is for the shadow alone, in metres, and that its front throws it (`interiorView`).
        public double shadowFat;
        public Mesh(BufferGeometry geometry = null, Material material = null) { this.geometry = geometry; this.material = material; }
        /// Its paint, or its paints.
        public List<Material> All() => materials ?? new List<Material> { material };
        public void Repaint(Func<Material, Material> to)
        {
            if (materials == null) material = to(material);
            else for (var i = 0; i < materials.Count; i++) materials[i] = to(materials[i]);
        }
        public Mesh(BufferGeometry geometry, List<Material> materials) { this.geometry = geometry; this.materials = materials; }
        protected override Object3D Blank() => new Mesh(geometry, material) { materials = materials, shadowFat = shadowFat };
    }

    public class InstancedMesh : Mesh
    {
        public int count;
        public readonly BufferAttribute instanceMatrix;
        public BufferAttribute instanceColor;
        public InstancedMesh(BufferGeometry geometry, Material material, double count) : base(geometry, material)
        {
            this.count = (int)count;
            instanceMatrix = new BufferAttribute(new float[(int)count * 16], 16);
            var same = new Matrix4();
            for (var i = 0; i < this.count; i++) SetMatrixAt(i, same);
        }
        public void SetMatrixAt(double i, Matrix4 m) { for (var k = 0; k < 16; k++) instanceMatrix.array[(int)i * 16 + k] = (float)m.elements[k]; }
        public void GetMatrixAt(double i, Matrix4 m) { for (var k = 0; k < 16; k++) m.elements[k] = instanceMatrix.array[(int)i * 16 + k]; }
        public void SetColorAt(double i, Color c)
        {
            if (instanceColor == null)
            {
                instanceColor = new BufferAttribute(new float[instanceMatrix.count * 3], 3);
                Array.Fill(instanceColor.array, 1f);
            }
            instanceColor.SetXYZ((int)i, c.r, c.g, c.b);
        }
        public void ComputeBoundingSphere() { }
        public void Dispose() { }
    }

    public class LineSegments : Mesh { public LineSegments(BufferGeometry g = null, Material m = null) : base(g, m) { } }
    public class Line : Mesh { public Line(BufferGeometry g = null, Material m = null) : base(g, m) { } }
    public class Points : Mesh { public Points(BufferGeometry g = null, Material m = null) : base(g, m) { } }

    /// Shows one of a few versions of a thing, by how far the camera is from it.
    public class LOD : Object3D
    {
        public sealed class Level { public Object3D @object; public double distance, hysteresis; }
        public readonly List<Level> levels = new List<Level>();
        int now;
        public LOD AddLevel(Object3D o, double distance = 0, double hysteresis = 0)
        {
            distance = Math.Abs(distance);
            var at = 0;
            while (at < levels.Count && distance >= levels[at].distance) at++;
            levels.Insert(at, new Level { @object = o, distance = distance, hysteresis = hysteresis });
            Add(o);
            return this;
        }
        public void Update(Vector3 eye)
        {
            if (levels.Count < 2) return;
            var e = matrixWorld.elements;
            double dx = eye.x - e[12], dy = eye.y - e[13], dz = eye.z - e[14], far = Math.Sqrt(dx * dx + dy * dy + dz * dz);
            levels[0].@object.visible = true;
            var i = 1;
            for (; i < levels.Count; i++)
            {
                var at = levels[i].distance;
                if (levels[i].@object.visible) at -= at * levels[i].hysteresis;
                if (far < at) break;
                levels[i - 1].@object.visible = false;
                levels[i].@object.visible = true;
            }
            now = i - 1;
            for (; i < levels.Count; i++) levels[i].@object.visible = false;
        }
        public int GetCurrentLevel() => now;
        protected override Object3D Blank() => new LOD();
        public override Object3D Clone(bool below = true)
        {
            var o = (LOD)base.Clone(false);
            if (below) foreach (var l in levels) o.AddLevel(l.@object.Clone(), l.distance, l.hysteresis);
            return o;
        }
    }

    public class LightShadow
    {
        public double bias, normalBias, radius = 1;
        public readonly Vector2 mapSize = new Vector2(512, 512);
        public bool autoUpdate = true, needsUpdate;
        public readonly ShadowCamera camera = new ShadowCamera();
    }
    public class ShadowCamera { public double left = -5, right = 5, top = 5, bottom = -5, near = 0.5, far = 500; public void UpdateProjectionMatrix() { } }
    public class Light : Object3D
    {
        public Color color;
        public double intensity = 1;
        /// How far it reaches (0: for ever) and how fast it fades, for a lamp or a spot.
        public double distance, decay = 2;
        public readonly LightShadow shadow = new LightShadow();
        public Light(Color color = null, double intensity = 1) { this.color = color?.Clone() ?? new Color(); this.intensity = intensity; }
    }
    public class PointLight : Light
    {
        /// Nothing is lit more brightly than it would be 2 m away (Paint.shader), however near it is.
        public bool soft;
        public PointLight(Color color = null, double intensity = 1, double distance = 0, double decay = 2) : base(color, intensity) { this.distance = distance; this.decay = decay; }
    }
    public class SpotLight : Light
    {
        public double angle, penumbra;
        public Object3D target = new Object3D();
        public SpotLight(Color color = null, double intensity = 1, double distance = 0, double angle = Math.PI / 3, double penumbra = 0, double decay = 2) : base(color, intensity)
        {
            position.Set(0, 1, 0);
            UpdateMatrix();
            this.distance = distance; this.angle = angle; this.penumbra = penumbra; this.decay = decay;
        }
    }
    public class HemisphereLight : Light
    {
        public Color groundColor;
        public HemisphereLight(Color sky = null, Color ground = null, double intensity = 1) : base(sky, intensity) { position.Set(0, 1, 0); UpdateMatrix(); groundColor = ground?.Clone() ?? new Color(); }
    }
    public class DirectionalLight : Light
    {
        public Object3D target = new Object3D();
        public DirectionalLight(Color color = null, double intensity = 1) : base(color, intensity) { position.Set(0, 1, 0); UpdateMatrix(); }
    }
    public class AmbientLight : Light { public AmbientLight(Color color = null, double intensity = 1) : base(color, intensity) { } }
}
