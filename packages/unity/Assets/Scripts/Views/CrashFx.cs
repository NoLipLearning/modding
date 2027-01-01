using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Style = PaidLeave.Town.Style;
    using Side = PaidLeave.Three.Side;

    /// What a car leaves when it goes into a building: rubble and glass round its nose, a burst of dust, steam from the bonnet, a
    /// hubcap rolling off, and a column of smoke. Everything is a function of the crash's age. No lights are added.
    public sealed class CrashFx
    {
        /// Smashed fronts a scene can show at once.
        const int MAX = 2, RUBBLE = 16, GLASS = 22, DUST = 8, STEAM = 5, SMOKE = 7;

        /// The same "random" number for the same slot every time.
        static double Rnd(int i, int salt)
        {
            var s = V8.Sin(i * 127.1 + salt * 311.7) * 43758.5453;
            return s - Math.Floor(s);
        }
        static double Ease(double k) => 1 - (1 - k) * (1 - k);

        sealed class Slot
        {
            public Group g;
            public Mesh hubcap;
            public Mesh[] rubble, glass, dust, steam, smoke;
        }

        readonly Slot[] slots = new Slot[MAX];
        readonly IHaze haze;
        readonly Vector3 from = new Vector3(), at = new Vector3();

        /// `haze`: who draws the clouds (null: the see-through lumps here).
        public CrashFx(Object3D scene, IHaze haze = null)
        {
            this.haze = haze;
            var root = new Group { name = "crashFx" };
            scene.Add(root);
            if (haze != null) root.Add(haze.Mesh);
            var chunk = new BoxGeometry(1, 1, 1);
            var shard = new BufferGeometry();
            shard.SetAttribute("position", new Float32BufferAttribute(new[] { 0, 0, 0.12, 0.1, 0, -0.06, -0.09, 0, -0.05 }, 3));
            shard.ComputeVertexNormals();
            var puff = new IcosahedronGeometry(1, 0);
            var cap = new CylinderGeometry(0.19, 0.19, 0.03, 10);
            var brick = new[] { Style.Toon(0x8a5a44), Style.Toon(0x9b9488), Style.Toon(0x5c5750) };
            var glassMat = new MeshBasicMaterial { color = new Color(0xcfe9f2), transparent = true, opacity = 0.75, side = Side.Double };
            var steel = Style.Toon(0xb9bec6);
            for (var n = 0; n < MAX; n++)
            {
                var g = new Group { visible = false };
                root.Add(g);
                var rubble = new Mesh[RUBBLE];
                for (var i = 0; i < RUBBLE; i++)
                {
                    var m = new Mesh(chunk, brick[i % brick.Length]);
                    m.scale.Set(0.18 + Rnd(i, 1) * 0.42, 0.12 + Rnd(i, 2) * 0.3, 0.16 + Rnd(i, 3) * 0.4);
                    m.rotation.Set(Rnd(i, 4) * 0.6, Rnd(i, 5) * 6.28, Rnd(i, 6) * 0.6);
                    g.Add(m);
                    rubble[i] = m;
                }
                var glass = new Mesh[GLASS];
                for (var i = 0; i < GLASS; i++)
                {
                    var m = new Mesh(shard, glassMat);
                    m.rotation.y = Rnd(i, 7) * 6.28;
                    m.scale.SetScalar(0.7 + Rnd(i, 8) * 1.6);
                    g.Add(m);
                    glass[i] = m;
                }
                var dust = Clouds(g, puff, DUST, 0xb9a78c);
                var steam = Clouds(g, puff, STEAM, 0xf2f4f5);
                var smoke = Clouds(g, puff, SMOKE, 0x2a2a2c);
                var hubcap = new Mesh(cap, steel);
                g.Add(hubcap);
                slots[n] = new Slot { g = g, rubble = rubble, glass = glass, dust = dust, steam = steam, smoke = smoke, hubcap = hubcap };
            }
        }

        static Mesh[] Clouds(Group g, BufferGeometry puff, int n, int color)
        {
            var all = new Mesh[n];
            for (var i = 0; i < n; i++)
            {
                var m = new Mesh(puff, new MeshBasicMaterial { color = new Color(color), transparent = true, opacity = 0, depthWrite = false }) { renderOrder = 3 };
                g.Add(m);
                all[i] = m;
            }
            return all;
        }

        /// A cloud `m` as it was worked out, `k` of its life gone: the haze has no half see-through ones, so they shrink away instead.
        void Lump(Object3D g, Mesh m, double k, double r, int color, double turn, double age)
        {
            m.visible = false;
            var big = m.scale.x * r * Math.Min(1, (1 - k) * 3.2) * Math.Min(1, k * 14);
            // It all comes out from in front of the wall.
            haze.Put(g.LocalToWorld(from.Set(0, 1, -1.1)), g.LocalToWorld(at.Copy(m.position)), big, color, false, turn, age);
        }

        /// Draws the smashed fronts in this frame.
        public void Apply(IReadOnlyList<FrameCrashes> crashes)
        {
            haze?.Start();
            for (var n = 0; n < MAX; n++)
            {
                var s = slots[n];
                var c = crashes != null && n < crashes.Count ? crashes[n] : null;
                s.g.visible = c != null;
                if (c == null) continue;
                // Local +z is the way the car was going (into the wall); the wall is at z = 0.
                s.g.position.Set(c.x, 0, c.z);
                s.g.rotation.y = c.yaw;
                var age = Math.Max(0, c.age);
                if (haze != null) s.g.UpdateMatrixWorld();
                var @out = Ease(Math.Min(1, age / 0.45));
                for (var i = 0; i < s.rubble.Length; i++)
                {
                    var m = s.rubble[i];
                    // Thrown back out of the hole and to both sides, thickest by the nose.
                    var x = (Rnd(i, 9) - 0.5) * 4.6;
                    var z = 0.5 - Rnd(i, 10) * 3.4;
                    var hop = Math.Sin(Math.Min(1, age / 0.45) * Math.PI) * (0.4 + Rnd(i, 11) * 0.9);
                    m.position.Set(x * @out, m.scale.y / 2 + hop, 0.4 + (z - 0.4) * @out);
                }
                for (var i = 0; i < s.glass.Length; i++)
                {
                    var x = (Rnd(i, 12) - 0.5) * 6;
                    var z = 0.2 - Rnd(i, 13) * 5;
                    s.glass[i].position.Set(x * @out, 0.02, z * @out);
                }
                for (var i = 0; i < s.dust.Length; i++)
                {
                    var m = s.dust[i];
                    var k = Math.Min(1, age / (2.6 + Rnd(i, 14) * 1.6));
                    var r = 0.5 + Ease(k) * (2 + Rnd(i, 15) * 1.8);
                    m.scale.SetScalar(r);
                    m.position.Set((Rnd(i, 16) - 0.5) * 3.4, 0.6 + Ease(k) * (1 + Rnd(i, 17) * 1.6), -0.6 - Rnd(i, 18) * 1.6);
                    m.material.opacity = 0.6 * (1 - k);
                    m.visible = k < 1;
                    if (haze != null && k < 1) Lump(s.g, m, k, 0.42, 0xb9a78c, i * 2.4, age);
                }
                for (var i = 0; i < s.steam.Length; i++)
                {
                    var m = s.steam[i];
                    var k = ((age * 0.42 + (double)i / STEAM) % 1 + 1) % 1;
                    m.scale.SetScalar(0.25 + k * 0.9);
                    m.position.Set((Rnd(i, 19) - 0.5) * 0.5 + k * 0.4, 1 + k * 2.8, -1.1);
                    m.material.opacity = age < 0.4 ? 0 : 0.5 * (1 - k);
                    if (haze != null) Lump(s.g, m, k, age < 0.4 ? 0 : 0.6, 0xf2f4f5, i * 1.9, age);
                }
                for (var i = 0; i < s.smoke.Length; i++)
                {
                    var m = s.smoke[i];
                    var k = ((age * 0.14 + (double)i / SMOKE) % 1 + 1) % 1;
                    m.scale.SetScalar(0.8 + k * 3);
                    m.position.Set(k * 2.2 + (Rnd(i, 20) - 0.5) * 0.6, 1.6 + k * 15, -0.4 + (Rnd(i, 21) - 0.5) * 0.6);
                    // It builds over the first few seconds, then keeps going until the shift ends.
                    m.material.opacity = Math.Min(1, Math.Max(0, (age - 1.2) / 3)) * 0.55 * (1 - k) * Math.Min(1, k * 6);
                    if (haze != null) Lump(s.g, m, k, 0.62 * Math.Min(1, Math.Max(0, (age - 1.2) / 3)), 0x2a2a2c, i * 1.7, age);
                }
                // The hubcap: off down the road on its edge, wobbling, then flat on its side.
                var roll = 7 * (1 - Math.Exp(-age * 0.9));
                var flat = Math.Min(1, Math.Max(0, (age - 3.2) / 0.5));
                s.hubcap.position.Set(-1.3 - roll * 0.45, 0.19 * (1 - flat) + 0.015, -2 - roll);
                s.hubcap.rotation.Set(0, 0.4, Math.PI / 2 * (1 - flat) + Math.Sin(age * 9) * 0.08 * (1 - flat));
            }
        }

        /// Smashed fronts showing (tests).
        public int Shown()
        {
            var n = 0;
            foreach (var s in slots) if (s.g.visible) n++;
            return n;
        }
    }
}
