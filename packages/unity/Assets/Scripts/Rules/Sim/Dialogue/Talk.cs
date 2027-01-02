// From packages/sim/src/dialogue/talk.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DialogueTalk
    {
        /// <summary>
        /// Talking with a suspect who has a story (docs/dialogue.md): questions and their answers, the
        /// tells a lie can come with, evidence turning up, and calling a lie out. Works on `world.driver`,
        /// so `asSuspect` points it at whichever suspect the officer is facing.
        /// </summary>
        /// <summary>How long a follow-up question stays marked NEW on the quick list.</summary>
        public const double FOLLOW_Q_S = 40;

        /// <summary>Close enough to smell their breath or see into the car.</summary>
        internal const double NEAR_M = 1.8;

        /// <summary>How long a tell shows in the cue bar.</summary>
        internal const double TELL_S = 2.6;

        /// <summary>A hesitation adds this much silence before the answer.</summary>
        internal const double HESITATE_S = 1.1;

        /// <summary>A lie has to be made up first: this much more silence before it, so a slow answer is a clue (Eric, Dec 25).</summary>
        public static readonly List<double> LIE_THINKS_S = new List<double> { 0.6, 1 };

        /// <summary>What the cue bar says while a tell shows.</summary>
        public static readonly Table<string> TELL_CUE = new Table<string> {
            ["hesitate"] = "hesitates",
            ["eyes"] = "looks away",
            ["fidget"] = "fidgeting",
            ["overshare"] = "over-explaining",
            ["bailed"] = "got out without being told",
        };

        /// <summary>How often a lie shows a tell, by intent: the compliant one is a bad liar, the fighter a good one.</summary>
        internal static readonly Table<double?> TELL_ODDS = new Table<double?> {
            ["comply"] = 0.8,
            ["flee"] = 0.6,
            ["fight"] = 0.45,
        };

        /// <summary>States calm and close enough to hold a conversation in.</summary>
        public static readonly List<string> TALKABLE = new List<string> {
            "in_car",
            "standing",
            "hands_up",
            "kneeling",
            "prone",
            "cuffed",
            "holding",
        };

        internal static StoryFact FactOf(Story story, string id) =>
            Js.Truthy(id) ? story.facts.Find(f => f.id == id) : null;

        /// <summary>The officer asks a question from the call's list.</summary>
        public static void AskQuestion(World world, string id, bool firm = false)
        {
            var d = world.driver;
            var story = d.story;
            var q = DialogueStory.QuestionById(world, id);
            if (story == null || q == null || !TALKABLE.Contains(d.state)) return;
            var m = world.mission;
            if (world.t < m.cmdReadyAt || !world.officer.alive || !DialogueFloor.OfficerMayTalk(world)) return;
            m.cmdReadyAt = world.t + 1.1;
            m.cmdTotal += 1;
            d.lastCmd = world.t;
            DialogueFloor.Say(world, new Line { type = "ask", id = id, text = DialogueStory.StoryText(story, q.text) });
            // Out cold at the wheel: no answer (a sleeper wakes at the sound; an overdose doesn't).
            if (Js.Truthy(d.slump)) return;
            if (firm) DialogueOnekey.Firmly(world, "ask");
            // Too far off, or next to a loud speaker: the question stays on the list. Said firmly, it carries.
            var lost = firm
                ? null
                : DialogueHearing.Huh(world, Js.Truthy(world.si) ? $"extra{Js.Str(world.si)}" : "driver", d.pos);
            if (Js.Truthy(lost))
            {
                DriverActions.DriverSay(world, lost, true);
                return;
            }
            // Already answered (and nothing has changed since): they say so.
            if (d.askedQ.Contains(id) && d.mood.anger <= 70 && FactOf(story, q.fact)?.caught != true)
            {
                DialogueOnekey.SaidAlready(world);
                return;
            }
            // A sovereign-citizen type won't hand the license over the first time.
            if (id == "license" && d.mood.anger <= 70 && DriverPersonality.RefusesLicense(world)) return;
            if (!d.askedQ.Contains(id)) d.askedQ.Add(id);
            if (d.mood.anger > 70)
            {
                DriverActions.DriverSay(world, DriverLines.FreshLine(world, "refuse"), true);
                return;
            }
            var fact = FactOf(story, q.fact);
            // The question that hands over evidence: someone lying about what it would show won't hand it over.
            var hiding = Js.Truthy(q.gives)
                ? story.facts.Exists(f => f.lying && !f.caught && HasEvidence(world, f, q.gives))
                : false;
            var lie = fact != null ? fact.lying && !fact.caught : hiding;
            var own = !lie && id == "license" ? DriverPersonality.LicenseLines(world) : null;
            var lines = Hours.Fitting(world.time, own ?? (lie && q.lie != null ? q.lie : q.truth));
            if (fact != null) fact.said = true;
            var said = DialogueStory.WithStoryRng(story, rng => DialogueStory.StoryText(story, rng.Pick(lines), fact));
            var answer = id == "why" ? DriverPersonality.FlavourWhy(world, said) : said;
            d.followQ = (q.opens ?? new List<string>()).FindAll(
                o => !d.askedQ.Contains(o)
                && DialogueStory.QuestionById(world, o) != null
            );
            d.followQUntil = world.t + FOLLOW_Q_S;
            Respond(world, answer, lie);
            if (Js.Truthy(q.gives) && !hiding) GainEvidence(world, q.gives);
        }

        /// <summary>Says an answer, with a tell when the dice (and the lie, and their nerves) say so.</summary>
        internal static void Respond(World world, string answer, bool lie)
        {
            var d = world.driver;
            var story = d.story;
            var kind = DialogueStory.WithStoryRng(
                story,
                rng =>
                {
                    var odds = lie ? TELL_ODDS[d.intent].Value + d.mood.panic / 300 : d.mood.panic > 45 ? 0.2 : 0;
                    if (rng.Next() >= odds) return (string)null;
                    var r = rng.Next();
                    // Nervous honest people hesitate and fidget; only liars look away or over-explain.
                    if (!lie) return r < 0.6 ? "hesitate" : "fidget";
                    return r < 0.4 ? "hesitate" : r < 0.7 ? "eyes" : r < 0.9 ? "fidget" : "overshare";
                }
            );
            var pause = lie
                ? LIE_THINKS_S[0] + (LIE_THINKS_S[1] - LIE_THINKS_S[0]) * DialogueBeats.Chance(world, 62)
                : 0;
            if (!Js.Truthy(kind))
            {
                DriverActions.DriverSay(world, answer, true, new DriverSayReply { lying = lie, pause = pause });
                return;
            }
            // The tell shows while the question is asked and through the start of the answer.
            d.tell = new PersonalityStateSeatTell { kind = kind, until = DialogueFloor.TalkDoneAt(world) + TELL_S };
            world.events.Add(new SimEvent { t = world.t, type = "tell", kind = kind });
            if (kind == "hesitate")
            {
                var um = DialogueStory.WithStoryRng(story, rng => rng.Pick(DialogueStory.COMMON.lines.hesitate));
                // The hesitation is a longer silence after the question, then the "um".
                DriverActions.DriverSay(
                    world,
                    $"{um} {answer}",
                    true,
                    new DriverSayReply { lying = lie, pause = Math.Max(HESITATE_S, pause) }
                );
            }
            else if (kind == "overshare")
            {
                var extra = DialogueStory.WithStoryRng(story, rng => rng.Pick(DialogueStory.COMMON.lines.overshare));
                DriverActions.DriverSay(
                    world,
                    $"{answer} {extra}",
                    true,
                    new DriverSayReply { lying = lie, pause = pause }
                );
            }
            else DriverActions.DriverSay(world, answer, true, new DriverSayReply { lying = lie, pause = pause });
        }

        /// <summary>Whether a source would show anything about this fact.</summary>
        internal static bool HasEvidence(World world, StoryFact f, string src)
        {
            var def = world.incident.story?.facts.Find(x => x.id == f.id);
            var text = def?.evidence?[src];
            return Js.Truthy(text) && SharedDialogue.FillText(text, world.driver.story.vars).Trim() != "";
        }

        /// <summary>
        /// Evidence turns up: the ID handed over, the plate return, the pat-down, or what the officer
        /// smells and sees up close. Each fact it speaks to gets a note.
        /// </summary>
        public static void GainEvidence(World world, string src)
        {
            var story = world.driver.story;
            var defs = world.incident.story?.facts ?? new List<FactDef>();
            if (story == null) return;
            foreach (var f in story.facts.Each())
            {
                if (f.ev.Exists(e => e.src == src)) continue;
                var raw = defs.Find(x => x.id == f.id)?.evidence?[src];
                var text = Js.Truthy(raw) ? DialogueStory.StoryText(story, raw, f) : "";
                if (!Js.Truthy(text.Trim())) continue;
                f.ev.Add(new StoryFactEv { src = src, text = text });
                world.events.Add(new SimEvent { t = world.t, type = "note", fact = f.id, src = src, text = text });
            }
        }

        /// <summary>Facts the officer can call out right now.</summary>
        public static List<StoryFact> CallOuts(World world) =>
            world.driver.story?.facts.FindAll(DialogueStory.Contradicted) ?? new List<StoryFact>();

        /// <summary>The officer confronts the suspect with the evidence against one thing they said.</summary>
        public static void CallOut(World world, string factId)
        {
            var d = world.driver;
            var story = d.story;
            var f = story?.facts.Find(x => x.id == factId);
            if (story == null
                || f == null
                || !DialogueStory.Contradicted(f)
                || !TALKABLE.Contains(d.state)
                || Js.Truthy(d.slump))
                return;
            if (!Ready(world)) return;
            var def = world.incident.story?.facts.Find(x => x.id == f.id);
            var text = DialogueStory.StoryText(story, def?.callout ?? "That's not what this says. It says {truth}.", f);
            DialogueFloor.Say(world, new Line { type = "ask", id = $"callout:{f.id}", text = text });
            Caught(world, f, false);
        }

        /// <summary>"Are you lying to me?": a rattled liar may own up; an honest person takes offence.</summary>
        public static void Accuse(World world)
        {
            var d = world.driver;
            var story = d.story;
            if (story == null || !TALKABLE.Contains(d.state) || Js.Truthy(d.slump) || !Ready(world)) return;
            DialogueFloor.Say(world, new Line { type = "ask", id = "accuse", text = DialogueStory.COMMON.accuse.text });
            var lie = story.facts.Find(f => f.said && f.lying && !f.caught);
            if (lie == null)
            {
                DriverMood.Bump(world, "anger", 15);
                world.events.Add(new SimEvent { t = world.t, type = "accused", honest = true });
                DriverActions.DriverSay(
                    world,
                    DialogueStory.WithStoryRng(story, rng => rng.Pick(DialogueStory.COMMON.lines.accuseHonest)),
                    true
                );
                return;
            }
            world.events.Add(new SimEvent { t = world.t, type = "accused", honest = false });
            var rattled = d.tell != null && world.t < d.tell.until + 4 ? 0.25 : 0;
            var owns = DialogueStory.WithStoryRng(story, rng => rng.Next() < 0.3 + rattled + d.mood.fear / 200);
            if (owns) Caught(world, lie, true);
            else
            {
                DriverMood.Bump(world, "anger", 5);
                d.tell = new PersonalityStateSeatTell { kind = "eyes", until = world.t + TELL_S };
                DriverActions.DriverSay(
                    world,
                    DialogueStory.WithStoryRng(story, rng => rng.Pick(DialogueStory.COMMON.lines.accuseDenies)),
                    true
                );
            }
        }

        /// <summary>One question, call-out or accusation at a time, like any order.</summary>
        public static bool Ready(World world)
        {
            var m = world.mission;
            if (world.t < m.cmdReadyAt || !world.officer.alive || !DialogueFloor.OfficerMayTalk(world)) return false;
            m.cmdReadyAt = world.t + 1.1;
            m.cmdTotal += 1;
            world.driver.lastCmd = world.t;
            return true;
        }

        /// <summary>
        /// A lie found out. Who they are decides what happens: the compliant one owns up, the runner may
        /// bolt, the fighter gets angry (and closer to doing something stupid). `pressed` = owned up to "are
        /// you lying?" rather than evidence.
        /// </summary>
        internal static void Caught(World world, StoryFact f, bool pressed)
        {
            var d = world.driver;
            var story = d.story;
            f.caught = true;
            var def = world.incident.story?.facts.Find(x => x.id == f.id);
            var loose = d.state == "standing" || d.state == "hands_up" || d.state == "holding";
            var roll = DialogueStory.WithStoryRng(story, rng => rng.Next());
            if (d.intent == "flee" && loose && !d.fledOnce && roll < 0.55)
            {
                d.fledOnce = true;
                DriverActions.DropPhone(world);
                DriverActions.SetState(world, "flee");
                world.events.Add(new SimEvent { t = world.t, type = "flee" });
                world.events.Add(
                    new SimEvent { t = world.t, type = "caught", fact = f.id, label = f.label, how = "run" }
                );
                DriverActions.DriverSay(
                    world,
                    DialogueStory.WithStoryRng(story, rng => rng.Pick(DialogueStory.COMMON.lines.caughtRun)),
                    true
                );
                return;
            }
            if (d.intent == "fight" && !pressed && roll < 0.6)
            {
                DriverMood.Bump(world, "anger", 25);
                // Cornered: whatever he was going to do, he does it sooner.
                if (!d.beatDone && d.beatAt > world.t + 3) d.beatAt = world.t + 3;
                world.events.Add(
                    new SimEvent { t = world.t, type = "caught", fact = f.id, label = f.label, how = "angry" }
                );
                DriverActions.DriverSay(
                    world,
                    DialogueStory.WithStoryRng(story, rng => rng.Pick(DialogueStory.COMMON.lines.caughtAngry)),
                    true
                );
                return;
            }
            var lines = def?.confess ?? new List<string> { "Fine. It's {truth}. Happy?" };
            var prefix = pressed
                ? DialogueStory.WithStoryRng(story, rng => rng.Pick(DialogueStory.COMMON.lines.accuseLiar))
                + " "
                : "";
            DriverActions.DriverSay(
                world,
                prefix
                + DialogueStory.WithStoryRng(story, rng => DialogueStory.StoryText(story, rng.Pick(lines), f)),
                true
            );
            f.claim = f.truth;
            d.compliance = Math.Min(100, d.compliance + 15);
            DriverMood.Bump(world, "anger", -10);
            world.events.Add(
                new SimEvent { t = world.t, type = "caught", fact = f.id, label = f.label, how = "confess" }
            );
        }

        /// <summary>Each tick: a held-back answer comes out, a tell fades, and close up the officer notices things.</summary>
        public static void UpdateDialogue(World world)
        {
            var d = world.driver;
            if (d.story == null) return;
            if (d.pending != null && world.t >= d.pending.at)
            {
                DriverActions.DriverSay(world, d.pending.text, true);
                d.pending = null;
            }
            if (d.tell != null && world.t > d.tell.until) d.tell = null;
            if (SharedMath.Dist2d(world.officer.pos, d.pos) < NEAR_M && d.state != "down") GainEvidence(world, "near");
        }

        /// <summary>Whether this bystander saw something and hasn't been asked yet.</summary>
        public static bool CanAskWitness(World world, Civilian c)
        {
            var lines = world.incident.story?.witnesses?[c.id];
            return lines != null && world.driver.story != null && CiviliansAi.CivActive(c) && !world.driver.askedQ.Contains(
                $"witness:{c.id}"
            );
        }

        /// <summary>"What did you see?" to the bystander in front of the officer: their account goes in the notebook.</summary>
        public static void AskWitness(World world)
        {
            var t = CiviliansTarget.CommandTarget(world);
            var story = world.driver.story;
            if (t.kind != "civilian" || story == null || !CanAskWitness(world, t.civ) || !Ready(world)) return;
            DialogueFloor.Say(
                world,
                new Line { type = "ask", id = "witness", text = DialogueStory.COMMON.witness.text }
            );
            world.driver.askedQ.Add($"witness:{t.civ.id}");
            var lines = world.incident.story.witnesses[t.civ.id];
            CiviliansAi.CivSay(
                world,
                t.civ,
                DialogueStory.WithStoryRng(story, rng => DialogueStory.StoryText(story, rng.Pick(lines))),
                true
            );
            GainEvidence(world, "witness");
        }

        /// <summary>A story line from the player's input: a question id, "accuse", "witness", "callout:&lt;fact&gt;" or "back:&lt;answer&gt;".</summary>
        public static void TalkInput(World world, string id, bool firm = false)
        {
            // Hiding, he is not going to answer.
            if (world.driver.hide?.phase == "down" && id != "witness") return;
            if (id.Starts("check:")) DialogueCheckin.Checkin(world, id.Slice(6));
            else if (id.Starts("chat:")) ChatInput(world, id.Slice(5));
            else if (id == "witness") AskWitness(world);
            else if (id == "accuse") Accuse(world);
            else if (id.Starts("callout:")) CallOut(world, id.Slice(8));
            else if (id.Starts("back:")) DialogueUnasked.AnswerBack(world, Js.Num(id.Slice(5)));
            else AskQuestion(world, id, firm);
        }

        public static readonly List<string> CHAT_KINDS = new List<string> { "insult", "thanks", "sorry", "small" };

        internal static readonly Table<string> CHAT_MOMENT = new Table<string> {
            ["insult"] = "chatInsult",
            ["thanks"] = "chatThanks",
            ["sorry"] = "chatSorry",
            ["small"] = "chatSmall",
        };

        /// <summary>Whether the officer can say a chat line to the person in front of them right now.</summary>
        public static bool CanChat(World world)
        {
            return world.officer.alive && world.officer.down == null && TALKABLE.Contains(world.driver.state);
        }

        /// <summary>
        /// Mic mode talk that is not an order or a question: an insult, thanks, an apology, small talk. The
        /// officer says it, and the person answers in their own words (their type's pool, plus their hook for
        /// small talk), moved a little by how it was said.
        /// </summary>
        internal static void ChatInput(World world, string kind)
        {
            if (!CHAT_KINDS.Contains(kind) || !CanChat(world)) return;
            var k = kind;
            var d = world.driver;
            var m = world.mission;
            if (world.t < m.cmdReadyAt || !DialogueFloor.OfficerMayTalk(world)) return;
            m.cmdReadyAt = world.t + 1.1;
            d.lastCmd = world.t;
            var recall = DialoguePersonal.Callback(world, k);
            var mine = DialogueStory.COMMON.chat.officer[k];
            DialogueFloor.Say(
                world,
                new Line { type = "ask", id = $"chat:{k}", text = mine[(int)Math.Floor(world.rng.Next() * mine.Count)] }
            );
            if (Js.Truthy(d.slump)) return;
            if (k == "insult")
            {
                DriverMood.Aggression(world, "insulted the person");
                DriverMood.Bump(world, "anger", 10);
            }
            else if (k == "thanks")
            {
                DriverMood.Bump(world, "anger", -6);
                DriverMood.Bump(world, "fear", -4);
            }
            else if (k == "sorry")
            {
                DriverMood.Bump(world, "anger", -8);
            }
            var own = DriverPersonality.DefOf(d)?.lines[CHAT_MOMENT[k]] ?? new List<string>();
            var hook = k == "small" ? DriverPersonality.HookOf(d)?.small ?? new List<string>() : new List<string>();
            var pool = new List<string>(own) { Js.Spread(hook) }.FindAll(l => Hours.Fits(world.time, l));
            var text = pool.Count != 0 ? DriverPersonality.PickFresh(d, pool) : null;
            var fallback = Hours.Fitting(world.time, DialogueStory.COMMON.chat.reply[k][d.temper.kind]);
            var regular = text ?? fallback[(int)Math.Floor(world.rng.Next() * fallback.Count)];
            DriverActions.DriverSay(world, (recall ?? DialoguePersonal.ChatVariant(world, k)) ?? regular, true);
        }
    }
}
