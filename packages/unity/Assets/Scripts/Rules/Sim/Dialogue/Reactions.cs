// From packages/sim/src/dialogue/reactions.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Person
    {
        public Mood mood;
        public IExpressionCue reaction;
        /// <summary>Plan 16 N1: traits and a short memory, rolled from their own stream (plain JSON).</summary>
        public Brain brain;
    }

    public static class DialogueReactions
    {
        internal static readonly Table<string> endings = new Table<string> {
            ["panicked"] = "trembling",
            ["tearful"] = "ashamed",
            ["innocent"] = "forcedSmile",
            ["guilty"] = "ashamed",
            ["embarrassed"] = "sheepish",
            ["offended"] = "judgmental",
            ["eyeRoll"] = "deadpan",
            ["furious"] = "resentful",
            ["impressed"] = "amused",
            ["relieved"] = "amused",
            ["sideeye"] = "forcedSmile",
            ["sarcastic"] = "eyeRoll",
        };

        internal static readonly JsSet<string> calmDown = new JsSet<string>(new List<string> {
            "terrified",
            "frozen",
            "panicked",
            "trembling",
            "pleading",
            "tearful",
            "guilty",
            "ashamed",
        });

        internal static readonly JsSet<string> comic = new JsSet<string>(new List<string> {
            "goofy",
            "amused",
            "sarcastic",
            "smug",
            "innocent",
            "deadpan",
            "eyeRoll",
        });

        internal static string FaceOfLine(string text) =>
            DialogueExpressions.ExpressionFor(text) ?? DialogueGuessFace.GuessFace(text);

        // The caller supplies only the actual spoken turn. No private story flags or RNG.
        public static IExpressionCue NextReaction(IPerson d, double from, double duration, NextReactionTurn turn)
        {
            var old = d.reaction;
            var prev = old != null && (old.release ?? old.until) > from ? (IExpressionCue)old : null;
            var part1 = d.brain?.traits ?? new Table<double?>();
            var nervous = part1["nervous"] ?? 0.5;
            var rude = part1["rude"] ?? 0.5;
            var bold = part1["bold"] ?? 0.5;
            var weird = part1["weird"] ?? 0.5;
            var chatty = part1["chatty"] ?? 0.5;
            var stressed = d.mood.panic > 58 || d.mood.fear > 65;
            var angry = d.mood.anger > 68;
            string name = null;
            string finish = null;
            var challenged = false;
            if (turn.ask != null)
            {
                var q = turn.ask;
                if (q.Starts("witness:")) return null;
                if (q.Starts("callout:") || q == "accuse")
                {
                    challenged = true;
                    name = angry ? "offended" : q == "accuse" ? "disbelief" : "frozen";
                    finish = angry
                        ? "furious"
                        : stressed || nervous > 0.63 ? "panicked" : bold > 0.68 ? "forcedSmile" : "evasive";
                }
                else if (q == "check:resume" || q == "check:help" || q == "check:heard")
                {
                    name = prev != null && calmDown.Has(prev.name) ? "trembling" : "sheepish";
                    finish = "relieved";
                }
                else if (q == "check:listen" || q == "check:promise")
                {
                    name = "relieved";
                    finish = chatty > 0.72 ? "amused" : "sheepish";
                }
                else if (q == "check:close")
                {
                    name = rude > 0.64 ? "eyeRoll" : "disappointed";
                }
                else if (q == "car" && prev?.name == "smug")
                {
                    name = "confused";
                    finish = "sideeye";
                }
                else if (q == "check:open"
                    || q == "check:detail"
                    || q == "car"
                    || q == "license"
                    || q == "name"
                    || prev != null)
                {
                    name = angry
                        ? "irritated"
                        : stressed
                            ? "trembling"
                            : rude > 0.68 ? "judgmental" : nervous > 0.72 ? "trembling" : "confused";
                }
            }
            else
            {
                name = FaceOfLine(turn.line);
                if (prev?.challenged == true)
                {
                    name = angry ? "furious" : stressed || nervous > 0.63 ? "panicked" : name ?? "evasive";
                    finish = angry ? "resentful" : bold > 0.7 ? "forcedSmile" : "guilty";
                }
                else if (!Js.Truthy(name) && prev != null)
                {
                    name = angry ? "irritated" : stressed ? "trembling" : prev.finish ?? prev.name;
                }
                if (Js.Truthy(name) && comic.Has(name))
                {
                    if (stressed) name = "trembling";
                    else if (angry) name = "irritated";
                    else if (name == "amused" && weird > 0.64)
                    {
                        name = "amused";
                        finish = "laughing";
                    }
                    else if (name == "smug" && weird > 0.78) finish = "goofy";
                }
                if (name == "evasive" && turn.line.Contains("borrowed")) finish = "sheepish";
            }
            if (!Js.Truthy(name)) return null;
            finish ??= endings[name];
            var drive = calmDown.Has(name) ? nervous : comic.Has(name) ? weird : Math.Max(bold, rude);
            var emphasis = turn.line != null && Js.Re(@"[!?]", "").IsMatch(turn.line) ? 0.13 : 0;
            var force = challenged || stressed || angry ? 1 : drive * 0.86 + emphasis + (prev?.name == name ? 0.14 : 0);
            var level = new List<double> { 1, 2, 3, 4, 5 }[(int)Math.Min(4, Math.Floor(force * 5))];
            var until = from + Math.Max(0.32, duration);
            // Only retain one previous beat. Old frames may still reference its original object.
            var previous = prev != null
                ? (IExpressionBeat)new ExpressionBeat {
                    name = prev.name,
                    from = prev.from,
                    until = prev.until,
                    release = Js.Truthy(prev.release) ? prev.release : (double?)null,
                    level = Js.Truthy(prev.level) ? prev.level : (double?)null,
                    finish = Js.Truthy(prev.finish) ? prev.finish : null,
                }
                : null;
            return new ExpressionCue {
                name = name,
                level = level,
                from = from,
                until = until,
                release = until + 1.1,
                challenged = challenged ? challenged : (bool?)null,
                finish = Js.Truthy(finish) ? finish : null,
                previous = previous != null ? previous : null,
            };
        }

        /// <summary>How long a line's face outlasts the line (seconds).</summary>
        public const double LINGER = 2.4;

        /// <summary>What an officer's face does with a line of their own, and their hands as an order starts.</summary>
        internal static void OfficerSays(World world, SimEvent e, double duration)
        {
            var oi = e.oi ?? 0;
            var who = Others.OfficerWho(oi);
            if (e.type == "cmd" || e.type == "ask") OfficerActing.OfficerOrders(world, e.id, oi);
            var loud = e.type == "cmd" && e.text.Ends("!");
            var name = loud ? "yelling" : FaceOfLine(e.text) ?? DialogueGuessFace.PlainFace(e.text);
            if (Js.Truthy(name) && !StageRules.FaceFresh(world, who))
                StageRules.FaceUntil(world, who, name, world.t + duration + (loud ? 0.4 : LINGER));
        }

        /// <summary>How long before the first word a face shows what it has just heard (Eric, Dec 25).</summary>
        public const double FACE_FIRST = 0.45;

        /// <summary>Who says a line, as the stage knows them ('' for somebody who isn't standing here).</summary>
        internal static string SpeakerOf(World world, ISpeakerOfE e) =>
            e.who == "civilian"
                ? e.civ ?? ""
                : e.who == "driver"
                    ? (Js.Truthy(e.si) ? $"extra{Js.Str(e.si)}" : "driver")
                    : e.who == "medic" ? Others.TalkingMedic(world) : "";

        /// <summary>
        /// The face hears it before the mouth answers: called when a line is about to start, `secs` before its end.
        /// `acting`: the face the script gave the line. Returns false while an earlier face is too fresh to change.
        /// </summary>
        public static bool FaceFirst(World world, ILine e, double secs, string acting = null)
        {
            if (world.incident.real != null) return true;
            var who = SpeakerOf(world, (ISpeakerOfE)e);
            var p = Js.Truthy(who) ? (ICivilianOrDriver)StageRules.PersonOf(world, who) : null;
            if (!Js.Truthy(who) || p != null && p.hp <= 0) return true;
            if (StageRules.FaceFresh(world, who)) return false;
            var guess = FaceOfLine(e.text);
            var own = p != null && p is Driver ? (ICivilianOrDriver)p : null;
            if (own != null && Js.Truthy(guess) && !Js.Truthy(acting))
            {
                if (Js.Truthy(((Driver)own).slump)) return true;
                var cue = NextReaction((IPerson)own, world.t, secs, new NextReactionTurn { line = e.text });
                if (cue != null)
                {
                    ((Driver)own).reaction = cue;
                    world.floor.led = new ActionSay { who = who, text = e.text };
                }
                return true;
            }
            var name = (acting ?? guess) ?? DialogueGuessFace.PlainFace(e.text, ((Driver)own)?.temper.kind ?? "calm");
            StageRules.FaceUntil(world, who, name, world.t + secs + LINGER);
            return true;
        }

        public static void ReactToTurn(World world, SimEvent e, double duration)
        {
            if (e.type == "cmd" || e.type == "ask" || e.type == "speak" && Js.Same(e.who, "officer"))
                OfficerSays(world, e, duration);
            if (e.type == "speak" && world.incident.real == null)
            {
                var who = SpeakerOf(world, e);
                // Still in the face of their last line: it goes on. A bystander's comes from the words.
                var p = Js.Truthy(who) ? (ICivilianOrDriver)StageRules.PersonOf(world, who) : null;
                var own = p != null && p is Driver ? (ICivilianOrDriver)p : null;
                var guess = FaceOfLine(e.text);
                // A suspect's guessed face is his reaction's business (below); only plain talk needs one here.
                var face = own != null
                    ? (Js.Truthy(guess) ? null : DialogueGuessFace.PlainFace(e.text, ((Driver)own).temper.kind))
                    : guess ?? DialogueGuessFace.PlainFace(e.text);
                var name = StageRules.FacePassing(world, who)?.name ?? face;
                if (Js.Truthy(who) && Js.Truthy(name) && !StageRules.FaceFresh(world, who))
                    StageRules.FaceUntil(world, who, name, world.t + duration + LINGER);
            }
            var turn = e.type == "ask"
                ? new NextReactionTurn { ask = e.id }
                : e.type == "speak" && Js.Same(e.who, "driver") ? new NextReactionTurn { line = e.text } : null;
            if (turn == null) return;
            var i = e.si ?? 0;
            var d = i == world.si ? world.driver : world.extras.At(Js.Or(i, world.si) - 1);
            if (d == null || d.hp <= 0 || Js.Truthy(d.slump)) return;
            var led = world.floor.led;
            world.floor.led = null;
            if (led != null
                && d.reaction != null
                && turn.line != null
                && led.text == turn.line
                && led.who == (Js.Truthy(i) ? $"extra{Js.Str(i)}" : "driver"))
            {
                // His face got there first: it goes on, for as long as the words take.
                var until = Math.Max(d.reaction.until, world.t + duration);
                d.reaction = new ExpressionCue(d.reaction) { until = until, release = until + 1.1 };
                return;
            }
            var cue = NextReaction(d, world.t, duration, turn);
            if (cue != null) d.reaction = cue;
        }

        // Release a cut line promptly without mutating a cue already stored in replay frames.
        public static void StopReaction(World w, double index, double from)
        {
            var d = index == w.si ? w.driver : w.extras.At(Js.Or(index, w.si) - 1);
            var old = d?.reaction;
            if (d != null && old?.from == from)
                d.reaction = new ExpressionCue(old) { release = w.t + 0.22, challenged = false };
        }
    }
}
