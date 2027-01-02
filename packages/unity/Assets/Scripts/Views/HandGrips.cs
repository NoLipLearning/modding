using System;
using System.Collections.Generic;
using PaidLeave.Items;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// The officer's first-person hands on the tools (handGrips.ts): where each sculpted hand sits on the pistol, taser and spray can, the
    /// left hand joining and leaving, and the sleeves running back out of view.
    public sealed class HandGrips
    {
        /// Where a hand sits, in the tool's own space.
        public sealed class Place { public Vector3 pos; public Quaternion quat; }

        /// A turn that takes hand space (x thumb side, y fingers, z palm) to these three directions.
        static Quaternion Frame(Vector3 x, Vector3 y, Vector3 z) => new Quaternion().SetFromRotationMatrix(new Matrix4().MakeBasis(x, y, z));
        static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);
        static Quaternion Turn(double x, double y, double z) => new Quaternion().SetFromEuler(new Euler(x, y, z));
        static readonly Quaternion TILT = Turn(WeaponModels.GRIP.tilt, 0, 0);

        /// Right hand on a grip: thumb side up, fingers forward, palm against the right of the grip.
        public static readonly Place RIGHT_GRIP = new Place
        {
            pos = WeaponModels.GripSpace(0.0285, 0.003, 0.06),
            quat = TILT.Clone().Multiply(Frame(V(0, 1, 0), V(0, 0, -1), V(-1, 0, 0))).Multiply(Turn(0, 0, 0)),
        };
        /// Right hand round the spray can.
        public static readonly Place RIGHT_CAN = new Place
        {
            pos = WeaponModels.GripSpace(0.041, -0.012, 0.075),
            quat = TILT.Clone().Multiply(Frame(V(0, 1, 0), V(0, 0, -1), V(-1, 0, 0))),
        };
        /// Left hand wrapped over the right hand's fingers, a little lower and canted forward.
        public static readonly Place LEFT_JOINED = new Place
        {
            pos = WeaponModels.GripSpace(-0.05, -0.012, 0.05),
            quat = TILT.Clone().Multiply(Frame(V(0, -1, 0), V(0, 0, -1), V(1, 0, 0))).Multiply(Turn(-0.28, 0, 0)),
        };
        /// Left hand under the front of a long gun: palm up, fingers round the far side, wrist back and to the left.
        public static readonly Place LEFT_FORE = Fore();
        static Place Fore()
        {
            var y = V(0.8, 0.12, -0.6).Normalize();
            var x = new Vector3().CrossVectors(y, V(0.1, 1, 0)).Normalize();
            var z = new Vector3().CrossVectors(x, y);
            var (ax, ay, az) = LongGunParts.FORE_END;
            return new Place { quat = Frame(x, y, z), pos = V(ax, ay, az).AddScaledVector(y, -0.068).AddScaledVector(z, -LongGunParts.FORE_END_R - 0.02) };
        }
        /// Where the left hand waits, below and left of the view, before it comes up.
        static readonly Place LEFT_AWAY = new Place { pos = V(-0.2, -0.26, 0.16), quat = LEFT_JOINED.quat.Clone().Multiply(Turn(0.5, 0.5, 0.3)) };
        /// Left hand cupped under a fresh magazine: palm up, fingers toward the gun, wrist off to the left.
        static readonly Vector3 CARRY_OFFSET = V(-0.062, -0.03, 0.006);
        static readonly Quaternion CARRY_QUAT = TILT.Clone().Multiply(Frame(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0))).Multiply(Turn(0, 0, 0.25));

        public readonly Group group = new Group();
        int triangles;
        public int Triangles => triangles;

        readonly List<Mesh> meshes = new List<Mesh>();
        readonly Group right = new Group(), left = new Group(), grip, can, support, fore;
        readonly Arm rArm, lArm;
        readonly Matrix4 inv = new Matrix4();
        readonly Vector3 back = new Vector3(), W = new Vector3(), E = new Vector3(), S = new Vector3(), carryAt = new Vector3();

        /// The sleeve behind one hand.
        sealed class Arm
        {
            public Group cuff;
            public Mesh fore, upper, elbow;
        }

        public HandGrips()
        {
            grip = Hand("gripRight", false);
            can = Hand("can", false);
            rArm = MakeArm();
            right.Add(grip, can);
            lArm = MakeArm();
            support = Hand("supportLeft", true);
            fore = Hand("foreLeft", true);
            left.Add(support, fore);
            group.Add(right, left);
        }

        Group Hand(string shape, bool onLeft)
        {
            var g = new Group();
            var mat = HandSculpt.HandMaterial();
            foreach (var geo in HandRig.StillHand(HandSculpt.HAND_SHAPES[shape], onLeft))
            {
                var mesh = new Mesh(geo, mat) { frustumCulled = false };
                triangles += geo.index.count / 3;
                meshes.Add(mesh);
                g.Add(mesh);
            }
            return g;
        }

        /// The arms run to the officer's own elbows and shoulders, whatever the wrist does.
        Arm MakeArm()
        {
            double k = PaidLeave.Sculpting.Anatomy.OfficerArms, wrist = PaidLeave.Sculpting.Anatomy.OfficerWrists;
            var a = new Arm
            {
                cuff = Sleeve.CuffMesh(0.041 * wrist, 0.042, true),
                fore = Sleeve.LimbMesh(0.038 * wrist, 0.056 * k, 0.16, 0.12),
                upper = Sleeve.LimbMesh(0.056 * k, 0.068 * k, 0.12, 0),
                elbow = Sleeve.ElbowMesh(0.056 * k),
            };
            group.Add(a.cuff, a.fore, a.elbow, a.upper);
            return a;
        }

        void Reach(Arm a, int flip, Group hand, Matrix4 tool, double pitch)
        {
            a.cuff.visible = a.fore.visible = a.elbow.visible = a.upper.visible = hand.visible;
            if (!hand.visible) return;
            back.Set(0, -1, 0).ApplyQuaternion(hand.quaternion);
            W.Copy(hand.position).AddScaledVector(back, 0.03).ApplyMatrix4(tool);
            Sleeve.SolveArm(flip, W, null, pitch, S, E);
            // Back into the tool's own space, where the hands are.
            inv.Copy(tool).Invert();
            W.ApplyMatrix4(inv);
            S.ApplyMatrix4(inv);
            E.ApplyMatrix4(inv);
            Sleeve.SpanLimb(a.upper, E, S);
            a.elbow.position.Copy(E);
            back.Set(0, -1, 0).ApplyQuaternion(hand.quaternion);
            Sleeve.PlaceCuff(a.cuff, W, E, back, S.Set(1, 0, 0).ApplyQuaternion(hand.quaternion), 0.016);
            Sleeve.SpanLimb(a.fore, W.Set(0, 0.034, 0).ApplyQuaternion(a.cuff.quaternion).Add(a.cuff.position), E);
        }

        /// Fits the hands to a tool (1 pistol, 2 taser, 3 pepper spray, 4 long gun). `join` 0..1 is how far the left hand has come up to
        /// support the pistol or the front of a long gun. During a reload the left hand instead carries the fresh magazine: `carry` is the
        /// magazine's floor plate in gun space, `carryW` 0..1 how much it holds it.
        public void Pose(int tool, double join, Vector3 carry = null, double carryW = 0)
        {
            var place = tool == 3 ? RIGHT_CAN : RIGHT_GRIP;
            right.position.Copy(place.pos);
            right.quaternion.Copy(place.quat);
            grip.visible = tool != 3;
            can.visible = tool == 3;
            // The pistol and the long guns are held two-handed.
            var isLong = tool == 4;
            support.visible = !isLong;
            fore.visible = isLong;
            var j = tool == 1 || isLong ? Math.Max(0, Math.Min(1, join)) : 0;
            var w = tool != 3 && carry != null ? Math.Max(0, Math.Min(1, carryW)) : 0;
            left.visible = j > 0.02 || w > 0.02;
            var e = j * j * (3 - 2 * j);
            var on = isLong ? LEFT_FORE : LEFT_JOINED;
            left.position.LerpVectors(LEFT_AWAY.pos, on.pos, e);
            left.quaternion.Copy(LEFT_AWAY.quat).Slerp(on.quat, e);
            if (carry != null && w > 0)
            {
                left.position.Lerp(carryAt.Copy(carry).Add(CARRY_OFFSET), w);
                left.quaternion.Slerp(CARRY_QUAT, w);
            }
        }

        /// Runs the arms back to the shoulders. `tool` is where the tool is in camera space; `pitch`: how far the camera looks up.
        public void Arms(Matrix4 tool, double pitch)
        {
            Reach(rArm, 1, right, tool, pitch);
            Reach(lArm, -1, left, tool, pitch);
        }

        /// Skin and glove colours.
        public void SetLook(HandLook look) { foreach (var m in meshes) HandSculpt.PaintHand(m.geometry, look); }
    }
}
