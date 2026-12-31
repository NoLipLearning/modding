// From packages/sim/src/officerActing.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class OfficerActing
    {
        /// <summary>
        /// What the officers look like from outside: a co-op partner, Unit 14, and your own officer in the
        /// incident video. The player decides where they stand and look; the face and the small moves are here.
        /// </summary>
        /// <summary>The officer's hands as the bodycam shows them, and the gesture anybody else sees the officer make.</summary>
        internal static readonly Table<string> SEEN_AS = new Table<string> {
            ["point"] = "point",
            ["pointHip"] = "point",
            ["pointDown"] = "pointDown",
            ["pointAway"] = "outThere",
            ["thumbBack"] = "thumb",
            ["stop"] = "stop",
            ["stopBoth"] = "whoa",
            ["handsUp"] = "openUp",
            ["turnRound"] = "roll",
            ["keyTwist"] = "roll",
            ["wheel"] = "openUp",
            ["dropIt"] = "pointDown",
            ["crossWrists"] = "sweep",
            ["beckon"] = "beckon",
            ["crook"] = "beckon",
            ["shoo"] = "wave",
            ["easyNow"] = "whoa",
            ["palm"] = "palm",
            ["shrug"] = "shrug",
            ["fling"] = "fling",
            ["chop"] = "chop",
            ["chops"] = "chops",
            ["self"] = "self",
            ["slap"] = "slap",
            ["count"] = "count",
            ["wag"] = "noNo",
            ["watching"] = "point",
            ["hello"] = "stop",
            ["thumbsUp"] = "nods",
            ["okay"] = "nod",
            ["followFinger"] = "point",
            ["knock"] = "fistShake",
            ["radio"] = "radio",
            ["handOut"] = "give",
            ["license"] = "paper",
            ["notebook"] = "write",
            ["ticket"] = "paper",
            ["watch"] = "watch",
            ["gloves"] = "rubHands",
            ["knuckles"] = "rubHands",
            ["dustOff"] = "sweep",
            ["plant"] = "palm",
            ["plantTip"] = "palm",
        };

        /// <summary>The hands an order or a question opens with: in front of the bodycam, and on the officer's body.</summary>
        public static readonly Table<string> ORDER_HANDS = new Table<string> {
            ["license"] = "handOut",
            ["ticket"] = "ticket",
            ["stop"] = "stop",
            ["hands"] = "handsUp",
            ["getBack"] = "stop",
            ["leave"] = "shoo",
            ["drop"] = "dropIt",
            ["engine"] = "keyTwist",
            ["wheel"] = "wheel",
            ["comeHere"] = "beckon",
            ["walkback"] = "beckon",
            ["out"] = "pointAway",
            ["turn"] = "turnRound",
            ["knees"] = "pointDown",
            ["ground"] = "pointDown",
            ["behind"] = "crossWrists",
            ["calm"] = "easyNow",
            ["explain"] = "count",
            ["warn"] = "wag",
            ["arrest"] = "crossWrists",
            ["sobriety"] = "followFinger",
            ["whose"] = "point",
            ["weapons"] = "self",
        };

        /// <summary>An order's opening gesture, for whoever is looking at the officer.</summary>
        public static void OfficerOrders(World world, string id, double oi = 0)
        {
            if (ORDER_HANDS.Has(id))
                StageRules.ActBeat(world, Others.OfficerWho(oi), new ActBeatB { @do = SEEN_AS[ORDER_HANDS[id]] });
        }

        /// <summary>The officer (`oi`) does something on a word: their own hands in the bodycam, and their body for the rest.</summary>
        public static void OfficerDoes(World world, IOfficerBeatB b, double oi = 0)
        {
            Beats.OfficerBeat(world, b, oi);
            var seen = b.@do ?? (Js.Truthy(b.hands) ? SEEN_AS[b.hands] : null);
            if (Js.Truthy(seen)) StageRules.ActBeat(world, Others.OfficerWho(oi), new ActBeatB { @do = seen });
        }

        /// <summary>Near enough to somebody to be dealing with them (metres).</summary>
        internal const double DEALING = 7;

        internal const double HURT_HP = 40;

        internal const double RUNNING = 3.4;

        public static Cue OfficerCue(World world, Officer o)
        {
            var busy = Js.Truthy(o.weapon) || o.seated == true || o.carry != null || o.strip == true || o.cuffProg > 0;
            var hands = busy ? "none" : "both";
            Cue Cue(string key, List<string> faces, List<string> idle = null, double? every = null) =>
                new Cue {
                    key = key,
                    faces = faces,
                    hands = hands,
                    idle = idle != null ? idle : null,
                    every = Js.Truthy(every) ? every : (double?)null,
                };
            var grave = world.incident.serious != null || DialogueTakes.NO_JOKE.Contains(world.incident.id);
            if (o.away == true) return Cue("away", new List<string> { "spacedOut" });
            if (world.officers.Exists(x => x != o && (x.down != null || !x.alive)))
                return Cue("partnerDown", new List<string> { "panicked", "alarmed", "pleading" }, null, 2.6);
            if (o.hp < HURT_HP) return Cue("hurt", new List<string> { "wincing", "hurt", "bitingBack" }, null, 3);
            if (Js.Truthy(o.weapon))
                return o.aimBlend > 0.5
                    ? Cue("aim", new List<string> { "stubborn", "snarling", "alarmed" }, null, 3)
                    : Cue("armed", new List<string> { "alarmed", "suspicious", "stubborn" }, null, 3.5);
            if (o.cuffProg > 0)
                return Cue(
                    "cuff",
                    grave ? new List<string> { "stubborn" } : new List<string> { "stubborn", "smug" },
                    null,
                    1.6
                );
            if (V8.Hypot(o.vel.x, o.vel.z) > RUNNING)
                return Cue("run", new List<string> { "alarmed", "stubborn", "exhausted" }, null, 3);
            if (o.seated == true)
                return Cue(
                    "ride",
                    grave ? new List<string> { "listening" } : new List<string> { "bored", "spacedOut", "remembering" }
                );
            var near = new List<Driver> {
                world.driver,
                Js.Spread(world.extras),
            }.Find(d => SharedMath.Dist2d(d.pos, o.pos) < DEALING);
            if (near != null && world.opts.patrol != true)
            {
                if (near.hp <= 0)
                    return Cue(
                        "dead",
                        new List<string> { "dreading", "resigned", "disbelief" },
                        new List<string> { "lookDown", "shake" }
                    );
                if (near.state == "cuffed")
                    return Cue(
                        "caught",
                        grave
                            ? new List<string> { "resigned", "exhausted" }
                            : new List<string> { "proud", "exhausted", "smug" },
                        new List<string> { "nod", "puff" }
                    );
                return grave
                    ? Cue("hear", new List<string> { "listening", "dreading" }, new List<string> { "slowNod", "nod" })
                    : Cue(
                        "hear",
                        new List<string> { "listening", "skeptical", "suspicious", "judgmental" },
                        new List<string> { "nod", "cock", "chinUp", "slowNod" }
                    );
            }
            return grave
                ? Cue("about", new List<string> { "listening", "stubborn" }, new List<string> { "nod", "shift" })
                : Cue(
                    "about",
                    new List<string> { "stubborn", "bored", "proud", "spacedOut", "amused" },
                    new List<string> { "shift", "puff", "watch", "nod", "rubHands" }
                );
        }
    }
}
