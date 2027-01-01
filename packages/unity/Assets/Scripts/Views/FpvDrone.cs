using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using PaidLeave.People;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using Joint = PaidLeave.People.Joint;
    using IPerson = PaidLeave.People.IPerson;
    using Limb = NetCloth.Limb;
    using Held = NetCloth.Held;

    /// The small racing drone as other people see it (a flat carbon X, four blurred props and a camera in front),
    /// and the nets: in the air, on a runner, and coming off again.
    public sealed class FpvDrone
    {
        /// The net is over them and drawn together this long after it lands (s).
        const double DRAW_S = 0.7;
        /// From hitting them to lying over their head (s).
        const double LAND_S = 0.13;
        /// The edge draws shut round their waist: how far round them (metres) and how far a cord of it can still move.
        const double WAIST_R = 0.24;
        const double GIVE = 0.1;
        /// A hand, from the wrist to the first joint of the fingers: their ends go through the mesh.
        const double HAND_R = 0.075;
        /// Where cords get hooked on a hand (its own space): two fingers and the thumb.
        static readonly Vector3[] FINGERS = { new Vector3(0.05, -0.24, 0.07), new Vector3(-0.05, -0.24, 0.07), new Vector3(0, -0.12, 0.09) };

        /// A knot that is caught on them: it keeps its place on that joint, or a good roll takes the whole net off.
        sealed class Snag
        {
            public int k;
            public Object3D on;
            public Vector3 at;
            public double pull;
        }

        sealed class Holding
        {
            public double by, at;
            public List<int> k;
        }

        /// A net of real cords, with its weights round the edge. What follows `cloth` is only for one worn by a runner:
        /// on them, or on its way off them. `since`: the catch it belongs to, `off`: when it came off.
        sealed class Net
        {
            /// Half of how thick a cord is (m).
            const double THICK = 0.006;
            public readonly Group root = new Group();
            readonly InstancedMesh weight;
            /// All the cords are one shape: 840 things to draw, each by itself, is more than the rest of the scene.
            readonly BufferAttribute corners, sides;
            readonly List<int> lead = new List<int>();
            public readonly NetCloth cloth = new NetCloth();
            readonly Vector3 a = new Vector3();
            readonly Matrix4 m = new Matrix4();

            public readonly List<Snag> snags = new List<Snag>();
            public readonly List<Snag> hooks = new List<Snag>();
            public bool landed = true;
            public List<BodyShape.Part> parts;
            public readonly Vector3 hips = new Vector3();
            public bool hasHips;
            public double t = -99, since = -99, off = -99;
            public Holding held;

            public Net()
            {
                var many = NetCloth.CORDS.Count;
                var faces = new List<int>();
                for (var n = 0; n < many; n++)
                    for (var s = 0; s < 4; s++)
                    {
                        int lo = n * 8 + s, lo2 = n * 8 + (s + 1) % 4;
                        faces.AddRange(new[] { lo, lo2, lo + 4, lo2, lo2 + 4, lo + 4 });
                    }
                var shape = new BufferGeometry();
                shape.SetAttribute("position", corners = new BufferAttribute(new float[many * 24], 3));
                shape.SetAttribute("normal", sides = new BufferAttribute(new float[many * 24], 3));
                shape.SetIndex(faces);
                var cord = new Mesh(shape, PartKits.Paint(0xf2f0e4));
                for (var i = 0; i < NetCloth.RIM.Count; i += 5) lead.Add(NetCloth.RIM[i]);
                weight = new InstancedMesh(new SphereGeometry(0.026, 8, 6), PartKits.Paint(0xc23a34), lead.Count);
                root.Add(cord, weight);
                cord.frustumCulled = false;
                weight.frustumCulled = false;
            }

            Vector3 Knot(Vector3 to, int k) => to.Set(cloth.pos[k * 3], cloth.pos[k * 3 + 1], cloth.pos[k * 3 + 2]);

            public void Draw()
            {
                float[] pos = cloth.pos, to = corners.array, side = sides.array;
                int[] from = NetCloth.from, till = NetCloth.till;
                for (int n = 0, o = 0; n < from.Length; n++, o += 24)
                {
                    int i = from[n], j = till[n];
                    double dx = pos[j] - pos[i], dy = pos[j + 1] - pos[i + 1], dz = pos[j + 2] - pos[i + 2];
                    var l = Math.Sqrt(dx * dx + dy * dy + dz * dz);
                    if (l < 1e-6) (dx, dy, dz) = (0, 1, 0);
                    else (dx, dy, dz) = (dx / l, dy / l, dz / l);
                    // Two ways square to the cord and to each other: u = d x (an axis it doesn't run along), w = d x u.
                    double ux, uy, uz;
                    if (Math.Abs(dy) < 0.9) (ux, uy, uz) = (-dz, 0, dx);
                    else (ux, uy, uz) = (0, dz, -dy);
                    var k = 1 / Math.Sqrt(ux * ux + uy * uy + uz * uz);
                    (ux, uy, uz) = (ux * k, uy * k, uz * k);
                    double wx = dy * uz - dz * uy, wy = dz * ux - dx * uz, wz = dx * uy - dy * ux;
                    for (var s = 0; s < 4; s++)
                    {
                        double x = s == 0 ? ux : s == 1 ? wx : s == 2 ? -ux : -wx, y = s == 0 ? uy : s == 1 ? wy : s == 2 ? -uy : -wy, z = s == 0 ? uz : s == 1 ? wz : s == 2 ? -uz : -wz;
                        int p = o + s * 3, q = p + 12;
                        (side[p], side[p + 1], side[p + 2]) = ((float)x, (float)y, (float)z);
                        (side[q], side[q + 1], side[q + 2]) = ((float)x, (float)y, (float)z);
                        (to[p], to[p + 1], to[p + 2]) = ((float)(pos[i] + x * THICK), (float)(pos[i + 1] + y * THICK), (float)(pos[i + 2] + z * THICK));
                        (to[q], to[q + 1], to[q + 2]) = ((float)(pos[j] + x * THICK), (float)(pos[j + 1] + y * THICK), (float)(pos[j + 2] + z * THICK));
                    }
                }
                for (var n = 0; n < lead.Count; n++)
                {
                    Knot(a, lead[n]);
                    weight.SetMatrixAt(n, m.MakeTranslation(a.x, a.y, a.z));
                }
                corners.needsUpdate = sides.needsUpdate = true;
                weight.instanceMatrix.needsUpdate = true;
            }
        }

        sealed class Measured { public List<BodyShape.Part> parts; public double t; }

        readonly Object3D scene;
        readonly Func<int, IPerson> body;
        readonly Object3D root;
        /// One for each officer, made when somebody first flies it.
        readonly List<Object3D> racers = new List<Object3D>();
        readonly List<Net> flying = new List<Net>();
        /// One per runner.
        readonly List<Net> worn = new List<Net>();
        /// The last net seen in the air: whoever is caught next is caught by that one.
        float[] flew;
        double flewT;
        readonly Vector3 v = new Vector3();
        readonly Euler e = new Euler();
        readonly Quaternion turned = new Quaternion();
        /// The other one's shape, measured when a hand of theirs or their head first gets to a net.
        readonly ConditionalWeakTable<IPerson, Measured> shapes = new ConditionalWeakTable<IPerson, Measured>();
        double now;

        // Lists and vectors used again in every picture.
        readonly List<Limb> limbs = new List<Limb>(), spare = new List<Limb>();
        static readonly Limb[] none = new Limb[0];
        readonly List<Held> caught = new List<Held>(), pulled = new List<Held>();
        readonly List<Vector3> pool = new List<Vector3>();
        int used;
        readonly List<Vector3> handAt = new List<Vector3> { new Vector3(), new Vector3() };
        readonly List<Vector3> free = new List<Vector3>(), tips = new List<Vector3> { new Vector3(), new Vector3(), new Vector3() };
        readonly List<Snag> mine = new List<Snag>();
        readonly List<Vector3> spots = new List<Vector3>();
        readonly List<int> found = new List<int>();
        readonly Vector3 near = new Vector3(), lerped = new Vector3(), goal = new Vector3(), middle = new Vector3(), throwing = new Vector3(), hips = new Vector3();

        // What the ways of laying a net out are told, and those ways.
        Net laid;
        Limb over;
        double landK, landArc, wide, openNow, timeNow;
        Vec3 flyAt;
        readonly NetCloth.Spot inFlight, fromFlight, overHead, landing, around;

        /// `flown`: whose drone the picture comes from (an officer's number, or -1): that one is not in it. `body`: runner 0 or 1 as drawn right now.
        public FpvDrone(Object3D scene, Func<int, IPerson> body)
        {
            this.scene = scene;
            this.body = body;
            var k = new PartKit();
            double CARBON = 0x1e2126;
            for (var s = -1; s <= 1; s += 2) k.Box(CARBON, (0.03, 0.012, 0.34), (0, 0, 0), (0, s * Math.PI / 4, 0));
            k.Box(CARBON, (0.07, 0.045, 0.16), (0, 0.03, 0.005));
            k.Box(0xe0a020, (0.045, 0.04, 0.095), (0, 0.072, 0.02));
            k.Box(0x15171b, (0.05, 0.05, 0.04), (0, 0.04, -0.1), (0.45, 0, 0));
            k.Tube(0x5fb0d8, (0.014, 0.014, 0.012), (0, 0.05, -0.124), (Math.PI / 2 + 0.45, 0, 0), 8);
            k.Tube(0xc23a34, (0.004, 0.004, 0.09), (0, 0.09, 0.09), (0.5, 0, 0), 5);
            root = k.Build("fpvDrone");
            var blur = PartKits.Paint(0xb9c2cc).Clone();
            blur.transparent = true;
            blur.opacity = 0.28;
            blur.depthWrite = false;
            foreach (var x in new[] { -0.12, 0.12 })
                foreach (var z in new[] { -0.12, 0.12 })
                {
                    var m = new PartKit().Tube(0xc23a34, (0.014, 0.016, 0.03), (x, 0.015, z)).Build("motor");
                    root.Add(m);
                    var disc = new Mesh(new CircleGeometry(0.064, 14).RotateX(-Math.PI / 2), blur);
                    disc.position.Set(x, 0.036, z);
                    root.Add(disc);
                }
            var light = new Mesh(
                new BoxGeometry(0.03, 0.015, 0.01),
                Style.ToonUnique(new ToonOpts { color = 0xff3020, emissive = 0xff3020, emissiveIntensity = 1.4 }));
            light.position.Set(0, 0.05, 0.088);
            root.Add(light);
            root.rotation.order = "YXZ";

            inFlight = InFlight;
            fromFlight = FromFlight;
            overHead = OverHead;
            landing = Landing;
            around = Around;
        }

        Vector3 InFlight(double x, double y, int i)
        {
            // The weighted corners lead, the middle bags out behind, and the whole of it ripples.
            var lag = -(0.5 - (x * x + y * y)) * 0.9 * openNow + 0.05 * Math.Sin(timeNow * 31 + i * 0.7) * openNow;
            v.Set(x * wide, y * wide, lag).ApplyQuaternion(turned);
            return v.Set(v.x + flyAt.x, v.y + flyAt.y, v.z + flyAt.z);
        }

        Vector3 FromFlight(double u, double w, int k) => v.Set(flew[k * 3], flew[k * 3 + 1], flew[k * 3 + 2]);

        Vector3 OverHead(double x, double z, int k) =>
            v.Set(over.b.x + x * NetCloth.NET_SIDE, over.b.y + over.r + 0.05, over.b.z + z * NetCloth.NET_SIDE);

        Vector3 Landing(double x, double z, int i)
        {
            var top = over.b;
            var y = top.y + over.r + 0.03 - Math.Max(0, Math.Sqrt(x * x + z * z) * NetCloth.NET_SIDE - over.r) * 0.8;
            v.Set(top.x + x * NetCloth.NET_SIDE, y + landArc, top.z + z * NetCloth.NET_SIDE);
            var pos = laid.cloth.pos;
            return lerped.Set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).Lerp(v, landK);
        }

        Vector3 Around(double x, double z, int k) => v.Set(goal.x + x, goal.y + 0.1, goal.z + z);

        Object3D Racer(int i)
        {
            while (racers.Count <= i) racers.Add(null);
            if (racers[i] == null)
            {
                racers[i] = i != 0 ? root.Clone() : root;
                scene.Add(racers[i]);
            }
            return racers[i];
        }

        List<BodyShape.Part> PartsOf(IPerson b)
        {
            if (shapes.TryGetValue(b, out var had) && now >= had.t && now - had.t < 20) return had.parts;
            var parts = BodyShape.MeasureBody(b.Bones);
            shapes.AddOrUpdate(b, new Measured { parts = parts, t = now });
            return parts;
        }

        Limb NextLimb()
        {
            if (spare.Count <= limbs.Count) spare.Add(new Limb());
            var l = spare[limbs.Count];
            limbs.Add(l);
            return l;
        }

        /// The parts of a body as it stands now, added to `limbs`. `arms`: with the forearms and hands.
        void LimbsOf(IPerson b, List<BodyShape.Part> parts, bool arms = true)
        {
            var bones = b.Bones;
            bones.root.UpdateWorldMatrix(true, true);
            foreach (var part in parts)
            {
                if (!arms && (part.joint == Joint.ElbowL || part.joint == Joint.ElbowR)) continue;
                var m = bones[part.joint].matrixWorld;
                var l = NextLimb();
                l.a.Copy(part.from).ApplyMatrix4(m);
                l.b.Copy(part.to).ApplyMatrix4(m);
                l.r = part.most + 0.012;
                l.shape = part.map;
                // The joint's turn without its size, the other way round.
                var me = m.elements;
                var turn = l.turn.elements;
                for (var r = 0; r < 3; r++)
                {
                    var size = 1 / Math.Sqrt(me[r * 4] * me[r * 4] + me[r * 4 + 1] * me[r * 4 + 1] + me[r * 4 + 2] * me[r * 4 + 2]);
                    for (var c = 0; c < 3; c++) turn[c * 3 + r] = me[r * 4 + c] * size;
                }
            }
            if (arms)
                for (var h = 0; h < 2; h++)
                {
                    var m = bones[h == 0 ? Joint.HandL : Joint.HandR].matrixWorld;
                    var l = NextLimb();
                    l.a.Set(0, -0.03, 0).ApplyMatrix4(m);
                    l.b.Set(0, -0.15, 0.02).ApplyMatrix4(m);
                    l.r = HAND_R;
                    l.shape = null;
                }
        }

        void Hands(IPerson b)
        {
            b.Bones.L.hand.LocalToWorld(handAt[0].Set(0, -0.05, 0));
            b.Bones.R.hand.LocalToWorld(handAt[1].Set(0, -0.05, 0));
        }

        Net WornBy(int si)
        {
            while (worn.Count <= si) worn.Add(null);
            if (worn[si] != null) return worn[si];
            var made = new Net();
            scene.Add(made.root);
            return worn[si] = made;
        }

        /// From wherever it was a moment ago, or, when the picture jumped here, spread over them and left to settle.
        void Start(Net n, double floor, double t)
        {
            n.landed = !(flew != null && Math.Abs(t - flewT) < 0.25);
            if (!n.landed) n.cloth.Lay(fromFlight);
            else
            {
                over = limbs[0];
                n.cloth.Lay(overHead);
                for (var k = 0; k < 14; k++) n.cloth.Step(0.1, limbs, floor, k / 14.0, most: 6);
            }
            n.held = null;
            n.snags.Clear();
            n.hooks.Clear();
        }

        /// Out of the air and square over a head, open wide: `left` seconds before it touches.
        void Land(Net n, Limb top, double dt, double left, double arc = 0)
        {
            landK = Math.Min(1, dt / Math.Max(dt, left));
            laid = n;
            over = top;
            landArc = arc;
            n.cloth.Lay(landing);
        }

        static Vector3 Knot(Net n, int k, Vector3 to) => to.Set(n.cloth.pos[k * 3], n.cloth.pos[k * 3 + 1], n.cloth.pos[k * 3 + 2]);

        /// Every knot of the edge closes in on the waist from the side it came down on, so the head can't slip out.
        static void Waist(Net n, Object3D on)
        {
            n.snags.Clear();
            foreach (var k in NetCloth.RIM)
            {
                var at = on.WorldToLocal(Knot(n, k, new Vector3())).SetY(0);
                n.snags.Add(new Snag { k = k, on = on, at = at.SetLength(WAIST_R), pull = 0.3 });
            }
        }

        /// Their hands: fingers go through the mesh and hook the cords there, and those go where the hand goes. One pulled
        /// too far slips off them, and the next cord that comes near is caught instead.
        void Hook(Net n, IPerson b)
        {
            for (var h = 0; h < 2; h++)
            {
                var on = h == 0 ? b.Bones.L.hand : b.Bones.R.hand;
                mine.Clear();
                var others = 0;
                for (var i = 0; i < n.hooks.Count; i++)
                {
                    var s = n.hooks[i];
                    if (s.on != on) n.hooks[others++] = s;
                    else if (on.LocalToWorld(near.Copy(s.at)).DistanceTo(Knot(n, s.k, v)) < 0.3) mine.Add(s);
                }
                n.hooks.RemoveRange(others, n.hooks.Count - others);
                n.hooks.AddRange(mine);
                spots.Clear();
                free.Clear();
                foreach (var f in FINGERS)
                {
                    var taken = false;
                    foreach (var s in mine) taken |= s.at == f;
                    if (taken) continue;
                    var tip = tips[spots.Count];
                    on.LocalToWorld(tip.Copy(f));
                    spots.Add(f);
                    free.Add(tip);
                }
                n.cloth.Grab(free, false, found);
                for (var i = 0; i < found.Count; i++)
                {
                    var k = found[i];
                    var had = false;
                    foreach (var s in n.hooks) had |= s.k == k;
                    if (had || Knot(n, k, v).DistanceTo(free[i]) > 0.16) continue;
                    n.hooks.Add(new Snag { k = k, on = on, at = spots[i], pull = 0.35 });
                }
            }
        }

        Vector3 Point()
        {
            if (used == pool.Count) pool.Add(new Vector3());
            return pool[used++];
        }

        bool Wear(Net n, int si, double since, double? by, double t)
        {
            var b = body(si);
            if (b == null) return false;
            if (n.since != since || n.parts == null) n.parts = BodyShape.MeasureBody(b.Bones);
            // `by` themselves: off over their own head.
            var self = by == si;
            var helper = by == null ? null : body((int)by.Value);
            b.SetNet("caught");
            helper?.SetNet("pulling");
            // Round whoever pulls at it as well, but not round the arms that do.
            limbs.Clear();
            LimbsOf(b, n.parts, !self);
            if (helper != null && !self) LimbsOf(helper, PartsOf(helper), false);
            var floor = b.Bones.root.position.y;
            var dt = t - n.t;
            if (n.since != since || dt < 0 || dt > 0.5) Start(n, floor, t);
            n.since = since;
            // It goes along with whoever wears it: somebody running doesn't run out from under it.
            b.Bones.hips.GetWorldPosition(hips);
            if (n.hasHips && dt > 0 && dt <= 0.5)
                n.cloth.Shift(v.SubVectors(hips, n.hips).MultiplyScalar(helper != null && !self ? 0.4 : 0.9));
            n.hasHips = !(dt > 0.5 || dt < 0);
            n.hips.Copy(hips);
            if (n.landed && n.snags.Count == 0) Waist(n, b.Bones.hips);
            if (n.landed && t - since > 0.3) Hook(n, b);
            // The edge has some give, and more of it as long as it isn't shut or somebody is pulling at it.
            var shut = Math.Min(1, Math.Max(0, t - since) / DRAW_S);
            var give = GIVE + (1 - shut) * 0.8 + (helper != null ? 0.12 : 0);
            used = 0;
            caught.Clear();
            // Off over their own head: it stays put round them until the hands have the front of it up.
            var up = self && n.held != null && n.held.by == by && t - n.held.at > 0.42;
            if (!up)
            {
                foreach (var s in n.snags)
                {
                    var at = s.on.LocalToWorld(Point().Copy(s.at));
                    var off = Knot(n, s.k, v).Sub(at);
                    var length = off.Length();
                    off.DivideScalar(length == 0 ? 1 : length).MultiplyScalar(Math.Max(0, Math.Min(give, length)));
                    caught.Add(new Held { k = s.k, at = at.Add(off), pull = s.pull });
                }
                if (!self)
                    foreach (var s in n.hooks) caught.Add(new Held { k = s.k, at = s.on.LocalToWorld(Point().Copy(s.at)), pull = s.pull });
            }
            if (!n.landed)
            {
                var left = LAND_S - (t - since);
                if (dt > 0) Land(n, limbs[0], dt, left);
                if (left < LAND_S / 2) n.cloth.Clear(limbs);
                n.landed = left <= dt;
                return true;
            }
            if (helper == null) n.held = null;
            else
            {
                helper.Bones.root.UpdateWorldMatrix(true, true);
                Hands(helper);
                // By the edge: that is what you pull a net off with, and the head stays in it until it gives.
                var held = n.held != null && n.held.by == by ? n.held : new Holding { by = by.Value, k = n.cloth.Grab(handAt, true), at = t };
                n.held = held;
                var k = Math.Min(1, (t - held.at) / 0.35);
                // The hands close on it, and then it goes where they go.
                for (var i = 0; i < handAt.Count; i++) handAt[i].Lerp(Knot(n, held.k[i], v), 1 - k);
                if (dt > 0)
                {
                    pulled.Clear();
                    pulled.AddRange(caught);
                    for (var i = 0; i < handAt.Count; i++) pulled.Add(new Held { k = held.k[i], at = handAt[i] });
                    n.cloth.Step(dt, limbs, floor, 1, held: pulled);
                }
                return true;
            }
            if (dt > 0) n.cloth.Step(dt, limbs, floor, shut, held: caught);
            return true;
        }

        /// Off them: through the air to where it ends up, on the ground or over the other one's head.
        bool Shed(Net n, FpvFrameShed s, double t)
        {
            var dt = t - n.t;
            var other = s.on ? body((int)s.by) : null;
            limbs.Clear();
            if (other != null) LimbsOf(other, PartsOf(other));
            other?.SetNet("caught");
            if (other != null) goal.Copy(limbs[0].b).SetY(limbs[0].b.y + limbs[0].r);
            else goal.Set(s.to.x, s.to.y, s.to.z);
            var age = t - s.at;
            if (dt < 0 || dt > 0.5)
            {
                n.cloth.Lay(around);
                n.off = s.at;
            }
            else if (n.off != s.at)
            {
                n.off = s.at;
                middle.Set(0, 0, 0);
                for (var k = 0; k < n.cloth.pos.Length; k += 3) middle.Add(v.Set(n.cloth.pos[k], n.cloth.pos[k + 1], n.cloth.pos[k + 2]));
                middle.DivideScalar(n.cloth.pos.Length / 3);
                var fly = other != null ? 0.4 : 0.62;
                n.cloth.ThrowAt(throwing.Copy(goal).Sub(middle).DivideScalar(fly).SetY((goal.y - middle.y) / fly + 3 * fly));
            }
            n.held = null;
            if (dt <= 0) return true;
            var floor = other != null ? other.Bones.root.position.y : s.to.y;
            if (other != null && age < 0.3)
            {
                // In the air it opens again, and comes down square on their head.
                Land(n, limbs[0], dt, 0.3 - age, 0.35 * Math.Sin(age / 0.3 * Math.PI));
                n.cloth.Clear(limbs);
            }
            else if (other != null) n.cloth.Step(dt, limbs, floor, Math.Min(0.8, age - 0.3));
            else n.cloth.Step(dt, none, floor, 0.8, Math.Min(1, Math.Max(0, age - 0.35) * 2), goal);
            return true;
        }

        void Fly(int i, Drawn n, string phase, double flown)
        {
            var r = Racer(i);
            // The first flight is one drone's, and everybody watches it.
            r.visible = phase == "tour" ? i == 0 && flown < 0 : i != flown && n.off != true;
            r.position.Set(n.pos.x, n.pos.y, n.pos.z);
            r.rotation.Set(-n.tilt[0] * 0.9, n.yaw, phase == "tour" || n.dead == true ? n.roll : -n.tilt[1] * 0.9);
        }

        /// What one drone is drawn from, whoever flies it.
        struct Drawn
        {
            public Vec3 pos;
            public double yaw, roll;
            public List<double> tilt;
            public bool? dead, off;
        }

        public void Apply(FpvFrame f, double flown, double t)
        {
            using var timed = Core.Timed.Of("the drone and its nets");
            now = t;
            for (var i = 0; i < 2; i++) body(i)?.SetNet(null);
            foreach (var l in flying) if (l != null) l.root.visible = false;
            foreach (var l in worn) if (l != null) l.root.visible = false;
            for (var k = 0; f?.nets != null && k < f.nets.Count; k++)
            {
                var n = f.nets[k];
                if (flying.Count <= k)
                {
                    flying.Add(new Net());
                    scene.Add(flying[k].root);
                }
                var net = flying[k];
                net.root.visible = true;
                wide = NetCloth.NET_SIDE * (0.12 + 0.88 * n.open);
                turned.SetFromEuler(e.Set(-n.pitch, n.yaw, 0, "YXZ"));
                openNow = n.open;
                timeNow = t;
                flyAt = n.pos;
                net.cloth.Lay(inFlight);
                net.Draw();
                if (flew == null) flew = (float[])net.cloth.pos.Clone();
                else Array.Copy(net.cloth.pos, flew, flew.Length);
                flewT = t;
            }
            for (var i = 0; f?.netted != null && i < f.netted.Count; i++)
            {
                var caughtNow = f.netted[i];
                var si = (int)caughtNow.si;
                var n = WornBy(si);
                if (!Wear(n, si, caughtNow.at, caughtNow.by, t)) continue;
                n.root.visible = true;
                if (n.t != t) n.Draw();
                n.t = t;
            }
            // One that passed on to the other's head and then comes off there is still the same net.
            if (f?.shed != null)
            {
                var from = (int)f.shed.from;
                var n = WornBy(from);
                if (!f.shed.on && Math.Abs(n.t - t) > 0.5)
                {
                    var o = 1 - from >= 0 && 1 - from < worn.Count ? worn[1 - from] : null;
                    var onThem = false;
                    for (var i = 0; f.netted != null && i < f.netted.Count; i++) onThem |= f.netted[i].si == 1 - f.shed.from;
                    if (o != null && Math.Abs(o.t - t) < 0.5 && !onThem) n = o;
                }
                Shed(n, f.shed, t);
                n.root.visible = true;
                if (n.t != t) n.Draw();
                n.t = t;
            }
            foreach (var r in racers) if (r != null) r.visible = false;
            if (f == null) return;
            Fly(0, new Drawn { pos = f.pos, yaw = f.yaw, roll = f.roll, tilt = f.tilt, dead = f.dead, off = f.off }, f.phase, flown);
            for (var i = 0; f.wing != null && i < f.wing.Count; i++)
            {
                var w = f.wing[i];
                Fly(i + 1, new Drawn { pos = w.pos, yaw = w.yaw, roll = w.roll, tilt = w.tilt, dead = w.dead, off = w.off }, f.phase, flown);
            }
        }
    }
}
