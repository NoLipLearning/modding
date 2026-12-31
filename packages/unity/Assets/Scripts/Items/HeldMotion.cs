using System;
using PaidLeave.Three;

namespace PaidLeave.Items
{
    /// How the body stands to what it carries, in world space: the way it faces, and the way from the body out to the bag.
    public sealed class Carrier { public Vector3 forward, away; }

    /// What a held thing does between being empty-handed and held, and while it is carried (heldMotion.ts): it comes into the closing hand
    /// and leaves it over a few frames instead of popping in and out, and a bag on its handles hangs straight down and sways a little
    /// when the hand moves. `Bags` keeps it out of the body.
    public static class HeldMotion
    {
        /// How long a thing takes to come into the hand, to leave it, and to turn over to a new way of being held (seconds).
        public const double TAKE_S = 0.16, LEAVE_S = 0.12, TURN_S = 0.3;

        static double Eased(double k) { k = Math.Min(1, Math.Max(0, k)); return k * k * (3 - 2 * k); }
        /// How big a thing is `s` seconds after it was taken, or let go. It is held about the middle of the fist, so it grows in the fist.
        public static double Taken(double s, bool leaving) =>
            leaving ? Math.Max(0.001, 1 - Eased(s / LEAVE_S)) : 0.2 + 0.8 * Eased(s / TAKE_S);
        /// How far a thing has turned over after `s`.
        public static double Turned(double s) => Eased(s / TURN_S);

        /// How a bag hangs from the fist (world space): `up` is up the handles, and the handles lie the way the fist does, but never far off
        /// the way the body faces, so it keeps its flat side to the leg. `rest` is how it sits in the hand.
        public static Quaternion Hangs(Object3D hand, Quaternion rest, Vector3 up, Vector3 forward, Quaternion to)
        {
            var q = hand.GetWorldQuaternion(new Quaternion());
            var along = new Vector3(1, 0, 0).ApplyQuaternion(rest).ApplyQuaternion(q);
            along.AddScaledVector(up, -along.Dot(up));
            if (forward != null) along.AddScaledVector(forward, along.Dot(forward) < 0 ? -3 : 3);
            else if (along.LengthSq() < 0.02) along.Set(0, 0, 1).ApplyQuaternion(rest).ApplyQuaternion(q);
            along.AddScaledVector(up, -along.Dot(up)).Normalize();
            return to.SetFromRotationMatrix(new Matrix4().MakeBasis(along, up, new Vector3().CrossVectors(along, up)));
        }

        /// A bag on its handles. `node` sits where the fist is, its x along the handles, the bag down its -y.
        public sealed class Swing
        {
            /// Where the weight of a bag is under the fist (m).
            const double Length = 0.28;
            /// How fast it swings back under the hand (per second), and how fast it comes to rest: heavy, so once over and still.
            const double Spring = 6.5, Drag = 8;
            /// The furthest a carried bag leans (radians): it is held, not whirled about.
            const double Lean = 0.13, MaxStep = 1 / 60.0;

            readonly Object3D node;
            readonly Quaternion rest;
            /// Where the weight is over the ground, and how fast it goes.
            double bobX, bobZ, speedX, speedZ;
            readonly Vector3 was = new Vector3(), at = new Vector3(), up = new Vector3();
            double? last;
            public Swing(Object3D node) => (this.node, rest) = (node, node.quaternion.Clone());

            public void Move(double t, Carrier by)
            {
                var hand = node.parent;
                hand.UpdateWorldMatrix(true, false);
                at.Copy(node.position).ApplyMatrix4(hand.matrixWorld);
                double dt = last.HasValue ? t - last.Value : -1;
                last = t;
                if (dt < 0 || dt > 0.5 || was.DistanceTo(at) > 0.6)
                {
                    (bobX, bobZ) = (at.x, at.z);
                    speedX = speedZ = 0;
                }
                else if (dt > 0)
                {
                    int n = (int)Math.Ceiling(dt / MaxStep);
                    double h = dt / n, vx = (at.x - was.x) / dt, vz = (at.z - was.z) / dt;
                    for (var i = 1; i <= n; i++)
                    {
                        double k = (double)i / n;
                        speedX += (Spring * Spring * (was.x + (at.x - was.x) * k - bobX) + Drag * (vx - speedX)) * h;
                        speedZ += (Spring * Spring * (was.z + (at.z - was.z) * k - bobZ) + Drag * (vz - speedZ)) * h;
                        bobX += speedX * h;
                        bobZ += speedZ * h;
                    }
                }
                was.Copy(at);
                double x = (bobX - at.x) / Length, z = (bobZ - at.z) / Length;
                // Against the leg it can only lean one way: out.
                if (by?.away != null)
                {
                    double into = Math.Min(0, x * by.away.x + z * by.away.z);
                    x -= into * by.away.x;
                    z -= into * by.away.z;
                }
                double far = Math.Sqrt(x * x + z * z);
                double lean = far > 1e-6 ? Math.Tan(Lean * Math.Tanh(far / Lean)) / far : 0;
                // Down the string is down the bag.
                up.Set(-x * lean, 1, -z * lean).Normalize();
                Hangs(hand, rest, up, by?.forward, node.quaternion);
                node.quaternion.Premultiply(hand.GetWorldQuaternion(new Quaternion()).Invert());
            }
        }
    }
}
