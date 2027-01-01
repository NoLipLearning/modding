using System;
using PaidLeave.People;
using PaidLeave.Three;

namespace PaidLeave.Items
{
    /// The left hand on a thing that takes two: a long gun, a bucket (secondHand.ts). A pose brings both arms up, but only the right hand really
    /// has the thing. Here the left arm bends until its hand is where `Grips` says (`other`).
    public static class SecondHand
    {
        /// How near the pose must bring the left hand for it to take hold (rig metres), and from where it has it whole.
        const double Far = 0.5, Near = 0.34;
        /// Which way the elbow points: down, out and a little back, in the chest's space.
        static readonly Vector3 pole = new Vector3(0.75, -1, -0.35), sideways = new Vector3(1, 0, 0);

        /// Where the arm has to bend to, from the shoulder `at`, or as far as it goes when that is too far.
        static void Bend(Vector3 at, Vector3 wrist, Quaternion shoulder, Quaternion elbow)
        {
            const double a = Rig.UpperArm, b = Rig.ForeArm;
            var way = wrist.Clone().Sub(at);
            double d = Math.Min(Math.Max(way.Length(), 0.12), (a + b) * 0.995);
            way.Normalize();
            // The elbow lies on a circle round the line to the wrist, as near to the pole as it gets.
            var outward = pole.Clone().AddScaledVector(way, -pole.Dot(way)).Normalize();
            double along = (a * a + d * d - b * b) / (2 * d), off = Math.Sqrt(Math.Max(0, a * a - along * along));
            var y = way.Clone().MultiplyScalar(-along).AddScaledVector(outward, -off).Normalize();
            var z = way.Clone().AddScaledVector(y, -way.Dot(y)).Normalize();
            shoulder.SetFromRotationMatrix(new Matrix4().MakeBasis(new Vector3().CrossVectors(y, z), y, z));
            elbow.SetFromAxisAngle(sideways, -(Math.PI - Math.Acos((a * a + b * b - d * d) / (2 * a * b))));
        }

        /// Puts the left hand of `L` on what the right hand holds. `spot` is that thing's place in the fist, `hand` how big the hands are.
        /// Says how much of a hold it has, 0 to 1.
        public static double Take(Arm L, string kind, Object3D spot, double hand)
        {
            var grip = Grips.GRIPS[kind];
            var spine = L.sh.parent;
            if (grip?.other == null || spine == null) return 0;
            spot.UpdateWorldMatrix(true, false);
            L.hand.UpdateWorldMatrix(true, false);
            var inv = spine.matrixWorld.Clone().Invert();
            var was = new Vector3().SetFromMatrixPosition(L.hand.matrixWorld).ApplyMatrix4(inv);
            // The thing itself stands in the fist: `Grips` turned and grew it there.
            var model = spot.children[0];
            model.UpdateWorldMatrix(false, false);
            var m = inv.Clone().Multiply(model.matrixWorld);
            Vector3 to = new Vector3();
            var turn = new Quaternion();
            m.Decompose(to, turn, new Vector3());
            var (x, y, z) = grip.other.at;
            to.Set(x, y, z).ApplyMatrix4(m);
            Grips.OtherWrist(grip, hand, to, turn);
            double near = 1 - Bits.Smooth(was.DistanceTo(to), Near, Far);
            if (near == 0) return 0;
            Quaternion sh = new Quaternion(), el = new Quaternion();
            Bend(L.sh.position, to, sh, el);
            // Hands behind the back are near it too, and the arm would have to go right round.
            double w = near * (1 - Bits.Smooth(L.sh.quaternion.AngleTo(sh), 1.2, 1.7));
            if (w == 0) return 0;
            var wrist = sh.Clone().Multiply(el).Invert().Multiply(turn);
            L.sh.quaternion.Slerp(sh, w);
            L.el.quaternion.Slerp(el, w);
            L.hand.quaternion.Slerp(wrist, w);
            return w;
        }
    }
}
