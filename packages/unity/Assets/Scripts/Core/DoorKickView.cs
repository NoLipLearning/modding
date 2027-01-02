using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Core
{
    internal sealed class DoorKickView
    {
        /// A leg that kicks the door. Off until it reaches the door and looks like a leg: `--new-kick`.
        internal static bool On;
        Group boot;
        PerspectiveCamera owner;

        // A lifted door also emits a kick event, but only a successful officer kick sets this timer.
        static (double lift, double strike) Motion(World w, int seat)
        {
            if (!On || seat < 0 || seat >= w.officers.Count) return (0, 0);
            var o = w.officers[seat];
            if (!o.alive || o.seated == true || o.away == true) return (0, 0);
            return DoorKickMotion.Sample(w.t, o.kickReadyAt, PaidLeave.Sim.Doors.KICK_COOLDOWN);
        }

        internal static void Pose(World w, int seat, IPlayPerson person, OfficerFrame frame)
        {
            if (!(person is PersonLink link) || frame == null || !PaidLeave.People.OfficerPosing.Up(frame)) return;
            var (lift, strike) = Motion(w, seat);
            if (lift <= 0) return;
            var leg = link.Who.Bones.RL;
            var hip = leg.hip.rotation;
            var knee = leg.knee.rotation;
            hip.Set(hip.x * (1 - lift) - 1.52 * lift - .24 * strike, hip.y * (1 - lift), hip.z * (1 - lift));
            knee.Set(knee.x * (1 - lift) + 1.48 * lift - 1.32 * strike, 0, 0);
        }

        static Mesh Block(double x, double y, double z, int color, double dy, double dz)
        {
            var m = new Mesh(new BoxGeometry(x, y, z), PaidLeave.Town.Materials.Std(color));
            m.position.Set(0, dy, dz);
            return m;
        }

        internal void Show(World w, int seat, PerspectiveCamera camera, bool bodycam)
        {
            var (lift, strike) = Motion(w, seat);
            if (!bodycam || lift <= 0)
            {
                if (boot != null) boot.visible = false;
                return;
            }
            if (boot == null)
            {
                boot = new Group();
                var shin = new Mesh(new CylinderGeometry(.067, .083, .43, 12), PaidLeave.Town.Materials.Std(0x252d3b));
                shin.position.y = -.24;
                boot.Add(shin);
                boot.Add(Block(.138, .16, .15, 0x232429, -.035, 0));
                boot.Add(Block(.135, .095, .235, 0x191b20, .047, .045));
                boot.Add(Block(.14, .026, .255, 0x101114, .105, .044));
            }
            if (owner != camera)
            {
                owner?.Remove(boot);
                owner = camera;
                owner.Add(boot);
            }
            boot.visible = true;
            boot.position.Set(.17 - .06 * strike, -.85 + .47 * lift + .14 * strike, -.43 - .45 * strike);
            boot.rotation.Set(-.38 - 1.12 * strike, -.085, -.12);
        }
    }
}
