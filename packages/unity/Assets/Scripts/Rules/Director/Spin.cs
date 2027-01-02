// From packages/director/src/spin.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Press
    {
        public List<string> lines;
        public string spoken;
    }

    public static class DirectorSpin
    {
        public static string SeverityOf(Review r)
        {
            if (r.officerDown || r.dead || r.unjustified > 0 || r.civiliansHitByOfficer > 0) return "disaster";
            // The suspect's shots count too: "nothing happened" is for calls where nothing did.
            if (r.injured || r.fled || r.shots > 0 || r.driverShots > 0 || r.civilians?.Exists(c => c.outcome is "hurt" or "killed") == true) return "messy";
            return "clean";
        }

        internal static readonly List<string> OPEN = new List<string> {
            "Paid Leave PD officers responded to a call for service and acted in accordance with their training.",
            "Officers of the Paid Leave PD responded promptly, by department standards.",
            "Paid Leave PD units arrived on scene and assessed the situation, as they are paid to do.",
            "The Paid Leave PD responded to a report from a concerned member of the public.",
            "Officers arrived on scene and took control of the situation, broadly speaking.",
        };

        internal static readonly Table<List<string>> SPIN = new Table<List<string>> {
            ["clean"] = new List<string> {
                "No complaints have been filed at this time.",
                "Nothing happened, and the department is looking into why.",
                "The call was resolved without incident. Internal Affairs has asked to see the footage anyway.",
                "No force was required. Command staff have been notified, and are concerned.",
                "The officer followed procedure throughout. This is being treated as an isolated incident.",
            },
            ["messy"] = new List<string> {
                "The situation evolved rapidly, which is not the department’s fault.",
                "Mistakes may have been made, but not by anyone the department employs.",
                "The officer made split-second decisions, several of them, in a row.",
                "The department stands by its officer, at a respectful distance.",
                "Lessons will be learned. Which lessons has not been decided.",
            },
            ["disaster"] = new List<string> {
                "The department is confident that the officer’s actions were consistent with something.",
                "The footage does not show what it appears to show.",
                "The department urges the public not to watch the video it has just released.",
                "At no point was the officer not in control, according to the officer.",
                "This was a tragic, unavoidable incident that the department avoided preventing.",
            },
        };

        internal static readonly List<string> LEAVE = new List<string> {
            "The officer has been placed on paid leave, per department policy.",
            "As is customary, the officer has been placed on paid leave.",
            "The officer has been placed on paid leave and is said to be relaxing.",
            "The officer has been placed on paid leave, pending a review of the paid leave.",
            "In keeping with tradition, the officer has been placed on paid leave.",
        };

        internal static readonly List<string> CLOSE = new List<string> {
            "The department will have no further comment.",
            "Questions may be submitted in writing, where they will be filed.",
            "The investigation is ongoing, in the sense that it exists.",
            "The department thanks the community for its patience, which it is not entitled to.",
            "An internal review will be conducted by the officer’s close personal friends.",
        };

        public static Press PressStatement(Recording rec, Review r, Func<string, List<string>, string> P)
        {
            var sev = SeverityOf(r);
            var fired = rec.events.Exists(e => e.type == "shot" && Js.Same(e.by, "officer"));
            var spin = P($"spin-{sev}", SPIN[sev]);
            var leave = fired ? P("leave", LEAVE) : null;
            var lines = new List<string> {
                P("press-open", OPEN),
                spin,
                Js.Spread(Js.Truthy(leave) ? new List<string> { leave } : new List<string>()),
                P("press-close", CLOSE),
            };
            return new Press {
                lines = lines,
                spoken = new List<string> {
                    spin,
                    Js.Spread(Js.Truthy(leave) ? new List<string> { leave } : new List<string>()),
                }.Join(" "),
            };
        }
    }
}
