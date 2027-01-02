// From packages/shared/src/dialogue.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FactDef
    {
        public string id;
        /// <summary>Shown in the notebook ("Name", "Coming from").</summary>
        public string label;
        /// <summary>The real value; one is picked if there are several.</summary>
        public object truth;
        /// <summary>What they claim instead when they lie. Left out: this fact is never lied about.</summary>
        public List<string> lie;
        /// <summary>Chance of lying by intent (default: never).</summary>
        public IncidentRolesExtrasIntents lieOdds;
        /// <summary>What each source shows: the truth, worded for the notebook.</summary>
        public Table<string> evidence;
        /// <summary>The officer calling out the lie once the evidence contradicts it.</summary>
        public string callout;
        /// <summary>A caught liar owning up.</summary>
        public List<string> confess;
    }

    public sealed partial class QuestionDef
    {
        public string id;
        /// <summary>Short label for the quick list and wheel.</summary>
        public string label;
        /// <summary>What the officer says.</summary>
        public string text;
        public List<string> truth;
        /// <summary>The fact it asks about. Without one it is small talk: `truth` lines are the only answers.</summary>
        public string fact;
        public List<string> lie;
        /// <summary>Questions this one leads on to (offered next, marked NEW).</summary>
        public List<string> opens;
        /// <summary>Only offered once these have been asked.</summary>
        public List<string> needs;
        /// <summary>Asking it hands the officer this evidence (e.g. the license question gives the ID).</summary>
        public string gives;
    }

    public sealed partial class StoryDef
    {
        public List<FactDef> facts;
        public List<QuestionDef> questions;
        public Table<List<string>> vars;
        /// <summary>Vars that go with who the driver turns out to be, by personality id (what he was stopped for).</summary>
        public Table<Table<List<string>>> byType;
        /// <summary>Evidence the officer has from the start (the plate return in the dispatch call).</summary>
        public List<string> known;
        /// <summary>Versions of the suspect; one is picked by intent.</summary>
        public List<StoryDefCast> cast;
        /// <summary>
        /// Shared questions (content/dialogue/common.json) this call offers, in order. Left out: every
        /// shared question whose fact the story has, plus the ones about no fact.
        /// </summary>
        public List<string> common;
        /// <summary>
        /// Bystanders who saw something, by civilian id: what each says when asked "What did you see?".
        /// Asking one turns up every fact's `witness` evidence.
        /// </summary>
        public Table<List<string>> witnesses;
    }

    public sealed partial class CommonDialogue
    {
        public List<QuestionDef> questions;
        /// <summary>Generic lines for every story: how tells sound, pressure, being accused.</summary>
        public CommonDialogueLines lines;
        /// <summary>
        /// Tiny reactions that do not take the floor: what each mood drops in while the officer talks,
        /// and what the officer says when a long answer ends and the player has picked nothing.
        /// </summary>
        public CommonDialogueReactions reactions;
        /// <summary>
        /// Mic mode talk that is not an order or a question: what the officer says (a few ways) and how
        /// each mood answers. A personality can answer in its own words first (chat moments).
        /// </summary>
        public CommonDialogueChat chat;
        /// <summary>Cut off by the officer's question mid-answer: how each mood takes it (a word under his line).</summary>
        public CommonDialogueChatReplyInsult interruptions;
        /// <summary>A flustered person picking their answer back up after being cut off.</summary>
        public List<string> lostPlace;
        /// <summary>What the two moods that do it say when they cut into a long line of the officer's.</summary>
        public CommonDialogueButtIn buttIn;
        /// <summary>
        /// Saying nothing is a move: what someone says after about six seconds of the officer just
        /// looking at them. A liar fills the silence; otherwise it goes by mood.
        /// </summary>
        public CommonDialogueSilence silence;
        /// <summary>After about twenty seconds with nothing said to them: the person asks what happens now.</summary>
        public CommonDialogueChatReplyInsult prompts;
        /// <summary>The same from somebody in handcuffs, and the first thing they say as the cuffs go on.</summary>
        public CommonDialogueChatReplyInsult cuffed;
        public CommonDialogueChatReplyInsult cuffing;
        /// <summary>Said when the player takes his time over a choice in a scene.</summary>
        public CommonDialogueChatReplyInsult waiting;
        /// <summary>
        /// Remarks on what the officer does (step 6): a weapon out on someone doing as they are told,
        /// backup being called, a search that found nothing. By mood.
        /// </summary>
        public CommonDialogueComments comments;
        /// <summary>Two officers asked at once (step 8): said before answering the second.</summary>
        public CommonDialogueChatReplyInsult oneAtATime;
        /// <summary>Asked something they have already answered (step 7): what each mood says to that.</summary>
        public CommonDialogueChatReplyInsult alreadyAsked;
        /// <summary>The officer's generic "are you lying to me" line.</summary>
        public CommonDialogueAccuse accuse;
        /// <summary>The officer asking a bystander what they saw.</summary>
        public CommonDialogueAccuse witness;
    }

    public static class SharedDialogue
    {
        /// <summary>
        /// Conversations as data (see docs/dialogue.md): a suspect's story, rolled when the call starts, and
        /// the questions that ask about it. Text can use {var} for any story var, and in answers {claim}
        /// (what the suspect says the fact is) and {truth} (what it really is).
        /// </summary>
        /// <summary>Where the truth about a fact can turn up.</summary>
        public static readonly List<string> EVIDENCE_SOURCES = new List<string> {
            "license",
            "plate",
            "search",
            "near",
            "witness",
            "dispatch",
            "tests",
        };

        /// <summary>How an officer would put each source in the notebook.</summary>
        public static readonly Table<string> EVIDENCE_LABEL = new Table<string> {
            ["license"] = "ID",
            ["plate"] = "Plate",
            ["search"] = "Pat-down",
            ["near"] = "Up close",
            ["witness"] = "Witness",
            ["dispatch"] = "Dispatch",
            ["tests"] = "Sobriety test",
        };

        /// <summary>Fills {name} placeholders from `vars`; unknown names are left as they are.</summary>
        public static string FillText(string text, Table<string> vars, bool piece = false) => FillText(text, k => vars[k], piece);

        public static string FillText(string text, System.Func<string, string> vars, bool piece = false)
        {
            if (text.IndexOf('{') < 0) return text;
            // A value that opens a sentence gets its capital letter ("Honestly? Nothing.").
            // One that ends its own sentence takes the line's full stop with it ("Small ones." not "Small ones..").
            return text.Replace1(
                Js.Re(@"\{(\w+)\}([.,!?]?)", "g"),
                (_, k, after, at) =>
                {
                    var known = vars(k);
                    if (known == null) return $"{{{k}}}{after}";
                    var v = Js.Re(@"[.!?]$", "").IsMatch(known)
                    && Js.Truthy(after)
                        ? (after == "," ? known.Slice(0, -1) + "," : known)
                        : known
                        + after;
                    return at == 0
                    && !piece
                    || Js.Re(@"[.!?]\s+$", "").IsMatch(text.Slice(0, at))
                        ? v.CharOr(0).ToUpperInvariant()
                        + v.Slice(1)
                        : v;
                }
            );
        }

        /// <summary>Loose comparison for a claim against evidence ("Marcus Hale" vs "marcus hale.").</summary>
        public static bool SameAnswer(string a, string b) =>
            a.ToLowerInvariant().Replace1(Js.Re(@"[^a-z0-9]", "g"), "") == b.ToLowerInvariant().Replace1(
                Js.Re(@"[^a-z0-9]", "g"),
                ""
            );
    }
}
