using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;

namespace PaidLeave.Items
{
    /// As `render/grips.ts`.
    public static class Grips
    {
        /// How a hand takes hold of a thing. The fingers are not one shape for everything: they close until they
        /// touch what is there, so a thin handle and a fat cup are both held. Everything here is worked out in the
        /// space of the jointed hand (handRig.ts: wrist at the origin, fingers +y, thumb +x, palm +z).
        /// bar    a cup, a can, a handle: it stands in the fist, pointing out of it on the thumb's side
        /// card   a slip, a card, a pad: flat on the side of the first finger, the thumb pressed down on it
        /// palm   something big, held to the body with the open hand
        /// pen    between the tips of the thumb and the first finger, its end resting in the crook of the thumb
        public sealed class Other
        {
            public (double, double, double) at, thumb, fingers;
            public bool flat;
        }

        public sealed class HandHold
        {
            /// "bar", "card", "palm" or "pen", and how thick a bar or a card is.
            public string @as;
            public double r, thick;
            /// The spot on the thing that comes to the middle of the fist, or under the thumb.
            public (double, double, double)? mid;
            /// Which way of the thing goes out of the fist on the thumb's side, and which way the fingers point.
            public (double, double, double)? thumb;
            public (double, double, double)? fingers;
            /// On top of HELD_SIZE.
            public double? size;
            /// The other hand closes on it too, when that arm is up.
            public bool? both;
            /// Where the left hand goes on it (secondHand.ts), the same way: the spot on the thing that comes to the middle of
            /// that fist (`flat`: to its open palm), what is on its thumb's side, and where its fingers point.
            public Other other;
            /// It hangs from the hand and swings, whichever way the hand is turned.
            public bool? hangs;
        }


        /// Held things hang from this point below the wrist, drawn this much bigger than on a table (hands are big in this game).
        public static readonly (double, double, double) HELD_AT = (0, -0.1 * People.Rig.HandSize, 0.02 * People.Rig.HandSize);
        public static readonly double HELD_SIZE = 1.4 * People.Rig.HandSize;
        /// Units of the held thing for one unit of the hand.
        public static readonly double HAND = 2.15 * People.Rig.HandSize;
        /// Where the jointed hand sits on the wrist.
        public static readonly (double, double, double) HAND_AT = (0, -0.02 * People.Rig.HandSize, 0.01 * People.Rig.HandSize);
        public const double PALM = 0.0155;
        public const double THUMB_R = 0.0155;
        /// Where the middle of a bar of radius `r` lies in front of the palm: y along the hand, z out of it.
        public static (double, double) BarAt(double r) => (Math.Max(0.066, r + 0.044), PALM + r);

        /// The middle of the open hand.
        public static readonly (double, double, double) PALM_AT = (0, 0.085, PALM + 0.001);
        /// The side of the first finger, where a card lies, and the spot under the thumb.
        public static readonly (double, double, double) CARD_AT = (0.0445, 0.103, 0.044);

        /// How big a thing is drawn in the hand, and how thick that makes a bar, in the hand's own units.
        public static double Drawn(HandHold g) => HELD_SIZE * (g.size ?? 1);
        public static double Radius(HandHold g) => (g.r * Drawn(g)) / HAND;
        /// Where a pen's middle is and which way it writes, in the hand's space.
        public static readonly (double, double, double) PEN_AT = (0.036, 0.1, 0.05);
        public static readonly (double, double, double) PEN_WAY = (-0.5, 0.6, 0.6);
        public static readonly Vector3 _a = new Vector3();
        public static readonly Vector3 _b = new Vector3();
        public static readonly Vector3 _c = new Vector3();
        public static readonly Quaternion _q = new Quaternion();

        public static Matrix4 Basis(Vector3 thumb, Vector3 fingers)
        {
            var up = thumb.Clone().Normalize();
            var on = fingers.Clone().AddScaledVector(up, -fingers.Dot(up)).Normalize();
            return new Matrix4().MakeBasis(_c.CrossVectors(up, on), up, on);
        }

        /// From the jointed hand's space to the right wrist's.
        public static Vector3 ToWrist((double, double, double) t0, Vector3 @out)
        {
            var (x, y, z) = t0;
            return @out.Set(z * HAND, -y * HAND, x * HAND);
        }

        /// The middle of the grip, in the hand's space times HAND: things grow and swing about it.
        public static Vector3 SpotOf(HandHold g, Vector3 @out)
        {
            if (g.@as == "pen")
                return ToWrist(PEN_AT, @out);
            if (g.@as == "card")
                return ToWrist(CARD_AT, @out);
            if (g.@as == "palm")
                return ToWrist(PALM_AT, @out);
            var (y, z) = BarAt(Radius(g));
            return ToWrist((0, y, z), @out);
        }

        /// The left wrist that has hold of a thing by its `other`: `at` comes in as the spot on it and `turn` as the way the
        /// thing is turned, and they go out as where that wrist is and how it is turned. `hand`: how big the hands are.
        public static void OtherWrist(HandHold g, double hand, Vector3 at, Quaternion turn)
        {
            var (thumb, fingers, flat) = (g.other.thumb, g.other.fingers, g.other.flat);
            var from = Basis(_a.Set(thumb.Item1, thumb.Item2, thumb.Item3), _b.Set(fingers.Item1, fingers.Item2, fingers.Item3));
            var to = Basis(_a.Set(0, 0, 1), _b.Set(0, -1, 0));
            _q.SetFromRotationMatrix(from.Multiply(to.Invert()));
            turn.Multiply(_q);
            // The right hand in a mirror.
            if (flat)
                ToWrist(PALM_AT, _a);
            else
                SpotOf(g, _a);
            _a.Set(-_a.x, _a.y, _a.z).MultiplyScalar(hand);
            at.Sub(_a.Add(_b.Set(HAND_AT.Item1, HAND_AT.Item2, HAND_AT.Item3)).ApplyQuaternion(turn));
        }

        /// Puts a thing into the right hand, in the hand's space times HAND. Things stand on their base or lie along +x.
        public static void PutInHand(Object3D model, HandHold g)
        {
            double size = Drawn(g);
            var thumb = _a.Set((g.thumb ?? (0, 1, 0)).Item1, (g.thumb ?? (0, 1, 0)).Item2, (g.thumb ?? (0, 1, 0)).Item3);
            var fingers = _b.Set((g.fingers ?? (g.@as == "card" ? (1, 0, 0) : (0, 0, 1))).Item1, (g.fingers ?? (g.@as == "card" ? (1, 0, 0) : (0, 0, 1))).Item2, (g.fingers ?? (g.@as == "card" ? (1, 0, 0) : (0, 0, 1))).Item3);
            var from = Basis(thumb, fingers);
            var to = g.@as == "pen" ? Basis(ToWrist(PEN_WAY, _a), _b.Set(0, 0, -1)) : Basis(_a.Set(0, 0, 1), _b.Set(0, -1, 0));
            SpotOf(g, model.position);
            model.quaternion.SetFromRotationMatrix(to.Multiply(from.Invert()));
            model.scale.SetScalar(size);
            model.position.Sub(_a
                .Set((g.mid ?? (0, 0, 0)).Item1, (g.mid ?? (0, 0, 0)).Item2, (g.mid ?? (0, 0, 0)).Item3)
                .MultiplyScalar(size)
                .ApplyQuaternion(model.quaternion));
        }

        /// The rim of a car's steering wheel: 18 mm, whatever the size of the hand round it.
        public static readonly HandHold RIM = new HandHold { @as = "bar", r = 0.018 / People.Rig.Scale / HELD_SIZE };

        /// How the wrists turn to it, left and right, with the arms `AT_WHEEL` (sim skeleton.ts).
        public static readonly List<Quaternion> WHEEL_WRISTS = new[] { 1, -1 }.Map(s => new Quaternion().SetFromEuler(new Euler(0.437, 0.043 * s, -0.971 * s)));

        /// Under a long gun in front of the trigger, lying in the open hand: short arms don't get to the far end of it.
        public static readonly Other FORE = new Other { at = (0.2, 0.03, 0.068), thumb = (0.26, -0.966, 0), fingers = (0.966, 0.26, 0), flat = true };

        /// What has a grip of its own: everything anybody holds.
        public static readonly Table<HandHold> GRIPS = new Table<HandHold> { ["donut"] = new HandHold { @as = "bar", r = 0.034, mid = (0, 0.024, 0), thumb = (1, 0, 0), fingers = (0, 0, 1), size = 1.5 },
            ["nozzle"] = new HandHold { @as = "bar", r = 0.029 },
            ["cup"] = new HandHold { @as = "bar", r = 0.036, mid = (0, 0.04, 0), size = 1.6 },
            ["glass"] = new HandHold { @as = "bar", r = 0.049, mid = (0, 0.085, 0), size = 1.15 },
            ["can"] = new HandHold { @as = "bar", r = 0.033, mid = (0, 0.045, 0), size = 1.6 },
            ["bottle"] = new HandHold { @as = "bar", r = 0.034, mid = (0, 0.08, 0), size = 1.3 },
            ["milk"] = new HandHold { @as = "bar", r = 0.052, mid = (0, 0.08, 0), size = 1.12 },
            ["mic"] = new HandHold { @as = "bar", r = 0.024, mid = (0, 0.06, 0) },
            ["tableLeg"] = new HandHold { @as = "bar", r = 0.027, mid = (0, 0.06, 0) },
            ["bigFish"] = new HandHold { @as = "bar", r = 0.036, mid = (0, 0.12, 0) },
            ["foldingChair"] = new HandHold { @as = "bar", r = 0.018, mid = (0, 0.03, 0.02), thumb = (1, 0, 0), fingers = (0, 0, 1), size = 0.85 },
            ["lostShoe"] = new HandHold { @as = "bar", r = 0.042, mid = (0, 0.055, -0.055), fingers = (0, 0, -1), size = 1.3 },
            ["trafficCone"] = new HandHold { @as = "bar", r = 0.036, mid = (0, 0.05, 0) },
            ["keys"] = new HandHold { @as = "bar", r = 0.017, mid = (0, 0.035, 0), size = 2 },
            ["towel"] = new HandHold { @as = "bar", r = 0.03, mid = (0, 0.02, 0), size = 1.4 },
            ["hugeMug"] = new HandHold { @as = "bar", r = 0.018, mid = (0.19, 0.095, 0), fingers = (0, 0, -1) },
            ["laundryBag"] = new HandHold { @as = "bar", r = 0.045, mid = (0, 0.545, 0), size = 0.68, hangs = true },
            ["foodBag"] = new HandHold { @as = "bar", r = 0.014, mid = (0, 0.345, 0), thumb = (1, 0, 0), fingers = (0, -1, 0), hangs = true },
            ["lootBag"] = new HandHold { @as = "bar", r = 0.014, mid = (0, 0.345, 0), thumb = (1, 0, 0), fingers = (0, -1, 0), hangs = true },
            ["towelRoll"] = new HandHold { @as = "bar", r = 0.075, mid = (0, 0.076, 0), thumb = (0.955, 0, -0.296), size = 0.7 },
            ["shampoo"] = new HandHold { @as = "bar", r = 0.051, mid = (-0.02, 0.052, 0), thumb = (1, 0, 0), size = 0.95 },
            ["candleJar"] = new HandHold { @as = "bar", r = 0.05, mid = (0, 0.044, 0), size = 1.25 },
            ["slipperPair"] = new HandHold { @as = "card", thick = 0.024, mid = (0.09, 0.012, 0), fingers = (0, 0, 1) },
            ["droneNet"] = new HandHold { @as = "card", thick = 0.03, mid = (0, 0.03, 0.2), fingers = (0, 0, -1), size = 0.8 },
            ["foodBagArm"] = new HandHold { @as = "palm", mid = (0.02, 0.07, -0.072), thumb = (0, 1, 0), fingers = (-1, 0, 0) },
            ["chips"] = new HandHold { @as = "bar", r = 0.028, mid = (0, 0.15, 0) },
            ["deskPlant"] = new HandHold { @as = "bar", r = 0.07, mid = (0, 0.055, 0) },
            ["extinguisher"] = new HandHold { @as = "bar", r = 0.034, mid = (0, 0.05, 0) },
            ["fireNozzle"] = new HandHold { @as = "bar", r = 0.024, mid = (0, -0.09, 0.04), thumb = (0, 1, 0.25), both = true },
            ["fireAxe"] = new HandHold { @as = "bar", r = 0.0235, mid = (0.02, -0.07, 0), both = true },
            ["megaphone"] = new HandHold { @as = "bar", r = 0.018, mid = (0.03, -0.045, -0.07) },
            ["hotDog"] = new HandHold { @as = "bar", r = 0.052, mid = (0, 0.05, -0.075), thumb = (0, 0, 1), fingers = (0.7, 1, 0), size = 0.95 },
            ["peach"] = new HandHold { @as = "bar", r = 0.05, mid = (0, 0.035, 0), size = 1.2 },
            ["gnome"] = new HandHold { @as = "bar", r = 0.05, mid = (0, 0.1, 0) },
            ["knife"] = new HandHold { @as = "bar", r = 0.018, mid = (0.06, 0.013, 0), thumb = (1, 0, -0.35), fingers = (0.35, 0, 1) },
            ["flashlight"] = new HandHold { @as = "bar", r = 0.0205, mid = (-0.02, 0.0185, 0), thumb = (1, 0, -0.35), fingers = (0.35, 0, 1) },
            ["boxCutter"] = new HandHold { @as = "bar", r = 0.02, mid = (-0.02, 0.012, 0), thumb = (1, 0, -0.35), fingers = (0.35, 0, 1), size = 1.4 },
            ["breadBag"] = new HandHold { @as = "bar", r = 0.045, mid = (-0.08, 0.05, 0), thumb = (1, 0, -0.5), fingers = (0.5, 0, 1), size = 0.9 },
            ["trimmer"] = new HandHold { @as = "bar", r = 0.026, mid = (0.02, 0.18, 0), fingers = (1, 0, 0), size = 0.9 },
            ["controller"] = new HandHold { @as = "bar", r = 0.026, mid = (0.065, 0, 0.035), fingers = (0, 0, -1), both = true },
            ["phone"] = new HandHold { @as = "bar", r = 0.03, mid = (-0.05, 0.01, 0), thumb = (1, 0, 0), fingers = (0, -0.7, -1), size = 1.4 },
            ["phoneEar"] = new HandHold { @as = "bar", r = 0.036, mid = (0.03, 0.02, 0), thumb = (1, 0, 0.55), fingers = (0.55, 0, -1), size = 1.4 },
            ["phoneUp"] = new HandHold { @as = "bar", r = 0.014, mid = (0.045, 0.006, 0.055), size = 1.4, thumb = (0, 0, -1), fingers = (0, -1, 0), both = true },
            ["ticket"] = new HandHold { @as = "card", thick = 0.004, mid = (0.03, 0, 0) },
            ["insurance"] = new HandHold { @as = "card", thick = 0.004, mid = (0.03, 0, 0), size = 1.35 },
            ["receipt"] = new HandHold { @as = "card", thick = 0.004, mid = (0.03, 0, 0) },
            ["licence"] = new HandHold { @as = "card", thick = 0.006, mid = (-0.02, 0, 0), size = 1.75 },
            ["papers"] = new HandHold { @as = "card", thick = 0.014, mid = (0.04, 0, 0), size = 0.9 },
            ["envelope"] = new HandHold { @as = "card", thick = 0.01, mid = (0.03, 0, 0) },
            ["ticketBook"] = new HandHold { @as = "card", thick = 0.028, mid = (0.025, 0, 0), size = 0.85 },
            ["clipboard"] = new HandHold { @as = "card", thick = 0.012, mid = (0.035, 0, 0), size = 0.85 },
            ["folder"] = new HandHold { @as = "card", thick = 0.02, mid = (-0.01, 0, 0), size = 0.85 },
            ["wallet"] = new HandHold { @as = "card", thick = 0.026, mid = (-0.03, 0, 0), size = 1.45 },
            ["baggie"] = new HandHold { @as = "card", thick = 0.016, mid = (0, 0, -0.025), fingers = (0, 0, 1), size = 1.2 },
            ["cookie"] = new HandHold { @as = "card", thick = 0.022, mid = (-0.04, 0.07, -0.011), thumb = (0, 0, 1) },
            ["tongs"] = new HandHold { @as = "card", thick = 0.024, mid = (-0.06, 0, 0) },
            ["flipFlop"] = new HandHold { @as = "card", thick = 0.028, mid = (0, 0, -0.1), fingers = (0, 0, 1) },
            ["diaper"] = new HandHold { @as = "card", thick = 0.05, mid = (-0.06, 0.004, 0) },
            ["pizzaBox"] = new HandHold { @as = "card", thick = 0.092, mid = (0.01, 0, 0), size = 0.75 },
            ["bucket"] = new HandHold { @as = "palm", mid = (0.018, -0.06, 0.05), thumb = (0, 1, 0), fingers = (0, 0, 1), other = new Other { at = (0.382, -0.06, 0.05), thumb = (0, 1, 0), fingers = (0, 0, 1) } },
            ["pistol"] = new HandHold { @as = "bar", r = 0.02, mid = (-0.06, 0.016, 0.045), thumb = (0, 0, -1), fingers = (1, 0, 0), size = 1.07 },
            ["shotgun"] = new HandHold { @as = "bar", r = 0.02, mid = (-0.032, 0.03, 0.1), thumb = (0, 0, -1), fingers = (1, 0, 0), size = 1.3, other = FORE },
            ["rifle"] = new HandHold { @as = "bar", r = 0.02, mid = (-0.032, 0.03, 0.1), thumb = (0, 0, -1), fingers = (1, 0, 0), size = 1.3, other = FORE },
            ["lmg"] = new HandHold { @as = "bar", r = 0.02, mid = (-0.032, 0.03, 0.1), thumb = (0, 0, -1), fingers = (1, 0, 0), size = 1.3, other = FORE },
            ["pinchedPistol"] = new HandHold { @as = "card", thick = 0.034, mid = (-0.062, 0, 0.1), fingers = (0, 0, -1) },
            ["pen"] = new HandHold { @as = "pen", mid = (0, 0.04, 0), size = 1.2 },
            ["penlight"] = new HandHold { @as = "pen", mid = (0, 0.03, 0.05), thumb = (0, 0, 1), fingers = (0, 1, 0) },
            ["narcan"] = new HandHold { @as = "pen", mid = (0, 0.02, 0.06), thumb = (0, 0, 1), fingers = (0, 1, 0) },
            ["oxygen"] = new HandHold { @as = "pen", mid = (0.1, -0.02, 0.02), thumb = (0, 0, 1), fingers = (0, 1, 0) },
            ["gauze"] = new HandHold { @as = "bar", r = 0.048, mid = (0, 0, 0.06), thumb = (1, 0, 0), size = 1.25 },
            ["bagMask"] = new HandHold { @as = "bar", r = 0.088, mid = (0.14, 0.02, 0.02), size = 0.8, both = true },
            ["defibPad"] = new HandHold { @as = "card", thick = 0.016, mid = (0.02, -0.06, 0.108), thumb = (0, 0, -1), fingers = (0, 1, 0) },
            ["sheet"] = new HandHold { @as = "card", thick = 0.036, mid = (-0.03, -0.015, 0), fingers = (0, 0, 1), size = 0.75, both = true },
            ["medicBoard"] = new HandHold { @as = "card", thick = 0.018, mid = (0.05, 0.006, 0.008), thumb = (0, 0.955, -0.296), fingers = (0, 0.296, 0.955) },
            ["drip"] = new HandHold { @as = "bar", r = 0.02, mid = (-0.08, 0.11, 0), thumb = (1, 0, 0), fingers = (0, 1, 0), hangs = true },
            // The riot police's big can, by its pistol grip, in the hand of somebody who took it.
            ["fogger"] = new HandHold { @as = "bar", r = 0.022, mid = (0, WeaponModels.GRIP.y, WeaponModels.GRIP.z), fingers = (0, 0, -1), size = 1.8 },
            ["jumpBag"] = new HandHold { @as = "bar", r = 0.026, mid = (0, -0.024, 0), thumb = (1, 0, 0), fingers = (0, -1, 0), size = 0.9, hangs = true } }.Merge(Placards.Holds());
    }
}
