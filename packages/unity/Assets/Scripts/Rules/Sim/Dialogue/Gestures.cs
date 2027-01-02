// From packages/sim/src/dialogue/gestures.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Hands and heads on ordinary lines (docs/staging.md, "Beats"): every spoken line of every call gets a
    /// gesture or two from its own words, and the person asked shows that they are listening. Scenes with
    /// their own acting are left to the scene.
    ///
    /// A suspect's hands are how the player reads danger, so they never do anything that could pass for a
    /// reach: no hand to the chest or over the shoulder, and nothing at all while something real is
    /// happening. Hands that are up stay up while the head talks, and whatever a scene has someone doing comes first.
    /// </summary>
    public sealed partial class Spoken
    {
        public string type;
        public string who;
        public string civ;
        public double? si;
        public string id;
        public string text;
        public double? dur;
        /// <summary>Which officer is speaking, in co-op.</summary>
        public double? oi;
    }

    public sealed partial class LineAct
    {
        public double at;
        public string who;
        public string @do;
        public string hands;
        public string hand;
        public double? hold;
        public double? oi;
    }

    public static class DialogueGestures
    {
        /// <summary>What to do instead of the ones that look like going for something.</summary>
        internal static readonly Table<string> SAFE = new Table<string> {
            ["self"] = "palm",
            ["thumb"] = "outThere",
            ["slap"] = "chop",
        };

        /// <summary>The same for a suspect only: a hand behind the head, down low or thrown up in a start says something else there.</summary>
        internal static readonly Table<string> SAFE_SUSPECT = new Table<string> {
            ["scratch"] = "shrug",
            ["rubNeckOnce"] = "lookDown",
            ["watch"] = "lookDown",
            ["pointDown"] = "chop",
            ["flinch"] = "drawBack",
            ["recoil"] = "drawBack",
            ["puff"] = "chinUp",
        };

        /// <summary>A gesture as this person may do it: nobody seems to go for something they have on them.</summary>
        public static string SafeBeat(string who, string beat)
        {
            var safe = SAFE[beat] ?? beat;
            return who == "driver" || who.Starts("extra") ? SAFE_SUSPECT[safe] ?? safe : safe;
        }

        internal static readonly List<string> TALKS = new List<string> { "in_car", "standing", "hands_up", "kneeling" };

        internal static readonly List<string> CIV_TALKS = new List<string> { "idle", "argue", "film", "cower" };

        /// <summary>Shorter than this, a line is over before a hand gets anywhere (seconds).</summary>
        internal const double SHORT = 0.7;

        internal const double MOST = 2;

        /// <summary>The officer's hands on the words of an order set off at least this long into it (seconds).</summary>
        internal const double OWN_LATE = 0.8;

        internal static readonly List<string> SMALL_TALK = new List<string> {
            "point",
            "palm",
            "self",
            "chop",
            "chops",
        };

        internal const double EARSHOT = 6;

        /// <summary>Calls where stillness is the point: a person in crisis is not a comedy of hands.</summary>
        internal static readonly List<string> STILL = new List<string> { "person-in-crisis" };

        /// <summary>Able to do what a scene's line asks. Full or held hands are no bar: layBeats uses whatever is free.</summary>
        public static bool CanAct(World world, string who)
        {
            var p = StageRules.PersonOf(world, who);
            if (p == null || p.hp <= 0) return false;
            if (!(p is Driver)) return world.driver.brawl != ((Civilian)p).id;
            return ((Driver)p).ragdoll == null && !Js.Truthy(((Driver)p).slump) && !Js.Truthy(((Driver)p).fight?.stage) && !((Driver)p).walkBack && !Tells.WindingUp(
                (Driver)p
            );
        }

        /// <summary>Whether this person is only talking, so a gesture has room.</summary>
        public static bool CanGesture(World world, string who)
        {
            if (Others.OtherOf(world, who) != null) return Others.OtherBody(world, who) != null;
            var p = StageRules.PersonOf(world, who);
            // What the scene set comes first: something in hand, arms that are doing something, a walk, a look.
            var s = p?.stage;
            if (p == null
                || s != null
                && (Js.Truthy(s.hold)
                || s.once != null
                || s.walk != null
                || s.look != null
                || s.move != null))
                return false;
            if (s?.busy == true
                && (s.arms != "free"
                || !new List<string> { "stand", "sit", "lean", "slouch", "sitForward", "sitCross" }.Contains(s.body)))
                return false;
            if (!(p is Driver || p is Civilian) || !(p is Driver))
                return CIV_TALKS.Contains(((Civilian)p).state)
                && world.driver.brawl != ((Civilian)p).id;
            var d = (Driver)p;
            return TALKS.Contains(d.state) && d.hp > 0 && d.ragdoll == null && !Js.Truthy(d.slump) && !Js.Truthy(
                d.fight?.stage
            ) && !d.walkBack && !Tells.WindingUp(d);
        }

        internal static string Speaker(World world, ISpoken e) =>
            e.type == "speak"
            && e.who == "civilian"
                ? e.civ ?? ""
                : e.type == "speak"
                && e.who == "driver"
                    ? (Js.Truthy(e.si) ? $"extra{Js.Str(e.si)}" : "driver")
                    : e.type == "speak"
                    && e.who == "medic"
                    && world.incident.real == null
                        ? Others.TalkingMedic(world)
                        : "officer";

        /// <summary>What people will do on the words of a line that starts now.</summary>
        public static List<LineAct> LineActs(World world, ISpoken e)
        {
            var secs = e.dur ?? 0;
            if (secs < SHORT || STILL.Contains(world.incident.id)) return new List<LineAct>();
            var who = Speaker(world, e);
            var to = who == "officer" ? (Js.Truthy(e.si) ? $"extra{Js.Str(e.si)}" : "driver") : null;
            var beats = Beats.AutoBeats(e.text, who, secs, to);
            // An order opens with hands of its own (commandGesture), so its words wait for a later moment. Hands
            // that only go with a "you" or an "I" come on every other line, and all of them need empty hands.
            // They listen only to someone near enough to be talking to them.
            if (who == "officer")
            {
                var near = StageRules.PersonOf(world, to);
                var from = world.officers.At(e.oi ?? 0) ?? world.officer;
                var lead = e.type == "cmd" ? OWN_LATE : -1;
                bool Own(LineBeat b) =>
                    !Js.Truthy(from.weapon)
                    && Beats.WordTime(e.text, b.on, secs) - Beats.StrokeAt(b) > lead
                    && (!SMALL_TALK.Contains(b.hands)
                    || (double)e.text.Length % 2 == 0);
                // One of their own a line, so the one listening gets a turn.
                var mine = beats.Find(b => !Js.Truthy(b.who) && Own(b));
                beats = near != null
                && SharedMath.Dist2d(near.pos, from.pos) < EARSHOT
                    ? beats.FindAll(b => Js.Truthy(b.who) || b == mine)
                    : new List<LineBeat>();
            }
            var acts = beats.Slice(0, MOST).ConvertAll(
                b =>
                {
                    var by = b.who ?? who;
                    if (Js.Truthy(b.hands))
                        return new LineAct {
                            at = world.t + Math.Max(0, Beats.WordTime(e.text, b.on, secs) - Beats.StrokeAt(b)),
                            who = "officer",
                            hands = b.hands,
                            oi = Js.Truthy(e.oi) ? e.oi : (double?)null,
                        };
                    var p = StageRules.PersonOf(world, by);
                    var name = (SAFE[b.@do] ?? (p != null && p is Driver ? SAFE_SUSPECT[b.@do] : null)) ?? b.@do;
                    return new LineAct {
                        at = world.t + Math.Max(
                            0,
                            Beats.WordTime(e.text, b.on, secs) - Beats.StrokeAt(new LineBeat { @do = name })
                        ),
                        who = by,
                        @do = name,
                        hand = StageRules.PersonOf(world, by) == world.driver
                        && world.driver.state == "in_car"
                            ? "left"
                            : null,
                    };
                }
            );
            return Beats.JoinBeats(acts);
        }

        /// <summary>What people do with themselves while nobody is talking to them: by mood, and never near a pocket.</summary>
        internal static readonly Table<List<string>> FIDGETS = new Table<List<string>> {
            ["bystander"] = new List<string> {
                "shift",
                "scan",
                "rubNeckOnce",
                "watch",
                "scratch",
                "lookDown",
                "shift",
                "lookAway",
                "sag",
            },
            ["calm"] = new List<string> { "shift", "lookDown", "scan", "shift", "sag" },
            ["nervous"] = new List<string> { "scan", "shift", "lookDown", "scan", "lookAway" },
            ["hostile"] = new List<string> { "twist", "chinUp", "headBack", "shift", "cock" },
            ["drunk"] = new List<string> { "shift", "sag", "lookUp", "lookDown", "scan" },
        };

        /// <summary>Everyone does one about this often (seconds), each at their own moment.</summary>
        internal const double FIDGET_S = 7;

        /// <summary>
        /// Somebody standing about shifts, looks round, checks a watch. Picked from the clock and who they are,
        /// not the dice, so it changes nothing else and co-op players see the same.
        /// </summary>
        internal static void Fidget(World world)
        {
            // A scene that acts for itself says who does what.
            var scene = world.incident.scenes?.At(world.scene?.on ?? -1);
            if (DialogueTakes.HoldStill(world)) return;
            if (STILL.Contains(world.incident.id) || scene?.acted == true || Js.Truthy(world.scene?.acts?.Count))
                return;
            var tick = Js.Round(world.t * 30);
            var every = FIDGET_S * 30;
            // (Nobody's turn in this tick: no list of everybody, 30 times a second.)
            if (tick < 60) return;
            var any = false;
            for (var n = world.extras.Count + world.civilians.Count; n >= 0 && !any; n--) any = !Js.Truthy((tick + n * 67) % every);
            if (!any) return;
            var everyone = new List<string> {
                "driver",
                Js.Spread(world.extras.Map((_, i) => $"extra{Js.Str(i + 1)}")),
                Js.Spread(world.civilians.ConvertAll(c => c.id)),
            };
            everyone.ForAll(
                (who, n) =>
                {
                    if (tick < 60 || Js.Truthy((tick + n * 67) % every)) return;
                    var p = StageRules.PersonOf(world, who);
                    if (p == null
                        || !CanGesture(world, who)
                        || p.stage?.beats != null
                        || world.floor.acts?.Exists(a => a.who == who) == true)
                        return;
                    var d = p is Driver ? (Driver)p : null;
                    if (d != null ? d.state != "standing" : ((Civilian)p).state != "idle") return;
                    var list = FIDGETS[d != null ? d.temper.kind : "bystander"];
                    var turn = (tick + n * 67) / every;
                    StageRules.ActBeat(
                        world,
                        who,
                        new ActBeatB { @do = list[(int)((turn * 7 + n * 3 + who.Length) % list.Count)] }
                    );
                }
            );
        }

        /// <summary>Once a tick: the gestures whose word has come.</summary>
        public static void DoLineActs(World world)
        {
            Fidget(world);
            SayActs(world);
        }

        /// <summary>The same on patrol, where nobody is waiting about for the officer.</summary>
        public static void SayActs(World world)
        {
            var acts = world.floor.acts;
            if (acts == null) return;
            // While somebody holds a take, only the one talking still moves their hands.
            var still = DialogueTakes.HoldStill(world);
            var talker = still ? DialogueAttention.SpeakerNow(world) : null;
            foreach (var a in acts.Each())
            {
                if (world.t < a.at) continue;
                if (Js.Truthy(a.hands)) OfficerActing.OfficerDoes(world, a, a.oi ?? 0);
                else if (CanGesture(world, a.who) && (!still || a.who == talker)) StageRules.ActBeat(world, a.who, a);
            }
            var left = acts.FindAll(a => world.t < a.at);
            if (left.Count != 0) world.floor.acts = left;
            else world.floor.acts = null;
        }
    }
}
