using System;
using System.Collections.Generic;
using System.Diagnostics;
using Microsoft.ClearScript.JavaScript;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace PaidLeave
{
    /// Unity's physics for a suspect who is shot in the leg, the gun he lets go of and what stands on the tables, and for anybody hit by a car
    /// (bridge/limp.ts, `hosts.limp`). It draws nothing: it answers where the fifteen points of his body are, and the game's own body is
    /// drawn there. Decides nothing either: the rules keep their own body, and this one is led to where that lies.
    public sealed class Limp : IDisposable
    {
        /// Three to a tick of the rules, never by how fast the pictures come: two computers in one call see the same fall.
        const float Tick = 1 / 90f;
        const int Steps = 3;
        /// BODY_SCALE, and how far the fingers reach, in forearms.
        const float Size = 1.78f / 1.96f, Fingers = 2.2f;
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
            public float t, hold, shoo;
            public int shot, shooed;
            public bool led;
            /// Hit by a car: no knee to give way, and the rules' body goes too fast to be followed without knowing how fast.
            public bool thrown;
            /// Tased: every muscle is locked, and shakes.
            public bool stiff;
            public Vector3[] want, wantV;
            public GameObject all;
        }
        sealed class Prop { public Rigidbody body; public Vector3 at; public Quaternion turn; public bool stays, over, free; public float ghost; public Man of; public Vector3 clear; public Quaternion clearTurn; public readonly List<(Collider own, Collider other)> apart = new(); }

        /// Set before the first room: tables and chairs fly as far as they are knocked, instead of going back to their place.
        public bool wild;

        readonly Scene scene;
        readonly PhysicsScene physics;
        readonly List<Prop> things = new();
        readonly Dictionary<int, Man> bodies = new();
        GameObject room, doors;
        Rigidbody gun;
        Vector3 gunTo;
        Quaternion gunLies;
        float gunT;
        Man gunOf;
        readonly PhysicsMaterial cloth, hard, slick;
        double spent, worst;
        int steps, pictures;
        float knee0, knee1;
        int thrown, close;
        float behind;
        double made;
        public string Told => $"LIMP {pictures} pictures, {steps} steps, {(pictures > 0 ? spent / pictures : 0):0.000} ms a picture, worst {worst:0.00}; knee {knee0:0} to {knee1:0}; thrown {thrown}, making one at worst {made:0.00} ms, hips at most {behind * 100:0} cm from the rules'; {close} of {things.Count} things close by";

        public Limp()
        {
            scene = SceneManager.CreateScene("Limp", new CreateSceneParameters(LocalPhysicsMode.Physics3D));
            physics = scene.GetPhysicsScene();
            PhysicsMaterial Made(float grip, float bounce) => new() { dynamicFriction = grip, staticFriction = grip * 1.1f, bounciness = bounce, frictionCombine = PhysicsMaterialCombine.Average, bounceCombine = PhysicsMaterialCombine.Maximum };
            (cloth, hard, slick) = (Made(0.75f, 0), Made(0.45f, 0.25f), Made(0.35f, 0.1f));
            Warm();
        }

        /// Everything once, out of sight: the first time takes some 40 ms, and that would be in the middle of the first crash.
        void Warm()
        {
            var up = new float[45];
            // Head, neck and hips, then per side a shoulder, elbow and hand and a hip, knee and foot.
            var (x, y) = (new[] { 0, 0, 0, .2f, .3f, .3f, -.2f, -.3f, -.3f, .1f, .1f, .1f, -.1f, -.1f, -.1f }, new[] { 1.6f, 1.3f, .8f, 1.25f, 1, .75f, 1.25f, 1, .75f, .75f, .4f, .1f, .75f, .4f, .1f });
            for (var i = 0; i < 15; i++) (up[i * 3], up[i * 3 + 1]) = (x[i], y[i]);
            Shape(0, new float[] { 2, 0.2f, 2, 0.9f, 1, 1, 0.7f, 1.8f, -1, 1.8f, -1.5f, 1, -2, 0.2f }, 0.9, 0.7);
            Cars(new float[] { 0, 0, 0, 3, 0 });
            Throw(0, up, up, 1 / 30d);
            Want(0, up, 0.5);
            for (var i = 0; i < 3; i++) Step();
            Clear();
            Free(0);
            (spent, worst, made, behind, steps, pictures, thrown) = (0, 0, 0, 0, 0, 0, 0);
        }

        public void Dispose()
        {
            if (scene.isLoaded) SceneManager.UnloadSceneAsync(scene);
        }

        static Vector3 V(float[] f, int i) => new(-f[i], f[i + 1], f[i + 2]);
        /// To the page's own array, or to one of C#'s.
        static void Give(float[] from, int n, object to)
        {
            if (to is float[] plain) Array.Copy(from, plain, Math.Min(n, plain.Length));
            else ((ITypedArray<float>)to).Write(from, 0, (ulong)n, 0);
        }
        static float[] Read(object a) => a as float[] ?? ((ITypedArray<float>)a).ToArray();

        GameObject New(string name, Transform under = null)
        {
            var o = new GameObject(name);
            if (under) o.transform.SetParent(under, false);
            else SceneManager.MoveGameObjectToScene(o, scene);
            return o;
        }

        BoxCollider floor;
        public void Room(object boxes, double ground)
        {
            foreach (var x in things) UnityEngine.Object.DestroyImmediate(x.body.gameObject);
            things.Clear();
            if (room) UnityEngine.Object.DestroyImmediate(room);
            if (doors) UnityEngine.Object.DestroyImmediate(doors);
            Clear();
            room = New("Room");
            walls.Clear();
            var f = Read(boxes);
            for (var i = 0; i + 5 < f.Length; i += 6)
            {
                var b = room.AddComponent<BoxCollider>();
                (b.center, b.size, b.sharedMaterial) = (V(f, i), new Vector3(f[i + 3], f[i + 4], f[i + 5]) * 2, slick);
                if (b.size.y > 1.6f) walls.Add(b);
            }
            floor = room.AddComponent<BoxCollider>();
            (floor.center, floor.size, floor.sharedMaterial) = (new(0, (float)ground - 2, 0), new(2000, 4, 2000), cloth);
        }

        /// The doors that are shut: solid until they are opened.
        public void Shut(object boxes)
        {
            if (!doors) doors = New("Doors");
            foreach (var b in doors.GetComponents<BoxCollider>())
            {
                walls.Remove(b);
                UnityEngine.Object.DestroyImmediate(b);
            }
            var f = Read(boxes);
            for (var i = 0; i + 5 < f.Length; i += 6)
            {
                var b = doors.AddComponent<BoxCollider>();
                (b.center, b.size, b.sharedMaterial) = (V(f, i), new Vector3(f[i + 3], f[i + 4], f[i + 5]) * 2, slick);
                walls.Add(b);
            }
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
                // One block, as in the rules: nobody ends up under it.
                Box(Vector3.zero, half * 2);
                r.solverIterations = 16;
                r.maxDepenetrationVelocity = 1.5f;
                r.centerOfMass = new(0, -half.y * 0.3f, 0);
                // The chairs stand half under it, and must not push it away.
                var box = o.GetComponent<BoxCollider>();
                foreach (var c in room.GetComponents<BoxCollider>())
                    if (c.size.y < 4 && Physics.ComputePenetration(box, x.at, x.turn, c, Vector3.zero, Quaternion.identity, out _, out _)) Apart(x, box, c);
            }
            else
            {
                if (wild && f[7] > 2 && f[7] < 7)
                {
                    // A chair: a seat and its back, not a block as high as the back that people come to rest on.
                    var seat = Mathf.Min(0.495f, half.y * 2);
                    Box(new(0, seat / 2 - half.y, 0), new(half.x * 2, seat, half.z * 2));
                    Box(new(0, seat / 2, 0.03f - half.z), new(half.x * 2, half.y * 2 - seat, 0.06f));
                }
                else Box(Vector3.zero, Vector3.Max(half * 2, Vector3.one * 0.012f));
                r.collisionDetectionMode = CollisionDetectionMode.ContinuousDynamic;
                r.angularDamping = 0.6f;
                // Squeezed between him and a table a mug pops out. It is not fired through the wall.
                (r.maxDepenetrationVelocity, r.maxLinearVelocity) = (1.5f, 4);
            }
            if (wild && f[7] > 2)
            {
                (r.maxDepenetrationVelocity, r.maxLinearVelocity, r.maxAngularVelocity, r.angularDamping) = (8, 9, 12, 0.25f);
                r.collisionDetectionMode = CollisionDetectionMode.ContinuousSpeculative;
                r.centerOfMass = new(0, -half.y * 0.25f, 0);
                // Chairs stand half under their table, and some bins against a wall: that must not shoot them away.
                var own = o.GetComponent<BoxCollider>();
                foreach (var y in things)
                    if ((y.at - x.at).sqrMagnitude < 4 && y.body.mass > 2 && Overlap(own, x, y.body.GetComponent<BoxCollider>(), y.at, y.turn)) Apart(x, own, y.body.GetComponent<BoxCollider>());
                if (!stays)
                    foreach (var c in room.GetComponents<BoxCollider>())
                        if (c.size.y < 4 && Overlap(own, x, c, Vector3.zero, Quaternion.identity)) Apart(x, own, c);
                // Firm until the rules have it knocked away (`Kick`): a table that rocked and slid was not where the rules had people lie on it.
                r.isKinematic = true;
            }
            if (!r.isKinematic) r.Sleep();
            things.Add(x);
        }

        static void Apart(Prop x, Collider own, Collider other)
        {
            Physics.IgnoreCollision(own, other);
            x.apart.Add((own, other));
        }

        /// Unity forgets who ignores whom when a thing is put away.
        void Show(Prop x, bool yes)
        {
            x.body.gameObject.SetActive(yes);
            if (!yes) return;
            foreach (var (own, other) in x.apart) if (other.gameObject.activeSelf) Physics.IgnoreCollision(own, other);
            foreach (var y in things)
                if (y != x && y.apart.Count > 0 && y.body.gameObject.activeSelf)
                    foreach (var (own, other) in y.apart)
                        if (other.attachedRigidbody == x.body) Physics.IgnoreCollision(own, other);
            if (!x.body.isKinematic) x.body.Sleep();
        }

        static bool Overlap(Collider own, Prop x, Collider c, Vector3 at, Quaternion turn) => Physics.ComputePenetration(own, x.at, x.turn, c, at, turn, out _, out _);

        /// The rules have this out of its place (`wild`): from now on it goes where it is pushed. Until then it stands as firm as in the
        /// rules, so that nothing is seen lying about that people still walk round, and the other way round. Whoever flies into it pushes
        /// it himself; the speed (m/s) is a nudge for when he is a little off where the rules have him, or somebody's foot.
        public void Kick(int id, double vx, double vy, double vz)
        {
            var x = things[id];
            var b = x.body;
            if (!b.gameObject.activeSelf) Show(x, true);
            if (!x.free) (x.clear, x.clearTurn) = (b.position, b.rotation);
            x.free = true;
            b.isKinematic = false;
            var v = new Vector3(-(float)vx, (float)vy, (float)vz);
            if (v == Vector3.zero) return;
            b.linearVelocity = Vector3.ClampMagnitude(b.linearVelocity * 0.5f + v * (wild ? Mathf.Clamp(6 / b.mass, 0.6f, 1) : Mathf.Min(1, 6 / b.mass)), 4);
            b.angularVelocity += Vector3.Cross(Vector3.up, v) * 0.8f;
        }

        /// A light chair between a heavy man and a wall gets squeezed into the wall, and stays there. Back to where it was last clear of it.
        void OutOfWalls()
        {
            foreach (var x in things)
            {
                if (!x.free || x.body.mass < 2 || x.body.IsSleeping()) continue;
                x.body.GetComponents(own);
                var (at, turn) = (x.body.position, x.body.rotation);
                var deep = false;
                foreach (var c in walls)
                {
                    if (Mathf.Abs(c.center.x - at.x) > c.size.x / 2 + 1 || Mathf.Abs(c.center.z - at.z) > c.size.z / 2 + 1 || at.y > c.center.y + c.size.y / 2 + 0.6f) continue;
                    foreach (var o in own)
                        if (Physics.ComputePenetration(o, at, turn, c, Vector3.zero, Quaternion.identity, out _, out var far) && far > 0.06f) { deep = true; break; }
                    if (deep) break;
                }
                // Some stand half in a wall to begin with.
                if (!deep || (at - x.at).sqrMagnitude < 0.09f) { (x.clear, x.clearTurn) = (at, turn); continue; }
                (x.body.position, x.body.rotation) = (x.clear, x.clearTurn);
                var v = x.body.linearVelocity;
                x.body.linearVelocity = new(0, Mathf.Min(0, v.y), 0);
                x.body.angularVelocity *= 0.3f;
            }
        }
        readonly List<Collider> own = new();

        /// From point to point, and how thick, of the body he is on his way to (`want`).
        static readonly (int a, int b, float r)[] Lines =
        {
            (Head, Neck, 0.25f), (Neck, Pelvis, 0.16f), (ShoulderL, ElbowL, 0.08f), (ElbowL, HandL, 0.1f), (ShoulderR, ElbowR, 0.08f), (ElbowR, HandR, 0.1f),
            (HipL, KneeL, 0.11f), (KneeL, FootL, 0.09f), (HipR, KneeR, 0.11f), (KneeR, FootR, 0.09f),
        };

        /// How far this thing still has to go to be clear of where he will lie, and which way (flat). 0: it is.
        float Inside(Prop x, Vector3[] p, Vector3 moved, out Vector3 way)
        {
            way = Vector3.zero;
            var c = x.body.position + moved;
            if ((c - p[Pelvis]).sqrMagnitude > 4) return 0;
            x.body.GetComponents(own);
            var most = 0f;
            foreach (var (a, b, r) in Lines)
                for (var k = 0; k <= 4; k++)
                {
                    var spot = Vector3.Lerp(p[a], p[b], k / 4f);
                    foreach (var o in own)
                    {
                        var box = (BoxCollider)o;
                        var l = Quaternion.Inverse(x.body.rotation) * (spot - c) - box.center;
                        var d = new Vector3(Mathf.Abs(l.x), Mathf.Abs(l.y), Mathf.Abs(l.z)) - box.size / 2;
                        var far = r + 0.03f - Vector3.Max(d, Vector3.zero).magnitude - Mathf.Min(0, Mathf.Max(d.x, Mathf.Max(d.y, d.z)));
                        if (far <= 0) continue;
                        most = Mathf.Max(most, far);
                        var flat = new Vector3(c.x - spot.x, 0, c.z - spot.z);
                        way += flat.normalized * far;
                    }
                }
            return most;
        }

        /// Nothing that was knocked about is where the rules have him.
        public bool Clear(int who)
        {
            if (!bodies.TryGetValue(who, out var m) || m.want == null) return true;
            foreach (var x in things)
                if (x.free && x.body.mass > 2 && Inside(x, m.want, Vector3.zero, out _) > 0.05f) return false;
            return true;
        }

        /// In the rules nothing lies where he will lie. What does is pushed off in one go, like somebody kicking it away, while he still rolls
        /// about, and not by leading him through it. Harder when that was not enough.
        void Shoo(Man m)
        {
            // Not his own clock (`m.t`): that stands still once he gets up, and so did the chair in him.
            if (Clock < m.shoo) return;
            var hopped = false;
            foreach (var x in things)
            {
                if (!x.free || x.body.mass < 2 || !x.body.gameObject.activeSelf || Inside(x, m.want, Vector3.zero, out var way) is var far && far <= 0) continue;
                if (!hopped) m.shooed++;
                hopped = true;
                way = Out(x, m.want, way);
                var hard = 2.2f + 0.8f * Mathf.Min(m.shooed, 3);
                x.body.linearVelocity = new Vector3(way.x * hard, 1.2f + 0.5f * Mathf.Min(m.shooed, 4), way.z * hard);
                // Jammed between him and a wall it cannot go anywhere, and he would lie in it from then on: it hops out over him in one go.
                // Sooner when it is in him already.
                var stuck = Inside(x, Now(m), Vector3.zero, out _) > 0.08f;
                if (m.shooed < (stuck ? 2 : 3) || far < 0.12f) continue;
                var v = Hop(x, m, way, out var deep);
                // Right through him is what nobody wants to see: he may roll on a little first. Not with it in him already.
                if (deep > 0.12f && m.shooed < 6 && !stuck) continue;
                x.body.angularVelocity = Vector3.zero;
                Ghost(x, 0.35f, m);
            }
            if (hopped) m.shoo = Clock + 0.5f;
            else m.shooed = 0;
        }

        /// Seconds of falling so far, in whole steps.
        float Clock => steps * Tick;

        static Vector3[] Now(Man m)
        {
            var now = new Vector3[15];
            for (var i = 0; i < 15; i++) now[i] = m.points[i].bone.body.transform.TransformPoint(m.points[i].at);
            return now;
        }

        /// The hop that brushes through him least, and through no wall.
        Vector3 Hop(Prop x, Man m, Vector3 way, out float through)
        {
            through = 0;
            // Over him as he lies there now, and not only where he is going to lie: a leg he still had in the air it went right through. And over the others.
            var all = new List<Vector3[]>();
            foreach (var o in bodies.Values) if ((o.hips.body.position - x.body.position).sqrMagnitude < 16) all.Add(Now(o));
            var beside = things.FindAll(o => o != x && o.body.mass > 2 && o.body.gameObject.activeSelf && (o.body.position - x.body.position).sqrMagnitude < 16);
            var best = new Vector3(way.x * 5, 2.8f, way.z * 5);
            var least = float.PositiveInfinity;
            var box = x.body.GetComponent<BoxCollider>();
            foreach (var up in new[] { 1.5f, 2.8f, 4f, 5f })
                for (var k = 0; k < 12; k++)
                    foreach (var speed in new[] { 2.5f, 5f, 7f })
                    {
                        var v = Quaternion.Euler(0, k * 30, 0) * way * speed + Vector3.up * up;
                        var cost = (1 - Vector3.Dot(v - Vector3.up * up, way) / speed) * 0.02f + up * 0.01f;
                        var most = 0f;
                        for (var t = 0.05f; t < 0.56f; t += 0.05f)
                        {
                            var moved = v * t + Vector3.down * (4.9f * (float)Sim.Mayhem.GRAVITY * t * t);
                            var drawn = 0f;
                            foreach (var now in all) drawn = Mathf.Max(drawn, Inside(x, now, moved, out _));
                            most = Mathf.Max(most, drawn);
                            cost += Inside(x, m.want, moved, out _) + 2 * drawn;
                            foreach (var w in walls)
                                if (Mathf.Abs(w.center.x - x.body.position.x) < w.size.x / 2 + 3 && Mathf.Abs(w.center.z - x.body.position.z) < w.size.z / 2 + 3
                                    && Physics.ComputePenetration(box, x.body.position + moved + Vector3.up * 0.1f, x.body.rotation, w, Vector3.zero, Quaternion.identity, out _, out var deep)) cost += deep;
                            // What stands in its way sends it back down on him.
                            foreach (var o in beside)
                                if (Physics.ComputePenetration(box, x.body.position + moved + Vector3.up * 0.1f, x.body.rotation, o.body.GetComponent<BoxCollider>(), o.body.position, o.body.rotation, out _, out var into)) cost += into;
                        }
                        if (cost < least) (least, best, through) = (cost, v, most);
                    }
            return best;
        }

        /// For so long (s) he is not in its way (everybody else is). 0: all are again.
        void Ghost(Prop x, float secs, Man only = null)
        {
            (x.ghost, x.of) = (secs, only);
            foreach (var m in bodies.Values) if (only == null || m == only) foreach (var b in m.bones) Meet(x.body, b.body, secs <= 0);
        }

        /// The way that is open to it: not into a wall, a car or something that stands there, and out from where he will lie. Best `way`, if it can.
        Vector3 Out(Prop x, Vector3[] want, Vector3 way)
        {
            var best = way.sqrMagnitude < 1e-4f ? Vector3.right : way.normalized;
            var least = float.PositiveInfinity;
            var from = best;
            var box = x.body.GetComponent<BoxCollider>();
            var (at, turn) = (x.body.position, x.body.rotation);
            for (var k = 0; k < 12; k++)
            {
                var d = Quaternion.Euler(0, k * 30, 0) * from;
                // A little up: what it stands on is not in the way.
                float In(Collider c, Vector3 p, Quaternion q, float far) =>
                    Physics.ComputePenetration(box, at + d * far + Vector3.up * 0.1f, turn, c, p, q, out _, out var deep) ? deep : 0;
                var cost = (1 - Vector3.Dot(d, from)) * 0.1f;
                for (var far = 0.3f; far < 1; far += 0.3f)
                {
                    foreach (var w in walls) if (Mathf.Abs(w.center.x - at.x) < w.size.x / 2 + 2 && Mathf.Abs(w.center.z - at.z) < w.size.z / 2 + 2) cost += In(w, Vector3.zero, Quaternion.identity, far);
                    foreach (var c in cars.Values)
                        if ((c.body.position - at).sqrMagnitude < 36)
                            foreach (var o in c.body.GetComponents<Collider>()) cost += In(o, c.body.position, c.body.rotation, far);
                    foreach (var o in things)
                        if (o != x && o.body.mass > 2 && o.body.gameObject.activeSelf && (o.body.position - at).sqrMagnitude < 4)
                            cost += In(o.body.GetComponent<BoxCollider>(), o.body.position, o.body.rotation, far) * (o.free ? 0.3f : 1);
                }
                cost += Inside(x, want, d * 0.9f, out _);
                if (cost < least) (least, best) = (cost, d);
            }
            return best;
        }

        // ---- People on their feet ----

        readonly List<Rigidbody> standing = new();

        /// Where they are at the end of this tick (x, y, z each), those close to something that flies about: it bounces off them. Somebody
        /// who flies does not: whom he takes along is for the rules to say.
        public void Stand(object at)
        {
            var f = Read(at);
            for (var i = 0; i < f.Length / 3 || i < standing.Count; i++)
            {
                if (i == standing.Count)
                {
                    var o = New("Standing " + i);
                    var b = o.AddComponent<Rigidbody>();
                    b.isKinematic = true;
                    var c = o.AddComponent<CapsuleCollider>();
                    (c.radius, c.height, c.center, c.sharedMaterial) = (0.2f, 1.5f, new(0, 0.75f, 0), slick);
                    standing.Add(b);
                    foreach (var m in bodies.Values) foreach (var bone in m.bones) Meet(b, bone.body, false);
                }
                // Nobody there: out of everybody's way.
                var to = i < f.Length / 3 ? V(f, i * 3) : new Vector3(0, -500, 0);
                if ((to - standing[i].position).sqrMagnitude > 1) standing[i].transform.position = to;
                else standing[i].MovePosition(to);
            }
        }
        readonly List<BoxCollider> walls = new();

        /// A car comes by (`wild`): what stands within reach of it takes part.
        public void Wake(double x, double z)
        {
            var at = new Vector3(-(float)x, 0, (float)z);
            foreach (var t in things)
            {
                var o = t.body.gameObject;
                if (o.activeSelf || (t.body.transform.position - at).sqrMagnitude > 14 * 14) continue;
                Show(t, true);
            }
        }

        /// Only what stands close enough to be knocked takes part: the patrol map has a whole town of tables and mugs.
        void Near(Vector3 him)
        {
            close = 0;
            foreach (var x in things)
            {
                var o = x.body.gameObject;
                var yes = (x.body.transform.position - him).sqrMagnitude < 20 * 20;
                foreach (var m in bodies.Values) yes |= (x.body.transform.position - m.hips.body.position).sqrMagnitude < 20 * 20;
                // Still on its way after a car went through it.
                yes |= wild && x.free && o.activeSelf && !x.body.IsSleeping();
                if (yes) close++;
                if (yes == o.activeSelf) continue;
                Show(x, yes);
            }
        }

        void Clear()
        {
            foreach (var b in bodies.Values) UnityEngine.Object.DestroyImmediate(b.all);
            bodies.Clear();
            Cars(null);
            if (gun) UnityEngine.Object.DestroyImmediate(gun.gameObject);
            (gun, gunOf) = (null, null);
        }

        /// The same place, a new call: everything back on the tables.
        public void Again()
        {
            Clear();
            foreach (var x in things)
            {
                if (!x.body.isKinematic) (x.body.linearVelocity, x.body.angularVelocity) = (Vector3.zero, Vector3.zero);
                x.body.transform.SetPositionAndRotation(x.at, x.turn);
                if (!x.body.isKinematic) x.body.Sleep();
                x.over = false;
                x.free = false;
                if (wild && x.body.mass > 2) x.body.isKinematic = true;
            }
        }

        /// Where one player's copy has a thing at rest: the others put it there too (bridge/limp.ts).
        public void Put(int id, double x, double y, double z, double qx, double qy, double qz, double qw)
        {
            var b = things[id].body;
            if (wild && b.isKinematic) (things[id].free, b.isKinematic) = (true, false);
            (b.linearVelocity, b.angularVelocity) = (Vector3.zero, Vector3.zero);
            b.transform.SetPositionAndRotation(new(-(float)x, (float)y, (float)z), new((float)qx, -(float)qy, -(float)qz, (float)qw));
            if (things[id].stays) things[id].over = Vector3.Angle(b.transform.up, Vector3.up) > 38;
            b.Sleep();
        }

        // ---- A body ----

        static Quaternion Lies(Vector3 a, Vector3 b, Vector3 side)
        {
            var y = (a - b).normalized;
            return Quaternion.LookRotation(Vector3.Cross(side, y).normalized, y);
        }

        /// From here on he lies exactly as the rules have him, and only pushes what is in his way.
        public void Follow(int who)
        {
            if (!bodies.TryGetValue(who, out var m) || m.led) return;
            m.led = true;
            foreach (var b in m.bones)
            {
                b.body.collisionDetectionMode = CollisionDetectionMode.ContinuousSpeculative;
                b.body.isKinematic = true;
            }
        }

        /// `left`: how many steps there are still to go in this tick.
        static void Led(Man m, int left)
        {
            var p = m.want;
            var side = (p[HipR] - p[HipL]).normalized;
            var across = (p[ShoulderR] - p[ShoulderL]).normalized;
            void To(Bone b, Vector3 a, Vector3 end, Vector3 along, float far = 0, float thick = 0.06f)
            {
                // On the way from one way of lying to the other an arm swings round, over the ground and not through it.
                if (far > 0)
                {
                    var d = (end - a).normalized;
                    var low = (thick - a.y) / far;
                    if (d.y < low)
                    {
                        var flat = new Vector3(d.x, 0, d.z);
                        flat = flat.sqrMagnitude < 1e-4f ? along : flat.normalized;
                        low = Mathf.Min(low, 0.9f);
                        end = a + flat * Mathf.Sqrt(1 - low * low) + Vector3.up * low;
                    }
                }
                b.body.MovePosition(Vector3.Lerp(b.body.position, a, 1f / left));
                b.body.MoveRotation(Quaternion.Slerp(b.body.rotation, Lies(a, end, along), 1f / left));
            }
            To(m.hips, p[Pelvis], p[Pelvis] * 2 - p[Neck], side);
            To(m.chest, p[Pelvis] + (p[Neck] - p[Pelvis]) * 0.12f, p[Neck], -across);
            To(m.head, p[Neck], p[Head], -across, m.points[Head].at.magnitude, 0.22f);
            for (var s = 0; s < 2; s++)
            {
                var arm = s == 0 ? ShoulderL : ShoulderR;
                var leg = s == 0 ? HipL : HipR;
                To(m.upper[s], p[arm], p[arm + 1], across, m.points[arm + 1].at.magnitude);
                To(m.fore[s], p[arm + 1], p[arm + 2], across, m.points[arm + 2].at.magnitude);
                To(m.thigh[s], p[leg], p[leg + 1], side);
                To(m.shin[s], p[leg + 1], p[leg + 2], side);
            }
        }

        /// A bone from `a` down to `b`, its y pointing back up at `a`.
        /// Nothing solid yet: see `Rod`.
        Bone Limb(Man m, string name, Bone on, Vector3 a, Vector3 b, Vector3 side, float kg)
        {
            var o = New(name, m.all.transform);
            o.transform.SetPositionAndRotation(a, Lies(a, b, side));
            var body = o.AddComponent<Rigidbody>();
            body.mass = kg;
            body.linearDamping = 0.05f;
            body.angularDamping = 0.4f;
            body.maxAngularVelocity = 18;
            // Whatever he is in already when he falls, he comes out of it gently.
            body.maxDepenetrationVelocity = 1.2f;
            body.solverIterations = 16;
            body.solverVelocityIterations = 4;
            body.collisionDetectionMode = CollisionDetectionMode.ContinuousSpeculative;
            var bone = new Bone { body = body, on = on };
            m.bones.Add(bone);
            return bone;
        }

        /// Flesh as thick as it is drawn (sim/src/ragdoll/body.ts has the sizes), from `a` to `b` in the room.
        Collider Rod(Bone bone, Vector3 a, Vector3 b, float r)
        {
            r *= Size;
            var t = bone.body.transform;
            var (p, q) = (t.InverseTransformPoint(a), t.InverseTransformPoint(b));
            if ((p - q).magnitude < 0.01f)
            {
                var ball = t.gameObject.AddComponent<SphereCollider>();
                (ball.radius, ball.center, ball.sharedMaterial) = (r, p, cloth);
                return ball;
            }
            // Every rod lies along its bone.
            var c = t.gameObject.AddComponent<CapsuleCollider>();
            (c.radius, c.height, c.center, c.sharedMaterial) = (r, (p - q).magnitude + r * 2, (p + q) / 2, cloth);
            if (Mathf.Abs(q.x - p.x) + Mathf.Abs(q.y - p.y) < 0.02f) c.direction = 2;
            return c;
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

        /// A whole body as the fifteen points lie in `nowIs`, and `v`: how fast each of them goes, up to `most`.
        Man Made(int who, object nowIs, object wasThere, double dt, float most, out Vector3[] p, out Vector3[] v)
        {
            Free(who);
            var f = Read(nowIs);
            var g = Read(wasThere);
            Near(V(f, Pelvis * 3));
            p = new Vector3[15];
            v = new Vector3[15];
            for (var i = 0; i < 15; i++) (p[i], v[i]) = (V(f, i * 3), Vector3.ClampMagnitude((V(f, i * 3) - V(g, i * 3)) / (float)dt, most));
            var m = new Man { all = New("Body " + who) };
            // From his left to his right. Facing follows from it.
            var side = (p[HipR] - p[HipL]).normalized;
            var across = (p[ShoulderR] - p[ShoulderL]).normalized;
            m.hips = Limb(m, "Hips", null, p[Pelvis], p[Pelvis] - (p[Neck] - p[Pelvis]).normalized * 0.05f, side, 14);
            m.chest = Limb(m, "Chest", m.hips, p[Pelvis] + (p[Neck] - p[Pelvis]) * 0.12f, p[Neck], -across, 24);
            // The chest's y points down his back like every other bone's; keep his left on the left all the same.
            m.head = Limb(m, "Head", m.chest, p[Neck], p[Head], -across, 6);
            Rod(m.hips, p[Pelvis], p[Pelvis], 0.17f);
            Rod(m.hips, p[HipL], p[HipL], 0.13f);
            Rod(m.hips, p[HipR], p[HipR], 0.13f);
            // Wider than he is deep.
            foreach (var k in new[] { -0.05f, 0.05f }) Rod(m.chest, m.chest.body.position + across * k, p[Neck] + across * k, 0.165f);
            Rod(m.head, p[Head], p[Head], 0.27f);
            Rod(m.head, (p[Head] + p[Neck]) / 2, (p[Head] + p[Neck]) / 2, 0.18f);
            for (var s = 0; s < 2; s++)
            {
                var (sh, el, ha, hi, kn, fo) = s == 0 ? (ShoulderL, ElbowL, HandL, HipL, KneeL, FootL) : (ShoulderR, ElbowR, HandR, HipR, KneeR, FootR);
                m.upper[s] = Limb(m, "Upper arm", m.chest, p[sh], p[el], across, 2.4f);
                m.fore[s] = Limb(m, "Forearm", m.upper[s], p[el], p[ha], across, 1.8f);
                m.thigh[s] = Limb(m, "Thigh", m.hips, p[hi], p[kn], side, 8);
                m.shin[s] = Limb(m, "Shin", m.thigh[s], p[kn], p[fo], side, 4.5f);
                Rod(m.upper[s], p[sh], p[el], 0.085f);
                Rod(m.fore[s], p[el], p[ha], 0.08f);
                Rod(m.fore[s], p[ha], p[el] + (p[ha] - p[el]) * Fingers, 0.06f);
                Rod(m.thigh[s], p[hi], p[kn], 0.12f);
                Rod(m.shin[s], p[kn], p[fo], 0.08f);
                Rod(m.shin[s], p[fo], p[fo], 0.1f);
                if (wild && floor)
                {
                    // His shoe, to the toes: it went through the seat of a chair while his ankle was still clear of it. On the floor
                    // the drawn foot bends flat (`OffFloor.BendOut`), so there it must not hold his leg up.
                    var toes = m.shin[s].body.rotation * Vector3.forward;
                    Physics.IgnoreCollision(Rod(m.shin[s], p[fo] + toes * 0.02f, p[fo] + toes * 0.17f, 0.075f), floor);
                }
                Join(m.fore[s], -135, 2, 25, 8);
                Join(m.shin[s], -2, 125, 6, 4);
                Join(m.thigh[s], -105, 25, 20, 28);
            }
            // Joined upside down to each other: these keep the pose they have as their middle.
            Loose(m.chest, 25, 15);
            Loose(m.head, 38, 30);
            foreach (var u in m.upper) Loose(u, 150, 120);
            var at = new[] { (Head, m.head), (Neck, m.head), (Pelvis, m.hips), (ShoulderL, m.chest), (ElbowL, m.fore[0]), (HandL, m.fore[0]), (ShoulderR, m.chest), (ElbowR, m.fore[1]), (HandR, m.fore[1]), (HipL, m.hips), (KneeL, m.shin[0]), (FootL, m.shin[0]), (HipR, m.hips), (KneeR, m.shin[1]), (FootR, m.shin[1]) };
            foreach (var (i, b) in at) m.points[i] = (b, b.body.transform.InverseTransformPoint(p[i]));
            // Nothing of him gets in its own way at the joints. A forearm does stay out of his chest, and a leg out of the other one.
            foreach (var a in m.bones)
                foreach (var b in m.bones)
                    if (a != b && (a.on == b || a.on != null && a.on == b.on || a.on?.on == b && Array.IndexOf(m.fore, a) < 0)) Meet(a.body, b.body, false);
            foreach (var s in standing) foreach (var b in m.bones) Meet(s, b.body, false);
            foreach (var b in m.bones) b.start = b.on == null ? b.body.rotation : Quaternion.Inverse(b.on.body.rotation) * b.body.rotation;
            return bodies[who] = m;
        }

        public void Fall(int who, object nowIs, object wasThere, double dt, int part, double dx, double dz)
        {
            var m = Made(who, nowIs, wasThere, dt, 5, out var p, out var v);
            foreach (var b in m.bones) b.body.linearVelocity = v[Pelvis];

            if (part < 0)
            {
                // Preserve the momentum of a collision without a fictitious knee impulse.
                m.shot = -1;
                var travel = Vector3.ClampMagnitude(new Vector3(-(float)dx, v[Pelvis].y, (float)dz), 13);
                foreach (var bone in m.bones) bone.body.linearVelocity = travel;
                m.chest.body.linearVelocity += Vector3.ClampMagnitude(v[Neck] - v[Pelvis], 3);
                m.head.body.linearVelocity += Vector3.ClampMagnitude(v[Head] - v[Pelvis], 3);
                bodies[who] = m;
                return;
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
        }

        /// Hit by a car: he goes on just as fast, and turning just as fast, as the rules' body does at that moment.
        public void Throw(int who, object nowIs, object wasThere, double dt)
        {
            var from = Stopwatch.GetTimestamp();
            var m = Made(who, nowIs, wasThere, dt, 26, out var p, out var v);
            m.thrown = true;
            if (wild)
            {
                // They slide and bounce, and come down as hard as in the rules (Mayhem.cs).
                (cloth.dynamicFriction, cloth.staticFriction, cloth.bounciness) = (0.5f, 0.55f, 0.2f);
            }
            void Go(Bone b, int a, int z)
            {
                var r = p[z] - p[a];
                var turn = Vector3.ClampMagnitude(Vector3.Cross(r, v[z] - v[a]) / Mathf.Max(0.01f, r.sqrMagnitude), 24);
                b.body.maxAngularVelocity = 30;
                b.body.maxDepenetrationVelocity = 16;
                b.body.angularVelocity = turn;
                b.body.linearVelocity = v[a] + Vector3.Cross(turn, b.body.worldCenterOfMass - p[a]);
            }
            Go(m.hips, Pelvis, Neck);
            Go(m.chest, Pelvis, Neck);
            Go(m.head, Neck, Head);
            for (var s = 0; s < 2; s++)
            {
                var (arm, leg) = s == 0 ? (ShoulderL, HipL) : (ShoulderR, HipR);
                Go(m.upper[s], arm, arm + 1);
                Go(m.fore[s], arm + 1, arm + 2);
                Go(m.thigh[s], leg, leg + 1);
                Go(m.shin[s], leg + 1, leg + 2);
            }
            thrown++;
            made = Math.Max(made, (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency);
        }

        /// After `Throw`: the current is still on. He goes over like a plank, and what sticks out of him hits the ground by itself.
        public void Shock(int who)
        {
            if (bodies.TryGetValue(who, out var m)) m.stiff = true;
        }

        // ---- Cars he can land on ----

        sealed class Car { public Rigidbody body; public Vector3 to; public Quaternion turn; public bool here; }
        readonly Dictionary<int, Car> cars = new();

        /// The metal of one car: `line` is its outline from the side, nose to tail over the top (sim/src/ragdoll/carSolid.ts), pairs of
        /// how far ahead of the middle and how high. Below the windows it is one block and above them another.
        public void Shape(int id, object line, double low, double high)
        {
            if (cars.Remove(id, out var old)) UnityEngine.Object.DestroyImmediate(old.body.gameObject);
            var f = Read(line);
            var o = New("Car " + id);
            var body = o.AddComponent<Rigidbody>();
            body.isKinematic = true;
            body.collisionDetectionMode = CollisionDetectionMode.ContinuousSpeculative;
            var n = f.Length / 2;
            var (hood, cabin) = (new List<Vector3>(), new List<Vector3>());
            const float Sill = 1.25f;
            void Both(List<Vector3> to, int i, float wide) { to.Add(new(-wide, f[i * 2 + 1], f[i * 2])); to.Add(new(wide, f[i * 2 + 1], f[i * 2])); }
            for (var i = 0; i < n; i++)
            {
                var up = f[i * 2 + 1] > Sill;
                Both(up ? cabin : hood, i, up ? (float)high : (float)low);
                // Where the windscreen and the back window stand on the body.
                if (!up && (i > 0 && f[i * 2 - 1] > Sill || i < n - 1 && f[i * 2 + 3] > Sill)) Both(cabin, i, (float)low);
            }
            foreach (var part in new[] { hood, cabin })
            {
                if (part.Count < 6) continue;
                var tris = new int[part.Count * 3];
                for (var i = 0; i < tris.Length; i++) tris[i] = (i / 3 + i % 3) % part.Count;
                var c = o.AddComponent<MeshCollider>();
                c.convex = true;
                c.sharedMaterial = slick;
                c.sharedMesh = new Mesh { vertices = part.ToArray(), triangles = tris };
            }
            cars[id] = new Car { body = body };
        }

        /// Where they are at the end of this tick: its number, x, y, z and yaw, over and over. One that is not in it is gone.
        public void Cars(object at)
        {
            foreach (var c in cars.Values) c.here = false;
            var f = at == null ? Array.Empty<float>() : Read(at);
            for (var i = 0; i + 4 < f.Length; i += 5)
            {
                if (!cars.TryGetValue((int)f[i], out var c)) continue;
                (c.here, c.to, c.turn) = (true, V(f, i + 1), Quaternion.Euler(0, -f[i + 4] * Mathf.Rad2Deg, 0));
                if ((c.to - c.body.position).sqrMagnitude > 4) c.body.transform.SetPositionAndRotation(c.to, c.turn);
            }
            foreach (var id in new List<int>(cars.Keys))
                if (!cars[id].here)
                {
                    foreach (var c in cars[id].body.GetComponents<MeshCollider>()) UnityEngine.Object.DestroyImmediate(c.sharedMesh);
                    UnityEngine.Object.DestroyImmediate(cars[id].body.gameObject);
                    cars.Remove(id);
                }
        }

        static void Meet(Rigidbody a, Rigidbody b, bool yes)
        {
            foreach (var x in a.GetComponents<Collider>())
                foreach (var y in b.GetComponents<Collider>()) Physics.IgnoreCollision(x, y, !yes);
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
            if (!bodies.TryGetValue(who, out var m) || m.led) return;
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
            if (m.thrown)
            {
                var first = m.wantV == null;
                m.wantV ??= new Vector3[15];
                for (var i = 0; i < 15; i++) m.wantV[i] = first ? Vector3.zero : Vector3.ClampMagnitude((V(f, i * 3) - m.want[i]) / (Tick * Steps), 26);
            }
            for (var i = 0; i < 15; i++) m.want[i] = V(f, i * 3);
            m.hold = (float)hold;
        }

        public void Free(int who)
        {
            if (bodies.Remove(who, out var m)) UnityEngine.Object.DestroyImmediate(m.all);
        }

        /// The gun leaves his hand and has to be where the rules put it, a moment later.
        public void Gun(int who, object from, object to, double turn)
        {
            bodies.TryGetValue(who, out gunOf);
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
            // It starts in his hand.
            if (gunOf != null) foreach (var b in gunOf.fore) Meet(gun, b.body, false);
        }

        // ---- One picture ----

        /// One tick of the rules.
        public void Step()
        {
            var from = Stopwatch.GetTimestamp();
            for (var n = 0; n < Steps; n++)
            {
                foreach (var m in bodies.Values)
                    if (m.led) Led(m, Steps - n);
                    else if (m.thrown) Flung(m, Steps - n);
                    else Muscles(m);
                foreach (var c in cars.Values)
                {
                    c.body.MovePosition(Vector3.Lerp(c.body.position, c.to, 1f / (Steps - n)));
                    c.body.MoveRotation(Quaternion.Slerp(c.body.rotation, c.turn, 1f / (Steps - n)));
                }
                foreach (var x in things) if (x.stays && !x.free && !x.body.isKinematic && x.body.gameObject.activeSelf) Spring(x);
                // They come down as fast as people do (`Mayhem.GRAVITY`).
                if (wild)
                    foreach (var x in things)
                        if (x.free && x.body.gameObject.activeSelf && !x.body.IsSleeping() && x.body.linearVelocity.sqrMagnitude > 0.1f) x.body.AddForce(Vector3.down * (9.81f * ((float)Sim.Mayhem.GRAVITY - 1)), ForceMode.Acceleration);
                if (gun) Lead();
                physics.Simulate(Tick);
                steps++;
            }
            if (wild)
            {
                OutOfWalls();
                foreach (var x in things)
                    if (x.ghost > 0 && ((x.ghost -= Tick * Steps) <= 0 || x.of != null && x.ghost < 0.25f && Inside(x, Now(x.of), Vector3.zero, out _) <= 0)) Ghost(x, 0);
                foreach (var m in bodies.Values) if (m.thrown && m.want != null && (m.led || m.t > 0.8f)) Shoo(m);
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
            var good = m.shot < 0 ? 0 : 1 - m.shot;
            // The leg that was hit gives at once. The other one takes his weight for a moment, and then it goes too.
            var stand = m.shot < 0 ? 0f : Fade(t, 0.08f, 0.38f);
            Turn(m.thigh[good], m.thigh[good].start, 13 * stand);
            Turn(m.shin[good], m.shin[good].start, 13 * stand);
            foreach (var b in new[] { m.hips, m.chest, m.head }) b.body.AddForce(Vector3.up * (9.81f * 0.5f * stand), ForceMode.Acceleration);
            Turn(m.chest, m.chest.start, Mathf.Lerp(5 * (1 - m.hold), 13, stand));
            Turn(m.head, m.head.start, Mathf.Lerp(5 * (1 - m.hold), 12, stand));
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
                Turn(m.fore[s], m.fore[s].start, 3 * (1 - brace) * (1 - m.hold));
                Turn(m.thigh[s], m.thigh[s].start, 2.5f * (1 - m.hold));
            }
            if (m.shot >= 0)
            {
                var bend = Quaternion.Angle(m.thigh[m.shot].body.rotation, m.shin[m.shot].body.rotation);
                var way = Vector3.Dot(Vector3.Cross(m.thigh[m.shot].body.transform.up, m.shin[m.shot].body.transform.up), m.thigh[m.shot].body.transform.right);
                var signed = way < 0 ? -bend : bend;
                (knee0, knee1) = (Mathf.Min(knee0, signed), Mathf.Max(knee1, signed));
            }
            if (m.want == null || m.hold <= 0) return;
            // Towards the rules' body: its hips and neck first, and as he crawls all of him.
            for (var i = 0; i < 15; i++)
            {
                var (b, at) = m.points[i];
                var core = i is Pelvis or Neck;
                if (!core && m.hold < 0.2f) continue;
                var pull = m.hold * (core ? 1 : 0.85f);
                var e = m.want[i] - b.body.transform.TransformPoint(at);
                var v = b.body.GetPointVelocity(b.body.transform.TransformPoint(at));
                // The surer the rules are of him, the closer he keeps.
                var a = Vector3.ClampMagnitude(e * (110 + 190 * m.hold) - v * (13 + 11 * m.hold), 60 + 60 * m.hold) * pull;
                b.body.AddForceAtPosition(a * b.body.mass / Shares(m, b), b.body.transform.TransformPoint(at));
            }
        }

        /// Nobody is standing any more: a loose body with a little life in it, that goes along with the rules' one.
        void Flung(Man m, int left)
        {
            // At first as fast as a car: it is still right behind him.
            if (m.t < 0.3f && m.t + Tick >= 0.3f) foreach (var b in m.bones) b.body.maxDepenetrationVelocity = 8;
            m.t += Tick;
            // The further he is from where the rules have him, the harder he goes after it: nothing holds him up that the rules know nothing of.
            var hold = m.hold;
            if (wild && m.want != null) hold = Mathf.Max(hold, Mathf.Clamp01(((m.want[Pelvis] - m.wantV[Pelvis] * (left * Tick) - m.hips.body.transform.TransformPoint(m.points[Pelvis].at)).magnitude - 0.2f) / 0.5f));
            // With something between him and there he only lies on it until it is gone: pulled on, he would pin it down.
            if (wild && m.want != null && m.wantV[Pelvis].sqrMagnitude < 1 && m.t > 0.8f && Clock < m.shoo && Clock > m.shoo - 0.4f) hold *= 0.1f;
            var own = 1 - hold;
            if (wild) foreach (var b in m.bones) b.body.AddForce(Vector3.down * (9.81f * ((float)Sim.Mayhem.GRAVITY - 1)), ForceMode.Acceleration);
            if (m.stiff) Shake(m);
            else
            {
                Turn(m.chest, m.chest.start, 6 * own);
                Turn(m.head, m.head.start, 6 * own);
            }
            for (var s = 0; s < 2 && !m.stiff; s++)
            {
                Turn(m.fore[s], m.fore[s].start, 2.5f * own);
                Turn(m.thigh[s], m.thigh[s].start, 2.5f * own);
                Turn(m.shin[s], m.shin[s].start, 2.5f * own);
            }
            if (m.want == null) return;
            behind = Mathf.Max(behind, (m.want[Pelvis] - m.wantV[Pelvis] * (left * Tick) - m.hips.body.transform.TransformPoint(m.points[Pelvis].at)).magnitude);
            for (var i = 0; i < 15; i++)
            {
                var (b, at) = m.points[i];
                var here = b.body.transform.TransformPoint(at);
                var pull = hold * (i is Pelvis or Neck ? 1 : 0.6f + 0.4f * hold);
                var e = m.want[i] - m.wantV[i] * ((left - 1) * Tick) - here;
                var a = Vector3.ClampMagnitude(e * (110 + 190 * hold) + (m.wantV[i] - b.body.GetPointVelocity(here)) * (13 + 11 * hold), wild ? 50 + 50 * hold : 60 + 140 * hold) * pull;
                b.body.AddForceAtPosition(a * b.body.mass / Shares(m, b), here);
            }
        }

        /// Locked in the shape he had, and shivering around it: only turning, so that it never lifts him.
        static void Shake(Man m)
        {
            var n = 0;
            foreach (var b in m.bones)
            {
                n++;
                if (b.on == null) continue;
                var core = b == m.chest;
                Turn(b, b.start, core || Array.IndexOf(m.thigh, b) >= 0 ? 30 : 17);
                var w = 2 * Mathf.PI * (10 + n * 3 % 5 * 0.7f);
                var hard = core ? 40 : b == m.head ? 90 : 160;
                b.body.AddTorque(b.on.body.rotation * new Vector3(Mathf.Sin(w * m.t + n * 2.4f), 0, Mathf.Sin(w * m.t + n * 4.1f)) * hard, ForceMode.Acceleration);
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
            // Never so hard that it goes through who is lying against it.
            var back = Vector3.ClampMagnitude(new Vector3(e.x * 45, 0, e.z * 45), 5);
            b.AddForce(back - new Vector3(b.linearVelocity.x, 0, b.linearVelocity.z) * 6, ForceMode.Acceleration);
            if (x.over) return;
            var q = x.turn * Quaternion.Inverse(b.rotation);
            if (q.w < 0) q = new(-q.x, -q.y, -q.z, -q.w);
            b.AddTorque(Vector3.ClampMagnitude(new Vector3(q.x, q.y, q.z) * 120, 14) - b.angularVelocity * 8, ForceMode.Acceleration);
        }

        void Lead()
        {
            gunT += Tick;
            if (gunOf != null && gunT > 0.2f)
            {
                if (gunOf.all) foreach (var b in gunOf.fore) Meet(gun, b.body, true);
                gunOf = null;
            }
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
            Give(fifteen, 45, to);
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
            Give(all, n, to);
        }
    }
}
