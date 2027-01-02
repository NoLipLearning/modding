// From packages/shared/src/stage.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LineBeat
    {
        public string @do;
        /// <summary>The officer's own hands do this. Theirs alone: whoever says the line.</summary>
        public string hands;
        /// <summary>Pulls this face from here on (null: lets the held face go).</summary>
        public string face;
        public string on;
        /// <summary>Seconds after that word.</summary>
        public double? late;
        /// <summary>Who does it, when it isn't the one talking: somebody listening.</summary>
        public string who;
        public string hand;
    }

    public sealed partial class PersonAct
    {
        public string who;
        public string @do;
        public string arms;
        public string to;
        /// <summary>walk: how close they come (metres), and what they do when they get there.</summary>
        public double? stop;
        public string then;
        /// <summary>walk: only while the officer isn't looking at them.</summary>
        public bool? wary;
        /// <summary>walk: how fast (m/s; an ordinary walk if left out).</summary>
        public double? pace;
        /// <summary>walk: dragging the left leg.</summary>
        public bool? limp;
        /// <summary>walk: barely on their feet, 0 to 1: arms out for balance, weaving, stopping and rushing on.</summary>
        public double? stagger;
        /// <summary>From now on they twitch this much, 0 (not at all) to 1: head, shoulders, hands.</summary>
        public double? twitch;
        /// <summary>sit: height of the seat (0.45 a bench or couch, 0.75 a bar stool).</summary>
        public double? h;
        /// <summary>point, look and the other short ones: for how long (seconds).</summary>
        public double? secs;
        /// <summary>What is in the right hand from now on (null: nothing).</summary>
        public string hold;
        /// <summary>Puts down what they hold: at their feet, or on the piece or point `to`.</summary>
        public bool? put;
        public string wear;
        public string unwear;
        /// <summary>The face they pull from now on, over whatever they would show (null: their own again).</summary>
        public string face;
    }

    public sealed partial class StagePiece
    {
        /// <summary>Which model (see the client's `setKit.ts`).</summary>
        public string kind;
        /// <summary>A point of the place, or `suspectCar`.</summary>
        public string at;
        /// <summary>Needed when an act changes it or a person goes to it.</summary>
        public string id;
        /// <summary>Metres from there, in the scene's own direction (for a car: +z ahead of it, +x its left side).</summary>
        public IStagePieceOff off;
        public double? rotY;
        public double? scale;
        /// <summary>Not there at first: it appears when an act sets it to anything else.</summary>
        public bool? gone;
        /// <summary>Blocks people and bullets: a box this size standing on the spot.</summary>
        public StagePieceSolid solid;
        public Table<object> @params;
        /// <summary>Only at these places (a call that can happen at several).</summary>
        public List<string> sites;
        /// <summary>Only when this version of the story is the true one (the `id` of a `cast` entry).</summary>
        public string version;
    }

    public sealed partial class StagePerson
    {
        /// <summary>Starts here instead of their own start point.</summary>
        public string at;
        public IStagePieceOff off;
        public string @do;
        public string arms;
        public double? h;
        /// <summary>Who or what they face while doing it.</summary>
        public string to;
        public string hold;
        public List<string> wear;
        /// <summary>Looks somewhere else whenever the officer looks at them.</summary>
        public bool? shy;
        /// <summary>Keeps their back away from the officer: whatever is on it stays out of sight.</summary>
        public bool? hidesBack;
        /// <summary>The leg they favour, all call long: they walk and run with a limp, and slower.</summary>
        public string limp;
        /// <summary>Only at these places.</summary>
        public List<string> sites;
        /// <summary>Laid over the rest when this version of the story is the true one.</summary>
        public Table<StagePersonVersions> versions;
    }

    public sealed partial class Stage
    {
        public List<StagePiece> pieces;
        public Table<StagePerson> people;
        /// <summary>Laid over the stopped car's own settings (`color`, `plate`, `type`, `wrecked`...).</summary>
        public Table<object> car;
    }

    public static class SharedStage
    {
        /// <summary>How a body is held. It stays so until an order, a fright or another act ends it.</summary>
        public static readonly List<string> BODIES = new List<string> {
            "stand",
            "sit",
            "sitFloor",
            "crouch",
            "lie",
            "lean",
            "squat",
            "kneelOne",
            "sitCross",
            "slouch",
            "sitForward",
            "leanOver",
        };

        /// <summary>What the arms do meanwhile (`free`: whatever suits the body and what is in the hand).</summary>
        public static readonly List<string> ARMS = new List<string> {
            "free",
            "foldArms",
            "hipHands",
            "call",
            "drink",
            "holdNose",
            "holdArm",
            "handsBack",
            "carry",
            "hover",
            "photo",
            "clasped",
            "oneHip",
            "hugSelf",
            "thinking",
            "onHead",
            "coverFace",
            "coverEars",
            "holdBelly",
            "rubNeck",
            "shadeEyes",
            "thumbsBelt",
            "wring",
            "signing",
            "oneUp",
            "bothUp",
        };

        /// <summary>Things done once (about a second), after which the person goes back to what they were doing.</summary>
        public static readonly List<string> GESTURES = new List<string> {
            "point",
            "shove",
            "pat",
            "wave",
            "keys",
            "tryHandle",
            "knock",
            "salute",
            "offer",
            "fanFace",
            "dustOff",
            "throwHands",
        };

        /// <summary>
        /// Whole-body acting for close-up scenes (sim/src/acting.ts has the poses): behind the wheel, on the
        /// ground, in cuffs and on the back seat. Each holds until the next `do`.
        /// </summary>
        public static readonly List<string> MOVES = new List<string> {
            "sill",
            "dig",
            "papers",
            "readPaper",
            "palms",
            "leanOut",
            "wheel",
            "sign",
            "pullDoor",
            "seatOut",
            "pulledOut",
            "elbow",
            "kick",
            "zapped",
            "wristHeld",
            "pullFree",
            "rollOver",
            "cuffedSit",
            "lifted",
            "cuffedStand",
            "lift",
            "backSeat",
            "backSeatAway",
            "squareUp",
            "backOff",
            "begKneel",
            "sob",
            "laughBent",
            "outOfBreath",
            "dance",
            "stagger",
            "tantrum",
            "retch",
            "shiver",
            "peek",
            "shadowBox",
            "preach",
            "flex",
            "tieShoe",
            "sitDown",
            "getUp",
            "fallBack",
            "hugKnees",
            "cuffedKneel",
            "cuffedSulk",
            "handsOnWheel",
            "headOnWheel",
            "wheelDrum",
            "climbOut",
            "tumbleOut",
        };

        /// <summary>Faces people can pull (client/src/render/expressionStyles.ts draws them).</summary>
        public static readonly List<string> FACES = new List<string> {
            "disbelief",
            "sheepish",
            "smug",
            "alarmed",
            "deadpan",
            "amused",
            "sideeye",
            "pleading",
            "disgusted",
            "confused",
            "exhausted",
            "relieved",
            "terrified",
            "panicked",
            "trembling",
            "frozen",
            "furious",
            "irritated",
            "resentful",
            "offended",
            "guilty",
            "evasive",
            "innocent",
            "forcedSmile",
            "sarcastic",
            "laughing",
            "goofy",
            "eyeRoll",
            "tearful",
            "devastated",
            "disappointed",
            "ashamed",
            "flirty",
            "impressed",
            "judgmental",
            "embarrassed",
            "yelling",
            "defiant",
            "hurt",
            "listening",
            "suspicious",
            "skeptical",
            "nervousLaugh",
            "caught",
            "scheming",
            "bragging",
            "bored",
            "spacedOut",
            "proud",
            "jealous",
            "gagging",
            "wincing",
            "sulking",
            "begging",
            "stunned",
            "chokingUp",
            "fuming",
            "fakeCrying",
            "whispering",
            "shushing",
            "mockShock",
            "remembering",
            "lightbulb",
            "sniffling",
            "starstruck",
            "lovestruck",
            "scoffing",
            "snarling",
            "dreading",
            "hopeful",
            "grateful",
            "bargaining",
            "stubborn",
            "bitingBack",
            "resigned",
            "delirious",
            "manic",
            "wailing",
        };

        /// <summary>
        /// Beats: small things done on the words of a line, by whoever says it or whoever hears it. Head and
        /// chest first, then the hands; the last four are the officer's own, seen in front of the bodycam.
        /// </summary>
        public static readonly List<string> BEATS = new List<string> {
            "nod",
            "nods",
            "shake",
            "chinUp",
            "lookDown",
            "lookAway",
            "headBack",
            "leanIn",
            "drawBack",
            "sag",
            "shrug",
            "palm",
            "fling",
            "chop",
            "chops",
            "point",
            "self",
            "thumb",
            "outThere",
            "wave",
            "stop",
            "slap",
            "brow",
            "give",
            "doubleTake",
            "scan",
            "lookUp",
            "noNo",
            "slowNod",
            "cock",
            "recoil",
            "bounce",
            "shift",
            "puff",
            "laugh",
            "flinch",
            "startle",
            "duck",
            "pushDoor",
            "twist",
            "openUp",
            "whoa",
            "plead",
            "rubHands",
            "scratch",
            "temple",
            "facepalm",
            "swear",
            "sweep",
            "roll",
            "thisBig",
            "pinch",
            "pointDown",
            "clap",
            "fistShake",
            "count",
            "wipeEyes",
            "cough",
            "watch",
            "rubNeckOnce",
            "beckon",
            "write",
            "radio",
            "paper",
        };

        /// <summary>
        /// The officer's own hands, seen in front of the bodycam: every move a line can ask for, and how long
        /// after it starts it lands (seconds; the client draws them, gestureKeys.ts). See docs/staging.md.
        /// </summary>
        public static readonly Table<double?> HANDS = new Table<double?> {
            ["point"] = 0.3,
            ["pointHip"] = 0.28,
            ["pointDown"] = 0.34,
            ["pointAway"] = 0.42,
            ["thumbBack"] = 0.32,
            ["stop"] = 0.28,
            ["stopBoth"] = 0.3,
            ["handsUp"] = 0.42,
            ["turnRound"] = 0.35,
            ["keyTwist"] = 0.45,
            ["wheel"] = 0.4,
            ["dropIt"] = 0.36,
            ["crossWrists"] = 0.44,
            ["beckon"] = 0.3,
            ["crook"] = 0.34,
            ["shoo"] = 0.38,
            ["easyNow"] = 0.4,
            ["palm"] = 0.32,
            ["shrug"] = 0.34,
            ["fling"] = 0.3,
            ["chop"] = 0.3,
            ["chops"] = 0.3,
            ["self"] = 0.32,
            ["slap"] = 0.38,
            ["count"] = 0.34,
            ["wag"] = 0.3,
            ["watching"] = 0.34,
            ["hello"] = 0.3,
            ["thumbsUp"] = 0.32,
            ["okay"] = 0.32,
            ["followFinger"] = 0.4,
            ["knock"] = 0.28,
            ["radio"] = 0.36,
            ["handOut"] = 0.36,
            ["license"] = 0.34,
            ["notebook"] = 0.4,
            ["ticket"] = 0.5,
            ["watch"] = 0.5,
            ["gloves"] = 0.5,
            ["knuckles"] = 0.5,
            ["dustOff"] = 0.34,
            ["plant"] = 0.5,
            ["plantTip"] = 1.3,
        };

        /// <summary>
        /// A line's acting in one short string (docs/staging.md, "Acting"): faces and gestures in the order they
        /// happen, `caught@badge, driver:sideeye, shrug@whatever, officer:count@two`. Null when something in it isn't a name.
        /// </summary>
        public static List<LineBeat> ReadActing(string text)
        {
            var @out = new List<LineBeat>();
            foreach (var part in text.SplitBy(","))
            {
                var m = Js.Exec(Js.Re(@"^\s*(?:([\w-]+):)?(\w+)(?:@(.+?))?\s*$", ""), part);
                if (m == null) return null;
                var who = m.At(1);
                var name = m.At(2);
                var on = m.At(3);
                // The officer has no face or body here, only hands: `officer:count@two`.
                if (who == "officer" && HANDS.Has(name))
                {
                    @out.Add(new LineBeat { hands = name, who = who, on = Js.Truthy(on) ? on : null });
                    continue;
                }
                var face = FACES.Contains(name);
                if (!face && !BEATS.Contains(name)) return null;
                @out.Add(
                    new LineBeat {
                        face = face ? name : null,
                        @do = face ? null : name,
                        on = Js.Truthy(on) ? on : null,
                        who = Js.Truthy(who) ? who : null,
                    }
                );
            }
            return @out;
        }
    }
}
