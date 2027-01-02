using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// The sizes of a body (sim/src/skeleton.ts and render/steps.ts). Rig units: a person is `Scale` times as large in the world.
    public static class Rig
    {
        public const double Scale = 1.78 / 1.96;
        public const double SpineY = 0.08, NeckY = 0.47, ShoulderX = 0.3, ShoulderY = 0.486, UpperArm = 0.216, ForeArm = 0.209, HipX = 0.125, HipY = -0.05;
        public const double Thigh = 0.234, ShinLong = 0.261, FootZ = 0.05, HeadY = 0.34, HandSize = 0.85;
        /// Sole to ankle, and knee to ankle.
        public const double AnkleH = 0.0856, Shin = 0.205;
        const double PosedStand = 0.97, PosedLying = 0.2, Stand = 0.544, Lying = 0.26;
        public static double HipHeight(double posed) => posed <= PosedLying ? posed * Lying / PosedLying : Lying + (posed - PosedLying) * (Stand - Lying) / (PosedStand - PosedLying);
        /// Where a held thing sits in the fist, and how much larger it is made.
        public const double HeldY = -0.1 * HandSize, HeldZ = 0.02 * HandSize, HeldSize = 1.4 * HandSize;
    }

    /// Where each number of a pose is (`POSE_KEYS`).
    public static class PoseKey
    {
        public const int HipsY = 0, HipsX = 1, SpineX = 2, SpineY = 3, HeadX = 4, HeadY = 5, ShLx = 6, ShLz = 7, ElL = 8, ShRx = 9, ShRz = 10, ElR = 11, HipLx = 12, KneeL = 13, HipRx = 14, KneeR = 15, Count = 16;
    }

    /// The joints, parents first (`PARENTS` in humanView.ts). A foot is part of the shin.
    public enum Joint { Root, Hips, Spine, Neck, ShoulderL, ElbowL, HandL, ShoulderR, ElbowR, HandR, HipL, KneeL, HipR, KneeR }

    public sealed class Arm { public Object3D sh, el, hand; }
    public sealed class Leg { public Object3D hip, knee; }

    /// One person's bones, hung together like the browser's (`createHumanView`). Everything anybody has on or in them hangs from here.
    public sealed class Bones
    {
        public const int Count = 14;
        public static readonly Joint?[] Parent =
        {
            null, Joint.Root, Joint.Hips, Joint.Spine, Joint.Spine, Joint.ShoulderL, Joint.ElbowL, Joint.Spine, Joint.ShoulderR, Joint.ElbowR, Joint.Hips, Joint.HipL, Joint.Hips, Joint.HipR,
        };
        /// The names the old code and the rules use.
        public static readonly string[] Names = { "root", "hips", "spine", "neck", "shoulderL", "elbowL", "handL", "shoulderR", "elbowR", "handR", "hipL", "kneeL", "hipR", "kneeR" };
        public static Joint Named(string name)
        {
            var i = Array.IndexOf(Names, name);
            return i >= 0 ? (Joint)i : name == "footL" ? Joint.KneeL : name == "footR" ? Joint.KneeR : throw new ArgumentException("no joint " + name);
        }

        readonly Object3D[] all = new Object3D[Count];
        readonly Vector3[] rest = new Vector3[Count];
        public Object3D this[Joint j] => all[(int)j];
        public IReadOnlyList<Object3D> All => all;
        /// Where a joint is when nothing has moved it.
        public Vector3 Rest(Joint j) => rest[(int)j];

        public readonly Object3D root, hips, spine, neck;
        public readonly Arm L = new Arm(), R = new Arm();
        public readonly Leg LL = new Leg(), RL = new Leg();
        public readonly Arm[] arms;
        public readonly Leg[] legs;
        /// How each foot sits on its shin, left and right.
        public readonly Quaternion[] ankles = { new Quaternion(), new Quaternion() };

        /// Hats, glasses and hair details: a group the head's size. What a call straps round the head goes on `brow`.
        public readonly Object3D head, brow;
        /// What the right hand holds, a size up; in it the gun (a size up again, barrel out of the front of the fist), a knife and a phone.
        public readonly Object3D held, gun, knife, phone;
        /// A lit cigarette.
        public readonly Object3D smoke;

        /// Works out where the joints from `from` down are, and nothing of what hangs on them: a head alone has dozens of things on it, and whoever
        /// keeps hands out of walls asks several times in a picture. What is drawn is placed when it is drawn (`SceneList.Place`).
        public void PlaceJoints(Joint from)
        {
            all[(int)from].UpdateWorldMatrix(true, false);
            placed[(int)from] = true;
            for (var i = (int)from + 1; i < Count; i++)
                if (placed[i] = placed[(int)Parent[i].Value]) all[i].UpdateWorldMatrix(false, false);
            placed[(int)from] = false;
            for (var i = (int)from + 1; i < Count; i++) placed[i] = false;
        }
        readonly bool[] placed = new bool[Count];

        public Bones()
        {
            var g = Rig.Scale;
            root = all[0] = new Group();
            root.scale.SetScalar(g);
            root.userData["person"] = true;
            Object3D Hang(Joint j, double x, double y, double z)
            {
                var o = new Group { name = Names[(int)j] };
                o.position.Set(x, y, z);
                all[(int)Parent[(int)j].Value].Add(o);
                return all[(int)j] = o;
            }
            Object3D Under(Object3D p, double x = 0, double y = 0, double z = 0)
            {
                var o = new Group();
                o.position.Set(x, y, z);
                p.Add(o);
                return o;
            }
            hips = Hang(Joint.Hips, 0, Rig.HipHeight(0.97), 0);
            spine = Hang(Joint.Spine, 0, Rig.SpineY, 0);
            neck = Hang(Joint.Neck, 0, Rig.NeckY, 0);
            head = Under(neck);
            brow = Under(head);
            foreach (var (arm, sh, el, hand, side) in new[] { (L, Joint.ShoulderL, Joint.ElbowL, Joint.HandL, 1), (R, Joint.ShoulderR, Joint.ElbowR, Joint.HandR, -1) })
            {
                arm.sh = Hang(sh, side * Rig.ShoulderX, Rig.ShoulderY, 0);
                arm.el = Hang(el, 0, -Rig.UpperArm, 0);
                arm.hand = Hang(hand, 0, -Rig.ForeArm, 0);
            }
            foreach (var (leg, hip, knee, side) in new[] { (LL, Joint.HipL, Joint.KneeL, 1), (RL, Joint.HipR, Joint.KneeR, -1) })
            {
                leg.hip = Hang(hip, side * Rig.HipX, Rig.HipY, 0);
                leg.knee = Hang(knee, 0, -Rig.Thigh, 0);
            }
            (arms, legs) = (new[] { L, R }, new[] { LL, RL });
            for (var i = 0; i < Count; i++) rest[i] = all[i].position.Clone();
            Underfoot.Plant(root, new Feet { knees = new[] { LL.knee, RL.knee }, hips = hips, neck = neck });

            held = Under(R.hand, 0, Rig.HeldY, Rig.HeldZ);
            held.scale.SetScalar(Rig.HeldSize);
            gun = Under(held);
            gun.scale.SetScalar(1.5);
            gun.quaternion.SetFromRotationMatrix(new Matrix4().MakeBasis(new Vector3(-1, 0, 0), new Vector3(0, 0, 1), new Vector3(0, 1, 0)));
            knife = Under(held);
            phone = Under(held);
            smoke = Under(R.hand, 0.02, -0.15, 0.07);
            gun.visible = knife.visible = phone.visible = smoke.visible = false;
        }
    }
}
