using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.Style;

namespace PaidLeave.Views
{
    using Js = PaidLeave.Town.Js;

    /// A line of fire running along the ground: the same fat balls of flame as every other fire, low and close
    /// together, and the black line they leave behind.
    public sealed class FireTrail
    {
        const int MAX_BITS = 220;
        const int EACH = 5;
        const int MAX_BURNT = 520;

        static double Rnd(double i, double k)
        {
            var v = V8.Sin(i * 91.7 + k * 233.1) * 43758.5453;
            return v - Math.Floor(v);
        }

        readonly IRunningFire cs;
        readonly InstancedMesh body, burnt;
        readonly Matrix4 mat4 = new Matrix4();
        readonly Vector3 at = new Vector3(), s = new Vector3();
        readonly Quaternion q = new Quaternion();
        readonly Euler e = new Euler();
        readonly Color tint = new Color();
        readonly HashSet<(double, double)> seen = new HashSet<(double, double)>();
        int laid;

        /// `running`: draws the flames in place of the lumps here; the black line stays here.
        public FireTrail(Object3D scene, IRunningFire running = null)
        {
            cs = running;
            if (cs != null) scene.Add(cs.Mesh);
            body = new InstancedMesh(Flamess.Lump(), new MeshBasicMaterial { color = 0xffffff, toneMapped = false }, MAX_BITS * EACH);
            body.name = "fireTrail";
            var white = new float[MAX_BITS * EACH * 3];
            Array.Fill(white, 1f);
            body.instanceColor = new BufferAttribute(white, 3);
            burnt = new InstancedMesh(
                new CircleGeometry(1, 9).RotateX(-Math.PI / 2),
                Toon(0x17120f, new ToonOpts { transparent = true, opacity = 0.8, depthWrite = false }),
                MAX_BURNT);
            burnt.name = "fireTrailBurnt";
            foreach (var m in new[] { body, burnt })
            {
                m.frustumCulled = false;
                m.count = 0;
                m.visible = false;
                scene.Add(m);
            }
        }

        public void Clear()
        {
            seen.Clear();
            laid = burnt.count = 0;
            burnt.visible = false;
        }

        /// `line`: x, z and how high it burns, over and over.
        public void Draw(List<double> line, double t, List<Cut> cuts)
        {
            var bits = Math.Min(MAX_BITS, (line?.Count ?? 0) / 3);
            body.visible = bits > 0 && cs == null;
            body.count = cs != null ? 0 : bits * EACH;
            cs?.Start(t, cuts);
            if (line == null || bits == 0) return;
            for (var b = 0; b < bits; b++)
            {
                double x = line[b * 3], z = line[b * 3 + 1], h = line[b * 3 + 2];
                var floor = Terrain.GroundY(x, z);
                if (seen.Add((x, z)))
                {
                    var r = 0.3 + 0.16 * Rnd(x * 7 + z, 3);
                    // Lifted a hair each, so they don't flicker through one another.
                    burnt.SetMatrixAt(
                        laid % MAX_BURNT,
                        mat4.Compose(at.Set(x, floor + 0.022 + (laid % 7) * 0.0004, z), Terrain.LayOnHill(q.Identity(), x, z), s.Set(r, 1, r)));
                    burnt.instanceMatrix.needsUpdate = true;
                    burnt.count = Math.Min(MAX_BURNT, ++laid);
                    burnt.visible = true;
                }
                if (cs != null)
                {
                    cs.Bit(x, floor, z, h);
                    continue;
                }
                for (var n = 0; n < EACH; n++)
                {
                    // Its own number for each place, so a flame stays itself while others go out beside it.
                    var i = Js.Round(x * 41 + z * 97) * EACH + n;
                    var k = (((t * (0.9 + Rnd(i, 1) * 0.6) + Rnd(i, 2)) % 1) + 1) % 1;
                    at.Set(
                        x + (Rnd(i, 3) - 0.5) * 0.5 + Math.Sin(t * 3 + i) * 0.07 * k,
                        0.06 + k * h * 0.95,
                        z + (Rnd(i, 4) - 0.5) * 0.5 + Math.Cos(t * 2.6 + i) * 0.07 * k);
                    var wet = 1 - Math.Min(1, WaterCuts.WetAt(cuts, at.x, at.y, at.z).k * 1.8);
                    var r = Math.Max(1e-4, h * (0.46 + 0.3 * Rnd(i, 5)) * Math.Min(1, 0.45 + k * 3) * Math.Pow(1 - k, 0.7) * wet);
                    at.y += floor;
                    e.Set(0, i, Math.Sin(t * 2 + i) * 0.25 * k);
                    mat4.Compose(at, q.SetFromEuler(e), s.Set(r, r * (1.05 + 1.1 * k), r));
                    body.SetMatrixAt(b * EACH + n, mat4);
                    var f = Math.Min(Flamess.HOT.Count - 1.001, (0.3 + k * 1.5) * 3.3);
                    tint.Copy(Flamess.HOT[(int)Math.Floor(f)]).Lerp(Flamess.HOT[(int)Math.Floor(f) + 1], Js.Round((f % 1) * 2) / 2);
                    body.SetColorAt(b * EACH + n, tint);
                }
            }
            body.instanceMatrix.needsUpdate = true;
            body.instanceColor.needsUpdate = true;
        }
    }
}
