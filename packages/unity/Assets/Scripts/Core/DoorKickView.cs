using System;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Materials;
using D = PaidLeave.Sim.Doors;

namespace PaidLeave.Core
{
    internal sealed class DoorKickView
    {
        Group leg, foot;
        Mesh shin, thigh;
        readonly Vector3 up = new Vector3(0, 1, 0), axis = new Vector3();
        readonly Quaternion dip = new Quaternion();

        // The latch is measured along the closed leaf, not along the camera's view.
        static (double lift, double strike, double x, double z, double yaw) Aim(World w, int seat)
        {
            if (!D.NewKick || seat < 0 || seat >= w.officers.Count) return default;
            var o = w.officers[seat];
            int i = Math.Abs(o.kickPanel) - 1;
            if (i < 0 || i >= w.doors.Count || !o.alive || o.away == true || o.seated == true) return default;
            var (lift, strike) = DoorKickMotion.Sample(w.t, o.kickReadyAt, D.KICK_COOLDOWN, D.Contact);
            if (lift <= 0) return default;
            var d = w.level.doors[i];
            double c = Math.Cos(d.rotY), s = Math.Sin(d.rotY);
            double side = (o.pos.x - d.hinge.x) * s + (o.pos.z - d.hinge.z) * c > 0 ? 1 : -1;
            double x = d.hinge.x + .8 * d.width * c + .025 * s * side;
            double z = d.hinge.z - .8 * d.width * s + .025 * c * side;
            return (lift, strike, x, z, d.rotY + (side > 0 ? Math.PI : 0));
        }

        internal static void Pose(World w, int seat, IPlayPerson person, OfficerFrame frame)
        {
            var (lift, strike, x, z, yaw) = Aim(w, seat);
            if (lift <= 0 || !(person is PersonLink link) || frame == null || !PaidLeave.People.OfficerPosing.Up(frame)) return;
            var b = link.Who.Bones;
            var root = b.root;
            var r = b.RL;
            double turn = yaw - root.rotation.y;
            root.rotation.y += Math.Atan2(Math.Sin(turn), Math.Cos(turn)) * lift;
            b.spine.rotation.x -= .32 * lift;
            b.hips.rotation.Set(b.hips.rotation.x * (1-lift), b.hips.rotation.y * (1-lift), b.hips.rotation.z * (1-lift));
            r.hip.rotation.Set(r.hip.rotation.x * (1-lift) - 1.57 * lift - .47 * strike, 0, 0);
            r.knee.rotation.Set(r.knee.rotation.x * (1-lift) + 1.62 * (lift-strike), 0, 0);
            b.ankles[1].Identity();
            // Move the planted foot in with the hips. Measure from the actual knee so
            // different start distances and the short uniform rig land on the same panel.
            r.knee.UpdateWorldMatrix(true, false);
            var e = r.knee.matrixWorld.elements;
            double sole = (PaidLeave.People.Rig.Shin + PaidLeave.People.Rig.AnkleH) * PaidLeave.People.Rig.Scale;
            double reach = sole + .212 * (1 - strike);
            root.position.x += (x - e[12] - Math.Sin(yaw) * reach) * lift;
            root.position.z += (z - e[14] - Math.Cos(yaw) * reach) * lift;
            root.UpdateWorldMatrix(true, true);
        }

        void Make()
        {
            leg = new Group();
            foot = new Group();
            var leather = Std(0x29282a);
            var rubber = Std(0x111113);
            var cloth = Std(0x28334a);
            var ball = new SphereGeometry(1, 14, 10);
            void Part(Material paint, double y, double z, double width, double height, double depth)
            {
                var m = new Mesh(ball, paint);
                m.position.Set(0, y, z);
                m.scale.Set(width, height, depth);
                foot.Add(m);
            }
            Part(leather, 0, -.108, .076, .098, .113);
            Part(leather, .071, -.068, .075, .135, .061);
            Part(rubber, .06, -.025, .082, .16, .023);
            Part(rubber, -.05, -.021, .077, .052, .021);
            Part(rubber, .155, -.039, .077, .066, .040);
            for (int i = 0; i < 4; i++)
            {
                var lace = new Mesh(new BoxGeometry(.086, .009, .012), Std(0x505057));
                lace.position.Set(0, .052 + i * .021, -.141 + i * .007);
                foot.Add(lace);
            }
            shin = new Mesh(new CylinderGeometry(.075, .096, 1, 16), cloth);
            thigh = new Mesh(new CylinderGeometry(.1, .135, 1, 16), cloth);
            leg.Add(foot, shin, thigh);
        }

        void Fabric(Mesh m, double x, double y, double z, double u, double v, double q)
        {
            axis.Set(u-x, v-y, q-z);
            m.position.Set((u+x)*.5, (v+y)*.5, (q+z)*.5);
            m.scale.y = Math.Sqrt(axis.LengthSq()) + .045;
            m.quaternion.SetFromUnitVectors(up, axis.Normalize());
        }

        internal void Show(World w, int seat, PerspectiveCamera camera, bool bodycam)
        {
            var (lift, strike, x, z, yaw) = Aim(w, seat);
            if (!bodycam || lift <= 0 || camera.parent == null)
            {
                if (leg != null) leg.visible = false;
                return;
            }
            if (leg == null) Make();
            if (leg.parent != camera.parent) { leg.RemoveFromParent(); camera.parent.Add(leg); }
            leg.visible = true;
            var p = w.officers[seat].pos;
            double c = Math.Cos(yaw), s = Math.Sin(yaw);
            leg.position.Set(x, p.y, z);
            leg.rotation.y = yaw;
            double along = (p.x-x)*s + (p.z-z)*c;
            double across = (p.x-x)*c - (p.z-z)*s - .11;
            double y = .12 + .40 * lift + .29 * strike;
            double q = Math.Min(-.29, along + .19) * (1-strike);
            double u = across * (1-strike);
            foot.position.Set(u, y, q);
            foot.rotation.x = 1.25 * (1-strike);
            double kx = .5 * (u + across), ky = .38 + .38 * lift - .13 * strike;
            double kz = q - .065 - .36 * strike;
            Fabric(shin, kx, ky, kz, u, y, q - .12);
            Fabric(thigh, across, .15, along - .36, kx, ky, kz);
            camera.quaternion.Multiply(dip.SetFromAxisAngle(axis.Set(1,0,0), -.31 * lift));
        }
    }
}
