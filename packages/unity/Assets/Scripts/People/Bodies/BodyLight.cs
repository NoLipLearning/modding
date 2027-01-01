using System;
using PaidLeave.Three;
using J = PaidLeave.Animals.Sums;

namespace PaidLeave.People
{
    /// A soft light on people from the bodycam itself, so the face you are talking to can be read at night (bodyLight.ts).
    public static class BodyLight
    {
        const double Night = 0.32, Day = 0.1;
        /// How brightly the lamps glow for the hour on show (`litLevel` in timeOfDay.ts): 0 by day, 0.6 at dusk, 1 at night.
        public static Func<double> LitLevel = () => 1;

        /// Once per picture: how strong it is for the time of day being drawn.
        public static void Set(bool on = true) => PersonPaint.BodyLight = on ? Day + (Night - Day) * LitLevel() : 0;

        /// How far the bodycam has turned itself up (`uBodyCam`): what people are and wear is rolled off below white by it.
        public static double Exposure;
        public const double Knee = 0.4, Top = 0.75;
        /// The same sum as the shader's: how bright `x` (already times the exposure) may come out.
        public static double RollOff(double x) => x <= Knee ? x : Knee + (Top - Knee) * (1 - J.Exp(-(x - Knee) / (Top - Knee)));

        /// Puts the bodycam's light on a paint only people wear.
        public static PersonPaint Lit(PersonPaint paint)
        {
            paint.body = true;
            return paint;
        }
        /// The same for a material the town may share: a copy of its own, for people only.
        public static PersonPaint OwnLit(Material material) => Lit(BodyPaints.Copy(material));
        /// The same, on whatever a maker has just made for people alone. A material that can't hold it gives way to a paint that can.
        public static PersonPaint Lit(Material material) => Lit(material as PersonPaint ?? BodyPaints.Copy(material));
    }
}
