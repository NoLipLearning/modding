using System;
using System.Collections.Generic;
using System.Diagnostics;
using Microsoft.ClearScript.JavaScript;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace PaidLeave
{
    /// Unity's physics for a suspect who is shot in the leg, the gun he lets go of and what stands on the tables
    /// (bridge/limp.ts, `hosts.limp`). It draws nothing: it answers where the fifteen points of his body are, and the game's own body is
    /// drawn there. Decides nothing either: the rules keep their own body, and this one is led to where that lies.
    public sealed class Limp : IDisposable
    {
        const float Tick = 1 / 90f;
        /// The points of a body, as in sim/src/ragdoll/body.ts.
        const int Head = 0, Neck = 1, Pelvis = 2, ShoulderL = 3, ElbowL = 4, HandL = 5, ShoulderR = 6, ElbowR = 7, HandR = 8, HipL = 9, KneeL = 10, FootL = 11, HipR = 12, KneeR = 13, FootR = 14;

        sealed class Bone { public Rigidbody body; public Bone on; public Quaternion start; public float firm; public Vector3 lead; }
        sealed class Man
        {
            public readonly List<Bone> bones = new();
            /// Which bone each point sits on, and where on it.
            public readonly (Bone bone, Vector3 at)[] points = new (Bone, Vector3)[15];
            public Bone hips, chest, head;
            public Bone[] thigh = new Bone[2], shin = new Bone[2], upper = new Bone[2], fore = new Bone[2];
            public float t, hold;
            public int shot;
            public Vector3[] want;
            public GameObject all;
        }
        sealed class Prop { public Rigidbody body; public Vector3 at; public Quaternion turn; public bool stays, over; }

        readonly Scene scene;
        readonly PhysicsScene physics;
        readonly List<Prop> things = new();
        readonly Dictionary<int, Man> bodies = new();
        GameObject room;
        Rigidbody gun;
        Vector3 gunTo;
        Quaternion gunLies;
        float gunT, left;
        readonly PhysicsMaterial cloth, hard, slick;
        double spent, worst;
        int steps, pictures;
        float knee0, knee1;
        public string Told => $"LIMP {pictures} pictures, {steps} steps, {(pictures > 0 ? spent / pictures : 0):0.000} ms a picture, worst {worst:0.00}; knee {knee0:0} to {knee1:0}";

        public Limp()
        {
            scene = SceneManager.CreateScene("Limp", new CreateSceneParameters(LocalPhysicsMode.Physics3D));
            physics = scene.GetPhysicsScene();
            PhysicsMaterial Made(float grip, float bounce) => new() { dynamicFriction = grip, staticFriction = grip * 1.1f, bounciness = bounce, frictionCombine = PhysicsMaterialCombine.Average, bounceCombine = PhysicsMaterialCombine.Maximum };
            (cloth, hard, slick) = (Made(0.75f, 0), Made(0.45f, 0.25f), Made(0.35f, 0.1f));
        }

        public void Dispose()
        {
            if (scene.isLoaded) SceneManager.UnloadSceneAsync(scene);
        }

        static Vector3 V(float[] f, int i) => new(-f[i], f[i + 1], f[i + 2]);
        static float[] Read(object a) => ((ITypedArray<float>)a).ToArray();

        GameObject New(string name, Transform under = null)
        {
            var o = new GameObject(name);
            if (under) o.transform.SetParent(under, false);
            else SceneManager.MoveGameObjectToScene(o, scene);
            return o;
        }

        public void Room(object boxes, double ground)
        {
            foreach (var x in things) UnityEngine.Object.DestroyImmediate(x.body.gameObject);
            things.Clear();
            if (room) UnityEngine.Object.DestroyImmediate(room);
            Clear();
            room = New("Room");
            var f = Read(boxes);
            for (var i = 0; i + 5 < f.Length; i += 6)
            {
                var b = room.AddComponent<BoxCollider>();
                (b.center, b.size, b.sharedMaterial) = (V(f, i), new Vector3(f[i + 3], f[i + 4], f[i + 5]) * 2, slick);
            }
            var floor = room.AddComponent<BoxCollider>();
            (floor.center, floor.size, floor.sharedMaterial) = (new(0, (float)ground - 2, 0), new(2000, 4, 2000), cloth);
        }

        public void Thing(int id, object about, bool stays)
        {
            var f = Read(about);
            var half = new Vector3(f[3], f[4], f[5]);
            var o = New("Thing " + id);
            var x = new Prop { at = V(f, 0), turn = Quaternion.Euler(0, -f[6] * Mathf.Rad2Deg, 0), stays = stays, body = o.AddComponent<Rigidbody>() };
            o.transform.SetPositionAndRotation(x.at, x.turn);
            var r = x.body;
            r.mass = f[7];
            r.interpolation = RigidbodyInterpolation.None;
            void Box(Vector3 at, Vector3 size) { var b = o.AddComponent<BoxCollider>(); (b.center, b.size, b.sharedMaterial) = (at, size, stays ? slick : hard); }
            if (stays)
            {
                // A top on four legs: an arm goes under it.
                Box(new(0, half.y - 0.03f, 0), new(half.x * 2, 0.06f, half.z * 2));
                for (var i = 0; i < 4; i++) Box(new((i % 2 * 2 - 1) * (half.x - 0.07f), -0.03f, (i / 2 * 2 - 1) * (half.z - 0.07f)), new(0.08f, half.y * 2 - 0.06f, 0.08f));
                r.centerOfMass = new(0, -half.y * 0.3f, 0);
            }
            else
            {
                Box(Vector3.zero, Vector3.Max(half * 2, Vector3.one * 0.012f));
                r.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic;
                r.angularDamping = 0.6f;
            }
            r.Sleep();
            things.Add(x);
        }

        void Clear()
        {
            foreach (var b in bodies.Values) UnityEngine.Object.DestroyImmediate(b.all);
            bodies.Clear();
            if (gun) UnityEngine.Object.DestroyImmediate(gun.gameObject);
            gun = null;
            left = 0;
        }

        /// The same place, a new call: everything back on the tables.
        public void Again()
        {
            Clear();
            foreach (var x in things)
            {
                (x.body.linearVelocity, x.body.angularVelocity) = (Vector3.zero, Vector3.zero);
                x.body.transform.SetPositionAndRotation(x.at, x.turn);
                x.body.Sleep();
                x.over = false;
            }
        }

        // ---- A body ----

        /// A bone from `a` down to `b`, its y pointing back up at `a`.
        Bone Limb(Man m, string name, Bone on, Vector3 a, Vector3 b, Vector3 side, float r, float kg, float past = 0)
        {
            var o = New(name, m.all.transform);
            var y = (a - b).normalized;
            var z = Vector3.Cross(Vector3.Cross(y, side), y).normalized;
            o.transform.SetPositionAndRotation(a, Quaternion.LookRotation(Vector3.Cross(side, y).normalized, y));
            var body = o.AddComponent<Rigidbody>();
            var c = o.AddComponent<CapsuleCollider>();
            var long_ = (a - b).magnitude + past;
            (c.radius, c.height, c.center, c.sharedMaterial) = (r, long_ + r * 2, new(0, -long_ / 2, 0), cloth);
            body.mass = kg;
            body.linearDamping = 0.05f;
            body.angularDamping = 0.4f;
            body.maxAngularVelocity = 18;
            body.solverIterations = 16;
            body.solverVelocityIterations = 4;
            body.collisionDetectionMode = CollisionDetectionMode.ContinuousSpeculative;
            var bone = new Bone { body = body, on = on };
            m.bones.Add(bone);
            return bone;
        }

        /// How far it bends about its own x (from, to), and how far the other ways, in degrees.
        static void Join(Bone child, float from, float to, float twist, float swing)
        {
            var (o, p) = (child.body.transform, child.on.body.transform);
            var was = o.rotation;
            // Limits count from how the two stand when they are joined: straight, whatever pose he is in now.
            o.rotation = p.rotation;
            var j = o.gameObject.AddComponent<ConfigurableJoint>();
            j.autoConfigureConnectedAnchor = false;
            j.connectedBody = child.on.body;
            j.anchor = Vector3.zero;
            j.connectedAnchor = p.InverseTransformPoint(o.position);
            (j.axis, j.secondaryAxis) = (Vector3.right, Vector3.up);
            j.xMotion = j.yMotion = j.zMotion = ConfigurableJointMotion.Locked;
            j.angularXMotion = j.angularYMotion = j.angularZMotion = ConfigurableJointMotion.Limited;
            // Unity counts these the other way round from a turn about the axis.
            j.lowAngularXLimit = new() { limit = -to };
            j.highAngularXLimit = new() { limit = -from };
            j.angularYLimit = new() { limit = twist };
            j.angularZLimit = new() { limit = swing };
            j.projectionMode = JointProjectionMode.PositionAndRotation;
            j.projectionDistance = 0.03f;
            j.enableCollision = false;
            o.rotation = was;
        }

        public void Fall(int who, object nowIs, object wasThere, double dt, int part, double dx, double dz)
        {
            Free(who);
            var f = Read(nowIs);
            var g = Read(wasThere);
            var p = new Vector3[15];
            var v = new Vector3[15];
            for (var i = 0; i < 15; i++) (p[i], v[i]) = (V(f, i * 3), Vector3.ClampMagnitude((V(f, i * 3) - V(g, i * 3)) / (float)dt, 5));
            var m = new Man { all = New("Body " + who) };
            // From his left to his right. Facing follows from it.
            var side = (p[HipR] - p[HipL]).normalized;
            var across = (p[ShoulderR] - p[ShoulderL]).normalized;
            m.hips = Limb(m, "Hips", null, p[Pelvis], p[Pelvis] - (p[Neck] - p[Pelvis]).normalized * 0.05f, side, 0.15f, 14);
            m.chest = Limb(m, "Chest", m.hips, p[Pelvis] + (p[Neck] - p[Pelvis]) * 0.12f, p[Neck], -across, 0.15f, 24);
            // The chest's y points down his back like every other bone's; keep his left on the left all the same.
            m.head = Limb(m, "Head", m.chest, p[Neck], p[Head], -across, 0.23f, 6);
            for (var s = 0; s < 2; s++)
            {
                var (sh, el, ha, hi, kn, fo) = s == 0 ? (ShoulderL, ElbowL, HandL, HipL, KneeL, FootL) : (ShoulderR, ElbowR, HandR, HipR, KneeR, FootR);
                m.upper[s] = Limb(m, "Upper arm", m.chest, p[sh], p[el], across, 0.075f, 2.4f);
                m.fore[s] = Limb(m, "Forearm", m.upper[s], p[el], p[ha], across, 0.06f, 1.8f, 0.1f);
                m.thigh[s] = Limb(m, "Thigh", m.hips, p[hi], p[kn], side, 0.1f, 8);
                m.shin[s] = Limb(m, "Shin", m.thigh[s], p[kn], p[fo], side, 0.07f, 4.5f);
                Join(m.fore[s], -135, 2, 25, 8);
                Join(m.shin[s], -2, 125, 6, 4);
                Join(m.thigh[s], -105, 25, 20, 28);
            }
            // Joined upside down to each other: these keep the pose they have as their middle.
            Loose(m.chest, 25, 15);
            Loose(m.head, 38, 30);
            foreach (var u in m.upper) Loose(u, 85, 70);
            var at = new[] { (Head, m.head), (Neck, m.head), (Pelvis, m.hips), (ShoulderL, m.chest), (ElbowL, m.fore[0]), (HandL, m.fore[0]), (ShoulderR, m.chest), (ElbowR, m.fore[1]), (HandR, m.fore[1]), (HipL, m.hips), (KneeL, m.shin[0]), (FootL, m.shin[0]), (HipR, m.hips), (KneeR, m.shin[1]), (FootR, m.shin[1]) };
            foreach (var (i, b) in at) m.points[i] = (b, b.body.transform.InverseTransformPoint(p[i]));
            // Nothing of him gets in its own way at the joints; arms and legs do meet the rest of him.
            foreach (var a in m.bones)
                foreach (var b in m.bones)
                    if (a != b && (a.on == b || a.on != null && a.on == b.on || a.on?.on == b)) Physics.IgnoreCollision(a.body.GetComponent<Collider>(), b.body.GetComponent<Collider>());
            foreach (var b in m.bones)
            {
                b.start = b.on == null ? b.body.rotation : Quaternion.Inverse(b.on.body.rotation) * b.body.rotation;
                b.body.linearVelocity = v[Pelvis];
            }

            // The round takes the knee with it, and the rest of him comes down the other way.
            var dir = new Vector3(-(float)dx, 0, (float)dz).normalized;
            m.shot = part is 7 or 8 ? 0 : 1;
            var low = part is 8 or 10;
            var knee = p[m.shot == 0 ? KneeL : KneeR];
            m.shin[m.shot].body.AddForceAtPosition(dir * (low ? 5f : 3.4f), knee, ForceMode.VelocityChange);
            m.thigh[m.shot].body.AddForceAtPosition(dir * (low ? 1.8f : 2.8f), low ? knee : (knee + p[m.shot == 0 ? HipL : HipR]) / 2, ForceMode.VelocityChange);
            m.chest.body.AddForce(-dir * 0.9f, ForceMode.VelocityChange);
            m.head.body.AddForce(-dir * 0.7f, ForceMode.VelocityChange);
            bodies[who] = m;
        }

        static void Loose(Bone child, float bend, float twist)
        {
            var j = child.body.gameObject.AddComponent<ConfigurableJoint>();
            j.connectedBody = child.on.body;
            j.anchor = Vector3.zero;
            (j.axis, j.secondaryAxis) = (Vector3.right, Vector3.up);
            j.xMotion = j.yMotion = j.zMotion = ConfigurableJointMotion.Locked;
            j.angularXMotion = j.angularYMotion = j.angularZMotion = ConfigurableJointMotion.Limited;
            j.lowAngularXLimit = new() { limit = -bend };
            j.highAngularXLimit = new() { limit = bend };
            j.angularYLimit = new() { limit = twist };
            j.angularZLimit = new() { limit = bend * 0.7f };
            j.projectionMode = JointProjectionMode.PositionAndRotation;
            j.projectionDistance = 0.03f;
        }

        public void Hit(int who, double x, double y, double z, double dx, double dy, double dz)
        {
            if (!bodies.TryGetValue(who, out var m)) return;
            var at = new Vector3(-(float)x, (float)y, (float)z);
            Bone best = null;
            foreach (var b in m.bones) if (best == null || (b.body.worldCenterOfMass - at).sqrMagnitude < (best.body.worldCenterOfMass - at).sqrMagnitude) best = b;
            best.body.AddForceAtPosition(new Vector3(-(float)dx, (float)dy + 0.2f, (float)dz) * 2.5f, at, ForceMode.VelocityChange);
        }

        public void Want(int who, object at, double hold)
        {
            if (!bodies.TryGetValue(who, out var m)) return;
            var f = Read(at);
            m.want ??= new Vector3[15];
            for (var i = 0; i < 15; i++) m.want[i] = V(f, i * 3);
            m.hold = (float)hold;
        }

        public void Free(int who)
        {
            if (bodies.Remove(who, out var m)) UnityEngine.Object.DestroyImmediate(m.all);
        }

        /// The gun leaves his hand and has to be where the rules put it, a moment later.
        public void Gun(object from, object to, double turn)
        {
            if (gun) UnityEngine.Object.DestroyImmediate(gun.gameObject);
            var a = V(Read(from), 0);
            gunTo = V(Read(to), 0);
            gunLies = Quaternion.Euler(0, -(float)turn * Mathf.Rad2Deg, 0);
            gunT = 0;
            var o = New("Gun");
            gun = o.AddComponent<Rigidbody>();
            gun.mass = 0.9f;
            gun.angularDamping = 0.5f;
            gun.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic;
            var c = o.AddComponent<BoxCollider>();
            (c.size, c.sharedMaterial) = (new(0.19f, 0.035f, 0.14f), hard);
            o.transform.SetPositionAndRotation(a, Quaternion.Euler(80, gunLies.eulerAngles.y, 20));
            // Up a little first, then down on the spot.
            const float up = 1.5f;
            var t = (up + Mathf.Sqrt(up * up + 2 * 9.81f * Mathf.Max(0.1f, a.y - gunTo.y))) / 9.81f;
            var flat = (gunTo - a) / t;
            gun.linearVelocity = new(flat.x, up, flat.z);
            gun.maxAngularVelocity = 25;
            gun.angularVelocity = new(9, 4, -6);
        }

        // ---- One picture ----

        public void Step(double dt)
        {
            var from = Stopwatch.GetTimestamp();
            for (left += (float)dt; left >= Tick; left -= Tick)
            {
                foreach (var m in bodies.Values) Muscles(m);
                foreach (var x in things) if (x.stays) Spring(x);
                if (gun) Lead();
                physics.Simulate(Tick);
                steps++;
            }
            pictures++;
            var ms = (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
            spent += ms;
            worst = Math.Max(worst, ms);
        }

        /// Turns `b` towards how it should lie on the bone it hangs on.
        static void Turn(Bone b, Quaternion want, float firm)
        {
            if (firm <= 0) return;
            var base_ = b.on == null ? Quaternion.identity : b.on.body.rotation;
            var e = base_ * want * Quaternion.Inverse(b.body.rotation);
            if (e.w < 0) e = new(-e.x, -e.y, -e.z, -e.w);
            e.ToAngleAxis(out var angle, out var axis);
            if (float.IsInfinity(axis.x) || angle < 0.01f) return;
            var spin = b.body.angularVelocity - (b.on == null ? Vector3.zero : b.on.body.angularVelocity);
            b.body.AddTorque(axis * (angle * Mathf.Deg2Rad * firm * firm) - spin * (1.6f * firm), ForceMode.Acceleration);
        }

        static float Fade(float t, float from, float to) => 1 - Mathf.Clamp01((t - from) / (to - from));

        void Muscles(Man m)
        {
            m.t += Tick;
            var t = m.t;
            var good = 1 - m.shot;
            // The leg that was hit gives at once. The other one takes his weight for a moment, and then it goes too.
            var stand = Fade(t, 0.08f, 0.38f);
            Turn(m.thigh[good], m.thigh[good].start, 13 * stand);
            Turn(m.shin[good], m.shin[good].start, 13 * stand);
            foreach (var b in new[] { m.hips, m.chest, m.head }) b.body.AddForce(Vector3.up * (9.81f * 0.5f * stand), ForceMode.Acceleration);
            Turn(m.chest, m.chest.start, Mathf.Lerp(5, 13, stand));
            Turn(m.head, m.head.start, Mathf.Lerp(5, 12, stand));
            // His hands go out to where he is going down.
            var brace = Mathf.Clamp01(t / 0.18f) * Fade(t, 0.8f, 1.3f);
            for (var s = 0; s < 2; s++)
            {
                if (brace > 0)
                {
                    var v = m.chest.body.linearVelocity;
                    var out_ = (new Vector3(v.x, 0, v.z).normalized * 0.8f + Vector3.down * 0.7f).normalized;
                    var hand = m.fore[s].body;
                    var to = m.upper[s].body.position + out_ * 0.36f;
                    var e = to - hand.worldCenterOfMass;
                    hand.AddForce(Vector3.ClampMagnitude(e * 160 - (hand.linearVelocity - v) * 14, 45) * brace, ForceMode.Acceleration);
                }
                Turn(m.fore[s], m.fore[s].start, 3 * (1 - brace));
                Turn(m.thigh[s], m.thigh[s].start, 2.5f);
            }
            var bend = Quaternion.Angle(m.thigh[m.shot].body.rotation, m.shin[m.shot].body.rotation);
            var way = Vector3.Dot(Vector3.Cross(m.thigh[m.shot].body.transform.up, m.shin[m.shot].body.transform.up), m.thigh[m.shot].body.transform.right);
            var signed = way < 0 ? -bend : bend;
            (knee0, knee1) = (Mathf.Min(knee0, signed), Mathf.Max(knee1, signed));
            if (m.want == null || m.hold <= 0) return;
            // Towards the rules' body: its hips and neck first, and as he crawls all of him.
            for (var i = 0; i < 15; i++)
            {
                var (b, at) = m.points[i];
                var core = i is Pelvis or Neck;
                if (!core && m.hold < 0.2f) continue;
                var pull = m.hold * (core ? 1 : 0.7f);
                var e = m.want[i] - b.body.transform.TransformPoint(at);
                var v = b.body.GetPointVelocity(b.body.transform.TransformPoint(at));
                var a = Vector3.ClampMagnitude(e * 110 - v * 13, 60) * pull;
                b.body.AddForceAtPosition(a * b.body.mass / Shares(m, b), b.body.transform.TransformPoint(at));
            }
        }

        static int Shares(Man m, Bone b) { var n = 0; foreach (var (x, _) in m.points) if (x == b) n++; return Math.Max(1, n); }

        /// A table is shoved and rocks, and then stands where it stood: in the rules it never moved. Tipped right over it stays over,
        /// on the same spot.
        static void Spring(Prop x)
        {
            var b = x.body;
            var e = x.at - b.position;
            if (b.IsSleeping() && (x.over || e.sqrMagnitude < 1e-6f)) return;
            if (!x.over && Vector3.Angle(b.rotation * Vector3.up, Vector3.up) > 38) x.over = true;
            b.AddForce(new Vector3(e.x * 45, 0, e.z * 45) - new Vector3(b.linearVelocity.x, 0, b.linearVelocity.z) * 6, ForceMode.Acceleration);
            if (x.over) return;
            var q = x.turn * Quaternion.Inverse(b.rotation);
            if (q.w < 0) q = new(-q.x, -q.y, -q.z, -q.w);
            b.AddTorque(new Vector3(q.x, q.y, q.z) * 120 - b.angularVelocity * 8, ForceMode.Acceleration);
        }

        void Lead()
        {
            gunT += Tick;
            var k = Mathf.Clamp01((gunT - 0.55f) / 0.8f);
            if (k <= 0) return;
            var e = gunTo - gun.position;
            gun.AddForce(new Vector3(e.x, 0, e.z) * (60 * k) - new Vector3(gun.linearVelocity.x, 0, gun.linearVelocity.z) * (10 * k), ForceMode.Acceleration);
            var q = gunLies * Quaternion.Inverse(gun.rotation);
            if (q.w < 0) q = new(-q.x, -q.y, -q.z, -q.w);
            gun.AddTorque(new Vector3(q.x, q.y, q.z) * (160 * k) - gun.angularVelocity * (14 * k), ForceMode.Acceleration);
        }

        // ---- What the game reads ----

        readonly float[] fifteen = new float[45];
        public void Body(int who, object to)
        {
            if (!bodies.TryGetValue(who, out var m)) return;
            for (var i = 0; i < 15; i++)
            {
                var p = m.points[i].bone.body.transform.TransformPoint(m.points[i].at);
                (fifteen[i * 3], fifteen[i * 3 + 1], fifteen[i * 3 + 2]) = (-p.x, p.y, p.z);
            }
            ((ITypedArray<float>)to).Write(fifteen, 0, 45, 0);
        }

        float[] all = Array.Empty<float>();
        public void Things(object to)
        {
            var n = 7 + things.Count * 7;
            if (all.Length != n) all = new float[n];
            void Put(int o, Transform t)
            {
                var (p, q) = (t.position, t.rotation);
                (all[o], all[o + 1], all[o + 2], all[o + 3], all[o + 4], all[o + 5], all[o + 6]) = (-p.x, p.y, p.z, q.x, -q.y, -q.z, q.w);
            }
            if (gun) Put(0, gun.transform);
            for (var i = 0; i < things.Count; i++) Put(7 + i * 7, things[i].body.transform);
            ((ITypedArray<float>)to).Write(all, 0, (ulong)n, 0);
        }
    }
}
