// From packages/shared/src/personality.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class QuestionBack
    {
        public string ask;
        public List<QuestionBackAnswers> answers;
    }

    public sealed partial class PersonalityDef
    {
        public string id;
        /// <summary>Shown in the review.</summary>
        public string name;
        /// <summary>The note the officer jots in the notebook once they have met him.</summary>
        public string vibe;
        /// <summary>How likely he is; every part multiplies (default 1).</summary>
        public PersonalityDefWeight weight;
        /// <summary>Added to the mood the intent starts with.</summary>
        public PersonalityDefMood mood;
        /// <summary>Multiplies every fact's lie odds.</summary>
        public double lieOdds;
        /// <summary>Tells he shows whether or not he is hiding anything (an honest nervous man still shows them).</summary>
        public List<string> seatTells;
        /// <summary>Refuses the license this many times before handing it over (explaining the stop ends it sooner).</summary>
        public double refuseLicense;
        /// <summary>Folds when dispatch's answer comes back.</summary>
        public bool foldsOnRecord;
        public Table<List<string>> lines;
        /// <summary>Seconds between seated tells, as [min, max] (default [5, 11]).</summary>
        public List<double> tellEvery;
        /// <summary>Things he brings up on his own when the talk goes quiet (dialogue step 6).</summary>
        public List<string> unasked;
        /// <summary>Questions he asks the officer, each with the quick answers the player can pick from.</summary>
        public List<QuestionBack> questionsBack;
    }

    public sealed partial class HookDef
    {
        public string id;
        public string name;
        /// <summary>What they say when the officer makes small talk.</summary>
        public List<string> small;
        /// <summary>Things they bring up on their own when the talk goes quiet.</summary>
        public List<string> unasked;
    }

    public static class SharedPersonality
    {
        /// <summary>
        /// Driver personalities (docs/traffic-stop.md): who the driver is as a person, apart from what he is
        /// hiding. Rolled once per run, each one nudges the mood, how often he lies, how he talks at the key
        /// moments of a stop and which tells he shows while seated.
        /// </summary>
        /// <summary>Things a seated driver does that the officer can see (the cue bar words them).</summary>
        public static readonly List<string> SEAT_TELLS = new List<string> {
            "grip",
            "glance",
            "drift",
            "film",
            "eat",
            "clock",
        };

        /// <summary>What the cue bar says while a seated tell shows.</summary>
        public static readonly Table<string> SEAT_TELL_CUE = new Table<string> {
            ["grip"] = "gripping the wheel",
            ["glance"] = "glancing at the passenger seat",
            ["drift"] = "hand drifting out of sight",
            ["film"] = "filming you",
            ["eat"] = "eating",
            ["clock"] = "checking the time",
        };

        /// <summary>The moments a personality can speak for. Anything not listed falls back to the shared lines.</summary>
        public static readonly List<string> PERSONALITY_MOMENTS = new List<string> {
            "greet",
            "whyPrefix",
            "whySuffix",
            "licenseOk",
            "licenseRefuse",
            "licenseRelent",
            "explain",
            "explainAgain",
            "recordBad",
            "recordClean",
            "warn",
            "warnBad",
            "ticket",
            "out",
            "arrest",
            "idle",
            "chatInsult",
            "chatThanks",
            "chatSorry",
            "chatSmall",
        };
    }
}
