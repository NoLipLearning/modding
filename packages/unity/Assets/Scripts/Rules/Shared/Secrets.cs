// From packages/shared/src/secrets.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Town secrets: the jokes hidden around the patrol map. Finding one changes nothing in play; it is
    /// a line on the "Town secrets" list in the personnel file, kept per player like rank.
    ///
    /// `look` secrets count as found when you look straight at them from close by for a second; the
    /// `do` ones need something done there and arrive in a later step (they are listed, not yet built).
    /// Only built secrets count towards the total shown, so the list never asks for the impossible.
    /// </summary>
    public sealed partial class TownSecret
    {
        public string id;
        /// <summary>Number on the list (the town plan's numbering).</summary>
        public double n;
        public string name;
        public string how;
        /// <summary>Where to look (x, z on the patrol map) and from how far away (m).</summary>
        public XZ at;
        public double? r;
        /// <summary>In the town now.</summary>
        public bool built;
        /// <summary>
        /// For a `do` secret, what sets it off (the sim checks it, so co-op players both see it):
        /// `use` presses the use key there facing it (`presses` times in a row), `stand` waits there
        /// `secs`, `light` holds the flashlight on it from within `r` for `secs`.
        /// </summary>
        public TownSecretTrigger trigger;
        /// <summary>What answers (a name for the caption) and what it says; one line per press for `presses`.</summary>
        public string who;
        public List<string> lines;
    }

    public sealed partial class TownSecretTrigger
    {
        public string kind;
        public double? secs;
        public double? presses;
    }

    public static class SharedSecrets
    {
        internal static TownSecret Look(double n, string id, string name, double x, double z, double r = 9) =>
            new TownSecret {
                id = id,
                n = n,
                name = name,
                how = "look",
                at = new XZ { x = x, z = z },
                r = r,
                built = true,
            };

        internal static TownSecret Act(
            double n,
            string id,
            string name,
            double x,
            double z,
            double r,
            TownSecretTrigger trigger,
            string who,
            List<string> lines
        ) =>
            new TownSecret {
                id = id,
                n = n,
                name = name,
                how = "do",
                at = new XZ { x = x, z = z },
                r = r,
                built = true,
                trigger = trigger,
                who = who,
                lines = lines,
            };

        internal static TownSecret Later(double n, string id, string name, string how = "do") =>
            new TownSecret { id = id, n = n, name = name, how = how, built = false };

        public static readonly List<TownSecret> TOWN_SECRETS = new List<TownSecret> {
            Look(1, "ghost-sign", "Ghost sign", 24.5, -89, 16),
            Look(2, "zero-days", "Zero days", 19.2, -89),
            Look(3, "regret", "Regret", 10.6, -10.8, 12),
            Look(4, "maybe-out", "In and maybe out", 34.2, -73.5),
            Later(5, "ali-i-inn", "Ali I Inn", "look"),
            Look(6, "no-vacancy", "No vacancy, some vacancy", 60.2, -43.5),
            Later(7, "still-for-lease", "Still for lease", "look"),
            Look(8, "the-pines", "The pines", -64, -53),
            Look(9, "flamingo", "Flamingo census", 66, 24),
            Look(10, "self-reported", "Self-reported", 77.6, 36.2),
            Look(11, "budget-rip", "Budget, RIP", 76.2, 80.5, 6),
            Look(12, "word-of-the-day", "Word of the day", 62, 70, 12),
            Look(13, "water-tower", "Water tower", -30, 100, 45),
            Later(14, "unit-14-was-here", "Unit 14 was here", "look"),
            Later(15, "eventually", "Eventually", "look"),
            Look(16, "reviews", "Reviews", -9.5, 22, 7),
            Look(17, "free-cursed", "Free, cursed", 68.1, -31.5),
            Later(18, "under-the-pier", "Something under the pier", "look"),
            Look(19, "bottle", "Message in a bottle", 96.2, -20, 5),
            Later(20, "bell", "Bell", "look"),
            Later(21, "the-cat", "The cat", "look"),
            Look(22, "initials", "Initials", -23.5, 30, 7),
            Look(23, "googly", "Googly", -7, -34, 5),
            Act(
                24,
                "evidence-return",
                "Evidence return",
                23.5,
                -88.7,
                1.6,
                new TownSecretTrigger { kind = "use" },
                "EVIDENCE SLOT",
                new List<string> { "*tape rewinding* ... *thunk*" }
            ),
            Later(25, "chiefs-spot", "The Chief's spot"),
            Later(26, "open-for-you", "Open for you"),
            Act(
                27,
                "crime-scene",
                "Sir, this is a crime scene",
                26,
                -40.2,
                2.2,
                new TownSecretTrigger { kind = "use", presses = 3 },
                "DRIVE-THRU",
                new List<string> {
                    "Welcome to Burger Warrant, can I take your *static*",
                    "We do not serve police. We do serve police. Which one are you?",
                    "Sir, this is a crime scene.",
                }
            ),
            Later(28, "tube-man-down", "Tube man down"),
            Later(29, "brownout", "Brownout"),
            Act(
                30,
                "occupied",
                "Occupied",
                -24.4,
                37.1,
                1.8,
                new TownSecretTrigger { kind = "use" },
                "SOMEONE INSIDE",
                new List<string> { "Occupied!" }
            ),
            Later(31, "unit-13", "Unit 13"),
            Act(
                32,
                "founders-rest",
                "Founder's rest",
                -14,
                28,
                7,
                new TownSecretTrigger { kind = "light", secs = 3 },
                "THE FOUNDER",
                new List<string> { "*snore*" }
            ),
            Act(
                33,
                "train",
                "Train",
                -95.5,
                0,
                6,
                new TownSecretTrigger { kind = "stand", secs = 60 },
                "TRAIN",
                new List<string> { "*HORN, very close* ... no train." }
            ),
            Act(
                34,
                "paid-leave-unofficial",
                "Paid leave, unofficial",
                -71.3,
                -15.4,
                1.6,
                new TownSecretTrigger { kind = "use" },
                "YOU",
                new List<string> { "Took a moment." }
            ),
            Later(35, "pet-the-cat", "Pet the cat"),
            Later(36, "the-ducks", "The ducks"),
            Look(37, "down-here", "Somebody down there", -37.4, -20.4, 8),
            Act(
                38,
                "acting-chief",
                "Acting Chief",
                38.4,
                -90.8,
                2.4,
                new TownSecretTrigger { kind = "use" },
                "YOU",
                new List<string> { "Sir? ... That's a mop." }
            ),
            Act(
                39,
                "now-serving",
                "Now serving",
                20.9,
                -89.5,
                1.3,
                new TownSecretTrigger { kind = "use" },
                "TICKET MACHINE",
                new List<string> { "*prints* ... 904." }
            ),
        };

        /// <summary>How far off straight ahead (radians) a secret can be and still count as looked at.</summary>
        public const double SECRET_LOOK_CONE = 0.32;

        /// <summary>Seconds of looking that find it.</summary>
        public const double SECRET_LOOK_TIME = 1;

        /// <summary>
        /// Which `look` secret (not in `found`) the camera at (x, z), facing the direction (dx, dz), is
        /// looking straight at, if any.
        /// </summary>
        public static TownSecret SecretInView(double x, double z, double dx, double dz, JsSet<string> found)
        {
            var len = Js.Or(V8.Hypot(dx, dz), 1);
            foreach (var s in TOWN_SECRETS)
            {
                if (!s.built || s.how != "look" || s.at == null || found.Has(s.id)) continue;
                var ox = s.at.x - x;
                var oz = s.at.z - z;
                var d = V8.Hypot(ox, oz);
                if (d > (s.r ?? 9)) continue;
                // Standing on top of it counts; otherwise it has to be near the middle of the view.
                if (d < 1.5) return s;
                var cos = (ox * dx + oz * dz) / (d * len);
                if (cos >= V8.Cos(SECRET_LOOK_CONE)) return s;
            }
            return null;
        }
    }
}
