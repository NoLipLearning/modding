// From packages/sim/src/dialogue/delivery.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DialogueDelivery
    {
        /// <summary>
        /// How lines are delivered (plans/10-dialogue-flow.md, step 8): a panicking person talks a little
        /// faster and higher and a drunk one slower; the radio waits for a gap in the conversation; the
        /// person looks at the officer who spoke; and two officers asking at once get "One at a time!".
        /// Nothing here rolls dice.
        /// </summary>
        /// <summary>Panic above this starts to speed a person up, to at most `RATE_PANIC` at full panic.</summary>
        public const double RATE_PANIC_FROM = 40;

        public const double RATE_PANIC = 1.08;

        /// <summary>A drunk person's lines are this much slower.</summary>
        public const double RATE_DRUNK = 0.92;

        /// <summary>How fast the main suspect says a line right now (1 = as recorded). The sound side plays it at this rate.</summary>
        public static double DeliveryRate(World world)
        {
            var d = world.driver;
            if (d.temper.kind == "drunk") return RATE_DRUNK;
            var over = SharedMath.Clamp((d.mood.panic - RATE_PANIC_FROM) / (100 - RATE_PANIC_FROM), 0, 1);
            return Js.Round((1 + over * (RATE_PANIC - 1)) * 100) / 100;
        }

        /// <summary>How much quicker (and so a touch higher) a shouted line is played, and a yelled one in capitals.</summary>
        public const double RATE_SHOUT = 1.05;

        public const double RATE_YELL = 1.1;

        /// <summary>How much slower a line with a stumble in it is played.</summary>
        public const double RATE_HESITANT = 0.95;

        /// <summary>
        /// How the words themselves ask to be said, whoever says them: a shout is quicker and brighter, a
        /// line with "uh" or a trailing-off in it drags. Worked out from the text alone, so every player
        /// hears the same delivery and it costs no new recordings.
        /// </summary>
        public static double Inflection(string text)
        {
            var letters = text.Replace1(Js.Re(@"[^A-Za-z]", "g"), "");
            if (letters.Length >= 6 && letters == letters.ToUpperInvariant()) return RATE_YELL;
            if (Js.Re(@"\b(uh+|um+|er+m?)\b|\.\.\.|…", "i").IsMatch(text)) return RATE_HESITANT;
            double shouts = (Js.Match(text, Js.Re(@"!", "g")) ?? new List<string>()).Count;
            if (shouts >= 2 || shouts == 1 && text.Length <= 40) return RATE_SHOUT;
            return 1;
        }

        /// <summary>The longest a routine radio line waits for the people at the scene to stop talking.</summary>
        public const double RADIO_WAIT_MAX = 6;

        /// <summary>
        /// Whether a routine radio line that has waited since `asked` should keep waiting: someone at the
        /// scene is mid-line or mid-exchange. Urgent traffic ("shots fired") never asks.
        /// </summary>
        public static bool RadioHeld(World world, double asked)
        {
            var f = world.floor;
            var n = f.now.talk;
            var waited = world.t - asked;
            // Past the wait it still lets the person who is mid-sentence finish, for a few seconds more.
            if (waited >= RADIO_WAIT_MAX)
                return waited < RADIO_WAIT_MAX + RADIO_WAIT_LINE
                && n != null
                && n.until > world.t
                && !n.who.Starts("officer:");
            // An officer's own radio call or shouted order is not a conversation: dispatch answers it.
            var talking = n != null && n.until > world.t && (n.conv == true || !n.who.Starts("officer:"));
            return talking || world.t < f.convUntil;
        }

        /// <summary>After the wait, how much longer a radio line holds for the sentence being said at the scene.</summary>
        public const double RADIO_WAIT_LINE = 4;

        /// <summary>How long dispatch's colour (a joke, a word about the neighbourhood) waits for a quiet moment.</summary>
        public const double RADIO_ASIDE_KEEP = 25;

        /// <summary>The quiet a colour line needs after the last word at the scene.</summary>
        public const double RADIO_ASIDE_QUIET = 1.5;

        /// <summary>States where nobody wants a joke in their ear.</summary>
        internal static readonly List<string> TENSE = new List<string> {
            "armed",
            "reaching",
            "flee",
            "tased",
            "struggling",
            "rising",
        };

        /// <summary>
        /// Whether the scene has no room for dispatch's colour right now: someone is talking or just was,
        /// an exchange is going on, or things are tense.
        /// </summary>
        public static bool SceneBusy(World world)
        {
            var f = world.floor;
            var n = f.now.talk;
            if (n != null && n.until > world.t) return true;
            if (world.t < f.convUntil || world.t < f.endedAt.talk + RADIO_ASIDE_QUIET) return true;
            if (f.waiting.Exists(w => w.lane == "talk")) return true;
            var d = world.driver;
            return TENSE.Contains(d.state) || d.gunOut || d.knifeOut;
        }

        /// <summary>Two officers asking within this many seconds of each other confuse the person.</summary>
        public const double ONE_AT_A_TIME_S = 1;

        /// <summary>
        /// Officer `i` is about to ask or say something to the person. If another officer did the same a
        /// moment ago, the person gets confused out loud and answers this one: the answer the first officer
        /// was about to get is dropped, and the next reply starts with "One at a time!".
        /// </summary>
        public static void TwoAtOnce(World world, double i)
        {
            var f = world.floor;
            var last = f.lastAsk;
            if (last.by != i && world.t - last.at < ONE_AT_A_TIME_S)
            {
                double before = f.waiting.Count;
                f.waiting = f.waiting.FindAll(
                    w => !(w.lane == "talk"
                    && w.e.type == "speak"
                    && Js.Same(w.e.who, "driver"))
                );
                f.dropped += before - f.waiting.Count;
                f.confused = true;
                // The usual one-line-at-a-time pause is between an officer's own lines, not between officers.
                world.mission.cmdReadyAt = world.t;
                world.events.Add(new SimEvent { t = world.t, type = "oneAtATime", by = i });
            }
            f.lastAsk = new FloorLastAsk { by = i, at = world.t };
        }

        /// <summary>How many firm and plain lines it takes before the person notices the act.</summary>
        public const double GOOD_COP_LINES = 2;

        /// <summary>
        /// Counts how each officer talks. One officer always firm and another always plain is good cop,
        /// bad cop: the person remarks on it once, when there is quiet (see unasked.ts).
        /// </summary>
        public static void NoteTone(World world, double i, bool firm)
        {
            var f = world.floor;
            var mine = f.tone[i] ??= new FloorTone { firm = 0, plain = 0 };
            if (firm) mine.firm++;
            else mine.plain++;
            if (f.unasked.comments.Contains("goodCop") || Js.Truthy(f.unasked.due)) return;
            var all = f.tone.Values();
            var bad = all.Exists(t => t.firm >= GOOD_COP_LINES && t.plain == 0);
            var good = all.Exists(t => t.plain >= GOOD_COP_LINES && t.firm == 0);
            if (bad && good) f.unasked.due = "goodCop";
        }

        /// <summary>For this long after an officer speaks to them, the person looks at that officer.</summary>
        public const double LOOK_S = 5;

        /// <summary>The officer the person is looking at: whoever spoke to them last, else the usual one.</summary>
        public static Officer LookedAt(World world)
        {
            var r = world.floor.react;
            var speaker = world.officers.At(r.askedBy);
            return speaker != null && speaker.alive && world.t - r.askedAt < LOOK_S ? speaker : world.officer;
        }
    }
}
