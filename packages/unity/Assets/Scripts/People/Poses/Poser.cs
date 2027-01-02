// render/humanView.ts: the half that moves the bones
using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Skeleton = PaidLeave.Sim.Skeleton;

namespace PaidLeave.People
{
    /// Moves one person's bones: a pose with life in it, a fall, and the way between them. Nothing here draws.
    /// Off unless `Poser.On`: whoever builds the people asks that first.
    public sealed class Poser : IPosed
    {
        /// The C# people are posed with this. Off until it has been compared in Unity and Eric likes it.
        public static bool On;

        /// The furthest a head turns (radians).
        public const double NECK = FramePosing.NECK;
        /// Seconds to go from moving on their own to falling, and from lying there to getting up.
        const double FALL_S = 0.12, RISE_S = 0.4;
        /// From where a car stands to the underside of its roof, less a finger's width.
        public const double HEADROOM = RagdollCarSolid.CAR_ROOF - 0.07 - 0.015;
        /// From where somebody sits in a car back to the front of the seat back and headrest: the same in every car (metres).
        public const double SEAT_BACK = 0.31;

        static readonly Vector3 ANKLE = new Vector3(0, -Rig.Shin, 0);
        static int made;
        /// The how manyth person this is: what is theirs by chance goes by it.
        public readonly int number;

        readonly Bones bones;
        public Bones Bones => bones;
        readonly IBodyParts body;
        readonly Object3D root, hips, spine, neck;
        readonly Arm L, R;
        public readonly Life life;
        public readonly Steps steps = new Steps();
        readonly BodyActing acting;
        readonly HillFeet hill = new HillFeet();
        readonly ArmsAway around = new ArmsAway();
        readonly Fold fold = new Fold();
        readonly BagHold bag = new BagHold();
        readonly Tip tip = new Tip();
        readonly NoPop noPop;
        readonly TwistEase twist;
        /// A body with weight, if anybody gave it one (`Weight`).
        public IMover mover;

        /// Pivots were moved by something else: the next pose puts them back first.
        bool free;
        public bool Limp { get; private set; }
        public void MarkFree() => free = true;
        /// The joints are where a fall or something else put them, not in a pose.
        public bool Free => free;
        /// The bag's owner, for whoever draws it (null: nobody carries one).
        public BagHold Bag => bag;
        /// What the fingers of each hand are doing (null: nothing in particular).
        public IReadOnlyList<string> Doing { get; private set; }
        readonly string[] doing = new string[2];
        static readonly string[] writes = { "write", null };

        public Poser(Bones bones, IBodyParts body)
        {
            (this.bones, this.body) = (bones, body);
            (root, hips, spine, neck, L, R) = (bones.root, bones.hips, bones.spine, bones.neck, bones.L, bones.R);
            life = new Life((number = ++made) * 7919);
            acting = new BodyActing(made);
            noPop = new NoPop(new[] { L.sh, L.el, R.sh, R.el });
            twist = new TwistEase(bones.arms);
            for (var i = 0; i < Bones.Count; i++)
            {
                (fromP[i], fromQ[i]) = (new Vector3(), new Quaternion());
                worlds[i] = new Matrix4();
            }
            wallDepth = WallDepth;
            bagWall = BagWall;
        }

        // ---- from one way of moving to the other ----

        readonly Vector3[] fromP = new Vector3[Bones.Count];
        readonly Quaternion[] fromQ = new Quaternion[Bones.Count];
        double crossAt = -9, crossFor;
        bool drawn;
        /// When this body was last drawn, and where.
        double drawnAt;
        readonly Vector3 rootWasP = new Vector3();
        readonly Quaternion rootWasQ = new Quaternion();

        /// Going down and getting up: the joints go from where they were last drawn to where they are now.
        void Crossover(double t, double over, double x, double y, double z)
        {
            crossAt = -9;
            // A cut, a seek or another call: nothing to blend from.
            if (!drawn || t < drawnAt || t - drawnAt > 0.5) return;
            for (var i = 0; i < Bones.Count; i++)
            {
                fromP[i].Copy(bones.All[i].position);
                fromQ[i].Copy(bones.All[i].quaternion);
            }
            // Somewhere else altogether: that is a cut too.
            if (rootWasP.DistanceTo(spot.Set(x, y, z)) > 2) return;
            fromP[0].Copy(rootWasP);
            fromQ[0].Copy(rootWasQ);
            crossAt = t;
            crossFor = over;
        }

        void Settle(double t)
        {
            if (t < drawnAt) crossAt = -9;
            drawn = true;
            drawnAt = t;
            var u = (t - crossAt) / (crossFor == 0 ? 1 : crossFor);
            limpness = u >= 0 && u < 1 ? u * u * (3 - 2 * u) : 1;
            if (u >= 0 && u < 1)
            {
                var k = 1 - limpness;
                for (var i = 0; i < Bones.Count; i++)
                {
                    bones.All[i].position.Lerp(fromP[i], k);
                    bones.All[i].quaternion.Slerp(fromQ[i], k);
                }
            }
            rootWasP.Copy(root.position);
            rootWasQ.Copy(root.quaternion);
        }

        void SetAnkles()
        {
            for (var i = 0; i < 2; i++)
            {
                bones.ankles[i].Copy(steps.Ankles[i]);
                body.SetAnkle(i, steps.Ankles[i]);
            }
        }

        // ---- a pose ----

        /// Just a pose (sitting in the car): nothing is left of the last step they took.
        public void ApplyPose(IReadOnlyList<double> a)
        {
            drawn = false;
            steps.Reset();
            hill.Reset();
            foreach (var q in steps.Ankles) q.Identity();
            SetAnkles();
            Lay(a);
        }

        void Lay(IReadOnlyList<double> a)
        {
            Limp = false;
            if (free)
            {
                free = false;
                for (var i = 1; i < Bones.Count; i++)
                {
                    bones.All[i].position.Copy(bones.Rest((Joint)i));
                    bones.All[i].quaternion.Identity();
                }
            }
            double V(int i) => i < a.Count ? a[i] : 0;
            hips.position.Set(0, Rig.HipHeight(V(0)), 0);
            hips.rotation.Set(V(1), 0, 0);
            spine.rotation.Set(V(2), V(3), 0);
            neck.rotation.Set(V(4), V(5), 0);
            L.sh.rotation.Set(V(6), 0, V(7));
            L.el.rotation.x = V(8);
            R.sh.rotation.Set(V(9), 0, V(10));
            R.el.rotation.x = V(11);
            L.hand.quaternion.Identity();
            R.hand.quaternion.Identity();
            bones.LL.hip.rotation.Set(V(12), 0, 0);
            bones.LL.knee.rotation.Set(V(13), 0, 0);
            bones.RL.hip.rotation.Set(V(14), 0, 0);
            bones.RL.knee.rotation.Set(V(15), 0, 0);
        }

        /// A pose, eased and brought to life: walk, breathing, looking about. The caller has put the root where the rules have them.
        public void ApplyLivePose(IReadOnlyList<double> a, in LifeInput told)
        {
            var f = told;
            var sway = mover?.Step(f, a, life.gait);
            if (sway != null)
            {
                // He is where his weight has got to, and so are his feet.
                root.position.x += sway[Sway.X];
                root.position.z += sway[Sway.Z];
                f.x += sway[Sway.X];
                f.z += sway[Sway.Z];
            }
            // Half way from one of those poses to the next is none of them.
            if (Sim.Scuffle.On && Swinging(a)) struckAt = f.t;
            life.Striking = f.t >= struckAt && f.t - struckAt < 0.2;
            var pose = life.Apply(a, f, sway != null);
            if (Limp) Crossover(f.t, RISE_S, root.position.x, root.position.y, root.position.z);
            Lay(pose);
            // A taser undoes crossed arms.
            var folded = f.tased != null ? null : !string.IsNullOrEmpty(f.hurtArms) ? life.Clutch : f.folded;
            var signing = folded == "signing";
            if (signing) Doing = writes;
            else if (f.fingers == null) Doing = null;
            else
            {
                doing[0] = f.hurtArms?.Contains("L") == true ? null : Finger(f, 0);
                doing[1] = f.hurtArms?.Contains("R") == true ? null : Finger(f, 1);
                Doing = doing;
            }
            body.ShowPen(signing);
            steps.Pose(hips, bones.legs);
            if (!f.acting) acting.Reset();
            else Act(acting.Step(a, f));
            Stand(sway, f.t);
            Clear(a, f, folded);
        }

        static string Finger(in LifeInput f, int i) => f.fingers != null && i < f.fingers.Count ? f.fingers[i] : null;

        void Act(Acting o)
        {
            hips.position.x = o.hipsX;
            hips.position.y += o.hipsY;
            hips.rotation.y = o.hipsYaw;
            hips.rotation.z = o.hipsRoll;
            foreach (var l in bones.legs)
            {
                l.hip.rotation.x += o.thigh;
                l.hip.rotation.y = o.legYaw;
                l.hip.rotation.z = o.legRoll;
                l.knee.rotation.x += o.knee;
            }
            spine.rotation.x += o.spineX;
            spine.rotation.y += o.spineYaw;
            spine.rotation.z = o.spineRoll;
            neck.rotation.x += o.neckX;
            neck.rotation.y += o.neckYaw;
            neck.rotation.z = o.neckRoll;
            for (var i = 0; i < 2; i++)
            {
                var arm = bones.arms[i];
                arm.sh.rotation.x += o.arms[i][0];
                arm.sh.rotation.z += o.arms[i][1];
                arm.el.rotation.x += o.arms[i][2];
            }
        }

        static void Add(Euler r, float[] sway, int i)
        {
            r.x += sway[i];
            r.y += sway[i + 1];
            r.z += sway[i + 2];
        }

        /// The feet on the ground, and the body over them.
        void Stand(float[] sway, double t)
        {
            if (sway != null)
            {
                Add(spine.rotation, sway, Sway.Spine);
                Add(neck.rotation, sway, Sway.Neck);
                for (var k = 0; k < 2; k++)
                {
                    var (arm, i) = (bones.arms[k], Sway.Arms + 3 * k);
                    arm.sh.rotation.x += sway[i];
                    arm.sh.rotation.z += sway[i + 1];
                    arm.el.rotation.x = Math.Max(Math.Min(arm.el.rotation.x, -2.3), arm.el.rotation.x + sway[i + 2]);
                }
                hips.position.y -= sway[Sway.Sink] / Rig.Scale;
                hips.rotation.z += sway[Sway.HipRoll];
            }
            var roll = hips.rotation.z;
            hill.Undo(steps.Ankles);
            steps.Apply(root, hips, bones.legs, life.gait);
            hill.Apply(root, hips, bones.legs, steps.Ankles, steps.Feet, t);
            // The hips rock from leg to leg; the back takes it up, so the head rides level (less so for someone barely on their feet).
            var rock = (hips.rotation.z - roll) * (1 - 0.6 * life.gait.loose);
            spine.rotation.z -= rock * 0.75;
            neck.rotation.z -= rock * 0.25;
            // The pose, where they look and how they act can together ask for more than a neck has.
            neck.rotation.y = Math.Max(-NECK, Math.Min(NECK, neck.rotation.y));
            SetAnkles();
            Settle(t);
        }

        // ---- out of everything solid ----

        /// What is solid round here, for the arms: worked out once a picture.
        readonly List<Solid> nearby = new List<Solid>(), round = new List<Solid>();
        static readonly List<Solid> none = new List<Solid>();
        readonly List<Solid> unglazed = new List<Solid>();
        static readonly Vector3[] noCorners = new Vector3[0];
        readonly Vector3 shoulderAt = new Vector3(), hipsAt = new Vector3(), wallOut = new Vector3(), spot = new Vector3();
        readonly Quaternion chestTurn = new Quaternion();
        readonly ArmClear.Walls wallDepth;
        readonly Func<Vector3, double> bagWall;
        static readonly Func<double, double, double> ground = Hills.Y;

        /// The same and the people beside him.
        readonly List<Solid> close = new List<Solid>();
        ArmClear.Walls WallsHere(double t)
        {
            spine.UpdateWorldMatrix(true, false);
            OffWalls.SolidsBy(shoulderAt.SetFromMatrixPosition(spine.matrixWorld), nearby);
            close.Clear();
            for (var i = 0; i < nearby.Count; i++) close.Add(nearby[i]);
            OffWalls.OthersBy(shoulderAt, this, t, close);
            if (close.Count == 0) return null;
            spine.GetWorldQuaternion(chestTurn).Invert();
            return wallDepth;
        }

        double WallDepth(Vector3 p, Object3D sh, double r, Vector3 o)
        {
            shoulderAt.Copy(sh.position).ApplyMatrix4(spine.matrixWorld);
            var d = OffWalls.DeepIn(close, p.ApplyMatrix4(spine.matrixWorld), shoulderAt, r * Rig.Scale, o);
            if (d != 0) o.ApplyQuaternion(chestTurn);
            return d / Rig.Scale;
        }

        double BagWall(Vector3 p) => OffWalls.DeepIn(nearby, p, shoulderAt.SetFromMatrixPosition(R.sh.matrixWorld), 0.01, wallOut);

        double atEar = double.NegativeInfinity;
        /// Things that needn't keep out of the face: a weapon, and a phone that is meant to be against the ear (also on its way down).
        bool Apart(double t)
        {
            if (body.Held == "phoneEar" || body.Held == "foodBagArm") atEar = t;
            return bones.gun.visible || bones.knife.visible || Math.Abs(t - atEar) < 0.8;
        }

        void Clear(IReadOnlyList<double> a, in LifeInput f, string folded)
        {
            MakeRoom(a, f, ref folded);
            fold.Apply(bones.arms, folded, !string.IsNullOrEmpty(Finger(f, 0)), !string.IsNullOrEmpty(Finger(f, 1)), f.t);
            var corners = Apart(f.t) ? noCorners : body.PropCorners();
            ArmClear.ClearArms(bones, body.Shape, corners, around, f.t, WallsHere(f.t), close.Count > nearby.Count || life.Striking);
            // Only then: a turned hand must not push an arm somewhere else.
            Hold(a, f, folded);
            OffTheFloor(false);
            var u = Math.Max(0, Math.Min(1, (-(PoseKey.ElR < a.Count ? a[PoseKey.ElR] : 0) - 0.7) / (1 - 0.7)));
            var hung = ClearHung(f.t, u * u * (3 - 2 * u));
            if (life.Striking) noPop.Follow(f.t);
            else noPop.Apply(f.t);
            if (hung) bones.held.quaternion.Identity();
            else TipHeld(f.t);
            if (girth == null || !ReferenceEquals(girthOf, body.Shape) && f.t > girthAt + 1) (girth, girthOf, girthAt) = (OffWalls.Girth(body), body.Shape, f.t);
            OffWalls.Stands(this, bones, girth, f.t);
        }
        bool tight;
        /// How far each arm is down at his side for want of room, and when that was worked out.
        readonly double[] down = { 0, 0 };
        double downAt = -1;
        static readonly Quaternion[] atSide = { new Quaternion().SetFromEuler(new Euler(0.05, 0, 0.12)), new Quaternion().SetFromEuler(new Euler(0.05, 0, -0.12)) };

        /// Nobody crosses his arms, or holds them half out, into whoever stands right in front of him: they hang until there is room again.
        /// (Kept out of somebody by force, a hand slips round him first on one side and then on the other.)
        void MakeRoom(IReadOnlyList<double> a, in LifeInput f, ref string folded)
        {
            spine.UpdateWorldMatrix(true, false);
            tight = !Limp && OffWalls.RoomAhead(spine, this, f.t) < (tight ? 0.5 : 0.4);
            if (tight && folded == "foldArms") folded = null;
            var busy = !string.IsNullOrEmpty(folded) || body.Held != null || bones.gun.visible || bones.knife.visible || f.armsHeld || f.tased != null || Swinging(a);
            var dt = f.t - downAt;
            downAt = f.t;
            var step = dt < 0 || dt > 0.5 ? 1 : 1 - Math.Exp(-5 * dt);
            for (var i = 0; i < 2; i++)
            {
                double P(int k) => k < a.Count ? a[k] : 0;
                double lift = P(i == 0 ? PoseKey.ShLx : PoseKey.ShRx), bend = P(i == 0 ? PoseKey.ElL : PoseKey.ElR);
                // Not hands up, a fist, or hands behind his back.
                var half = lift < 0.05 && lift > -1.1 && bend < -0.5 && bend > -1.6;
                down[i] += ((tight && half && !busy && string.IsNullOrEmpty(Finger(f, i)) ? 1 : 0) - down[i]) * step;
                if (down[i] < 0.002) continue;
                var arm = bones.arms[i];
                arm.sh.quaternion.Slerp(atSide[i], down[i]);
                arm.el.rotation.x += (-0.25 - arm.el.rotation.x) * down[i];
            }
        }
        /// How big he is round, for other people's hands.
        (double, double, double, double)[] girth;
        object girthOf;
        double girthAt;

        readonly Palms palms = new Palms();
        readonly Quaternion[] handWas = new Quaternion[2];
        /// What the fingers do with no gesture to make: a pose of `HandPoses`, or null.
        public string Loose { get; private set; }

        static readonly string[] BLOWS = { "punch", "guard", "jab", "cross", "hookWindR", "hookR", "hookWindL", "hookL" };
        static readonly int[] BLOW = { PoseKey.SpineY, PoseKey.ShLx, PoseKey.ShLz, PoseKey.ElL, PoseKey.ShRx, PoseKey.ShRz, PoseKey.ElR };

        double struckAt = -9;
        /// He is hitting somebody, or winding up for it: his arms and back are close to one of those poses.
        static bool Swinging(IReadOnlyList<double> a)
        {
            foreach (var name in BLOWS)
            {
                var blow = SkeletonRules.POSES[name];
                var off = 0.0;
                foreach (var i in BLOW) off += Math.Abs((i < a.Count ? a[i] : 0) - blow[i]);
                if (off < 0.18 * BLOW.Length) return true;
            }
            return false;
        }

        /// Turns the palms and bends the wrists for what he is doing.
        void Hold(IReadOnlyList<double> a, in LifeInput f, string folded)
        {
            bool armed = bones.gun.visible || bones.knife.visible;
            (handWas[0], handWas[1]) = (fromQ[(int)Joint.HandL], fromQ[(int)Joint.HandR]);
            double V(int i) => i < a.Count ? a[i] : 0;
            palms.Apply(bones, new Palms.Of
            {
                doing = Doing, folded = folded, armed = bones.gun.visible, held = armed || body.Held != null, busy = f.armsHeld && !armed,
                sitting = V(PoseKey.HipLx) < -1 && V(PoseKey.HipRx) < -1 && V(PoseKey.HipsX) < 0.5, onBack = V(PoseKey.HipsX) < -0.6,
            }, f.t, handWas, limpness);
            Loose = f.tased != null || Swinging(a) ? "fist" : life.gait.run > 0.4 ? "soft" : !string.IsNullOrEmpty(folded) ? "reach" : null;
        }

        /// A bag in the hand is carried clear of the body: never while they lie, or with a gun out instead.
        bool ClearHung(double t, double raised)
        {
            var hung = bones.gun.visible || bones.knife.visible ? null : body.Hanging();
            if (hung != null)
            {
                R.sh.UpdateWorldMatrix(true, false);
                var up = shoulderAt.SetFromMatrixPosition(R.sh.matrixWorld).y - hips.GetWorldPosition(hipsAt).y;
                if (up > 0.15)
                {
                    BagClear.ClearBag(R, hung, bones, body, nearby.Count > 0 ? bagWall : null, bag, t, raised);
                    return true;
                }
            }
            bag.t = -1;
            bag.carrier = null;
            return false;
        }

        /// Whatever is in the fist stays out of walls and the ground. (Glass stops hands, not a muzzle: people do aim out through a window.)
        void TipHeld(double t)
        {
            R.sh.UpdateWorldMatrix(true, false);
            shoulderAt.SetFromMatrixPosition(R.sh.matrixWorld);
            unglazed.Clear();
            foreach (var s in nearby) if (!s.glass) unglazed.Add(s);
            OffWalls.TipUp(bones.held, body.Ends(), unglazed, shoulderAt, ground, tip, t);
        }

        /// How each hand hung on its arm last picture, and how far he has gone limp (0 to 1).
        double limpness = 1, floppedAt = -9;
        readonly OffFloor.Hang[] hang = { new OffFloor.Hang(), new OffFloor.Hang() };

        readonly OffSelf offSelf = new OffSelf();
        /// The last thing that is done to a pose or a fall: the hands (and limp feet) lie on the ground, not in it.
        void OffTheFloor(bool limp)
        {
            var low = limp || OffFloor.LiftOut(bones);
            // Somebody on their feet has `ArmClear` for this.
            if (limp) hips.UpdateWorldMatrix(true, false);
            var near = limp ? OffWalls.SolidsBy(spot.SetFromMatrixPosition(hips.matrixWorld), round) : none;
            for (var i = 0; i < 2; i++)
            {
                var a = bones.arms[i];
                a.el.UpdateWorldMatrix(true, false);
                if (limp && !body.Cuffed)
                {
                    OffFloor.LimpHand(a.el, a.hand.position, a.hand.quaternion, i, limpness, near, hang[i], drawnAt - floppedAt);
                    continue;
                }
                OffFloor.FirmHand(a.el, a.hand.position, a.hand.quaternion, i, hang[i], drawnAt - floppedAt);
            }
            floppedAt = drawnAt;
            if (!low) return;
            for (var i = 0; i < 2; i++)
            {
                var l = bones.legs[i];
                if (!limp)
                {
                    l.hip.UpdateWorldMatrix(true, false);
                    OffFloor.BendOut(l.hip, l.knee.position, l.knee.quaternion, OffFloor.SHIN_POINTS);
                }
                l.knee.UpdateWorldMatrix(true, false);
                OffFloor.BendClear(l.knee, ANKLE, steps.Ankles[i], OffFloor.FOOT_POINTS, near);
                OffFloor.BendOut(l.knee, ANKLE, steps.Ankles[i], OffFloor.FOOT_POINTS);
            }
            SetAnkles();
        }

        // ---- a fall ----

        static readonly Quaternion heel = new Quaternion();
        static readonly Vector3 sideways = new Vector3(1, 0, 0);
        readonly Matrix4[] worlds = new Matrix4[Bones.Count];
        static readonly Matrix4 local = new Matrix4(), inverse = new Matrix4();
        static readonly Vector3 scale = new Vector3();

        static PaidLeave.Sim.Joint Of(Skeleton s, Joint j)
        {
            switch (j)
            {
                case Joint.Root: return s.root;
                case Joint.Hips: return s.hips;
                case Joint.Spine: return s.spine;
                case Joint.Neck: return s.neck;
                case Joint.ShoulderL: return s.shoulderL;
                case Joint.ElbowL: return s.elbowL;
                case Joint.HandL: return s.handL;
                case Joint.ShoulderR: return s.shoulderR;
                case Joint.ElbowR: return s.elbowR;
                case Joint.HandR: return s.handR;
                case Joint.HipL: return s.hipL;
                case Joint.KneeL: return s.kneeL;
                case Joint.HipR: return s.hipR;
                default: return s.kneeR;
            }
        }

        /// Places every joint exactly where a skeleton of the rules says: a body that fell, or lies there.
        public void ApplySkeleton(Skeleton skel, double t)
        {
            if (!Limp) Crossover(t, FALL_S, skel.root.p.x, skel.root.p.y, skel.root.p.z);
            bag.t = -1;
            bag.carrier = null;
            life.Reset();
            mover?.Reset();
            Doing = null;
            body.ShowPen(false);
            acting.Reset();
            free = true;
            Limp = true;
            for (var i = 0; i < Bones.Count; i++)
            {
                var j = Of(skel, (Joint)i);
                // The rules keep a turn row by row, with the joint's axes as columns.
                var r = j.R;
                var world = worlds[i].Set(r[0], r[1], r[2], j.p.x, r[3], r[4], r[5], j.p.y, r[6], r[7], r[8], j.p.z, 0, 0, 0, 1);
                local.Copy(world);
                var parent = Bones.Parent[i];
                if (parent != null) local.Premultiply(inverse.Copy(worlds[(int)parent.Value]).Invert());
                var o = bones.All[i];
                local.Decompose(o.position, o.quaternion, scale);
                // The rules' joints are in metres; the bones hang under the scaled root.
                if (parent != null) o.position.MultiplyScalar(1 / Rig.Scale);
            }
            twist.Apply(t);
            steps.Reset();
            hill.Reset();
            for (var i = 0; i < 2; i++)
            {
                // Loose feet, clear of the floor. The shin's own axes say how it lies.
                var e = worlds[(int)(i == 1 ? Joint.KneeR : Joint.KneeL)].elements;
                var floor = Hills.Y(e[12] - e[4] * Rig.Shin * Rig.Scale, e[14] - e[6] * Rig.Shin * Rig.Scale);
                var ankleY = (e[13] - e[5] * Rig.Shin * Rig.Scale - floor) / Rig.Scale;
                var pitch = Math.Atan2(-e[9], e[5]);
                steps.Loose(i, ankleY, pitch, 0.25);
                bones.legs[i].knee.quaternion.Multiply(heel.SetFromAxisAngle(sideways, steps.Through(i, ankleY, pitch, t - drawnAt)));
            }
            Settle(t);
            noPop.Follow(t);
            if (body.HardHead) OffFloor.LollOver(neck);
            offSelf.Clear(bones, body, t);
            OffTheFloor(true);
        }

        /// A pose is finished when it is applied: nothing is left for later.
        public void Update(double t) { }

        /// A hit at time `t` (1 is a pistol round) that knocks the body along. `up`: 0 the hips, 1 the shoulders, 1.5 the head.
        public void Jolt(double t, double k, double dx, double dz, double up = 1, double side = 0)
        {
            var l = Math.Sqrt(dx * dx + dz * dz);
            if (l == 0) l = 1;
            mover?.Hit(new Blow { t = t, k = k, dx = dx / l, dz = dz / l, up = up, side = side });
            life.Hit(t, k, dx, dz);
        }

        // ---- in a car ----

        /// How far they are let down into the seat, and when that was last looked at.
        double sunk, sunkAt;
        public double Sunk => sunk;
        static readonly Matrix4 inSeat = new Matrix4();

        /// After the pose: under the car's roof and out of the seat behind them.
        public void FitRoof(double t, bool inCar, SeatRoom.Seat? seat = null, double ahead = 0)
        {
            var dt = t - sunkAt;
            sunkAt = t;
            if (inCar)
            {
                AgainstSeat();
                var top = neck.GetWorldPosition(spot).y + body.Crown() * Rig.Scale;
                sunk = Math.Max(0, top - root.position.y - HEADROOM);
            }
            else if (sunk != 0) sunk = dt < 0 || dt > 0.5 ? 0 : Math.Max(0, sunk - dt * 0.4);
            root.position.y -= sunk;
        }

        /// How far the head is into the seat behind it (metres; below 0 is clear of it).
        double IntoSeat()
        {
            neck.UpdateWorldMatrix(true, false);
            inSeat.Copy(root.matrixWorld).Invert().Multiply(neck.matrixWorld);
            double z = 9;
            foreach (var p in body.HeadOutline()) z = Math.Min(z, spot.Copy(p).ApplyMatrix4(inSeat).z);
            return -z * Rig.Scale - SEAT_BACK;
        }

        /// A seat stops whoever leans back in it: the back comes up straight, then the head tips forward.
        void AgainstSeat()
        {
            for (var k = 0; k < 2; k++)
            {
                var part = k == 0 ? spine : neck;
                var most = k == 0 ? Math.Max(0, -spine.rotation.x) : HeadShape.Nod;
                var from = part.rotation.x;
                for (var i = 0; i < 4; i++)
                {
                    var deep = IntoSeat();
                    if (deep < 0.002) return;
                    part.rotation.x = Math.Min(from + most, part.rotation.x + deep / (k == 0 ? 0.75 : 0.35));
                }
            }
        }
    }
}
