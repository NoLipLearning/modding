using System;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Style = PaidLeave.Town.Style;
    using Terrain = PaidLeave.Town.Terrain;

    /// Metal on metal: a runaway backing into a patrol car. A flash of sparks, headlight glass, bits of grille and bumper bouncing off
    /// down the road, a puff of dust, and the patrol car's radiator steaming from then on. Worked out from how long ago it was.
    public sealed class RamFx
    {
        const int SPARKS = 26, BITS = 14, GLASS = 20, DUST = 14, STEAM = 12;
        const double G = 9.8;

        static double Rnd(int i, int salt)
        {
            var s = V8.Sin(i * 91.7 + salt * 217.3) * 43758.5453;
            return s - Math.Floor(s);
        }

        readonly Group root = new Group { name = "ramFx", visible = false };
        readonly IHaze haze;
        readonly Vector3 from = new Vector3(), at = new Vector3();
        readonly Mesh[] sparks = new Mesh[SPARKS], bits = new Mesh[BITS], glass = new Mesh[GLASS], dust = new Mesh[DUST], steam = new Mesh[STEAM];

        /// `haze`: who draws the dust and the steam (null: the see-through lumps here).
        public RamFx(Object3D scene, IHaze haze = null)
        {
            this.haze = haze;
            scene.Add(root);
            if (haze != null) root.Add(haze.Mesh);
            var box = new BoxGeometry(1, 1, 1);
            var ball = new IcosahedronGeometry(1, 1);
            var spark = new MeshBasicMaterial { color = new Color(0xffd27a) };
            for (var i = 0; i < SPARKS; i++) sparks[i] = Make(box, spark);
            var paints = new[] { Style.Toon(0x15181d), Style.Toon(0xc7ccd3), Style.Toon(0x33373d) };
            for (var i = 0; i < BITS; i++) bits[i] = Make(box, paints[i % paints.Length]);
            var clear = new MeshBasicMaterial { color = new Color(0xe6f4f8), transparent = true, opacity = 0.85 };
            var red = new MeshBasicMaterial { color = new Color(0xc92a22) };
            for (var i = 0; i < GLASS; i++) glass[i] = Make(box, i % 3 != 0 ? clear : red);
            for (var i = 0; i < DUST; i++) dust[i] = Make(ball, Cloud(0xb9ae9c));
            for (var i = 0; i < STEAM; i++) steam[i] = Make(ball, Cloud(0xf4f6f7));
            foreach (var m in dust) m.renderOrder = 3;
            foreach (var m in steam) m.renderOrder = 3;
        }

        static Material Cloud(int color) => new MeshBasicMaterial { color = new Color(color), transparent = true, opacity = 0, depthWrite = false };

        Mesh Make(BufferGeometry geo, Material mat)
        {
            var m = new Mesh(geo, mat);
            root.Add(m);
            return m;
        }

        /// A thing thrown at `t = 0` that bounces once and lies where it lands.
        static void Thrown(Mesh m, int i, double age, double up, double @out, double rest)
        {
            var a = Rnd(i, 1) * Math.PI * 2;
            var v = @out * (0.35 + Rnd(i, 2));
            var vy = up * (0.5 + Rnd(i, 3) * 0.7);
            var air = (vy + Math.Sqrt(vy * vy + 2 * G * 0.6)) / G;
            var hop = vy * 0.3 * 2 / G;
            var t = Math.Min(age, air + hop);
            var y = t < air ? 0.6 + vy * t - G / 2 * t * t : vy * 0.3 * (t - air) - G / 2 * Math.Pow(t - air, 2);
            var go = t < air ? v * t : v * air + v * 0.35 * (t - air);
            m.position.Set(Math.Cos(a) * go, Math.Max(rest, y + rest), Math.Sin(a) * go);
            var k = t / (air + hop);
            m.rotation.Set(k < 1 ? k * 9 * (Rnd(i, 4) - 0.5) : 0, Rnd(i, 5) * 6 + k * 5, k < 1 ? k * 7 : 0);
        }

        void Lump(Mesh m, double k, double x, double y, double z, double r, int color, double turn, double age)
        {
            m.visible = false;
            var big = m.scale.x * r * Math.Min(1, (1 - k) * 3.2) * Math.Min(1, k * 14);
            haze.Put(from.Set(x, y, z), at.Copy(m.position).Add(root.position), big, color, false, turn, age);
        }

        /// Draws it that long after. `car`: the patrol car that was hit, for the steam.
        public void Apply(FrameRam hit, FrameCars car = null)
        {
            var age = hit?.age ?? -1;
            haze?.Start();
            root.visible = hit != null && age >= 0;
            if (hit == null || age < 0) return;
            var y0 = Terrain.GroundY(hit.x, hit.z);
            root.position.Set(hit.x, y0, hit.z);
            for (var i = 0; i < SPARKS; i++)
            {
                var m = sparks[i];
                var life = 0.25 + Rnd(i, 6) * 0.35;
                m.visible = age < life;
                Thrown(m, i, age, 4.5, 6, 0.02);
                var k = 1 - age / life;
                m.scale.Set(0.02, 0.02, 0.05 + 0.2 * k);
            }
            for (var i = 0; i < BITS; i++)
            {
                var m = bits[i];
                m.scale.Set(0.08 + Rnd(i, 7) * 0.26, 0.03 + Rnd(i, 8) * 0.05, 0.05 + Rnd(i, 9) * 0.12);
                Thrown(m, i + 40, age, 3.6, 3.4, 0.03);
            }
            for (var i = 0; i < GLASS; i++)
            {
                var m = glass[i];
                m.scale.Set(0.035 + Rnd(i, 7) * 0.05, 0.012, 0.03 + Rnd(i, 8) * 0.05);
                Thrown(m, i + 80, age, 2.4, 2.6, 0.012);
            }
            for (var i = 0; i < DUST; i++)
            {
                var m = dust[i];
                var k = Math.Min(1, age / (0.8 + Rnd(i, 12) * 0.6));
                var a = (double)i / DUST * Math.PI * 2 + Rnd(i, 13);
                var far = 0.3 + Rnd(i, 14) * 0.5 + k * 1.3;
                m.visible = k < 1;
                m.scale.SetScalar(0.1 + Rnd(i, 15) * 0.12 + k * 0.28);
                m.position.Set(Math.Cos(a) * far, 0.12 + k * (0.2 + Rnd(i, 16) * 0.4), Math.Sin(a) * far);
                m.material.opacity = 0.4 * (1 - k);
                if (haze != null && k < 1) Lump(m, k, hit.x, y0 + 0.4, hit.z, 1, 0xb9ae9c, i * 2.4, age);
            }
            // Out from under the bonnet, wherever the car has got to.
            for (var i = 0; i < STEAM; i++)
            {
                var m = steam[i];
                m.visible = car != null && age > 0.25;
                if (car == null) continue;
                var k = (age * 0.55 + (double)i / STEAM) % 1;
                var f = 1.75 - k * 0.5;
                var x = car.pos.x + Math.Sin(car.yaw) * f + (Rnd(i, 10) - 0.5) * 0.7;
                var z = car.pos.z + Math.Cos(car.yaw) * f + (Rnd(i, 11) - 0.5) * 0.7;
                m.position.Set(x - hit.x, 0.92 + k * 1.3 + Terrain.GroundY(x, z) - y0, z - hit.z);
                m.scale.SetScalar(0.06 + k * 0.26);
                m.material.opacity = 0.42 * (1 - k) * Math.Min(1, k * 8);
                if (haze != null) Lump(m, k, x, 1 + Terrain.GroundY(x, z), z, age > 0.25 ? 0.9 : 0, 0xf4f6f7, i * 1.9, age);
            }
        }
    }
}
