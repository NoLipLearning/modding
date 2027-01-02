// client/src/render/messView.ts
using System;
using System.Collections.Generic;
using System.Globalization;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.Style;

namespace PaidLeave.Views
{
    using Js = PaidLeave.Town.Js;
    using Level = PaidLeave.Sim.Level;
    using Box = PaidLeave.Sim.Box;
    using Mesh = PaidLeave.Three.Mesh;

    /// Every hydrant and fruit stand in town, and what is left of the ones somebody drove into: a hydrant goes up
    /// on its own water and comes down again, the water runs over the road, and a stand comes apart with all its
    /// fruit off down the street. Where each thing flies is worked out from how long ago it was, so it is the same
    /// for both co-op players and in the video; only the water is just for show.
    public sealed class MessView
    {
        const double G = 9.8;
        /// Litres a second out of a broken main while it is filling the road, and once it has.
        const double POURS_FILLING = 46, POURS_FULL = 26;
        /// Further off than this there is only the hydrant to see, not the water (m).
        const double WATER_FAR = 75;
        /// And further off than this not even that: a hydrant is a few pixels (m).
        const double HYDRANT_FAR = 80;
        const int MAX_FRUIT = 200;

        static double Rnd(double i, double salt)
        {
            var s = V8.Sin(i * 127.1 + salt * 311.7) * 43758.5453;
            return s - Math.Floor(s);
        }

        /// Something thrown at `v` from height `y0`: where it is after `t`, bouncing low, then rolling to a stop.
        static (double x, double y, double z, double land, double still) Tumble(double vx, double vy, double vz, double y0, double r, double t, double grip)
        {
            var land = (vy + Math.Sqrt(vy * vy + 2 * G * Math.Max(0, y0 - r))) / G;
            if (t < land) return (vx * t, y0 + vy * t - (G / 2) * t * t, vz * t, land, 0);
            var u = t - land;
            var k = land + (0.75 * (1 - Math.Exp(-grip * u))) / grip;
            // One small hop, then along the ground.
            var hop = u < 0.36 ? Math.Sin((u / 0.36) * Math.PI) * 0.16 : 0;
            return (vx * k, r + hop, vz * k, land, 1 - Math.Exp(-grip * u));
        }

        /// What a stand sells: how big, how many, and in which colours.
        sealed class Goods
        {
            public double r, tall;
            public int n;
            public int[] colors;
        }
        static readonly Goods[] GOODS =
        {
            new Goods { r = 0.085, tall = 1, n = 84, colors = new[] { 0xf08a24, 0xd23a2c, 0x86c440, 0xf2d230 } },
            new Goods { r = 0.17, tall = 0.82, n = 30, colors = new[] { 0xe8781e, 0xf09030, 0xd96a18 } },
        };

        struct Piece
        {
            public Object3D obj;
            public double x, y, z, flatX, flatY, flatZ, low;
        }

        sealed class Stand
        {
            public Kerbside it;
            public int goods, from;
            public Group group;
            public List<Piece> pieces;
        }

        /// The stand itself, in pieces, with its long side along x and its front at +z.
        static (Group group, List<Piece> pieces) BuildStand(int n)
        {
            var group = new Group();
            var pieces = new List<Piece>();
            var wood = Toon(0x9a6a3c);
            var dark = Toon(0x6e4526);
            var cloth = new[] { Toon(n != 0 ? 0x2f7a4a : 0xc9402f), Toon(0xf4efe0) };
            void Add(double x, double y, double z, double low, double fx, double fy, double fz, Action<Batch> make)
            {
                var obj = new Group();
                var b = new Batch();
                make(b);
                b.Flush(obj, true);
                obj.position.Set(x, y, z);
                group.Add(obj);
                pieces.Add(new Piece { obj = obj, x = x, y = y, z = z, flatX = fx, flatY = fy, flatZ = fz, low = low });
            }
            double hx = MessRules.STAND_HALF.x, hz = MessRules.STAND_HALF.z;
            // The table, tipped toward the road so you can see what there is.
            Add(0, 0.78, 0, 0.06, Math.PI, 0.7, 0, b =>
            {
                b.Box(wood, hx * 2, 0.06, hz * 2, 0, 0, 0);
                b.Box(dark, hx * 2 + 0.04, 0.16, 0.05, 0, 0.04, hz);
                b.Box(dark, hx * 2 + 0.04, 0.2, 0.05, 0, 0.06, -hz);
                foreach (var s in new[] { -1, 1 }) b.Box(dark, 0.05, 0.18, hz * 2, s * hx, 0.05, 0);
                foreach (var s in new[] { -0.32, 0.32 }) b.Box(dark, 0.04, 0.14, hz * 2 - 0.06, s, 0.06, 0);
            });
            // Four posts, each its own way.
            for (var i = 0; i < 2; i++)
                for (var j = 0; j < 2; j++)
                {
                    int sx = i == 0 ? -1 : 1, sz = j == 0 ? -1 : 1;
                    Add(sx * (hx - 0.03), 1.02, sz * (hz - 0.03), 0.05, Math.PI / 2, i * 1.3 + j * 0.8, 0,
                        b => b.Box(dark, 0.07, 2.04, 0.07, 0, 0, 0));
                }
            // The awning.
            Add(0, 2.06, 0.08, 0.1, 0.12, -0.5, 0.1, b =>
            {
                for (var i = 0; i < 6; i++)
                {
                    var w = (hx * 2 + 0.3) / 6;
                    var x = (i - 2.5) * w;
                    b.Add(cloth[i % 2], new BoxGeometry(w, 0.05, 1.25), x, 0, 0, new AddOptions { rx = 0.16 });
                    b.Box(cloth[i % 2], w, 0.17, 0.04, x, -0.17, 0.62);
                }
            });
            // Its sign: nobody minds the stand, there is a box for the money.
            var sign = ToonUnique(new ToonOpts { map = SignKit.SignTexture("PAY THE BOX", 0xf4efe0, 3.2), raw = true });
            Add(0, 0.5, hz + 0.05, 0.03, -Math.PI / 2, 0, 0.4, b =>
            {
                b.Box(dark, 1.24, 0.42, 0.03, 0, 0, 0);
                b.Add(sign, new PlaneGeometry(1.16, 0.36), 0, 0, 0.02);
            });
            Add(hx - 0.2, 1.0, hz - 0.12, 0.08, 0, 1.1, Math.PI / 2, b =>
            {
                b.Box(Toon(0x3d4f66), 0.2, 0.16, 0.15, 0, 0, 0);
                b.Box(Toon(0x15181d), 0.1, 0.012, 0.02, 0, 0.082, 0);
            });
            // Spare crates underneath.
            foreach (var s in new[] { -0.5, 0.45 })
                Add(s, 0.17, -0.02, 0.17, 0, s * 3, Math.PI / 2, b =>
                {
                    b.Box(wood, 0.62, 0.05, 0.44, 0, -0.14, 0);
                    foreach (var k in new[] { -1, 1 })
                    {
                        b.Box(wood, 0.62, 0.3, 0.03, 0, 0, k * 0.21);
                        b.Box(wood, 0.03, 0.3, 0.44, k * 0.3, 0, 0);
                    }
                });
            return (group, pieces);
        }

        readonly Group root = new Group();
        List<Kerbside> all = new List<Kerbside>();
        Level level;
        readonly List<InstancedMesh> hydrants = new List<InstancedMesh>();
        readonly List<int> hydrantKind = new List<int>();
        InstancedMesh stub;
        readonly List<Stand> stands = new List<Stand>();
        readonly InstancedMesh fruit;
        // The water of the nearest one, which is the only one anybody looks at.
        readonly WaterGrid grid = new WaterGrid(60, 0.32, 0.0002);
        readonly IWaterSheet surface;
        readonly IDrops drops;
        /// The thick of it, at the bottom, is one solid lump of water.
        readonly Mesh core;
        bool laid;
        double laidX, laidZ, midX, midZ;
        readonly List<Box> solid = new List<Box>();
        double last = -1;
        long seed = 11;
        double owed;
        string shown;
        // What the last picture's stands and hydrants were laid out from.
        readonly List<double> moved = new List<double>();
        readonly List<double> now = new List<double>();
        bool movedKnown;

        readonly Matrix4 m4 = new Matrix4();
        readonly Quaternion q = new Quaternion();
        readonly Euler e = new Euler();
        readonly Vector3 at = new Vector3();
        readonly Vector3 size = new Vector3(1, 1, 1);
        readonly Vector3 one = new Vector3(1, 1, 1);
        readonly Vector3 up = new Vector3(0, 1, 0);
        readonly Vector3 at2 = new Vector3();

        /// `airFx`: the water drawn by somebody else (`elsewhere`).
        public MessView(Object3D scene, IAirFx airFx = null)
        {
            root.name = "mess";
            scene.Add(root);
            fruit = new InstancedMesh(new IcosahedronGeometry(1, 1), ToonUnique(new ToonOpts { color = 0xffffff, raw = true, smooth = true }), MAX_FRUIT);
            fruit.castShadow = true;
            fruit.receiveShadow = true;
            fruit.frustumCulled = false;
            fruit.count = 0;
            root.Add(fruit);
            surface = airFx?.Water(grid, 0.022, new Color(Liquid.LIQUID.water.pool)) ?? new WaterSurface(grid);
            drops = airFx?.Drops(640, Landed) ?? new WaterDrops(640, Landed);
            core = new Mesh(new CylinderGeometry(0.2, 0.085, 1, 10, 5).Translate(0, 0.5, 0), 
                ToonUnique(new ToonOpts { color = new Color(0xcfeaf5), raw = true, smooth = true, transparent = true, opacity = 0.3, depthWrite = false })) { castShadow = false };
            core.visible = false;
            root.Add(surface.Mesh);
            root.Add(drops.Mesh);
            root.Add(core);
        }

        double Rand()
        {
            seed = (seed * 16807) % 2147483647;
            return seed / 2147483647.0;
        }

        void Landed(double x, double y, double z, double r)
        {
            grid.Add(x, z, 0.08, 0.2);
            if (r > 0.035 && y < 0.2 && Rand() < 0.4) drops.Burst(x, 0.05, z, 2, 1.6, 0.024);
        }

        void GoodsOf(FrameMess d, Stand s)
        {
            var g = GOODS[s.goods];
            double sin = Math.Sin(s.it.yaw), cos = Math.Cos(s.it.yaw);
            var across = g.r > 0.1 ? 10 : 21;
            for (var i = 0; i < g.n; i++)
            {
                var row = i / across % (g.r > 0.1 ? 3 : 4);
                var lx = ((i % across) + 0.5) * ((MessRules.STAND_HALF.x * 2 - 0.12) / across) - MessRules.STAND_HALF.x + 0.06;
                var lz = (row - (g.r > 0.1 ? 1 : 1.5)) * (g.r > 0.1 ? 0.27 : 0.19) + (Rnd(i, 1) - 0.5) * 0.03;
                var y0 = 0.82 + g.r * g.tall + (row % 2 != 0 ? 0.03 : 0);
                var x0 = s.it.x + lx * cos + lz * sin;
                var z0 = s.it.z - lx * sin + lz * cos;
                if (d == null)
                {
                    at.Set(x0, y0 + Terrain.GroundY(x0, z0), z0);
                    q.SetFromEuler(e.Set(Rnd(i, 2) * 6, Rnd(i, 3) * 6, 0));
                    size.Set(g.r, g.r * g.tall, g.r);
                }
                else
                {
                    // With the car, and out over the road.
                    var k = 0.35 + Rnd(i, 4) * 0.95;
                    var outward = 0.9 + Rnd(i, 5) * 3.4;
                    var vx = d.vx * k + sin * outward + (Rnd(i, 6) - 0.5) * 2.2;
                    var vy = 1 + Rnd(i, 7) * 3.6;
                    var vz = d.vz * k + cos * outward + (Rnd(i, 8) - 0.5) * 2.2;
                    var p = Tumble(vx, vy, vz, y0, g.r * g.tall, d.age, 0.9 + Rnd(i, 9) * 0.8);
                    // Some don't survive the landing: those stay where they came down.
                    var flat = p.still > 0 && Rnd(i, 10) < 0.16;
                    if (flat) (p.x, p.z) = (vx * p.land, vz * p.land);
                    at.Set(x0 + p.x, p.y, z0 + p.z);
                    if (flat) at.y = g.r * 0.24;
                    at.y += Terrain.GroundY(at.x, at.z);
                    var speed = Js.Hypot(vx, vz);
                    if (speed == 0 || double.IsNaN(speed)) speed = 1;
                    // Rolls the way it goes, as far round as it has gone.
                    q.SetFromAxisAngle(at2.Set(vz / speed, 0, -vx / speed), flat ? 0 : Js.Hypot(p.x, p.z) / g.r);
                    size.Set(g.r, g.r * g.tall, g.r);
                    if (flat) size.Set(g.r * 1.7, g.r * 0.24, g.r * 1.5);
                }
                fruit.SetMatrixAt(s.from + i, m4.Compose(at, q, size));
            }
        }

        void PlaceStand(Stand s, FrameMess d)
        {
            var group = s.group;
            group.position.Set(s.it.x, Terrain.GroundY(s.it.x, s.it.z), s.it.z);
            group.rotation.y = s.it.yaw;
            group.changed++;
            double sin = Math.Sin(s.it.yaw), cos = Math.Cos(s.it.yaw);
            for (var i = 0; i < s.pieces.Count; i++)
            {
                var p = s.pieces[i];
                if (d == null)
                {
                    p.obj.position.Set(p.x, p.y, p.z);
                    p.obj.rotation.Set(0, 0, 0);
                    continue;
                }
                var k = 0.25 + Rnd(i, 21) * 0.5;
                double wx = d.vx * k + (Rnd(i, 22) - 0.5) * 1.6, wz = d.vz * k + (Rnd(i, 23) - 0.5) * 1.6;
                // Into the stand's own frame.
                double vx = wx * cos - wz * sin, vy = 1.2 + Rnd(i, 24) * 2.2, vz = wx * sin + wz * cos;
                var t = Tumble(vx, vy, vz, p.y, p.low, d.age, 4);
                p.obj.position.Set(p.x + t.x, t.y, p.z + t.z);
                var over = Math.Min(1, d.age / (t.land + 0.1));
                var spin = (1 - over) * 4;
                p.obj.rotation.Set(p.flatX * over + spin * (over != 0 ? 0.4 : 0) * over, p.flatY * over, p.flatZ * over);
            }
        }

        static FrameMess At(List<FrameMess> mess, double x, double z)
        {
            if (mess != null)
                foreach (var d in mess) if (d.x == x && d.z == z) return d;
            return null;
        }

        int red, yellow;

        void PlaceHydrants(List<FrameMess> mess, Vector3 eye = null)
        {
            var n = 0;
            (red, yellow) = (0, 0);
            foreach (var it in all)
            {
                if (it.kind != "hydrant") continue;
                var d = At(mess, it.x, it.z);
                at.Set(it.x, Terrain.GroundY(it.x, it.z), it.z);
                q.SetFromAxisAngle(up, it.yaw);
                stub.SetMatrixAt(n, m4.Compose(at, q, d != null ? one : size.SetScalar(0)));
                if (d != null)
                {
                    // Up on its own water, over twice, and down on the pavement beyond.
                    var t = Tumble(d.vx * 0.16, 8.2, d.vz * 0.16, 0.1, 0.2, d.age, 1.6);
                    var over = Math.Min(1, d.age / t.land);
                    at.Set(it.x + t.x, t.y - 0.02 + Terrain.GroundY(it.x + t.x, it.z + t.z), it.z + t.z);
                    q.SetFromEuler(e.Set(over * Math.PI * 4.5, it.yaw + over * 2.2, 0, "YXZ"));
                    // It lies on its side: its middle is not at its foot.
                    at.AddScaledVector(at2.Set(0, 1, 0).ApplyQuaternion(q), -0.4 * over);
                }
                var kind = Rnd(it.x, it.z) < 0.6 ? 0 : 1;
                n++;
                if (eye != null && Js.Hypot(it.x - eye.x, it.z - eye.z) > HYDRANT_FAR) continue;
                m4.Compose(at, q, one);
                for (var h = 0; h < hydrants.Count; h++)
                    if (hydrantKind[h] == kind) hydrants[h].SetMatrixAt(kind == 0 ? red : yellow, m4);
                if (kind == 0) red++;
                else yellow++;
            }
            // Only as many of each colour as there are: one squashed to nothing still costs all its corners.
            for (var h = 0; h < hydrants.Count; h++)
            {
                hydrants[h].count = hydrantKind[h] == 0 ? red : yellow;
                hydrants[h].instanceMatrix.needsUpdate = true;
            }
            stub.instanceMatrix.needsUpdate = true;
        }

        void Remove(InstancedMesh h)
        {
            root.Remove(h);
            h.geometry.Dispose();
            h.Dispose();
        }

        void Clear()
        {
            foreach (var h in hydrants) Remove(h);
            if (stub != null) Remove(stub);
            hydrants.Clear();
            hydrantKind.Clear();
            stub = null;
            foreach (var s in stands)
            {
                root.Remove(s.group);
                s.group.Traverse(o => (o as Mesh)?.geometry.Dispose());
            }
            stands.Clear();
            fruit.count = 0;
        }

        static double Dips(double x, double z, double midX, double midZ) =>
            0.0035 * Js.Hypot(x - midX, z - midZ) + 0.004 * (Math.Sin(x * 1.1 + z * 0.4) + Math.Sin(z * 1.4 - x * 0.5));
        /// The middle of the road is lowest here, and nowhere is dead flat.
        double Floor(double x, double z) => Dips(x, z, midX, midZ);
        bool Walled(double x, double z)
        {
            foreach (var b in solid)
                if (Math.Abs(x - b.center.x) < b.half.x && Math.Abs(z - b.center.z) < b.half.z) return true;
            return false;
        }
        void Lay() => grid.Place(midX, midZ, Floor, Walled);

        /// The water of this one, `dt` seconds on.
        void Spout(FrameMess d, double dt, Vector3 eye)
        {
            var mess = MessRules.MESS;
            double sin = Math.Sin(d.yaw), cos = Math.Cos(d.yaw);
            if (!laid || d.x != laidX || d.z != laidZ)
            {
                (laid, laidX, laidZ) = (true, d.x, d.z);
                (midX, midZ) = (d.x + sin * mess.@out, d.z + cos * mess.@out);
                solid.Clear();
                if (level?.colliders != null)
                    foreach (var b in level.colliders)
                        if (b.center.y - b.half.y < 0.2 && b.center.y + b.half.y > 0.3 && b.half.x + b.half.z > 0.8) solid.Add(b);
                Lay();
                drops.Clear();
                // Come upon it later: it has been running all this time.
                if (d.age > 1.5 && d.age < mess.spouts)
                    for (var i = 0; i < 700; i++)
                    {
                        var a = i * 2.4;
                        var r = Math.Sqrt(i / 700.0) * mess.wide * Math.Min(1, Math.Sqrt(d.age / mess.spreads));
                        grid.Add(midX + Math.Cos(a) * r, midZ + Math.Sin(a) * r, 1.4, 0.3);
                    }
                surface.Draw();
            }
            // They find the valve in the end: it sinks away.
            var on = Math.Min(1, Math.Max(0, (mess.spouts - d.age) / 2.5)) * Math.Min(1, d.age / 0.15);
            core.visible = on > 0.02;
            if (core.visible)
            {
                core.position.Set(d.x, 0.08 + Terrain.GroundY(d.x, d.z), d.z);
                var w = 1 + Math.Sin(d.age * 23) * 0.09 + Math.Sin(d.age * 37) * 0.06;
                core.scale.Set(w, on * (1.9 + Math.Sin(d.age * 17) * 0.14), 2 - w);
                core.rotation.Set(0, d.age * 5, 0);
            }
            if (dt > 0 && on > 0.02)
            {
                grid.Add(d.x + sin * 1.4, d.z + cos * 1.4, (d.age < mess.spreads + 2 ? POURS_FILLING : POURS_FULL) * dt * on, 0.7);
                owed += 330 * dt * on;
                for (; owed >= 1; owed--)
                {
                    var a = Rand() * Math.PI * 2;
                    var v = 0.25 + Rand() * 1.25;
                    var px = d.x + Math.Cos(a) * 0.1;
                    var py = 0.5 + Rand() * 1.1;
                    var vy = (6.3 + Rand() * 1.6) * (0.4 + on * 0.6);
                    var r = 0.024 + Rand() * 0.042;
                    // It leans out over the road, the way it was hit.
                    drops.Throw(px, py, d.z + Math.Sin(a) * 0.1, Math.Cos(a) * v + sin * 0.7, vy, Math.Sin(a) * v + cos * 0.7, r);
                }
            }
            drops.Update(dt, eye);
            if (grid.Update(dt)) surface.Draw();
        }

        public void SetLevel(Level next)
        {
            if (ReferenceEquals(next, level)) return;
            level = next;
            var list = MessRules.Kerbsides(next);
            // A call in the same street has the same ones: nothing to build again.
            var text = new System.Text.StringBuilder();
            foreach (var k in list)
                text.Append(k.kind).Append(' ').Append(k.x.ToString("R", CultureInfo.InvariantCulture)).Append(' ')
                    .Append(k.z.ToString("R", CultureInfo.InvariantCulture)).Append(' ')
                    .Append(k.yaw.ToString("R", CultureInfo.InvariantCulture)).Append(';');
            var key = text.ToString();
            if (key == shown) return;
            shown = key;
            Clear();
            all = list;
            laid = false;
            var n = 0;
            foreach (var k in list) if (k.kind == "hydrant") n++;
            if (n > 0)
            {
                var colors = new[] { 0xc42a22, 0xd0a42a };
                for (var kind = 0; kind < colors.Length; kind++)
                {
                    var b = new Batch();
                    StreetKit.AddHydrant(b, new BatchFrame { x = 0, y = 0, z = 0, ry = 0 }, colors[kind]);
                    var g = new Group();
                    b.Flush(g, true);
                    foreach (var child in g.children)
                    {
                        var m = (Mesh)child;
                        var i = new InstancedMesh(m.geometry, m.material, n);
                        i.castShadow = true;
                        i.receiveShadow = true;
                        i.frustumCulled = false;
                        i.userData["kind"] = kind;
                        hydrants.Add(i);
                        hydrantKind.Add(kind);
                    }
                }
                foreach (var h in hydrants) root.Add(h);
                stub = new InstancedMesh(new CylinderGeometry(0.17, 0.2, 0.12, 10), Toon(0x55585f), n);
                stub.frustumCulled = false;
                root.Add(stub);
            }
            var tint = new Color();
            var from = 0;
            var index = -1;
            foreach (var it in list)
            {
                if (it.kind != "stand") continue;
                index++;
                var goods = index % GOODS.Length;
                var many = GOODS[goods].n;
                var paints = GOODS[goods].colors;
                if (from + many > MAX_FRUIT) continue;
                var (group, pieces) = BuildStand(goods);
                group.still = true;
                root.Add(group);
                for (var f = 0; f < many; f++)
                {
                    tint.SetHex(goods != 0 ? paints[(int)Math.Floor(Rnd(f, 30) * paints.Length)] : paints[(int)Math.Floor((f % 21) / 5.26)]);
                    fruit.SetColorAt(from + f, tint);
                }
                stands.Add(new Stand { it = it, goods = goods, from = from, group = group, pieces = pieces });
                from += many;
            }
            fruit.count = from;
            if (fruit.instanceColor != null) fruit.instanceColor.needsUpdate = true;
            foreach (var s in stands)
            {
                PlaceStand(s, null);
                GoodsOf(null, s);
            }
            fruit.instanceMatrix.needsUpdate = true;
            if (n > 0) PlaceHydrants(null);
            movedKnown = false;
        }

        static bool Same(List<double> a, List<double> b)
        {
            if (a.Count != b.Count) return false;
            for (var i = 0; i < a.Count; i++) if (!a[i].Equals(b[i])) return false;
            return true;
        }

        /// `t`: the frame's clock. `eye`: where it is seen from.
        public void Apply(List<FrameMess> mess, double t, Vector3 eye)
        {
            var dt = last < 0 || t < last || t - last > 0.5 ? 0 : t - last;
            if (t < last - 0.05) laid = false;
            last = t;
            // Nothing has moved since the last picture: everything lies where it is.
            now.Clear();
            now.Add(Math.Floor(eye.x / 8 + 0.5));
            now.Add(Math.Floor(eye.z / 8 + 0.5));
            if (mess != null)
                foreach (var d in mess)
                {
                    now.Add(d.x);
                    now.Add(d.z);
                    now.Add(Math.Min(9, d.age));
                }
            if (!movedKnown || !Same(now, moved))
            {
                movedKnown = true;
                moved.Clear();
                moved.AddRange(now);
                if (stub != null) PlaceHydrants(mess, eye);
                foreach (var s in stands)
                {
                    var d = At(mess, s.it.x, s.it.z);
                    PlaceStand(s, d);
                    GoodsOf(d, s);
                }
                fruit.instanceMatrix.needsUpdate = true;
            }
            FrameMess best = null;
            var least = WATER_FAR;
            if (mess != null)
                foreach (var d in mess)
                {
                    var far = Js.Hypot(d.x - eye.x, d.z - eye.z);
                    if (d.kind != "hydrant" || far > least || d.age > MessRules.MESS.spouts + 60) continue;
                    (best, least) = (d, far);
                }
            if (best != null) Spout(best, dt, eye);
            else
            {
                core.visible = false;
                if (laid)
                {
                    laid = false;
                    grid.Place(0, 0);
                    surface.Draw();
                    drops.Clear();
                }
                drops.Update(dt, eye);
            }
        }

        /// Checks: how many stands and fruit there are to see, and whether water is running.
        public (int stands, int fruit, bool spouting) Shown() => (stands.Count, fruit.count, core.visible);
    }
}
