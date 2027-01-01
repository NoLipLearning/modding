using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.WaterCuts;

namespace PaidLeave.Town
{
    public static partial class Flamess
    {
        /// The one flame everything in the game burns with (Eric picked it from three, Dec 23): fat balls of fire
        /// that roll up out of each seat, redden and pinch out, made of the same stuff as the smoke, with sparks
        /// and a glow on the ground. A function of the time alone (no state), three draw calls, no lights.
        internal static double Rnd(double i, double k)
        {
            double v = V8.Sin(i * 91.7 + k * 233.1) * 43758.5453;
            return v - Math.Floor(v);
        }
        internal static double Cycle(double v) => ((v % 1) + 1) % 1;
        internal static Material glowMat = null;
        internal static Material sparkMat = null;
        internal static readonly Matrix4 mat4 = new Matrix4();
        internal static readonly Vector3 at = new Vector3();
        internal static readonly Quaternion q = new Quaternion();
        internal static readonly Euler e = new Euler();
        internal static readonly Vector3 s = new Vector3();
        internal static readonly Color tint = new Color();
        internal static readonly Vector3 LEAST = new Vector3(1e-4, 1e-4, 1e-4);
        public static readonly List<Color> HOT = new List<double> { 0xfff3b0, 0xffc933, 0xff8a12, 0xf0480a, 0xa81c06 }.Map(c => new Color(c));
        /// A ball of fire: lumpy, and drawn up to a lick at the top.
        public static BufferGeometry Lump()
        {
            var g = new IcosahedronGeometry(0.5, 2);
            var p = g.attributes["position"];
            for (var i = 0; i < p.count; i++)
            {
                var (x, y, z) = (p.GetX(i), p.GetY(i), p.GetZ(i));
                double k = 1 + 0.16 * Math.Sin(x * 11 + z * 5) * Math.Cos(y * 9 + x * 4);
                double up = Math.Max(0, y) * 2;
                p.SetXYZ(i, x * k * (1 - 0.45 * up) + 0.1 * up * up, y * k * (1 + 0.75 * up), z * k * (1 - 0.45 * up));
            }
            return g;
        }
        /// Fat balls of fire rolling up out of each seat, leaning in together, reddening and pinching out.
        internal static FlameBody Blobs(List<Seat> seats)
        {
            double EACH = 8;
            double count = seats.Count * EACH;
            var mesh = new InstancedMesh(Lump(), new MeshBasicMaterial { color = 0xffffff, toneMapped = false }, count);
            mesh.instanceColor = new BufferAttribute(Js.Blank<double>(count * 3).Filled(1), 3);
            return new FlameBody { mesh = mesh, draw = (t, size, cuts, space) =>
                {
                    var (o, sc) = (space.position, space.scale);
                    for (var i = 0; i < count; i++)
                    {
                        var p = seats[i % seats.Count];
                        double k = Cycle(t * (0.75 + Rnd(i, 1) * 0.5) + Rnd(i, 2));
                        double h = p.h * size;
                        double pull = 1 - 0.65 * k;
                        double r = h * (0.36 + 0.3 * Rnd(i, 5)) * Math.Min(1, 0.45 + k * 3.2) * Math.Pow((1 - k), 0.75);
                        at.Set(p.x * pull + Math.Sin(t * 3.1 + i) * 0.1 * k, p.y + 0.1 * h + k * h * 1.75, p.z * pull + Math.Cos(t * 2.7 + i * 1.7) * 0.1 * k);
                        if (cuts.Count != 0)
                        {
                            // Water through it: what is in the way goes out, and the rest is thrown to either side.
                            var wet = WetAt(cuts, o.x + at.x * sc.x, o.y + at.y * sc.y, o.z + at.z * sc.z, 1.35);
                            if (wet.k > 0)
                            {
                                r *= Math.Max(0, 1 - wet.k * 2.2);
                                at.x += (wet.x * wet.k * 0.55) / sc.x;
                                at.z += (wet.z * wet.k * 0.55) / sc.z;
                                at.y *= 1 - 0.5 * wet.k;
                            }
                        }
                        e.Set(0, i, Math.Sin(t * 2 + i) * 0.25 * k);
                        mesh.SetMatrixAt(i, mat4.Compose(at, q.SetFromEuler(e), s.Set(r, r * (1.05 + 1.1 * k), r).Max(LEAST)));
                        double f = Math.Min(HOT.Count - 1.001, (0.2 + k * 1.25 + Js.Hypot(p.x, p.z) * 0.22) * 3.4);
                        tint.Copy(HOT[(int)Math.Floor(f)]).Lerp(HOT[(int)(Math.Floor(f) + 1)], Js.Round((f % 1) * 2) / 2);
                        mesh.SetColorAt(i, tint);
                    }
                    mesh.instanceMatrix.needsUpdate = true;
                    mesh.instanceColor.needsUpdate = true;
                } };
        }
        /// Brightest in the middle, gone at the edge.
        static Texture GlowFade()
        {
            const int n = 64;
            var px = new byte[n * n * 4];
            for (var i = 0; i < n * n; i++)
            {
                var k = Math.Max(0, 1 - 2 * Js.Hypot((i % n + 0.5) / n - 0.5, (i / n + 0.5) / n - 0.5));
                px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = (byte)Math.Round(255 * k * k);
                px[i * 4 + 3] = 255;
            }
            return new DataTexture(px, n, n) { minFilter = Three.Filter.Linear, magFilter = Three.Filter.Linear, needsUpdate = true };
        }
        /// The flames of one fire on these seats.
        public static Fire Flames(string name, List<Seat> seats)
        {
            var group = new Group();
            group.name = name;
            var cs = Loose.fire?.Invoke(name, seats);
            var body = cs ?? Blobs(seats);
            body.mesh.frustumCulled = false;
            double SPARKS = 18;
            sparkMat ??= new MeshBasicMaterial { color = 0xffb52e, toneMapped = false };
            var sparks = new InstancedMesh(new TetrahedronGeometry(0.035), sparkMat, cs != null ? 0 : SPARKS);
            sparks.frustumCulled = false;
            glowMat ??= new MeshBasicMaterial { name = "fireGlow", color = new Color(1, 0.16, 0.012), map = GlowFade(), transparent = true, opacity = 0.7,
                blending = Blending.Additive, depthWrite = false, toneMapped = false, fog = false };
            var glow = new Mesh(new PlaneGeometry(1, 1).RotateX(-Math.PI / 2), glowMat);
            glow.position.y = 0.02;
            group.Add(glow, body.mesh, sparks);
            double reach = Js.Max(seats.Map(p => Js.Hypot(p.x, p.z)));
            void Draw(double t, double size, List<Cut> cuts = null, Object3D space = null)
            {
                cuts ??= new List<Cut>();
                space ??= group;
                group.visible = size > 0.01;
                if (!group.visible)
                    return;
                body.draw(t, size, cuts, space);
                glow.scale.SetScalar(reach * 5 * Math.Min(1.3, size) * (0.94 + 0.06 * Math.Sin(t * 13) * Math.Sin(t * 7.3)));
                if (cs != null)
                    return;
                for (var i = 0; i < SPARKS; i++)
                {
                    double k = Cycle(t * (0.35 + Rnd(i, 7) * 0.4) + Rnd(i, 8));
                    double a = Rnd(i, 9) * 6.3 + k * 2;
                    double d = reach * (0.2 + 0.7 * Rnd(i, 10)) + k * 0.3;
                    at.Set(Math.Cos(a) * d, 0.3 + k * (1.6 + Rnd(i, 11) * 1.6) * Math.Min(1.3, size), Math.Sin(a) * d);
                    e.Set(t * 5 + i, t * 7, i);
                    s.SetScalar(Math.Max(1e-4, (1 - k) * Math.Min(1, size) * Math.Min(1, k * 10)));
                    sparks.SetMatrixAt(i, mat4.Compose(at, q.SetFromEuler(e), s));
                }
                sparks.instanceMatrix.needsUpdate = true;
            }
            Draw(0, 1);
            return new Fire { group = group, draw = Draw };
        }
    }

    public sealed class FlameBody
    {
        public Object3D mesh;
        public Action<double, double, List<Cut>, Object3D> draw;
    }

    public sealed class Fire
    {
        public Group group;
        /// `cuts`: water going through it, in the space `space` stands in.
        public Action<double, double, List<Cut>, Object3D> draw;
    }
}
