using System;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// Light that flashes, kept gentle on the eyes. A big part of the picture going bright and dark more than three times a second can set off
    /// a seizure (WCAG 2.3.1), and is no fun for anybody. So what flickers fast is only ever the small thing itself (the bulb, the flame).
    /// What it throws on its surroundings is slow. Check: `ALONE=flashes node tools/unity/playcs/whole.mjs`.
    public static class Flashing
    {
        /// What a police light bar throws on the street, each from 0 to 1. Red slides over into blue 1.6 times a second, in step with the
        /// bulbs, and it is never dark in between. (The bulbs stutter as before.)
        public static (double red, double blue) Bar(double t)
        {
            var s = Math.Sin(t * 1.6 * 2 * Math.PI);
            return (0.35 + 0.35 * s, 0.35 - 0.35 * s);
        }

        /// How strongly a shot lights up what is near the gun: by day hardly at all.
        public static double Shot() => 3 + 11 * TimeOfDay.LitLevel();
    }

    /// The whole picture blown out for a moment (being tased). At most once a second, whoever asks. Shots never do this.
    public sealed class Blowout
    {
        double since = double.PositiveInfinity;
        public double Now { get; private set; }
        public void Start(double k)
        {
            if (since < 1) return;
            (Now, since) = (k, 0);
        }
        public void Update(double dt)
        {
            Now = Math.Max(0, Now - dt * 10);
            since += dt;
        }
        public void Clear() => (Now, since) = (0, double.PositiveInfinity);
    }
}
