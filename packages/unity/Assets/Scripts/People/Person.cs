using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using PaidLeave.Items;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.People
{
    using BodyFit = PaidLeave.Town.BodyFit;
    using Mesh = PaidLeave.Three.Mesh;
    using Unseen = PaidLeave.Views.Unseen;

    /// A whole person (`createHumanView` in render/humanView.ts): the bones and what moves them (`Poser`), the sculpted body on them, the face, the
    /// fingers, the clothes and what is in the hands, joined together, and wounded together.
    public sealed class Person : IPerson, IBodyParts
    {
        /// Which parts run into each other. The head is left out: its hair, face and ears have rules of their own.
        static readonly Dictionary<Joint, Joint[]> JOINED = new Dictionary<Joint, Joint[]>
        {
            [Joint.Neck] = new[] { Joint.Spine },
            [Joint.Spine] = new[] { Joint.Neck, Joint.Hips, Joint.ShoulderL, Joint.ShoulderR, Joint.HipL, Joint.HipR },
            [Joint.Hips] = new[] { Joint.Spine, Joint.HipL, Joint.HipR },
            [Joint.ShoulderL] = new[] { Joint.Spine, Joint.ElbowL },
            [Joint.ShoulderR] = new[] { Joint.Spine, Joint.ElbowR },
            [Joint.ElbowL] = new[] { Joint.ShoulderL, Joint.HandL },
            [Joint.ElbowR] = new[] { Joint.ShoulderR, Joint.HandR },
            [Joint.HandL] = new[] { Joint.ElbowL },
            [Joint.HandR] = new[] { Joint.ElbowR },
            [Joint.HipL] = new[] { Joint.Hips, Joint.KneeL },
            [Joint.HipR] = new[] { Joint.Hips, Joint.KneeR },
            [Joint.KneeL] = new[] { Joint.HipL },
            [Joint.KneeR] = new[] { Joint.HipR },
        };
        /// Every part with a skin of its own: a round lands on whichever of them it meets first.
        static readonly Joint[] SHOWN =
        {
            Joint.Neck, Joint.Spine, Joint.Hips, Joint.ShoulderL, Joint.ShoulderR, Joint.ElbowL, Joint.ElbowR, Joint.HandL, Joint.HandR, Joint.HipL, Joint.HipR, Joint.KneeL, Joint.KneeR,
        };
        /// The joint a lost limb hung from, and how wide its stump is.
        static readonly (string limb, Joint joint, double width)[] LIMBS =
        {
            ("handL", Joint.HandL, 0.13), ("armL", Joint.ElbowL, 0.18), ("handR", Joint.HandR, 0.13), ("armR", Joint.ElbowR, 0.18), ("legL", Joint.KneeL, 0.235), ("legR", Joint.KneeR, 0.235),
        };
        /// The pants bunched up over the shoes: how high, how wide, how thick.
        static readonly (double y, double r, double thick)[] PANTS_FOLDS = { (-0.19, 0.112, 0.042), (-0.135, 0.1, 0.038) };
        /// How near to a hole counts for what is worn over it (m).
        const double NEAR_HOLE = 0.05;
        const double NOWHERE = 1e9;

        readonly Bones bones = new Bones();
        readonly Poser poser;
        readonly PersonHands fingers;
        readonly FaceKit face;
        readonly FaceRig rig;
        readonly Dressed dressed;
        SculptBody sculpt;
        Look look;
        string shape;

        public Bones Bones => bones;
        public Look Look => look;
        public Dressed Dressed => dressed;
        /// What moves the bones.
        public Poser Poser => poser;
        /// The body that is drawn now.
        public SculptBody Body => sculpt;

        bool Fem => look.woman && !look.vest;
        public double HandSize => Fem ? PersonHands.FEM : 1;
        /// What decides the sculpted shape: when it changes, the body is made again.
        static string ShapeOf(Look l) => BodyKey(Variant.For(l)) + "|" + l.build;
        static string BodyKey(Variant v) => string.Join(",", v.vest, v.longSleeves, v.beard, v.stache, v.fem, v.loose, v.old, v.bare, v.noTrousers, v.hairName, (int)v.hair, v.wearName, (int)v.wear,
            (int)v.under, v.belly, v.shirt, v.bust, (int)v.neckline, (int)v.shoe, (int)v.shoeL, (int)v.shoeR, (int)v.big);

        public Person(Look like, Object3D parent)
        {
            look = like.Copy();
            shape = ShapeOf(look);
            Shape = Variant.For(look);
            parent.Add(bones.root);
            poser = new Poser(bones, this);
            sculpt = new SculptBody(look, bones);
            fingers = new PersonHands(bones.L.hand, bones.R.hand, Mitten, () => Fem);
            dressed = new Dressed(bones, look, look.glasses, (part, at) => sculpt.Depth(Bones.Named(part), at)) { OnBody = Reshod };
            dressed.carry.OnHood = Hood;
            bones.root.userData[Carried.LAMPS] = (Action<Matrix4>)dressed.Glare;
            var quirk = look.top ^ look.hair ^ (look.bottom >> 3);
            var living = FaceRig.Live;
            face = new FaceKit(Skull, look.skin, quirk & 3, Fem, look.old, living);
            if (!living) return;
            rig = new FaceRig(poser.number, quirk & 7, bones, () => sculpt.head, face.meshes[0], () => face.torn);
            rig.DressAs(look.skin, Fem, look.old);
            rig.Dress();
            faceLater = () => FaceBack(told.t, input);
        }

        Mesh Mitten(bool left)
        {
            var hand = left ? bones.L.hand : bones.R.hand;
            foreach (var m in sculpt.meshes) if (m.parent == hand) return m;
            return null;
        }
        readonly FaceHead skull = new FaceHead();
        FaceHead Skull()
        {
            (skull.mesh, skull.slots, skull.whole, skull.wholeSlots) = sculpt.FaceHead();
            return skull;
        }

        // ---- What they look like ----

        public void SetLook(Look next)
        {
            var was = look;
            look = next.Copy();
            if (hooded) UnderHood();
            // A restyling says nothing of these: they stay.
            look.vest |= was.vest;
            look.gloves |= was.gloves;
            look.strapped |= was.strapped;
            if (look.left == Footwear.none) look.left = was.left;
            if (look.right == Footwear.none) look.right = was.right;
            Shape = Variant.For(look);
            var now = ShapeOf(look);
            var reshaped = now != shape;
            if (reshaped)
            {
                digs.Clear();
                Reshape();
                shape = now;
            }
            else sculpt.SetLook(look);
            fingers.Dress();
            if (rig != null) rig.DressAs(look.skin, Fem, look.old);
            else
            {
                face.SetSkin(look.skin);
                face.SetFem(Fem);
                face.SetOld(look.old);
            }
            face.Sync();
            dressed.SetLook(look, look.glasses, reshaped);
            rig?.Dress(true);
        }

        /// Builds the sculpted body again as `look` has it (its shapes are kept for everybody).
        void Reshape()
        {
            var old = sculpt;
            // The untouched shapes back on the meshes, before the old body goes.
            old.Heal();
            foreach (var m in old.meshes) m.RemoveFromParent();
            // What rides the head goes over to the new one (`FaceKit.Sync`).
            foreach (var m in face.meshes) m.RemoveFromParent();
            foreach (var m in old.meshes) m.geometry.Dispose();
            old.Dispose();
            sculpt = new SculptBody(look, bones, old);
            sculpt.SetPants(pantsDown);
        }

        /// The body again, with the same holes in the same places on the new shape.
        void Remake()
        {
            var wounds = new List<Hole>(digs);
            Shape = Variant.For(look);
            Reshape();
            fingers.Dress();
            shape = ShapeOf(look);
            // Knocked off already: a hat that is on the ground stays there.
            dressed.SetLook(look, look.glasses, true, stayOff: true);
            if (lost.Count > 0) ApplyLost();
            face.Sync();
            rig?.Dress(true);
            foreach (var d in wounds)
            {
                var (w, h) = sculpt.ScaleOf(d.part);
                var at = new Vector3(d.x * w, d.y * h, d.z * w);
                if (d.part == Joint.Neck)
                {
                    // The skin is somewhere else on this head: come in from outside to find it.
                    var mid = new Vector3(0, 0.17 * h, 0);
                    var inward = mid.Clone().Sub(at).Normalize();
                    var skin = sculpt.Probe(Joint.Neck, mid.Clone().AddScaledVector(inward, -1.2), inward, 1.2).enter;
                    if (skin != null && skin.DistanceTo(at) < 0.4) at.Copy(skin);
                }
                sculpt.Carve(d.part, at, d.r, d.seed, true);
            }
            for (var i = 0; i < 2; i++) sculpt.SetAnkle(i == 0, poser.steps.Ankles[i]);
        }

        /// What a call puts on somebody changes the body itself: other feet, or hair pressed under a strap.
        void Reshod(PaidLeave.Items.Feet feet, bool strapped)
        {
            look = look.Copy();
            look.left = Look.Named(feet?.L, Footwear.none, Footwear.sneaker);
            look.right = Look.Named(feet?.R, Footwear.none, Footwear.sneaker);
            look.strapped = strapped;
            Remake();
        }

        /// Their own hair and hat, while something closed is over the whole head.
        bool hooded;
        string ownHair, ownHat;
        void UnderHood() { (ownHair, ownHat) = (look.hairdo, look.hat); (look.hairdo, look.hat) = ("buzz", null); }
        void Hood(bool on)
        {
            look = look.Copy();
            hooded = on;
            if (on) UnderHood();
            else (look.hairdo, look.hat) = (ownHair, ownHat);
            Remake();
        }

        public void SetBig(bool on)
        {
            if (look.big == on) return;
            look = look.Copy();
            look.big = on;
            Remake();
        }
        public void SetBare(bool on)
        {
            if (on == look.bare) return;
            var l = look.Copy();
            l.bare = on;
            SetLook(l);
        }
        public void SetBareHead(bool on) => dressed.BareHead(on);

        readonly List<Mesh> bunched = new List<Mesh>();
        bool pantsDown;
        public void SetPants(bool down)
        {
            if (down == pantsDown) return;
            pantsDown = down;
            sculpt.SetPants(down);
            foreach (var m in bunched)
            {
                m.RemoveFromParent();
                m.geometry.Dispose();
                m.material.Dispose();
            }
            bunched.Clear();
            if (!down) return;
            var cloth = Style.ToonUnique(new ToonOpts { color = look.bottom });
            foreach (var leg in bones.legs)
                foreach (var (y, r, thick) in PANTS_FOLDS)
                {
                    var m = new Mesh(new TorusGeometry(r, thick, 7, 18), cloth) { castShadow = true };
                    m.rotation.Set(Math.PI / 2 + y * 0.9, 0.12, 0);
                    m.position.Set(0, y, -0.01);
                    leg.knee.Add(m);
                    bunched.Add(m);
                }
        }

        public BodyFit FitOf(string part) => dressed.FitOf(part);

        // ---- The face ----

        public bool LivingFace => rig != null;
        double clock;
        /// Whether anybody asked for a face since the last picture; if not, the body gets on with its own.
        bool asked;
        /// When the face last moved, until when it has something going on, and what it showed.
        double moved = -1, busy;
        (string performance, string face, bool shock, bool blind) showed;
        /// After a gap: the head seems to come from elsewhere (never twice the same), or the way walked meanwhile swings the cheeks.
        double elsewhere;
        bool away;
        readonly RigInput input = new RigInput();
        /// The moment `input` is for.
        (double t, bool any) told;
        readonly Action faceLater;
        readonly Performance performance = new Performance();
        readonly ExpressionCue cue = new ExpressionCue();
        readonly ExpressionBeat before = new ExpressionBeat();
        readonly Speaking speaking = new Speaking();
        /// The sound's own tracks, as the faces read them.
        static readonly ConditionalWeakTable<GameSound.LipTrack, LipTrack> tracks = new ConditionalWeakTable<GameSound.LipTrack, LipTrack>();

        static LipTrack Read(GameSound.LipTrack from)
        {
            if (from == null) return null;
            if (tracks.TryGetValue(from, out var had)) return had;
            var to = new LipTrack { n = from.n };
            // In the order of `MouthKey`.
            new[] { from.jaw, from.open, from.wide, from.round, from.shut, from.bite, from.teeth, from.tongue, from.loud }.CopyTo(to.sounds, 0);
            if (from.beats != null) foreach (var b in from.beats) to.beats.Add(new LipBeat { t = b.t, k = b.k });
            tracks.Add(from, to);
            return to;
        }
        static void Read(Sim.IExpressionBeat from, ExpressionBeat to) =>
            (to.name, to.from, to.until, to.release, to.level, to.finish, to.held) = (from.name, from.from, from.until, from.release, from.level, from.finish, from.held == true);
        Performance PerformanceOf(in FaceInput f)
        {
            if (f.expression == null) return null;
            Read(f.expression, cue);
            cue.previous = null;
            if (f.expression.previous is { } p)
            {
                Read(p, before);
                cue.previous = before;
            }
            return Expressions.PerformanceAt(cue, f.t, f.mood, performance);
        }

        public void SetFace(in FaceInput f)
        {
            var p = PerformanceOf(f);
            if (rig == null)
            {
                face.Set(f.mood, f.opening, f.eyes, p);
                Expressions.Act(bones.neck, p);
                return;
            }
            asked = true;
            input.face = f.mood;
            input.eyes = f.eyes;
            input.performance = p;
            input.opening = (f.opening & 3) / 3.0;
            input.neck = !poser.Limp;
            (input.shock, input.blind) = (f.shock, f.blind);
            input.speaking = null;
            if (f.speaking is { } s)
            {
                (speaking.track, speaking.at, speaking.rough) = (Read(s.Track), s.At, s.Rough);
                input.speaking = speaking;
            }
            input.gaze = f.gaze == null ? (GazeLook?)null : new GazeLook { x = f.gaze.x, z = f.gaze.z, y = f.gaze.y };
            FaceOn(clock);
        }

        /// In every picture for whoever can be seen, speaks or was just hit; for the rest a few times a second.
        void FaceOn(double t)
        {
            var now = (input.performance?.name, input.face, input.shock, input.blind);
            if (now != showed || input.speaking != null || input.opening != 0 || t < busy - 2) busy = t + 1.5;
            showed = now;
            var since = t - moved;
            if (t >= busy && since >= 0 && since < 0.4 && Unseen.Is(bones.root, bones.neck))
            {
                away = true;
                told = (t, true);
                Unseen.LeaveOut(bones.root, bones.neck, faceLater);
                return;
            }
            if (away) FaceBack(t, input);
            else MoveFace(t, input);
        }
        void MoveFace(double t, RigInput i)
        {
            rig.Step(t, i);
            moved = t;
        }
        void FaceBack(double t, RigInput i)
        {
            var e = bones.neck.matrixWorld.elements;
            var y = e[13];
            away = false;
            elsewhere = elsewhere == 1.5 ? 3 : 1.5;
            e[13] = y + elsewhere;
            MoveFace(t, i);
            e[13] = y;
        }

        public Vector3 Bent(Joint joint, Vector3 local)
        {
            if (rig == null || joint != Joint.Neck) return local;
            var k = sculpt.head.scale.x;
            return rig.Bent(local.Clone().MultiplyScalar(1 / k)).MultiplyScalar(k);
        }

        // ---- Wounds ----

        /// One hole in one part, in units of the part as sculpted, to dig again when the shape changes.
        struct Hole { public Joint part; public double x, y, z, r, seed; }
        /// Every one since the last `Heal`.
        readonly List<Hole> digs = new List<Hole>();

        public void SetClock(double t) => clock = t;

        void Dig(Joint part, Vector3 at, double radius, double seed, bool later)
        {
            var (w, h) = sculpt.ScaleOf(part);
            // Kept as it is on the straight leg: the foot may be turned another way when it is dug again.
            var flat = sculpt.Straight(part, at);
            digs.Add(new Hole { part = part, x = flat.x / w, y = flat.y / h, z = flat.z / w, r = radius, seed = seed });
            sculpt.Carve(part, at, radius, seed, later);
            if (part == Joint.HandL || part == Joint.HandR) fingers.Wound(part == Joint.HandL, at, radius * 0.5 / Rig.Scale);
        }

        public void Carve(Joint joint, Vector3 local, double radius, uint seed, bool later = false)
        {
            Dig(joint, local, radius, seed, later);
            // The parts run into each other at the joints: whatever else the hole reaches is dug too, or the neighbour's cloth would show, whole, in
            // the bottom of it.
            var own = bones[joint];
            if (JOINED.TryGetValue(joint, out var joined))
                foreach (var near in joined)
                {
                    var other = bones[near];
                    if (other.scale.x < 0.5) continue; // shot off
                    own.UpdateWorldMatrix(true, false);
                    other.UpdateWorldMatrix(true, false);
                    var p = other.WorldToLocal(own.LocalToWorld(local.Clone()));
                    var reach = near == Joint.HandL || near == Joint.HandR ? 0.1 : 0.6;
                    if (sculpt.Depth(near, p) * Rig.Scale < radius * reach) Dig(near, p, radius, seed, true);
                }
            busy = clock + 1.5;
            if (rig != null && joint == Joint.Neck)
            {
                var k = sculpt.head.scale.x;
                rig.Wound(local.x / k, local.y / k, local.z / k, clock, radius / Rig.Scale / k);
            }
            if (joint == Joint.Neck || joint == Joint.Spine) rig?.Cough(clock);
            dressed.Tear(joint, local, radius, NEAR_HOLE);
        }

        public (Vector3 enter, Vector3 exit) Probe(Joint joint, Vector3 from, Vector3 dir, double maxDist) => sculpt.Probe(joint, from, dir, maxDist);

        double Meets(Joint part, Vector3 from, Vector3 dir) => sculpt.Probe(part, from, dir, 0.6).enter?.DistanceTo(from) ?? NOWHERE;
        public Joint PartHit(Joint joint, Vector3 at, Vector3 dir)
        {
            var own = bones[joint];
            own.UpdateWorldMatrix(true, false);
            var d = dir.Clone().Normalize();
            var a = at.Clone().AddScaledVector(d, -0.08);
            Vector3 there = own.LocalToWorld(a.Clone().Add(d)), here = own.LocalToWorld(a.Clone());
            var best = joint;
            var first = Meets(joint, a, d);
            foreach (var near in SHOWN)
            {
                if (near == joint) continue;
                var other = bones[near];
                if (other.scale.x < 0.5) continue;
                other.UpdateWorldMatrix(true, false);
                var p = other.WorldToLocal(here.Clone());
                var far = Meets(near, p, other.WorldToLocal(there.Clone()).Sub(p).Normalize());
                if (far < first - 0.004) (first, best) = (far, near);
            }
            return best;
        }

        public bool ShotHand(char side, Vector3 at, Vector3 dir) => fingers.Shot(side == 'L', at, dir);
        public int? ColorAt(Joint joint, Vector3 local) => sculpt.ColorAt(joint, local)?.GetHex();

        public void Heal()
        {
            digs.Clear();
            sculpt.Heal();
            fingers.Heal();
            dressed.Heal();
            // Hats and glasses that came back sit as this head has them.
            dressed.SetLook(look, look.glasses, false);
            rig?.Heal();
        }

        readonly Mesh[] stumps = new Mesh[LIMBS.Length];
        readonly HashSet<string> lost = new HashSet<string>();
        string lostKey = "";
        /// The joint a limb hangs from shrinks to nothing, taking what it holds with it, and a raw stump sits where it was.
        public void SetLost(IReadOnlyList<Sim.LostLimb> gone)
        {
            var key = "";
            if (gone != null) for (var i = 0; i < gone.Count; i++) key += (i > 0 ? "," : "") + gone[i].limb;
            if (key == lostKey) return;
            lostKey = key;
            lost.Clear();
            if (gone != null) foreach (var l in gone) lost.Add(l.limb);
            ApplyLost();
        }
        void ApplyLost()
        {
            for (var i = 0; i < LIMBS.Length; i++)
            {
                var (limb, joint, width) = LIMBS[i];
                var gone = lost.Contains(limb);
                var pivot = bones[joint];
                pivot.scale.SetScalar(gone ? 0.001 : 1);
                if (gone && stumps[i] == null) pivot.parent.Add(stumps[i] = Stumps.Make(width));
                if (stumps[i] == null) continue;
                stumps[i].visible = gone;
                stumps[i].position.Copy(pivot.position); // at the joint, where the limb hung
            }
        }

        // ---- Posing ----

        public void ApplyPose(IReadOnlyList<double> pose) => poser.ApplyPose(pose);
        public void ApplyLivePose(IReadOnlyList<double> pose, in LifeInput f) => poser.ApplyLivePose(pose, f);
        public void ApplySkeleton(Sim.Skeleton skeleton, double t) => poser.ApplySkeleton(skeleton, t);
        public void MarkFree() => poser.MarkFree();

        /// In a car. An arm held out in front there has the wheel in its hand.
        bool driving;
        readonly SeatRoom room = new SeatRoom();
        bool roomy;
        public void FitRoof(double t, bool inCar, SeatRoom.Seat? seat = null, double ahead = 0)
        {
            driving = inCar;
            poser.FitRoof(t, inCar);
            roomy = inCar && seat != null;
            if (!roomy) return;
            var doing = poser.Doing;
            room.Keep(bones, t, bones.root.position.y + poser.Sunk, ahead, seat.Value, i => OnWheel(bones.arms[i]) && (doing == null || doing[i] == null));
        }
        public void Jolt(double t, double k, double dx, double dz, double up = 1, double side = 0)
        {
            busy = Math.Max(busy, t + 1.5);
            if (Math.Abs(t - clock) < 0.3) rig?.Flinch(k, dx, dz);
            poser.Jolt(t, k, dx, dz, up, side);
        }

        static readonly double WheelX = Sim.SkeletonRules.AT_WHEEL["shLx"].Value, WheelZ = Sim.SkeletonRules.AT_WHEEL["shLz"].Value, WheelEl = Sim.SkeletonRules.AT_WHEEL["elL"].Value;
        static bool Near(double x, double to) => Math.Abs(x - to) < 0.13;
        static bool OnWheel(Arm a)
        {
            // Further along on the elbow when they lean on it (`headOnWheel`).
            var lean = Math.Max(0, Math.Min(1, (WheelEl - a.el.rotation.x) / 0.526));
            return Near(a.sh.rotation.x, WheelX + lean * 0.221) && Near(Math.Abs(a.sh.rotation.z), WheelZ + lean * 0.056) && Near(a.el.rotation.x, WheelEl - lean * 0.526);
        }

        string net;
        public void SetNet(string hands) => net = hands;
        public bool Clench { get; set; }
        static readonly string[] CAUGHT = { "fling", "clasp", "scratch", "clasp" };
        /// Each hand by itself: they open, hook a cord and let go again.
        string InNet(double t, int i)
        {
            if (net == "pulling") return "clasp";
            var n = (int)Math.Floor(t * 2.3 + i * 1.5) % 4;
            return n < 0 ? null : CAUGHT[n];
        }
        readonly PersonHands.Use use = new PersonHands.Use();
        /// How much of a hold each hand has of the wheel, since when, and how long taking it lasts (s).
        readonly double[] wheelK = new double[2];
        double wheelAt = -9;
        const double WHEEL_S = 0.16;
        static readonly Vector3 _fore = new Vector3();
        static readonly Quaternion _turned = new Quaternion();
        /// How far a forearm points straight down (1).
        static double Down(Arm a) => -_fore.Set(0, -1, 0).ApplyQuaternion(a.el.GetWorldQuaternion(_turned)).y;

        public int Rough { get; private set; }
        public bool SetRough(int level, ref int made) { Rough = level; dressed.Loose = level == 0 ? 0.004 : level == 1 ? 0.03 : 0.08; return sculpt.SetRough(level, ref made); }

        public void Update(double t)
        {
            clock = t;
            // A stump rides the joint it replaced (falls move the joints about).
            for (var i = 0; i < stumps.Length; i++)
                if (stumps[i]?.visible == true)
                {
                    var pivot = bones[LIMBS[i].joint];
                    stumps[i].position.Copy(pivot.position);
                    stumps[i].quaternion.Copy(pivot.quaternion);
                }
            sculpt.Cover(dressed.carry.Suited, Rough > 0);
            sculpt.Update(t);
            var wheel = roomy ? room.On : (driving && OnWheel(bones.L), driving && OnWheel(bones.R));
            // Hands come off the wheel and go back to it, they don't click. (With a door beside them, `SeatRoom` lays them on it.)
            var since = t - wheelAt;
            wheelAt = t;
            for (var i = 0; i < 2; i++)
            {
                var (on, had) = ((i == 0 ? wheel.Item1 : wheel.Item2) ? 1.0 : 0, wheelK[i]);
                wheelK[i] = since < 0 || since > 0.5 ? on : had + Math.Max(-since / WHEEL_S, Math.Min(since / WHEEL_S, on - had));
                if (!roomy && wheelK[i] > 0 && !poser.Limp) bones.arms[i].hand.quaternion.Slerp(Grips.WHEEL_WRISTS[i], wheelK[i]);
            }
            var carrier = poser.Bag.carrier;
            dressed.CarriedBy(carrier?.forward, carrier?.away);
            use.both = dressed.Update(t, poser.Free || driving, Hills.Y);
            var doing = poser.Doing;
            use.hold = Clench ? null : bones.gun.visible ? "gun" : bones.knife.visible ? "knife" : dressed.carry.Kind;
            use.doing = Clench ? ((string, string)?)null : net != null ? (InNet(t, 0), InNet(t, 1)) : doing != null ? (doing[0], doing[1]) : ((string, string)?)null;
            use.wheel = Clench ? (true, true) : (wheel.Item1 || dressed.carry.Shielded, wheel.Item2);
            // (Limp fingers hang: they opened and shut with every bend of a loose elbow.)
            use.bent = poser.Limp ? (0, 0) : (Math.Abs(bones.L.el.rotation.x), Math.Abs(bones.R.el.rotation.x));
            use.loose = poser.Limp || driving ? null : poser.Loose;
            use.hangs = poser.Limp ? (0, 0) : (Down(bones.L), Down(bones.R));
            fingers.Step(t, Rough == 0 && FaceRig.ViewerNear(bones.root.position), use);
            face.Sync(); // a wound on the head takes the face with it
            // Passers-by, drivers, partners: nobody tells them what to feel, but they blink and look about.
            if (rig != null && !asked)
            {
                (input.face, input.eyes, input.performance, input.speaking, input.opening, input.shock, input.blind, input.gaze) = (null, 0, null, null, 0, false, false, null);
                input.neck = !poser.Limp;
                FaceOn(t);
            }
            asked = false;
        }

        // ---- What the posing asks of the body (`IBodyParts`) ----

        public Variant Shape { get; private set; }
        public double Depth(Joint part, Vector3 at) => sculpt.Depth(part, at);
        public void SetAnkle(int side, Quaternion q)
        {
            sculpt.SetAnkle(side == 0, q);
            if (hooded) Inflatable.Ankle(dressed.carry, side == 0 ? bones.LL.knee : bones.RL.knee, q);
        }
        public string Held => dressed.carry.Kind;
        public bool Settled => dressed.carry.Settled;
        public bool Cuffed => dressed.Cuffed;
        public bool HardHead => look.hat == "fireHelmet" || (look.hairdo == "bun" && look.woman);

        Hung hung;
        Carry.Held hungOf;
        public Hung Hanging()
        {
            var h = dressed.carry.Hanging;
            if (h == null) return null;
            if (h != hungOf) (hungOf, hung) = (h, new Hung());
            (hung.spot, hung.shell, hung.rest, hung.hugged) = (h.spot, h.Shell, h.rest, h.Hugged);
            return hung;
        }

        string propKey = "";
        IReadOnlyList<Vector3> prop = new Vector3[0];
        public IReadOnlyList<Vector3> PropCorners()
        {
            var key = Held ?? "";
            if (key == propKey) return prop;
            // Still on its way into the hand: its size isn't its own yet.
            if (Settled) propKey = key;
            return prop = HeldShape.Small(bones.held, bones.R.hand);
        }

        string endsKey = "";
        IReadOnlyList<Vector3> ends = new Vector3[0];
        public IReadOnlyList<Vector3> Ends()
        {
            var tools = dressed.tools;
            var key = $"{(bones.gun.visible ? tools.Tool.ToString() : "")} {tools.Long} {bones.knife.visible} {Held}";
            if (key == endsKey) return ends;
            if (Settled && (!bones.gun.visible || tools.Rise == 1)) endsKey = key;
            return ends = HeldShape.Ends(bones.held);
        }

        /// The head as it was measured, with a hat on or not.
        (BufferGeometry of, bool hat) crowned, outlined;
        double crown;
        IReadOnlyList<Vector3> outline;
        List<Object3D> OnHead(out bool hat)
        {
            var all = new List<Object3D> { sculpt.head };
            all.AddRange(dressed.Hats);
            hat = all.Count > 1;
            return all;
        }
        public double Crown()
        {
            var parts = OnHead(out var hat);
            if (crowned == (sculpt.head.geometry, hat)) return crown;
            crowned = (sculpt.head.geometry, hat);
            return crown = HeadShape.Crown(bones.root, bones.neck, parts);
        }
        public IReadOnlyList<Vector3> HeadOutline()
        {
            var parts = OnHead(out var hat);
            if (outlined == (sculpt.head.geometry, hat)) return outline;
            outlined = (sculpt.head.geometry, hat);
            return outline = HeadShape.Outline(bones.root, bones.neck, parts);
        }

        Group pen;
        public void ShowPen(bool on)
        {
            if (on && pen == null) bones.L.hand.Add(pen = Carried.PenInLeft(HandSize));
            if (pen != null) pen.visible = on;
        }

        // ---- Gone ----

        public void Dispose()
        {
            // A hat on the ground is theirs too: back on the head, and away with it.
            dressed.Heal();
            SetPants(false);
            bones.root.RemoveFromParent();
            rig?.Release();
            face.DisposePerformance();
            sculpt.Heal();
            foreach (var m in sculpt.meshes) m.geometry.Dispose();
            sculpt.Dispose();
        }
    }
}
