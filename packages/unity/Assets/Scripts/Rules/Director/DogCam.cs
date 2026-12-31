// From packages/director/src/dogCam.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The dog camera: Sergeant Biscuit wears a bodycam too. When he ran somebody down, the video shows the
    /// end of it from his chest; failing that, him nosing out somebody who hid; failing that, now and then, the time somebody petted him. Never more than
    /// one, and a call without him has none, so its video is exactly what it was.
    /// </summary>
    public sealed partial class DogCut
    {
        public List<double> cut;
        public string kind;
    }

    public static class DirectorDogCam
    {
        /// <summary>The chase: this long before he has him at most and at least, and a moment of holding on.</summary>
        internal const double CHASE_MAX_S = 5.6;

        internal const double CHASE_MIN_S = 3.6;

        internal const double GRAB_TAIL_S = 0.9;

        internal const double PET_CUT_S = 3;

        /// <summary>Nosing somebody out: the last of the trail, and long enough to see who is sitting there.</summary>
        internal const double FIND_LEAD_S = 3.8;

        internal const double FIND_TAIL_S = 1.8;

        /// <summary>Shorter than this is a flash, not a shot.</summary>
        internal const double SHORTEST_S = 2;

        public static readonly List<string> DOG_CHASE_LINES = new List<string> {
            "This footage is from Sergeant Biscuit. His camera has never malfunctioned.",
            "The K9's camera was on the whole time. It was the only one that was.",
            "Sergeant Biscuit also wears a camera. The department was not aware it worked.",
        };

        public static readonly List<string> DOG_FIND_LINES = new List<string> {
            "Sergeant Biscuit followed a smell. The smell was the suspect.",
            "The suspect was located by the only officer who was looking.",
            "This is the K9's camera. The hiding place did not work on the K9.",
        };

        /// <summary>Somebody has got down behind something, whoever finds them.</summary>
        public static readonly List<string> HIDE_LINES = new List<string> {
            "At this point, nobody knows where the suspect is. The suspect is hiding.",
            "The suspect is now hiding. This is also a crime.",
            "The officers lose the suspect. The camera keeps recording.",
        };

        public static readonly List<string> DOG_PET_LINES = new List<string> {
            "The officer places a hand on the K9. The contact was found to be within policy.",
            "The K9's camera also recorded this. It was submitted as evidence.",
            "The officer debriefs the K9.",
        };

        /// <summary>The dog's stretch of the video, clear of the freeze frames at `stops`; null when he had no moment.</summary>
        public static DogCut DogCut(IDogCutRec rec, List<double> stops = null)
        {
            stops ??= new List<double>();
            var his = rec.events.FindAll(e => e.type == "k9");
            List<double> Shown(double from, double to)
            {
                // Only while he is on the recording, and from the last freeze frame on.
                var seen = rec.frames.FindAll(f => f.k9 != null && f.t >= from && f.t <= to);
                if (seen.Count == 0) return (List<double>)null;
                var a = Js.Max(
                    new List<double> { seen[0].t, Js.Spread(stops.FindAll(s => s >= from && s < to - SHORTEST_S)) }
                );
                var b = Js.Min(
                    new List<double> { rec.duration, seen[seen.Count - 1].t, Js.Spread(stops.FindAll(
                        s => s > a
                        && s <= to
                    )) }
                );
                return b - a >= SHORTEST_S ? new List<double> { a, b } : null;
            }
            double grab = his.FindIndex(e => e.result == "grab");
            var sent = his.Slice(0, Math.Max(0, grab)).Reversed().Find(e => e.result == "sent");
            if (sent != null)
            {
                var end = his[(int)grab].t;
                var lead = Math.Min(CHASE_MAX_S, Math.Max(CHASE_MIN_S, end - sent.t + 0.7));
                var cut = Shown(Math.Max(0, end - lead), end + GRAB_TAIL_S);
                return cut != null ? new DogCut { cut = cut, kind = "chase" } : null;
            }
            var found = his.Find(e => e.result == "found");
            var nosed = found != null ? Shown(Math.Max(0, found.t - FIND_LEAD_S), found.t + FIND_TAIL_S) : null;
            if (nosed != null) return new DogCut { cut = nosed, kind = "find" };
            var pet = his.Find(e => e.result == "pet");
            if (pet == null || !DirectorNarration.Pick(rec.seed, "dogPet", new List<bool> { true, false })) return null;
            var cut1 = Shown(pet.t, pet.t + PET_CUT_S);
            return cut1 != null ? new DogCut { cut = cut1, kind = "pet" } : null;
        }
    }
}
