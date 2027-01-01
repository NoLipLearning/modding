using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using PaidLeave.Items;
using PaidLeave.People;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using IPerson = PaidLeave.People.IPerson;
    /// The drone pilot's goggles and control box on the officer who flies.
    public static class FpvPilot
    {
        /// The pilot's goggles, seen from outside: a black brick, two stub aerials, a red light and a strap.
        static Object3D Goggles()
        {
            var k = new PartKit();
            double BLACK = 0x17191d, GREY = 0x3a3f47;
            k.Box(BLACK, (0.28, 0.13, 0.1), (0, 0, 0.05));
            k.Box(GREY, (0.235, 0.09, 0.02), (0, 0, 0.106));
            k.Box(0xe0a020, (0.235, 0.014, 0.004), (0, -0.028, 0.118));
            for (var s = -1; s <= 1; s += 2)
            {
                k.Tube(BLACK, (0.007, 0.009, 0.1), (s * 0.1, 0.1, 0.05), (0, 0, -s * 0.35), 6);
                k.Tube(0xc23a34, (0.017, 0.017, 0.022), (s * 0.118, 0.155, 0.05), (0, 0, -s * 0.35), 8);
                k.Box(0xe0a020, (0.006, 0.042, 0.23), (s * 0.139, 0, -0.07), (0, s * 0.03, 0));
            }
            return k.Build("goggles");
        }

        /// The box he flies it with: two sticks and an aerial.
        static Object3D Sticks()
        {
            var k = new PartKit();
            k.Box(0x22262c, (0.25, 0.07, 0.13), (0, 0, 0));
            k.Box(0x3a3f47, (0.09, 0.03, 0.01), (0, 0, 0.066));
            for (var s = -1; s <= 1; s += 2)
            {
                k.Tube(0x8d949e, (0.007, 0.007, 0.04), (s * 0.07, 0.052, 0.01), (0.1, 0, 0), 6);
                k.Tube(0xe0a020, (0.012, 0.012, 0.008), (s * 0.07, 0.074, 0.012), (0.1, 0, 0), 8);
            }
            k.Tube(0x15171b, (0.006, 0.006, 0.09), (0, 0.04, -0.085), (-1.1, 0, 0), 6);
            return k.Build("sticks");
        }

        sealed class Worn { public Object3D face, hand, box; }
        static readonly ConditionalWeakTable<IPerson, Worn> worn = new ConditionalWeakTable<IPerson, Worn>();
        static readonly Vector3 other = new Vector3();
        static readonly Matrix4 back = new Matrix4();
        static readonly Action<Object3D> stiff = m => m.userData["stiff"] = true;

        /// Puts the drone gear on the officer who flies it, and takes it off again when he is done.
        public static void DressPilot(IPerson h, FpvFrame f, double t)
        {
            var bones = h.Bones;
            if (!worn.TryGetValue(h, out var g))
            {
                if (f == null) return;
                g = new Worn { face = Goggles(), hand = Goggles(), box = Sticks() };
                // Hard plastic: it does not bend with his face when he talks.
                g.face.Traverse(stiff);
                g.face.position.Set(0, Outfits.GLASSES_Y, Outfits.GLASSES_Z - 0.02);
                g.hand.position.Set(-0.06, -0.12, 0.07);
                g.hand.rotation.Set(0.9, 0, 0);
                bones.head.Add(g.face);
                bones.R.hand.Add(g.hand);
                bones.root.Add(g.box);
                worn.Add(h, g);
            }
            // Over the hair first, then pulled down onto the nose.
            var since = f == null ? -1 : f.phase == "open" ? t - f.at - FpvPoses.FPV_GOGGLES_ON + 0.55 : 9;
            var on = since >= 0;
            g.face.position.y = Outfits.GLASSES_Y + 0.17 * (1 - Math.Min(1, since / 0.55));
            g.face.visible = on;
            g.hand.visible = f != null && !on;
            g.box.visible = f != null && (f.phase != "open" || t - f.at >= FpvPoses.FPV_GOGGLES_ON + 0.8);
            if (!g.box.visible) return;
            // Between his two hands, wherever they are.
            Object3D l = bones.L.hand, r = bones.R.hand;
            bones.root.UpdateWorldMatrix(true, true);
            l.GetWorldPosition(g.box.position);
            g.box.position.Add(r.GetWorldPosition(other)).MultiplyScalar(0.5);
            bones.root.UpdateWorldMatrix(true, false);
            g.box.position.ApplyMatrix4(back.Copy(bones.root.matrixWorld).Invert());
            g.box.position.y += 0.03;
            g.box.position.z += 0.06;
        }

        public static List<double> PilotPose(FpvFrame f, double t) => FpvPoses.FpvPilotPose(f.phase == "open" ? t - f.at : 99, t);
    }
}
