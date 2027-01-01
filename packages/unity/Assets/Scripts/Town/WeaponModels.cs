using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

namespace PaidLeave.Town
{
    /// Collects transformed copies of shared geometries, then merges them into one mesh per material.
    public class Bag
    {
        internal JsMap<Material, List<BufferGeometry>> by = new JsMap<Material, List<BufferGeometry>>();
        internal Matrix4 m = new Matrix4();
        internal Euler e = new Euler();
        internal Quaternion q = new Quaternion();
        public Bag Add(BufferGeometry geo, Material mat, double x, double y, double z, double rx = 0, double ry = 0, double rz = 0)
        {
            var g = geo.Clone();
            this.q.SetFromEuler(this.e.Set(rx, ry, rz, "YXZ"));
            g.ApplyMatrix4(this.m.Compose(new Vector3(x, y, z), this.q, new Vector3(1, 1, 1)));
            var list = this.by.Get(mat) ?? new List<BufferGeometry>();
            list.Push(g);
            this.by.Set(mat, list);
            return this;
        }
        /// A box of size w*h*d.
        public Bag Box(double w, double h, double d, Material mat, double x, double y, double z, double rx = 0, double ry = 0, double rz = 0, double r = 0.004)
        {
            return this.Add(Rb(w, h, d, r), mat, x, y, z, rx, ry, rz);
        }
        /// A capsule-ish limb between two points.
        public Bag Limb(Material mat, Vector3 a, Vector3 b, double rad)
        {
            double len = a.DistanceTo(b);
            var geo = new CapsuleGeometry(rad, Math.Max(0.001, len - rad * 2), 2, 6);
            var q = new Quaternion().SetFromUnitVectors(new Vector3(0, 1, 0), b.Clone().Sub(a).Normalize());
            var mid = a.Clone().Add(b).MultiplyScalar(0.5);
            geo.ApplyMatrix4(new Matrix4().Compose(mid, q, new Vector3(1, 1, 1)));
            var list = this.by.Get(mat) ?? new List<BufferGeometry>();
            list.Push(geo);
            this.by.Set(mat, list);
            return this;
        }
        public Group Build(Group into, bool shadows = false)
        {
            foreach (var (mat, geos) in this.by)
            {
                // Shapes differ in being indexed or not; merge them all as plain triangle lists.
                var flat = geos.Map(g => (g.index != null ? g.ToNonIndexed() : g));
                BufferGeometry merged = flat.Count == 1 ? flat[0] : BufferGeometry.Merge(flat);
                foreach (var g in geos)
                {
                    if (g != merged)
                        g.Dispose();
                }
                var mesh = new Mesh(merged, mat);
                mesh.castShadow = mesh.receiveShadow = shadows;
                mesh.frustumCulled = false;
                into.Add(mesh);
            }
            this.by.Clear();
            return into;
        }
    }

    public sealed class PistolParts
    {
        public Group group;
        /// The slide and its sights: slides back along +z when a round fires, and stays back when empty.
        public Group slide;
        /// Moves with the magazine on a reload.
        public Group mag;
        /// Swings back about its pin when pulled.
        public Group trigger;
        /// Where the weapon light's lens is, in gun space.
        public Vector3 lens;
        public Vector3 muzzle;
        /// The ejection port, where spent brass leaves.
        public Vector3 port;
        /// The front sight's dot, and the point midway between the two rear dots.
        public Vector3 frontSight;
        public Vector3 rearSight;
    }

    public static partial class WeaponModels
    {
        /// Chunky faceted hand-held props: the chest-cam pistol, taser and gloved hands, and the small
        /// pistol the sim's people carry. Static pieces are merged per material; shapes are low-segment
        /// rounded boxes and capsules so the flat-shaded toon material reads them as bevelled facets.
        /// Gun space: the muzzle points down -z, up is +y, the shooter's right is +x, metres.
        internal static readonly JsMap<string, BufferGeometry> rbCache = new JsMap<string, BufferGeometry>();
        /// A rounded box, shared by size. Handed out as a plain geometry marked `rounded`: three.js copies a
        /// `RoundedBoxGeometry` by building a whole new one first and then overwriting it, and the town copies
        /// thousands of them, which was half the time a building took to appear.
        public static BufferGeometry Rb(double w, double h, double d, double r = 0.004)
        {
            var key = $"{Js.Str(w)}|{Js.Str(h)}|{Js.Str(d)}|{Js.Str(r)}";
            var g = rbCache.Get(key);
            if (g == null)
            {
                var made = new RoundedBoxGeometry(w, h, d, 1, Js.Min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
                g = new BufferGeometry().Copy(made);
                g.userData["rounded"] = true;
                rbCache.Set(key, g);
            }
            return g;
        }
        public static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);
        internal static MeshToonMaterial sleeveM = null;
        /// The sleeve in first person: its own material, so the uniform colourway can recolour it.
        internal static MeshToonMaterial SleeveMat()
        {
            return (sleeveM ??= ToonUnique(new ToonOpts { color = 0x203a96, raw = true, smooth = true, emissive = 0x203a96, emissiveIntensity = 0.32 }));
        }
        /// Dresses the first-person sleeves in a uniform's colour.
        public static void SetSleeveColor(double hex)
        {
            var m = SleeveMat();
            m.color.SetHex(hex);
            m.emissive.SetHex(hex);
        }
        /// Materials shared by all the props (toon cache: the same colours give the same instances).
        public static WeaponModelsMats Mats()
        {
            // Held items get a soft self-light so they read at night like a game prop, not a silhouette.
            MeshToonMaterial T(double hex) => Toon(hex, new ToonOpts { raw = true, emissive = hex, emissiveIntensity = 0.32 });
            return new WeaponModelsMats { slide = T(0x8a93a8), frame = T(0x3c404c), dark = T(0x0e0f13), steel = T(0x7b8291), glove = T(0x9a7448),
                knuckle = T(0xc29a62), cuff = T(0x27325e), sleeve = SleeveMat(), orange = T(0xd8481c), yellow = T(0xe0b810), black = T(0x111216), stripe = T(0x2a6fd6),
                brass = T(0xc9a23a), copper = T(0xb5683a) };
        }
        internal static GlowMats glowMats = null;
        /// Emissive pieces. Built once and kept, so nothing new compiles when a weapon is drawn.
        public static GlowMats Glows()
        {
            return (glowMats ??= new GlowMats { sight = ToonUnique(new ToonOpts { color = 0x1c7a30, emissive = 0x2cff55, emissiveIntensity = 2.4, raw = true }),
                lens = ToonUnique(new ToonOpts { color = 0xfff2d0, emissive = 0xfff0c8, emissiveIntensity = 2.2, raw = true }),
                laser = ToonUnique(new ToonOpts { color = 0x5a0000, emissive = 0xff2a1a, emissiveIntensity = 2.6, raw = true }) });
        }
        /// Grip frame: the grip sits at this origin, leaning with its top forward.
        public static readonly GRIP GRIP = new GRIP { y = -0.06, z = 0.05, tilt = -0.25 };
        public static Vector3 GripSpace(double x, double y, double z) => V(x, y, z).ApplyEuler(new Euler(GRIP.tilt, 0, 0)).Add(V(0, GRIP.y, GRIP.z));
        /// How far the slide travels back, in metres.
        public static readonly double SLIDE_TRAVEL = 0.034;
        /// How far the magazine drops along the grip to clear the magazine well.
        public static readonly double MAG_TRAVEL = 0.13;
        /// The Paid Leave PD service pistol, our own design: a chunky slide with a flat top rib and a blue
        /// department stripe, slanted grip cuts, a square trigger guard, a flared magazine well and a weapon
        /// light under the rail.
        public static PistolParts BuildPistol()
        {
            var M = Mats();
            var G = Glows();
            var group = new Group();
            Func<double, double, double, Vector3> gp = GripSpace;
            // ---- the slide (moves) ----
            var slide = new Group();
            var sb = new Bag();
            sb.Box(0.03, 0.03, 0.2, M.slide, 0, 0.027, -0.035, 0, 0, 0, 0.006);
            sb.Box(0.02, 0.008, 0.19, M.slide, 0, 0.0445, -0.035, 0, 0, 0, 0.003);
            sb.Box(0.0306, 0.005, 0.15, M.stripe, 0, 0.0165, -0.035, 0, 0, 0, 0.001);
            sb.Box(0.0312, 0.012, 0.012, M.dark, 0, 0.027, -0.1325, 0, 0, 0, 0.003);
            // Slanted grip cuts, front and back.
            for (var i = 0; i < 5; i++)
                sb.Box(0.0308, 0.02, 0.0036, M.dark, 0, 0.031, 0.052 - i * 0.0085, 0.4, 0, 0, 0.001);
            for (var i = 0; i < 3; i++)
                sb.Box(0.0308, 0.02, 0.0036, M.dark, 0, 0.031, -0.098 - i * 0.0085, 0.4, 0, 0, 0.001);
            // Ejection port, cut into the top right.
            sb.Box(0.017, 0.012, 0.036, M.dark, 0.0072, 0.0395, -0.018, 0, 0, 0, 0.002);
            sb.Box(0.004, 0.004, 0.012, M.steel, 0.0158, 0.03, 0.006, 0, 0, 0, 0.001);
            sb.Box(0.026, 0.026, 0.004, M.steel, 0, 0.027, 0.0655, 0, 0, 0, 0.003);
            // Sights: a rear pair and a front post.
            sb.Box(0.008, 0.01, 0.009, M.dark, -0.0095, 0.0525, 0.057, 0, 0, 0, 0.002);
            sb.Box(0.008, 0.01, 0.009, M.dark, 0.0095, 0.0525, 0.057, 0, 0, 0, 0.002);
            sb.Box(0.027, 0.005, 0.009, M.dark, 0, 0.0495, 0.057, 0, 0, 0, 0.001);
            sb.Box(0.006, 0.011, 0.009, M.dark, 0, 0.0535, -0.124, 0, 0, 0, 0.002);
            sb.Build(slide);
            var dots = new Bag();
            foreach (var s in new List<double> { -1, 1 })
                dots.Box(0.0052, 0.0052, 0.002, G.sight, s * 0.0095, 0.0545, 0.0618, 0, 0, 0, 0.001);
            dots.Box(0.0048, 0.0052, 0.002, G.sight, 0, 0.0555, -0.1192, 0, 0, 0, 0.001);
            dots.Build(slide);
            group.Add(slide);
            // ---- barrel and frame (fixed) ----
            var b = new Bag();
            // The barrel shows at the muzzle, and stands proud when the slide is back.
            b.Limb(M.steel, V(0, 0.029, -0.136), V(0, 0.029, 0.01), 0.0068);
            b.Limb(M.dark, V(0, 0.017, -0.13), V(0, 0.017, -0.02), 0.003);
            b.Box(0.013, 0.01, 0.03, M.steel, 0.0052, 0.0375, -0.018, 0, 0, 0, 0.002);
            // Frame: dust cover with a slotted rail, the trigger housing and a beavertail over the hand.
            b.Box(0.028, 0.02, 0.125, M.frame, 0, 0.002, -0.058, 0, 0, 0, 0.004);
            for (var i = 0; i < 3; i++)
                b.Box(0.0286, 0.004, 0.006, M.dark, 0, -0.007, -0.075 - i * 0.014, 0, 0, 0, 0.001);
            b.Box(0.028, 0.024, 0.07, M.frame, 0, 0.0, 0.028, 0, 0, 0, 0.004);
            b.Box(0.022, 0.01, 0.026, M.frame, 0, 0.002, 0.07, 0.35, 0, 0, 0.004);
            // Controls on the left side: slide stop, takedown tab, magazine release.
            b.Box(0.004, 0.006, 0.024, M.steel, -0.0152, 0.008, 0.014, 0, 0, 0, 0.001);
            b.Box(0.004, 0.005, 0.008, M.steel, -0.0152, 0.004, -0.03, 0, 0, 0, 0.001);
            b.Box(0.005, 0.008, 0.008, M.steel, -0.0155, -0.021, 0.02, 0, 0, 0, 0.002);
            // Square trigger guard.
            b.Box(0.009, 0.007, 0.05, M.frame, 0, -0.041, -0.013, 0, 0, 0, 0.003);
            b.Box(0.009, 0.036, 0.007, M.frame, 0, -0.024, -0.0385, -0.12, 0, 0, 0.003);
            // Grip: the body, a swell on the back strap, side panels with grooves and a flared magazine well.
            b.Box(0.03, 0.105, 0.046, M.frame, 0, GRIP.y, GRIP.z, GRIP.tilt, 0, 0, 0.007);
            var swell = gp(0, -0.004, 0.022);
            b.Box(0.026, 0.07, 0.012, M.frame, swell.x, swell.y, swell.z, GRIP.tilt, 0, 0, 0.006);
            foreach (var s in new List<double> { -1, 1 })
            {
                var panel = gp(s * 0.0152, -0.004, 0.001);
                b.Box(0.003, 0.078, 0.034, M.dark, panel.x, panel.y, panel.z, GRIP.tilt, 0, 0, 0.0014);
                for (var i = 0; i < 5; i++)
                {
                    var g = gp(s * 0.0162, 0.026 - i * 0.015, 0.001);
                    b.Box(0.0022, 0.005, 0.028, M.frame, g.x, g.y, g.z, GRIP.tilt, 0, 0, 0.001);
                }
            }
            var well = gp(0, -0.051, 0.001);
            b.Box(0.035, 0.009, 0.052, M.frame, well.x, well.y, well.z, GRIP.tilt, 0, 0, 0.004);
            // Weapon light under the rail: body, bezel and two switch paddles.
            b.Box(0.03, 0.028, 0.05, M.dark, 0, -0.026, -0.094, 0, 0, 0, 0.008);
            b.Box(0.032, 0.03, 0.008, M.steel, 0, -0.026, -0.121, 0, 0, 0, 0.006);
            foreach (var s in new List<double> { -1, 1 })
                b.Box(0.006, 0.012, 0.012, M.steel, s * 0.014, -0.03, -0.064, 0, 0, 0, 0.002);
            b.Build(group);
            new Bag().Box(0.022, 0.02, 0.003, G.lens, 0, -0.026, -0.1255, 0, 0, 0, 0.004).Build(group);
            // The trigger swings about a pin at the top of the guard.
            var trigger = new Group();
            trigger.position.Set(0, -0.012, -0.006);
            new Bag().Box(0.007, 0.016, 0.006, M.steel, 0, -0.008, 0.001, 0.3, 0, 0, 0.002).Box(0.007, 0.01, 0.006, M.steel, 0, -0.019, -0.002, -0.25, 0, 0, 0.002).Build(trigger);
            group.Add(trigger);
            // The magazine: body, floor plate, and the top round you see when it is out of the gun.
            var mag = new Group();
            var mb = new Bag();
            var body = gp(0, -0.004, 0.002);
            mb.Box(0.021, 0.094, 0.033, M.steel, body.x, body.y, body.z, GRIP.tilt, 0, 0, 0.003);
            var floor = gp(0, -0.06, 0.003);
            mb.Box(0.033, 0.011, 0.053, M.dark, floor.x, floor.y, floor.z, GRIP.tilt, 0, 0, 0.004);
            mb.Limb(M.brass, gp(0, 0.046, 0.011), gp(0, 0.046, -0.006), 0.0048);
            mb.Limb(M.copper, gp(0, 0.046, -0.006), gp(0, 0.046, -0.013), 0.004);
            mb.Build(mag);
            group.Add(mag);
            return new PistolParts { group = group, slide = slide, mag = mag, trigger = trigger, lens = V(0, -0.026, -0.127), muzzle = V(0, 0.029, -0.142),
                port = V(0.014, 0.04, -0.018), frontSight = V(0, 0.0555, -0.1192), rearSight = V(0, 0.0545, 0.0618) };
        }
        /// The small pistol the sim's people carry (their right hand: grip hangs down, barrel forward).
        public static Group BuildWorldPistol()
        {
            var group = new Group();
            var slide = Toon(0x8a93a8, new ToonOpts { raw = true });
            var frame = Toon(0x3c404c, new ToonOpts { raw = true });
            var b = new Bag();
            b.Box(0.032, 0.04, 0.19, slide, 0, -0.025, -0.035, 0, 0, 0, 0.005);
            b.Box(0.03, 0.02, 0.14, frame, 0, -0.052, -0.01, 0, 0, 0, 0.004);
            b.Box(0.032, 0.15, 0.048, frame, 0, -0.1, 0.03, -0.12, 0, 0, 0.006);
            b.Box(0.036, 0.014, 0.056, slide, 0, -0.18, 0.045, -0.12, 0, 0, 0.004);
            b.Box(0.008, 0.008, 0.05, frame, 0, -0.07, -0.01, 0, 0, 0, 0.002);
            b.Build(group);
            new Bag().Box(0.007, 0.007, 0.007, Glows().sight, 0, 0.0, -0.11, 0, 0, 0, 0.001).Build(group);
            return group;
        }
    }

    public sealed class WeaponModelsMats
    {
        public MeshToonMaterial slide;
        public MeshToonMaterial frame;
        public MeshToonMaterial dark;
        public MeshToonMaterial steel;
        public MeshToonMaterial glove;
        public MeshToonMaterial knuckle;
        public MeshToonMaterial cuff;
        public MeshToonMaterial sleeve;
        public MeshToonMaterial orange;
        public MeshToonMaterial yellow;
        public MeshToonMaterial black;
        public MeshToonMaterial stripe;
        public MeshToonMaterial brass;
        public MeshToonMaterial copper;
    }

    public sealed class GlowMats
    {
        public MeshToonMaterial sight;
        public MeshToonMaterial lens;
        public MeshToonMaterial laser;
    }

    public sealed class GRIP
    {
        public double y;
        public double z;
        public double tilt;
    }

}
