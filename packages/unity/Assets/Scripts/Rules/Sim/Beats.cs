// From packages/sim/src/beats.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BeatInfoResult
    {
        public double secs;
        public double hit;
    }

    public sealed partial class Lay
    {
        public string arms;
        public string hand;
        /// <summary>How big this person makes it this time (1: as written).</summary>
        public double? size;
        /// <summary>Seconds the hands stay up before going back, because the next gesture follows at once.</summary>
        public double? hold;
    }

    /// <summary>A gesture somebody is in the middle of (or, `from` still to come, about to make).</summary>
    public sealed partial class Doing
    {
        public string @do;
        public double from;
        public string hand;
        public double? hold;
    }

    public sealed partial class LayGesturesHow
    {
        public string arms;
        public double seed;
        public string temper;
    }

    public sealed partial class BeatsShape
    {
        public double at;
        public string who;
        public string @do;
        public double? hold;
    }

    public sealed partial class OfficerBeatB
    {
        public string @do;
        public string hands;
    }

    public static class Beats
    {
        /// <summary>
        /// Beats: the small things people do with their hands, head and shoulders on the words they say, and
        /// while they listen (docs/staging.md). A beat lies on top of whatever the body is doing (sitting,
        /// standing, held in cuffs), so any call can use them. Its stroke lands on the word it belongs to: the
        /// hand sets off a moment early, the way people's do. Pure, like the moves in acting.ts.
        ///
        /// Which ones were watched in real footage (the $80 ticket stop, seconds of the long video), so the
        /// next person can check them against it. The rest are ordinary talking gestures in the same style.
        ///   palm 169 (the driver, disbelief) and 112 (the officer, at the light)   stop 118 and 186
        ///   chinUp 80, 158 and 173 (the flat stare)   leanIn 80 and 229   drawBack 150 (hears the price)
        ///   lookDown 124   lookAway 130 (hands on the wheel, straight ahead)   chop 136 (talks with a hand)
        ///   point 176 (where to sign) and 206 (at the glass)   paper 158   radio 225
        /// </summary>
        public static IBeatInfoResult BeatInfo(string name) => BeatDefs.BEAT_DEFS[name];

        internal static double Ix(string k) => SkeletonRules.POSE_KEYS.IndexOf(k);

        internal static readonly List<double> HEAD = new List<string> {
            "headX",
            "headY",
            "spineX",
            "spineY",
        }.ConvertAll(Ix);

        internal static readonly List<double> RIGHT = new List<string> { "shRx", "shRz", "elR" }.ConvertAll(Ix);

        internal static readonly List<double> LEFT = new List<string> { "shLx", "shLz", "elL" }.ConvertAll(Ix);

        internal static double Ease(double k) => k * k * (3 - 2 * k);

        /// <summary>Column `c` of a track at `t`: from nothing at the start, through its keys, back to nothing at `secs`.</summary>
        internal static double Track(List<List<double?>> keys, double c, double t, double secs) =>
            Keys.Through(
                keys.Count + 2,
                i => i == 0 ? 0 : i > keys.Count ? secs : keys[(int)(i - 1)][0].Value,
                i => i == 0 || i > keys.Count ? 0 : keys[(int)(i - 1)].At(c) ?? 0,
                t
            );

        /// <summary>Seconds into a beat of a line that its stroke lands, so it can set off that much early.</summary>
        public static double StrokeAt(LineBeat b) =>
            (Js.Truthy(b.hands) ? SharedStage.HANDS[b.hands] : Js.Truthy(b.@do) ? BeatInfo(b.@do).hit : 0).Value;

        /// <summary>The elbow arrives this much after the shoulder: a hand is thrown, not placed.</summary>
        internal const double WHIP = 0.045;

        /// <summary>When the hands start going back (seconds into it), or undefined for one without hands.</summary>
        public static double? ArmsUntil(string name) => BeatDefs.BEAT_DEFS[name].arm?.FromEnd(1).At(0);

        /// <summary>How long a beat takes in all, with its hold.</summary>
        public static double BeatSecs(string name, double hold = 0) => BeatDefs.BEAT_DEFS[name].secs + hold;

        /// <summary>Lays one beat, `t` seconds in, on top of the pose `out`.</summary>
        public static void LayBeat(List<double> @out, string name, double t, Lay how = null)
        {
            how ??= new Lay();
            var arms = how.arms ?? "both";
            var hand = how.hand ?? "right";
            var size = how.size ?? 1;
            var hold = how.hold ?? 0;
            var b = BeatDefs.BEAT_DEFS[name];
            if (t <= 0 || t >= b.secs + hold) return;
            if (b.lean != null && t < b.secs)
                HEAD.ForAll((i, c) => @out[(int)i] += size * Track(b.lean, c + 1, t, b.secs));
            if (b.legs != null && t < b.secs && OnFeet(@out))
                Bend(
                    @out,
                    Track(b.legs.ConvertAll(x1 => x1.ConvertAll<double?>(x2 => x2)), 1, t, b.secs),
                    Track(b.legs.ConvertAll(x3 => x3.ConvertAll<double?>(x4 => x4)), 2, t, b.secs),
                    hand
                );
            if (b.arm == null || arms == "none") return;
            var use = arms == "both" ? hand : arms;
            var off = use == "left" ? "right" : "left";
            Reach(@out, b.arm, use, t, b.secs, size, hold);
            if (arms != "both") return;
            if (b.both == true) Reach(@out, b.arm, off, t - OFF_HAND, b.secs - OFF_HAND, size, hold);
            else if (b.other != null) Reach(@out, b.other, off, t, b.secs, size, hold);
        }

        /// <summary>
        /// Lays everything somebody is doing over their pose at `t`, and says what each hand is making of it (left,
        /// right) for the fingers. For anybody at all: the sim does it for suspects and bystanders, whose poses it
        /// keeps, and the picture for everyone else.
        /// </summary>
        public static List<string> LayGestures(List<double> @out, List<Doing> beats, double t, LayGesturesHow how)
        {
            List<string> fingers = null;
            foreach (var b in beats.Each())
            {
                if (t < b.from || t >= b.from + BeatSecs(b.@do, b.hold ?? 0)) continue;
                var part1 = BeatHands(b.@do, how.arms, b.hand ?? "right");
                var l = part1[0];
                var r = part1[1];
                if (l || r) fingers = new List<string> { l ? b.@do : (fingers?.At(0)), r ? b.@do : (fingers?.At(1)) };
                LayBeat(
                    @out,
                    b.@do,
                    t - b.from,
                    new Lay {
                        arms = how.arms,
                        hand = Js.Truthy(b.hand) ? b.hand : null,
                        hold = Js.Truthy(b.hold) ? b.hold : (double?)null,
                        size = BeatSize(how.seed, b.from, how.temper),
                    }
                );
            }
            return fingers;
        }

        /// <summary>Which hands a beat uses, left then right: the same choice `layBeat` makes.</summary>
        public static List<bool> BeatHands(string name, string arms = "both", string hand = "right")
        {
            var b = BeatDefs.BEAT_DEFS[name];
            if (b.arm == null || arms == "none") return new List<bool> { false, false };
            if (arms == "both" && (b.both == true || b.other != null)) return new List<bool> { true, true };
            var use = arms == "both" ? hand : arms;
            return new List<bool> { use == "left", use == "right" };
        }

        /// <summary>Two hands never move as one: the second is a hair late.</summary>
        internal const double OFF_HAND = 0.03;

        internal static void Reach(
            List<double> @out,
            List<List<double>> keys,
            string side,
            double t,
            double secs,
            double size,
            double hold
        )
        {
            var first = keys[0][0];
            var last = keys.FromEnd(1)[0];
            if (t <= 0 || t >= secs + hold) return;
            var back = t - last - hold;
            var w = (t < first ? Ease(t / first) : back > 0 ? 1 - Ease(back / (secs - last)) : 1) * Math.Min(1, size);
            (side == "left" ? LEFT : RIGHT).ForAll(
                (i, c) =>
                {
                    // Going back: the last place it was, fading out.
                    var at = Math.Min(Math.Max(t - (c == 2 ? WHIP : 0), first), last);
                    var goal = Keys.Through(keys.Count, k => keys[(int)k][0], k => keys[(int)k][(int)(c + 1)], at);
                    // Angles out to the side are mirrored on the left arm.
                    @out[(int)i] += (goal * (side == "left" && c == 1 ? -1 : 1) - @out[(int)i]) * w;
                }
            );
        }

        static readonly List<double> _6582 = new List<string> {
            "hipsY",
            "hipsRX",
            "hipLx",
            "kneeL",
            "hipRx",
            "kneeR",
        }.ConvertAll(Ix);
        internal static readonly double HIPS = _6582[0];
        internal static readonly double LEAN = _6582[1];
        internal static readonly double HIP_L = _6582[2];
        internal static readonly double KNEE_L = _6582[3];
        internal static readonly double HIP_R = _6582[4];
        internal static readonly double KNEE_R = _6582[5];

        /// <summary>Standing still, both feet under them: the only time the knees join in.</summary>
        internal static bool OnFeet(List<double> p) =>
            p[(int)HIPS] > 0.88
            && Math.Abs(p[(int)LEAN]) < 0.2
            && new List<double> { HIP_L, HIP_R }.TrueForAll(i => Math.Abs(p[(int)i]) < 0.3);

        /// <summary>Bends both knees over the feet and drops the hips to match; `one` lets one leg go slack.</summary>
        internal static void Bend(List<double> @out, double both, double one, string side)
        {
            @out[(int)HIPS] -= 0.97 * (1 - V8.Cos(both / 2)) - 0.07 * both;
            foreach (var item in new List<List<double>> {
                new List<double> { HIP_L, KNEE_L },
                new List<double> { HIP_R, KNEE_R },
            })
            {
                var h = item[0];
                var k = item[1];
                @out[(int)h] -= both / 2;
                @out[(int)k] += both;
            }
            var part1 = side == "left" ? new List<object> { HIP_R, KNEE_R } : new List<object> { HIP_L, KNEE_L };
            var h1 = part1[0];
            var k1 = part1[1];
            @out[(int)(double)h1] -= one / 2;
            @out[(int)(double)k1] += one;
        }

        /// <summary>Someone's own size for a gesture: never quite the same twice, bigger when they are drunk or angry.</summary>
        public static double BeatSize(double seed, double from, string temper = null)
        {
            var h = Js.Ushr(Js.Imul(Js.Round(from * 30) + 7919 * seed + 31, 2654435761d), 0);
            var own = 0.82 + 0.3 * (h % 1000) / 1000;
            return own * (temper == "drunk" ? 1.2 : temper == "hostile" ? 1.12 : temper == "nervous" ? 0.92 : 1);
        }

        /// <summary>Longest a hand waits in the air for its next gesture (seconds).</summary>
        internal const double LINGER = 0.9;

        /// <summary>
        /// Lets one gesture run into the next: where the same person's hands are wanted again soon, they stay
        /// up in between instead of dropping and starting over. `acts` in any order.
        /// </summary>
        public static List<T> JoinBeats<T>(List<T> acts) where T : IBeatsShape
        {
            return acts.ConvertAll(
                a =>
                {
                    var down = Js.Truthy(a.@do) ? ArmsUntil(a.@do) : (double?)null;
                    if (!Js.Truthy(a.@do) || down == null) return a;
                    var next = acts.FindAll(
                        b => b.who == a.who
                        && b.at > a.at
                        && Js.Truthy(b.@do)
                        && ArmsUntil(b.@do) != null
                    ).Reduce(double.PositiveInfinity, (n, b) => Math.Min(n, b.at));
                    var gap = next - (a.at + down.Value);
                    return gap > 0
                    && gap < LINGER
                        ? Js.Make(Js.Copy(a), o1 =>
                        {
                            o1.hold = gap;
                        })
                        : a;
                }
            );
        }

        /// <summary>When, in seconds from the start of a line `secs` long, the word or words `on` are said.</summary>
        public static double WordTime(string text, string on, double secs)
        {
            if (!Js.Truthy(on)) return 0;
            var i = text.ToLowerInvariant().IndexIn(on.ToLowerInvariant());
            return i < 0 ? 0 : i / text.Length * secs;
        }

        /// <summary>The same line always gets the same choices, on every player's machine.</summary>
        internal static double Pick(string text, double n)
        {
            double h = 7;
            for (int i = 0; i < text.Length; i++) h = Js.Ushr(h * 31 + text.CodeAt(i), 0);
            return h % n;
        }

        /// <summary>What words make hands and heads do, strongest first.</summary>
        internal static readonly List<(Regex, List<string>)> SAID = new List<(Regex, List<string>)> {
            (
                Js.Re(@"\b(swear|swear to god|honest|honestly|on my mother|promise|the truth)\b", "i"),
                new List<string> { "swear", "openUp" }
            ),
            (
                Js.Re(@"\b(calm down|relax|easy|whoa|hold on|hang on|wait|back up)\b", "i"),
                new List<string> { "whoa", "stop" }
            ),
            (Js.Re(@"\b(please|begging|come on|sorry)\b", "i"), new List<string> { "plead", "openUp", "leanIn" }),
            (
                Js.Re(@"\b(i don't know|i dunno|no idea|not sure|i forget|can't remember)\b", "i"),
                new List<string> { "shrug", "scratch", "openUp" }
            ),
            (
                Js.Re(@"\b(i think|think about it|crazy|insane|brain|smart|stupid|idiot)\b", "i"),
                new List<string> { "temple", "lookUp", "twist" }
            ),
            (
                Js.Re(@"\b(jesus|christ|oh my god|lord|unbelievable|ridiculous|seriously|kidding me)\b", "i"),
                new List<string> { "lookUp", "facepalm", "twist" }
            ),
            (Js.Re(@"\b(ha ha|haha|hilarious|that's funny|that is funny)\b", "i"), new List<string> { "laugh" }),
            (Js.Re(@"\b(little|tiny|small|one beer|two beers|a couple|a bit)\b", "i"), new List<string> { "pinch" }),
            (Js.Re(@"\b(huge|giant|big|enormous)\b", "i"), new List<string> { "thisBig" }),
            (
                Js.Re(@"\b(first of all|secondly|number one|number two|for one thing|two things|three things)\b", "i"),
                new List<string> { "count" }
            ),
            (
                Js.Re(@"\b(done|finished|it's over|none|zero|gone|that's it)\b", "i"),
                new List<string> { "sweep", "chop" }
            ),
            (
                Js.Re(@"\b(right here|this house|my property|my house|this spot)\b", "i"),
                new List<string> { "pointDown" }
            ),
            (Js.Re(@"\b(and then|so then|blah|et cetera|and so on)\b", "i"), new List<string> { "roll" }),
            (Js.Re(@"\b(excuse me|what did you|say that again)\b", "i"), new List<string> { "cock", "doubleTake" }),
            (
                Js.Re(@"\b(no|nope|not|never|nobody|nothing|can't|don't|won't|didn't|haven't|isn't|wouldn't)\b", "i"),
                new List<string> { "shake", "shake", "noNo" }
            ),
            (
                Js.Re(@"\b(i don't know|probably|maybe|i guess|somehow|whatever|or something|what)\b", "i"),
                new List<string> { "shrug", "palm" }
            ),
            (
                Js.Re(@"\b(over there|up here|out here|down there|the road|the street|the interstate|drive|driving|going to)\b", "i"),
                new List<string> { "outThere", "thumb" }
            ),
            (
                Js.Re(@"\b(yeah|yes|okay|all right|right|sure|exactly|mm-hm)\b", "i"),
                new List<string> { "nod", "nods", "slowNod" }
            ),
            (
                Js.Re(@"\b(every|everything|all|whole|eighty|hundred|six|always|any)\b", "i"),
                new List<string> { "chop", "chops" }
            ),
            (
                Js.Re(@"\b(he|him|his|she|her|they|them|that guy)\b", "i"),
                new List<string> { "outThere", "thumb", "headBack" }
            ),
            (
                Js.Re(@"\b(one|two|three|four|nine|ten|\w+teen|twenty|thirty|dollars|hours|time|times|again)\b", "i"),
                new List<string> { "chop", "chops" }
            ),
            (
                Js.Re(@"\b(can you|could you|please|just|only|listen|look)\b", "i"),
                new List<string> { "leanIn", "palm", "chinUp" }
            ),
            (Js.Re(@"\b(you|you're|your|y'all|you've)\b", "i"), new List<string> { "point", "palm", "chinUp" }),
            (Js.Re(@"\b(i'm|i've|my|me|mine|myself)\b", "i"), new List<string> { "self", "palm" }),
        };

        /// <summary>The same for the officer, who is only seen as hands (stage.ts, HANDS).</summary>
        internal static readonly List<(Regex, List<string>)> ORDERED = new List<(Regex, List<string>)> {
            (Js.Re(@"\b(dispatch|twelve|ten-\w+|e\.m\.s\.|in custody|copy)\b", "i"), new List<string> { "radio" }),
            (Js.Re(@"\b(hands behind|behind your back)\b", "i"), new List<string> { "crossWrists" }),
            (Js.Re(@"\b(turn around|face away|spin around)\b", "i"), new List<string> { "turnRound" }),
            (
                Js.Re(@"\b(hands up|see your hands|see both hands|show me your hands)\b", "i"),
                new List<string> { "handsUp" }
            ),
            (Js.Re(@"\b(on the wheel|steering wheel)\b", "i"), new List<string> { "wheel" }),
            (Js.Re(@"\b(turn it off|shut it off|the car off|engine off)\b", "i"), new List<string> { "keyTwist" }),
            (Js.Re(@"\b(drop it|drop the|put it down|let go)\b", "i"), new List<string> { "dropIt" }),
            (
                Js.Re(@"\b(on the ground|get on the floor|get down|lay down|on your knees|sit down)\b", "i"),
                new List<string> { "pointDown" }
            ),
            (Js.Re(@"\b(license|registration|insurance|some i\.?d\.?)\b", "i"), new List<string> { "handOut" }),
            (
                Js.Re(@"\b(step out|get out|come here|come over here|stand up|over here)\b", "i"),
                new List<string> { "beckon", "crook" }
            ),
            (
                Js.Re(@"\b(take it easy|easy|calm down|relax|slow down|just breathe|settle down)\b", "i"),
                new List<string> { "easyNow" }
            ),
            (
                Js.Re(@"\b(back up|get back|step back|go home|move along|get going|have a good)\b", "i"),
                new List<string> { "shoo" }
            ),
            (Js.Re(@"\b(whoa|hang on|hold on|sit tight|wait a)\b", "i"), new List<string> { "stopBoth", "stop" }),
            (Js.Re(@"(?<=^|[.!?,] )(stop|do not|don't)\b", "i"), new List<string> { "stop", "wag" }),
            (Js.Re(@"\b(sign|right there)\b", "i"), new List<string> { "point" }),
            (Js.Re(@"\b(over there|out there|down the road|the street)\b", "i"), new List<string> { "pointAway" }),
            (Js.Re(@"\b(my car|back there|behind you|behind me)\b", "i"), new List<string> { "thumbBack" }),
            (Js.Re(@"\b(first|two things|three things|a couple of things)\b", "i"), new List<string> { "count" }),
            (
                Js.Re(@"\b(good evening|good morning|good afternoon|hello|hey there|hi)\b", "i"),
                new List<string> { "hello" }
            ),
            (Js.Re(@"\b(look at me|eyes on|watching you)\b", "i"), new List<string> { "watching" }),
            (Js.Re(@"(?<=^|[.!?] )(no|nope)\b", "i"), new List<string> { "wag", "chop" }),
            (
                Js.Re(@"\b(i don't know|i can't|not going to|either way|all you had to do|well|why|what)\b", "i"),
                new List<string> { "palm", "shrug" }
            ),
            (Js.Re(@"\b(perfect|great|good|thank you|thanks)\b", "i"), new List<string> { "okay", "thumbsUp" }),
            (Js.Re(@"\b(have to|need to|got to|every|all|dollars)\b", "i"), new List<string> { "chop", "chops" }),
            (Js.Re(@"\b(you|you're|your|you've)\b", "i"), new List<string> { "point", "palm" }),
            (Js.Re(@"\b(i'm|i've|my|talk to me|listen to me|for me)\b", "i"), new List<string> { "self", "palm" }),
        };

        /// <summary>At least this long between two beats of the same person (seconds).</summary>
        internal const double APART = 1.15;

        /// <summary>Beats for a line nobody wrote any for, from its words, and what the one listening does.</summary>
        public static List<LineBeat> AutoBeats(string text, string who, double secs, string listener = null)
        {
            var @out = new List<LineBeat>();
            var at = new List<double>();
            var officer = who == "officer";
            foreach (var item in (officer ? ORDERED : SAID).Entries())
            {
                var i = item.Item1;
                var part1 = item.Item2;
                var words = part1.Item1;
                var dos = part1.Item2;
                var m = Js.Exec(words, text);
                if (m == null) continue;
                var t = WordTime(text, m[0], secs);
                if (at.Exists(x => Math.Abs(x - t) < APART)) continue;
                at.Add(t);
                var it = dos[(int)Pick(text + Js.Str(i), dos.Count)];
                @out.Add(officer ? new LineBeat { hands = it, on = m[0] } : new LineBeat { @do = it, on = m[0] });
                if (@out.Count >= Math.Min(3, 1 + Math.Floor(secs / 2))) break;
            }
            if (@out.Count == 0 && !officer && secs > 0.8)
            {
                var any = text.Ends("?")
                    ? new List<string> { "shrug", "palm", "leanIn", "chinUp", "openUp", "cock" }
                    : text.Ends("!")
                        ? new List<string> { "fling", "leanIn", "chops", "twist", "openUp" }
                        : new List<string> {
                            "palm",
                            "shrug",
                            "chop",
                            "wave",
                            "nods",
                            "chinUp",
                            "headBack",
                            "openUp",
                            "roll",
                            "shift",
                            "lookUp",
                        };
                @out.Add(new LineBeat { @do = any[(int)Pick(text, any.Count)] });
            }
            if (Js.Truthy(listener) && officer)
            {
                var last = text.SplitBy(" ").FromEnd(1);
                var soft = text.Ends("?")
                    ? new List<string> { "leanIn", "chinUp", "cock" }
                    : Js.Re(@"!$", "").IsMatch(text)
                        ? new List<string> { "drawBack", "recoil", "flinch" }
                        : new List<string> { "nod", "lookDown", "lookAway", "chinUp", "slowNod", "shift", "scan" };
                @out.Add(new LineBeat { @do = soft[(int)Pick(text, soft.Count)], who = listener, on = last });
            }
            return @out;
        }

        /// <summary>The officer (`oi`) does something with their hands: the client shows it.</summary>
        public static void OfficerBeat(World world, IOfficerBeatB b, double oi = 0)
        {
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "beat",
                    @do = Js.Truthy(b.@do) ? b.@do : null,
                    hands = Js.Truthy(b.hands) ? b.hands : null,
                    oi = oi > 0 ? oi : (double?)null,
                }
            );
        }

        /// <summary>Beats whose words aren't in their line (a line that was reworded since).</summary>
        public static List<string> LostBeats(string text, List<LineBeat> beats)
        {
            return beats.FlatMap(
                b => Js.Truthy(b.on)
                && !text.ToLowerInvariant().Contains(b.on.ToLowerInvariant())
                    ? new List<string> { b.on }
                    : new List<string>()
            );
        }
    }
}
