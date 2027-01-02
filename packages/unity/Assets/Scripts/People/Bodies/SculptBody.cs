using System;
using System.Collections.Generic;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using J = PaidLeave.Animals.Sums;
using Mesh = PaidLeave.Three.Mesh;

namespace PaidLeave.People
{
    using Part = PaidLeave.Sculpting.Part;
    using Filter = PaidLeave.Three.Filter;
    /// One person's sculpted body (`createSculptBody` in body.ts): a mesh under each joint, its clothes, its wounds and the blood round them.
    public sealed class SculptBody
    {
        /// Knee to ankle, as drawn (rig units).
        const double AnkleY = -0.205;
        /// As drawn, below the knee: all shoe under the first, all shin over the second.
        const double ShoeTop = -0.222, ShinEnd = -0.15;
        /// Handgun holes under this size (metres) are drawn, not dug, on the parts sculpted too coarsely for them.
        const double DotMax = 0.033;
        const double SoakSeconds = 10;
        /// What is under the pants.
        static readonly int[] boxers = { 0xf2f0ea, 0xe87aa0, 0x5fa8e0, 0xe2c23a, 0xd84a3a };

        /// How far a spot `y` below the knee (as drawn) goes with the shoe: 0 to 1.
        static double WithFoot(double y)
        {
            var k = J.Max(0, J.Min(1, (ShinEnd - y) / (ShinEnd - ShoeTop)));
            return k * k * (3 - 2 * k);
        }
        /// The toes of a chunky shoe come up as high as the ankle but are all shoe: the further in front of the leg, the lower a spot counts.
        static double AsHigh(double y, double z) => y - 0.7 * J.Max(0, z - 0.13);

        sealed class Wound { public BufferGeometry geo; public float[] slots, position, color; public byte[] paint; }
        sealed class Piece
        {
            public Segment seg;
            public string tileKey;
            public Built built;
            public Mesh mesh;
            public BufferGeometry whole;
            /// With fewer corners, and the colours it was made with.
            public readonly (BufferGeometry shape, BufferAttribute colour, int version)[] rough = new (BufferGeometry, BufferAttribute, int)[Rough.Cells.Length];
            public Wounded dug;
            public Wound wound;
            /// Where this part was wounded and when: the stain spreads from each.
            public readonly List<Soak> soaks = new List<Soak>();
            public double soakedAt;
            public ClothDetail detail;
            /// Handgun holes too small to dig here.
            public Dots dots;
            /// Carved but not made anew yet (see `later` in `Carve`).
            public bool stale;
            public Grid Grid => dug?.Grid ?? built.part.grid;
            public bool Dotted => seg.kind == Segment.Kind.Hips || seg.kind == Segment.Kind.Thigh || seg.kind == Segment.Kind.Knee || seg.kind == Segment.Kind.Shoulder || seg.kind == Segment.Kind.Elbow;
        }
        sealed class Ankle
        {
            public readonly Quaternion turn = new Quaternion();
            public readonly Vector3 axis = new Vector3(1, 0, 0);
            public double sin, cos = 1;
            /// The way back at the heights that `Unbend` looks at (`Way.Back`), for how it is turned now.
            public readonly double[] ak = new double[21], bk = new double[21];
            public void Turned()
            {
                for (var i = 0; i <= 20; i++)
                {
                    double w = WithFoot(ShoeTop + i * Step), a = 1 - w + w * cos, b = w * sin, k = 1 / (a * a + b * b);
                    (ak[i], bk[i]) = (a * k, -b * k);
                }
            }
        }
        const double Step = (ShinEnd - ShoeTop) / 20;

        Look c;
        /// The clothes stay those of the look it was made with; `SetLook` only changes their colours.
        readonly Look madeAs;
        readonly Variant variant;
        readonly bool low;
        readonly float[] palette;
        /// With the pants round the ankles (`SetPants`): underwear on the hips and thighs, bare shins, cloth at the hem.
        float[] downHips, downShins;
        bool Down => downHips != null;
        readonly DataTexture picture;
        readonly PersonPaint material, legMaterial;
        /// By place in `Segment.All`; a lone limb lacks most of them.
        readonly Piece[] parts = new Piece[Segment.All.Length];
        /// The shin and the two shoes. Their matrices are written by hand: they are in no scene.
        readonly Bone[] bones = { new Bone(), new Bone(), new Bone() };
        readonly Ankle left = new Ankle(), right = new Ankle();
        double clock;
        /// Built or healed since the last `Update`.
        bool fresh = true;
        List<Piece> toBake = new List<Piece>();

        public readonly List<Mesh> meshes = new List<Mesh>();
        /// The neck-and-head mesh; null on a lone limb.
        public readonly Mesh head;

        /// `like`: the body this one takes the place of. It is made as finely as that one, whatever the quality is now: those shapes are there, and sculpting
        /// every part anew stopped the picture in which somebody's hat was knocked off.
        public SculptBody(Look look, Bones bones, SculptBody like = null) : this(look, j => bones[j], like?.low) { }
        /// `pivots`: what each part hangs from; null leaves that part out.
        public SculptBody(Look look, Func<Joint, Object3D> pivots, bool? fine = null)
        {
            c = look;
            madeAs = BodyShapes.Copy(look);
            variant = Variant.For(c);
            low = fine ?? BodyShapes.Low;
            var width = BodyShapes.BuildWidth(c.build);
            palette = Palette.Of(c);
            if (None) Undress();
            picture = new DataTexture(new byte[ClothPainter.Width * ClothPainter.Height * 4], ClothPainter.Width, ClothPainter.Height)
            {
                srgb = true, magFilter = Filter.Linear, minFilter = Filter.LinearMipmapLinear, generateMipmaps = true, anisotropy = 4,
            };
            material = BodyPaints.Body(picture);
            legMaterial = BodyPaints.Body(picture);
            var skeleton = new Skeleton(new List<Bone>(bones), new List<Matrix4> { new Matrix4(), new Matrix4(), new Matrix4() });
            for (var i = 0; i < parts.Length; i++)
            {
                var seg = Segment.All[i];
                var pivot = pivots(Bones.Named(seg.name));
                if (pivot == null) continue;
                var built = BodyShapes.Get(seg, variant, low);
                var shape = built.part.mesh;
                var whole = new BufferGeometry();
                whole.SetAttribute("position", built.position);
                whole.SetAttribute("normal", built.normal);
                whole.SetIndex(built.index);
                whole.SetAttribute("color", new BufferAttribute(Dress.Paint(shape.slots, palette), 3));
                if (seg.painted >= 0) Wear(whole, Dress.Cloth(c, seg, shape.position, shape.slots, null, false));
                if (Edges.Of(seg, variant) is { } edge) BodyPaints.Put(whole, "pdEdge", edge.Attribute(shape.slots, palette, null), 4);
                whole.boundingSphere = Ball(built.sphere);
                Mesh mesh;
                if (built.skinIndex != null)
                {
                    whole.SetAttribute("skinIndex", built.skinIndex);
                    whole.SetAttribute("skinWeight", built.skinWeight);
                    var leg = new LegMesh(whole, legMaterial);
                    leg.Bind(skeleton, new Matrix4());
                    leg.boundingSphere = Ball(built.sphere);
                    leg.boundingSphere.radius += 0.12;
                    mesh = leg;
                }
                else mesh = new Mesh(whole, seg.painted >= 0 ? material : seg.kind == Segment.Kind.Neck ? BodyPaints.Head : BodyPaints.Bare);
                var (wide, high) = BodyShapes.ChunkOf(seg.kind, variant.big);
                wide = (seg.kind == Segment.Kind.Spine || seg.kind == Segment.Kind.Hips ? width : 1) * wide;
                mesh.scale.Set(wide, high, wide);
                mesh.castShadow = true;
                mesh.receiveShadow = true;
                pivot.Add(mesh);
                meshes.Add(mesh);
                var p = parts[i] = new Piece { seg = seg, tileKey = seg.TileKey(variant, low), built = built, mesh = mesh, whole = whole };
                // A big head's body is scaled after this: small holes go with it.
                if (p.Dotted) mesh.onBeforeRender = () => p.dots?.Follow();
            }
            Picturize();
            head = parts[(int)Place.Neck]?.mesh;
        }

        enum Place { Hips, Spine, Neck, ShoulderL, ShoulderR, ElbowL, ElbowR, HandL, HandR, HipL, HipR, KneeL, KneeR }
        Piece On(Joint pivot)
        {
            switch (pivot)
            {
                case Joint.Hips: return parts[(int)Place.Hips];
                case Joint.Spine: return parts[(int)Place.Spine];
                case Joint.Neck: return parts[(int)Place.Neck];
                case Joint.ShoulderL: return parts[(int)Place.ShoulderL];
                case Joint.ShoulderR: return parts[(int)Place.ShoulderR];
                case Joint.ElbowL: return parts[(int)Place.ElbowL];
                case Joint.ElbowR: return parts[(int)Place.ElbowR];
                case Joint.HandL: return parts[(int)Place.HandL];
                case Joint.HandR: return parts[(int)Place.HandR];
                case Joint.HipL: return parts[(int)Place.HipL];
                case Joint.HipR: return parts[(int)Place.HipR];
                case Joint.KneeL: return parts[(int)Place.KneeL];
                case Joint.KneeR: return parts[(int)Place.KneeR];
                default: return null;
            }
        }
        static Sphere Ball(Sphere s) => new Sphere(s.center.Clone(), s.radius);

        // ---- colours -------------------------------------------------------------------------------------

        /// Trousers the colour of the skin mean none.
        bool None => !c.bare && c.bottom == c.skin;
        void Undress()
        {
            var (hips, shins) = ((float[])palette.Clone(), (float[])palette.Clone());
            var cloth = new Color((double)boxers[c.Seed % (uint)boxers.Length]);
            foreach (var slot in new[] { Slot.Bottom, Slot.BottomSeam, Slot.BottomHem })
                (hips[slot * 3], hips[slot * 3 + 1], hips[slot * 3 + 2]) = ((float)cloth.r, (float)cloth.g, (float)cloth.b);
            foreach (var slot in new[] { Slot.Bottom, Slot.BottomSeam }) Array.Copy(palette, Slot.Skin * 3, shins, slot * 3, 3);
            if (None) foreach (var slot in new[] { Slot.BottomHem, Slot.Stitch }) Array.Copy(palette, Slot.Skin * 3, shins, slot * 3, 3);
            (downHips, downShins) = (hips, shins);
        }
        /// The colours a part is painted with.
        float[] ColorsOf(Segment seg)
        {
            if (!Down) return palette;
            switch (seg.kind)
            {
                case Segment.Kind.Hips:
                case Segment.Kind.Thigh: return downHips;
                case Segment.Kind.Knee: return downShins;
                default: return palette;
            }
        }

        static void Wear(BufferGeometry g, (byte[] cloth, byte[] paint) w)
        {
            g.SetAttribute("pdCloth4", new BufferAttribute(BodyPaints.Floats(w.cloth, true), 4));
            g.SetAttribute("pdPaint", new BufferAttribute(BodyPaints.Floats(w.paint, false), 4));
        }

        /// The clothes' picture in the colours they have now. A passer-by in clothes nobody has worn yet walks in with the parts that are ready, and
        /// gets the others one at a time (`Update`): all at once is a hitch.
        /// `more`: only what was waiting, the rest is there already.
        void Picturize(bool more = false)
        {
            var data = picture.source.data;
            var some = more ? toBake.ToArray() : parts;
            toBake = new List<Piece>();
            float[] of = null;
            byte[] colours = null;
            foreach (var p in some)
            {
                if (p == null || p.seg.painted < 0) continue;
                if (!BodyShapes.TryTile(p.tileKey, out var tile)) { toBake.Add(p); continue; }
                if (tile == null) continue;
                var mine = ColorsOf(p.seg);
                if (of != mine) colours = ClothPainter.Colours(of = mine);
                var row = ClothPainter.RowOf(p.seg);
                ClothPainter.Colour(p.seg, tile, colours, (pixels, from, place) => Buffer.BlockCopy(pixels, from, data, place, row));
            }
            picture.needsUpdate = true;
        }
        void Repaint()
        {
            Picturize();
            foreach (var p in parts)
            {
                if (p == null) continue;
                var shape = p.built.part.mesh;
                if (p.seg.painted >= 0) Wear(p.whole, Dress.Cloth(c, p.seg, shape.position, shape.slots, null, Down));
                BodyPaints.Put(p.whole, "color", Dress.Paint(shape.slots, ColorsOf(p.seg)), 3);
                var edge = Edges.Of(p.seg, variant);
                if (edge != null) BodyPaints.Put(p.whole, "pdEdge", edge.Attribute(shape.slots, palette, null), 4);
                var w = p.wound;
                if (w == null) continue;
                BodyPaints.Put(w.geo, "color", w.color = Dress.Paint(w.slots, ColorsOf(p.seg)), 3);
                if (edge != null) BodyPaints.Put(w.geo, "pdEdge", edge.Attribute(w.slots, palette, null), 4);
                if (p.seg.painted >= 0) Clothe(p, w);
                Stain(p);
            }
        }
        void Clothe(Piece p, Wound w)
        {
            var worn = Dress.Cloth(c, p.seg, w.position, w.slots, p.built.part.grid, Down);
            w.paint = worn.paint;
            Wear(w.geo, worn);
        }

        /// Its clothes in other colours.
        public void SetLook(Look look)
        {
            c = look;
            Array.Copy(Palette.Of(look), palette, palette.Length);
            if (Down || None) Undress();
            Repaint();
        }
        /// Pants round the ankles (the K9 had them), or back up.
        public void SetPants(bool down)
        {
            var show = down || None;
            if (show == Down) return;
            if (show) Undress();
            else downHips = downShins = null;
            Repaint();
        }

        // ---- wounds --------------------------------------------------------------------------------------

        static bool Flows(Piece p) => ClothDetail.Supports(p.soaks.Count) && p.seg.kind == Segment.Kind.Spine;
        static readonly Vector3 below = new Vector3();
        static readonly Quaternion turned = new Quaternion();
        /// The world's down in this part's own space.
        static Vector3 DownOf(Piece p) => below.Set(0, -1, 0).ApplyQuaternion(p.mesh.WorldTurn(turned).Invert());

        void Remesh(Piece p)
        {
            p.stale = false;
            p.dug.Remake();
            var data = p.dug.mesh;
            var geo = new BufferGeometry();
            geo.SetAttribute("position", new BufferAttribute(data.position, 3));
            geo.SetAttribute("normal", new BufferAttribute(data.normal, 3));
            geo.SetIndex(Built.Corners(data.index));
            var w = new Wound { geo = geo, slots = data.slots, position = data.position, color = Dress.Paint(data.slots, ColorsOf(p.seg)) };
            geo.SetAttribute("color", new BufferAttribute(w.color, 3));
            if (Edges.Of(p.seg, variant) is { } edge) BodyPaints.Put(geo, "pdEdge", edge.Attribute(data.slots, palette, null), 4);
            if (p.seg.painted >= 0) Clothe(p, w);
            if (p.seg.kind == Segment.Kind.Knee)
            {
                var (index, weight) = PaidLeave.Sculpting.Shapes.Ankle(data.position, p.seg.side, p.mesh.scale.y, p.mesh.scale.x);
                geo.SetAttribute("skinIndex", new BufferAttribute(BodyPaints.Floats(index, false), 4));
                geo.SetAttribute("skinWeight", new BufferAttribute(weight, 4));
            }
            geo.boundingSphere = Ball(p.built.sphere);
            p.wound?.geo.Dispose();
            p.wound = w;
            if (Flows(p))
            {
                p.detail ??= new ClothDetail(material);
                geo.SetAttribute("pdMask", new BufferAttribute(Dress.Mask(data.slots), 1));
                p.mesh.material = p.detail.material;
            }
            else if (p.detail != null)
            {
                p.mesh.material = material; // only ever a trunk
                p.detail.material.Dispose();
                p.detail = null;
            }
            p.mesh.geometry = geo;
            Stain(p);
        }

        /// Paints the spreading stains onto a wounded part's fresh colours as they stand at `clock`.
        void Stain(Piece p)
        {
            var w = p.wound;
            if (w == null || p.soaks.Count == 0) return;
            if (p.detail != null)
            {
                p.detail.Update(p.soaks, clock, DownOf(p));
                p.soakedAt = clock;
                return;
            }
            var bloody = w.paint ?? new byte[w.slots.Length / 3 * 4];
            var down = DownOf(p);
            Carver.Soak(w.color, w.position, w.slots, p.soaks, ColorsOf(p.seg), clock, down.x, down.y, down.z, p.mesh.scale.y / p.mesh.scale.x, bloody);
            if (Edges.Of(p.seg, variant) is { } edge) BodyPaints.Put(w.geo, "pdEdge", edge.Attribute(w.slots, ColorsOf(p.seg), bloody), 4);
            if (w.paint != null)
            {
                var wet = w.geo.GetAttribute("pdPaint");
                BodyPaints.Floats(bloody, false, wet.array);
                wet.needsUpdate = true;
            }
            w.geo.attributes.color.needsUpdate = true;
            p.soakedAt = clock;
        }

        /// Call each picture with the clock (seconds): clothing round a fresh wound darkens outward.
        public void Update(double t)
        {
            clock = t;
            if (toBake.Count > 0)
            {
                var some = false;
                foreach (var p in toBake) some |= BodyShapes.HasTile(p.tileKey);
                if (some) Picturize(true);
                else if (!(BodyShapes.Painter?.Invoke(madeAs, low) ?? false) && BodyShapes.Now() - BodyShapes.bakedAt > 30)
                {
                    BodyShapes.Tile(toBake[0].seg, variant, low);
                    Picturize(true);
                    BodyShapes.bakedAt = BodyShapes.Now();
                }
            }
            // One a picture: a round in the belly can reach four parts, and doing them all at once is a hitch.
            // A body just built or just healed (the video jumped to another moment) gets all its holes now.
            foreach (var p in parts)
                if (p != null && p.stale)
                {
                    Remesh(p);
                    if (!fresh) break;
                }
            fresh = false;
            foreach (var p in parts)
            {
                if (p == null) continue;
                if (p.dots != null) p.dots.Update(t, DownOf(p));
                if (p.wound == null || p.soaks.Count == 0) continue;
                if (p.detail != null)
                {
                    Stain(p);
                    continue;
                }
                var newest = p.soaks[p.soaks.Count - 1].t0;
                // Resolve the first second more often and catch a seek past the final picture.
                var spreading = t - newest < SoakSeconds + 0.6;
                var interval = t - newest < 1.2 ? 0.125 : 0.32;
                if (!(spreading && Math.Abs(t - p.soakedAt) >= interval) && !(t >= newest + SoakSeconds && p.soakedAt < newest + SoakSeconds)) continue;
                BodyPaints.Put(p.wound.geo, "color", p.wound.color = Dress.Paint(p.wound.slots, ColorsOf(p.seg)), 3);
                Stain(p);
            }
        }

        /// Tears a ragged crater out of the part on `pivot`: `hit` is in that joint's space (rig units), `radius` in metres. The same seed always digs
        /// the same hole. With `later` the surface is made anew on the next carve without it (or the next `Update`), so a shot's several craters cost
        /// one instead of five.
        public void Carve(Joint pivot, Vector3 hit, double radius, double seed, bool later = false)
        {
            var p = On(pivot);
            if (p == null) return;
            double x = hit.x, y = hit.y, z = hit.z;
            // The hole is dug in the straight leg: a hit on a turned foot is turned back first.
            if (BentAt(p) != null) (x, y, z) = Straighten(p, x, y, z);
            // A widened part's mesh is scaled: dig where the hit is in the mesh's own space.
            double sx = p.mesh.scale.x, sy = p.mesh.scale.y;
            (x, y, z) = (x / sx, y / sy, z / sx);
            if (radius < DotMax && p.Dotted && p.dug == null)
            {
                if (p.dots == null)
                {
                    p.dots = new Dots(BodyPaints.Body(picture), p.mesh.scale);
                    p.mesh.material = p.dots.material;
                }
                p.dots.Add(spot.Set(x, y, z), radius, clock);
                return;
            }
            p.dug ??= new Wounded(p.built.part, variant);
            // A stain is as big as its hole, the same on a part that is drawn wider than the trunk.
            var size = Math.Min(1, 0.3 + radius * 9) * Math.Min(1, BodyShapes.SpineWide / sx);
            var same = -1;
            for (var i = 0; i < p.soaks.Count && same < 0; i++) if (J.Hypot(p.soaks[i].x - x, p.soaks[i].y - y, p.soaks[i].z - z) < 0.05) same = i;
            if (same >= 0)
            {
                var k = p.soaks[same];
                k.size = Math.Max(k.size, size);
                p.soaks[same] = k;
            }
            else p.soaks.Add(new Soak { x = x, y = y, z = z, t0 = clock, size = size });
            var t0 = BodyShapes.Now();
            var thin = p.seg.kind == Segment.Kind.Neck || p.seg.kind == Segment.Kind.Spine ? 1 : 1 / sx;
            p.dug.Dig(x, y, z, radius / Rig.Scale / sx, seed, sy / sx, thin);
            if (later) p.stale = true;
            else Remesh(p);
            BodyShapes.Carved(BodyShapes.Now() - t0);
        }
        static readonly Vector3 spot = new Vector3();

        /// Untouched again everywhere.
        public void Heal()
        {
            fresh = true;
            foreach (var p in parts)
            {
                if (p == null) continue;
                // Also when it is dug but not drawn yet, or the hole would come back on the next `Update`.
                p.dug = null;
                p.stale = false;
                p.soaks.Clear();
                if (p.dots != null)
                {
                    p.dots.material.Dispose();
                    p.dots = null;
                    p.mesh.material = p.built.skinIndex != null ? legMaterial : material;
                }
                if (p.wound == null) continue;
                p.mesh.geometry = p.whole;
                if (p.detail != null)
                {
                    p.detail.material.Dispose();
                    p.detail = null;
                    p.mesh.material = material; // only ever a trunk
                }
                p.wound.geo.Dispose();
                p.wound = null;
            }
        }
        /// Number of parts with holes in them.
        public int Carved()
        {
            var n = 0;
            foreach (var p in parts) if (p != null && (p.wound != null || p.dots != null)) n++;
            return n;
        }
        public int Triangles()
        {
            var n = 0;
            foreach (var p in parts) if (p != null) n += (p.wound != null ? p.wound.geo.index : p.built.index).count / 3;
            return n;
        }

        // ---- the ankle -----------------------------------------------------------------------------------
        // The shin and the shoe are one shape. The shoe turns on the ankle; the trouser leg between them bends.

        static readonly Matrix4 step = new Matrix4();
        /// Turns a shoe on its ankle: `turn` is the foot against the shin.
        public void SetAnkle(bool onLeft, Quaternion turn)
        {
            var a = onLeft ? left : right;
            var leg = parts[(int)(onLeft ? Place.KneeL : Place.KneeR)];
            if (leg == null || (a.turn.x == turn.x && a.turn.y == turn.y && a.turn.z == turn.z && a.turn.w == turn.w)) return;
            a.turn.Copy(turn);
            var half = J.Hypot(turn.x, turn.y, turn.z);
            if (half > 1e-9) a.axis.Set(turn.x / half, turn.y / half, turn.z / half);
            a.sin = 2 * half * turn.w;
            a.cos = 1 - 2 * half * half;
            a.Turned();
            double x = leg.mesh.scale.x, y = leg.mesh.scale.y;
            // Bent as it is drawn: out of the mesh's own squashed space, round the ankle, and back into it.
            bones[onLeft ? 1 : 2].matrixWorld.MakeScale(1 / x, 1 / y, 1 / x)
                .Times(step.MakeTranslation(0, AnkleY, 0))
                .Times(step.MakeRotationFromQuaternion(turn))
                .Times(step.MakeTranslation(0, -AnkleY, 0))
                .Times(step.MakeScale(x, y, x));
        }
        /// The ankle a part bends at, or null while it is straight.
        Ankle BentAt(Piece p)
        {
            if (p.seg.kind != Segment.Kind.Knee) return null;
            var a = p.seg.side == 1 ? left : right;
            return Math.Abs(a.sin) + 1 - a.cos > 1e-4 ? a : null;
        }

        /// The way back out of a bend for one spot. The skin at a height goes `w` of the way with the shoe, and for a known `w` the way back is
        /// exact, so only the height has to be looked for.
        readonly struct Way
        {
            readonly double px, py, pz, ux, uy, uz, cx, cy, cz, along, sin, cos;
            public Way(double x, double y, double z, Ankle a)
            {
                (px, py, pz, ux, uy, uz, sin, cos) = (x, y - AnkleY, z, a.axis.x, a.axis.y, a.axis.z, a.sin, a.cos);
                along = px * ux + py * uy + pz * uz;
                (cx, cy, cz) = (uy * pz - uz * py, uz * px - ux * pz, ux * py - uy * px);
            }
            public (double x, double y, double z) Back(double w)
            {
                double a = 1 - w + w * cos, b = w * sin, k = 1 / (a * a + b * b), ak = a * k, bk = -b * k;
                double x = px + ux * -along, y = py + uy * -along, z = pz + uz * -along;
                x = x * ak + cx * bk;
                y = y * ak + cy * bk;
                z = z * ak + cz * bk;
                return (x + ux * along, y + uy * along + AnkleY, z + uz * along);
            }
            public double High(double w)
            {
                var (_, y, z) = Back(w);
                return AsHigh(y, z);
            }
            public double Miss(double y) => High(WithFoot(y)) - y;
            /// The same at the `i`th of the heights.
            public double Miss(Ankle at, int i)
            {
                double ak = at.ak[i], bk = at.bk[i];
                double y = (py + uy * -along) * ak + cy * bk, z = (pz + uz * -along) * ak + cz * bk;
                return AsHigh(y + uy * along + AnkleY, z + uz * along) - (ShoeTop + i * Step);
            }
        }
        static readonly (double x, double y, double z)[] found = new (double, double, double)[22];
        /// The spots on the straight leg that the bend brings to this one: one, or a few in the crease. Says how many are in `found`.
        static int Unbend(double x, double y, double z, Ankle a)
        {
            var way = new Way(x, y, z, a);
            var n = 0;
            if (AsHigh(y, z) >= ShinEnd) found[n++] = (x, y, z);
            if (way.High(1) <= ShoeTop) found[n++] = way.Back(1);
            const double step = Step;
            var was = way.Miss(a, 0);
            for (var i = 1; i <= 20; i++)
            {
                double lo = ShoeTop + (i - 1) * step, hi = lo + step, now = way.Miss(a, i);
                if (was > 0 != now > 0)
                {
                    for (var k = 0; k < 12; k++)
                    {
                        var mid = (lo + hi) / 2;
                        if (way.Miss(mid) > 0 == was > 0) lo = mid;
                        else hi = mid;
                    }
                    found[n++] = way.Back(WithFoot(hi));
                }
                was = now;
            }
            return n;
        }
        /// The distance to the surface at the grid point nearest to a spot; outside the grid, how far outside too.
        static double RoughDepth(Grid g, double x, double y, double z)
        {
            int Near(double v, double o, int n) => (int)Math.Max(0, Math.Min(n - 1, Math.Floor((v - o) / g.cell + 0.5)));
            int i = Near(x, g.ox, g.nx), j = Near(y, g.oy, g.ny), k = Near(z, g.oz, g.nz);
            var gone = J.Hypot(x - g.ox - i * g.cell, y - g.oy - j * g.cell, z - g.oz - k * g.cell);
            return g.d[(j * g.nz + k) * g.nx + i] + (gone > g.cell ? gone : 0);
        }
        /// The one of those that is deepest in the leg, or nearest to it.
        (double x, double y, double z) Straighten(Piece p, double x, double y, double z)
        {
            var bend = BentAt(p);
            if (bend == null) return (x, y, z);
            double sx = p.mesh.scale.x, sy = p.mesh.scale.y, best = double.PositiveInfinity;
            var n = Unbend(x, y, z, bend);
            for (var i = 0; i < n; i++)
            {
                var v = found[i];
                var d = RoughDepth(p.Grid, v.x / sx, v.y / sy, v.z / sx);
                if (d < best) (best, x, y, z) = (d, v.x, v.y, v.z);
            }
            return (x, y, z);
        }

        // ---- asking about it -----------------------------------------------------------------------------

        /// The head and the material slots of its corners as they stand, for the drawn face, and the same of the untouched one.
        public (Mesh mesh, float[] slots, BufferGeometry whole, float[] wholeSlots) FaceHead()
        {
            var p = parts[(int)Place.Neck];
            return (p.mesh, p.wound?.slots ?? p.built.part.mesh.slots, p.whole, p.built.part.mesh.slots);
        }
        /// Where a spot on the leg as it is drawn now sits on the straight leg; other parts give it back as it is.
        public Vector3 Straight(Joint pivot, Vector3 at)
        {
            var p = On(pivot);
            if (p == null) return new Vector3(at.x, at.y, at.z);
            var (x, y, z) = Straighten(p, at.x, at.y, at.z);
            return new Vector3(x, y, z);
        }
        /// How much bigger than sculpted a part is drawn (sideways, up).
        public (double wide, double high) ScaleOf(Joint pivot)
        {
            var p = On(pivot);
            return p != null ? (p.mesh.scale.x, p.mesh.scale.y) : (1, 1);
        }
        /// The colour at a spot on the untouched part on `pivot` (its clothes, shoe or skin), or null off the body.
        public Color ColorAt(Joint pivot, Vector3 at)
        {
            var p = On(pivot);
            if (p == null) return null;
            var (x, y, z) = Straighten(p, at.x, at.y, at.z);
            var g = p.built.part.grid;
            double sx = p.mesh.scale.x, sy = p.mesh.scale.y;
            int i = J.Round((x / sx - g.ox) / g.cell), j = J.Round((y / sy - g.oy) / g.cell), k = J.Round((z / sx - g.oz) / g.cell);
            // The nearest corner just under the skin: the ones outside it carry no colour of their own.
            int best = -1, near = 1000000000;
            for (var b = j - 2; b <= j + 2; b++)
                for (var d = k - 2; d <= k + 2; d++)
                    for (var a = i - 2; a <= i + 2; a++)
                    {
                        if (a < 0 || b < 0 || d < 0 || a >= g.nx || b >= g.ny || d >= g.nz) continue;
                        int n = (b * g.nz + d) * g.nx + a, far = (a - i) * (a - i) + (b - j) * (b - j) + (d - k) * (d - k);
                        if (g.d[n] < 0 && far < near) (near, best) = (far, n);
                    }
            if (best < 0) return null;
            var s = g.slot[best] * 3;
            var pal = ColorsOf(p.seg);
            return new Color(pal[s], pal[s + 1], pal[s + 2]);
        }
        /// How far a spot is from the skin of the part on `pivot`, in rig units (negative inside it).
        public double Depth(Joint pivot, Vector3 at)
        {
            var p = On(pivot);
            if (p == null) return 1;
            double sx = p.mesh.scale.x, sy = p.mesh.scale.y;
            var g = p.Grid;
            var bend = BentAt(p);
            if (bend != null)
            {
                // Turned back it is never nearer to the ankle than it is now, and just as far along the line the foot turns on.
                // So what is further out than the corners of the leg's box stays outside it.
                double lx = g.ox * sx, ly = g.oy * sy - AnkleY, lz = g.oz * sx, hx = lx + (g.nx - 1) * g.cell * sx, hy = ly + (g.ny - 1) * g.cell * sy, hz = lz + (g.nz - 1) * g.cell * sx;
                double mx = at.x, my = at.y - AnkleY, mz = at.z, fx = J.Max(-lx, hx), fy = J.Max(-ly, hy), fz = J.Max(-lz, hz);
                var u = bend.axis;
                double along = mx * u.x + my * u.y + mz * u.z;
                double least = J.Min(lx * u.x, hx * u.x) + J.Min(ly * u.y, hy * u.y) + J.Min(lz * u.z, hz * u.z), most = J.Max(lx * u.x, hx * u.x) + J.Max(ly * u.y, hy * u.y) + J.Max(lz * u.z, hz * u.z);
                if (along < least - 1e-9 || along > most + 1e-9 || mx * mx + my * my + mz * mz > fx * fx + fy * fy + fz * fz + 1e-9) return Math.Min(sx, sy);
            }
            var (x, y, z) = Straighten(p, at.x, at.y, at.z);
            return g.At(x / sx, y / sy, z / sx) * Math.Min(sx, sy);
        }

        /// Walks a ray (joint space, rig units) through the part on `pivot` as it stands now: where it first goes in and where it comes out again
        /// (either may be null).
        public (Vector3 enter, Vector3 exit) Probe(Joint pivot, Vector3 from, Vector3 dir, double maxDist)
        {
            var p = On(pivot);
            if (p == null) return (null, null);
            var ray = new Ray { g = p.Grid, bend = BentAt(p), sx = p.mesh.scale.x, sy = p.mesh.scale.y, ox = from.x, oy = from.y, oz = from.z, dx = dir.x, dy = dir.y, dz = dir.z };
            if (ray.bend != null) return ray.Bent(maxDist);
            // (Straight: walked in the mesh's own space.)
            (ray.ox, ray.oy, ray.oz) = (ray.ox / ray.sx, ray.oy / ray.sy, ray.oz / ray.sx);
            (ray.dx, ray.dy, ray.dz) = (ray.dx / ray.sx, ray.dy / ray.sy, ray.dz / ray.sx);
            var r = ray.Walk(maxDist);
            var size = p.mesh.scale;
            r.enter?.Set(r.enter.x * size.x, r.enter.y * size.y, r.enter.z * size.x);
            r.exit?.Set(r.exit.x * size.x, r.exit.y * size.y, r.exit.z * size.x);
            return r;
        }
        struct Ray
        {
            public Grid g;
            public Ankle bend;
            public double sx, sy, ox, oy, oz, dx, dy, dz;
            Vector3 Spot(double t) => new Vector3(ox + dx * t, oy + dy * t, oz + dz * t);
            double At(double t) => g.At(ox + dx * t, oy + dy * t, oz + dz * t);
            double Refine(double lo, double hi)
            {
                for (var n = 0; n < 5; n++)
                {
                    var mid = (lo + hi) / 2;
                    if (At(mid) < 0 == At(hi) < 0) hi = mid;
                    else lo = mid;
                }
                return (lo + hi) / 2;
            }
            /// `probeGrid` in carve.ts.
            public (Vector3 enter, Vector3 exit) Walk(double most)
            {
                var step = g.cell * 0.5;
                double? enter = null;
                var before = At(0);
                if (before < 0) enter = 0;
                for (var t = step; t <= most; t += step)
                {
                    var d = At(t);
                    if (enter == null && d < 0 && before >= 0) enter = Refine(t - step, t);
                    else if (enter != null && d >= 0 && before < 0) return (Spot(enter.Value), Spot(Refine(t - step, t)));
                    before = d;
                }
                return (enter == null ? null : Spot(enter.Value), null);
            }

            bool Inside(double t)
            {
                var n = Unbend(ox + dx * t, oy + dy * t, oz + dz * t, bend);
                for (var i = 0; i < n; i++) if (g.At(found[i].x / sx, found[i].y / sy, found[i].z / sx) < 0) return true;
                return false;
            }
            Vector3 Edge(double lo, double hi, bool inAtHi)
            {
                for (var n = 0; n < 5; n++)
                {
                    var mid = (lo + hi) / 2;
                    if (Inside(mid) == inAtHi) hi = mid;
                    else lo = mid;
                }
                return Spot((lo + hi) / 2);
            }
            /// A straight ray is a curve through the straight leg: walk it as drawn and turn each spot back.
            public (Vector3 enter, Vector3 exit) Bent(double most)
            {
                var step = g.cell * 0.5;
                var enter = Inside(0) ? Spot(0) : null;
                for (var t = step; t <= most; t += step)
                {
                    if (Inside(t) == (enter != null)) continue;
                    var at = Edge(t - step, t, enter == null);
                    if (enter != null) return (enter, at);
                    enter = at;
                }
                return (enter, null);
            }
        }

        /// Frees what this body alone holds on the graphics card, apart from its shapes.
        public void Dispose()
        {
            picture.Dispose();
            material.Dispose();
            legMaterial.Dispose();
            foreach (var p in parts)
            {
                p?.dots?.material.Dispose();
                if (p != null) foreach (var r in p.rough) r.shape?.Dispose();
            }
        }

        bool covered, sleeved;
        /// Inside something closed from the neck to the wrists and the shoes: nobody sees what is under it, so it isn't drawn.
        /// `far`: from there nobody sees into the sleeves either.
        public void Cover(bool on, bool far = false)
        {
            if (on == covered && !on) return;
            if (on && far != sleeved || !on && sleeved)
            {
                sleeved = on && far;
                foreach (var i in new[] { Place.ElbowL, Place.ElbowR }) if (parts[(int)i] is { } p) p.mesh.visible = !sleeved;
            }
            covered = on;
            for (var i = 0; i < parts.Length; i++)
                if (parts[i] is { } p && (Place)i is not (Place.Neck or Place.HandL or Place.HandR or Place.ElbowL or Place.ElbowR)) p.mesh.visible = !on;
        }

        /// How roughly the whole parts are drawn: 0 as they are, 1 and 2 for further and further away. False: some are still to be made (`made` says
        /// how many may be made now), and are drawn finer until then. A part with a hole in it stays as it is.
        public bool SetRough(int level, ref int made)
        {
            var all = true;
            foreach (var p in parts)
            {
                if (p == null || !p.mesh.visible) continue;
                if (level == 0) { p.whole.instead = null; continue; }
                var had = p.rough[level - 1];
                var colour = p.whole.GetAttribute("color");
                if (had.shape == null || had.colour != colour || had.version != colour.version)
                {
                    // Somebody new waits for it (`made` has no end then); the others stay finer until it is there.
                    if (made <= 0 || made < 1000 && !Rough.Has(p.built, level - 1)) { all = false; continue; }
                    made--;
                    had.shape?.Dispose();
                    p.rough[level - 1] = had = (Rough.Of(p.built, level - 1).Worn(p.whole), colour, colour.version);
                }
                p.whole.instead = had.shape;
            }
            return all;
        }
    }
}
