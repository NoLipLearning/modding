using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Sculpting.Sums;
using Grid = PaidLeave.Sculpting.Grid;

namespace PaidLeave.Items
{
    /// How a hand is held, as numbers (`HandShape` in handSculpt.ts).
    public sealed class HandShape
    {
        /// Index, middle, ring, little: how far each of its three joints bends toward the palm, in radians.
        public (double, double, double)[] fingers;
        /// Sideways lean of each finger at the knuckle (radians, + toward the thumb), or null.
        public double[] spread;
        /// Which way each of the thumb's three bones points, in hand space.
        public (double, double, double)[] thumb;
        /// A wristwatch on the back of the wrist, and fingers that stay apart (a pointing hand) instead of melting into one mitten.
        public bool watch, apart;
    }

    /// The colours of a hand, as a painter writes them.
    public sealed class HandLook
    {
        public int skin, glove, guard;
        /// The glove covers the fingertips: no nails show.
        public bool whole;
    }

    /// Sculpted first-person hands, made with the same tool as the bodies (handSculpt.ts): a hand is described as a few rounded shapes
    /// (palm, finger bones, thumb), sampled on a grid and meshed smooth.
    ///
    /// Hand space (a right hand, metres): the wrist is at the origin, the fingers point along +y, the thumb is on the +x side and the
    /// palm faces +z. A left hand is the mirror image in x.
    ///
    /// The officer wears fingerless duty gloves: glove over the palm and the first finger bones, a lighter guard over the knuckles, bare
    /// fingers beyond. So the hands show the officer's skin.
    public static class HandSculpt
    {
        const byte GLOVE = 0, SKIN = 1, GUARD = 2, WATCH = 3, FACE = 4;
        public static readonly HandLook DEFAULT_HAND_LOOK = new HandLook { skin = 0xc59374, glove = 0x353b4a, guard = 0x69728a };
        const int WATCH_HEX = 0x15161a, FACE_HEX = 0x9fe8c0;

        /// Knuckle positions across the palm, bone lengths and thickness: index, middle, ring, little.
        static readonly (double, double, double)[] KNUCKLE = { (0.0285, 0.092, 0), (0.0098, 0.097, 0), (-0.009, 0.093, 0), (-0.027, 0.084, 0) };
        static readonly double[][] BONES = { new[] { 0.04, 0.025, 0.021 }, new[] { 0.044, 0.028, 0.022 }, new[] { 0.04, 0.026, 0.021 }, new[] { 0.031, 0.02, 0.019 } };
        /// Chunky like the people in the world (big goofy mitts): fingers and thumb this much thicker than a real hand's, the palm fatter.
        const double CHUNK = 1.75;
        static readonly double[] THICK = { 0.0096 * CHUNK, 0.0098 * CHUNK, 0.0093 * CHUNK, 0.0084 * CHUNK };
        static readonly (double, double, double) THUMB_ROOT = (0.031, 0.02, 0.008);
        static readonly double[] THUMB_BONES = { 0.04, 0.031, 0.027 }, THUMB_THICK = { 0.0135 * CHUNK, 0.0112 * CHUNK, 0.0098 * CHUNK, 0.0086 * CHUNK };

        public struct HandBone { public (double x, double y, double z) a, b; public double ra, rb; public byte slot; }

        /// Lays out the finger and thumb bones of a hand shape (a right hand; mirror x for a left).
        public static List<HandBone> BonesOf(HandShape shape)
        {
            var to = new List<HandBone>();
            (double x, double y, double z) p;
            for (var f = 0; f < 4; f++)
            {
                double lean = shape.spread?[f] ?? 0, sx = Math.Sin(lean), cx = Math.Cos(lean), bend = 0, r0 = THICK[f];
                p = KNUCKLE[f];
                var curl = shape.fingers[f];
                for (var j = 0; j < 3; j++)
                {
                    bend += j == 0 ? curl.Item1 : j == 1 ? curl.Item2 : curl.Item3;
                    var len = BONES[f][j];
                    // Along +y, leaning sideways, bending toward the palm (+z).
                    double dx = sx * Math.Cos(bend), dy = cx * Math.Cos(bend), dz = Math.Sin(bend);
                    var q = (p.x + dx * len, p.y + dy * len, p.z + dz * len);
                    double ra = r0 * (1 - j * 0.08), rb = r0 * (1 - (j + 1) * 0.08);
                    if (j == 0)
                    {
                        // The glove stops two thirds of the way along the first bone.
                        var m = (p.x + dx * len * 0.66, p.y + dy * len * 0.66, p.z + dz * len * 0.66);
                        to.Add(new HandBone { a = p, b = m, ra = ra + 0.0012, rb = ra + 0.0009, slot = GLOVE });
                        to.Add(new HandBone { a = m, b = q, ra = ra - 0.0002, rb = rb, slot = SKIN });
                    }
                    else to.Add(new HandBone { a = p, b = q, ra = ra, rb = rb, slot = SKIN });
                    p = q;
                }
            }
            p = THUMB_ROOT;
            for (var j = 0; j < 3; j++)
            {
                var (dx, dy, dz) = shape.thumb[j];
                double l = Hypot(dx, dy, dz), len = THUMB_BONES[j];
                if (l == 0) l = 1;
                var q = (p.x + dx / l * len, p.y + dy / l * len, p.z + dz / l * len);
                to.Add(new HandBone { a = p, b = q, ra = THUMB_THICK[j], rb = THUMB_THICK[j + 1], slot = j == 0 ? GLOVE : SKIN });
                p = q;
            }
            return to;
        }

        public sealed class HandMesh
        {
            public float[] position, normal;
            /// Per corner: which part of the hand it belongs to.
            public byte[] slot;
            public int[] index;
        }
        /// No fingers at all: the bare palm the jointed hand (`HandRig`) is built on.
        public static readonly List<HandBone> NO_BONES = new List<HandBone>();

        /// Samples and meshes one hand. `cell` is the grid size in metres (smaller = smoother, more triangles). `bones` left out: the shape's own.
        public static HandMesh SculptHand(HandShape shape, bool left, double cell = 0.0042, List<HandBone> bones = null)
        {
            bones ??= BonesOf(shape);
            double x0 = -0.045, x1 = 0.045, y0 = -0.066, y1 = 0.1, z0 = -0.042, z1 = 0.038;
            void Room((double x, double y, double z) p, double r)
            {
                (x0, x1) = (Min(x0, p.x - r), Max(x1, p.x + r));
                (y0, y1) = (Min(y0, p.y - r), Max(y1, p.y + r));
                (z0, z1) = (Min(z0, p.z - r), Max(z1, p.z + r));
            }
            foreach (var b in bones)
            {
                Room(b.a, b.ra);
                Room(b.b, b.rb);
            }
            const int pad = 2;
            int Many(double from, double to) => (int)Math.Ceiling((to - from) / cell) + pad * 2 + 1;
            int nx = Many(x0, x1), ny = Many(y0, y1), nz = Many(z0, z1), n = 0;
            var g = new Grid(nx, ny, nz, x0 - pad * cell, y0 - pad * cell, z0 - pad * cell, cell);
            for (var j = 0; j < ny; j++)
                for (var k = 0; k < nz; k++)
                    for (var i = 0; i < nx; i++, n++)
                    {
                        double x = g.ox + i * cell, y = g.oy + j * cell, z = g.oz + k * cell;
                        // Palm, the pad at the base of the thumb, and the wrist (a little flattened).
                        var d = Rbox(x, y, z, 0, 0.049, 0, 0.042, 0.048, 0.019, 0.016);
                        d = Smin(d, Ell(x, y, z, 0.022, 0.03, 0.009, 0.02, 0.03, 0.013), 0.012);
                        d = Smin(d, Cone(x, y, z * 1.1, 0, -0.036, 0, 0, 0.012, 0, 0.034, 0.036) / 1.1, 0.012);
                        var slot = GLOVE;
                        if (z < -0.005 && y > 0.064 && y < 0.1 && Abs(x) < 0.037) slot = GUARD;
                        else if (y > -0.024 && y < -0.01) slot = GUARD;
                        if (shape.watch)
                        {
                            var w = Rbox(x, y, z, 0, -0.017, -0.027, 0.0155, 0.0155, 0.006, 0.004);
                            if (w < d)
                            {
                                d = w;
                                slot = z < -0.0305 && Hypot(x, y + 0.017) < 0.0115 ? FACE : WATCH;
                            }
                        }
                        // Fingers and thumb: plain union among themselves (no webbing), filleted into the palm.
                        double fd = 1;
                        var fs = SKIN;
                        foreach (var b in bones)
                        {
                            var v = Cone(x, y, z, b.a.x, b.a.y, b.a.z, b.b.x, b.b.y, b.b.z, b.ra, b.rb);
                            if (v < fd) fs = b.slot;
                            // A soft union, so the fingers melt into one mitten like the people's hands.
                            fd = fd >= 1 ? v : shape.apart ? Min(fd, v) : Smin(fd, v, 0.012);
                        }
                        if (fd < d) slot = fs;
                        g.d[n] = (float)Smin(d, fd, 0.005);
                        g.slot[n] = slot;
                    }
            var m = Mesher.Make(g);
            var to = new HandMesh { position = m.position, normal = m.normal, slot = new byte[m.Corners], index = Array.ConvertAll(m.index, v => (int)v) };
            for (var v = 0; v < to.slot.Length; v++) to.slot[v] = (byte)m.slots[v * 3];
            if (left)
            {
                for (var v = 0; v < to.position.Length; v += 3)
                {
                    to.position[v] = -to.position[v];
                    to.normal[v] = -to.normal[v];
                }
                Flip(to.index);
            }
            return to;
        }
        /// Turns every triangle inside out.
        internal static void Flip(int[] index) { for (var t = 0; t < index.Length; t += 3) (index[t + 1], index[t + 2]) = (index[t + 2], index[t + 1]); }

        static MeshToonMaterial handM;
        /// One material for every hand: the colours are per corner. Held things carry a soft self-light so they read at night like a
        /// game prop; here it follows the corner's colour too.
        public static MeshToonMaterial HandMaterial()
        {
            if (handM != null) return handM;
            handM = Style.ToonUnique(new ToonOpts { color = 0xffffff, raw = true, smooth = true, emissive = 0xffffff, emissiveIntensity = 0.32 });
            handM.vertexColors = true;
            handM.self = new double[] { 1, 0, 0, 0, 0 };
            return handM;
        }

        /// Paints a hand's corners for a look.
        public static void PaintHand(BufferGeometry geo, HandLook look)
        {
            var slot = (byte[])geo.userData["slot"];
            var attr = geo.attributes.color ??= new BufferAttribute(new float[slot.Length * 3], 3);
            // The last one is the fingernails (`HandRig`): the skin, a little paler and pinker.
            var rgb = new[] { new Color(look.glove), new Color(look.skin), new Color(look.guard), new Color(WATCH_HEX), new Color(FACE_HEX), new Color(look.skin).Lerp(new Color(0xffd9cf), look.whole ? 0 : 0.45) };
            for (var v = 0; v < slot.Length; v++) rgb[slot[v]].ToArray(attr.array, v * 3);
            attr.needsUpdate = true;
        }

        /// A hand as a shape to draw, painted in the default look.
        public static BufferGeometry HandGeometry(HandShape shape, bool left, double cell = 0.0042)
        {
            var m = SculptHand(shape, left, cell);
            return Painted(m.position, m.normal, m.index, m.slot);
        }
        internal static BufferGeometry Painted(float[] position, float[] normal, int[] index, byte[] slot)
        {
            var geo = new BufferGeometry();
            geo.SetAttribute("position", new BufferAttribute(position, 3));
            geo.SetAttribute("normal", new BufferAttribute(normal, 3));
            geo.SetIndex(new Three.Index(index));
            geo.userData["slot"] = slot;
            PaintHand(geo, DEFAULT_HAND_LOOK);
            return geo;
        }

        const double D = Math.PI / 180;
        internal static (double, double, double) Curl(double a, double b, double c) => (a * D, b * D, c * D);
        internal static (double, double, double)[] Ways(params (double, double, double)[] all) => all;

        /// The hand shapes the game uses.
        public static readonly Table<HandShape> HAND_SHAPES = new Table<HandShape>
        {
            // Right hand on a pistol or taser grip: three fingers wrapped, the index straight along the frame.
            ["gripRight"] = new HandShape { fingers = new[] { Curl(4, 8, 6), Curl(80, 70, 35), Curl(81, 62, 35), Curl(60, 60, 30) }, spread = new double[] { 0.3, 0, 0, 0 }, thumb = Ways((0.35, 0.45, 0.85), (-0.05, 0.9, 0.42), (-0.1, 1, 0.15)) },
            // Left hand wrapped over the right hand's fingers, thumb forward along the frame.
            ["supportLeft"] = new HandShape { fingers = new[] { Curl(62, 84, 34), Curl(64, 86, 34), Curl(66, 86, 34), Curl(68, 84, 32) }, thumb = Ways((0.5, 0.55, 0.65), (0.1, 0.95, 0.3), (0, 1, 0.12)), watch = true },
            // Left hand under the front of a long gun, thumb up its near side.
            ["foreLeft"] = new HandShape { fingers = new[] { Curl(38, 56, 30), Curl(38, 56, 30), Curl(40, 56, 30), Curl(44, 56, 30) }, thumb = Ways((0.55, 0.35, 0.75), (0.35, 0.3, 0.88), (0.15, 0.3, 0.94)), watch = true },
            // Right fist round the spray can, thumb up on the button.
            ["can"] = new HandShape { fingers = new[] { Curl(60, 62, 25), Curl(60, 62, 25), Curl(61, 62, 25), Curl(40, 45, 25) }, thumb = Ways((0.95, 0.35, 0.4), (0.75, 0.6, 0.35), (0.0, 0.75, 0.75)) },
            // Pointing: the index finger out straight, the rest curled into the palm (it presses the bodycam's button), the thumb folded across them.
            ["point"] = new HandShape { fingers = new[] { Curl(2, 5, 3), Curl(84, 88, 40), Curl(86, 88, 40), Curl(86, 86, 38) }, thumb = Ways((0.3, 0.4, 0.85), (-0.5, 0.3, 0.8), (-0.9, 0.2, 0.4)), watch = true, apart = true },
            // A clenched fist for the big hook: fingers rolled tight, thumb wrapped over them.
            ["fist"] = new HandShape { fingers = new[] { Curl(95, 100, 60), Curl(97, 102, 60), Curl(98, 102, 58), Curl(96, 100, 55) }, thumb = Ways((0.45, 0.45, 0.75), (-0.35, 0.45, 0.85), (-0.85, 0.25, 0.45)), watch = true },
            // An empty hand, relaxed and a little open.
            ["open"] = new HandShape { fingers = new[] { Curl(10, 16, 10), Curl(14, 20, 12), Curl(18, 24, 14), Curl(22, 28, 16) }, spread = new double[] { 0.1, 0.02, -0.05, -0.14 }, thumb = Ways((0.8, 0.55, 0.3), (0.6, 0.8, 0.15), (0.45, 0.9, 0.1)), watch = true },
        };
    }
}
