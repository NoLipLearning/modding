// As much of Unity as Scripts/Limp.cs uses, on PhysX itself (shim.cpp): so that the falls can be tried, measured and looked at without Unity.
// Unity 6 has its own build of PhysX, so the falls are alike and not the same to the last digit.
using System;
using System.Collections.Generic;
using System.Linq;
using System.Runtime.InteropServices;
using UnityEngine.SceneManagement;

namespace UnityEngine
{
    static class Px
    {
        const string L = "limpx";
        [DllImport(L)] public static extern IntPtr scene_new();
        [DllImport(L)] public static extern void scene_step(IntPtr s, float dt);
        [DllImport(L)] public static extern IntPtr material(float s, float d, float b, int friction, int bounce);
        [DllImport(L)] public static extern void material_set(IntPtr m, float s, float d, float b);
        [DllImport(L)] public static extern IntPtr actor_new(in Pose at, [MarshalAs(UnmanagedType.I1)] bool still);
        [DllImport(L)] public static extern void actor_in(IntPtr s, IntPtr a, [MarshalAs(UnmanagedType.I1)] bool on);
        [DllImport(L)] public static extern void actor_free(IntPtr a);
        [DllImport(L)] public static extern void pose(IntPtr a, out Pose at);
        [DllImport(L)] public static extern void pose_set(IntPtr a, in Pose at);
        [DllImport(L)] public static extern IntPtr mesh(Vector3[] p, int n);
        [DllImport(L)] public static extern IntPtr shape_new(IntPtr a, int kind, in Vector3 size, IntPtr mesh, in Pose local, IntPtr mat, out uint id);
        [DllImport(L)] public static extern void ignore(IntPtr s, IntPtr a, IntPtr b, uint x, uint y, [MarshalAs(UnmanagedType.I1)] bool yes);
        [DllImport(L)] [return: MarshalAs(UnmanagedType.I1)] public static extern bool deep(int k0, in Vector3 s0, IntPtr m0, in Pose p0, int k1, in Vector3 s1, IntPtr m1, in Pose p1, out Vector3 dir, out float far);
        [DllImport(L)] public static extern void mass(IntPtr a, float kg, Vector3[] middle);
        [DllImport(L)] public static extern void middle(IntPtr a, out Vector3 at);
        [DllImport(L)] public static extern void set(IntPtr a, int what, float v, float w);
        [DllImport(L)] public static extern void speed(IntPtr a, out Vector3 v, out Vector3 w);
        [DllImport(L)] public static extern void speed_set(IntPtr a, Vector3[] v, Vector3[] w);
        [DllImport(L)] public static extern void push(IntPtr a, in Vector3 f, int mode, [MarshalAs(UnmanagedType.I1)] bool turn);
        [DllImport(L)] public static extern void push_at(IntPtr a, in Vector3 f, in Vector3 at, int mode);
        [DllImport(L)] public static extern void go(IntPtr a, in Pose to);
        [DllImport(L)] [return: MarshalAs(UnmanagedType.I1)] public static extern bool asleep(IntPtr a);
        [DllImport(L)] public static extern void sleep(IntPtr a);
        [DllImport(L)] public static extern void joint(IntPtr a, in Pose la, IntPtr b, in Pose lb, float[] limits, float near);
    }

    /// As PhysX has it: the turn first.
    [StructLayout(LayoutKind.Sequential)]
    struct Pose
    {
        public Quaternion q;
        public Vector3 p;
        public Pose(Vector3 p, Quaternion q) => (this.p, this.q) = (p, q);
        public static Pose operator *(Pose a, Pose b) => new(a.p + a.q * b.p, a.q * b.q);
        public Pose Back() { var i = Quaternion.Inverse(q); return new(i * -p, i); }
    }

    public static class Mathf
    {
        public const float PI = (float)Math.PI, Deg2Rad = PI / 180, Rad2Deg = 180 / PI;
        public static float Abs(float a) => Math.Abs(a);
        public static float Min(float a, float b) => Math.Min(a, b);
        public static float Max(float a, float b) => Math.Max(a, b);
        public static float Clamp01(float a) => Math.Clamp(a, 0, 1);
        public static float Clamp(float a, float b, float c) => Math.Clamp(a, b, c);
        public static float Lerp(float a, float b, float t) => a + (b - a) * Clamp01(t);
        public static float Sin(float a) => MathF.Sin(a);
        public static float Cos(float a) => MathF.Cos(a);
        public static float Sqrt(float a) => MathF.Sqrt(a);
        public static float Sign(float a) => a < 0 ? -1 : 1;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct Vector3
    {
        public float x, y, z;
        public Vector3(float x, float y, float z) => (this.x, this.y, this.z) = (x, y, z);
        public static Vector3 zero => default;
        public static Vector3 one => new(1, 1, 1);
        public static Vector3 up => new(0, 1, 0);
        public static Vector3 down => new(0, -1, 0);
        public static Vector3 right => new(1, 0, 0);
        public static Vector3 forward => new(0, 0, 1);
        public float sqrMagnitude => x * x + y * y + z * z;
        public float magnitude => MathF.Sqrt(sqrMagnitude);
        public Vector3 normalized { get { var m = magnitude; return m > 1e-5f ? this / m : zero; } }
        public static Vector3 operator +(Vector3 a, Vector3 b) => new(a.x + b.x, a.y + b.y, a.z + b.z);
        public static Vector3 operator -(Vector3 a, Vector3 b) => new(a.x - b.x, a.y - b.y, a.z - b.z);
        public static Vector3 operator -(Vector3 a) => new(-a.x, -a.y, -a.z);
        public static Vector3 operator *(Vector3 a, float k) => new(a.x * k, a.y * k, a.z * k);
        public static Vector3 operator *(float k, Vector3 a) => a * k;
        public static Vector3 operator /(Vector3 a, float k) => new(a.x / k, a.y / k, a.z / k);
        public static bool operator ==(Vector3 a, Vector3 b) => (a - b).sqrMagnitude < 1e-10f;
        public static bool operator !=(Vector3 a, Vector3 b) => !(a == b);
        public override bool Equals(object o) => o is Vector3 v && v == this;
        public override int GetHashCode() => HashCode.Combine(x, y, z);
        public static float Dot(Vector3 a, Vector3 b) => a.x * b.x + a.y * b.y + a.z * b.z;
        public static Vector3 Cross(Vector3 a, Vector3 b) => new(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
        public static Vector3 Lerp(Vector3 a, Vector3 b, float t) => a + (b - a) * Mathf.Clamp01(t);
        public static Vector3 Max(Vector3 a, Vector3 b) => new(Math.Max(a.x, b.x), Math.Max(a.y, b.y), Math.Max(a.z, b.z));
        public static Vector3 ClampMagnitude(Vector3 a, float most) => a.sqrMagnitude > most * most ? a.normalized * most : a;
        public static float Angle(Vector3 a, Vector3 b)
        {
            var k = MathF.Sqrt(a.sqrMagnitude * b.sqrMagnitude);
            return k < 1e-15f ? 0 : MathF.Acos(Math.Clamp(Dot(a, b) / k, -1, 1)) * Mathf.Rad2Deg;
        }
        public override string ToString() => $"({x:0.00}, {y:0.00}, {z:0.00})";
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct Quaternion
    {
        public float x, y, z, w;
        public Quaternion(float x, float y, float z, float w) => (this.x, this.y, this.z, this.w) = (x, y, z, w);
        public static Quaternion identity => new(0, 0, 0, 1);
        public static Quaternion Inverse(Quaternion q) => new(-q.x, -q.y, -q.z, q.w);
        public static Quaternion operator *(Quaternion a, Quaternion b) => new(
            a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, a.w * b.y + a.y * b.w + a.z * b.x - a.x * b.z,
            a.w * b.z + a.z * b.w + a.x * b.y - a.y * b.x, a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z);
        public static Vector3 operator *(Quaternion q, Vector3 v)
        {
            var u = new Vector3(q.x, q.y, q.z);
            var t = Vector3.Cross(u, v) * 2;
            return v + t * q.w + Vector3.Cross(u, t);
        }
        Quaternion Unit() { var k = MathF.Sqrt(x * x + y * y + z * z + w * w); return k < 1e-9f ? identity : new(x / k, y / k, z / k, w / k); }
        public void ToAngleAxis(out float angle, out Vector3 axis)
        {
            var s = MathF.Sqrt(x * x + y * y + z * z);
            angle = 2 * MathF.Atan2(s, w) * Mathf.Rad2Deg;
            axis = s < 1e-6f ? Vector3.right : new(x / s, y / s, z / s);
        }
        static Quaternion About(Vector3 a, float degrees) { var h = degrees * Mathf.Deg2Rad / 2; var s = MathF.Sin(h); return new(a.x * s, a.y * s, a.z * s, MathF.Cos(h)); }
        public static Quaternion Euler(float x, float y, float z) => About(Vector3.up, y) * About(Vector3.right, x) * About(Vector3.forward, z);
        public static float Angle(Quaternion a, Quaternion b) => MathF.Acos(Math.Min(1, Math.Abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w))) * 2 * Mathf.Rad2Deg;
        public static Quaternion Slerp(Quaternion a, Quaternion b, float t)
        {
            t = Mathf.Clamp01(t);
            var d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
            if (d < 0) (b, d) = (new(-b.x, -b.y, -b.z, -b.w), -d);
            var (k, l) = (1 - t, t);
            if (d < 0.9995f) { var o = MathF.Acos(d); (k, l) = (MathF.Sin((1 - t) * o) / MathF.Sin(o), MathF.Sin(t * o) / MathF.Sin(o)); }
            return new Quaternion(a.x * k + b.x * l, a.y * k + b.y * l, a.z * k + b.z * l, a.w * k + b.w * l).Unit();
        }
        public static Quaternion LookRotation(Vector3 ahead, Vector3 up)
        {
            var f = ahead.normalized;
            if (f == Vector3.zero) return identity;
            var r = Vector3.Cross(up, f).normalized;
            if (r == Vector3.zero) r = Vector3.Cross(Math.Abs(f.y) < 0.9f ? Vector3.up : Vector3.right, f).normalized;
            return Turned(r, Vector3.Cross(f, r), f);
        }
        internal static Quaternion Turned(Vector3 r, Vector3 u, Vector3 f)
        {
            var t = r.x + u.y + f.z;
            Quaternion q;
            if (t > 0) q = new(u.z - f.y, f.x - r.z, r.y - u.x, t + 1);
            else if (r.x > u.y && r.x > f.z) q = new(1 + r.x - u.y - f.z, r.y + u.x, f.x + r.z, u.z - f.y);
            else if (u.y > f.z) q = new(r.y + u.x, 1 - r.x + u.y - f.z, u.z + f.y, f.x - r.z);
            else q = new(f.x + r.z, u.z + f.y, 1 - r.x - u.y + f.z, r.y - u.x);
            return q.Unit();
        }
        /// Only the turn about the upright is asked for.
        public Vector3 eulerAngles { get { var f = this * Vector3.forward; return new(0, MathF.Atan2(f.x, f.z) * Mathf.Rad2Deg, 0); } }
    }

    public class Object
    {
        internal bool gone;
        public static implicit operator bool(Object o) => o is { gone: false };
        public static bool operator ==(Object a, Object b) => ReferenceEquals(a, b) || (a is null || a.gone) && (b is null || b.gone);
        public static bool operator !=(Object a, Object b) => !(a == b);
        public override bool Equals(object o) => ReferenceEquals(this, o);
        public override int GetHashCode() => System.Runtime.CompilerServices.RuntimeHelpers.GetHashCode(this);
        public static void DestroyImmediate(Object o) { if (o is GameObject g) g.Destroy(); else if (o is { }) o.gone = true; }
    }

    public sealed class GameObject : Object
    {
        public readonly string name;
        public readonly Transform transform;
        internal readonly List<Component> parts = new();
        internal readonly List<GameObject> under = new();
        internal IntPtr scene;
        internal Pose at = new(Vector3.zero, Quaternion.identity);
        internal Rigidbody body;
        internal readonly List<IntPtr> still = new();
        bool on = true;
        public GameObject(string name) { this.name = name; transform = new Transform { gameObject = this }; }
        public bool activeSelf => on;
        internal IntPtr Scene => scene;
        internal void Into(IntPtr s) { scene = s; }

        public void SetActive(bool yes)
        {
            if (on == yes) return;
            on = yes;
            if (body != null) Px.actor_in(scene, body.actor, yes);
        }
        public T AddComponent<T>() where T : Component, new()
        {
            var c = new T { gameObject = this };
            parts.Add(c);
            c.Begin();
            return c;
        }
        public T GetComponent<T>() where T : Component => parts.OfType<T>().FirstOrDefault(p => !p.gone);
        public T[] GetComponents<T>() where T : Component => parts.OfType<T>().Where(p => !p.gone).ToArray();
        internal void Destroy()
        {
            if (gone) return;
            gone = true;
            foreach (var g in under) g.Destroy();
            foreach (var p in parts) p.gone = true;
            if (body is { }) Px.actor_free(body.actor);
            foreach (var s in still) Px.actor_free(s);
        }
    }

    public class Component : Object
    {
        public GameObject gameObject;
        public Transform transform => gameObject.transform;
        internal virtual void Begin() { }
        public T GetComponent<T>() where T : Component => gameObject.GetComponent<T>();
        public T[] GetComponents<T>() where T : Component => gameObject.GetComponents<T>();
        public void GetComponents<T>(List<T> to) where T : Component { to.Clear(); to.AddRange(gameObject.GetComponents<T>()); }
    }

    public sealed class Transform : Component
    {
        internal Pose At { get { if (gameObject.body is { } b) { Px.pose(b.actor, out var p); return p; } return gameObject.at; } }
        void Go(Pose p) { gameObject.at = p; if (gameObject.body is { } b) Px.pose_set(b.actor, p); }
        public Vector3 position { get => At.p; set => Go(new(value, At.q)); }
        public Quaternion rotation { get => At.q; set => Go(new(At.p, value)); }
        public Vector3 up => At.q * Vector3.up;
        public Vector3 right => At.q * Vector3.right;
        public void SetPositionAndRotation(Vector3 p, Quaternion q) => Go(new(p, q));
        public void SetParent(Transform to, bool stays) { to.gameObject.under.Add(gameObject); gameObject.Into(to.gameObject.scene); }
        public Vector3 TransformPoint(Vector3 v) { var a = At; return a.p + a.q * v; }
        public Vector3 InverseTransformPoint(Vector3 v) { var a = At; return Quaternion.Inverse(a.q) * (v - a.p); }
    }

    public enum CollisionDetectionMode { Discrete, Continuous, ContinuousDynamic, ContinuousSpeculative }
    public enum RigidbodyInterpolation { None }
    public enum ForceMode { Force = 0, Impulse = 1, VelocityChange = 2, Acceleration = 5 }

    public sealed class Rigidbody : Component
    {
        internal IntPtr actor;
        /// The joints hanging on it are made once everything about them is known.
        internal readonly List<ConfigurableJoint> joints = new();
        float kg = 1, drag, turnDrag = 0.05f, depen = 10;
        int solver = 6, solverV = 1;
        bool kinematic, dirty = true;
        Vector3[] centre;
        Pose? to;
        internal static readonly List<Rigidbody> All = new();

        internal override void Begin()
        {
            actor = Px.actor_new(gameObject.at, false);
            gameObject.body = this;
            Px.actor_in(gameObject.Scene, actor, true);
            All.Add(this);
        }
        internal void Changed() => dirty = true;
        void Weigh() { if (dirty) { dirty = false; Px.mass(actor, kg, centre); } }
        internal static void Ready(IntPtr scene)
        {
            All.RemoveAll(b => b.gone);
            foreach (var b in All)
            {
                if (b.gameObject.scene != scene) continue;
                b.Weigh();
                foreach (var j in b.joints) j.Make();
                b.joints.Clear();
                if (b.to is { } p) Px.go(b.actor, p);
                b.to = null;
            }
        }

        public float mass { get => kg; set { kg = value; dirty = true; } }
        public Vector3 centerOfMass { set { centre = new[] { value }; dirty = true; } }
        public float linearDamping { get => drag; set => Px.set(actor, 0, drag = value, 0); }
        public float angularDamping { get => turnDrag; set => Px.set(actor, 1, turnDrag = value, 0); }
        public float maxLinearVelocity { set => Px.set(actor, 2, value, 0); }
        public float maxAngularVelocity { set => Px.set(actor, 3, value, 0); }
        public float maxDepenetrationVelocity { get => depen; set => Px.set(actor, 4, depen = value, 0); }
        public int solverIterations { set => Px.set(actor, 5, solver = value, solverV); }
        public int solverVelocityIterations { set => Px.set(actor, 5, solver, solverV = value); }
        public bool isKinematic { get => kinematic; set => Px.set(actor, 6, (kinematic = value) ? 1 : 0, 0); }
        public CollisionDetectionMode collisionDetectionMode { set => Px.set(actor, 7, (int)value, 0); }
        public RigidbodyInterpolation interpolation { set { } }
        public Vector3 position { get => transform.position; set => transform.position = value; }
        public Quaternion rotation { get => transform.rotation; set => transform.rotation = value; }
        public Vector3 linearVelocity { get { Px.speed(actor, out var v, out _); return v; } set => Px.speed_set(actor, new[] { value }, null); }
        public Vector3 angularVelocity { get { Px.speed(actor, out _, out var w); return w; } set => Px.speed_set(actor, null, new[] { value }); }
        public Vector3 worldCenterOfMass { get { Weigh(); Px.middle(actor, out var v); return v; } }
        public Vector3 GetPointVelocity(Vector3 p) { Px.speed(actor, out var v, out var w); return v + Vector3.Cross(w, p - worldCenterOfMass); }
        public void AddForce(Vector3 f, ForceMode m = ForceMode.Force) { Weigh(); Px.push(actor, f, Mode(m), false); }
        public void AddTorque(Vector3 f, ForceMode m = ForceMode.Force) { Weigh(); Px.push(actor, f, Mode(m), true); }
        public void AddForceAtPosition(Vector3 f, Vector3 p, ForceMode m = ForceMode.Force) { Weigh(); Px.push_at(actor, f, p, Mode(m)); }
        static int Mode(ForceMode m) => m == ForceMode.Acceleration ? 3 : (int)m;
        public void MovePosition(Vector3 p) => to = new(p, (to ?? transform.At).q);
        public void MoveRotation(Quaternion q) => to = new((to ?? transform.At).p, q);
        public bool IsSleeping() => Px.asleep(actor);
        public void Sleep() => Px.sleep(actor);
    }

    public enum PhysicsMaterialCombine { Average = 0, Minimum = 1, Multiply = 2, Maximum = 3 }
    public sealed class PhysicsMaterial : Object
    {
        internal IntPtr it;
        float s = 0.6f, d = 0.6f, b;
        PhysicsMaterialCombine fc, bc;
        void Set() { if (it != IntPtr.Zero) Px.material_set(it, s, d, b); }
        internal IntPtr It => it != IntPtr.Zero ? it : it = Px.material(s, d, b, (int)fc, (int)bc);
        public float staticFriction { set { s = value; Set(); } }
        public float dynamicFriction { set { d = value; Set(); } }
        public float bounciness { set { b = value; Set(); } }
        public PhysicsMaterialCombine frictionCombine { set => fc = value; }
        public PhysicsMaterialCombine bounceCombine { set => bc = value; }
    }

    public sealed class Mesh : Object { public Vector3[] vertices; public int[] triangles; }

    /// Made in PhysX the first time somebody has to know of it, when its size is known.
    public abstract class Collider : Component
    {
        static readonly PhysicsMaterial plain = new();
        IntPtr shape;
        internal uint id;
        internal IntPtr actor;
        public PhysicsMaterial sharedMaterial;
        public Rigidbody attachedRigidbody => gameObject.GetComponent<Rigidbody>();
        internal abstract int Kind { get; }
        internal abstract Vector3 Size { get; }
        internal virtual IntPtr Hull => IntPtr.Zero;
        internal abstract Pose Local { get; }
        internal static readonly List<Collider> Fresh = new();
        internal override void Begin() => Fresh.Add(this);
        internal void Make()
        {
            if (shape != IntPtr.Zero || gone) return;
            var still = gameObject.body == null;
            actor = still ? Px.actor_new(gameObject.at, true) : gameObject.body.actor;
            shape = Px.shape_new(actor, Kind, Size, Hull, Local, (sharedMaterial ?? plain).It, out id);
            if (still) { gameObject.still.Add(actor); Px.actor_in(gameObject.Scene, actor, true); }
            else gameObject.body.Changed();
        }
        internal static void MakeAll() { foreach (var c in Fresh) c.Make(); Fresh.Clear(); }
    }
    public sealed class BoxCollider : Collider
    {
        public Vector3 center, size = Vector3.one;
        internal override int Kind => 0;
        internal override Vector3 Size => size / 2;
        internal override Pose Local => new(center, Quaternion.identity);
    }
    public sealed class SphereCollider : Collider
    {
        public Vector3 center;
        public float radius = 0.5f;
        internal override int Kind => 1;
        internal override Vector3 Size => new(radius, 0, 0);
        internal override Pose Local => new(center, Quaternion.identity);
    }
    /// Along its y, or its z (`direction` 2).
    public sealed class CapsuleCollider : Collider
    {
        public Vector3 center;
        public float radius = 0.5f, height = 2;
        public int direction = 1;
        internal override int Kind => 2;
        internal override Vector3 Size => new(radius, Math.Max(0.0001f, height / 2 - radius), 0);
        internal override Pose Local => new(center, direction == 2 ? Quaternion.Euler(0, 90, 0) : Quaternion.Euler(0, 0, 90));
    }
    public sealed class MeshCollider : Collider
    {
        public bool convex;
        public Mesh sharedMesh;
        IntPtr hull;
        internal override int Kind => 3;
        internal override Vector3 Size => default;
        internal override IntPtr Hull => hull != IntPtr.Zero ? hull : hull = Px.mesh(sharedMesh.vertices, sharedMesh.vertices.Length);
        internal override Pose Local => new(Vector3.zero, Quaternion.identity);
    }

    public enum ConfigurableJointMotion { Locked, Limited, Free }
    public enum JointProjectionMode { None, PositionAndRotation }
    public struct SoftJointLimit { public float limit { get; set; } }
    public sealed class ConfigurableJoint : Component
    {
        Rigidbody other;
        Vector3 x = Vector3.right, y = Vector3.up;
        /// How the two stood when it was put together.
        Pose mine, its;
        public bool autoConfigureConnectedAnchor = true, enableCollision;
        public Vector3 anchor, connectedAnchor;
        public ConfigurableJointMotion xMotion, yMotion, zMotion, angularXMotion, angularYMotion, angularZMotion;
        public SoftJointLimit lowAngularXLimit, highAngularXLimit, angularYLimit, angularZLimit;
        public JointProjectionMode projectionMode;
        public float projectionDistance = 0.1f;
        internal override void Begin() => gameObject.body.joints.Add(this);
        void See() { mine = transform.At; if (other != null) its = other.transform.At; }
        public Rigidbody connectedBody { set { other = value; See(); } }
        public Vector3 axis { get => x; set { x = value; See(); } }
        public Vector3 secondaryAxis { get => y; set { y = value; See(); } }
        internal void Make()
        {
            if (gone || other == null) return;
            var z = Vector3.Cross(x, y).normalized;
            var frame = new Pose(anchor, Quaternion.Turned(x.normalized, Vector3.Cross(z, x).normalized, z));
            var there = its.Back() * mine * frame;
            if (!autoConfigureConnectedAnchor) there.p = connectedAnchor;
            float R(SoftJointLimit l) => l.limit * Mathf.Deg2Rad;
            Px.joint(gameObject.body.actor, frame, other.actor, there, new[] { R(lowAngularXLimit), R(highAngularXLimit), Math.Max(0.02f, R(angularYLimit)), Math.Max(0.02f, R(angularZLimit)) }, projectionDistance);
        }
    }

    public struct PhysicsScene
    {
        internal IntPtr it;
        public void Simulate(float dt) { Collider.MakeAll(); Rigidbody.Ready(it); Px.scene_step(it, dt); }
    }

    public static class Physics
    {
        public static void IgnoreCollision(Collider a, Collider b, bool yes = true)
        {
            a.Make();
            b.Make();
            Px.ignore(a.gameObject.Scene, a.actor, b.actor, a.id, b.id, yes);
        }
        public static bool ComputePenetration(Collider a, Vector3 pa, Quaternion qa, Collider b, Vector3 pb, Quaternion qb, out Vector3 way, out float far) =>
            Px.deep(a.Kind, a.Size, a.Hull, new Pose(pa, qa) * a.Local, b.Kind, b.Size, b.Hull, new Pose(pb, qb) * b.Local, out way, out far);
    }
}

namespace UnityEngine.SceneManagement
{
    public enum LocalPhysicsMode { Physics3D }
    public struct CreateSceneParameters { public CreateSceneParameters(LocalPhysicsMode m) { } }
    public struct Scene
    {
        internal IntPtr it;
        public bool isLoaded => it != IntPtr.Zero;
        public PhysicsScene GetPhysicsScene() => new() { it = it };
    }
    public static class SceneManager
    {
        public static Scene CreateScene(string name, CreateSceneParameters p) => new() { it = Px.scene_new() };
        public static void MoveGameObjectToScene(GameObject o, Scene s) => o.Into(s.it);
        public static void UnloadSceneAsync(Scene s) { }
    }
}
