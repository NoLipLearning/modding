using System;

namespace PaidLeave
{
    /// Which lamps of a car are broken, how far its windscreen is cracked, and whether its brake lights are on. For the eye only.
    /// The first two follow from its dents and the last from how it drives, both of which the rules have, so co-op players see the
    /// same without telling each other: whoever joins later gets the dents, and with them the lamps.
    public sealed partial class Cars
    {
        /// What `Sits` says of them, after the wheels: broken lamps (1 front left, 2 front right, 4 rear left, 8 rear right, added
        /// up), how far the windscreen is cracked (0 to 1), where the cracks start (-1 right to 1 left), 1 when it brakes.
        public const int Lamp = 4, LampsAt = 3 + Parts * 8 + 4 * Wheel;
        /// How deep a dent breaks a lamp that sits right there, and how deep one in front or beside it cracks the windscreen.
        const float Shatters = 0.14f, Cracks = 0.3f;
        /// Slowing down harder than this (m/s²) is braking. Letting go of the pedal is less than 1.
        const float Pedal = 2;
        /// The brake lights stay on this long after (s), and so long at a stand: then somebody pulled the handbrake.
        const float After = 0.25f, Stands = 6;

        struct Lit { public int broken; public float crack, from, left, stood; public bool brakes; }

        static void Lamps(Car c, int end, float x, float z, float deep)
        {
            ref var l = ref c.lit;
            var across = x / c.wide;
            // (A hit in the side, but at the very corner, takes the lamp round the corner too.)
            var axle = end != 0 ? end : Math.Abs(z) > c.lng * 0.8f ? Math.Sign(z) : 0;
            if (axle != 0 && deep >= Shatters)
                for (var i = 0; i < 2; i++)
                    if (Math.Abs((i == 0 ? 0.67f : -0.67f) - across) < 0.35f + 0.9f * deep) l.broken |= 1 << (axle > 0 ? i : 2 + i);
            // The whole front of the car twists, and the windscreen is the part that cannot.
            var bent = (deep - Cracks) / (1 - Cracks) * (end > 0 ? 1 : end == 0 && z > 0 ? 0.6f : 0);
            if (bent <= 0) return;
            if (l.crack == 0) l.from = Within(across, 1);
            l.crack = Math.Min(1, Math.Max(0.2f, l.crack + bent));
        }

        /// After a tick.
        static void Brakes(Car c)
        {
            ref var l = ref c.lit;
            if (c.Fresh) { l.brakes = false; return; }
            // (Stopping against a wall is not braking.)
            if (c.crash) return;
            var fast = c.v.Long;
            if (c.Brakes > Pedal) (l.brakes, l.left, l.stood) = (true, After, 0);
            else if (fast < 0.2f)
            {
                l.stood += Tick;
                if (l.stood > Stands) l.brakes = false;
            }
            else
            {
                l.left -= Tick;
                if (l.left < 0) l.brakes = false;
            }
        }
    }
}
