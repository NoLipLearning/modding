using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

namespace PaidLeave.Items
{
    /// The tools as seen in somebody else's hand (worldTools.ts).
    public static class WorldTools
    {
        /// How long a partner's tool takes to come up out of the holster, seconds.
        public const double DRAW_SECONDS = 0.28;
        /// How far a full pistol kick tips the tool up, radians.
        public const double KICK_ANGLE = 0.5;

        /// The yellow taser as seen in somebody else's hand: same fist space as the world pistol.
        public static Group BuildWorldTaser()
        {
            var group = new Group();
            var yellow = Toon(0xe0b810, new ToonOpts { raw = true });
            var black = Toon(0x111216, new ToonOpts { raw = true });
            var b = new Bag();
            b.Box(0.036, 0.046, 0.15, yellow, 0, -0.03, -0.02, 0, 0, 0, 0.006);
            b.Box(0.038, 0.05, 0.036, black, 0, -0.03, -0.11, 0, 0, 0, 0.005);
            b.Box(0.032, 0.13, 0.046, black, 0, -0.1, 0.03, -0.12, 0, 0, 0.006);
            b.Box(0.01, 0.01, 0.05, black, 0, -0.068, -0.01, 0, 0, 0, 0.002);
            b.Build(group);
            new Bag().Box(0.008, 0.008, 0.006, Glows().laser, 0, -0.045, -0.13, 0, 0, 0, 0.001).Build(group);
            return group;
        }

        /// The pepper spray can as seen in somebody else's hand.
        public static Group BuildWorldSpray()
        {
            var group = new Group();
            var can = Toon(0x23262e, new ToonOpts { raw = true });
            var band = Toon(0xd8481c, new ToonOpts { raw = true });
            var b = new Bag();
            b.Add(new CylinderGeometry(0.019, 0.019, 0.12, 10), can, 0, -0.08, 0.02);
            b.Add(new CylinderGeometry(0.0195, 0.0195, 0.022, 10), band, 0, -0.06, 0.02);
            b.Box(0.03, 0.026, 0.04, can, 0, -0.008, 0.012, 0, 0, 0, 0.005);
            b.Box(0.012, 0.01, 0.012, band, 0, -0.006, -0.012, 0, 0, 0, 0.002);
            b.Build(group);
            return group;
        }
    }

    /// The tools a partner or the officer in the video can hold, all in the given hand (`createMateTools`). Only one shows. A newly drawn tool
    /// swings up from the hip, and a shot tips it back.
    public sealed class MateTools
    {
        /// The front end of the pistol, the taser and the spray, each in its own model.
        static readonly (double, double, double)[] FRONT = { (0, -0.025, -0.13), (0, -0.03, -0.128), (0, -0.006, -0.018) };
        readonly Group guns = new Group(), swing = new Group();
        readonly Group[] models;
        readonly Group can = WorldTools.BuildWorldSpray();
        Group big;
        readonly Dictionary<string, Group> variants = new Dictionary<string, Group>();
        string gun = "shotgun";
        double drawnAt = double.NegativeInfinity;

        /// Which tool shows: 0 none, 1 pistol, 2 taser, 3 spray, 4 long gun.
        public int Tool { get; private set; } = 1;
        /// 0 just leaving the holster, 1 fully up.
        public double Rise { get; private set; } = 1;
        /// How far the last shot is still tipping the tool up, radians.
        public double Kick { get; private set; }
        /// Which long gun is out ("beanbag", "shotgun", "rifle", "lmg"), or null.
        public string Long => Tool == 4 ? gun : null;

        readonly Object3D hand;
        public MateTools(Object3D hand)
        {
            this.hand = hand;
            models = new[] { BuildWorldPistol(), WorldTools.BuildWorldTaser(), new Group(), guns };
            // Rotate around the centre of each handle, never around the slide.
            models[2].Add(can);
            for (var i = 0; i < models.Length; i++)
            {
                models[i].position.Set(0, i == 2 ? 0.08 : 0.1, i == 2 ? -0.02 : -0.03);
                swing.Add(models[i]);
            }
            hand.Add(swing);
            Show();
        }
        /// The spray is the big can of the riot gear instead of the small one.
        public void Sprayer(bool on)
        {
            if (on == (big?.visible == true)) return;
            if (big == null)
            {
                models[2].Add(big = RiotGear.Fogger());
                // Down in the fist, so that it closes round the top of the handle, by the trigger.
                big.position.y = -0.035;
            }
            (big.visible, can.visible) = (on, !on);
        }
        void Show() { for (var i = 0; i < models.Length; i++) models[i].visible = i == Tool - 1; }

        /// Shows the tool for this weapon number; `t` is the clock in seconds, `recoil` the officer's 0 to 1 kick.
        public void Set(int weapon, double recoil, double t, bool recorded = false, string longGun = null)
        {
            if (weapon == 4)
            {
                gun = longGun ?? "shotgun";
                if (!variants.ContainsKey(gun))
                {
                    var m = LongGuns.BuildWorldLongGun(gun);
                    m.name = gun;
                    variants[gun] = m;
                    guns.Add(m);
                }
                foreach (var (id, m) in variants) m.visible = id == gun;
            }
            var next = weapon >= 1 && weapon <= 4 ? weapon : 0;
            if (next != Tool)
            {
                // A rewind (video seek) can hand us an older clock: treat the tool as already up then.
                drawnAt = next == 0 ? double.NegativeInfinity : t;
                Tool = next;
                Show();
            }
            if (recorded || t < drawnAt) drawnAt = double.NegativeInfinity;
            var p = Math.Min(1, Math.Max(0, (t - drawnAt) / WorldTools.DRAW_SECONDS));
            Rise = 1 - (1 - p) * (1 - p);
            Kick = Tool == 1 ? Math.Min(1, Math.Max(0, recoil)) * WorldTools.KICK_ANGLE : 0;
            // Barrel points along -z; a positive x turn lifts the muzzle, a negative one dips it.
            swing.rotation.x = Kick - (1 - Rise) * 1.1;
        }

        /// Where a round, a taser's probes or the spray leaves what is in the hand, in the world. A new vector.
        public Vector3 Tip()
        {
            var i = Math.Max(0, Tool - 1);
            if (i == 2 && big?.visible == true) return big.LocalToWorld(RiotGear.NOSE.Clone());
            var tip = LongGuns.TIP;
            var (x, y, z) = i < 3 ? FRONT[i] : (0, -0.01, gun == "rifle" ? tip.rifle : gun == "lmg" ? tip.lmg : gun == "beanbag" ? tip.beanbag : tip.shotgun);
            return models[i].LocalToWorld(new Vector3(x, y, z));
        }
    }
}
