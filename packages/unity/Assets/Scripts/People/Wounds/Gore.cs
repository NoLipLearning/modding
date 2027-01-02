// Was render/gore.ts, with the look the game has had since the bullet holes were settled: `goreStyle()` "now" and `holeStyle()` "pro".
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.Sculpting;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using PaidLeave.Views;

namespace PaidLeave.People
{
    using Vector3 = PaidLeave.Three.Vector3;
    using Js = PaidLeave.Town.Js;
    using Line = PaidLeave.Three.Line;
    using Mesh = PaidLeave.Three.Mesh;
    using Hit = PaidLeave.Sim.Hit;

    /// Blood, wounds, bullet marks and what flies off. Every number and every throw of the dice is the old one, so a friend's screen and the
    /// video show the same mess.
    public sealed class Gore : IGore
    {
        static readonly Vector3 FORWARD = new Vector3(0, 0, 1);
        /// A handgun's hole in and out (m), and how much each further round in the same place opens it.
        const double PistolIn = 0.018, PistolOut = 0.032, PistolGrow = 0.45;
        /// The eye line in the neck's space, for the head as sculpted.
        const double HeadEyeY = 1.82 + 0.013 - 1.65 - 0.003 * 1.22;
        /// Chunks out of one body: by one shot, and ever.
        const int ChunksShot = 6, ChunksBody = 24;
        /// The widest a shotgun or a rifle opens a body (m, from the middle). It was 0.13: that took out too much.
        const double Widest = 0.1;
        const int WallMarks = 160;
        static readonly double B = SkeletonRules.BODY_SCALE;

        /// What there is to remember about one body.
        sealed class Hurt
        {
            /// Where it was wounded (the exit side), to start a pool under the lowest one.
            public readonly List<WoundSpot> spots = new List<WoundSpot>();
            /// Where it has been hit, so a second round in the same place opens the wound.
            public readonly List<(Joint at, Vector3 p, bool big)> hits = new List<(Joint, Vector3, bool)>();
            /// The last place it was hit (the way in), for the dressing to go on.
            public AidSpot aid;
            /// The pool that waits until it lies still.
            public (double size, double bleed)? pending;
            public bool carved;
            /// Chunks blown out of it, all in all and by the shot fired at `at` (a shotgun's pellets are one shot).
            public int chunks, now;
            public double at = -1;
        }
        /// A wound that keeps squirting for a couple of seconds.
        sealed class Spurt { public IPerson owner; public Joint joint; public Vector3 local, dir; public double left, next; public uint seed; public int pulses; }

        readonly Object3D scene;
        readonly Func<double> amount;
        readonly Func<Object3D> level;
        readonly Func<Vector3> eye;
        readonly LensDrops lens = new LensDrops();
        readonly FabricFlecks threads;
        readonly Flecks flecks;
        readonly MeshToonMaterial blood, rim;
        readonly Material hole = new MeshBasicMaterial { color = 0x050505, polygonOffset = true, polygonOffsetFactor = -2 };
        readonly List<BufferGeometry> blobs = Liquid.SplashBlobs();
        readonly BufferGeometry disc = new CircleGeometry(1, 12), jagged = new CircleGeometry(1, 14), strip = new PlaneGeometry(1, 1).Translate(0, -0.5, 0);
        readonly BloodTrail trail;
        readonly BloodPools pools;
        readonly BloodSplats splats;
        readonly AidScene aid;
        readonly Lumps lumps;
        readonly Impacts impacts;
        readonly PelletTrails trails = new PelletTrails();
        readonly InstancedMesh pellets;
        readonly Dictionary<IPerson, Hurt> bodies = new Dictionary<IPerson, Hurt>();
        readonly List<Mesh> holes = new List<Mesh>(), wall = new List<Mesh>();
        readonly List<(Line l, double life)> wires = new List<(Line, double)>();
        readonly List<Spurt> spurts = new List<Spurt>();
        int wallHead, carves;
        /// When the last thing happened and how often it has bled since: the dice for the drops, the same for a friend who joined late.
        double moment;
        int bursts;

        /// `amount`: the gore setting. `level`: what is on show, for bullets to find what they hit. `solids`: its solid boxes with the
        /// ceilings, for what flies off to land on. `flecks`: the ones that FlecksUnity.cs draws.
        public Gore(Object3D scene, Func<double> amount, Func<Object3D> level, Func<Vector3> eye, Func<IReadOnlyList<Box>> solids, Flecks flecks)
        {
            (this.scene, this.amount, this.level, this.eye, this.flecks) = (scene, amount, level, eye, flecks);
            blood = Liquid.LiquidMaterial(new Color(Liquid.LIQUID.blood.pool));
            rim = Style.ToonUnique(new ToonOpts { color = 0x4a0a08, raw = true, roughness = 0.55, polygonOffset = true, polygonOffsetFactor = -2 });
            // An exit wound's torn edge: a circle with every other rim point pulled in.
            var j = jagged.attributes.position;
            for (var i = 1; i < j.count; i += 2) j.SetXY(i, j.GetX(i) * 0.62, j.GetY(i) * 0.62);
            threads = new FabricFlecks(scene);
            trail = new BloodTrail(scene, blobs[0], blood, amount);
            pools = new BloodPools(scene, blood);
            aid = new AidScene(scene);
            var chips = new FleckChips(flecks, solids);
            lumps = new Lumps(scene, chips, (p, dir) =>
            {
                var root = level();
                var met = root == null ? null : Impacts.Probe(root, p, dir);
                return met != null && Math.Abs(met.normal.y) < 0.5 ? met.point : null;
            });
            impacts = new Impacts(scene, level, chips);
            pellets = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial { color = 0xffa52e, fog = false, toneMapped = false }, trails.Matrices.Length / 16) { frustumCulled = false };
            scene.Add(pellets);
            ShowPellets();
            splats = new BloodSplats(scene, 240, blobs, Liquid.SplashStreak(), blood);
        }

        public float[] Lens => lens.Data;
        public bool Aiding() => aid.Time > 0;

        Hurt Of(IPerson h)
        {
            if (!bodies.TryGetValue(h, out var b)) bodies[h] = b = new Hurt();
            return b;
        }

        static Vector3 V(IVec3OrXZ v) => ((Vec3)v).At();
        /// `(hash32(...) % of) / of`.
        static double Part(uint of, params double[] n) => Liquid.Hash32(n) % of / (double)of;

        void ShowPellets()
        {
            Array.Copy(trails.Matrices, pellets.instanceMatrix.array, trails.Matrices.Length);
            pellets.instanceMatrix.needsUpdate = true;
        }

        // ---- What comes back clean ----

        public void Reset()
        {
            splats.Reset();
            foreach (var m in wall) m.visible = false;
            spurts.Clear();
            pools.Reset();
            trail.Reset();
            lens.Reset();
            threads.Reset();
            aid.Reset();
            foreach (var m in holes) m.RemoveFromParent();
            holes.Clear();
            foreach (var (l, _) in wires) DropWire(l);
            wires.Clear();
            bursts = 0;
            foreach (var p in bodies) if (p.Value.carved) p.Key.Heal();
            bodies.Clear();
            carves = 0;
            lumps.Reset();
            impacts.Reset();
            trails.Reset();
            ShowPellets();
        }

        /// How many rounds left their mark on this body.
        public int Hits(IPerson h) => Of(h).hits.Count;
        /// Marks on walls and things.
        public int Marks => impacts.Count;

        public void Mend(IPerson h)
        {
            var root = h.Bones[Joint.Root];
            spurts.RemoveAll(s => s.owner == h);
            holes.RemoveAll(m =>
            {
                Object3D p = m.parent;
                while (p != null && p != root) p = p.parent;
                if (p == null) return false;
                m.RemoveFromParent();
                return true;
            });
            if (!bodies.TryGetValue(h, out var b)) return;
            bodies.Remove(h);
            if (b.carved) h.Heal();
        }

        void DropWire(Line l)
        {
            scene.Remove(l);
            l.geometry.Dispose();
            l.material.Dispose();
        }

        // ---- Blood ----

        /// `turn` and `stretch` make a streak that points the way the blood was flying.
        void Splat(double x, double z, double s, double? turn = null, double stretch = 1)
        {
            if (amount() != 0) splats.Add(x, z, s, turn, stretch);
        }

        void Emit(Vector3 p, Vector3 d, double n, double speed) => Emit(p, d, n, speed, Liquid.Hash32(moment, bursts++));
        void Emit(Vector3 p, Vector3 d, double n, double speed, uint dice)
        {
            var many = (int)Js.Round(n * amount());
            if (many > 0) impacts.chips.Blood(p, d, many, speed, dice);
        }

        Mesh WallMark(BufferGeometry shape)
        {
            Mesh m;
            if (wall.Count < WallMarks)
            {
                wall.Add(m = new Mesh(shape, blood));
                scene.Add(m);
            }
            else m = wall[wallHead++ % wall.Count];
            m.geometry = shape;
            m.visible = true;
            return m;
        }

        /// Drops that came down: a streak on the ground, a dot with a run under it on a wall.
        void CameDown()
        {
            var looks = 0;
            foreach (var l in impacts.chips.Landed())
            {
                var at = l.at;
                if (l.n.y > 0.5)
                {
                    // On a table or a car it would show on the ground below.
                    if (at.y > Terrain.GroundY(at.x, at.z) + 0.05) continue;
                    Splat(at.x, at.z, l.size, l.fast > 1 ? Math.PI - l.way : (double?)null, 1 + Math.Min(1.4, l.fast * 0.3));
                }
                else if (Math.Abs(l.n.y) < 0.5 && looks++ < 4)
                {
                    // The rules' boxes are rough: only where there really is a wall.
                    var root = level();
                    var into = new Vector3(l.n.x, 0, l.n.z).Normalize().Negate();
                    var met = root == null ? null : Impacts.Probe(root, at, into);
                    if (met == null || met.car || Math.Abs(met.normal.y) > 0.5 || met.point.DistanceTo(at) > 0.12) continue;
                    var face = new Quaternion().SetFromUnitVectors(FORWARD, met.normal);
                    var dot = WallMark(blobs[wallHead % 4]);
                    dot.quaternion.Copy(face);
                    dot.position.Copy(met.point).AddScaledVector(met.normal, 0.012);
                    dot.scale.SetScalar(l.size * 0.7);
                    if (l.size < 0.045) continue;
                    var run = WallMark(strip);
                    run.quaternion.Copy(face);
                    run.position.Copy(met.point).AddScaledVector(met.normal, 0.013);
                    run.scale.Set(l.size * 0.2, Math.Min(at.y - Terrain.GroundY(at.x, at.z) - 0.02, l.size * 4), 1);
                }
            }
        }

        void Pool(IPerson owner, double x, double z, double max, double bleed)
        {
            if (amount() <= 0) return;
            bodies.TryGetValue(owner, out var b);
            pools.Start(b?.spots, x, z, max, bleed, amount());
        }

        /// A bullet hole on a body, stuck to the limb it hit: with gore off, just the hole in the clothes. Ragged for an exit wound.
        void BodyHole(Object3D pivot, Vector3 at, Vector3 n, double r, bool ragged)
        {
            var face = new Quaternion().SetFromUnitVectors(FORWARD, n);
            var layers = amount() > 0 ? new (Material, double)[] { (rim, ragged ? 2.6 : 2.1), (hole, 1) } : new (Material, double)[] { (hole, 1) };
            for (var i = 0; i < layers.Length; i++)
            {
                var m = new Mesh(ragged && i == 0 ? jagged : disc, layers[i].Item1);
                m.quaternion.Copy(face);
                if (ragged) m.RotateZ(Js.Random() * Math.PI * 2);
                m.position.Copy(at).AddScaledVector(n, 0.003).AddScaledVector(n, i * 0.001);
                m.scale.SetScalar(r * layers[i].Item2 / B);
                pivot.Add(m);
                holes.Add(m);
            }
        }

        // ---- Wounds ----

        /// Where a round that went in at `p` heading `d` comes out: the far side of the capsule it hit, round the nearest point on its bone.
        static Vector3 ExitPoint(Vector3 p, Vector3 d, HitParts part)
        {
            var c = part.a.At();
            var ab = part.b.At().Sub(c);
            var k = Math.Max(0, Math.Min(1, p.Clone().Sub(c).Dot(ab) / Math.Max(1e-6, ab.LengthSq())));
            c.AddScaledVector(ab, k);
            var pc = p.Clone().Sub(c);
            var b = d.Dot(pc);
            var disc = b * b - (pc.LengthSq() - part.r * part.r);
            var t = disc > 0 ? -b + Math.Sqrt(disc) : part.r * 2;
            return p.Clone().AddScaledVector(d, Math.Max(part.r * 0.6, t));
        }

        /// A round on the eyes would carve them out and look wrong: it goes to the brow, the forehead or the cheek instead.
        static void SpareEyes(Vector3 p, Vector3 dir, uint seed, double k)
        {
            double ey = p.y / k - HeadEyeY, x = p.x / k;
            if (!(p.z / k > 0.04 && dir.z < 0.3) || Math.Abs(ey) > 0.052 || Math.Abs(x) < 0.012 || Math.Abs(x) > 0.09) return;
            p.y = (HeadEyeY + (ey >= 0 ? 0.075 : -0.075)) * k;
            p.x += (p.x < 0 ? -1 : 1) * 0.015 * k * ((seed & 3) / 3.0);
        }

        /// A round into a body. Gives back where it came out in the world, and on which joint.
        (Vector3 exit, Joint joint) Wound(SimEvent e, Hit flesh, IPerson h, bool particles)
        {
            var spec = SkeletonRules.HIT_PARTS[(int)flesh.part.Value];
            var name = Bones.Named(spec.pivot);
            var pivot = h.Bones[name];
            // `local` is in metres of the world; the joints sit under the BODY_SCALE root.
            var entry = flesh.local.At().DivideScalar(B);
            pivot.UpdateWorldMatrix(true, false);
            Vector3 n = new Vector3(), dir = new Vector3();
            void Turn()
            {
                var back = pivot.GetWorldQuaternion(new Quaternion()).Invert();
                n.Copy(flesh.n.At()).ApplyQuaternion(back).Normalize();
                dir.Copy(V(e.dir)).ApplyQuaternion(back).Normalize();
            }
            Turn();
            var head = flesh.zone == "head";
            var exit = ExitPoint(entry, dir, spec);
            // The rules know eleven rough parts. The body has hands, hems and waists: find the one the round really meets first, and carry on
            // in that one's space.
            var met = h.PartHit(name, entry, dir);
            if (met != name)
            {
                var other = h.Bones[met];
                other.WorldToLocal(pivot.LocalToWorld(entry));
                other.WorldToLocal(pivot.LocalToWorld(exit));
                (name, pivot) = (met, other);
                Turn();
            }
            var body = Of(h);
            if (amount() > 0) Dig(e, flesh, h, body, spec, name, pivot, entry, exit, dir, head, particles);
            else
            {
                var r = head ? 0.011 : 0.009;
                BodyHole(pivot, entry, n, r, false);
                // Through and through: a bigger, ragged hole where the round leaves the body.
                BodyHole(pivot, exit, dir, r * 1.8, true);
            }
            body.aid = new AidSpot { pivot = pivot, local = entry.Clone(), normal = n.Clone() };
            return (pivot.LocalToWorld(exit.Clone()), name);
        }

        /// Digs the wound into the body itself: a small crater where the round goes in and a bigger one where it comes out. The capsule that
        /// was hit is rougher than the sculpt, so the real skin along the shot is found and dug there. A second round in the same place opens
        /// the wound up and a third bares the bone. Only the first two wounds on a body get the full blow-out: more turns to mush.
        void Dig(SimEvent e, Hit flesh, IPerson h, Hurt body, HitParts spec, Joint name, Object3D pivot, Vector3 entry, Vector3 exit, Vector3 dir, bool head, bool particles)
        {
            var seed = Liquid.Hash32(e.t, flesh.part.Value);
            h.SetClock(e.t);
            var look = h.Look;
            var kind = Variant.For(look).big;
            var neck = name == Joint.Neck;
            if (neck) SpareEyes(entry, dir, seed, ArmClear.ChunkOf(true, kind).w);
            // A big head stands well outside its zone: start further out.
            var back = neck && kind != BigKind.none ? 0.4 : 0.08;
            var (enter, leave) = h.Probe(name, entry.Clone().AddScaledVector(dir, -back), dir, 0.72 + back);
            if (particles && name == Joint.Spine && enter != null) threads.Start(pivot.LocalToWorld(enter.Clone()), flesh.n.At(), seed, look.top, amount());
            // Arms and legs keep a bone core that cannot be dug out, so their craters can be as bold as the torso's. A hand is small: the same
            // bite would leave nothing of it.
            var limb = spec.zone == "arm" || spec.zone == "leg";
            var hand = name == Joint.HandL || name == Joint.HandR;
            var @base = hand ? 0.045 : Math.Max(0.04, Math.Min(0.085, spec.r * B * (limb ? 0.95 : 0.75)));
            // The gun matters: a shotgun takes a bite out, a rifle goes clean through, a pistol is neat.
            var rifle = e.gun == "rifle";
            var gunOut = e.gun == "shotgun" ? 1.5 : rifle ? 0.85 : 1;
            var first = enter ?? entry;
            var stage = body.hits.Count(o => o.at == name && o.p.DistanceTo(first) < 0.11 / B) + 1 + (rifle ? 2 : 0);
            var big = stage > 1 || body.hits.Count(o => o.big) < 2;
            body.hits.Add((name, first.Clone(), big && stage == 1));
            // A handgun: a small dark hole in, a somewhat bigger one out, about three times life size so a bodycam can see it.
            var pistol = string.IsNullOrEmpty(e.gun);
            var more = stage - 1;
            var rout = pistol ? Math.Min(PistolOut * (1 + PistolGrow * more), @base * 1.75) : Math.Min(Widest, @base * (big ? 1.15 + 0.12 * Math.Min(6, more) : 0.6) * gunOut);
            var rin = pistol ? Math.Min(Math.Max(PistolIn * (1 + PistolGrow * more), hand ? 0.03 : 0), @base) : Math.Max(0.03, @base * (0.45 + 0.1 * Math.Min(7, more)));
            if (hand) h.ShotHand(name == Joint.HandL ? 'L' : 'R', entry, dir);
            h.Dressed.Pierce(flesh.p.At(), V(e.dir), rin * 1.15, rout);
            var inP = first.Clone().AddScaledVector(dir, rin * 0.35 / B);
            h.Carve(name, inP, rin, seed, true);
            var outP = (leave ?? exit).Clone().AddScaledVector(dir, -rout * 0.2 / B);
            h.Carve(name, outP, rout, Liquid.Hash32(seed, 3), true);
            if (stage > 1)
            {
                // Each further round bores on from where the last one stopped, until it is clean through.
                var way = inP.DistanceTo(outP);
                for (var k = 1; k < stage && k <= 12; k++)
                {
                    var t = Math.Min(1, k * rin * 0.75 / B / Math.Max(1e-4, way));
                    h.Carve(name, inP.Clone().Lerp(outP, t), rin * (rifle ? 0.5 : 0.8), Liquid.Hash32(seed, 80 + k), true);
                }
                // A deep dark core down the middle of it.
                h.Carve(name, inP.Clone().AddScaledVector(dir, rin * 0.9 / B), rin * 0.6, Liquid.Hash32(seed, 59), true);
                // The way in is torn open too: a ring of bites round it.
                for (var b = 0; b < 3; b++)
                {
                    var a = Part(1000, seed, 60 + b) * Math.PI * 2;
                    var o = new Vector3(Math.Cos(a), Math.Sin(a), 0).MultiplyScalar(rin * 0.85 / B);
                    o.AddScaledVector(dir, -o.Dot(dir));
                    h.Carve(name, inP.Clone().Add(o), rin * 0.55, Liquid.Hash32(seed, 70 + b), true);
                }
            }
            var side = new Vector3(0, 1, 0).Cross(dir);
            if (side.LengthSq() < 1e-4) side.Set(1, 0, 0);
            side.Normalize();
            var up = dir.Clone().Cross(side).Normalize();
            var bites = big && !(pistol && more == 0) ? 4 : 1;
            for (var b = 0; b < bites; b++)
            {
                var a = Part(1000, seed, 10 + b) * Math.PI * 2;
                var off = rout * 0.8 / B;
                var at = outP.Clone().AddScaledVector(side, Math.Cos(a) * off).AddScaledVector(up, Math.Sin(a) * off);
                // The last bite shapes the body anew, once for the whole shot.
                h.Carve(name, at, rout * (0.45 + Part(100, seed, 20 + b) * 0.2), Liquid.Hash32(seed, 30 + b), b < bites - 1);
            }
            body.carved = true;
            carves += 2 + bites;
            if (leave != null) exit.Copy(leave);
            body.spots.Add(new WoundSpot { pivot = pivot, local = exit.Clone() });
            pivot.UpdateWorldMatrix(true, false);
            var on = spec.pivot;
            var area = h.ColorAt(name, first)
                ?? (on == "hips" || on.StartsWith("hip") || on.StartsWith("knee") ? look.bottom : spec.zone == "torso" || on.StartsWith("shoulder") ? look.top : look.skin);
            lumps.Throw(pivot.LocalToWorld(exit.Clone()), V(e.dir), (int)Js.Round((head ? 28 : 20) * Math.Min(1, amount() + 0.25)), Liquid.Hash32(seed, 5), area, particles);
            // A first round of a handgun is neat. A shotgun, a rifle, and round after round in one place blow pieces out.
            if (body.at != e.t) (body.at, body.now) = (e.t, 0);
            var pieces = pistol ? more == 0 ? 0 : Math.Min(3, more + (head ? 1 : 0)) : (rifle ? 4 : 2) + (head ? 1 : 0);
            pieces = Math.Min(pieces, Math.Min(ChunksShot - body.now, ChunksBody - body.chunks));
            if (pieces <= 0) return;
            (body.now, body.chunks) = (body.now + pieces, body.chunks + pieces);
            lumps.Throw(pivot.LocalToWorld(exit.Clone()), V(e.dir), pieces, Liquid.Hash32(seed, 6), area, particles, true);
        }

        void ShotBody(SimEvent e, Hit flesh, IPerson h, bool particles)
        {
            // (A very old recording doesn't say where on the body: nothing shows then, as in the browser.)
            if (flesh.part == null || flesh.local == null) return;
            Vector3 p = flesh.p.At(), dir = V(e.dir);
            var (outOf, joint) = Wound(e, flesh, h, particles);
            if (particles && spurts.Count < 6)
                spurts.Add(new Spurt { owner = h, joint = joint, local = h.Bones[joint].WorldToLocal(outOf.Clone()), dir = dir.Clone(), left = 2.6, next = 0.15, seed = Liquid.Hash32(e.t, 99) });
            if (particles)
            {
                // A burst out the back, which is most of what makes a hit feel like a hit, and a spit from the way in.
                Emit(outOf ?? p, dir, (flesh.zone == "head" ? 45 : 24) * 1.7, 3.2 * 1.2);
                Emit(p, flesh.n.At(), 8, 1.2);
            }
            var k = 0.6 + Js.Random() * 1.0;
            Splat(p.x + dir.x * k, p.z + dir.z * k, (0.05 + Js.Random() * 0.07) * amount());
            Splat(p.x + dir.x * k * 1.7, p.z + dir.z * k * 1.7, (0.03 + Js.Random() * 0.05) * amount());
        }

        /// A beanbag: it is seen going there, dust comes off whatever it hits, and the bag falls down in front of it.
        void Bag(SimEvent e, bool particles)
        {
            if (e.dir == null || e.b == null) return;
            Vector3 at = e.b.At(), dir = V(e.dir);
            if (particles)
            {
                var from = ((Vec3)e.a).At();
                trails.Shot(new ShotPoint(from.x, from.y - 0.12, from.z), new Pellet(new ShotPoint(dir.x, dir.y, dir.z), e.dist == null ? (ShotPoint?)null : new ShotPoint(at.x, at.y, at.z), false, 0), Array.Empty<Pellet>());
                ShowPellets();
            }
            // Into the sky.
            if (e.dist == null) return;
            var dice = Liquid.Hash32(e.t, 41);
            // Across a street a puff as large as life is a dot: it grows with how far off it is, so you see whether you got him.
            var big = e.id != null ? Math.Max(1, Math.Min(3.2, (eye()?.DistanceTo(at) ?? 0) / 6)) : 1;
            if (particles) flecks.Dust(dice, new((float)at.x, (float)at.y, (float)at.z), new((float)-dir.x, (float)-dir.y, (float)-dir.z), e.id != null ? 5 : 3, new(0.72f, 0.68f, 0.6f), true, (float)big);
            lumps.Bag(at, dir, dice, particles);
        }

        /// Somebody thrown onto a car: a smack, and what it leaves on the road.
        void Thump(SimEvent e, bool particles)
        {
            var speed = e.speed ?? 0;
            if (amount() <= 0 || speed < 4) return;
            var hard = Math.Min(1, speed / 10);
            var at = ((Vec3)e.at).At();
            if (particles) Emit(at, new Vector3(0, 1, 0), Js.Round(10 + 22 * hard), 1.6 + 1.6 * hard);
            for (var i = 0; i < 2 + Js.Round(4 * hard); i++)
                Splat(at.x + (Js.Random() - 0.5) * 2, at.z + (Js.Random() - 0.5) * 2, (0.04 + Js.Random() * 0.08) * amount());
        }

        /// A raccoon, or the K9: small, but there is a surprising amount of it.
        void Animal(SimEvent e, bool particles)
        {
            var dog = e.type == "k9Hit";
            var by = e.by as string;
            if (amount() <= 0 || by == "taser" || by == "punch" || by == "beanbag" && (dog || e.dead != true)) return;
            var big = !dog && e.burst == true;
            Vector3 p = e.p.At(), dir = V(e.dir);
            if (particles)
            {
                Emit(p, new Vector3(dir.x * 0.7, 0.9, dir.z * 0.7), big ? 46 : 16, big ? 4.2 : 2.6);
                var far = big ? eye()?.DistanceTo(p) : null;
                if (far < 1.6) LensHit(far.Value, e.t);
            }
            lumps.Throw(p, dir, big ? 12 : 3, Liquid.Hash32(e.t, dog ? 7 : Js.Number(e.n)), dog ? 0xa9713c : 0x8d8478, particles);
            var turn = Math.Atan2(-dir.z, dir.x);
            Splat(p.x + dir.x * 0.3, p.z + dir.z * 0.3, big ? 0.34 : 0.17);
            for (var i = 0; i < (big ? 6 : 2); i++)
            {
                var far = 0.4 + Js.Random() * (big ? 1.5 : 0.8);
                var off = (Js.Random() - 0.5) * (big ? 1.3 : 0.5);
                Splat(p.x + dir.x * far + dir.z * off, p.z + dir.z * far - dir.x * off, 0.06, turn, 1.5);
            }
        }

        void LensHit(double far, double t) => lens.Hit(far, (uint)(int)Js.Round(t * 30), amount());

        static Pellet PelletOf(IVec3OrXZ dir, Hit hit)
        {
            static ShotPoint P(Vec3 v) => new ShotPoint(v.x, v.y, v.z);
            return new Pellet(P((Vec3)dir), hit?.p == null ? (ShotPoint?)null : P(hit.p), false, 0);
        }

        public void ApplyEvent(SimEvent e, IPerson h, bool particles = true)
        {
            if (e.t != moment) (moment, bursts) = (e.t, 0);
            switch (e.type)
            {
                case "shot":
                    var hit = e.hit as Hit;
                    if (particles && e.pellets?.Count > 0)
                    {
                        var from = (Vec3)e.from;
                        trails.Shot(new ShotPoint(from.x, from.y, from.z), PelletOf(e.dir, hit), e.pellets.Select(o => PelletOf(o.dir, o.hit)).ToArray());
                        ShowPellets();
                    }
                    if (hit == null) return;
                    // The suspects, and bystanders and passers-by too.
                    if (hit.kind == "driver" || hit.kind == "civilian")
                    {
                        if (particles) LensHit(eye()?.DistanceTo(hit.p.At()) ?? 99, e.t);
                        ShotBody(e, hit, h, particles);
                    }
                    // An animal or a drone takes it itself (`critterHit`), not the scenery.
                    else if (hit.kind == "world" && !(hit.tag != null && (hit.tag.StartsWith("critter:") || hit.tag.StartsWith("drone:") || hit.tag == "k9")))
                        impacts.Hit(e, particles);
                    break;
                case "beanbag": Bag(e, particles); break;
                case "carThump": Thump(e, particles); break;
                // Only with `Mayhem.On`: the dust out of their clothes, and off the road where they land.
                case "carHit":
                case "bodyLands":
                    if (particles && e.at != null)
                        flecks.Dust(Liquid.Hash32(Js.Round(e.t * 100), Js.Round(e.at.x * 50)), new((float)e.at.x, e.type == "carHit" ? 0.7f : 0.03f, (float)e.at.z), System.Numerics.Vector3.UnitY, 3, new(0.62f, 0.58f, 0.54f), true);
                    break;
                case "critterHit": case "k9Hit": Animal(e, particles); break;
                case "carGlass": impacts.Glass(e, particles); break;
                case "spray": if (particles) impacts.Spray(e); break;
                case "down":
                case "fall":
                {
                    var b = Of(h);
                    var before = b.pending;
                    b.pending = null;
                    if (amount() <= 0) return;
                    // No wound, no blood: a trip, a net or a shove leaves the road clean. A car does break the skin.
                    if (e.type == "fall" && before == null && b.hits.Count == 0 && e.by as string != "car") return;
                    var size = Math.Max(before?.size ?? 0, e.type == "down" ? e.dead == true ? 1.1 : 0.8 : 0.45);
                    var bleed = (e.type == "down" ? e.bleed : null) ?? before?.bleed ?? 1;
                    if (e.ragdoll == true) b.pending = (size, bleed);
                    else Pool(h, e.pos.x, e.pos.z, size, bleed);
                    break;
                }
                case "settled":
                {
                    var b = Of(h);
                    var mark = b.pending;
                    b.pending = null;
                    if (mark is { } m) Pool(h, e.pos.x, e.pos.z, m.size, e.bleed ?? m.bleed);
                    break;
                }
                case "aid": aid.Start(Of(h).aid, h.Bones[Joint.Spine], eye(), particles); break;
                case "drip": trail.Drop(e.pos.x, e.pos.z, e.size ?? 0, Js.Number(e.n)); break;
                case "taser" when particles:
                    Vector3 a = ((Vec3)e.a).At(), to = e.b.At();
                    foreach (var o in new[] { -0.012, 0.012 })
                    {
                        var l = new Line(new BufferGeometry().SetFromPoints(new List<Vector3> { new Vector3(a.x + o, a.y - 0.15, a.z), new Vector3(to.x + o, to.y, to.z) }), new LineBasicMaterial { color = 0xd8d8c0 });
                        scene.Add(l);
                        wires.Add((l, 3));
                    }
                    break;
            }
        }

        public void Update(double dt)
        {
            for (var i = spurts.Count - 1; i >= 0; i--)
            {
                var s = spurts[i];
                s.left -= dt;
                s.next -= dt;
                if (s.next <= 0)
                {
                    s.next = 0.32;
                    var pivot = s.owner.Bones[s.joint];
                    pivot.UpdateWorldMatrix(true, false);
                    var at = pivot.LocalToWorld(s.owner.Bent(s.joint, s.local).Clone());
                    // Each pulse is weaker than the last.
                    var left = 2.6 - 0.32 * s.pulses;
                    Emit(at, new Vector3(s.dir.x * 0.6, 0.75, s.dir.z * 0.6), 10 * (left / 2.6), 1.2 + left, Liquid.Hash32(s.seed, s.pulses++));
                }
                if (s.left <= 0) spurts.RemoveAt(i);
            }
            aid.Update(dt, eye());
            lumps.Update(dt);
            lens.Update(dt);
            threads.Update(dt);
            impacts.Update(dt);
            CameDown();
            if (trails.InAir > 0) { trails.Update(dt); ShowPellets(); }
            pools.Update(dt);
            for (var i = wires.Count - 1; i >= 0; i--)
            {
                var (l, life) = wires[i];
                wires[i] = (l, life -= dt);
                if (life > 0) continue;
                DropWire(l);
                wires.RemoveAt(i);
            }
        }

        public void Skip(double dt) => pools.Update(dt);
        /// How wide each pool of blood is, for checks.
        public IEnumerable<double> Pools => pools.Widths;

        public int Count() => splats.Count() + wall.Count(m => m.visible) + pools.Count + trail.Count + holes.Count + carves + lumps.Count + aid.Count + impacts.Count;
    }
}
