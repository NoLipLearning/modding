using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Style = PaidLeave.Town.Style;
    using ToonOpts = PaidLeave.Town.ToonOpts;

    /// Smoke and fire somebody else draws (they stop at walls and roofs). Said anew for every picture, in the world's numbers: where a
    /// lump comes from, where it is if nothing stands in its way, its size. `hot`: fire. `turn`: which way round it is.
    public interface IHaze
    {
        Object3D Mesh { get; }
        void Start();
        void Put(Vector3 from, Vector3 at, double r, int color, bool hot, double turn, double age);
    }

    /// Where things land that were thrown from a wreck.
    public interface ILandings
    {
        /// Thing `i`, `age` seconds after: puts it in `to` and says for how long it has flown.
        double Place(int i, double age, Vector3 to);
        /// When it came down for good (s).
        double Down(int i);
    }

    /// What knows the real place a wreck is in.
    public interface IWreckGround
    {
        /// How much of a straight way is free, from 0 to 1.
        double Free(Vector3 a, Vector3 b);
        /// Where things land that are thrown from round about (x, z): seven numbers each, place, speed and how high it lies.
        ILandings Flights(double x, double z, float[] thrown);
    }

    /// An ambulance blowing up: a ball of fire, its doors and scraps of it all over the road, a wheel that carries on without it, the
    /// stretcher out of the back on its own, and smoke. All of it is worked out from how long ago it was. It is there from the start
    /// with nothing in it, and it adds no lights.
    public sealed class BoomFx
    {
        /// Ambulances blown up that a scene can show at once.
        const int MAX = 2, FIRE = 16, RED = 9, HEART = 8, SMOKE = 20, SCRAP = 54;
        const double G = 9.8;
        /// When its column of smoke has thinned out (s).
        const double SMOKES_S = 75;
        static readonly int[] DARK = { 0x26241f, 0x33302b, 0x45413b };
        static readonly int[] PAINT = { 0xeeeee8, 0x2b2926, 0xc4231a, 0x858c96, 0x2f5fa8 };
        /// Its doors, both back ones and one from the cab: from where, and how fast.
        static readonly (double[] from, double[] v)[] DOORS =
        {
            (new[] { 0.5, 1.4, -3 }, new[] { 2.6, 7.4, -5.2 }),
            (new[] { -0.5, 1.4, -3 }, new[] { -2.2, 5.6, -7 }),
            (new[] { -1.1, 1.3, 1.2 }, new[] { -5.4, 8.8, 1.6 }),
        };

        /// The same "random" number for the same piece every time.
        static double Rnd(int i, int salt)
        {
            var s = V8.Sin(i * 127.1 + salt * 311.7) * 43758.5453;
            return s - Math.Floor(s);
        }
        static double Spread(int i, int salt) => Rnd(i, salt) * 2 - 1;
        static double Clamp(double k) => Math.Min(1, Math.Max(0, k));

        /// Piece of scrap `i`: from where, and how fast.
        static void ScrapThrown(int i, double[] at, double[] v)
        {
            var a = Rnd(i, 31) * Math.PI * 2;
            var go = 2.5 + Rnd(i, 32) * 8.5;
            (at[0], at[1], at[2]) = (Spread(i, 35) * 0.8, 1.2, Spread(i, 36) * 2);
            (v[0], v[1], v[2]) = (Math.Cos(a) * go, 3 + Rnd(i, 34) * 7.5, Math.Sin(a) * go);
        }

        static double Hop(double age, double from, double @long, double high)
        {
            var k = (age - from) / @long;
            return k <= 0 || k >= 1 ? 0 : 4 * high * k * (1 - k);
        }

        /// What the van itself does: up off the road, down on its rims with a bounce, and a list to one side.
        public static (double up, double nose, double lean) WreckPose(double age)
        {
            var down = Clamp(age / 0.7);
            return (Hop(age, 0, 0.7, 1.15) + Hop(age, 0.7, 0.32, 0.16) - 0.16 * down,
                -Hop(age, 0, 0.7, 0.24) + 0.03 * down,
                Hop(age, 0.05, 0.65, 0.16) + 0.06 * down);
        }

        /// Thrown at `v` from `from`: where it is by now, and what it has turned by (it stops when it lands).
        static double Thrown(Vector3 p, double[] v, double[] from, double floor, double age)
        {
            var lands = (v[1] + Math.Sqrt(v[1] * v[1] + 2 * G * Math.Max(0, from[1] - floor))) / G;
            var t = Math.Min(age, lands);
            // A little further along the road after that.
            var slid = age > lands ? 0.16 * (1 - Math.Exp(-(age - lands) * 4)) : 0;
            p.Set(
                from[0] + v[0] * (t + slid),
                Math.Max(floor, from[1] + v[1] * t - G / 2 * t * t),
                from[2] + v[2] * (t + slid));
            return t + slid;
        }

        sealed class Slot
        {
            public Group g, wheel, cot;
            public Group[] doors;
            public InstancedMesh fire, red, heart, smoke, scrap;
        }
        /// Where the bits of the wreck it was last asked about land.
        sealed class Landing { public double wreck, x, z, roll, @out; public ILandings fly; }

        readonly Slot[] slots = new Slot[MAX];
        readonly Landing[] landings = new Landing[MAX];
        readonly IHaze haze;
        readonly IWreckGround ground;
        readonly Matrix4 m4 = new Matrix4();
        readonly Vector3 p = new Vector3(), s = new Vector3(), NONE = new Vector3(), from = new Vector3(), way = new Vector3();
        readonly Quaternion q = new Quaternion();
        readonly Euler eu = new Euler();
        readonly double[] at = new double[3], speed = new double[3];

        /// `haze`: who draws fire and smoke (null: the lumps here). `ground`: who knows where things land (null: an open flat road).
        public BoomFx(Object3D scene, IHaze haze = null, IWreckGround ground = null)
        {
            this.haze = haze;
            this.ground = ground;
            var root = new Group { name = "boomFx" };
            scene.Add(root);
            if (haze != null) root.Add(haze.Mesh);
            for (var n = 0; n < MAX; n++) slots[n] = Make(root);
        }

        static Material Glow(int color, double k) => Style.ToonUnique(new ToonOpts { color = 0x111111, raw = true, emissive = color, emissiveIntensity = k });

        static InstancedMesh Many(Group g, BufferGeometry geo, Material mat, int n, bool shadow = false)
        {
            var m = new InstancedMesh(geo, mat, n) { frustumCulled = false, castShadow = shadow };
            g.Add(m);
            return m;
        }

        static void Box(Object3D parent, int color, double w, double h, double d, double x, double y, double z)
        {
            var m = new Mesh(new BoxGeometry(w, h, d), Style.ToonUnique(new ToonOpts { color = color, raw = true }));
            m.position.Set(x, y, z);
            m.castShadow = true;
            parent.Add(m);
        }

        static Slot Make(Group root)
        {
            var g = new Group { visible = false };
            root.Add(g);
            var slot = new Slot { g = g };
            slot.fire = Many(g, SmokePuffs.Cloud(), Glow(0xff5208, 1), FIRE);
            slot.red = Many(g, SmokePuffs.Cloud(), Glow(0xd92405, 0.75), RED);
            slot.heart = Many(g, SmokePuffs.Cloud(), Glow(0xffc740, 1.25), HEART);
            slot.smoke = Many(g, SmokePuffs.Cloud(), Style.ToonUnique(new ToonOpts { color = 0xffffff, raw = true, smooth = true }), SMOKE);
            var tint = new Color();
            for (var i = 0; i < SMOKE; i++) slot.smoke.SetColorAt(i, tint.Set(DARK[i % 3]));
            slot.scrap = Many(g, new BoxGeometry(1, 1, 1), Style.ToonUnique(new ToonOpts { color = 0xffffff, raw = true }), SCRAP, true);
            for (var i = 0; i < SCRAP; i++) slot.scrap.SetColorAt(i, tint.Set(PAINT[i % 5]));
            // Both back doors and one from the cab.
            slot.doors = new Group[3];
            for (var i = 0; i < 3; i++)
            {
                var d = new Group();
                var tall = i < 2 ? 1.62 : 1.3;
                Box(d, 0xe4e3dc, 0.92, 0.06, tall, 0, 0, 0);
                if (i < 2) foreach (var z in new[] { -0.5, -0.2, 0.1 }) Box(d, 0xc4231a, 0.86, 0.07, 0.12, 0, 0, z);
                Box(d, 0x25282c, 0.6, 0.075, 0.42, 0, 0, tall * 0.28);
                g.Add(d);
                slot.doors[i] = d;
            }
            var wheel = slot.wheel = new Group();
            var tyre = new Mesh(new CylinderGeometry(0.38, 0.38, 0.24, 18).RotateZ(Math.PI / 2), Style.ToonUnique(new ToonOpts { color = 0x17171a, raw = true }));
            var rim = new Mesh(new CylinderGeometry(0.2, 0.2, 0.26, 10).RotateZ(Math.PI / 2), Style.ToonUnique(new ToonOpts { color = 0xb4bac4, raw = true }));
            tyre.castShadow = true;
            wheel.Add(tyre, rim);
            g.Add(wheel);
            var cot = slot.cot = new Group();
            Box(cot, 0x2f5fa8, 0.56, 0.1, 1.86, 0, 0.72, 0);
            Box(cot, 0xeeeee8, 0.58, 0.05, 1.1, 0, 0.76, -0.2);
            Box(cot, 0xeeeee8, 0.4, 0.09, 0.26, 0, 0.8, 0.76);
            foreach (var x in new[] { -0.24, 0.24 })
            {
                Box(cot, 0xe6b422, 0.04, 0.04, 1.8, x * 1.18, 0.66, 0);
                foreach (var z in new[] { -0.66, 0.66 })
                {
                    Box(cot, 0xb4bac4, 0.035, 0.6, 0.035, x, 0.38, z);
                    Box(cot, 0x17171a, 0.05, 0.14, 0.14, x, 0.07, z);
                }
            }
            g.Add(cot);
            return slot;
        }

        void Put(InstancedMesh m, int i, bool on) => m.SetMatrixAt(i, m4.Compose(p, q, on ? s : NONE));

        void Add(float[] all, Object3D g, int i, double[] a, double[] v, double low)
        {
            from.Set(a[0], a[1], a[2]).ApplyMatrix4(g.matrixWorld);
            way.Set(v[0], v[1], v[2]).TransformDirection(g.matrixWorld).MultiplyScalar(Math.Sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]));
            var o = i * 7;
            (all[o], all[o + 1], all[o + 2]) = ((float)from.x, (float)from.y, (float)from.z);
            (all[o + 3], all[o + 4], all[o + 5], all[o + 6]) = ((float)way.x, (float)way.y, (float)way.z, (float)low);
        }

        /// How far the wheel and the stretcher get before something stands in their way.
        double Room(Object3D g, Vector3 a, Vector3 b, double wide)
        {
            double dx = b.x - a.x, dz = b.z - a.z;
            var far = Math.Sqrt(dx * dx + dz * dz);
            var x = g.LocalToWorld(a);
            var y = g.LocalToWorld(b);
            return Math.Max(0, ground.Free(x, y) * far - wide);
        }

        Landing LandingOf(int n, FrameCars c)
        {
            if (ground == null) return null;
            var wreck = c.wreck.Value;
            var had = landings[n];
            if (had != null && had.wreck == wreck && had.x == c.pos.x && had.z == c.pos.z) return had;
            var g = slots[n].g;
            g.UpdateMatrixWorld();
            var all = new float[(SCRAP + 3) * 7];
            for (var i = 0; i < SCRAP; i++)
            {
                ScrapThrown(i, at, speed);
                Add(all, g, i, at, speed, 0.03);
            }
            for (var i = 0; i < DOORS.Length; i++) Add(all, g, SCRAP + i, DOORS[i].from, DOORS[i].v, 0.04);
            return landings[n] = new Landing
            {
                wreck = wreck, x = c.pos.x, z = c.pos.z,
                fly = ground.Flights(c.pos.x, c.pos.z, all),
                roll = Room(g, new Vector3(2.5, 0.4, 4.6), new Vector3(2.5, 0.4, 14.6), 0.45),
                @out = Room(g, new Vector3(0.1, 0.5, -1.4), new Vector3(0.8, 0.5, -10.4), 1),
            };
        }

        /// Puts it where the landings say it is, in the van's own frame, and says for how long it has flown.
        static double Placed(Landing l, int i, double age, Object3D g, Vector3 to)
        {
            var t = l.fly.Place(i, age, to);
            g.WorldToLocal(to);
            return t;
        }

        /// One lump for the haze: from inside the van to `p`, both in its own frame.
        void Lump(Object3D g, double high, double r, int color, bool hot, double turn, double age) =>
            haze.Put(g.LocalToWorld(from.Set(0, high, 0)), g.LocalToWorld(way.Copy(p)), r, color, hot, turn, age);

        void Burst(Object3D g, InstancedMesh m, int count, int salt, double size, double life, int color, double age)
        {
            m.visible = haze == null && age < life + 0.3;
            if (age >= life + 0.3) return;
            for (var i = 0; i < count; i++)
            {
                // (Already big in the first picture of it: the van behind it is black from that moment.)
                var k = (age + 0.09 - Rnd(i, salt) * 0.12) / (life * (0.7 + Rnd(i, salt + 1) * 0.5));
                var @out = 1 - Math.Pow(1 - Clamp(k), 3);
                p.Set(
                    Spread(i, salt + 2) * 3.1 * @out,
                    1.3 + (0.3 + Rnd(i, salt + 3) * 3.4) * @out,
                    Spread(i, salt + 4) * 3.9 * @out);
                q.SetFromEuler(eu.Set(i, i * 2.1 + age, 0));
                s.SetScalar(size * (0.6 + Rnd(i, salt + 5) * 0.7) * Math.Min(1, k * 6) * (1 - Math.Pow(Clamp(k), 3)));
                if (haze == null) Put(m, i, k > 0 && k < 1);
                else if (k > 0 && k < 1) Lump(g, 1.3, s.x, color, true, i * 2.1, age);
            }
            m.instanceMatrix.needsUpdate = true;
        }

        /// Draws every wreck in this frame, `t` seconds into the call.
        public void Apply(IReadOnlyList<FrameCars> cars, double t)
        {
            haze?.Start();
            var next = 0;
            for (var n = 0; n < MAX; n++)
            {
                var slot = slots[n];
                FrameCars c = null;
                while (c == null && cars != null && next < cars.Count)
                {
                    if (cars[next].wreck != null) c = cars[next];
                    next++;
                }
                slot.g.visible = c != null;
                if (c == null) continue;
                var age = Math.Max(0, t - c.wreck.Value);
                // In the van's own frame: its left is +x, its nose +z.
                slot.g.position.Set(c.pos.x, c.pos.y, c.pos.z);
                slot.g.rotation.y = c.yaw;
                var land = LandingOf(n, c);
                if (haze != null || land != null) slot.g.UpdateMatrixWorld();
                Burst(slot.g, slot.fire, FIRE, 1, 2.1, 0.75, 0xff5208, age);
                Burst(slot.g, slot.red, RED, 41, 2, 0.95, 0xc72a08, age);
                Burst(slot.g, slot.heart, HEART, 11, 2.1, 0.5, 0xffc933, age);
                var smokes = age > 0.15 && age < SMOKES_S;
                slot.smoke.visible = smokes && haze == null;
                if (smokes)
                {
                    // One big mushroom of it to begin with, then a column that goes on and thins out.
                    var thin = Clamp((SMOKES_S - age) / 25);
                    for (var i = 0; i < SMOKE; i++)
                    {
                        var round = age * 0.16 - 0.03 - (i < 9 ? 0 : (i - 9) / 11.0);
                        var k = round <= 0 ? -1 : round % 1;
                        var first = i < 9 && round < 1;
                        var rise = first ? 1 - Math.Pow(1 - Clamp(k * 2.4), 2) : Clamp(k);
                        var wide = first ? 2.6 : 0.5;
                        p.Set(
                            Spread(i, 21) * wide * Math.Min(1, rise * 2) + k * 2.6,
                            (first ? 2 : 2.4) + rise * (first ? 5 + Rnd(i, 22) * 2.5 : 13),
                            Spread(i, 23) * wide * Math.Min(1, rise * 2));
                        q.SetFromEuler(eu.Set(0, i * 1.7 + age * 0.25, 0));
                        var fat = first ? 1.5 + Rnd(i, 24) : 0.7 + k * 2.1;
                        s.SetScalar(fat * thin * Math.Min(1, k * 14) * (1 - Math.Pow(Clamp(k), 4)));
                        // (After the first round the nine of the mushroom join the column, spaced out in it.)
                        var on = k > 0 && (first || i >= 9);
                        if (haze == null) Put(slot.smoke, i, on);
                        else if (on) Lump(slot.g, 2, s.x, DARK[i % 3], false, i * 1.7, age);
                    }
                    slot.smoke.instanceMatrix.needsUpdate = true;
                }
                for (var i = 0; i < SCRAP; i++)
                {
                    var size = 0.09 + Rnd(i, 33) * 0.26;
                    ScrapThrown(i, at, speed);
                    var turned = land != null ? Placed(land, i, age, slot.g, p) : Thrown(p, speed, at, 0.03, age);
                    var spin = turned * (4 + Rnd(i, 37) * 9);
                    var lying = land != null ? age >= land.fly.Down(i) : p.y <= 0.031 && age > 0.3;
                    q.SetFromEuler(eu.Set(lying ? 0 : spin, spin * 0.7 + i, lying ? 0 : spin * 0.4));
                    s.Set(size, size * 0.16, size * (0.4 + Rnd(i, 38) * 0.8));
                    Put(slot.scrap, i, true);
                }
                slot.scrap.instanceMatrix.needsUpdate = true;
                for (var i = 0; i < slot.doors.Length; i++)
                {
                    var d = slot.doors[i];
                    var turned = land != null ? Placed(land, SCRAP + i, age, slot.g, d.position) : Thrown(d.position, DOORS[i].v, DOORS[i].from, 0.04, age);
                    var lies = land != null ? age >= land.fly.Down(SCRAP + i) : d.position.y <= 0.041 && age > 0.3;
                    d.rotation.Set(lies ? 0 : turned * 7.3 + 1.5, turned * 2.2 + i, lies ? 0 : turned * 3.1);
                }
                // The wheel: up, down, and off along the road on its own until it falls over.
                var wt = Math.Max(0, age - 1.1);
                var roll = Math.Min(land?.roll ?? 9, 9 * (1 - Math.Exp(-wt * 0.55)));
                var flat = Clamp((age - 5.2) / 0.5);
                var air = Clamp(age / 1.1);
                slot.wheel.position.Set(
                    1.2 + air * 1.3,
                    0.38 * (1 - flat) + 0.12 * flat + 4 * 2.6 * air * (1 - air) + Math.Abs(Math.Sin(wt * 7)) * 0.3 * Math.Exp(-wt * 2.4),
                    1.6 + air * 3 + roll);
                var wob = Math.Sin(age * 8) * 0.12 * Clamp((age - 3) / 2) * (1 - flat);
                slot.wheel.rotation.Set((air * 3 + roll) / 0.38, 0, 0);
                slot.wheel.rotation.order = "ZXY";
                slot.wheel.rotation.z = Math.PI / 2 * flat + wob;
                // The stretcher: straight out of the back, and away down the road as if nothing had happened.
                var away = Math.Min(land?.@out ?? 7.5, 7.5 * (1 - Math.Exp(-age * 0.8)));
                var drop = Clamp(age / 0.45);
                slot.cot.position.Set(0.1 + away * 0.09, 0.56 * (1 - drop * drop) + Math.Abs(Math.Sin(age * 9)) * 0.07 * Math.Exp(-age * 1.6), -1.4 - away);
                slot.cot.rotation.y = Math.PI + away * 0.05;
            }
        }

        /// Wrecks showing (tests).
        public int Shown()
        {
            var n = 0;
            foreach (var x in slots) if (x.g.visible) n++;
            return n;
        }
    }
}
