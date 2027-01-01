using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// The drones over the data center: racers, bombers, the big one and what they drop, with streaks behind the
    /// quick ones, a red light on the one that is about to dive, blasts, scrap, smoke from whatever has been hit, and
    /// the water when the tanks are opened. Drawn from the frames alone, so the replay shows the same thing.
    public sealed class SwarmView
    {
        const int MAX = 40;
        const int BITS = 160;
        const int DROPS = 420;
        const double AIM = 3, DIVE = 4, FALL = 6;
        readonly Vector3 UP = new Vector3(0, 1, 0);
        readonly Vector3 AHEAD = new Vector3(0, 0, 1);

        /// `arms` rotors on a carbon frame, nose to -z. One draw.
        static BufferGeometry Body(int kind)
        {
            var k = new PartKit();
            double INK = 0x262626, RED = 0xc4342c, STEEL = 0x8a8a8a;
            if (kind == 3)
            {
                // A parcel, with tape round it.
                k.Box(0xb98a55, (0.62, 0.5, 0.62), (0, 0, 0));
                k.Box(0xe8dcc0, (0.64, 0.52, 0.12), (0, 0, 0));
                k.Box(RED, (0.2, 0.2, 0.2), (0, 0.32, 0));
            }
            else
            {
                var (s, arms) = kind == 2 ? (3.1, 8) : kind == 1 ? (1.9, 6) : (1.15, 4);
                k.Box(INK, (s * 0.42, s * 0.2, s * 0.8), (0, 0, 0));
                k.Box(kind == 1 ? 0xd9a62e : RED, (s * 0.3, s * 0.14, s * 0.5), (0, s * 0.15, s * 0.05));
                k.Box(STEEL, (s * 0.2, s * 0.16, s * 0.14), (0, -s * 0.02, -s * 0.45));
                for (var i = 0; i < arms; i++)
                {
                    var a = (i + 0.5) / arms * Math.PI * 2;
                    double x = Math.Cos(a) * s * 0.72, z = Math.Sin(a) * s * 0.72;
                    k.Box(INK, (s * 0.74, s * 0.07, s * 0.1), (x / 2, 0, z / 2), (0, -a, 0));
                    k.Tube(STEEL, (s * 0.07, s * 0.08, s * 0.16), (x, s * 0.06, z), (0, 0, 0), 8);
                }
                if (kind != 0)
                    for (var x = -1; x <= 1; x += 2) k.Box(STEEL, (s * 0.05, s * 0.4, s * 0.6), (x * s * 0.26, -s * 0.26, 0));
                if (kind == 1) k.Box(0xb98a55, (0.6, 0.42, 0.6), (0, -0.42, 0));
                if (kind == 2) foreach (var z in new[] { -0.6, 0.6 }) k.Box(0xb98a55, (0.8, 0.6, 0.8), (0, -0.85, z));
            }
            return ((Mesh)k.Bake("drone").children[0]).geometry;
        }

        /// The blur of its props.
        static BufferGeometry Rotors(int kind)
        {
            var (s, arms) = kind == 2 ? (3.1, 8) : kind == 1 ? (1.9, 6) : (1.15, 4);
            var k = new PartKit();
            for (var i = 0; i < arms; i++)
            {
                var a = (i + 0.5) / arms * Math.PI * 2;
                k.Tube(0xffffff, (s * 0.3, s * 0.3, 0.012), (Math.Cos(a) * s * 0.72, s * 0.17, Math.Sin(a) * s * 0.72), (0, 0, 0), 14);
            }
            return ((Mesh)k.Bake("rotors").children[0]).geometry;
        }

        sealed class Ball
        {
            public readonly Vector3 p = new Vector3(), v = new Vector3();
            public double r, age, life;
            public bool hot;
        }
        sealed class Bit
        {
            public readonly Vector3 p = new Vector3(), v = new Vector3();
            public double r, age, spin, floor;
        }
        sealed class Bank { public double yaw, roll; }

        readonly Group root = new Group();
        readonly InstancedMesh[] bodies, blurs, all;
        readonly InstancedMesh lamp, streak, fire, heart, bit, drop;
        readonly IPuffs smoke;
        const int BALLS = 110;
        /// The blasts and the scrap in the air: the first `balls` and `bits` of these.
        readonly Ball[] ballList = new Ball[BALLS];
        readonly Bit[] bitList = new Bit[BITS];
        int balls, bits;
        readonly Dictionary<double, Bank> banks = new Dictionary<double, Bank>();
        readonly List<IncidentSwarmTargets> tanks = new List<IncidentSwarmTargets>();
        double last = -1;
        double wisp;
        readonly Matrix4 m4 = new Matrix4();
        readonly Quaternion q = new Quaternion(), q2 = new Quaternion();
        readonly Vector3 p = new Vector3(), v = new Vector3(), s = new Vector3();
        readonly Euler eu = new Euler(0, 0, 0, "YXZ");
        readonly Random random = new Random();

        /// `puffs`: makes the smoke in place of `SmokePuffs`; null for those.
        public SwarmView(Object3D scene, Func<int, IPuffs> puffs = null)
        {
            root.name = "swarm";
            scene.Add(root);
            Material Glass(double color, double opacity) =>
                new MeshBasicMaterial { color = new Color(color), transparent = true, opacity = opacity, depthWrite = false };
            Material Glow(double color, double k) =>
                Style.ToonUnique(new ToonOpts { color = 0x111111, raw = true, emissive = color, emissiveIntensity = k });
            bodies = new[] { Many(Body(0), PartKits.BakedPaint(), MAX, true), Many(Body(1), PartKits.BakedPaint(), MAX, true), Many(Body(2), PartKits.BakedPaint(), MAX, true), Many(Body(3), PartKits.BakedPaint(), MAX, true) };
            blurs = new[] { Many(Rotors(0), Glass(0xd4d8dc, 0.3), MAX), Many(Rotors(1), Glass(0xd4d8dc, 0.3), MAX), Many(Rotors(2), Glass(0xd4d8dc, 0.3), MAX) };
            lamp = Many(new SphereGeometry(1, 8, 6), Glow(0xff2a1a, 2.4), MAX);
            streak = Many(new CylinderGeometry(0.015, 0.075, 1, 5, 1, true).RotateX(-Math.PI / 2), Glass(0xffffff, 0.26), MAX);
            fire = Many(new IcosahedronGeometry(1, 1), Glow(0xffa028, 1.7), 90);
            heart = Many(new IcosahedronGeometry(1, 1), Glow(0xfff0a0, 2.2), 30);
            bit = Many(new BoxGeometry(1, 0.25, 0.5), Style.ToonUnique(new ToonOpts { color = 0x2c2c2c, raw = true }), BITS);
            drop = Many(new BoxGeometry(0.035, 0.035, 0.5), Glass(0xbfe4f5, 0.72), DROPS);
            smoke = puffs?.Invoke(260) ?? new SmokePuffs(260);
            root.Add(smoke.Mesh);
            all = new[] { bodies[0], bodies[1], bodies[2], bodies[3], blurs[0], blurs[1], blurs[2], lamp, streak, fire, heart, bit, drop };
            for (var i = 0; i < BALLS; i++) ballList[i] = new Ball();
            for (var i = 0; i < BITS; i++) bitList[i] = new Bit();
        }

        InstancedMesh Many(BufferGeometry geo, Material mat, int n, bool shadow = false)
        {
            var m = new InstancedMesh(geo, mat, n);
            m.frustumCulled = false;
            m.castShadow = shadow;
            m.count = 0;
            root.Add(m);
            return m;
        }

        void Put(InstancedMesh m) => m.SetMatrixAt(m.count++, m4.Compose(p, q, s));
        double Some() => random.NextDouble() * 2 - 1;

        void Blast(Vec3 at, double size, double dark)
        {
            for (var i = 0; i < 6 && balls < BALLS; i++)
            {
                var b = ballList[balls++];
                var x = at.x + Some() * size * 0.4;
                var y = at.y + Some() * size * 0.3;
                var z = at.z + Some() * size * 0.4;
                b.p.Set(x, y, z);
                var vx = Some() * size * 2.4;
                var vy = 1.2 + random.NextDouble() * size * 1.6;
                var vz = Some() * size * 2.4;
                b.v.Set(vx, vy, vz);
                b.r = size * (0.45 + random.NextDouble() * 0.5);
                b.age = -i * 0.02;
                b.life = 0.34 + random.NextDouble() * 0.24;
                b.hot = i < 2;
            }
            for (var i = 0; i < 7; i++)
                smoke.Add(
                    at.x + Some() * size * 0.5,
                    at.y + 0.2 + random.NextDouble() * size * 0.5,
                    at.z + Some() * size * 0.5,
                    up: 1 + random.NextDouble() * 2,
                    vx: Some() * size * 1.5,
                    vz: Some() * size * 1.5,
                    r: size * 0.2,
                    grow: size * (0.7 + random.NextDouble() * 0.6),
                    life: 1.4 + random.NextDouble() * 1.6,
                    color: i % 3 != 0 ? dark : 0x9a9a9a);
        }

        void Scrap(Vec3 at, int n, double push, XZ dir = null)
        {
            for (var i = 0; i < n && bits < BITS; i++)
            {
                var b = bitList[bits++];
                b.p.Set(at.x, at.y, at.z);
                var vx = Some() * push + (dir?.x ?? 0) * push;
                var vy = random.NextDouble() * push;
                var vz = Some() * push + (dir?.z ?? 0) * push;
                b.v.Set(vx, vy, vz);
                b.r = 0.1 + random.NextDouble() * 0.22;
                b.age = 0;
                b.spin = Some() * 14;
                b.floor = at.y > -1 ? 0.04 : -12.95;
            }
        }

        public void Event(SimEvent e)
        {
            if (e.type == "swarmHit") Scrap(e.p, e.dead == true ? 9 : 3, e.dead == true ? 6 : 3, e.dir as XZ);
            if (e.type == "swarmHit" && e.dead == true) Blast(e.p, 0.7, 0x4a4a4a);
            if (e.type != "swarmBoom") return;
            var kind = e.kind is IConvertible c ? c.ToDouble(null) : double.NaN;
            var big = kind == 2 ? 4 : kind == 1 ? 2.4 : 1.7;
            var at = e.at as Vec3;
            if (e.what == "scrap")
            {
                Blast(at, big * 0.5, 0x6a6a6a);
                Scrap(at, 10, 4);
            }
            else
            {
                Blast(at, e.what == "air" ? big * 1.1 : big * 1.35, 0x3a3a3a);
                Scrap(at, 14, 8);
            }
            // A tank gives back some of what it took.
            if (e.what == "tank")
                for (var i = 0; i < 9; i++)
                {
                    var up = 2 + random.NextDouble() * 3;
                    var vx = Some() * 5;
                    var vz = Some() * 5;
                    smoke.Add(at.x, at.y, at.z, up: up, vx: vx, vz: vz, r: 0.3, grow: 1.3, life: 1.6, color: 0xd8f0fa);
                }
        }

        static double Hash(int i, int n)
        {
            var w = Math.Sin(i * 12.9 + n * 78.2) * 43758.5;
            return w - Math.Floor(w);
        }

        public void Apply(SwarmFrame f, IReadOnlyList<IncidentSwarmTargets> targets, double t, Vector3 eye)
        {
            var dt = t - last;
            last = t;
            if (f == null || dt < 0 || dt > 1)
            {
                // Another call, or the replay has jumped.
                balls = 0;
                bits = 0;
                smoke.Clear();
                banks.Clear();
            }
            root.visible = f != null;
            if (f == null) return;
            var step = dt < 0 || dt > 1 ? 0 : dt;
            foreach (var m in all) m.count = 0;
            for (var i = 0; i < f.list.Count; i += (int)SwarmRules.SWARM_STRIDE)
            {
                var id = f.list[i + 0];
                var kind = (int)f.list[i + 1];
                var x = f.list[i + 2];
                var y = f.list[i + 3];
                var z = f.list[i + 4];
                var vx = f.list[i + 5];
                var vy = f.list[i + 6];
                var vz = f.list[i + 7];
                var st = f.list[i + 8];
                if (bodies[kind].count >= MAX) continue;
                if (!banks.TryGetValue(id, out var b)) b = new Bank { yaw = Math.Atan2(-vx, -vz), roll = 0 };
                var flat = Math.Sqrt(vx * vx + vz * vz);
                var speed = Math.Sqrt(flat * flat + vy * vy);
                if (flat > 1)
                {
                    var to = Math.Atan2(-vx, -vz);
                    var d = Math.Atan2(Math.Sin(to - b.yaw), Math.Cos(to - b.yaw));
                    var turn = d * Math.Min(1, step * 9);
                    b.yaw += turn;
                    b.roll += (Math.Max(-1.1, Math.Min(1.1, d * 1.6)) - b.roll) * Math.Min(1, step * 8);
                }
                banks[id] = b;
                var nose = -Math.Min(0.75, flat / 32);
                if (st == DIVE) nose = Math.Atan2(vy, flat);
                p.Set(x, y, z);
                if (st == FALL) eu.Set(t * 5 + id, t * 13 + id, Math.Sin(t * 4 + id));
                else if (kind == 3) eu.Set(t * 1.7 + id, t * 2.3, 0);
                else eu.Set(nose, b.yaw, b.roll);
                q.SetFromEuler(eu);
                s.Set(1, 1, 1);
                Put(bodies[kind]);
                if (kind == 3) continue;
                if (st != FALL) Put(blurs[kind]);
                // The light: a dot on the tail, and a big blinking one when it has picked something.
                var about = st == AIM || st == DIVE;
                var r = kind == 0 ? 0.09 : kind == 1 ? 0.14 : 0.24;
                p.Set(0, r, kind == 0 ? 0.36 : kind == 1 ? 0.7 : 1.4).ApplyQuaternion(q);
                p.Set(x + p.x, y + p.y, z + p.z);
                s.SetScalar(about && Math.Sin(t * 34) > -0.2 ? r * 3 : r);
                if (st != FALL) Put(lamp);
                else if (step != 0 && random.NextDouble() < step * 26)
                    smoke.Add(x, y, z, up: 0.6, r: 0.16, grow: 0.7 + kind * 0.4, life: 1.3, color: 0x484848);
                if (kind == 0 && speed > 12 && st != FALL)
                {
                    v.Set(-vx, -vy, -vz).DivideScalar(speed);
                    var length = speed * 0.13;
                    p.Set(x + v.x * (length / 2 + 0.3), y + v.y * (length / 2 + 0.3), z + v.z * (length / 2 + 0.3));
                    q2.Copy(q);
                    q.SetFromUnitVectors(AHEAD, v);
                    s.Set(1, 1, length);
                    Put(streak);
                    q.Copy(q2);
                }
            }
            if (banks.Count > 200) banks.Clear();
            q.Identity();
            var kept = 0;
            for (var i = 0; i < balls; i++)
            {
                var b = ballList[i];
                if (!((b.age += step) < b.life)) continue;
                ballList[i] = ballList[kept];
                ballList[kept++] = b;
            }
            balls = kept;
            for (var i = 0; i < balls; i++)
            {
                var b = ballList[i];
                if (b.age < 0) continue;
                b.p.AddScaledVector(b.v, step);
                b.v.MultiplyScalar(Math.Exp(-4 * step));
                var k = b.age / b.life;
                s.SetScalar(b.r * Math.Min(1, k * 7) * (1 - k * k));
                p.Copy(b.p);
                var to = b.hot ? heart : fire;
                if (to.count < (b.hot ? 30 : 90)) Put(to);
            }
            kept = 0;
            for (var i = 0; i < bits; i++)
            {
                var b = bitList[i];
                if (!((b.age += step) < 5)) continue;
                bitList[i] = bitList[kept];
                bitList[kept++] = b;
            }
            bits = kept;
            for (var i = 0; i < bits; i++)
            {
                var b = bitList[i];
                b.v.y -= 14 * step;
                b.p.AddScaledVector(b.v, step);
                if (b.p.y < b.floor)
                {
                    b.p.y = b.floor;
                    b.v.Set(b.v.x * 0.5, Math.Abs(b.v.y) * 0.3, b.v.z * 0.5);
                    b.spin *= 0.5;
                }
                p.Copy(b.p);
                q.SetFromAxisAngle(UP, b.spin * b.age + b.r * 40);
                s.SetScalar(b.r * Math.Min(1, 5 - b.age));
                Put(bit);
            }
            // Anything that has been hit keeps smoking; the diesels do once they run.
            wisp += step;
            if (wisp > 0.16)
            {
                wisp = 0;
                for (var i = 0; i < targets.Count; i++)
                {
                    var g = targets[i];
                    var hits = i < f.hits.Count ? f.hits[i] : 0;
                    if (hits != 0 && g.kind != "tank" && random.NextDouble() < 0.25 + hits * 0.2)
                    {
                        var sx = g.at.x + Some() * 1.6;
                        var sz = g.at.z + Some();
                        smoke.Add(sx, g.at.y, sz, up: 1.4, r: 0.24, grow: 1 + Math.Min(1.4, hits * 0.35), life: 3, color: 0x3c3c3c);
                    }
                    if (f.gens == true && g.kind == "generator")
                        smoke.Add(g.at.x + (random.NextDouble() < 0.5 ? 0.6 : 3.4), 6.3, g.at.z, up: 2.6, r: 0.2, grow: 0.95, life: 2.2, color: 0x5a5a5a);
                }
            }
            if (f.deluge == true)
            {
                // Out of the tops of the tanks and over the whole roof.
                tanks.Clear();
                for (var i = 0; i < targets.Count; i++) if (targets[i].kind == "tank") tanks.Add(targets[i]);
                for (var i = 0; i < DROPS && tanks.Count != 0; i++)
                {
                    var at = tanks[i % tanks.Count].at;
                    var age = (t * 0.42 + Hash(i, 1)) % 1 * 2.4;
                    var a = -0.55 + Hash(i, 2) * 2.1;
                    var out_ = 6 + Hash(i, 3) * 17;
                    double ax = Math.Cos(a) * out_, ay = 11 + Hash(i, 4) * 5 - 14 * age, az = Math.Sin(a) * out_;
                    p.Set(at.x + ax * age, at.y + 2.4 + (11 + Hash(i, 4) * 5) * age - 7 * age * age, at.z + az * age);
                    if (p.y < 0) continue;
                    q.SetFromUnitVectors(AHEAD, v.Set(ax, ay, az).Normalize());
                    s.Set(1.6, 1.6, 1.8);
                    Put(drop);
                }
            }
            smoke.Update(step, eye);
            foreach (var m in all)
            {
                m.visible = m.count > 0;
                m.instanceMatrix.needsUpdate = true;
            }
        }
    }
}
