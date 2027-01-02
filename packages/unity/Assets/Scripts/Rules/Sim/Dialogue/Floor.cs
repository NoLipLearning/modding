// From packages/sim/src/dialogue/floor.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Shape9
    {
        public Table<double?> seconds;
    }

    /// <summary>A line to say: its event without the time, which the floor fills in.</summary>
    public sealed partial class Line
    {
        public string type;
        public double? take;
        public double? loud;
        public double? wait;
        public string text;
        public string from;
        public double? oi;
        public double? si;
        public bool? heard;
        public bool? urgent;
        public double? dur;
        public double? rate;
        public string id;
        public string group;
        public string who;
        /// <summary>The officer, talking in a scene with the main suspect (not to a bystander, or to the room).</summary>
        public string to;
        /// <summary>Said while somebody else at the scene is still talking: both are heard.</summary>
        public bool? over;
        public string tag;
        public string civ;
        public bool? checkin;
        public double? continuation;
        public bool? spoken;
    }

    public sealed partial class Now
    {
        public bool? checkin;
        public double? listenerIndex;
        public string who;
        public string voice;
        public string civ;
        public double from;
        public double until;
        public bool? conv;
    }

    /// <summary>A talk or question key pressed mid-line.</summary>
    public sealed partial class Held
    {
        public string command;
        public string ask;
        public bool? spokenAsk;
        public bool? firm;
        public double at;
    }

    public sealed partial class Waiting
    {
        public SimEvent e;
        public double asked;
        public double keepUntil;
        public string lane;
        public double? beat;
        public bool? aside;
        public bool? briefing;
        /// <summary>Their face has already answered (`faceFirst`).</summary>
        public bool? led;
    }

    public sealed partial class DialogueFloorFloor
    {
        /// <summary>What people will still do on the words of the line being said (gestures.ts).</summary>
        public List<LineAct> acts;
        /// <summary>Whose face went ahead of the line they are about to say, and the line (`faceFirst`).</summary>
        public IActionSay led;
        /// <summary>Who spoke last, and who before them (attention.ts): a speaker looks at whoever they answer.</summary>
        public FloorHeard heard;
        public string spokenAsk;
        public FloorRemark remark;
        public Exchange exchange;
        /// <summary>The line being said in each lane, until it ends.</summary>
        public FloorNow now;
        /// <summary>When each lane is free for the next speaker (the line's end plus a breath).</summary>
        public FloorFreeAt freeAt;
        /// <summary>When the last line in each lane ended (or was cut off): a reply's pause is counted from here.</summary>
        public FloorFreeAt endedAt;
        public List<Waiting> waiting;
        /// <summary>
        /// What each officer pressed while still saying his last line: remembered, and said when he has
        /// finished (the newest press wins). Keyed by the officer's place in `world.officers`.
        /// </summary>
        public Table<Held> held;
        /// <summary>Lines that were never said because their moment passed, and lines cut off mid-word.</summary>
        public double dropped;
        public double cuts;
        /// <summary>Short reactions (see beats.ts): the one that is due, and what keeps them rare.</summary>
        public FloorReact react;
        /// <summary>The officer's question that just cut in on someone (see interrupt.ts), until it is dealt with.</summary>
        public FloorCutIn cutIn;
        /// <summary>A flustered person's next answer starts by finding their place again.</summary>
        public bool lostPlace;
        /// <summary>The person cutting into a long line of the officer's: the one planned, and the rate cap.</summary>
        public FloorButt butt;
        public double buttAt;
        /// <summary>
        /// Silence (see silence.ts): since when no officer has spoken, the question last asked and the
        /// one the person has already answered the quiet after, and how often they have asked what now.
        /// </summary>
        public FloorSilence silence;
        /// <summary>
        /// Things the person starts (see unasked.ts): when the next one may come, which lines and
        /// questions are used up, the question waiting for the officer's answer, the remarks already made
        /// and the one due, how far the event list has been read, and since when a weapon has been out.
        /// </summary>
        public FloorUnasked unasked;
        /// <summary>Who has already asked what the officer said (hearing.ts): everybody does it once.</summary>
        public List<string> huh;
        /// <summary>The last officer to ask or say something to the person, and when (see delivery.ts).</summary>
        public FloorLastAsk lastAsk;
        /// <summary>Two officers asked at once: the person's next reply starts with "One at a time!".</summary>
        public bool confused;
        /// <summary>How each officer has been talking, firm and plain, for good cop, bad cop.</summary>
        public Table<FloorTone> tone;
        /// <summary>An exchange is going on until here: the officer's question or calm word, then the reply to it.</summary>
        public double convUntil;
        /// <summary>
        /// The cast (plan S4): each person's voice in this call, as the recorded voice they use and how
        /// fast it is played (a slightly higher or lower take on it). Given out in the order people first
        /// speak, so two people sharing a recorded voice never sound the same.
        /// </summary>
        public Table<FloorCast> cast;
    }

    public sealed partial class FloorHeard
    {
        public string who;
        public string before;
        public double? until;
    }

    public sealed partial class FloorRemark
    {
        public double index;
        public double end;
    }

    public sealed partial class FloorNow
    {
        public Now talk;
        public Now radio;
    }

    public sealed partial class FloorFreeAt
    {
        public double talk;
        public double radio;
    }

    public sealed partial class FloorReact
    {
        /// <summary>The line (by its start time) already considered for a reaction.</summary>
        public double seen;
        public double nextAt;
        public double ackAt;
        public FloorReactDue due;
        /// <summary>When an officer last asked or said something to the suspect, and which officer.</summary>
        public double askedAt;
        public double askedBy;
    }

    public sealed partial class FloorReactDue
    {
        public double at;
        public string who;
        public string text;
        public double line;
        public double? oi;
        public bool? must;
    }

    public sealed partial class FloorCutIn
    {
        public double at;
        public string who;
        public double by;
        public double left;
    }

    public sealed partial class FloorButt
    {
        public double at;
        public double line;
        public string text;
    }

    public sealed partial class FloorSilence
    {
        public double from;
        public double asked;
        public double moved;
        public double prompts;
    }

    public sealed partial class FloorUnasked
    {
        public double nextAt;
        public List<double> said;
        public List<double> asked;
        public FloorUnaskedBack back;
        public List<string> comments;
        public string due;
        public double seen;
        public double drawnAt;
    }

    public sealed partial class FloorUnaskedBack
    {
        public double q;
        public double until;
    }

    public sealed partial class FloorLastAsk
    {
        public double by;
        public double at;
    }

    public sealed partial class FloorTone
    {
        public double firm;
        public double plain;
    }

    public sealed partial class FloorCast
    {
        public string voice;
        public double rate;
    }

    public sealed partial class SayOpts
    {
        /// <summary>
        /// `listen`: wait for the current speaker even when asking a question.
        /// `wait` (default): takes its turn, however long. `remark`: said only if a gap comes within a
        /// couple of seconds. `cut`: starts now, stopping whoever is speaking and anything waiting to be
        /// said at the scene (the officer cutting in, a shouted order, "shots fired" on the radio).
        /// </summary>
        public string how;
        /// <summary>
        /// Radio only: colour, not news (a joke from dispatch, a word about the neighbourhood). It waits
        /// for a real gap at the scene and is let go if none comes, so it never talks over anyone.
        /// </summary>
        public bool? aside;
        /// <summary>Dispatch saying what the call is: let go once the officer is in the middle of it.</summary>
        public bool? briefing;
        /// <summary>
        /// The pause before this line once the last one has ended, when that is longer than a breath: how
        /// long this person takes to answer (see beats.ts).
        /// </summary>
        public double? beat;
    }

    public sealed partial class TalkKeysPressed
    {
        public string command;
        public string ask;
        public bool? spokenAsk;
        public bool? firm;
    }

    public static class DialogueFloor
    {
        internal static readonly Shape9 JsonLineLengths = Content.Load<Shape9>("dialogue/lineLengths.json");

        /// <summary>
        /// Who has the floor. The sim knows how long every line takes to say (content/dialogue/
        /// lineLengths.json, made from the clips by `npm run line-lengths`), so it decides when each line
        /// starts: one voice at a time at the scene, one at a time on the radio. A line that has to wait is
        /// held here and its event is made when its turn comes, so every player hears the same conversation
        /// at the same moment and the sound side just plays what it is given.
        /// </summary>
        internal static readonly Table<double?> LENGTHS = JsonLineLengths.seconds;

        /// <summary>A breath between two speakers.</summary>
        public const double FLOOR_GAP = 0.25;

        /// <summary>How long a remark nobody asked for waits for a gap before it is not worth saying any more.</summary>
        public const double REMARK_KEEP = 6;

        /// <summary>How long after the officer's line a reply can start and still be part of the exchange.</summary>
        internal const double REPLY_WINDOW = 1;

        /// <summary>With less than this left of someone's line, the officer's question waits for it instead of cutting in.</summary>
        public const double INTERRUPT_GRACE = 0.6;

        /// <summary>"Never": an answer or a radio call waits as long as it takes. A plain number so the world stays JSON.</summary>
        internal const double NEVER = 1000000000;

        /// <summary>Help or the dog announcing itself: no news once the call is over. What the dog found, or a dog hurt, still is.</summary>
        public static readonly Regex ON_THE_WAY = Js.Re(@"\b(unit 14|fourteen|backup|counselor)\b.*\b(en route|minutes? out|on the way)\b|^K9 Unit \d( on scene|, we're here)|K9 Unit \d is coming", "i");

        public static DialogueFloorFloor NewFloor() =>
            new DialogueFloorFloor {
                now = new FloorNow { talk = null, radio = null },
                freeAt = new FloorFreeAt { talk = 0, radio = 0 },
                endedAt = new FloorFreeAt { talk = -99, radio = -99 },
                waiting = new List<Waiting>(),
                held = new Table<Held>(),
                dropped = 0,
                cuts = 0,
                convUntil = 0,
                react = new FloorReact { seen = -1, nextAt = 0, ackAt = 0, due = null, askedAt = -99, askedBy = 0 },
                silence = new FloorSilence { from = 0, asked = -1, moved = -1, prompts = 0 },
                unasked = new FloorUnasked {
                    nextAt = 8,
                    said = new List<double>(),
                    asked = new List<double>(),
                    back = null,
                    comments = new List<string>(),
                    due = null,
                    seen = 0,
                    drawnAt = -1,
                },
                cutIn = null,
                lastAsk = new FloorLastAsk { by = 0, at = -99 },
                confused = false,
                tone = new Table<FloorTone>(),
                lostPlace = false,
                butt = null,
                buttAt = 0,
            };

        /// <summary>
        /// The takes on one recorded voice, as playback rates: 1 is as recorded, the others a little higher or
        /// lower. Small enough that nobody sounds sped up, far enough apart to tell two people apart.
        /// </summary>
        public static readonly List<double> CAST_RATES = new List<double> { 1, 0.95, 1.05, 0.91, 1.09, 0.97, 1.03 };

        /// <summary>
        /// How fast this person's lines play, so they keep one voice all call and nobody else at the scene
        /// shares it. Dispatch and radio calls keep their recorded voice.
        /// </summary>
        public static double CastRate(World world, SimEvent e)
        {
            var voice = VoiceOf(e);
            if (e.type == "radio"
                || voice == "dispatch"
                || Js.Truthy(
                    SharedVoiceCast.ActorFor(
                        SharedVoiceCast.SpeakerSlot(world.incident.id, e, world.driver?.personality?.id)
                    )
                ))
                return 1;
            var cast = world.floor.cast ??= new Table<FloorCast>();
            var key = WhoOf(e);
            var had = cast[key];
            if (had != null) return had.rate;
            var taken = new JsSet<double>(cast.Values().FindAll(c => c.voice == voice).ConvertAll(c => c.rate));
            var rate = CAST_RATES.First(r => !taken.Has(r)) ?? 1;
            cast[key] = new FloorCast { voice = voice, rate = rate };
            return rate;
        }

        /// <summary>The voice that says an event (the same choice the sound side makes).</summary>
        public static string VoiceOf(SimEvent e)
        {
            if (e.type == "radio") return Js.Truthy(e.from) ? "civilian" : "dispatch";
            if (e.type == "cmd" || e.type == "ask") return "officer";
            return Js.Same(e.who, "driver")
            || Js.Same(e.who, "civilian")
            || Js.Same(e.who, "medic")
            || Js.Same(e.who, "dispatch")
                ? (string)e.who
                : "officer";
        }

        /// <summary>How long a line takes to say: its clip's length, or an estimate from its words.</summary>
        public static double LineSeconds(string text, string voice, string slot = null, double n = 1)
        {
            var key = SharedVoice.TakeKey(SharedVoice.LineKey(text), n);
            var take = SharedVoiceCast.ActorKey(slot, voice, key);
            var secs = Js.Truthy(Js.Let(Js.Truthy(take) ? SharedVoiceCast.voiceCast.seconds[take] : (double?)null, out var t1)) ? t1 : LENGTHS[$"{voice}/{key}"];
            if (Js.Truthy(secs)) return secs.Value;
            // That take isn't recorded: the nearest calmer one plays instead.
            return n > 1 ? LineSeconds(text, voice, slot, n - 1) : SharedVoice.EstimateLineSeconds(text);
        }

        internal static string LaneOf(SimEvent e) => VoiceOf(e) == "dispatch" || e.type == "radio" ? "radio" : "talk";

        internal static string WhoOf(SimEvent e) =>
            e.type == "radio"
                ? "radio"
                : e.type == "speak"
                && !Js.Same(e.who, "officer")
                    ? $"{Js.Str(e.who)}:{(e.civ ?? "")}:{Js.Str(e.si ?? 0)}"
                    : $"officer:{Js.Str(e.oi ?? 0)}";

        /// <summary>The dead don't talk: a line from someone with no health left is never said (tased or down but alive is fine).</summary>
        /// <summary>About how long a line will take, before its delivery is known.</summary>
        public static double RoughSeconds(World world, SimEvent e) =>
            LineSeconds(
                e.text,
                VoiceOf(e),
                SharedVoiceCast.SpeakerSlot(world.incident.id, e, world.driver?.personality?.id),
                e.take ?? 1
            );

        internal static bool SpeakerDead(World world, SimEvent e)
        {
            if (e.type != "speak") return false;
            if (Js.Same(e.who, "driver"))
                return ((Js.Truthy(e.si) ? world.extras.At(e.si.Value - 1) : world.driver)?.hp ?? 1) <= 0;
            if (Js.Same(e.who, "civilian")) return (world.civilians.Find(c => c.id == e.civ)?.hp ?? 1) <= 0;
            // A medic line needs a medic still on their feet.
            if (Js.Same(e.who, "medic") && world.ems != null)
                return !world.ems.medics.Exists(m => !m.gone && m.down != true);
            return false;
        }

        internal static void Start(World world, SimEvent e, string lane, double asked)
        {
            var f = world.floor;
            e.t = world.t;
            if (lane == "radio") e.text = Backup.TimeLeft(world, e.text);
            e.dur = LineSeconds(
                e.text,
                VoiceOf(e),
                SharedVoiceCast.SpeakerSlot(world.incident.id, e, world.driver?.personality?.id),
                e.take ?? 1
            );
            // Each person keeps their own take on their voice (the cast), the same for every line they say. Playing a recording
            // faster also makes it higher, so a speed that followed the mood or the punctuation gave one person a new voice
            // with every line, like a machine. The mood is in how the line was recorded.
            var rate = Js.Round(CastRate(world, e) * 100) / 100;
            if (rate != 1)
            {
                e.rate = rate;
                e.dur = Js.Round(e.dur.Value / rate * 100) / 100;
            }
            // Mic input arrives on release. Only spend a tick acknowledging it, never replay it live.
            if (e.type == "ask" && e.spoken == true) e.dur = 1d / 30;
            if (world.t - asked > 0.05) e.wait = Js.Round((world.t - asked) * 100) / 100;
            if (lane == "talk") DialogueReactions.ReactToTurn(world, e, e.dur.Value);
            f.now[lane] = new Now {
                who = WhoOf(e),
                checkin = e.type == "ask"
                && e.id.Starts("check:")
                || e.type == "speak"
                && e.checkin == true
                    ? true
                    : (bool?)null,
                listenerIndex = e.type == "ask"
                || e.type == "speak"
                && Js.Same(e.who, "driver")
                    ? e.si ?? 0
                    : (double?)null,
                voice = VoiceOf(e),
                civ = e.type == "speak" && Js.Truthy(e.civ) ? e.civ : null,
                conv = e.type == "ask" || e.type == "cmd" && e.group == "talk" ? true : (bool?)null,
                from = world.t,
                until = world.t + e.dur.Value,
            };
            f.endedAt[lane] = world.t + e.dur.Value;
            f.freeAt[lane] = world.t + e.dur.Value + FLOOR_GAP;
            // The exchange lasts through the officer's line, a moment for the reply to start, and the reply.
            if (f.now[lane].conv == true) f.convUntil = world.t + e.dur.Value + REPLY_WINDOW;
            else if (e.type == "speak" && Js.Same(e.who, "driver") && world.t <= f.convUntil)
                f.convUntil = world.t + e.dur.Value;
            // A new speaker replaces the old conversational cue. Radio traffic does not.
            if (lane == "talk")
            {
                f.remark = null;
                if (e.type == "speak" && Js.Same(e.who, "driver") && !Js.Truthy(e.si) && e.continuation != null)
                    f.remark = new FloorRemark { index = e.continuation.Value, end = world.t + e.dur.Value };
            }
            if (lane == "talk" && f.exchange != null)
            {
                if (e.type == "speak" && e.checkin == true && e.text == f.exchange.reply)
                {
                    f.exchange.until = world.t + e.dur.Value;
                    f.unasked.nextAt = Math.Max(f.unasked.nextAt, f.exchange.until.Value + 18);
                }
                else if (e.type == "cmd" || e.type == "ask" && !e.id.Starts("check:"))
                    f.exchange = new Exchange { step = "done", reply = "", until = world.t };
            }
            if (e.type == "ask" && !Js.Truthy(e.si) && world.driver.brain != null)
            {
                var kind = e.id == "accuse"
                || e.id.Starts("callout:")
                    ? "accuse"
                    : e.id.Starts("chat:") ? e.id.Slice(5) : "";
                if (Js.Truthy(kind))
                    BrainMemory.Noticed(world.driver.brain, "dialogue:" + kind, world.t, Js.Str(e.oi ?? 0));
            }
            if (lane == "talk") f.acts = DialogueGestures.LineActs(world, e);
            world.events.Add(e);
        }

        /// <summary>Stops the line being said in a lane mid-word (an event the sound side hears), and frees the lane.</summary>
        internal static void Cut(World world, string lane)
        {
            var f = world.floor;
            var n = f.now[lane];
            f.freeAt[lane] = world.t;
            f.endedAt[lane] = Math.Min(f.endedAt[lane].Value, world.t);
            if (n == null || n.until <= world.t) return;
            if (lane == "talk" && f.exchange != null && (f.exchange.until == null || f.exchange.until.Value > world.t))
                f.exchange = new Exchange { step = "done", reply = "", until = world.t };
            if (lane == "talk")
            {
                f.remark = null;
                f.acts = null;
            }
            if (n.listenerIndex != null) DialogueReactions.StopReaction(world, n.listenerIndex.Value, n.from);
            f.now[lane] = null;
            f.cuts++;
            var who = n.voice == "dispatch" || n.voice == "narrator" ? "dispatch" : n.voice;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "cutOff",
                    who = who,
                    civ = Js.Truthy(n.civ) ? n.civ : null,
                    radio = lane == "radio" ? true : (bool?)null,
                }
            );
        }

        /// <summary>A passing remark at the scene: it has a keep-by time and is not radio colour.</summary>
        internal static bool IsRemark(Waiting w) =>
            w.lane == "talk"
            && w.aside != true
            && w.keepUntil < NEVER
            && w.beat == null;

        /// <summary>Whether dispatch is mid-line with more than a moment left.</summary>
        internal static bool RadioSpeaking(World world)
        {
            var r = world.floor.now.radio;
            return r != null && r.until - world.t > 0.3;
        }

        /// <summary>Dispatch finishing up: with this much left (s), an answer waits for the last word instead of landing on it.</summary>
        internal const double RADIO_TAIL = 1.2;

        internal static bool UnderRadioTail(World world, SimEvent e)
        {
            var r = world.floor.now.radio;
            var left = r != null ? r.until - world.t : 0;
            // A check-in is paced to the player's taps: it never waits.
            if (e.type != "speak" || Js.Same(e.who, "officer") || e.checkin == true || LaneOf(e) != "talk")
                return false;
            return left > 0 && left <= RADIO_TAIL;
        }

        /// <summary>
        /// Says a scene script's line this instant, and returns how many seconds it takes (0 if they can't).
        /// `over`: whoever is speaking at the scene carries on underneath, and the time is until both are done.
        /// </summary>
        public static double SceneLine(World world, ILine line, bool over = false)
        {
            var e = new SimEvent(line) { t = world.t };
            if (SpeakerDead(world, e)) return 0;
            var lane = LaneOf(e);
            var under = over && lane == "talk" ? world.floor.now.talk?.until ?? 0 : 0;
            if (under > world.t && e.type == "speak") e.over = true;
            else Cut(world, lane);
            Start(world, e, lane, world.t);
            var n = world.floor.now[lane];
            if (n != null && under > n.until)
            {
                n.until = under;
                world.floor.endedAt[lane] = under;
                world.floor.freeAt[lane] = under + FLOOR_GAP;
            }
            return Math.Max(e.dur ?? 0, under - world.t);
        }

        /// <summary>
        /// Says a line: makes its event now if the floor is free, otherwise holds it until its turn. Every
        /// spoken line in the sim goes through here. Returns whether it started right away.
        /// </summary>
        public static bool Say(World world, ILine line, SayOpts opts = null)
        {
            opts ??= new SayOpts();
            var f = world.floor;
            var e = new SimEvent(line) { t = world.t };
            e.text = Hours.Line(world, e.text);
            if (e.type == "ask" && f.spokenAsk == e.id) e.spoken = true;
            // The suspect and officer the code is acting as, the way their wrappers tag events made now.
            if (world.si > 0 && (e.type == "ask" || e.type == "speak" && Js.Same(e.who, "driver"))) e.si = world.si;
            if (world.oiTag > 0) e.oi = world.oiTag;
            if (SpeakerDead(world, e))
            {
                f.dropped++;
                return false;
            }
            var lane = LaneOf(e);
            var how = opts.how ?? "wait";
            // A scene is playing: only what it wrote is said, and news on the radio waits (see scene.ts).
            var hush = SceneRules.SceneSilences(world, e, how);
            if (hush == "drop" || hush == "wait" && opts.aside == true)
            {
                f.dropped++;
                return false;
            }
            if (how == "cut")
            {
                if (lane == "talk" && f.exchange != null)
                    f.exchange = new Exchange { step = "done", reply = "", until = world.t };
                // What was waiting to be said at the scene belongs to the moment that just ended.
                double before = f.waiting.Count;
                f.waiting = f.waiting.FindAll(w => w.lane != lane);
                f.dropped += before - f.waiting.Count;
                Cut(world, lane);
                Start(world, e, lane, world.t);
                return true;
            }
            // The officer can always speak: a question or a calm word over someone's answer is an
            // interruption. They stop mid-word and what they had lined up is gone. With only a moment of
            // their line left he lets them finish instead.
            var n = f.now[lane];
            var conv = e.type == "ask" || e.type == "cmd" && e.group == "talk";
            // The player's line comes first: a passing remark still waiting for a gap gives way to it.
            if (conv && lane == "talk")
            {
                double before = f.waiting.Count;
                f.waiting = f.waiting.FindAll(w => !IsRemark(w));
                f.dropped += before - f.waiting.Count;
            }
            if (how == "wait" && conv && n != null && n.until - world.t > INTERRUPT_GRACE && !n.who.Starts("officer:"))
            {
                double before = f.waiting.Count;
                f.waiting = f.waiting.FindAll(w => w.lane != lane);
                f.dropped += before - f.waiting.Count;
                if (f.exchange?.promised == true
                    && n.checkin == true
                    && world.driver.brain != null
                    && f.exchange.owner == world.oiTag)
                    BrainMemory.Noticed(world.driver.brain, "dialogue:promise", world.t, Js.Str(world.oiTag));
                f.cutIn = new FloorCutIn { at = world.t, who = n.who, by = world.oiTag, left = n.until - world.t };
                // A nervous person may lose their place (the answer to this very question shows it).
                f.lostPlace = n.who.Starts("driver:")
                && world.driver.temper.kind == "nervous";
                Cut(world, lane);
                Start(world, e, lane, world.t);
                return true;
            }
            if (how == "butt")
            {
                // Cutting into the officer's line: he stops, but whatever was due after him is still due.
                Cut(world, lane);
                Start(world, e, lane, world.t);
                return true;
            }
            // A line with a beat of its own starts that long after the last one ended, even under a breath.
            var beat = opts.beat;
            var readyAt = beat == null ? f.freeAt[lane] : f.endedAt[lane].Value + beat.Value;
            // Routine radio traffic waits for a gap in the talk at the scene.
            var aside = lane == "radio" && opts.aside == true;
            var busy = hush == "wait" || world.t < readyAt.Value || how == "remark" && lane == "talk" && RadioSpeaking(
                world
            ) || UnderRadioTail(world, e) || f.waiting.Exists(w => w.lane == lane && (aside || w.aside != true)) || lane == "radio" && (aside
                ? DialogueDelivery.SceneBusy(world)
                : DialogueDelivery.RadioHeld(world, world.t));
            if (!busy)
            {
                Start(world, e, lane, world.t);
                return true;
            }
            // A slow answer is still part of the exchange it answers.
            if (beat != null && world.t < f.convUntil) f.convUntil = Math.Max(f.convUntil, readyAt.Value + 0.1);
            f.waiting.Add(
                new Waiting {
                    e = e,
                    asked = world.t,
                    keepUntil = aside
                        ? world.t + DialogueDelivery.RADIO_ASIDE_KEEP
                        : how == "remark" ? world.t + REMARK_KEEP : NEVER,
                    lane = lane,
                    aside = aside ? aside : (bool?)null,
                    briefing = opts.briefing == true ? true : (bool?)null,
                    beat = beat == null ? (double?)null : beat,
                }
            );
            return false;
        }

        // Distance and sudden commotion can suspend a reply once. A new order or topic replaces it.
        internal static void CheckScene(World world)
        {
            var f = world.floor;
            var x = f.exchange;
            if (x == null
                || x.owner == null
                || !Js.Truthy(x.pausedUntil)
                && x.step == "done"
                && x.until != null
                && x.until.Value <= world.t)
                return;
            var cause = DialoguePersonal.Distraction(world, x.owner.Value);
            if (x.pausedUntil != null)
            {
                if (x.pausedUntil.Value < world.t || cause == "end")
                    f.exchange = new Exchange { step = "done", reply = "", until = world.t };
                return;
            }
            if (!Js.Truthy(cause) || x.until != null && x.until.Value <= world.t && cause != "end") return;
            double before = f.waiting.Count;
            f.waiting = f.waiting.FindAll(
                arg => !(arg.e.type == "ask"
                && arg.e.id.Starts("check:"))
                && !(arg.e.type == "speak"
                && arg.e.checkin == true)
            );
            f.dropped += before - f.waiting.Count;
            if (f.now.talk?.checkin == true) Cut(world, "talk");
            foreach (var (i, h) in f.held.Entries()) if (h.ask?.Starts("check:") == true) f.held.Remove(Js.Num(i));
            f.exchange = cause == "pause"
            && x.resumed != true
                ? new Exchange(x) { pausedUntil = world.t + 12, until = world.t }
                : new Exchange { step = "done", reply = "", until = world.t };
        }

        /// <summary>The ambulance they were told about is here.</summary>
        internal static bool MedicsHere(World w) =>
            w.ems != null
            && w.ems.phase != "enRoute"
            && w.ems.phase != "driving"
            && w.ems.again != true;

        static readonly Regex MEDICS_COMING = Js.Re(@"^Copy.* en route\b", "");
        static readonly Regex BACKUP_COMING = Js.Re(@"\b(unit 14|fourteen|backup)\b.*\b(en route|on the way|coming to you|minutes?|seconds out)\b", "i");

        static readonly Regex MEDICS_STAGING = Js.Re(@"\bstaging nearby\b", "");

        /// <summary>Dispatch answers what the officer asked for by radio.</summary>
        static readonly Regex ANSWER = Js.Re(@"^(Copy\b|Unit 12, copy\b)", "");
        /// <summary>The sound asks too: an answer doesn't wait there for the talk to pause.</summary>
        public static bool Answers(string text) => ANSWER.IsMatch(text);

        /// <summary>
        /// A radio line about somebody who is on their way, and they are here by now: an ambulance (Eric's report 587), or Unit 14. Or about
        /// medics who wait down the street, and they have come in since. The sound
        /// asks too, for a line that is waiting for its turn there.
        /// </summary>
        public static bool Arrived(World w, string text) =>
            MedicsHere(w) && MEDICS_COMING.IsMatch(text)
            || w.ems?.staged != true && MEDICS_STAGING.IsMatch(text)
            || BACKUP_COMING.IsMatch(text) && w.officers.Exists(o => o.ai?.onSceneAt >= 0)
            || w.backup != null && PLANNED.IsMatch(text);

        /// <summary>The call's own "Unit 14 is en route to back you. E.T.A. four minutes.": old news once the officer has called for backup.</summary>
        static readonly Regex PLANNED = Js.Re(@"\b(unit 14|fourteen|backup)\b.*\bminutes?\b", "i");

        /// <summary>It still had the radio as the officer called, and the answer waited behind a line that nobody heard.</summary>
        internal static void ForgetPlanned(World world)
        {
            var f = world.floor;
            var n = f.now.radio;
            if (n == null || !world.events.Exists(e => e.type == "radio" && e.t == n.from && PLANNED.IsMatch(e.text ?? ""))) return;
            f.now["radio"] = null;
            f.freeAt["radio"] = f.endedAt["radio"] = world.t;
        }

        /// <summary>Once a tick: lines whose turn has come are said, and remarks that waited too long are let go.</summary>
        public static void UpdateFloor(World world)
        {
            CheckScene(world);
            var f = world.floor;
            // Someone who has just died is cut off mid-word, and what they had lined up is let go.
            var n = f.now.talk;
            if (n != null && n.until > world.t)
            {
                var part1 = n.who.SplitBy(":");
                var kind = part1.At(0);
                var civ = part1.At(1);
                var si = part1.At(2);
                var dead = kind == "driver"
                    ? ((Js.Truthy(Js.Num(si)) ? world.extras.At(Js.Num(si) - 1) : world.driver)?.hp ?? 1) <= 0
                    : kind == "civilian" ? (world.civilians.Find(c => c.id == civ)?.hp ?? 1) <= 0 : false;
                if (dead) Cut(world, "talk");
            }
            double before = f.waiting.Count;
            f.waiting = f.waiting.FindAll(
                w =>
                {
                    // Help on its way, or a dog still sniffing, is no news once the call is over.
                    if (world.mission.ended && w.lane == "radio" && ON_THE_WAY.IsMatch(w.e.text)) return false;
                    // Nor anybody on their way who has been standing here since.
                    if (w.lane == "radio" && Arrived(world, w.e.text)) return false;
                    // Nor is what the call is about, to an officer who is in the middle of it.
                    if (w.lane == "radio"
                        && w.briefing == true
                        && (world.mission.ended
                        || SceneRules.SceneBegun(world)))
                    {
                        world.events.Add(new SimEvent { t = world.t, type = "radio", text = w.e.text, heard = true });
                        return false;
                    }
                    if (!SpeakerDead(world, w.e)) return true;
                    if (w.e.type == "speak" && w.e.checkin == true)
                        f.exchange = new Exchange { step = "done", reply = "", until = world.t };
                    return false;
                }
            );
            f.dropped += before - f.waiting.Count;
            foreach (var lane in new List<string> { "talk", "radio" })
            {
                if (f.now[lane] != null && f.now[lane].until <= world.t) f.now[lane] = null;
                // The radio keeps its news until nobody is in the middle of a scene. Only what the officer asked for himself is answered in
                // between, after the usual wait for a gap: backup came to a long talk without a word from anybody.
                var hush = lane == "radio" ? SceneRules.SceneSilences(world, new SceneSilencesLine { type = "radio" }, "wait") : null;
                if (hush == "drop") continue;
                for (; ; )
                {
                    double i = f.waiting.FindIndex(w => w.lane == lane && (hush == null || w.aside != true && ANSWER.IsMatch(w.e.text)));
                    // Colour that is still waiting for a quiet moment never holds up news behind it.
                    if (i >= 0
                        && f.waiting[(int)i].aside == true
                        && world.t <= f.waiting[(int)i].keepUntil
                        && DialogueDelivery.SceneBusy(world))
                        i = f.waiting.FindIndex(w => w.lane == lane && w.aside != true);
                    if (i < 0) break;
                    // Whoever is next takes their own time to answer: longer than a breath, or shorter.
                    var next = f.waiting[(int)i];
                    var readyAt = next.beat == null ? f.freeAt[lane] : f.endedAt[lane].Value + next.beat.Value;
                    if (world.t < readyAt.Value && (next.beat == null || world.t <= next.keepUntil))
                    {
                        var soon = readyAt.Value - world.t;
                        if (lane == "talk"
                            && next.e.type == "speak"
                            && next.led != true
                            && !IsRemark(next)
                            && soon <= DialogueReactions.FACE_FIRST)
                            if (DialogueReactions.FaceFirst(world, next.e, soon + RoughSeconds(world, next.e)))
                                next.led = true;
                        break;
                    }
                    if (lane == "radio" && next.aside != true && DialogueDelivery.RadioHeld(world, next.asked)) break;
                    if (UnderRadioTail(world, next.e) && world.t <= next.keepUntil) break;
                    // A passing remark never starts under dispatch: it waits, and is let go if the radio runs long.
                    if (IsRemark(next) && world.t <= next.keepUntil && RadioSpeaking(world))
                    {
                        double j = f.waiting.FindIndex(w => w.lane == lane && !IsRemark(w));
                        if (j < 0) break;
                        var w1 = f.waiting.Splice(j, 1).At(0);
                        Start(world, w1.e, lane, w1.asked);
                        continue;
                    }
                    var w2 = f.waiting.Splice(i, 1).At(0);
                    if (world.t > w2.keepUntil) f.dropped++;
                    else Start(world, w2.e, lane, w2.asked);
                }
            }
        }

        /// <summary>
        /// The officer (the one whose turn it is) wants to say something that is not a shouted order.
        /// True when he may: he is not mid-line and has nothing waiting. If a line of his is already
        /// waiting for the person to finish, asking again is impatience: that line cuts in now, and the
        /// answer is false because nothing new is said.
        /// </summary>
        public static bool OfficerMayTalk(World world)
        {
            var f = world.floor;
            var me = $"officer:{Js.Str(world.oiTag)}";
            double i = f.waiting.FindIndex(w => w.lane == "talk" && w.e.type != "speak" && WhoOf(w.e) == me);
            if (i >= 0)
            {
                var w = f.waiting.Splice(i, 1).At(0);
                // He is moving on: whatever was due to be said before his line belongs to what he cut short.
                double ahead = 0;
                f.waiting = f.waiting.Filter((x, k) => !(k < i && x.lane == "talk" && ++ahead > 0));
                f.dropped += ahead;
                Cut(world, "talk");
                Start(world, w.e, "talk", w.asked);
                return false;
            }
            var n = f.now.talk;
            return !(n != null && n.until > world.t && n.who == me);
        }

        /// <summary>How long a press made mid-line is remembered. Longer than that and the moment has passed.</summary>
        public const double HELD_KEEP = 5;

        /// <summary>Whether officer `i` is in the middle of a line of his own.</summary>
        public static bool OfficerMidLine(World world, double i)
        {
            var n = world.floor.now.talk;
            return n != null && n.until > world.t && n.who == $"officer:{Js.Str(i)}";
        }

        /// <summary>
        /// Sorts out officer `i`'s talk keys for this tick. An order, a pat-down or a radio call (`actsNow`)
        /// always goes through. Conversation pressed while he is still mid-line is remembered and comes
        /// back from here on the tick he finishes, so a quick second press is never lost and he never
        /// talks over himself.
        /// </summary>
        public static ITalkKeysPressed TalkKeys(
            World world,
            double i,
            ITalkKeysPressed pressed,
            Func<string, bool> actsNow
        )
        {
            var f = world.floor;
            if (pressed.command != null && actsNow(pressed.command) || pressed.ask?.Starts("scene:") == true)
            {
                f.held.Remove(i);
                return pressed;
            }
            var pending = f.exchange != null ? f.exchange.until == null || f.exchange.until.Value > world.t : (bool?)null;
            // A deliberate new question can move on from a long answer. It still cannot duplicate that answer.
            var movingOn = Js.Truthy(pressed.ask) && !pressed.ask.Starts(
                "check:"
            ) ? f.now.talk?.who.Starts("driver:") : (bool?)null;
            var mid = OfficerMidLine(world, i) || pending == true && movingOn != true;
            if (pressed.command != null || pressed.ask != null)
            {
                if (!mid)
                {
                    f.held.Remove(i);
                    return pressed;
                }
                if (pressed.ask?.Starts("check:") != true || pending != true)
                    f.held[i] = new Held(pressed) { at = world.t };
                return new TalkKeysPressed();
            }
            var h = f.held[i];
            // A very short line can end inside the pause between two talk keys: wait that out too, or the press is lost.
            if (h == null || mid || world.t < world.mission.cmdReadyAt) return new TalkKeysPressed();
            f.held.Remove(i);
            if (world.t - h.at > HELD_KEEP) return new TalkKeysPressed();
            return new TalkKeysPressed {
                command = h.command != null ? h.command : null,
                ask = h.ask != null ? h.ask : null,
                spokenAsk = h.spokenAsk == true ? true : (bool?)null,
                firm = h.firm == true ? true : (bool?)null,
            };
        }

        /// <summary>
        /// Whether the officer and the suspect are mid-exchange: a question or a calm word is being said or
        /// is waiting its turn, or the reply to it is.
        /// </summary>
        public static bool OfficerConversing(World world)
        {
            var f = world.floor;
            return world.t < f.convUntil || f.waiting.Exists(
                w => w.e.type == "ask"
                || w.e.type == "cmd"
                && w.e.group == "talk"
            );
        }

        /// <summary>When everything said or waiting at the scene so far will have been heard.</summary>
        public static double TalkDoneAt(World world)
        {
            var f = world.floor;
            var t = Math.Max(world.t, f.freeAt.talk);
            foreach (var w in f.waiting.Each())
                if (w.lane == "talk")
                    t += LineSeconds(
                        w.e.text,
                        VoiceOf(w.e),
                        SharedVoiceCast.SpeakerSlot(world.incident.id, w.e, world.driver?.personality?.id)
                    ) + (w.beat ?? FLOOR_GAP);
            return t;
        }
    }
}
