// From packages/sim/src/scene.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Plays a call's scenes (`incident.scenes`, see scene.ts in shared and docs/scenes.md): lines in
    /// order, with the player's choices branching them. While one plays, nobody at the call says anything
    /// it didn't write (see `say`), and the suspect puts off whatever he was about to do (`sceneHeld`). The
    /// moment the player goes off script, by drawing a weapon or giving an order nobody wrote, that scene
    /// stops for good and the ordinary rules carry on from wherever everyone is standing.
    ///
    /// Its state is plain data on the world, stepped once a tick. Its dice are the call's seed and the
    /// place in the script, so it never moves anyone else's.
    /// </summary>
    public sealed partial class SceneState
    {
        /// <summary>The scene playing (its place in the list), or -1.</summary>
        public double on;
        /// <summary>Scenes that have been played, and how each came out.</summary>
        public List<SceneStateDone> done;
        public string node;
        public double step;
        /// <summary>What people are about to do on the words of the line being said.</summary>
        public List<SceneStateActs> acts;
        /// <summary>The last big reaction (dialogue/takes.ts).</summary>
        public SceneStateTook took;
        /// <summary>The next step can't happen before this; between scenes, the next one can't start before it.</summary>
        public double at;
        /// <summary>Since when the player has had a choice in front of them (-1: no choice open).</summary>
        public double forkAt;
        /// <summary>Rock, paper, scissors between the officers, and who lost the last one (`duel.ts`).</summary>
        public DuelRulesDuel duel;
        public double? loser;
        /// <summary>Officers who have hold of somebody it takes all of them to move (`heave.ts`).</summary>
        public HeaveRulesHeave heave;
        /// <summary>When they last had him together.</summary>
        public double? heaved;
        /// <summary>Choices that can be made only once (`once`), and have been.</summary>
        public List<string> used;
        /// <summary>The officer the scene is talking to (whoever last made a choice, or walked up).</summary>
        public double by;
        /// <summary>Since when a scene has been ready to start and waiting for a gap in the talk (-1: none is).</summary>
        public double due;
        /// <summary>A weapon was already out when this scene started, so that one is no surprise.</summary>
        public bool drawn;
        /// <summary>Somebody has been hurt or grabbed at this call: it is too late for an ordinary opening.</summary>
        public bool rough;
        /// <summary>The player has given an order or gone off script: an opening scene no longer holds the talk keys.</summary>
        public bool free;
        /// <summary>The bodycam is off.</summary>
        public bool? dark;
        /// <summary>The dark is a jump ahead: the time and place it picks up at.</summary>
        public string later;
        /// <summary>What the bodycam's clock would have said when the call started, once `place` has moved the time.</summary>
        public string clock;
        public string pose;
        /// <summary>Walked off: since when, when the next line to their back is due, and how many were said.</summary>
        public SceneStateAway away;
        /// <summary>Crowded (`close`): since when the officer has been too near, until when he is silent, lines said.</summary>
        public SceneStateClose close;
        /// <summary>How much of the event list has been read.</summary>
        public double seen;
        /// <summary>An order with its own part was given: that part is next, once the order has been said.</summary>
        public string jump;
        /// <summary>Told to do something in a scene where he won't (`stubborn`): his answer is due.</summary>
        public bool? refuse;
        /// <summary>The choice wasn't heard: what they say to that is due, and the choice stays open.</summary>
        public IActionSay huh;
        /// <summary>The player has made a choice, and there is something he has heard (dialogue/heardOf.ts).</summary>
        public bool? picks;
        /// <summary>He asked about an earlier call: how long that stands, or what he says to the answer. Empty: all said.</summary>
        public SceneStateHeard heard;
        /// <summary>The choices he has said something into the silence of, as they were left standing.</summary>
        public List<string> waited;
        /// <summary>How many times the officer has said something else over the choice that is open.</summary>
        public double? butIn;
        /// <summary>How many times an order with its own part has been given: after that it falls on deaf ears.</summary>
        public double? told;
        /// <summary>Since when an officer with a gun in his hand has stood where the opening scene would start.</summary>
        public double? gunSince;
        /// <summary>What is said about the scene being cut short, once whoever says it can speak.</summary>
        public CrewSay after;
        /// <summary>The tick of an order that broke the scene: the scene's own answer replaces the stock one.</summary>
        public double? mute;
        /// <summary>The next line starts before the last one has ended, and both are heard (dialogue/pace.ts).</summary>
        public bool? lap;
        /// <summary>The line whose speaker's face has already answered: part and step (`faceFirst`).</summary>
        public string led;
        /// <summary>With two officers: the other talk going on, left at a choice of its own (see `startBeside`).</summary>
        public OtherTalk other;
        /// <summary>Somebody outside the talk is saying something in a gap (`remark`) until then.</summary>
        public double? remark;
        /// <summary>What the officer picked meanwhile: said when they have finished.</summary>
        public SceneStateHeld held;
        /// <summary>The talk that has just been taken up is owed an answer before the other one can cut in.</summary>
        public bool? turn;
    }

    public sealed partial class SceneStateDone
    {
        public double i;
        public string how;
    }

    public sealed partial class SceneStateActs
    {
        public double at;
        public string who;
        public string @do;
        public string hands;
        public string face;
        public string hand;
        /// <summary>From a line's `acting`: the face goes with the line, until this time.</summary>
        public double? until;
        public double? hold;
        /// <summary>Somebody hearing it, not saying it.</summary>
        public bool? heard;
    }

    public sealed partial class SceneStateTook
    {
        public double t;
        public string who;
    }

    public sealed partial class SceneStateAway
    {
        public double since;
        public double next;
        public double said;
    }

    public sealed partial class SceneStateClose
    {
        public double since;
        public double hush;
        public double said;
    }

    public sealed partial class SceneStateHeard
    {
        public double? until;
        public string reply;
    }

    public sealed partial class SceneStateHeld
    {
        public double i;
        public double by;
        public string node;
    }

    public sealed partial class OtherTalk
    {
        /// <summary>The scene playing (its place in the list), or -1.</summary>
        public double on;
        /// <summary>The officer the scene is talking to (whoever last made a choice, or walked up).</summary>
        public double by;
        public string pose;
        /// <summary>A weapon was already out when this scene started, so that one is no surprise.</summary>
        public bool drawn;
        /// <summary>How many times an order with its own part has been given: after that it falls on deaf ears.</summary>
        public double? told;
        public double step;
        public string node;
        /// <summary>It stopped between two lines, not at a choice: it goes on by itself at the next one.</summary>
        public bool? mid;
        /// <summary>What its officer has already picked, to be said as soon as whoever is talking has finished.</summary>
        public OtherTalkPick pick;
    }

    public sealed partial class OtherTalkPick
    {
        public double i;
        public double by;
    }

    public sealed partial class SceneSilencesLine
    {
        public string type;
        public string who;
        public string group;
        public string civ;
        public double? si;
    }

    public sealed partial class Open
    {
        public string id;
        public SceneChoice choice;
    }

    public sealed partial class PersonResult
    {
        public Vec3 pos;
        public double hp;
        public bool busy;
    }

    public sealed partial class Said
    {
        public double? take;
        public double? loud;
        public string acting;
    }

    public sealed partial class SceneRulesShape
    {
        public string command;
        public string ask;
    }

    public static class SceneRules
    {
        /// <summary>The usual silence between two lines.</summary>
        internal const double GAP = 0.35;

        /// <summary>Somebody answers at their own speed (dialogue/pace.ts) where the script gives the line no `gap` or `over`.</summary>
        internal static void Paced(World world, PaceLine last, double secs, ISceneStep next)
        {
            var s = world.scene;
            s.lap = null;
            if (next == null || secs <= 0 || next.gap != null || next.over != null) return;
            if (!DialoguePace.IsPaced((IIsPacedCall)world.incident) || next.say is not string) return;
            var pace = DialoguePace.PaceGap(
                last,
                new PaceLine { who = next.who, text = (string)next.say, acting = next.acting },
                secs
            );
            var gap = DialoguePace.GENTLE.Contains(world.incident.id) ? Math.Max(0.2, pace) : pace;
            s.at = Math.Max(world.t + 0.2, world.t + secs + gap);
            if (gap < 0) s.lap = true;
        }

        /// <summary>Within arm's reach of somebody in a car or on the ground.</summary>
        internal const double HANDS_M = 2.3;

        internal const double DOOR_M = 1.6;

        /// <summary>How close starts a scene, and how far off stops it, when the script doesn't say.</summary>
        internal const double WITHIN = 4;

        internal const double AWAY = 12;

        /// <summary>He has to have walked off for this long before anyone remarks on it.</summary>
        internal const double AWAY_FIRST = 2.5;

        internal const double AWAY_EVERY = 11;

        /// <summary>Crowded: how long he says nothing, how soon he goes on once given room, and when a runner has had enough.</summary>
        internal const double HUSH = 6;

        internal const double ROOM = 1.5;

        internal const double CROWDED_RUN = 8;

        /// <summary>The longest a scene waits for people to stop chatting before it starts over them.</summary>
        internal const double START_WAIT = 4;

        /// <summary>The pause between one scene and the next.</summary>
        internal const double BETWEEN = 1.2;

        /// <summary>How long a scene can keep a call that is over from closing.</summary>
        internal const double OVERRUN = 20;

        internal static readonly Table<string> CAUSES = new Table<string> {
            ["shot"] = "shot",
            ["taser"] = "tased",
            ["tased"] = "tased",
            ["spray"] = "hit",
            ["beanbag"] = "hit",
            ["punch"] = "hit",
            ["shove"] = "hit",
            ["takedown"] = "hit",
            ["stab"] = "hit",
            ["officerHit"] = "hit",
            ["officerDown"] = "hit",
            ["grab"] = "hit",
            ["cuffed"] = "cuffed",
            ["flee"] = "ran",
            ["reach"] = "weapon",
            ["reveal"] = "weapon",
        };

        internal static readonly List<string> ROUGH = new List<string> {
            "shot",
            "tased",
            "hit",
            "cuffed",
            "ran",
            "weapon",
        };

        public static SceneState NewScene() =>
            new SceneState {
                on = -1,
                done = new List<SceneStateDone>(),
                node = "",
                step = 0,
                at = 0,
                forkAt = -1,
                by = 0,
                due = -1,
                drawn = false,
                rough = false,
                free = false,
                away = new SceneStateAway { since = -1, next = 0, said = 0 },
                seen = 0,
            };

        /// <summary>The scene playing now.</summary>
        public static SceneScript SceneNow(World w)
        {
            var s = w.scene;
            return s != null && s.on >= 0 ? w.incident.scenes.At(s.on) : null;
        }

        /// <summary>A scene is playing: only its own lines are said.</summary>
        public static bool ScenePlaying(World w) => (w.scene?.on ?? -1) >= 0;

        /// <summary>The officer has walked away from the scene playing, which waits for them.</summary>
        internal static bool Paused(World w) => ScenePlaying(w) && w.scene.away.since >= 0;

        /// <summary>
        /// A scene has the talk keys: one is playing (and the officer is with it, not off talking to somebody
        /// else), or the call opens with one that hasn't started.
        /// </summary>
        public static bool SceneHolds(World w) =>
            ScenePlaying(w)
            && !Paused(w)
            || w.scene != null
            && !w.scene.free
            && w.scene.done.Count == 0
            && w.incident.scenes?.Exists(s => s.first == true) == true;

        /// <summary>How long (seconds) a man who means to fight or run waits for the officer to answer.</summary>
        internal const double PATIENCE = 20;

        /// <summary>How many times the officer can put off an open choice by saying something else.</summary>
        internal const double BUT_IN = 2;

        /// <summary>A Real Call opens on an officer who walks up with a gun in his hand after this long (s), and stops at once.</summary>
        internal const double GUN_WAIT = 6;

        /// <summary>
        /// The officer has stood there with a choice open and said nothing, and he is one who was never going to
        /// go quietly: he stops waiting. (A scene of a real call plays as it happened.)
        /// </summary>
        internal static bool FedUp(World w) =>
            w.incident.real == null
            && ScenePlaying(w)
            && w.scene.forkAt >= 0
            && w.t - w.scene.forkAt > PATIENCE
            && w.driver.intent != "comply";

        /// <summary>
        /// A real call's scene has the call: playing with the officer there, or about to go on. It can't be
        /// cleared from under the people talking, and the buttons that have nothing to do with it are away.
        /// </summary>
        public static bool SceneHasCall(World w)
        {
            var s = w.scene;
            if (s == null || w.incident.real == null || Paused(w) || w.mission.ended) return false;
            return s.on >= 0 || s.due >= 0 || s.done.Count > 0 && w.t < s.at + 0.6;
        }

        /// <summary>A scene is on with the officer in it, or about to go on.</summary>
        public static bool SceneBusy(World w) => ScenePlaying(w) && !Paused(w) || (w.scene?.due ?? -1) >= 0;

        /// <summary>Between the talks of a call that takes several (`crew.until`): he waits, unless he has been left to himself.</summary>
        internal static bool CaseOpen(World w) =>
            Js.Truthy(w.incident.crew?.until)
            && Js.Truthy(w.scene?.done.Count)
            && !w.scene.rough
            && !w.mission.flags.Contains(w.incident.crew.until)
            && w.t - (w.crew?.watched ?? w.t) < CrewRules.CREW.alone;

        /// <summary>The suspect puts off anything he was about to do by himself (from the moment a scene is due).</summary>
        public static bool SceneHeld(World w) =>
            (ScenePlaying(w)
            || SceneHolds(w)
            || (w.scene?.due ?? -1) >= 0
            || CaseOpen(w))
            && !FedUp(w);

        /// <summary>The bodycam is switched off mid-call.</summary>
        public static bool SceneDark(World w) => w.scene?.dark == true;

        /// <summary>The officer and the people of the call have started talking: nobody has to be told what it is about.</summary>
        public static bool SceneBegun(World w) => w.scene != null && (w.scene.on >= 0 || w.scene.done.Count > 0);

        /// <summary>
        /// The talk a call was written around has been had, all the way through, or the call is over: nobody goes
        /// back to what they were saying or doing before it.
        /// </summary>
        public static bool TalkedOut(World w) =>
            w.mission.ended
            || w.swarm?.phase == "open"
            || w.scene != null
            && w.scene.on < 0
            && w.scene.done.Exists(x => x.how == "over");

        /// <summary>How long a choice has been open before dispatch's news comes through, in seconds.</summary>
        public const double RADIO_FORK_QUIET = 2.5;

        /// <summary>Whether a line of the game's own can't be said now (see `say`).</summary>
        public static string SceneSilences(World w, ISceneSilencesLine line, string how)
        {
            var s = w.scene;
            if (s == null) return null;
            if (w.mission.endReason == "scene") return "drop";
            if (how == "cut") return null;
            if (s.mute == w.tick && line.who == "driver") return "drop";
            if (s.on < 0) return null;
            // While it waits for the officer to come back, only whoever it is with keeps to the script.
            if (Paused(w))
            {
                var by = line.who == "driver" ? (Js.Truthy(line.si) ? $"extra{Js.Str(line.si)}" : "driver") : line.civ;
                return by == (SceneNow(w).with ?? "driver") ? "drop" : null;
            }
            // With a choice open the radio works, once the officer has let it sit: a call that starts as he is about to
            // speak is talked over by him and by the answer.
            var quiet = s.forkAt >= 0 && (line.type == "cmd" || w.t - s.forkAt >= RADIO_FORK_QUIET);
            if (line.type == "cmd" && line.group == "radio") return quiet ? null : "drop";
            if (line.type == "radio") return quiet ? null : "wait";
            return "drop";
        }

        internal static SceneNode NodeNow(World w)
        {
            var def = SceneNow(w);
            return def.nodes.Find(n => n.id == w.scene.node);
        }

        internal static List<Officer> Players(World w) =>
            w.officers.FindAll(o => o.ai == null && o.away != true && o.alive);

        /// <summary>Whoever the scene was talking to is out of it (down, or dropped out): it goes on with the nearest one left.</summary>
        internal static void KeepSomeone(World w)
        {
            var s = w.scene;
            var o = w.officers.At(s.by);
            if (s.on < 0 || o?.alive == true && o.away != true) return;
            var by = Player.NearestPlayer(w, Person(w, SceneNow(w).with ?? "driver")?.pos ?? w.driver.pos);
            if (by >= 0) s.by = by;
        }

        internal static bool ArmedPlayer(World w) => Players(w).Exists(o => o.weapon != 0);

        internal static bool Word(World w, string text)
        {
            // The menu asks on behalf of whichever suspect the officer faces; the script always means the same one.
            var d = Suspects.MainSuspect(w);
            var colon = text.IndexIn(":");
            var part1 = colon < 0
                ? new List<object> { "", text }
                : new List<object> { text.Slice(0, colon), text.Slice(colon + 1) };
            var kind = part1[0];
            var arg = part1[1];
            if (Js.Same(kind, "type")) return Js.Same(d.personality?.id, arg);
            if (Js.Same(kind, "var"))
            {
                var part2 = ((string)arg).SplitBy("=");
                var k = part2.At(0);
                var v = part2.At(1);
                return (d.story?.vars[k] ?? "") == v;
            }
            // "broke:window": the scene of that id was cut short by something it wasn't written for.
            if (Js.Same(kind, "broke"))
                return w.scene?.done.Exists(
                    x => x.how == "broken"
                    && Js.Same(w.incident.scenes?.At(x.i)?.id, arg)
                ) == true;
            if (Js.Same(kind, "record")) return Js.Same(d.story?.vars["record"], arg);
            if (Js.Same(kind, "version")) return Js.Same(d.story?.cast, arg);
            if (Js.Same(kind, "apart"))
            {
                // "apart:kara,driver,8": the two of them are at least that many metres from each other. Either may be a point.
                var part3 = ((string)arg).SplitBy(",");
                var a = part3.At(0);
                var b = part3.At(1);
                var m = part3.At(2);
                // "officer" is whichever player stands closest.
                List<Vec3> Spots(string who) =>
                    who == "officer"
                        ? Players(w).ConvertAll(o => o.pos)
                        : new List<Vec3> { Person(w, who)?.pos ?? Points.PointAt(w, who) }.FindAll(p => p != null);
                return !Spots(a).Exists(x => Spots(b).Exists(y => SharedMath.Dist2d(x, y) < Js.Num(m)));
            }
            switch (text)
            {
                case "drunk":
                case "nervous":
                case "hostile":
                case "calm":
                    return d.temper.kind == text;
                case "fight":
                case "comply":
                case "flee":
                    return d.intent == text;
                case "lied":
                    return d.story?.facts.Exists(f => f.said && f.lying) == true;
                case "asleep":
                    return Js.Truthy(d.slump);
                case "seated":
                    return d.state == "in_car";
                case "standing":
                    return d.state == "standing" || d.state == "holding";
                case "handsUp":
                    return d.state == "hands_up";
                case "kneeling":
                case "prone":
                case "cuffed":
                case "down":
                    return d.state == text;
                case "armed":
                    return d.gunOut || d.knifeOut;
                case "shot":
                    return d.wounded;
                case "gunOut":
                    return ArmedPlayer(w);
                case "driving":
                    return w.officers.Exists(
                        o => o.seated == true
                        && w.cars.Find(c => c.id == "unit" && SharedMath.Dist2d(c.pos, o.pos) < 3) != null
                    );
                case "coop":
                    return CrewRules.CrewSize(w) > 1;
                case "crew3":
                    return CrewRules.CrewSize(w) > 2;
                case "crew4":
                    return CrewRules.CrewSize(w) > 3;
                default:
                    return w.mission.flags.Contains(text);
            }
        }

        internal static List<string> ListOf(object c) =>
            c == null ? NONE : c is List<string> l ? l : words.Get(c) ?? Words(c);

        static readonly List<string> NONE = new List<string>();
        /// <summary>The lists of a call's script as words: asked for many times a second, and nobody changes them.</summary>
        static readonly WeakMap<object, List<string>> words = new WeakMap<object, List<string>>();
        static List<string> Words(object c)
        {
            var list = Js.IsList(c) ? Js.ListOf<string>(c) : new List<string> { (string)c };
            words.Set(c, list);
            return list;
        }

        /// <summary>Whether a script's `if` holds right now.</summary>
        public static bool SceneIf(World w, object c) =>
            ListOf(c).TrueForAll(x => x.Starts("!") ? !Word(w, x.Slice(1)) : Word(w, x));

        /// <summary>The choices in front of the player right now (none while people are still talking).</summary>
        public static List<Open> SceneChoices(World w)
        {
            var s = w.scene;
            if (s == null) return new List<Open>();
            // The officer with the other talk doesn't have to wait for a gap to pick: it is said at the next one.
            if (WithOther(w)) return s.other.mid == true || s.other.pick != null ? new List<Open>() : ListChoices(w);
            return s.forkAt < 0 || s.huh != null ? new List<Open>() : ListChoices(w);
        }

        /// <summary>The same for one of the officers on a call.</summary>
        public static List<Open> ChoicesFor(World w, double oi) =>
            SceneChoices(new World(w) { officer = w.officers[(int)oi] });

        /// <summary>How much of his last line is heard before he can be cut off (seconds).</summary>
        internal const double CUT_IN = 0.6;

        /// <summary>Somebody at the scene is on the last line before a choice: the officer can talk over them and choose now.</summary>
        internal static bool LastLine(World w)
        {
            var s = w.scene;
            if (s == null || s.on < 0 || s.forkAt >= 0 || w.incident.real != null) return false;
            var n = NodeNow(w);
            var talk = w.floor.now.talk;
            return n.fork != null && n.steps.Slice(s.step).TrueForAll(st => st.wait != null) && talk != null && talk.voice != "officer" && w.t - talk.from >= CUT_IN;
        }

        /// <summary>
        /// What the player can say in the scene: the choices, and the same ones a little early, while the last
        /// line before them is still being said. Picking one then cuts it off. Nothing runs out: say nothing and
        /// the choices stay (Eric, Dec 24: no bar that forces an answer).
        /// </summary>
        public static List<Open> SceneOffers(World w) =>
            LastLine(w)
            && !WithOther(w)
                ? ListChoices(w).FindAll(c => Js.Truthy(c.choice.say) && c.choice.use != true)
                : SceneChoices(w);

        /// <summary>The answers to "Are you the one that tased that guy?", in place of the choices until it is said.</summary>
        internal static readonly List<Open> HEARD_CHOICES = DialogueHeardOf.HEARD_ANSWERS.Map(
            (arg, i) => new Open {
                id = $"scene:heard:{Js.Str(i)}",
                choice = new SceneChoice { label = arg.label, say = arg.say, next = "" },
            }
        );

        /// <summary>He is about to bring up what the officers did at an earlier call: between two choices, once, face to face.</summary>
        internal static bool HasHeard(World w)
        {
            var s = w.scene;
            var d = w.driver;
            // Not while two officers each have their own talk: the turns are hard enough to follow.
            if (w.opts.heardOf == null
                || s.heard != null
                || s.other != null
                || s.on < 0
                || (SceneNow(w).with ?? "driver") != "driver")
                return false;
            var fork = NodeNow(w).fork;
            if (fork == null || s.picks != true || !DialogueHeardOf.HeardSpot(w, NodeNow(w).id)) return false;
            if (!DialogueSilence.CAN_TALK.Contains(d.state)
                || Js.Truthy(d.slump)
                || d.gunOut
                || d.hide?.phase == "down")
                return false;
            return DistanceTo(w, d.pos) <= DialogueSilence.SILENCE_RANGE && Js.Truthy(DialogueHeardOf.HeardAsk(w));
        }

        /// <summary>Returns true while the talk is about the earlier call.</summary>
        internal static bool AskHeard(World world)
        {
            var s = world.scene;
            if (HasHeard(world))
            {
                var secs = Speak(world, "driver", DialogueHeardOf.HeardAsk(world));
                s.heard = new SceneStateHeard { until = world.t + secs + DialogueHeardOf.HEARD_OPEN_S };
                s.at = world.t + secs;
                return true;
            }
            if (s.heard?.until == null) return false;
            if (world.t < s.heard.until.Value) return true;
            // No answer: he lets it go.
            s.heard = new SceneStateHeard();
            s.forkAt = world.t;
            return false;
        }

        internal static void AnswerHeard(World world, double a)
        {
            var s = world.scene;
            var part1 = DialogueHeardOf.HEARD_ANSWERS[(int)a];
            var say = part1.say;
            var fear = part1.fear;
            var anger = part1.anger;
            s.at = world.t + Speak(world, "officer", say) + GAP;
            s.heard = new SceneStateHeard { reply = DialogueHeardOf.HeardReply(world, a) };
            if (Js.Truthy(fear)) DriverMood.Bump(world, "fear", fear.Value);
            if (Js.Truthy(anger)) DriverMood.Bump(world, "anger", anger.Value);
        }

        internal static List<Open> ListChoices(World w)
        {
            var s = w.scene;
            if (s == null || s.on < 0 || s.away.since >= 0) return new List<Open>();
            var beside = WithOther(w);
            if (!beside && s.heard?.until != null)
                return HEARD_CHOICES.Filter((_, i) => DialogueHeardOf.HeardReplies(w, i).Count > 0);
            if (!beside && (Js.Truthy(s.heard?.reply) || HasHeard(w))) return new List<Open>();
            var at = beside ? (IOtherTalkOrSceneState)s.other : s;
            var n = w.incident.scenes[(int)at.on].nodes.Find(x => x.id == at.node);
            double me = w.officers.IndexOf(w.officer);
            if (n.fork?.duel != null && DuelRules.CanDuel(w) && !DuelRules.MayPick(w, me)) return new List<Open>();
            var loser = DuelRules.LostDuel(w);
            var fits = (n.fork?.choices ?? new List<SceneChoice>()).FlatMap(
                (choice, i) => SceneIf(w, choice.@if)
                && !(choice.loser == true
                && loser != null
                && loser != me)
                && !(s.held != null
                && choice.together != null)
                && !(s.heave?.next == choice.next
                && s.heave.on.Contains(me))
                && s.used?.Contains($"{Js.Str(at.on)}:{at.node}:{Js.Str(i)}") != true
                    ? new List<Open> {
                        new Open { id = $"scene:{(beside ? BESIDE : "")}{at.node}:{Js.Str(i)}", choice = choice },
                    }
                    : new List<Open>()
            );
            // There are four keys for it.
            return fits.Slice(0, 4);
        }

        /// <summary>Marks a choice of the other talk, where both could have a part of the same name.</summary>
        internal const string BESIDE = "~";

        internal static string TalksTo(World w, double on) => w.incident.scenes[(int)on].with ?? "driver";

        /// <summary>
        /// Two officers can split up: one takes the husband, one the wife (Eric, Dec 25). Each stands by somebody of
        /// their own and has that talk's choices. Only one line is said at a time, so the two talks take turns.
        /// </summary>
        internal static bool WithOther(World w)
        {
            var s = w.scene;
            if (s?.other == null || s.on < 0) return false;
            double Near(double on)
            {
                var p = Person(w, TalksTo(w, on));
                return p != null ? SharedMath.Dist2d(p.pos, w.officer.pos) : double.PositiveInfinity;
            }
            return Near(s.other.on) < Near(s.on);
        }

        /// <summary>The talk being had now, as it is put aside.</summary>
        internal static OtherTalk Aside(World w, SceneState s) =>
            new OtherTalk {
                on = s.on,
                node = s.node,
                step = s.step,
                by = s.by,
                drawn = s.drawn,
                told = Js.Truthy(s.told) ? s.told : (double?)null,
                pose = Js.Truthy(s.pose) ? s.pose : null,
                mid = s.forkAt < 0
                && !(NodeNow(w).fork != null
                && s.step >= NodeNow(w).steps.Count)
                    ? true
                    : (bool?)null,
            };

        /// <summary>The other talk goes on from the choice it was left at.</summary>
        internal static void TakeUp(World world, bool keep)
        {
            var s = world.scene;
            var to = s.other;
            if (keep) s.other = Aside(world, s);
            else s.other = null;
            s.told = null;
            s.pose = null;
            s.close = null;
            s.butIn = null;
            s.on = to.on;
            s.node = to.node;
            s.step = to.step;
            s.by = to.by;
            s.drawn = to.drawn;
            if (Js.Truthy(to.told)) s.told = to.told;
            if (Js.Truthy(to.pose)) s.pose = to.pose;
            s.away = new SceneStateAway { since = -1, next = 0, said = 0 };
            s.forkAt = to.mid == true ? -1 : world.t;
            s.turn = true;
            s.at = world.t + GAP;
        }

        /// <summary>Somebody is close enough to whoever talk `on` is with.</summary>
        internal static bool Attended(World world, double on)
        {
            var def = world.incident.scenes[(int)on];
            var p = Person(world, TalksTo(world, on));
            return p != null && DistanceTo(world, p.pos) <= (def.away?.dist ?? Math.Max(
                AWAY,
                (def.within ?? WITHIN) + 3
            ));
        }

        /// <summary>
        /// One officer is talking to somebody, and the other one has walked up to somebody else who has something
        /// to say: that talk starts too, in the next gap, and this one waits where it is.
        /// </summary>
        internal static bool StartBeside(World world)
        {
            var s = world.scene;
            if (s.on < 0
                || s.other != null
                || world.t < s.at
                || !BetweenParts(world)
                || s.huh != null
                || s.refuse == true
                || s.heard?.until != null
                || Js.Truthy(s.heard?.reply)
                || s.jump != null
                || s.away.since >= 0)
                return false;
            if (world.incident.real != null || world.mission.ended || SceneNow(world).anyway == true || s.dark == true)
                return false;
            // A neighbour who only says their piece is heard out first.
            if (!SceneNow(world).nodes.Exists(n => n.fork != null)) return false;
            var all = Players(world);
            if (all.Count < 2 || (world.floor.now.talk?.until ?? 0) > world.t) return false;
            var here = Person(world, TalksTo(world, s.on));
            if (here == null) return false;
            foreach (var o in all.Each())
            {
                double by = world.officers.IndexOf(o);
                if (by == s.by) continue;
                double i = world.incident.scenes.IndexWhere(
                    (d, k) =>
                    {
                        var p = Person(world, d.with ?? "driver");
                        if (k == s.on || d.anyway == true || TalksTo(world, k) == TalksTo(world, s.on)) return false;
                        if (s.done.Exists(x => x.i == k) || p == null) return false;
                        var far = SharedMath.Dist2d(p.pos, o.pos);
                        if (far > (d.within ?? WITHIN) || far > SharedMath.Dist2d(here.pos, o.pos)) return false;
                        return Ready(world, Js.Truthy(d.beside) ? new SceneScript(d) { @if = d.beside } : d);
                    }
                );
                if (i < 0) continue;
                // Whoever is having this talk has to be standing with it.
                var mine = world.officers.At(s.by);
                if (mine == null
                    || SharedMath.Dist2d(mine.pos, here.pos) > SharedMath.Dist2d(
                        mine.pos,
                        Person(world, TalksTo(world, i)).pos
                    ))
                    continue;
                s.other = new OtherTalk { on = i, node = "", step = 0, by = by, drawn = ArmedPlayer(world) };
                TakeUp(world, true);
                Go(world, SceneNow(world).start);
                return true;
            }
            return false;
        }

        /// <summary>One of the choices open now, by its id.</summary>
        public static SceneChoice SceneChoice(World w, string id) => SceneOffers(w).Find(c => c.id == id)?.choice;

        /// <summary>One of `n`, by the call's seed and the place in the script.</summary>
        internal static double PickAt(World w, double n) =>
            n < 2
                ? 0
                : (Modifiers.HashSeed(
                    $"{Js.Str(w.seed)}/{Js.Str(w.scene.on)}/{w.scene.node}/{Js.Str(w.scene.step)}"
                ) + (w.scene.duel?.round ?? 0)) % n;

        internal static void Go(World world, string node)
        {
            var s = world.scene;
            s.node = node;
            s.step = 0;
            s.forkAt = -1;
            s.butIn = null;
            s.huh = null;
            // The talk has moved on: nobody waits for that answer any more.
            if (s.heard != null) s.heard = new SceneStateHeard();
        }

        /// <summary>Whoever the scene is with: where they are, and whether they can still take part.</summary>
        internal static PersonResult Person(World world, string who)
        {
            var n = who.Starts("extra") ? Js.Num(who.Slice(5)) : 0;
            var d = who == "driver"
                ? Suspects.MainSuspect(world)
                : n > 0 && n == world.si ? world.driver : world.extras.At(n - 1);
            if (d != null)
                return new PersonResult {
                    pos = d.pos,
                    hp = d.escaped ? 0 : d.hp,
                    busy = new List<string> {
                        "flee",
                        "tased",
                        "struggling",
                        "rising",
                        "exiting",
                        "reaching",
                    }.Contains(d.state)
                    || Js.Truthy(d.slump),
                };
            var c = world.civilians.Find(x => x.id == who);
            return c != null ? new PersonResult { pos = c.pos, hp = c.state == "gone" ? 0 : c.hp, busy = false } : null;
        }

        /// <summary>Says a line now and returns how long it takes (nothing, if whoever says it isn't here).</summary>
        internal static double Speak(
            World world,
            string who,
            object raw,
            bool over = false,
            List<LineBeat> beats = null,
            ISaid how = null
        )
        {
            how ??= new Said();
            // Out cold at the wheel: he says nothing, whatever the script had for him.
            if (who == "driver" && Js.Truthy(world.driver.slump)) return 0;
            var text = MissionRules.FillLine(
                world,
                Js.IsList(raw) ? Js.ListOf<string>(raw)[(int)PickAt(world, Js.ListOf<string>(raw).Count)] : (string)raw
            );
            var secs = Utter(world, who, text, over, how);
            if (secs > 0) PlanBeats(world, who, text, secs, over, beats, how.acting);
            return secs;
        }

        /// <summary>Which recording plays, and how loud when the line itself says so (else the words decide: `effort`).</summary>
        internal static ISaid SaidHow(ISaid how) =>
            new Said {
                take = Js.Truthy(how.take) ? how.take : (double?)null,
                loud = how.loud == null ? (double?)null : how.loud,
            };

        /// <summary>The event for a line of the script, by who says it.</summary>
        internal static ILine LineFor(string who, string text, double by = 0)
        {
            if (who == "dispatch") return new Line { type = "radio", text = text };
            if (who == "unit14") return new Line { type = "radio", text = text, from = "UNIT 14" };
            if (who == "officer")
                return new Line { type = "speak", who = who, text = text, oi = by > 0 ? by : (double?)null };
            if (who == "driver") return new Line { type = "speak", who = who, text = text };
            if (Js.Re(@"^extra\d$", "").IsMatch(who))
                return new Line { type = "speak", who = "driver", si = Js.Num(who.Slice(5)), text = text };
            return new Line { type = "speak", who = "civilian", civ = who, text = text };
        }

        internal static double Utter(World world, string who, string text, bool over, ISaid how)
        {
            var here = new List<string> { "dispatch", "unit14", "officer", "driver" }.Contains(who) || SharedScene.IsPhoneVoice(
                who
            );
            if (!here && Person(world, who) == null) return 0;
            var line = Js.Make(new Line2(LineFor(who, text, world.scene.by)), o1 =>
            {
                o1.Assign(SaidHow(how));
            });
            if (line.type == "speak" && who == "officer" && (SceneNow(world)?.with ?? "driver") == "driver")
                line.to = "driver";
            return DialogueFloor.SceneLine(world, line, over);
        }

        /// <summary>How many lines `sceneAhead` looks ahead at most.</summary>
        public const double AHEAD_MAX = 14;

        /// <summary>
        /// The lines the script is about to say, nearest first: the rest of this part, then the start of every
        /// part that can follow it. Before the scene starts, its opening. Reads only, so the client can have the
        /// recordings ready (audio/predict.ts); nothing in the game depends on it.
        /// </summary>
        public static List<SimEvent> SceneAhead(World w)
        {
            var s = w.scene;
            var scenes = w.incident.scenes;
            if (s == null || !Js.Truthy(scenes?.Count)) return new List<SimEvent>();
            // In the air anything can be next, so all of the flight's short lines are made ready.
            if (FpvRules.FpvFlying(w))
                return FpvRules.FpvLines(w.incident.fpv).ConvertAll(
                    pair => new SimEvent(LineFor(pair[0], pair[1])) { t = w.t }
                );
            var @out = new List<SimEvent>();
            void Add(string who, object say, double? take = null)
            {
                foreach (var raw in Js.IsList(say) ? Js.ListOf<string>(say) : new List<string> { (string)say })
                {
                    @out.Add(
                        Js.Make(new SimEvent(LineFor(who, MissionRules.FillLine(w, raw))), o1 =>
                        {
                            if (Js.Truthy(take)) {
                                o1.take = take;
                            }
                            o1.t = w.t;
                        })
                    );
                }
            }
            SceneNode Part(SceneScript script, string id, double from, double most)
            {
                var n = script.nodes.Find(x => x.id == id);
                double said = 0;
                foreach (var st in n?.steps.Slice(from) ?? new List<ISceneStep>())
                {
                    if (st.say != null && said < most && SceneIf(w, st.@if))
                    {
                        Add(st.who, st.say, st.take);
                        said++;
                    }
                }
                return n;
            }
            var script1 = SceneNow(w);
            if (script1 == null)
            {
                scenes.ForAll(
                    (x, i) =>
                    {
                        if (!s.done.Exists(d => d.i == i)) Part(x, x.start, 0, 5);
                    }
                );
                return @out.Slice(0, AHEAD_MAX);
            }
            var n1 = Part(script1, s.node, s.step, AHEAD_MAX);
            if (w.opts.heardOf != null && s.heard?.until != null)
            {
                DialogueHeardOf.HEARD_ANSWERS.ForAll(
                    (a, i) =>
                    {
                        if (DialogueHeardOf.HeardReplies(w, i).Count == 0) return;
                        Add("officer", a.say);
                        Add("driver", DialogueHeardOf.HeardReply(w, i));
                    }
                );
            }
            else if (s.heard == null && s.other == null && DialogueHeardOf.HeardSpot(w, s.node))
                Add("driver", (object)DialogueHeardOf.HeardAsk(w) ?? new List<object>());
            var choices = n1?.fork?.choices ?? new List<SceneChoice>();
            foreach (var c in choices.Each()) if (Js.Truthy(c.say)) Add("officer", c.say);
            // A part with nothing said in it only holds the choices (a side question comes back to them), and they
            // can be picked the moment it opens.
            var hub = Js.Truthy(n1?.next) ? script1.nodes.Find(x => x.id == n1.next) : null;
            var soon = hub != null
            && hub.steps.Count == 0
                ? hub.fork?.choices.FindAll(c => SceneIf(w, c.@if)) ?? new List<SceneChoice>()
                : new List<SceneChoice>();
            foreach (var c in soon.Each()) if (Js.Truthy(c.say)) Add("officer", c.say);
            var after = new List<string>(choices.ConvertAll(c => c.next)) {
                Js.Spread(soon.ConvertAll(c => c.next)),
                Js.Spread(Js.Truthy(n1?.next) ? new List<string> { n1.next } : new List<string>()),
                Js.Spread((n1?.branch ?? new List<SceneNodeBranch>()).ConvertAll(b => b.next)),
                Js.Spread(n1?.random ?? new List<string>()),
            };
            foreach (var id in new JsSet<string>(after)) Part(script1, id, 0, after.Count > 1 ? 2 : 5);
            return @out.Slice(0, AHEAD_MAX);
        }

        /// <summary>Lines up what people do on the words of a line that has just begun (beats.ts).</summary>
        internal static void PlanBeats(
            World world,
            string who,
            string text,
            double secs,
            bool over,
            List<LineBeat> written = null,
            string acting = null
        )
        {
            var s = world.scene;
            // A line cut off takes the rest of its gestures with it.
            if (!over) s.acts = null;
            if (Js.Truthy(acting) && written == null)
            {
                PlanActing(world, who, text, secs, SharedStage.ReadActing(acting) ?? new List<LineBeat>());
                return;
            }
            var def = SceneNow(world);
            var listener = who == "officer" ? def?.with ?? "driver" : null;
            var beats = written ?? (def?.acted == true
                ? Beats.AutoBeats(text, who, secs, listener)
                : new List<LineBeat>());
            // Acted by the scene, not by the ordinary rules (gestures.ts).
            if (written != null || def?.acted == true) world.floor.acts = null;
            if (beats.Count == 0) return;
            s.acts = Beats.JoinBeats(
                new List<SceneStateActs>(s.acts ?? new List<SceneStateActs>()) {
                    Js.Spread(beats.ConvertAll(
                        b => new SceneStateActs {
                            at = world.t + Math.Max(
                                0,
                                Beats.WordTime(text, b.on, secs) + (b.late ?? 0) - Beats.StrokeAt(b)
                            ),
                            who = Js.Truthy(b.hands) ? "officer" : b.who ?? who,
                            @do = Js.Truthy(b.@do) ? b.@do : null,
                            hands = Js.Truthy(b.hands) ? b.hands : null,
                            face = b.face != null ? b.face : null,
                            hand = Js.Truthy(b.hand) ? b.hand : null,
                        }
                    )),
                }
            );
        }

        /// <summary>
        /// A line's `acting`: faces that go with the line, for the one talking and whoever hears it. People it
        /// gives no gesture keep the ones their words give them (gestures.ts), and hands stay safe to read.
        /// </summary>
        internal static void PlanActing(World world, string who, string text, double secs, List<LineBeat> told)
        {
            var s = world.scene;
            var def = SceneNow(world);
            var moved = new JsSet<string>(told.FlatMap(
                b => Js.Truthy(b.@do) || Js.Truthy(b.hands) ? new List<string> { b.who ?? who } : new List<string>()
            ));
            var beats = told;
            if (def?.acted == true)
            {
                // Hands full or not: an acted scene moves people itself, not by the ordinary rules (gestures.ts).
                world.floor.acts = null;
                var words = Beats.AutoBeats(text, who, secs, who == "officer" ? def.with ?? "driver" : null);
                beats = new List<LineBeat>(told) { Js.Spread(words.FindAll(b => !moved.Has(b.who ?? who))) };
            }
            if (world.floor.acts != null) world.floor.acts = world.floor.acts.FindAll(a => !moved.Has(a.who));
            var until = world.t + secs + DialogueReactions.LINGER;
            // The face the line starts in is there with its first word, before one is guessed from the words.
            var first = beats.Find(b => Js.Truthy(b.face) && !Js.Truthy(b.on) && (b.who ?? who) == who);
            var now = first != null && who != "officer" ? !StageRules.FaceFresh(world, who) : (bool?)null;
            if (now == true) StageRules.FaceUntil(world, who, first.face, until);
            s.acts = Beats.JoinBeats(
                new List<SceneStateActs>(s.acts ?? new List<SceneStateActs>()) {
                    Js.Spread((now == true ? beats.FindAll(b => b != first) : beats).ConvertAll(
                        b =>
                        {
                            if (Js.Truthy(b.hands))
                                return new SceneStateActs {
                                    at = world.t + Math.Max(0, Beats.WordTime(text, b.on, secs) - Beats.StrokeAt(b)),
                                    who = "officer",
                                    hands = b.hands,
                                };
                            var by = b.who ?? who;
                            var move = Js.Truthy(b.@do) ? DialogueGestures.SafeBeat(by, b.@do) : null;
                            // A listener takes a moment to take it in; a face comes just ahead of its word.
                            var lag = Js.Truthy(move)
                                ? -Beats.BeatInfo(move).hit
                                : Js.Truthy(b.on) ? -0.12 : by == who ? 0 : Math.Min(0.5, secs * 0.35);
                            return new SceneStateActs {
                                at = world.t + Math.Max(0, Beats.WordTime(text, b.on, secs) + lag),
                                who = by,
                                until = until,
                                heard = by != who ? true : (bool?)null,
                                @do = Js.Truthy(move) ? move : null,
                                face = Js.Truthy(b.face) ? b.face : null,
                            };
                        }
                    )),
                }
            );
        }

        internal static void DoBeats(World world)
        {
            var s = world.scene;
            if (!Js.Truthy(s.acts?.Count)) return;
            // Decided first: one of these may be the face the next one has to wait for.
            var late = new JsSet<SceneStateActs>(s.acts.FindAll(
                a => Js.Truthy(a.until)
                && Js.Truthy(a.face)
                && StageRules.FaceFresh(world, a.who)
            ));
            bool Waits(SceneStateActs a) => late.Has(a);
            foreach (var a in s.acts.Each())
            {
                if (world.t < a.at || Waits(a)) continue;
                if (a.until != null && a.who != "officer")
                {
                    if (Js.Truthy(a.face)) StageRules.FaceUntil(world, a.who, a.face, a.until.Value);
                    if (Js.Truthy(a.face) && a.heard == true) DialogueTakes.BigTake(world, a.who, a.face);
                    if (Js.Truthy(a.@do)
                        && !(a.heard == true
                        && DialogueTakes.HoldStill(world))
                        && DialogueGestures.CanAct(world, a.who))
                        StageRules.ActBeat(
                            world,
                            a.who,
                            new ActBeatB { @do = a.@do, hold = Js.Truthy(a.hold) ? a.hold : (double?)null }
                        );
                }
                else if (a.who != "officer") StageRules.ActBeat(world, a.who, a);
                else
                {
                    if (Js.Truthy(a.face))
                        StageRules.FaceUntil(
                            world,
                            Others.OfficerWho(s.by),
                            a.face,
                            a.until ?? world.t + DialogueReactions.LINGER
                        );
                    if (Js.Truthy(a.@do) || Js.Truthy(a.hands)) OfficerActing.OfficerDoes(world, a, s.by);
                }
            }
            s.acts = s.acts.FindAll(a => world.t < a.at || Waits(a));
        }

        /// <summary>The call's own words have him say "What?" from here on: that joke is told once, in the better words.</summary>
        internal static bool WrittenIn(SceneScript def, string from, string who)
        {
            var seen = new JsSet<string>();
            var left = new List<string> { from };
            for (string id = left.Pop(); id != null; id = left.Pop())
            {
                var n = seen.Has(id) ? null : def.nodes.Find(x => x.id == id);
                seen.Add(id);
                if (n == null) continue;
                if (n.steps.Exists(
                        st => st.say != null
                        && st.who == who
                        && new List<object> { st.say }.Flat().Exists(a1 => DialogueHearing.AskedWhat((string)a1))
                    ))
                    return true;
                left.AddAll(Js.Truthy(n.next) ? new List<string> { n.next } : new List<string>());
                left.AddAll((n.fork?.choices ?? new List<SceneChoice>()).ConvertAll(x => x.next));
                left.AddAll((n.branch ?? new List<SceneNodeBranch>()).ConvertAll(b => b.next));
                left.AddAll(n.random ?? new List<string>());
            }
            return false;
        }

        /// <summary>From too far off, or over loud music: he says it, they ask what he said, and the choice is still open.</summary>
        internal static bool NotHeard(World world, SceneChoice c)
        {
            var s = world.scene;
            if (s.forkAt < 0 || !Js.Truthy(c.say) || c.use == true || Js.Truthy(c.cmd)) return false;
            var who = SceneNow(world)?.with ?? "driver";
            var p = Person(world, who);
            if (p == null || p.hp <= 0 || WrittenIn(SceneNow(world), c.next, who)) return false;
            // Or he has said it already.
            var by = who == "driver" ? who : "civilian";
            if (world.events.Exists(e => e.type == "speak" && Js.Same(e.who, by) && DialogueHearing.AskedWhat(e.text)))
                return false;
            var text = DialogueHearing.Huh(world, who, p.pos);
            if (!Js.Truthy(text)) return false;
            s.at = world.t + Speak(
                world,
                "officer",
                c.say,
                false,
                c.beats,
                Js.Truthy(c.acting) ? (ISaid)new Said { acting = c.acting } : new Said()
            ) + GAP;
            s.huh = new ActionSay { who = who, text = text };
            s.forkAt = s.at;
            return true;
        }

        /// <summary>Nobody is cut off in the middle of a part: a joke and its answer stay together.</summary>
        internal static bool BetweenParts(World world)
        {
            var s = world.scene;
            return s.forkAt >= 0 || s.turn != true && s.step >= NodeNow(world).steps.Count;
        }

        /// <summary>
        /// Somebody who isn't part of the talk says something in a gap of it (crew.ts), and the talk waits for them.
        /// Returns false while there is no gap.
        /// </summary>
        public static bool Remark(World world, string who, string text)
        {
            var s = world.scene;
            if ((world.floor.now.talk?.until ?? 0) > world.t) return false;
            if (s != null && s.on >= 0)
            {
                if (world.t < s.at
                    || !BetweenParts(world)
                    || s.huh != null
                    || s.refuse == true
                    || s.heard?.until != null)
                    return false;
            }
            if (Person(world, who) == null) return true;
            var secs = DialogueFloor.SceneLine(world, LineFor(who, text));
            if (s != null) s.at = (s.remark = Math.Max(s.at, world.t + secs + GAP)).Value;
            return true;
        }

        /// <summary>The other officer's pick is said now that nobody is talking, and that talk has the floor.</summary>
        internal static bool TakePick(World world)
        {
            var pick = world.scene.other?.pick;
            if (pick == null || (world.floor.now.talk?.until ?? 0) > world.t) return false;
            TakeUp(world, true);
            Choose(world, NodeNow(world).fork.choices[(int)pick.i], pick.by);
            return true;
        }

        /// <summary>`ready`: it was picked a moment ago, and only waited for him to finish talking.</summary>
        internal static void Choose(World world, SceneChoice c, double? byGiven = null, bool ready = false)
        {
            double by = byGiven ?? world.oiTag;
            var s = world.scene;
            double heard = HEARD_CHOICES.FindIndex(x => x.choice == c);
            if (heard >= 0)
            {
                s.by = by;
                AnswerHeard(world, heard);
                return;
            }
            if (WithOther(world) && by == world.oiTag)
            {
                var def = world.incident.scenes[(int)s.other.on];
                double i = def.nodes.Find(n => n.id == s.other.node).fork.choices.IndexOf(c);
                if (i >= 0)
                {
                    s.other.pick = new OtherTalkPick { i = i, by = by };
                    return;
                }
            }
            var f = NodeNow(world).fork;
            if (f?.duel != null && DuelRules.CanDuel(world))
            {
                DuelRules.OpenDuel(world).picks[Math.Max(0, by)] = f.choices.IndexOf(c);
                return;
            }
            if (!ready && HeaveRules.NeedsAll(world, c))
            {
                if (s.held != null) return;
                if (!HeaveRules.TakeHold(world, c, Math.Max(0, by), HeaveSpot(world, c))) return;
                s.heaved = world.t;
            }
            s.heave = null;
            if ((s.remark ?? 0) > world.t && s.forkAt >= 0)
            {
                s.held ??= new SceneStateHeld { i = NodeNow(world).fork.choices.IndexOf(c), by = by, node = s.node };
                return;
            }
            s.by = by;
            if (s.other != null) s.turn = true;
            if (NotHeard(world, c)) return;
            if (world.opts.heardOf != null) s.picks = true;
            if (c.once == true)
                (s.used ??= new List<string>()).Add(
                    $"{Js.Str(s.on)}:{s.node}:{Js.Str(NodeNow(world).fork.choices.IndexOf(c))}"
                );
            var id = c.cmd;
            double said = 0;
            if (Js.Truthy(id) && Commands.COMMANDS[id]?.group == "radio")
            {
                // A call on the radio is really made, in the scene's words.
                var text = MissionRules.FillLine(world, c.say ?? Commands.COMMANDS[id].text);
                said = DialogueFloor.SceneLine(
                    world,
                    new Line {
                        type = "cmd",
                        id = id,
                        text = text,
                        group = "radio",
                        oi = s.by > 0 ? s.by : (double?)null,
                    }
                ) + GAP;
                Commands.RadioCall(world, id);
            }
            else if (Js.Truthy(c.say))
                said = Speak(
                    world,
                    "officer",
                    c.say,
                    false,
                    c.beats,
                    Js.Truthy(c.acting) ? (ISaid)new Said { acting = c.acting } : new Said()
                ) + GAP;
            Go(world, c.next);
            s.at = world.t + said;
            if (Js.Truthy(c.say) && Commands.COMMANDS[id]?.group != "radio")
                Paced(
                    world,
                    new PaceLine { who = "officer", text = c.say },
                    said - GAP,
                    LineNext(world, NodeNow(world), 0)
                );
        }

        /// <summary>What the use key would do in the scene: a choice made with the hands, close enough to do it.</summary>
        public static Open SceneUse(World w)
        {
            var p = Person(w, SceneNow(w)?.with ?? "driver");
            // Someone in a car is reached at their own door, not through the other side.
            var door = (SceneNow(w)?.with ?? "driver") == "driver"
            && w.driver.state == "in_car"
                ? Points.PointAt(w, "driverDoor")
                : null;
            var near = p != null && SharedMath.Dist2d(door ?? p.pos, w.officer.pos) < (door != null ? DOOR_M : HANDS_M);
            return SceneChoices(w).Find(
                c => c.choice.use == true
                && (Js.Truthy(c.choice.at) ? AtHand(w, c.choice) : near)
            );
        }

        /// <summary>Where the hands go on somebody: what the choice names, or the person the scene is with.</summary>
        internal static HeaveRulesSpot HeaveSpot(World w, SceneChoice c) =>
            Js.Make(new HeaveRulesSpot(((c.at == null
                ? null
                : StageRules.PlaceOf(w, c.at)) ?? Person(
                w,
                SceneNow(w)?.with ?? "driver"
            )?.pos) ?? w.officer.pos), o1 =>
            {
                o1.Assign(HeaveRules.Wide(w, c));
            });

        /// <summary>Who says something about all those hands: the one they are on, or the person the scene is with.</summary>
        internal static string HeldWho(World w, SceneChoice c) =>
            c.at != null && StageRules.PersonOf(w, c.at) != null ? c.at : SceneNow(w)?.with ?? "driver";

        /// <summary>Got hold of somebody, or just had: another press of the key must not throw him on the floor.</summary>
        public static bool HandsOnHim(World w) =>
            w.scene?.held != null
            || w.scene?.heave?.on.Contains(w.officers.IndexOf(w.officer)) == true
            || w.t - (w.scene?.heaved ?? -99) < HeaveRules.HEAVE.rest;

        /// <summary>Whether the officer stands where a choice with a place of its own is made.</summary>
        internal static bool AtHand(World w, SceneChoice c)
        {
            var at = c.at == null ? null : StageRules.PlaceOf(w, c.at);
            return at == null || SharedMath.Dist2d(at, w.officer.pos) < Math.Max(
                HANDS_M,
                (HeaveRules.Wide(w, c).r ?? 0) + HeaveRules.HEAVE.edge
            );
        }

        /// <summary>What an officer reads in the middle of rock, paper, scissors, and while one of them has to do it.</summary>
        public static string DuelHint(World w)
        {
            var s = w.scene;
            if (s == null || s.on < 0 || s.forkAt < 0 || CrewRules.CrewSize(w) < 2) return null;
            var f = NodeNow(w).fork;
            double me = w.officers.IndexOf(w.officer);
            if (f?.duel != null && s.duel != null)
                return s.duel.still.Contains(me)
                    ? (DuelRules.MayPick(w, me) ? "Pick your hand. Nobody sees it yet" : "Waiting for the others…")
                    : "You are out of it. Watch them";
            var loser = DuelRules.LostDuel(w);
            if (loser == null || loser == me || f?.choices.Exists(c => c.loser == true) != true) return null;
            return "You won. Watch him do it";
        }

        /// <summary>What an officer reads who has hold of somebody and waits for the rest of them.</summary>
        public static string HoldHint(World w)
        {
            var h = w.scene?.heave;
            if (h?.on.Contains(w.officers.IndexOf(w.officer)) != true) return null;
            return $"Got hold. {Js.Str(h.on.Count)} of {Js.Str(CrewRules.OnDuty(w).Count)}. Get the others!";
        }

        /// <summary>What the use key says about a choice it takes everybody for.</summary>
        public static string HeaveHint(World w, SceneChoice c)
        {
            if (!HeaveRules.NeedsAll(w, c)) return null;
            var h = w.scene.heave?.next == c.next ? w.scene.heave : null;
            double of = CrewRules.OnDuty(w).Count;
            return $"F  {c.label} ({Js.Str(h?.on.Count ?? 0)} of {Js.Str(of)})";
        }

        public static bool UseScene(World w)
        {
            var c = SceneUse(w);
            if (c != null) Choose(w, c.choice);
            return c != null;
        }

        internal static void LightsOn(World world)
        {
            if (world.scene.dark != true) return;
            world.scene.dark = null;
            world.scene.later = null;
            world.events.Add(new SimEvent { t = world.t, type = "scene", cue = "camOn" });
        }

        /// <summary>Finishes the scene playing. The picture comes back, unless the call ends with it.</summary>
        internal static void Finish(World world, string how, bool ends = false)
        {
            var s = world.scene;
            if (!ends) LightsOn(world);
            s.done.Add(new SceneStateDone { i = s.on, how = how });
            s.on = -1;
            s.forkAt = -1;
            s.due = -1;
            s.at = world.t + BETWEEN;
            s.told = null;
            s.away = new SceneStateAway { since = -1, next = 0, said = 0 };
            s.pose = null;
            s.jump = null;
            s.refuse = null;
            if (s.other != null && ends) s.other = null;
        }

        /// <summary>Goes off script: the lights come back on, and the ordinary rules have the call from here.</summary>
        internal static void BreakOff(World world, string cause)
        {
            var s = world.scene;
            var def = SceneNow(world);
            var lines = def.broken?[cause] ?? def.broken?["any"];
            if (lines != null)
            {
                s.after = new CrewSay {
                    who = def.with ?? "driver",
                    text = lines[(int)PickAt(world, lines.Count)],
                    until = world.t + 8,
                };
                if (cause == "order") s.mute = world.tick;
            }
            s.acts = null;
            if (world.incident.real == null) DialogueAttention.FaceTrouble(world, cause);
            Finish(world, "broken");
            // Trouble is trouble for the people the other officer is talking to as well. An order is not.
            if (s.other != null && cause != "order")
            {
                s.done.Add(new SceneStateDone { i = s.other.on, how = "broken" });
                s.other = null;
            }
        }

        /// <summary>The line about it going wrong, when he has the breath for it.</summary>
        internal static void SayAfter(World world)
        {
            var s = world.scene;
            var a = s.after;
            if (a == null || s.mute == world.tick) return;
            var p = Person(world, a.who);
            var @out = a.who == "driver" && Js.Truthy(world.driver.slump);
            if (p == null || @out || p.hp <= 0 || world.t > a.until || world.mission.ended) s.after = null;
            else if (!p.busy || !world.events.Slice(-12).Exists(e => e.type == "tased"))
            {
                s.after = null;
                var n = Js.Exec(Js.Re(@"^extra(\d)$", ""), a.who);
                var text = MissionRules.FillLine(world, a.text);
                if (n != null || a.who == "driver")
                    DialogueFloor.Say(
                        world,
                        new Line {
                            type = "speak",
                            who = "driver",
                            text = text,
                            si = n != null ? Js.Num(n.At(1)) : (double?)null,
                        }
                    );
                else DialogueFloor.Say(world, new Line { type = "speak", who = "civilian", civ = a.who, text = text });
            }
        }

        /// <summary>Nothing but talk is left before the choice at the end of this part.</summary>
        internal static bool OnlyTalkLeft(SceneNode n, double step) =>
            n.steps.Slice(step).TrueForAll(
                st => st.say != null
                || st.wait != null
                || st.pose != null
                || st.act != null
            );

        /// <summary>
        /// The player's talk keys while a scene has them. A choice, or a key that means the same as one, is
        /// taken; an order with its own part is given and that part follows; any other order stops the scene
        /// (and is given). Returns what is left for the ordinary rules to do.
        /// </summary>
        public static T SceneKeys<T>(World world, T keys) where T : ISceneRulesShape
        {
            var s = world.scene;
            if (s == null) return keys;
            var command = keys.command;
            var ask = keys.ask;
            var rest = Js.Copy(keys);
            rest.command = null;
            rest.ask = null;
            var group = command == null ? null : Commands.COMMANDS[command]?.group;
            if (ask?.Starts("scene:") == true)
            {
                var c = SceneChoice(world, ask);
                if (c != null && AtHand(world, c)) Choose(world, c);
                return rest;
            }
            // An order is for whoever this officer is standing with, not for the one the other officer has.
            if (group == "order" && WithOther(world)) TakeUp(world, true);
            // Walked away from: only an order still counts as going off script.
            if (!SceneHolds(world) && !(Paused(world) && group == "order"))
            {
                if (group == "order") s.free = true;
                return keys;
            }
            if (s.on < 0)
            {
                if (group != "order" && group != "radio") return rest;
                if (group == "order") s.free = true;
                return keys;
            }
            if (command == null) return rest;
            var n = NodeNow(world);
            var same = n.fork?.choices.Find(c => c.cmd == command && SceneIf(world, c.@if));
            if (same != null && s.away.since < 0 && (s.forkAt >= 0 || OnlyTalkLeft(n, s.step)))
            {
                Choose(world, same);
                return rest;
            }
            // Said something of his own: nobody was left standing there without an answer.
            // (Twice: somebody who only says the same thing over and over does not stop the clock for good.)
            if (group != "radio" && s.forkAt >= 0 && (s.butIn = (s.butIn ?? 0) + 1).Value <= BUT_IN) s.forkAt = world.t;
            if (group == "radio") return s.forkAt >= 0 ? keys : rest;
            // Cuffing and searching are done with the hands: they stop the scene when they happen.
            if (group == "restrain") return keys;
            if (group != "order" || world.t < world.mission.cmdReadyAt) return rest;
            // He is already doing as he was told: the same order again would only talk over it.
            if (s.jump != null) return rest;
            var def = SceneNow(world);
            var own = def.orders?[command];
            if (own != null && (s.told = (s.told ?? 0) + 1).Value > BUT_IN) return keys;
            if (own != null)
            {
                s.jump = own;
                s.by = world.oiTag;
            }
            else if (def.stubborn == true)
            {
                // He says no twice. Told again and again, he just gets on with it.
                s.told = (s.told ?? 0) + 1;
                if (s.told.Value <= BUT_IN) s.refuse = true;
            }
            else if (def.ignores?.Contains("order") != true) BreakOff(world, "order");
            return keys;
        }

        /// <summary>Told to turn round: two in three of those who came to fight or run do it now.</summary>
        internal static bool Balks(World w) =>
            w.incident.real == null
            && w.driver.intent != "comply"
            && !w.driver.fledOnce
            && PickAt(w, 3) > 0;

        /// <summary>One of the other suspects does it (`do` with a `who`). It is his part, so the scene goes on whatever it is.</summary>
        internal static double ExtraActs(World world, string who, string what)
        {
            var n = Js.Num(who.Slice(5));
            if (world.extras.At(n - 1) == null) return 0;
            var secs = Suspects.AsSuspect(world, n, () => Act(world, what));
            var s = world.scene;
            s.seen = world.events.Count;
            return secs;
        }

        /// <summary>Off his feet and through the air a little: something went off in his arms.</summary>
        internal static void Blown(World world)
        {
            var d = world.driver;
            if (d.state == "in_car") return;
            var back = d.yaw + Math.PI;
            RagdollControl.StartRagdoll(
                world,
                "fall",
                new Push {
                    particle = RagdollBody.P.neck,
                    dir = new Vec3 { x = V8.Sin(back), y = 0.55, z = V8.Cos(back) },
                    speed = 4.2,
                }
            );
            DriverActions.SetState(world, "prone");
            d.beatDone = true;
            if (d.intent != "comply") d.intent = "comply";
            world.events.Add(new SimEvent { t = world.t, type = "fall", pos = new Vec3(d.pos), ragdoll = true });
        }

        /// <summary>His feet go out from under him at a run: up in front of him, and he comes down flat on his back.</summary>
        public static void Slip(World world)
        {
            var d = world.driver;
            if (d.state == "in_car") return;
            var on = new Vec3 { x = V8.Sin(d.yaw), y = 0, z = V8.Cos(d.yaw) };
            RagdollControl.StartRagdoll(
                world,
                "fall",
                new Push {
                    particle = RagdollBody.P.pelvis,
                    dir = new Vec3 { x = -on.x, y = 1.6, z = -on.z },
                    speed = 2.2,
                }
            );
            if (d.ragdoll != null)
            {
                foreach (var item in new List<List<double>> {
                    new List<double> { RagdollBody.P.footL, 7 },
                    new List<double> { RagdollBody.P.footR, 8.2 },
                    new List<double> { RagdollBody.P.kneeL, 3.4 },
                    new List<double> { RagdollBody.P.kneeR, 4 },
                })
                {
                    var p = item[0];
                    var v = item[1];
                    RagdollForces.ApplyImpulse(d.ragdoll, p, new Vec3(on) { y = 1.5 }, v);
                }
                foreach (var p in new List<double> { RagdollBody.P.handL, RagdollBody.P.handR })
                    RagdollForces.ApplyImpulse(d.ragdoll, p, new Vec3 { x = 0, y = 1, z = 0 }, 3);
            }
            DriverActions.SetState(world, "prone");
            d.beatDone = true;
            if (d.intent != "comply") d.intent = "comply";
            world.events.Add(new SimEvent { t = world.t, type = "fall", pos = new Vec3(d.pos), ragdoll = true });
        }

        /// <summary>The main suspect has gone off on his own: the scene is over. One of the others doing it doesn't end it.</summary>
        internal static void PartDone(World world)
        {
            if (!Js.Truthy(world.si)) Finish(world, "over");
        }

        /// <summary>The main suspect does something (`do`), or whoever's turn it is. Returns how long it takes.</summary>
        internal static double Act(World world, string what)
        {
            var d = world.driver;
            if (what == "exit")
            {
                if (d.state != "in_car") return 0;
                DriverActions.StartExit(world);
                return 2;
            }
            if (what == "pull")
            {
                if (!DriverActions.PullOut(world)) return 0;
                Combat.NoteForce(world, "takedown");
                return DriverAi.PULL_S;
            }
            if (what == "gone")
            {
                // Gone, while nobody was filming.
                d.escaped = true;
                d.pos = new Vec3 { x = d.pos.x, y = 0, z = world.level.bounds.maxZ - 1 };
                d.prevPos = new Vec3(d.pos);
                DriverActions.SetState(world, "flee");
                return 0;
            }
            if (what == "load")
            {
                if (d.state != "cuffed" || Points.PointAt(world, "unitSeat") == null) return 0;
                d.loaded = true;
                return 1.2;
            }
            if (d.hp <= 0) return 0;
            if (what == "aid")
            {
                if (!d.aided) DriverSlump.GiveAid(world);
                return 0;
            }
            if (d.state == "cuffed" || d.state == "down") return 0;
            if (what == "wake")
            {
                if (!Js.Truthy(d.slump)) return 0;
                DriverSlump.ComeTo(world);
                return 0.6;
            }
            if (what == "blown")
            {
                Blown(world);
                return 1.2;
            }
            if (what == "slip")
            {
                Slip(world);
                return 1.2;
            }
            if (what == "shootout")
            {
                // The script says he fights, whatever he had come to do.
                if (d.extra?.unarmed != true) d.intent = "fight";
                DriverShootout.BreakOut(world);
                PartDone(world);
                return BETWEEN;
            }
            if (what == "getUp")
            {
                // Back on his feet from wherever a taser or a fall left him; he says nothing of his own about it.
                if (!new List<string> { "tased", "struggling", "prone" }.Contains(d.state)) return 0;
                DriverStruggle.StandUp(world);
                return 1.4;
            }
            if (what == "disarm")
            {
                // He has put his gun down and stepped away: there is nothing left to reach for, and he meant it.
                d.beatDone = true;
                d.waistGun = false;
                d.drawAt = 0;
                if (d.intent == "fight") d.intent = "comply";
                return 0;
            }
            if (what == "giveUp" && d.state == "in_car")
            {
                DriverActions.StartExit(world);
                d.givesUp = true;
                d.beatDone = true;
                d.compliance = 100;
                return 2;
            }
            // Both are done standing up: in the car, get him out first.
            if ((what == "handsUp" || what == "giveUp" || what == "kneel" || what == "layDown") && d.state == "in_car")
                return 0;
            if (what == "handsUp")
            {
                DriverActions.DropPhone(world);
                DriverActions.SetState(world, "hands_up");
                d.compliance = Math.Max(d.compliance, 60);
                return 0.4;
            }
            if (what == "giveUp")
            {
                // "Turn around. Hands behind you." He does, and stands there for the cuffs.
                if (d.ragdoll != null
                    || !new List<string> { "standing", "hands_up", "holding", "reaching" }.Contains(d.state))
                    return 0;
                DriverActions.DropPhone(world);
                DriverActions.DropGun(world);
                StageRules.EndDoing(world, d, false);
                DriverActions.SetState(world, "hands_up");
                DriverActions.TurnForCuffs(d);
                d.beatDone = true;
                d.compliance = 100;
                return 0.8;
            }
            if (what == "kneel" && Balks(world))
            {
                // He was never going to go quietly, and this is the moment it shows.
                var armed = world.incident.reachItem != null
                && d.intent == "fight"
                && !d.beatDone;
                if (armed || d.intent == "flee") return Act(world, armed ? "reach" : "run");
                d.compliance = Math.Min(d.compliance, 10);
                PartDone(world);
                return BETWEEN;
            }
            if (what == "kneel")
            {
                DriverActions.DropPhone(world);
                DriverActions.SetState(world, "kneeling");
                d.stayKneel = true;
                // He has agreed to it: no second thoughts while the cuffs go on.
                d.compliance = 100;
                world.events.Add(new SimEvent { t = world.t, type = "kneel" });
                return 0.8;
            }
            if (what == "attack")
            {
                // On the officer with bare hands: the ordinary fight takes it from here.
                if (d.ragdoll != null) return 0;
                DriverActions.SetState(world, "standing");
                StageRules.EndDoing(world, d, false);
                d.intent = "fight";
                d.compliance = 0;
                d.mood.anger = 100;
                PartDone(world);
                return BETWEEN;
            }
            if (what == "layDown")
            {
                if (d.ragdoll != null) return 0;
                DriverActions.SetState(world, "prone");
                d.compliance = 100;
                d.handsBehind = true;
                return 1;
            }
            if (what == "run")
            {
                DriverActions.DropPhone(world);
                d.fledOnce = true;
                DriverActions.SetState(world, "flee");
                world.events.Add(new SimEvent { t = world.t, type = "flee" });
            }
            else
            {
                d.beatDone = true;
                DriverActions.SetState(world, "reaching");
                world.events.Add(ReachIn.Event(world));
            }
            PartDone(world);
            return BETWEEN;
        }

        /// <summary>The clock at the start of a call that shows `clock` after `t` seconds.</summary>
        internal static string ClockAtStart(string clock, double t)
        {
            var part1 = clock.SplitBy(":").ConvertAll(x => Js.Num(x));
            var h = part1[0];
            var m = part1[1];
            var s = part1[2];
            var at = (h * 3600 + m * 60 + s - Js.Round(t) + 86400) % 86400;
            return new List<double> { at / 3600, at / 60 % 60, at % 60 }.ConvertAll(
                n => Js.Str(Math.Floor(n)).PadLeft(2, '0')
            ).Join(":");
        }

        /// <summary>Puts people somewhere else while nobody can see it (`place`).</summary>
        internal static void PlacePeople(World world, Table<string> where, string look = null, string clock = null)
        {
            foreach (var (who, name) in where.Entries())
            {
                var to = StageRules.PlaceOf(world, name);
                if (to == null) continue;
                var at = new Vec3 { x = to.x, y = SharedTerrain.HeightAt(world.level, to.x, to.z), z = to.z };
                if (who == "officer")
                {
                    var l = Js.Truthy(look) ? StageRules.PlaceOf(world, look) : null;
                    var yaw = l != null ? V8.Atan2(at.x - l.x, at.z - l.z) : world.officer.yaw;
                    Players(world).ForAll(
                        (o, i) =>
                        {
                            // Side by side, not inside each other.
                            o.pos = new Vec3 {
                                x = at.x + V8.Cos(yaw) * i * 0.9,
                                y = at.y,
                                z = at.z - V8.Sin(yaw) * i * 0.9,
                            };
                            o.yaw = yaw;
                            o.pitch = 0;
                        }
                    );
                    if (Js.Truthy(clock)) world.scene.clock = ClockAtStart(clock, world.t);
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "scene",
                            cue = "place",
                            yaw = yaw,
                            clock = Js.Truthy(clock) ? clock : null,
                        }
                    );
                    continue;
                }
                var p = StageRules.PersonOf(world, who);
                if (p == null || p.hp <= 0) continue;
                if (p == world.driver && !new List<string> { "cuffed", "down" }.Contains(p.state))
                {
                    // Tased and still on the ground when the camera went dark: he has been helped up since.
                    world.driver.ragdoll = null;
                    world.driver.ragdolled = false;
                    DriverActions.SetState(world, "standing");
                }
                StageRules.EndDoing(world, p, false);
                p.pos = at;
                if (p is Driver) ((Driver)p).prevPos = new Vec3(at);
                p.path = new List<Vec3>();
                p.pose = SkeletonRules.POSES["idle"].Slice();
                p.blend = SkeletonRules.POSES["idle"].Slice();
            }
        }

        /// <summary>Runs one step. Returns how long until the next one may happen.</summary>
        internal static double Run(World world, ISceneStep st)
        {
            var s = world.scene;
            if (st.say != null)
            {
                var over = st.over != null
                || s.lap == true;
                s.lap = null;
                if (st.who != "officer") s.turn = null;
                return Speak(world, st.who, st.say, over, st.beats, (ISaid)st);
            }
            if (st.wait != null) return st.wait.Value;
            if (st.@do != null) return Js.Truthy(st.who) ? ExtraActs(world, st.who, st.@do) : Act(world, st.@do);
            if (st.until != null) return 0;
            if (st.splat != null)
            {
                var at = StageRules.PlaceOf(world, st.at) ?? StageRules.PersonOf(world, st.at)?.pos;
                if (at != null) MuckRules.Splat(world, st.splat, at, st.range.Value);
                return 0;
            }
            if (st.pose != null)
            {
                if (st.pose == "none") s.pose = null;
                else s.pose = st.pose;
            }
            else if (st.cam != null)
            {
                if (st.cam == "on") LightsOn(world);
                else if (s.dark != true)
                {
                    s.dark = true;
                    if (Js.Truthy(st.later)) s.later = st.later;
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "scene",
                            cue = "camOff",
                            later = Js.Truthy(st.later) ? st.later : null,
                        }
                    );
                }
            }
            else if (st.place != null) PlacePeople(world, st.place, st.look, st.clock);
            else if (st.prop != null)
                world.events.Add(new SimEvent { t = world.t, type = "scene", cue = "prop", id = st.prop, at = st.to });
            else if (st.sound != null)
                world.events.Add(new SimEvent { t = world.t, type = "scene", cue = "sound", id = st.sound });
            else if (st.act != null) StageRules.RunAct(world, st.act);
            else if (st.drive != null) StopCar.DriveOff(world, st.drive, st.by, s.by);
            else if (st.pass != null) Passing.SendPassing(world);
            else if (st.window != null)
            {
                var car = StopCar.StopCar_(world);
                if (car != null) car.windowTo = st.window;
            }
            else if (st.siren != null)
            {
                var car = world.cars.Find(c => c.id == "unit");
                if (car != null && car.siren != st.siren)
                {
                    car.siren = st.siren == true;
                    if (st.siren == true) car.lights = true;
                    world.events.Add(
                        new SimEvent { t = world.t, type = "carLights", lights = car.lights, siren = car.siren }
                    );
                }
            }
            else
            {
                if (Js.Truthy(st.@in))
                    (world.mission.due ??= new List<MissionDue>()).Add(
                        new MissionDue { flag = st.flag, at = world.t + st.@in.Value }
                    );
                else MissionRules.RaiseFlag(world, st.flag);
            }
            return 0;
        }

        /// <summary>What has happened since the last look that the scene has no answer to.</summary>
        internal static string OffScript(World world)
        {
            var s = world.scene;
            string cause = null;
            var ignores = SceneNow(world)?.ignores ?? new List<string>();
            for (; s.seen < world.events.Count; s.seen++)
            {
                var c = CAUSES[world.events[(int)s.seen].type];
                if (!Js.Truthy(c)) continue;
                if (ROUGH.Contains(c)) s.rough = true;
                // Shots that miss can be played through; one that puts them out of their seat can't.
                var e = world.events[(int)s.seen];
                var felled = e.type == "shot"
                && ((Hit)e.hit)?.kind == "driver"
                && world.driver.state != "in_car";
                if (felled || !ignores.Contains(c)) cause ??= c;
            }
            if (Js.Truthy(cause)) s.free = true;
            var drawn = ArmedPlayer(world);
            if (!drawn) s.drawn = false;
            else if (!s.drawn && !Js.Truthy(cause) && s.on >= 0 && !ignores.Contains("gun")) cause = "gun";
            return cause;
        }

        internal static double DistanceTo(World world, Vec3 pos) =>
            Js.Min(new List<double> { 99, Js.Spread(Players(world).ConvertAll(o => SharedMath.Dist2d(o.pos, pos))) });

        /// <summary>
        /// A call with several people to hear (`crew.until`): an officer who walks off in the middle of one talk and
        /// up to somebody else who has something to say is not made to go back first (Dec 26: it blocked the
        /// bartender's question for the whole crew). What had been told by then stays told; otherwise it can be
        /// asked again from the top.
        /// </summary>
        internal const double LEFT = 3;

        internal static bool LeftFor(World world)
        {
            var s = world.scene;
            if (!Js.Truthy(world.incident.crew?.until) || s.away.since < 0 || world.t - s.away.since < LEFT)
                return false;
            var all = world.incident.scenes;
            var next = all.Some(
                (d, k) => k != s.on
                && k != s.other?.on
                && !s.done.Exists(x => x.i == k)
                && Ready(world, d)
            );
            if (!next) return false;
            var on = s.on;
            var told = all[(int)on].nodes.Exists(
                n => n.steps.Exists(x => x.flag != null && world.mission.flags.Contains(x.flag))
            );
            Finish(world, "over");
            if (!told) s.done = s.done.FindAll(x => x.i != on);
            return true;
        }

        /// <summary>Whether the officer has wandered off; if so the scene waits, and he is called after.</summary>
        internal static bool WalkedOff(World world, SceneScript def)
        {
            var s = world.scene;
            var who = def.with ?? "driver";
            var p = Person(world, who);
            if (s.dark == true || p == null || who == "driver" && world.driver.escaped) return false;
            // It is they who have left, in the car.
            if (who == "driver" && StopCar.StopCarMoving(world)) return false;
            // One that started further off than that isn't walked off from until he goes further still.
            var limit = def.away?.dist ?? Math.Max(AWAY, (def.within ?? WITHIN) + 3);
            if (DistanceTo(world, p.pos) <= limit)
            {
                if (s.away.since >= 0)
                {
                    s.away.since = -1;
                    // A choice that was open is still open, and its silence starts again.
                    if (s.forkAt >= 0) s.forkAt = world.t;
                    // Whoever the officer was talking to over there finishes first.
                    s.at = Math.Max(Math.Max(s.at, (world.floor.now.talk?.until ?? 0) + GAP), world.t + GAP);
                }
                return false;
            }
            var lines = def.away?.lines ?? new List<string>();
            if (s.away.since < 0)
            {
                s.away.since = world.t;
                s.away.next = world.t + AWAY_FIRST;
            }
            else if (world.t >= s.away.next && s.away.said < lines.Count)
            {
                Speak(world, who, lines[(int)s.away.said++]);
                s.away.next = world.t + AWAY_EVERY;
            }
            return true;
        }

        /// <summary>Whether the officer has come too close for him to go on (`close`): he says so, and goes quiet.</summary>
        internal static bool Crowded(World world, SceneScript def)
        {
            if (def.close == null) return false;
            var s = world.scene;
            var c = s.close ??= new SceneStateClose { since = -1, hush = 0, said = 0 };
            var who = def.with ?? "driver";
            if (DistanceTo(world, Person(world, who).pos) >= def.close.dist)
            {
                c.since = -1;
                c.hush = Math.Min(c.hush, world.t + ROOM);
            }
            else if (c.since < 0 && (world.floor.now.talk?.until ?? 0) <= world.t)
            {
                c.since = world.t;
                var line = def.close.lines.At(c.said);
                if (Js.Truthy(line))
                {
                    c.said++;
                    c.hush = world.t + Speak(world, who, line) + HUSH;
                }
            }
            else if (c.since >= 0
                && who == "driver"
                && world.driver.intent == "flee"
                && world.t - c.since > CROWDED_RUN)
            {
                s.at = world.t + Act(world, "run");
                return true;
            }
            if (world.t >= c.hush) return false;
            // Nobody is waiting for an answer meanwhile.
            if (s.forkAt >= 0) s.forkAt = world.t;
            return true;
        }

        /// <summary>Things that say a scene is meant for after the calm part of a call.</summary>
        internal static readonly List<string> LATE = new List<string> {
            "cuffed",
            "down",
            "prone",
            "kneeling",
            "handsUp",
            "armed",
            "gunOut",
            "fight",
        };

        /// <summary>Whether a scene's moment has come.</summary>
        internal static bool Ready(World world, SceneScript def)
        {
            var s = world.scene;
            var p = Person(world, def.with ?? "driver");
            // Somebody slumped at the wheel is who some scenes are about.
            if (p == null || def.anyway != true && (p.hp <= 0 || p.busy && !Js.Truthy(world.driver.slump)))
                return false;
            var asks = ListOf(def.@if);
            // An ordinary conversation doesn't start over a drawn gun, or once somebody has been hurt.
            var plain = def.when == null && !asks.Exists(x => LATE.Contains(x));
            // Nor does small talk in handcuffs with somebody who has just been shot ("What's your real name?").
            if (world.incident.real == null
                && (def.with ?? "driver") == "driver"
                && world.driver.wounded
                && asks.Contains("cuffed")
                && !asks.Contains("shot"))
                return false;
            if (plain && s.rough) return false;
            if (ArmedPlayer(world) && plain && def.ignores?.Contains("gun") != true)
            {
                var near = world.incident.real != null
                && def.first == true
                && DistanceTo(world, p.pos) <= (def.within ?? WITHIN);
                if (!near) s.gunSince = null;
                else s.gunSince ??= world.t;
                if (s.gunSince == null || world.t - s.gunSince.Value < GUN_WAIT) return false;
            }
            return (def.anyway == true || DistanceTo(world, p.pos) <= (def.within ?? WITHIN)) && SceneIf(world, def.@if) && (def.when == null || MissionRules.CheckCondition(
                world,
                def.when
            ));
        }

        /// <summary>Starts the first scene in the list whose moment has come, at the next gap in the talk.</summary>
        internal static void Begin(World world)
        {
            var s = world.scene;
            if (world.t < s.at || s.after != null) return;
            // The call is over and the officer's hand is on the camera's button: too late to start anything.
            var m = world.mission;
            if (m.ended
                && world.t >= m.endAt - (MissionRules.HasCamOff(m.endReason) ? MissionRules.CAM_OFF_SECONDS : 0))
                return;
            double i = world.incident.scenes.IndexWhere((d, k) => !s.done.Exists(x => x.i == k) && Ready(world, d));
            if (i < 0)
            {
                s.due = -1;
                return;
            }
            if (s.due < 0) s.due = world.t;
            var f = world.floor;
            bool Now(string lane) => (f.now[lane]?.until ?? 0) > world.t;
            if (Now("radio")) return;
            if (world.t - s.due < START_WAIT && (Now("talk") || f.waiting.Exists(w => w.lane == "talk"))) return;
            var def = world.incident.scenes[(int)i];
            // Whatever anyone at the call was about to say is let go. News on the radio keeps its place.
            f.dropped += f.waiting.FindAll(w => w.lane == "talk").Count;
            f.waiting = f.waiting.FindAll(w => w.lane != "talk");
            f.held = new Table<Held>();
            if (f.exchange != null) f.exchange = new Exchange { step = "done", reply = "", until = world.t };
            var p = Person(world, def.with ?? "driver");
            s.on = i;
            s.by = Math.Max(0, Player.NearestPlayer(world, p.pos));
            s.drawn = ArmedPlayer(world) && s.gunSince == null;
            s.seen = world.events.Count;
            s.due = -1;
            s.close = null;
            s.at = Math.Max(world.t, f.now.talk?.until ?? 0) + GAP;
            Go(world, def.start);
        }

        /// <summary>What he was about to do waits until the talking is done.</summary>
        internal static void PutOff(World world)
        {
            foreach (var d in new List<Driver> { world.driver, Js.Spread(world.extras) })
            {
                d.exitAt += Types.DT;
                if (d.beatAt > 0) d.beatAt += Types.DT;
                if (Js.Truthy(d.drawAt)) d.drawAt += Types.DT;
                if (Js.Truthy(d.surrenderAt)) d.surrenderAt += Types.DT;
                if (d.state == "armed") d.fireCd += Types.DT;
            }
        }

        /// <summary>How long (seconds) a choice stands open before he says something about it, and how often in one call.</summary>
        internal const double WAIT_WORD = 10;

        internal const double WAIT_WORDS = 2;

        /// <summary>The player is taking his time over a choice: the man he is talking to notices (Eric, Dec 25).</summary>
        internal static void FillWait(World world, string who)
        {
            var s = world.scene;
            var d = world.driver;
            var f = world.floor;
            if (who != "driver" || world.incident.real != null || DialoguePace.GENTLE.Contains(world.incident.id))
                return;
            if (world.t - s.forkAt < WAIT_WORD || (f.now.talk?.until ?? 0) > world.t) return;
            var at = $"{Js.Str(s.on)}:{s.node}";
            if (s.waited?.Contains(at) == true || (s.waited?.Count ?? 0) >= WAIT_WORDS) return;
            // Only the one who spoke last, face to face: not through a door, asleep, or while somebody else has the floor.
            if (f.heard?.who != "driver"
                || !DialogueSilence.CAN_TALK.Contains(d.state)
                || Js.Truthy(d.slump)
                || d.hide?.phase == "down")
                return;
            if (DistanceTo(world, d.pos) > DialogueSilence.SILENCE_RANGE) return;
            var lines = (d.state == "cuffed"
                ? DialogueStory.COMMON.cuffed
                : DialogueStory.COMMON.waiting)[d.temper.kind];
            s.waited = new List<string>(s.waited ?? new List<string>()) { at };
            Speak(world, who, lines[(int)PickAt(world, lines.Count)]);
        }

        /// <summary>Moves on from a part whose steps are done. Returns false while it waits for the player.</summary>
        internal static bool Leave(World world, SceneNode n)
        {
            var s = world.scene;
            if (n.fork != null)
            {
                if (s.forkAt < 0) s.forkAt = world.t;
                // Somebody at the other talk was about to go on.
                if (s.other?.mid == true)
                {
                    TakeUp(world, true);
                    return true;
                }
                if (AskHeard(world)) return false;
                if (n.fork.duel != null && DuelRules.CanDuel(world))
                {
                    DuelRules.OpenDuel(world);
                    var how = DuelRules.SettleDuel(world);
                    if (!Js.Truthy(how)) return false;
                    if (s.loser != null) s.by = s.loser.Value;
                    Go(world, how == "tie" ? n.fork.duel.tie : n.fork.choices[0].next);
                    s.at = world.t + DuelRules.DUEL.show;
                    return true;
                }
                // Somebody has hold of him already: nothing else happens until the others are there.
                var lift = s.heave != null ? n.fork.choices.Find(
                    c => c.together != null
                    && c.next == s.heave.next
                ) : null;
                if (lift == null) s.heave = null;
                else
                {
                    var how = HeaveRules.HeaveNow(world, HeaveSpot(world, lift));
                    var owed = s.heave?.owed;
                    if (Js.Truthy(owed) && Remark(world, HeldWho(world, lift), owed)) s.heave.owed = null;
                    if (how == "wait") return false;
                    if (how == "go")
                    {
                        s.heave = null;
                        s.heaved = world.t;
                        Go(world, lift.next);
                        return true;
                    }
                }
                var quiet = n.fork.silence;
                var to = SceneNow(world).with ?? "driver";
                if (world.incident.real == null)
                    DialogueAttention.WhileWaiting(world, to, s.forkAt, DialogueGestures.CanGesture(world, to));
                if (quiet == null) FillWait(world, to);
                if (quiet == null || world.t - s.forkAt < quiet.after) return false;
                Go(world, quiet.next);
            }
            else if (Js.Truthy(n.next)) Go(world, n.next);
            else if (n.branch != null) Go(world, n.branch.Find(b => SceneIf(world, b.@if)).next);
            else if (n.random != null) Go(world, n.random[(int)PickAt(world, n.random.Count)]);
            else
            {
                Finish(world, "over", n.end != null);
                if (n.end != null) MissionRules.EndMission(world, n.end.Value, n.reason ?? "scene");
                return false;
            }
            return true;
        }

        /// <summary>
        /// The line that follows with nothing that takes time before it: a face pulled or a flag raised on the way
        /// does not stop somebody cutting in, and nor does the script going straight on to its next part.
        /// </summary>
        internal static ISceneStep LineNext(World world, SceneNode n, double from)
        {
            for (int hops = 0; hops < 3; hops++)
            {
                foreach (var st in n.steps.Slice(from))
                {
                    if (!SceneIf(world, st.@if)) continue;
                    if (st.say != null) return st;
                    if (!(st.act != null || st.flag != null || st.pose != null)) return null;
                }
                var on = n.fork != null ? null : n.next;
                var then = Js.Truthy(on) ? SceneNow(world)?.nodes.Find(x => x.id == on) : null;
                if (then == null) return null;
                n = then;
                from = 0;
            }
            return null;
        }

        /// <summary>Whoever speaks next hears it first: their face goes just ahead of their words.</summary>
        internal static void LeadFace(World world)
        {
            var s = world.scene;
            var at = $"{Js.Str(s.on)}:{s.node}:{Js.Str(s.step)}";
            if (s.led == at) return;
            var st = LineNext(world, NodeNow(world), s.step);
            if (st == null || st.beats != null) return;
            var soon = s.at - world.t + Math.Max(0, st.gap == null ? 0 : st.gap.Value - GAP);
            if (soon > DialogueReactions.FACE_FIRST) return;
            var face = (SharedStage.ReadActing(st.acting ?? "") ?? new List<LineBeat>()).Find(
                b => Js.Truthy(b.face)
                && !Js.Truthy(b.on)
                && (b.who ?? st.who) == st.who
            );
            // A line picked out of several isn't known yet: only the face the script gives it.
            var raw = st.say is string ? MissionRules.FillLine(world, (string)st.say) : face != null ? "" : null;
            var e = LineFor(st.who, raw ?? "", s.by);
            if (raw == null || e.type != "speak" || e.who == "officer" || Person(world, st.who) == null) s.led = at;
            else if (DialogueReactions.FaceFirst(
                    world,
                    e,
                    soon + (Js.Truthy(raw) ? DialogueFloor.RoughSeconds(world, new SimEvent(e) { t = world.t }) : 2),
                    face?.face
                ))
                s.led = at;
        }

        public static void UpdateScene(World world)
        {
            var s = world.scene;
            if (s == null || world.mission.endReason == "scene") return;
            KeepSomeone(world);
            DoBeats(world);
            if (SceneHeld(world)) PutOff(world);
            var cause = OffScript(world);
            SayAfter(world);
            if (s.on < 0 && s.other != null)
            {
                if (world.t >= s.at && s.after == null && (world.floor.now.talk?.until ?? 0) <= world.t)
                    TakeUp(world, false);
            }
            else if (s.on < 0) Begin(world);
            else if (Js.Truthy(cause)) BreakOff(world, cause);
            var def = SceneNow(world);
            if (def == null) return;
            // A call that is over waits a little for people to finish what they are saying.
            var m = world.mission;
            if (m.ended && MissionRules.HasCamOff(m.endReason) && s.forkAt < 0 && !Paused(world))
            {
                var over = world.events.Find(e => e.type == "end")?.t ?? world.t;
                if (world.t - over < OVERRUN) m.endAt = Math.Max(m.endAt, world.t + MissionRules.CAM_OFF_SECONDS + 0.5);
            }
            if (def.anyway != true && (Person(world, def.with ?? "driver")?.hp ?? 0) <= 0 && !world.driver.escaped)
            {
                Finish(world, "broken");
                return;
            }
            // Left standing by one officer, while the other is still with somebody: that talk goes on.
            if (s.other != null && !Attended(world, s.on) && Attended(world, s.other.on))
            {
                TakeUp(world, true);
                return;
            }
            if (s.held != null)
            {
                if (world.t < (s.remark ?? 0)) return;
                var i = s.held.i;
                var by = s.held.by;
                var node = s.held.node;
                s.held = null;
                if (s.heaved != null) s.heaved = world.t;
                if (s.node == node && s.forkAt >= 0) Choose(world, NodeNow(world).fork.choices[(int)i], by, true);
                return;
            }
            if (StartBeside(world)) return;
            if (s.other?.pick != null && world.t >= s.at && BetweenParts(world) && s.huh == null && s.refuse != true)
            {
                TakePick(world);
                return;
            }
            if (WalkedOff(world, def) && LeftFor(world)) return;
            if (Paused(world) || Crowded(world, def)) return;
            var d = world.driver;
            if (FedUp(world)
                && d.intent == "flee"
                && d.state == "standing"
                && !d.fledOnce
                && !Js.Truthy(d.slump)
                && (def.with ?? "driver") == "driver")
            {
                // The officer just stands there: he takes his chance.
                s.at = world.t + Act(world, "run");
                return;
            }
            if (s.jump != null && (world.floor.now.talk?.until ?? 0) <= world.t)
            {
                Go(world, s.jump);
                s.jump = null;
                s.at = world.t + GAP;
            }
            if (s.jump != null) return;
            if (s.huh != null)
            {
                if (world.t < s.at) return;
                var who = s.huh.who;
                var text = s.huh.text;
                if (Js.Truthy(text))
                {
                    s.at = s.forkAt = world.t + Speak(world, who, text);
                    s.huh = new ActionSay { who = who };
                    return;
                }
                s.huh = null;
            }
            if (Js.Truthy(s.heard?.reply))
            {
                if (world.t < s.at) return;
                s.at = s.forkAt = world.t + Speak(world, "driver", s.heard.reply) + GAP;
                s.heard = new SceneStateHeard();
                return;
            }
            if (s.refuse == true)
            {
                if ((world.floor.now.talk?.until ?? 0) > world.t) return;
                s.refuse = null;
                s.at = world.t + Speak(world, def.with ?? "driver", DriverLines.FreshLine(world, "refuse")) + GAP;
                if (s.forkAt >= 0 && (s.butIn ?? 0) <= BUT_IN) s.forkAt = s.at;
            }
            if (world.t < s.at) LeadFace(world);
            // Parts can be empty, so it is the number of them that is limited, not the time.
            for (int hops = 0; s.on >= 0
            && world.t >= s.at
            && hops < 60; hops++)
            {
                var n = NodeNow(world);
                var st = n.steps.At(s.step);
                if (st == null)
                {
                    if (!Leave(world, n)) return;
                    continue;
                }
                if (!SceneIf(world, st.@if))
                {
                    s.step++;
                    continue;
                }
                if (st.until != null
                    && !SceneIf(world, st.until)
                    && world.t - s.at < (st.max ?? double.PositiveInfinity))
                    return;
                // A line's own gap counts from the end of the last one (which already left the usual one).
                if (st.say != null && st.gap != null && world.t < s.at + st.gap.Value - GAP) return;
                var wait = Run(world, st) + (st.say != null ? GAP : 0);
                s.step++;
                var next = st.say != null ? (ISceneStep)LineNext(world, n, s.step) : null;
                // Cut off: the next line starts on the last word of this one.
                s.at = world.t + wait - (next?.gap != null && next.gap.Value < GAP ? GAP - next.gap.Value : 0);
                // Talked over: the next line starts while this one is still being said.
                if (next?.over != null) s.at = Math.Max(world.t + 0.2, world.t + wait - GAP - next.over.Value);
                if (st.say != null && st.say is string)
                    Paced(world, new PaceLine { who = st.who, text = (string)st.say }, wait - GAP, next);
            }
        }

        internal static readonly Table<Table<double?>> POSE_ADJUST = new Table<Table<double?>> {
            ["chest"] = new Table<double?> { ["shRx"] = -0.75, ["shRz"] = 0.35, ["elR"] = -2, ["headX"] = 0.1 },
            ["phone"] = new Table<double?> { ["shRx"] = -0.6, ["shRz"] = -0.35, ["elR"] = -2.35, ["headX"] = 0.08 },
            ["reachOver"] = new Table<double?> {
                ["shRx"] = -1.05,
                ["shRz"] = -0.55,
                ["elR"] = -0.3,
                ["spineY"] = -0.3,
            },
            ["eat"] = new Table<double?> { ["shRx"] = -1.05, ["elR"] = -1.75, ["headX"] = 0.12 },
        };

        /// <summary>The driver's body with the scene's gesture on top.</summary>
        public static List<double> ScenePose(World w, List<double> target)
        {
            var adj = Js.Truthy(w.scene?.pose) && !Js.Truthy(w.si) ? POSE_ADJUST[w.scene.pose] : null;
            if (adj == null || w.driver.ragdoll != null) return target;
            return SkeletonRules.POSE_KEYS.Map((k, i) => adj[k] ?? target[(int)i]);
        }

        /// <summary>Whether the bodycam is off at time `t` of a recording.</summary>
        public static bool DarkAt(List<SimEvent> events, double t)
        {
            var dark = false;
            foreach (var e in events)
            {
                if (e.t > t) break;
                if (e.type == "scene" && e.cue == "camOff") dark = true;
                else if (e.type == "scene" && e.cue == "camOn") dark = false;
            }
            return dark;
        }

        /// <summary>Where a recording that is dark at `t` picks up again, if the dark is a jump ahead.</summary>
        public static string LaterAt(List<SimEvent> events, double t)
        {
            string later = null;
            foreach (var e in events)
            {
                if (e.t > t) break;
                if (e.type == "scene" && e.cue == "camOff") later = e.later;
            }
            return later;
        }

        /// <summary>When a flag was raised (-1: it hasn't been), from the event list, so a recording can ask too.</summary>
        public static double FlagAt(List<SimEvent> events, string name) =>
            events.Find(e => e.type == "flag" && e.name == name)?.t ?? -1;

        /// <summary>The loose things a call's scenes move about, by name.</summary>
        public static Table<SceneScriptProps> SceneProps(IIncident incident) =>
            new Table<SceneScriptProps>((incident.scenes ?? new List<SceneScript>()).FlatMap(
                s => (s.props ?? new Table<SceneScriptProps>()).Entries()
            ));

        /// <summary>Where a scene's prop is at time `t` of a call (null: this call has no such prop).</summary>
        public static Vec3 PropAt(IIncident incident, List<SimEvent> events, string id, double t)
        {
            var at = SceneProps(incident)[id]?.at;
            foreach (var e in events)
            {
                if (e.t > t) break;
                if (e.type == "scene" && e.cue == "prop" && e.id == id && e.at != null) at = (Vec3)e.at;
            }
            return at;
        }
    }
}
