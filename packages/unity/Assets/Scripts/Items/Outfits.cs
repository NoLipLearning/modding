using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;
using Shape = PaidLeave.Three.Shape;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;
    using Look = PaidLeave.Sculpting.Look;
    using Side = PaidLeave.Three.Side;

    /// As `render/outfitKit.ts`.
    public static class Outfits
    {
        /// Outfits and wearables (character plan C8): small shapes added onto the sculpted body, in the same
        /// chunky toon style as the officer's belt gear. The body itself carries the colours; these are the
        /// apron's skirt, a bow tie, a robe's skirt (vests, ties, collars and the like are sculpted
        /// into the trunk: anatomy.ts, `wearOver`). Hats and glasses are `loose`: a head hit knocks
        /// them off and they tumble on their own (see `humanView.knockOff`). Geometry and materials are
        /// shared, none of it casts shadows, so a crowd stays cheap.
        /// Something that can come off: "hat" or "glasses", and the group it sits on.
        public sealed class Off
        {
            public string what;
            public Object3D obj, home;
        }

        public sealed class Wear
        {
            /// Every mesh added (hidden with the body when the skinned characters are shown).
            public List<Mesh> meshes;
            /// Things that can come off, with what they are and the group they sit on.
            public List<Off> loose;
            /// An apron's skirt, which hangs from the waist and is laid over the knees.
            public Mesh flap;
            /// A robe's or a long coat's skirt and what is sewn on it, all the way round the legs (`skirt.ts`).
            public List<Mesh> skirts;
        }

        static readonly JsMap<string, BufferGeometry> geos = new JsMap<string, BufferGeometry>();

        public static BufferGeometry Shared(string k, Func<BufferGeometry> make)
        {
            BufferGeometry g = geos.Get(k);
            if (g == null)
                geos.Set(k, (g = make()));
            return g;
        }

        public static BufferGeometry Box(double w, double h, double d) => Shared($"b{w}|{h}|{d}", () => new BoxGeometry(w, h, d));

        public static BufferGeometry Cyl(double rt, double rb, double h, int seg = 10) => Shared($"c{rt}|{rb}|{h}|{seg}", () => new CylinderGeometry(rt, rb, h, seg));

        /// Half a ball, squared off a little so it has shoulders like a real crown (radius 1).
        public static BufferGeometry Crown() =>
            Shared("crown", () =>
            {
                var g = new SphereGeometry(1, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2);
                var p = g.attributes["position"];
                for (var i = 0; i < p.count; i++)
                {
                    double x = p.GetX(i), y = p.GetY(i), z = p.GetZ(i);
                    double l = Math.Pow((Math.Pow(Js.Hypot(x, z), 2.7) + Math.Pow(y, 2.7)), (1 / 2.7));
                    p.SetXYZ(i, x / l, y / l, z / l);
                }
                g.ComputeVertexNormals();
                return g;
            });

        /// A cap's bill: a half-moon that starts under the crown and dips at the sides (crown radius 1).
        public static BufferGeometry Bill() =>
            Shared("bill", () =>
            {
                var half = new Shape();
                half.Absellipse(0, 0, 0.86, 1, Math.PI, 0, true);
                var g = new ExtrudeGeometry(half, new ExtrudeOptions { depth = 0.07, bevelEnabled = false, curveSegments = 14 });
                g.RotateX(Math.PI / 2);
                var p = g.attributes["position"];
                for (var i = 0; i < p.count; i++)
                    p.SetY(i, p.GetY(i) - 0.12 * Math.Pow(p.GetX(i), 2) - 0.1 * p.GetZ(i));
                g.ComputeVertexNormals();
                return g;
            });

        public static BufferGeometry Ring(double r, double tube, int sides = 24) => Shared($"r{r}|{tube}|{sides}", () => new TorusGeometry(r, tube, 6, sides));

        static readonly JsMap<double, Material> mats = new JsMap<double, Material>();

        public static Material Mat(int hex)
        {
            Material m = mats.Get(hex);
            if (m == null)
                mats.Set(hex, (m = Cloths.OwnLit(Std(hex, 0.8, 0))));
            return m;
        }

        /// Cloth in the very colour the body has it (the town's materials are a shade lighter), with its weave.
        static readonly JsMap<string, Material> weaves = new JsMap<string, Material>();

        public static Material Cloth(int hex, string kind)
        {
            var k = $"{hex}|{kind}";
            Material m = weaves.Get(k);
            if (m == null)
            {
                var toon = new MeshToonMaterial { vertexColors = true, gradientMap = ToonGradient() };
                CapAlbedo(Saturate(toon.color.SetHex(hex)));
                SetFlat(toon, false);
                toon.side = Side.Double;
                weaves.Set(k, (m = Cloths.Hanging(Cloths.BodyLit(toon), kind)));
            }
            return m;
        }

        /// Shades a spot of cloth: 1 as it is, less for a hem, a seam or a pocket's edge.
        public static void Tone(BufferGeometry geo, Func<double, double, double, double> at)
        {
            var p = geo.GetAttribute("position");
            var c = new float[p.count * 3];
            for (var i = 0; i < p.count; i++)
                c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = (float)at(p.GetX(i), p.GetY(i), p.GetZ(i));
            geo.SetAttribute("color", new BufferAttribute(c, 3));
        }

        /// The hat block: half the width and depth of the crown, its middle and its top, over the bare skull and
        /// the pressed hair (sculpt/hatLine.ts). In the hat's own space, whose edge is level.
        public static readonly (double w, double d, double z, double top) HAT = (0.116, 0.126, 0.003, 0.352);
        /// The block is cut for pressed hair: with little or none a hat is a size smaller.
        public static double HatSize(string hair) => (hair == "bald" ? 0.94 : hair == "buzz" ? 0.96 : 1);
        /// Glasses sit over the eyes (at x ±0.061 on the drawn face; the face is at z ~0.14 there).
        public const double EYE_X = 0.061;
        public const double GLASSES_Y = 0.185;
        public const double GLASSES_Z = 0.15;
        static readonly JsMap<string, (BufferGeometry knit, List<BufferGeometry> rims)> masks = new JsMap<string, (BufferGeometry knit, List<BufferGeometry> rims)>();
        public const int POLICE_NAVY = 0x1b2234;
        public static readonly int[] CAP_COLORS = new[] { 0xd23a3a, 0x2f5d7a, 0x1c1c20, 0x3e5a36, 0xf0f0ec, 0xe0a020 };

        public static Wear AddWear(Look c, Gear.DetailMounts at, bool glasses = false)
        {
            var @out = new Wear { meshes = new List<Mesh>(), loose = new List<Off>() };
            uint seed = c.Seed;
            int Tint(int[] list, int salt) => list[(int)(((seed >> salt) ^ (uint)salt) % (uint)list.Length)];
            var v = Variant.For(c);
            double w = Chunks.Width(c.build);
            // The torso's front and back faces in the spine group (a belly pushes the front out).
            double front = 0.132 + 0.012 * v.belly;
            Mesh Keep(Mesh m, Object3D p)
            {
                m.castShadow = false;
                m.receiveShadow = true;
                p.Add(m);
                @out.meshes.Add(m);
                return m;
            }
            Mesh Add(BufferGeometry geo, int hex, Object3D p, double x, double y, double z)
            {
                var m = new Mesh(geo, Mat(hex));
                m.position.Set(x, y, z);
                return Keep(m, p);
            }
            /// Cloth that hangs from the hips.
            Mesh Hang(BufferGeometry geo, int hex, string kind, double x, double y, double z)
            {
                var m = new Mesh(geo, Cloth(hex, kind));
                m.position.Set(x, y, z);
                return Keep(m, at.hips);
            }
            /// A skirt all the way round, or a band sewn on one. Everybody has their own: it is laid over their legs.
            Mesh Tail(Skirt.Fall fall, Material m, Skirt.Band band = null)
            {
                var key = $"tail{fall.rings[0].Item1}|{v.belly}|{w}|{band?.low}|{v.big}";
                var geo = Shared(key, () => Skirt.SkirtShape(fall, new Skirt.Cut { belly = v.belly, wide = w }, Chunks.Of(Segment.Kind.Hips, v.big), band));
                var mesh = Keep(new Mesh(Apron.OwnFlap(geo), m), at.hips);
                (@out.skirts ??= new List<Mesh>()).Add(mesh);
                return mesh;
            }
            double Fx(double x) => x * w;
            // Officers wear the uniform (see `humanDetail.ts`), and what they have on their head.
            var outfit = c.vest || string.IsNullOrEmpty(c.outfitName) ? "tee" : c.outfitName;
            // Vests, hi-vis, the bib of an apron, ties, collars, pockets and buttons are sculpted into the
            // trunk itself (anatomy.ts, `wearOver`), so they fit every body. Only what hangs free or sits on
            // another part is added here.
            switch (outfit)
            {
                case "apron":
                {
                    // The skirt wraps round the front of the hips; a flat board stood off them at both sides.
                    double half = Fx(0.17);
                    var panel = Shared($"apron{half}|{v.belly}", () =>
                    {
                        var g = new BoxGeometry(half * 2, Apron.FLAP.@long, 0.012, Apron.ACROSS - 1, Apron.DOWN - 1);
                        var p = g.GetAttribute("position");
                        for (var i = 0; i < p.count; i++)
                        {
                            double x = p.GetX(i), y = p.GetY(i);
                            double down = 0.5 - y / Apron.FLAP.@long;
                            p.SetZ(i, p.GetZ(i) - 0.058 * Math.Pow((x / half), 2) + 0.007 * down * (1 + Math.Sin((x / half) * 9 + 0.6)));
                        }
                        g.ComputeVertexNormals();
                        // Its hem all round, and one wide pocket with a seam down the middle.
                        Tone(g, (x, y, _) =>
                        {
                            double edge = Math.Max(Math.Abs(x) - half, -0.21 - y);
                            double box = Math.Max(Math.Abs(x) - 0.1, Math.Abs(y - 0.06) - 0.07);
                            return edge > -0.013 || Math.Abs(box) < 0.0055 || (box < 0 && Math.Abs(x) < 0.004) ? 0.72 : 1;
                        });
                        return g;
                    });
                    @out.flap = Hang(Apron.OwnFlap(panel), Tint(Palette.ApronColours, 3), "cotton", 0, Apron.FLAP.y, front + 0.016);
                    Cloths.AsCloth(@out.flap);
                    break;
                }
                case "bartender":
                    Add(Box(0.07, 0.03, 0.02), 0x18181c, at.spine, 0, 0.57, front - 0.01);
                    break;
                case "jogger":
                    // Wristbands only: the race number on the chest read as a white patch on the shirt (Eric, Dec 20).
                    foreach (var h in at.hands)
                        Add(Cyl(0.045, 0.045, 0.05), 0xf0f0ec, h, 0, 0.05, 0);
                    break;
                case "turnout":
                {
                    // The coat's tail, with a last ring of tape round the hem.
                    Mesh Band(int hex, double low, double top, double off) => Tail(Skirt.COAT, Mat(hex), new Skirt.Band { low = low, top = top, off = off });
                    var tape = Band(0xd9ee2a, -0.157, -0.105, 0.005);
                    var line = Band(0xdfe4ea, -0.139, -0.123, 0.008);
                    Cloths.AsCloth(Tail(Skirt.COAT, Cloth(c.top, "twill")), new List<Mesh> { tape, line });
                    break;
                }
                case "robe":
                    // Towelling round the hips and thighs, from under the sash to below the knee.
                    Cloths.AsCloth(Tail(Skirt.ROBE, Cloth(c.top, "wool")));
                    break;
                case "judge":
                    // The gown falls on from the shoulders, over the hips, to the middle of the shin.
                    Cloths.AsCloth(Tail(Skirt.JUDGE, Cloth(Palette.GownBlack, "cotton")));
                    break;
                default:
                    break;
            }
            // Things that come off sit in their own group on the head, so they can leave as one piece.
            Group Loose(string what)
            {
                var g = new Group();
                g.name = what;
                at.neck.Add(g);
                @out.loose.Add(new Off { what = what, obj = g, home = at.neck });
                return g;
            }
            if (c.hat == "skiMask")
            {
                var cut = new[] { "three", "slit", "crooked" }[(int)(seed % 3)];
                var g = Loose("hat");
                var key = $"mask|{cut}|{v.fem}|{v.old}";
                if (!masks.Has(key))
                    masks.Set(key, SkiMask.SkiMaskGeometry(v, cut));
                var made = masks.Get(key);
                int wool = new[] { 0x1a1a1b, 0x202125, 0x2a2a2a }[(int)((seed >> 7) % 3)];
                var knit = new Mesh(made.knit, Cloth(wool, "wool"));
                var rims = made.rims.Map(r => new Mesh(r, Cloth(Palette.Shade(wool, 1.45), "wool")));
                foreach (var m in Js.Cat<Mesh>(new[] { knit }, rims))
                    Keep(m, g);
                Cloths.AsCloth(knit, rims);
            }
            else if (!string.IsNullOrEmpty(c.hat))
            {
                // Tipped so the back sits lower, like the line the hair is pressed along.
                var seat = new Group();
                seat.position.Set(0, HatLine.EDGE_Y, HatLine.EDGE_Z);
                seat.rotation.x = -Math.Atan(HatLine.EDGE_DROP);
                double size = HatSize(v.hairName);
                seat.scale.Set(size, 1, size);
                Loose("hat").Add(seat);
                Hat(c.hat, seat, c.vest ? POLICE_NAVY : Tint(CAP_COLORS, 11), (geo, hex, p, x, y, z) => Add(geo, hex, p, x, y - HatLine.EDGE_Y, z - HatLine.EDGE_Z));
            }
            // A hat that is shot gets a hole like any cloth: piece by piece gone, the hair stood out through the rest.
            foreach (var l in @out.loose)
                l.obj.Traverse(m =>
                {
                    if (m is Mesh && !Cloths.IsCloth(m))
                        Cloths.AsCloth(m);
                });
            if (glasses)
            {
                // Open frames, so the eyes still do the talking: round ones or square ones.
                var g = Loose("glasses");
                var square = (seed >> 5) % 2 == 0;
                int rim = new[] { 0x111114, 0x5a2a1a, 0x1c2a4a }[(int)((seed >> 9) % 3)];
                foreach (var s in new[] { 1, -1 })
                {
                    var r = Add(square ? Ring(0.042, 0.0048, 4) : Ring(0.035, 0.004), rim, g, s * EYE_X, GLASSES_Y, GLASSES_Z);
                    r.rotation.order = "YXZ";
                    r.rotation.y = s * 0.3;
                    if (square)
                        r.rotation.z = Math.PI / 4;
                    // The arms go back over the ears.
                    var arm = Add(Box(0.005, 0.008, 0.15), rim, g, s * 0.114, GLASSES_Y + 0.008, 0.07);
                    arm.rotation.y = -s * 0.2;
                }
                Add(Box(0.05, 0.007, 0.007), rim, g, 0, GLASSES_Y + 0.008, GLASSES_Z + 0.012);
            }
            return @out;
        }


        /// A hat on the block. `add` takes places in the head's space, before the hat is tipped.
        public static void Hat(string kind, Object3D g, int color, Func<BufferGeometry, int, Object3D, double, double, double, Object3D> add)
        {
            var (w, d, top, back) = (HAT.w, HAT.d, HAT.top, HAT.z);
            double hi = top - HatLine.EDGE_Y;
            Vector3 Cap(int hex, double room, double y = HatLine.EDGE_Y) =>
                add(Crown(), hex, g, 0, y, back).scale.Set(w + room, hi + (HatLine.EDGE_Y - y) + room, d + room);
            /// A band right round the head.
            Vector3 Band(int hex, double room, double y, double h) => add(Cyl(0.95, 1, 1, 24), hex, g, 0, y, back).scale.Set(w + room, h, d + room);
            /// The hat is tipped back; the bill still points level.
            Object3D BrimOf(double y)
            {
                var b = add(Bill(), color, g, 0, y, back + d * 0.62);
                b.rotation.x = 0.16;
                return b;
            }
            switch (kind)
            {
                case "cap":
                    Cap(color, 0.01);
                    // High enough that its root is inside the crown: lower, hair showed in the gap.
                    BrimOf(HatLine.EDGE_Y + 0.026).scale.Set(w * 1.06, w * 0.9, d * 1.12);
                    add(Crown(), color, g, 0, top + 0.012, back).scale.SetScalar(0.011);
                    break;
                case "visor":
                    Band(color, 0.02, HatLine.EDGE_Y + 0.012, 0.036);
                    BrimOf(HatLine.EDGE_Y + 0.02).scale.Set(w * 1.12, w * 0.94, d * 1.18);
                    break;
                case "beanie":
                    Cap(color, 0.016);
                    Band(color, 0.028, HatLine.EDGE_Y + 0.01, 0.042);
                    break;
                case "hardhat":
                {
                    int shell = 0xf2c500;
                    Cap(shell, 0.022);
                    Band(shell, 0.044, HatLine.EDGE_Y + 0.004, 0.011);
                    // The ridge down the middle.
                    add(Crown(), shell, g, 0, HatLine.EDGE_Y, back).scale.Set(0.022, hi + 0.033, d + 0.028);
                    break;
                }
                case "fireHelmet":
                case "chiefHelmet":
                {
                    // The old kind: a high dome with ribs, a brim that runs long down the back, a badge standing up in front.
                    int shell = kind == "chiefHelmet" ? 0xf0eee6 : 0xe8b81e;
                    int trim = kind == "chiefHelmet" ? 0xb01c18 : 0x1c1c20;
                    Cap(shell, 0.026);
                    foreach (var a in new[] { 0.0, Math.PI / 4, -Math.PI / 4 })
                    {
                        var rib = add(Crown(), shell, g, 0, HatLine.EDGE_Y, back);
                        rib.scale.Set(0.016, hi + 0.045, (Math.Abs(a) > 0 ? (w + d) / 2 : d) + 0.032);
                        rib.rotation.y = a;
                    }
                    Band(trim, 0.041, HatLine.EDGE_Y + 0.008, 0.046);
                    var brim = add(Cyl(1, 1, 1, 24), shell, g, 0, HatLine.EDGE_Y - 0.004, back - 0.028);
                    brim.scale.Set(w + 0.062, 0.012, d + 0.1);
                    brim.rotation.x = -0.07;
                    var badge = add(Box(0.085, 0.1, 0.012), trim, g, 0, HatLine.EDGE_Y + 0.075, back + d + 0.034);
                    badge.rotation.x = -0.16;
                    var one = add(Box(0.02, 0.06, 0.008), 0xf6d060, g, 0, HatLine.EDGE_Y + 0.075, back + d + 0.043);
                    one.rotation.x = -0.16;
                    break;
                }
                case "santa":
                {
                    // A party-bag one: a fat wool brim, a cone that gives up halfway, and a bobble hanging off the side.
                    int wool = 0xf2eee4;
                    int red = 0xc4161c;
                    Cap(red, 0.016);
                    Band(wool, 0.036, HatLine.EDGE_Y + 0.014, 0.044);
                    add(Cyl(0.066, 0.108, 0.075, 16), red, g, 0.006, top - 0.002, back - 0.012).rotation.z = -0.18;
                    add(Cyl(0.037, 0.068, 0.085, 12), red, g, 0.042, top + 0.052, back - 0.018).rotation.z = -0.75;
                    add(Cyl(0.018, 0.04, 0.1, 10), red, g, 0.115, top + 0.056, back - 0.02).rotation.z = -1.85;
                    add(new IcosahedronGeometry(0.038, 1), wool, g, 0.172, top + 0.03, back - 0.02);
                    break;
                }
                case "headlamp":
                    Band(0x1c1c20, 0.006, HatLine.EDGE_Y + 0.012, 0.026);
                    add(Cyl(0.03, 0.034, 0.03, 14), 0x2a2a30, g, 0, HatLine.EDGE_Y + 0.012, back + d + 0.016).rotation.x = Math.PI / 2;
                    add(Cyl(0.025, 0.025, 0.004, 14), 0xfff6c0, g, 0, HatLine.EDGE_Y + 0.012, back + d + 0.033).rotation.x = Math.PI / 2;
                    break;
            }
        }

        /// Bends a hat to a big head, or back: every corner goes where the same spot of the everyday head went.
        public static void ShapeHat(Object3D hat, BigKind big)
        {
            hat.Traverse(o =>
            {
                if (!(o is Mesh m))
                    return;
                if (!m.userData.ContainsKey("plain"))
                    m.userData["plain"] = m.geometry;
                var plain = (BufferGeometry)m.userData["plain"];
                if (big == BigKind.none)
                {
                    m.geometry = plain;
                    return;
                }
                // By the steps inside the hat, not by way of the world: the same hat has the same key wherever it is.
                var to = new Matrix4();
                for (Object3D at = m; at != null && at != hat; at = at.parent)
                {
                    at.UpdateMatrix();
                    to.Premultiply(at.matrix);
                }
                var key = $"{plain.id}|{big}|{to.elements.Map(x => Js.Fixed(x, 4)).Join()}";
                m.geometry = Shared(key, () =>
                {
                    var g = plain.Clone();
                    var from = to.Clone().Invert();
                    var p = g.attributes["position"];
                    var at = new Vector3();
                    for (var i = 0; i < p.count; i++)
                    {
                        at.FromBufferAttribute(p, i).ApplyMatrix4(to);
                        Anatomy.BigPoint(big, ref at.x, ref at.y, ref at.z);
                        at.ApplyMatrix4(from);
                        p.SetXYZ(i, at.x, at.y, at.z);
                    }
                    g.ComputeVertexNormals();
                    return g;
                });
            });
        }
    }
}
