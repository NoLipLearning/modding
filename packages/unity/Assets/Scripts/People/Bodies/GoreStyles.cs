using System.Collections.Generic;
using PaidLeave.Sculpting;

namespace PaidLeave.People
{
    /// Which blood and holes are on show (goreStyle.ts). Picture only: nothing here touches the rules. The shapes read the same choice from `Gore.Shown`.
    public static class GoreStyles
    {
        /// How large the way in is, how wide the ring and the stain are; `comic` ink; `flat`: painted on, nothing is dug.
        public sealed class ProTune
        {
            public readonly double entry, ring, stain;
            public readonly bool comic, flat;
            internal ProTune(double entry, double ring, double stain, bool comic, bool flat = false) =>
                (this.entry, this.ring, this.stain, this.comic, this.flat) = (entry, ring, stain, comic, flat);
        }
        static readonly Dictionary<string, ProTune> tunes = new Dictionary<string, ProTune>
        {
            ["pro"] = new ProTune(1, 1, 1, false),
            ["promeaty"] = new ProTune(1.7, 1.3, 1, false),
            ["probleed"] = new ProTune(0.8, 1, 1.9, false),
            ["propaint"] = new ProTune(0.5, 1.5, 1.7, false, true),
            ["procomic"] = new ProTune(1.2, 1.7, 0.6, true),
        };

        /// `now`, `wet`, `comic` or `max`.
        public static string Style { get; private set; } = "now";
        /// `now`, `tunnel`, `crater`, `chunk` or `pro`.
        public static string Hole { get; private set; } = "pro";
        public static ProTune Tune { get; private set; } = tunes["pro"];

        /// Once, before anybody is made: what the browser game reads from its address (`?gore=`, `?hole=`). Null: not said.
        public static void Choose(string gore, string hole)
        {
            Style = gore == "wet" || gore == "comic" || gore == "max" ? gore : "now";
            hole ??= "pro";
            Tune = tunes["pro"];
            if (tunes.TryGetValue(hole, out var t)) (Tune, Hole) = (t, "pro");
            else Hole = hole == "tunnel" || hole == "crater" || hole == "chunk" || hole == "now" ? hole : "pro";
            Sculpting.Gore.Shown = new Sculpting.Gore { style = Style, pro = Hole == "pro", oldest = Hole == "now", ring = Tune.ring, stain = Tune.stain, comic = Tune.comic, painted = Tune.flat };
        }
    }
}
