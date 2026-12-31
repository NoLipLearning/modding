// From packages/sim/src/dialogue/expressions.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ExpressionBeat
    {
        public string name;
        public double from;
        public double until;
        public double? release;
        public double? level;
        public string finish;
        public bool? challenged;
        /// <summary>Asked for by the script: shows whatever else is going on, on the ground too.</summary>
        public bool? held;
        /// <summary>The whole body answers with it (takes.ts).</summary>
        public string take;
    }

    public sealed partial class ExpressionCue
    {
        public string name;
        public double from;
        public double until;
        public double? release;
        public double? level;
        public string finish;
        public bool? challenged;
        /// <summary>Asked for by the script: shows whatever else is going on, on the ground too.</summary>
        public bool? held;
        /// <summary>The whole body answers with it (takes.ts).</summary>
        public string take;
        public IExpressionBeat previous;
    }

    public static class DialogueExpressions
    {
        internal static readonly Table<List<object>> JsonCheckins = Content.Load<Table<List<object>>>("dialogue/checkins.json");
        internal static readonly List<object> JsonContinuations = Content.Load<List<object>>("dialogue/continuations.json");
        internal static readonly Table<Table<string>> JsonQuickReplies = Content.Load<Table<Table<string>>>("dialogue/quickReplies.json");

        public static readonly List<string> expressionNames = SharedStage.FACES;

        internal static readonly List<string> turns = new List<string> {
            "open",
            "detail",
            "listen",
            "close",
            "help",
            "heard",
        };

        internal static readonly Table<List<string>> byTopic = new Table<List<string>> {
            ["The envelope"] = new List<string> {
                "sideeye",
                "sheepish",
                "sheepish",
                "pleading",
                "pleading",
                "sheepish",
            },
            ["The recording"] = new List<string> {
                "confused",
                "sheepish",
                "sheepish",
                "sheepish",
                "relieved",
                "amused",
            },
            ["The photograph"] = new List<string> {
                "disbelief",
                "smug",
                "sheepish",
                "deadpan",
                "sheepish",
                "pleading",
            },
            ["The number"] = new List<string> { "smug", "sheepish", "sheepish", "deadpan", "sheepish", "pleading" },
            ["The tabs"] = new List<string> { "sideeye", "deadpan", "deadpan", "sheepish", "pleading", "amused" },
            ["The receipt"] = new List<string> { "deadpan", "pleading", "deadpan", "deadpan", "sideeye", "relieved" },
            ["The passenger"] = new List<string> {
                "confused",
                "sheepish",
                "alarmed",
                "sheepish",
                "pleading",
                "amused",
            },
            ["The cricket"] = new List<string> { "confused", "confused", "sideeye", "sideeye", "pleading", "relieved" },
            ["The viewers"] = new List<string> { "smug", "sheepish", "sheepish", "amused", "pleading", "alarmed" },
            ["The apology"] = new List<string> { "sheepish", "sheepish", "amused", "sheepish", "sideeye", "smug" },
            ["The clock"] = new List<string> { "alarmed", "confused", "sheepish", "exhausted", "pleading", "amused" },
            ["The missed call"] = new List<string> {
                "alarmed",
                "sideeye",
                "exhausted",
                "relieved",
                "pleading",
                "amused",
            },
            ["The short version"] = new List<string> { "smug", "sheepish", "amused", "deadpan", "sheepish", "amused" },
            ["The notes"] = new List<string> { "smug", "sheepish", "sheepish", "sheepish", "pleading", "relieved" },
            ["The group chat"] = new List<string> { "alarmed", "sideeye", "amused", "deadpan", "pleading", "alarmed" },
            ["The difference"] = new List<string> {
                "sideeye",
                "sheepish",
                "sheepish",
                "exhausted",
                "relieved",
                "relieved",
            },
            ["The voice"] = new List<string> { "sheepish", "sheepish", "amused", "sheepish", "pleading", "amused" },
            ["The light"] = new List<string> { "smug", "amused", "amused", "sheepish", "confused", "smug" },
            ["The empty chair"] = new List<string> {
                "sideeye",
                "exhausted",
                "exhausted",
                "deadpan",
                "pleading",
                "relieved",
            },
            ["The blue sedan"] = new List<string> {
                "confused",
                "amused",
                "sheepish",
                "sheepish",
                "pleading",
                "relieved",
            },
            ["The painted sign"] = new List<string> {
                "smug",
                "deadpan",
                "disgusted",
                "deadpan",
                "sideeye",
                "sheepish",
            },
            ["The coffee"] = new List<string> { "sideeye", "sideeye", "exhausted", "deadpan", "pleading", "relieved" },
            ["Room two"] = new List<string> { "exhausted", "pleading", "exhausted", "sideeye", "pleading", "sideeye" },
            ["The little ramp"] = new List<string> { "smug", "relieved", "alarmed", "deadpan", "pleading", "relieved" },
            ["The faded bird"] = new List<string> {
                "sideeye",
                "relieved",
                "relieved",
                "sideeye",
                "pleading",
                "amused",
            },
            ["The comment"] = new List<string> {
                "alarmed",
                "sheepish",
                "sheepish",
                "exhausted",
                "relieved",
                "sheepish",
            },
            ["The empty booth"] = new List<string> {
                "confused",
                "exhausted",
                "exhausted",
                "sheepish",
                "pleading",
                "exhausted",
            },
            ["The paper bag"] = new List<string> {
                "deadpan",
                "sheepish",
                "amused",
                "deadpan",
                "pleading",
                "exhausted",
            },
            ["The birthday card"] = new List<string> {
                "sheepish",
                "sheepish",
                "exhausted",
                "sheepish",
                "pleading",
                "exhausted",
            },
            ["The first receipt"] = new List<string> {
                "smug",
                "relieved",
                "exhausted",
                "deadpan",
                "pleading",
                "sideeye",
            },
            ["The folder"] = new List<string> { "sideeye", "sideeye", "exhausted", "exhausted", "deadpan", "smug" },
            ["The quiet minute"] = new List<string> {
                "deadpan",
                "amused",
                "amused",
                "deadpan",
                "pleading",
                "relieved",
            },
            ["Nine holes"] = new List<string> { "smug", "amused", "relieved", "deadpan", "sheepish", "amused" },
            ["Team sponsor"] = new List<string> { "smug", "deadpan", "smug", "deadpan", "smug", "relieved" },
            ["On the record"] = new List<string> { "sideeye", "amused", "sheepish", "deadpan", "pleading", "sheepish" },
            ["Tab four"] = new List<string> { "smug", "sheepish", "sideeye", "sideeye", "pleading", "exhausted" },
            ["Wavy chips"] = new List<string> { "amused", "deadpan", "relieved", "smug", "amused", "relieved" },
            ["The nap"] = new List<string> {
                "confused",
                "exhausted",
                "exhausted",
                "relieved",
                "sheepish",
                "exhausted",
            },
            ["The comments"] = new List<string> { "smug", "amused", "sheepish", "sideeye", "pleading", "sheepish" },
            ["The plug"] = new List<string> { "amused", "amused", "sheepish", "sheepish", "amused", "relieved" },
            ["The meeting"] = new List<string> {
                "alarmed",
                "alarmed",
                "sheepish",
                "sheepish",
                "pleading",
                "exhausted",
            },
            ["Your boss"] = new List<string> { "exhausted", "sheepish", "amused", "sheepish", "pleading", "exhausted" },
            ["Eleven options"] = new List<string> { "smug", "deadpan", "sheepish", "deadpan", "confused", "amused" },
            ["The coupon"] = new List<string> { "sheepish", "deadpan", "amused", "sheepish", "sideeye", "sheepish" },
            ["The thing"] = new List<string> { "deadpan", "sheepish", "exhausted", "deadpan", "pleading", "exhausted" },
            ["The phone"] = new List<string> { "confused", "sheepish", "relieved", "relieved", "pleading", "relieved" },
            ["School play"] = new List<string> { "smug", "amused", "sheepish", "sheepish", "pleading", "relieved" },
            ["Casting"] = new List<string> { "smug", "amused", "sheepish", "deadpan", "pleading", "sheepish" },
        };

        internal static readonly JsMap<string, string> performances = new JsMap<string, string>(new Table<string> {
            ["For a sandwich?! Are you serious?"] = "disbelief",
            ["Sorry, I talk too much."] = "sheepish",
            ["Put it on the internet. I'm famous here."] = "smug",
            ["Oh no. Oh no, there's more of you coming?"] = "alarmed",
            ["Other people's mail. And a chicken."] = "deadpan",
            ["That is not funny. That was a little funny."] = "amused",
            ["Mine. Basically mine. Obviously."] = "sideeye",
            ["Please just tell me what to do."] = "pleading",
            ["Yeah. Here. It smells of bait. Everything does."] = "disgusted",
            ["Huh? Wha... what's going on?"] = "confused",
            ["I'm just tired, man."] = "exhausted",
            ["Thank you. Thank you for coming."] = "relieved",
            ["Over a late checkout?! Seriously?!"] = "disbelief",
            ["Excuse me?!"] = "disbelief",
            ["You calling me a liar? Huh?"] = "disbelief",
            ["Here. Sorry, it's sweaty. Singing is cardio."] = "sheepish",
            ["I was showing it to him. A joke. A really dumb joke."] = "sheepish",
            ["I was showing it to her. A joke. A really dumb joke."] = "sheepish",
            ["I'm a very honest person, officer. Like, famously."] = "smug",
            ["Enjoy yourself? Find anything? Didn't think so."] = "smug",
            ["Say hi to my followers. All forty."] = "smug",
            ["Hey! Hey, whoa! I'm just sitting here!"] = "alarmed",
            ["Oh no."] = "alarmed",
            ["That's not a prop, is it? That's not a prop."] = "alarmed",
            ["A baguette. From Tuesday."] = "deadpan",
            ["Unbelievable."] = "deadpan",
            ["I don't consent to the receipt being searched."] = "deadpan",
            ["Not until you say please. In writing."] = "deadpan",
            ["How many cops does it take? That's a joke. I forget the end."] = "amused",
            ["That's not funny. I'm laughing because I'm late."] = "amused",
            ["Good cop, bad cop. Which one's got the snacks?"] = "amused",
            ["I'm fine. Really."] = "sideeye",
            ["I'm fine to drive. Really."] = "sideeye",
            ["Nobody touches the aux cord. House rules."] = "sideeye",
            ["You're not searching my flip-flops."] = "sideeye",
            ["Give me a second. Please."] = "pleading",
            ["Just leave me alone. Please."] = "pleading",
            ["Don't film me. Please."] = "pleading",
            ["Don't rush me, please."] = "pleading",
            ["Nothing. Smell my breath. Actually, don't."] = "disgusted",
            ["A couple beers. Smell my breath. Actually, don't."] = "disgusted",
            ["Stay back! You smell like a land person!"] = "disgusted",
            ["Huh?"] = "confused",
            ["She's worried? ...She really said that?"] = "confused",
            ["This is a misunderstanding with my feet."] = "confused",
            ["I'm so tired."] = "exhausted",
            ["I'm not drunk. I'm just tired."] = "exhausted",
            ["I'm not upset. I'm just tired."] = "exhausted",
            ["Fine. I'm tired anyway."] = "exhausted",
            ["Again? Okay. Same as last time. Whatever I said."] = "exhausted",
            ["Alright. Thank you. It's been a long three days."] = "relieved",
            ["Alright. Thank you. My mum said I had to bring it back."] = "relieved",
            ["Fine. Thank you. Can you watch me cross? Just in case."] = "relieved",
            ["Okay. Okay. Thank you. I'm going to cry a little, ignore it."] = "relieved",
        }.Entries());

        public static string ExpressionFor(string text) => performances.Get(text);

        static DialogueExpressions()
        {
            foreach (var topic in new List<Table<string>>(JsonCheckins.Values().Flat().ConvertAll(x1 => Js.TableOf<string>(
                x1
            ))) { Js.Spread(JsonContinuations.ConvertAll(x2 => Js.TableOf<string>(x2))) })
            {
                var row = byTopic[topic["label"]];
                if (row != null) turns.ForAll((turn, i) => performances.Set(topic[turn], row[(int)i]));
            }
            // The short reply and its extended version carry the same performance.
            foreach (var (label, lines) in JsonQuickReplies.Entries())
            {
                var row = byTopic[label];
                if (row == null) continue;
                foreach (var field in new List<string> { "open", "detail", "help", "heard" })
                {
                    var text = lines[field];
                    if (Js.Truthy(text)) performances.Set(text, row[turns.IndexOf(field)]);
                }
            }
            // Exact performances for existing recorded lines. These also apply to the compact script.
            foreach (var (line, name) in new Table<string> {
                ["Okay! Don't shoot! Don't shoot!"] = "terrified",
                ["Okay! Okay! My hands are up!"] = "panicked",
                ["I'm alright. Just a bit shaky."] = "trembling",
                ["Alright, I ain't moving!"] = "frozen",
                ["I'm not playing!"] = "furious",
                ["I told you, I'm busy. I'm being angry."] = "irritated",
                ["They let me go. Twelve years. Nobody even said thanks."] = "resentful",
                ["He insulted my fantasy football team. Publicly."] = "offended",
                ["I, uh... left it at home."] = "guilty",
                ["It's mine. Basically mine."] = "evasive",
                ["Nothing at all."] = "innocent",
                ["I'm fine. I'm fine, officer."] = "forcedSmile",
                ["Cute act. One barks, one begs. Paid Leave PD's finest."] = "sarcastic",
                ["That's not funny. I'm laughing because I'm late."] = "laughing",
                ["I'm live. All forty-one of my followers can see this."] = "goofy",
                ["I said. I already said. Should I say it again?"] = "eyeRoll",
                ["Okay. Okay. Thank you. I'm going to cry a little, ignore it."] = "tearful",
                ["Fine. it's my birthday. Nobody else remembered."] = "devastated",
                ["I thought the lights meant I'd won the car."] = "disappointed",
                ["We were just yelling. Loud. That's it. I'm not proud."] = "ashamed",
                ["I forgot what we were... hi."] = "flirty",
                ["Oh. She can hear it in her teeth? That's actually impressive."] = "impressed",
                ["We use our indoor voices on the lawn too, dear."] = "judgmental",
                ["It's a terrible photo. Don't judge me."] = "embarrassed",
                ["My dog ate it. I know how that sounds. He's a big dog."] = "innocent",
                ["It's in my other pants. These are my driving pants."] = "innocent",
                ["Mine. I'm buying it. Spiritually. Obviously."] = "goofy",
                ["It's mine. I'm buying it. Spiritually."] = "goofy",
                ["Mine. Basically mine. Why?"] = "evasive",
                ["Did I say something wrong?"] = "trembling",
                ["Alright. It's borrowed. I'm giving it back."] = "evasive",
                ["Okay. Okay. I'm gonna keep my hands right here."] = "dreading",
                ["Huh. You looked taller in the video."] = "judgmental",
                ["My cousin sent it to me. I watched it like nine times."] = "starstruck",
                ["Huh. Looked like you."] = "suspicious",
                ["There's a video, man."] = "deadpan",
                ["Okay. That's what I'd say, too."] = "sideeye",
                ["He didn't look fine."] = "skeptical",
                ["Okay. I'm just asking."] = "innocent",
                ["Is he? Okay. Good."] = "relieved",
                ["I'm a very honest person, officer. Like, famously."] = "innocent",
                ["My hands are sweating. That's not guilt. That's just me. I sweat at weddings."] = "embarrassed",
                ["Don't yell at me, I didn't do nothing!"] = "panicked",
                ["Don't yell! You'll scare the dough!"] = "offended",
                ["Alright. I'll find my pants."] = "embarrassed",
                ["I'm fine. I'm just... horizontal."] = "sarcastic",
                ["Are we doing a staring thing? I'm great at this."] = "frozen",
            }.Entries())
                performances.Set(line, name);
        }
    }
}
