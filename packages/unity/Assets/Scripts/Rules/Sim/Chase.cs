// From packages/sim/src/chase.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The Spike Strip mission ("Pursuit run"): a short shift that is only the spike-strip pursuit and
    /// the crash it ends in, then the driver. When it is over, the run earns one named ending from how
    /// the chase went: what the strip got, and what the car went into. Pure: nothing here rolls dice.
    /// </summary>
    /// <summary>What the chase left behind, read off the patrol map once the pursuit is over.</summary>
    public sealed partial class ChaseFacts
    {
        /// <summary>spiked: the runner went over a strip. missed: it got past. unanswered: nobody took the call.</summary>
        public string outcome;
        /// <summary>The crash target's id and name ('' when it never hit anything).</summary>
        public string target;
        public string name;
        /// <summary>A strip got one of ours (a patrol car), or some innocent car in traffic.</summary>
        public bool copSpiked;
        public bool civSpiked;
        /// <summary>What was being chased ("a stolen ice cream van").</summary>
        public string what;
    }

    public sealed partial class ChaseEnding
    {
        public string id;
        public string name;
        public string text;
    }

    public static class Chase
    {
        internal const string RUNNER = "runner";

        /// <summary>Reads the pursuit's facts off the patrol world (call once the pursuit is over).</summary>
        public static ChaseFacts ChaseFacts(World w, double from = 0)
        {
            var p = w.pursuit;
            var copSpiked = false;
            var civSpiked = false;
            var target = "";
            var name = "";
            foreach (var e in w.events)
            {
                if (e.t < from) continue;
                if (e.type == "spiked" && e.id != RUNNER)
                {
                    if (e.police == true) copSpiked = true;
                    else civSpiked = true;
                }
                if (e.type == "crash")
                {
                    target = e.target;
                    name = e.name;
                }
            }
            return new ChaseFacts {
                outcome = p?.outcome ?? "unanswered",
                target = target,
                name = name,
                copSpiked = copSpiked,
                civSpiked = civSpiked,
                what = p?.what ?? "a car",
            };
        }

        /// <summary>Every ending the mission has, in the order they are checked (the first that fits wins).</summary>
        public static readonly List<ChaseEndings> CHASE_ENDINGS = new List<ChaseEndings> {
            new ChaseEndings {
                id = "friendly",
                name = "Friendly Tyres",
                text = "You spiked one of our own cars. Fleet services has opened a file with your name on it, and a smaller, angrier file inside that one.",
                fits = f => f.copSpiked,
            },
            new ChaseEndings {
                id = "collateral",
                name = "Collateral Minivan",
                text = "Your strip got a civilian. They were not fleeing. They are now not going anywhere at all. The department will send a fruit basket, and an invoice for the fruit basket.",
                fits = f => f.civSpiked,
            },
            new ChaseEndings {
                id = "unanswered",
                name = "Not My Department",
                text = "You never picked up the radio. The chase ended in a building anyway. Nobody can prove you heard it.",
                fits = f => f.outcome == "unanswered",
            },
            new ChaseEndings {
                id = "wall",
                name = "Pursuit Terminated (By a Wall)",
                text = "He drove straight past your strip and stopped himself in {name}. The building is getting a commendation. You are getting a talk.",
                fits = f => f.outcome == "missed",
            },
            new ChaseEndings {
                id = "donuts",
                name = "Drive-Thru",
                text = "He went through the front of Probable Cause Donuts. Unit 14 secured the scene, and then the crullers.",
                fits = f => f.target == "donuts",
            },
            new ChaseEndings {
                id = "station",
                name = "Self-Surrender",
                text = "He crashed into the police station. Technically he turned himself in. The desk sergeant has asked him to take a number.",
                fits = f => f.target == "pd",
            },
            new ChaseEndings {
                id = "tradein",
                name = "Trade-In",
                text = "He ended up inside Honest Dale's. Dale has already offered him a great deal on a windshield.",
                fits = f => f.target.Starts("dale"),
            },
            new ChaseEndings {
                id = "bail",
                name = "Convenient Location",
                text = "He crashed into In & Out Bail Bonds. Paperwork has never been this fast.",
                fits = f => f.target == "bail",
            },
            new ChaseEndings {
                id = "motel",
                name = "Late Check-In",
                text = "He checked into the Alibi Inn through the wall. The night clerk charged him for the room anyway.",
                fits = f => f.target.Starts("motel"),
            },
            new ChaseEndings {
                id = "sign",
                name = "Act of God",
                text = "He hit {name}. The pastor says it was a sign. It was, in fact, the sign.",
                fits = f => f.target == "church-sign"
                || f.target == "statue",
            },
            new ChaseEndings {
                id = "house",
                name = "Uninvited Guest",
                text = "He parked in somebody's living room. The homeowner says it's the most anyone has used that room in years.",
                fits = f => f.target.Starts("house"),
            },
            new ChaseEndings {
                id = "textbook",
                name = "Textbook Stop",
                text = "Strip down, tyres gone, car in {name}. The training video will use this. Your face will be blurred. His will not.",
                fits = _1 => true,
            },
        };

        /// <summary>The ending a finished chase earned.</summary>
        public static ChaseEnding ChaseEnding(ChaseFacts f)
        {
            var e = CHASE_ENDINGS.Find(x => x.fits(f));
            var name = Js.Truthy(f.name) ? f.name : "the scenery";
            var text = e.text.ReplaceAll("{name}", name);
            return new ChaseEnding {
                id = e.id,
                name = e.name,
                text = text.CharOr(0).ToUpperInvariant()
                + text.Slice(1),
            };
        }
    }
}
