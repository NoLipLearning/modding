using System;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

namespace PaidLeave.Items
{
    /// A can of pepper spray held in the right fist (`createSprayRig` in sprayModel.ts): orange body, a tall black head with the nozzle, a yellow
    /// flip-top guard over the button, and a gauge of lights facing you, one per burst left.
    public sealed class SprayRig
    {
        /// How many bursts the gauge can show.
        public const int GAUGE_PIPS = 5;
        const double GUARD_OPEN = -1.9;

        public readonly Group group = new Group();
        /// The nozzle, in the can's own space.
        public Vector3 muzzle { get; private set; }
        readonly Vector3 canMuzzle;
        /// The can, and the big can that riot gear has instead (made when it is first wanted).
        readonly Group can = new Group();
        Group big;
        public bool Big { get; private set; }
        public void Sprayer(bool on)
        {
            if (on == Big) return;
            Big = on;
            if (big == null)
            {
                group.Add(big = RiotGear.Fogger());
                // Turned in a little, so the wearer sees the can beside the fist.
                big.rotation.Set(0.06, 0.3, 0);
                // About the middle of the grip, so that it stays in the fist.
                var held = GripSpace(0, 0, 0);
                big.position.Copy(held).Sub(held.ApplyEuler(big.rotation));
                big.Traverse(o => { o.frustumCulled = false; o.castShadow = false; });
            }
            (big.visible, can.visible) = (on, !on);
            muzzle = on ? RiotGear.NOSE.Clone().ApplyEuler(big.rotation).Add(big.position) : canMuzzle;
        }
        readonly Group button, guard;
        readonly Vector3 bt;
        readonly Mesh[] pips = new Mesh[GAUGE_PIPS];
        readonly MeshToonMaterial on, off;
        double hold;

        /// How far the guard is up, how many lights are lit, how far the button is in.
        public double Guard { get; private set; }
        public double Lit { get; private set; } = GAUGE_PIPS;
        public double Press { get; private set; }

        public SprayRig()
        {
            var M = Mats();
            Func<double, double, double, Vector3> gs = GripSpace;
            var b = new Bag();
            b.Limb(M.orange, gs(0, -0.05, 0), gs(0, 0.04, 0), 0.026);
            b.Limb(M.black, gs(0, -0.054, 0), gs(0, -0.046, 0), 0.027);
            b.Limb(M.black, gs(0, 0.04, 0), gs(0, 0.058, 0), 0.027);
            b.Box(0.05, 0.026, 0.002, M.yellow, 0, gs(0, 0, 0).y, gs(0, 0, 0).z - 0.026, WeaponModels.GRIP.tilt, 0, 0, 0.001);
            b.Box(0.01, 0.07, 0.002, M.black, 0, gs(0, -0.005, 0.026).y, gs(0, -0.005, 0.026).z, WeaponModels.GRIP.tilt, 0, 0, 0.001);
            // The head: a block with the nozzle out of the front, tilted with the can.
            var head = gs(0, 0.07, -0.002);
            b.Box(0.036, 0.026, 0.04, M.black, 0, head.y, head.z, WeaponModels.GRIP.tilt, 0, 0, 0.005);
            var noz = gs(0, 0.072, -0.03);
            b.Box(0.012, 0.012, 0.022, M.dark, 0, noz.y, noz.z, WeaponModels.GRIP.tilt, 0, 0, 0.002);
            b.Build(can);
            group.Add(can);
            // The button, under the thumb: it sinks when pressed.
            button = new Group();
            bt = gs(0, 0.086, 0.004);
            new Bag().Box(0.02, 0.006, 0.02, M.orange, 0, 0, 0, 0, 0, 0, 0.002).Build(button);
            button.position.Copy(bt);
            button.rotation.x = WeaponModels.GRIP.tilt;
            can.Add(button);
            // The flip-top guard: a hoop hinged at the back of the head, down over the button until the thumb flips it.
            guard = new Group();
            guard.position.Copy(gs(0, 0.084, 0.018));
            var g = new Bag();
            g.Box(0.004, 0.004, 0.036, M.yellow, -0.016, 0.006, -0.018, 0, 0, 0, 0.001);
            g.Box(0.004, 0.004, 0.036, M.yellow, 0.016, 0.006, -0.018, 0, 0, 0, 0.001);
            g.Box(0.036, 0.008, 0.005, M.yellow, 0, 0.004, -0.036, 0, 0, 0, 0.002);
            g.Build(guard);
            var hinge = new Group();
            hinge.position.Copy(guard.position);
            hinge.rotation.x = WeaponModels.GRIP.tilt;
            guard.position.Set(0, 0, 0);
            hinge.Add(guard);
            can.Add(hinge);
            // The gauge: a row of lights on the back of the head, facing the camera. Lit = a burst left.
            on = ToonUnique(new ToonOpts { color = 0x1c7a30, emissive = 0x2cff55, emissiveIntensity = 2.4, raw = true });
            off = ToonUnique(new ToonOpts { color = 0x1a1d1a, emissive = 0x000000, emissiveIntensity = 0, raw = true });
            for (var i = 0; i < GAUGE_PIPS; i++)
            {
                var at = gs((i - (GAUGE_PIPS - 1) / 2.0) * 0.0068, 0.068, 0.0185);
                var pip = new Mesh(new BoxGeometry(0.005, 0.012, 0.003), on);
                pip.position.Copy(at);
                pip.rotation.x = WeaponModels.GRIP.tilt;
                pip.frustumCulled = false;
                group.Add(pips[i] = pip);
            }
            muzzle = canMuzzle = V(0, gs(0, 0.072, 0).y, gs(0, 0.072, 0).z - 0.05);
        }

        /// The button went down: a burst, or an empty hiss.
        public void Pressed()
        {
            Press = 1;
            hold = 0.9;
        }

        /// Call each frame: bursts left in the can, how far the aim is up (0 to 1), seconds since last frame.
        public void Update(double charges, double aim, double dt)
        {
            // The thumb flips the guard as the can comes up to aim, and it stays up a moment after a burst.
            hold = Math.Max(0, hold - dt);
            var want = aim > 0.35 || hold > 0;
            var open = Guard = dt > 0 ? Math.Max(0, Math.Min(1, Guard + (want ? 1 : -1) * dt * 9)) : want ? 1 : 0;
            guard.rotation.x = GUARD_OPEN * open * open * (3 - 2 * open);
            Press = Math.Max(0, Press - dt * 4);
            button.position.Copy(bt).y -= 0.004 * Math.Min(1, Press * 2);
            Lit = Math.Max(0, Math.Min(GAUGE_PIPS, charges));
            for (var i = 0; i < GAUGE_PIPS; i++) pips[i].material = i < Lit ? on : off;
        }
    }
}
