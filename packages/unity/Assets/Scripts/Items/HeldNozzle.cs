using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    /// The fire hose in the officer's own hands (heldNozzle.ts): the nozzle low in the picture where the water leaves it, the hose going back under the
    /// arm, both hands on it. The more it has built up the harder it shakes and swings, exactly as far as the water does.
    public sealed class HeldNozzle
    {
        /// Where the water leaves it, seen from the camera, and how it fights whoever holds it (`NOZZLE` and `nozzleFight` in the rules' hoseHold.ts).
        const double AHEAD = 0.53, RIGHT = 0.07, DOWN = 0.155;
        static (double yaw, double pitch) Fight(double load, double t) =>
            ((Math.Sin(t * 5.3) * 0.26 + Math.Sin(t * 11.7) * 0.12) * load * load, Math.Sin(t * 7.1) * 0.13 * load * load);

        public readonly Group group = new Group();
        // The lip of the model is 0.26 m ahead of its middle, and the arms are drawn at their own scale.
        readonly Vector3 at = new Vector3(RIGHT, -DOWN, -AHEAD).DivideScalar(Sleeve.ARMS_SCALE);

        public HeldNozzle(Object3D arms)
        {
            group.visible = false;
            at.z += 0.26;
            group.position.Copy(at);
            group.rotation.order = "YXZ";
            var gun = FireCrew.FIRE_HOLDS["fireNozzle"]();
            gun.rotation.y = Math.PI;
            var line = new CatmullRomCurve3(new List<Vector3> { new Vector3(0, -0.06, 0.3), new Vector3(0.06, -0.16, 0.5), new Vector3(0.22, -0.4, 0.75), new Vector3(0.4, -0.9, 0.9) });
            group.Add(gun, new Mesh(new TubeGeometry(line, 18, 0.044, 10), PartKits.Paint(0xe8d9a8)));
            group.Traverse(o => o.frustumCulled = false);
            arms.Add(group);
        }

        /// Water on: it buzzes in the hands, and jumps about more the longer it runs.
        static (double x, double y) Shake(double load, bool on, double t)
        {
            var k = on ? 0.0025 + load * 0.011 : 0;
            return (Math.Sin(t * 41) * k, Math.Sin(t * 53 + 1) * k);
        }

        /// `load`: how much it has built up. `on`: the water runs.
        public void Set(double load, bool on, double t)
        {
            group.visible = true;
            var (x, y) = Shake(load, on, t);
            var f = Fight(load, t);
            group.position.Set(at.x + x, at.y + y, at.z);
            group.rotation.Set(0.1 + f.pitch, f.yaw, 0);
        }
        /// The hands stay on it as it swings: this much is added to the place of a hand that is at `z`, in the "hose" gesture held at 0.6 of the way.
        public (double x, double y) HandShift(double load, bool on, double t, double z)
        {
            var (x, y) = Shake(load, on, t);
            var f = Fight(load, t);
            var ahead = at.z - z;
            return (x - f.yaw * ahead, y + f.pitch * ahead);
        }
    }
}
