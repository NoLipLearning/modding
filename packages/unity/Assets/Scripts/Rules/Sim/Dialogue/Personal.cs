// From packages/sim/src/dialogue/personal.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DialoguePersonal
    {
        public static readonly Table<List<string>> questions = new Table<List<string>> {
            ["promise"] = new List<string> { "Hear them out", "I'll hear you out." },
            ["resume"] = new List<string> { "Pick up again", "Where were we?" },
        };

        // One stable leaning per NPC, with situational changes. No saved personality or RNG draw.
        public static string Manner(World w)
        {
            var d = w.driver;
            var t = d.brain?.traits;
            if (t == null) return "bold";
            if (d.mood.panic > 58 || d.mood.fear > 65) return "nervous";
            if (d.mood.anger > 68) return "rude";
            var pick = "bold";
            double max = -1;
            foreach (var k in BrainTraits.TRAITS.Each())
            {
                var score = t[k].Value + BrainTraits.HashId(Js.Str(w.seed) + "|" + k) % 101 / 1000;
                if (score > max)
                {
                    pick = k;
                    max = score;
                }
            }
            return pick;
        }

        // Only optional conversation is suspended. Ordinary gameplay orders keep their own priority.
        public static string Distraction(World w, double oi)
        {
            var d = w.driver;
            var o = w.officers.At(oi);
            if (o == null
                || !o.alive
                || o.down != null
                || o.away == true
                || w.mission.ended
                || d.hp <= 0
                || Js.Truthy(d.slump)
                || !new List<string> { "standing", "in_car", "hands_up" }.Contains(d.state)
                || d.gunOut
                || d.knifeOut)
                return "end";
            if (SharedMath.Dist2d(o.pos, d.pos) > 6
                || d.mood.panic >= 85
                || d.brain != null
                && new List<string> { "shot", "taser", "spray" }.Exists(k => BrainMemory.Remembers(d.brain, k, 2, w.t)))
                return "pause";
            return null;
        }

        public static readonly Table<List<string>> repair = new Table<List<string>> {
            ["promise"] = new List<string> {
                "You said you'd hear me out.",
                "I was getting to the point.",
                "I didn't get to finish.",
            },
            ["accuse"] = new List<string> {
                "You just called me a liar.",
                "Can we go back to what I actually said?",
                "You already made up your mind.",
            },
            ["insult"] = new List<string> {
                "That was a cheap shot.",
                "I heard what you called me.",
                "We were doing fine till that last part.",
            },
            ["sorry"] = new List<string> {
                "Okay. I appreciate that.",
                "We're good. Give me a second.",
                "Thanks for saying that.",
            },
        };

        // A short callback only if this officer has just done something the driver heard.
        public static string Callback(World w, string chat)
        {
            var events = w.driver.brain?.memory.events;
            if (events == null || !new List<string> { "sorry", "small", "thanks" }.Contains(chat)) return null;
            for (int i = events.Count - 1; i >= 0; i--)
            {
                var e = events[i];
                if (w.t - e.t > 25) break;
                if (e.who != Js.Str(w.oiTag) || !e.kind.Starts("dialogue:")) continue;
                var kind = e.kind.Slice(9);
                if (!repair.Has(kind)) return null;
                var pool = repair[kind];
                if (chat == "sorry" && kind == "sorry") return null;
                return (chat == "sorry"
                && kind != "promise"
                    ? repair["sorry"]
                    : pool).At(BrainTraits.HashId(Js.Str(w.seed) + "|" + kind + "|" + chat) % 3);
            }
            return null;
        }

        public static readonly Table<Table<List<string>>> smallTalk = new Table<Table<List<string>>> {
            ["bold"] = new Table<List<string>> {
                ["small"] = new List<string> {
                    "I'll be honest. I've had better mornings.",
                    "I've got a question when you're done.",
                    "We can talk. What's on your mind?",
                },
                ["thanks"] = new List<string> {
                    "Anytime. Are we square?",
                    "I said I'd help. I meant it.",
                    "You're welcome. What's next?",
                },
                ["sorry"] = new List<string> {
                    "I appreciate you saying it to my face.",
                    "We're good. Let's finish this.",
                    "I'll take that. Shake on it later.",
                },
                ["insult"] = new List<string> {
                    "Say that again without the audience.",
                    "You can talk to me straight.",
                    "You got a point in there somewhere?",
                },
            },
            ["rude"] = new Table<List<string>> {
                ["small"] = new List<string> {
                    "Oh, good. The social part.",
                    "Is the weather on the test?",
                    "I was enjoying the quiet.",
                },
                ["thanks"] = new List<string> {
                    "Print it on a little certificate.",
                    "Try leading with that next time.",
                    "Do I get a sticker?",
                },
                ["sorry"] = new List<string> {
                    "Wow. Did that hurt?",
                    "That's a start, I guess.",
                    "Hang on, I want to remember this.",
                },
                ["insult"] = new List<string> {
                    "You practice that in the mirror?",
                    "Little early for the comedy routine.",
                    "Wow. Your mother must be proud.",
                },
            },
            ["nervous"] = new Table<List<string>> {
                ["small"] = new List<string> {
                    "Sorry, was I supposed to say something?",
                    "Can you tell I'm doing the knee thing?",
                    "I'm trying to remember how to stand normally.",
                },
                ["thanks"] = new List<string> {
                    "Oh, good. I thought I messed up.",
                    "I did that right, then?",
                    "Sorry. I mean, you're welcome.",
                },
                ["sorry"] = new List<string> {
                    "I thought it was something I said.",
                    "It's okay. I can breathe now.",
                    "Thanks. My stomach just unclenched.",
                },
                ["insult"] = new List<string> {
                    "I was already having a hard time.",
                    "Sorry. I don't know what to say to that.",
                    "Could we skip that part, please?",
                },
            },
            ["chatty"] = new Table<List<string>> {
                ["small"] = new List<string> {
                    "Did you grow up around here too?",
                    "Do you ever get recognized off duty?",
                    "Has anybody ever pulled you over?",
                },
                ["thanks"] = new List<string> {
                    "You're welcome. My kid says I help too much.",
                    "Tell my sister. She'll want proof.",
                    "I like being useful. Runs in the family.",
                },
                ["sorry"] = new List<string> {
                    "My dad never said that once. Thanks.",
                    "I can go on a bit myself.",
                    "Thanks. I was still working out what to say.",
                },
                ["insult"] = new List<string> {
                    "That's exactly how my last job interview ended.",
                    "My brother used to say that. Past tense.",
                    "I have a whole answer. You won't like it.",
                },
            },
            ["dumb"] = new Table<List<string>> {
                ["small"] = new List<string> {
                    "Is this still part of the questions?",
                    "Wait, did I miss my turn?",
                    "Am I supposed to ask you one back?",
                },
                ["thanks"] = new List<string> {
                    "For which part?",
                    "Should I keep doing it?",
                    "Does that mean I got it right?",
                },
                ["sorry"] = new List<string> {
                    "Wait, which thing was the mistake?",
                    "Oh. I thought I was in trouble.",
                    "Do I say sorry back?",
                },
                ["insult"] = new List<string> {
                    "Was that aimed at me?",
                    "I don't think that's a compliment.",
                    "Hang on, I just got it.",
                },
            },
            ["weird"] = new Table<List<string>> {
                ["small"] = new List<string> {
                    "Do the dogs get employee pictures?",
                    "Do you name the cars or just number them?",
                    "Can I ask how you wash that vest?",
                },
                ["thanks"] = new List<string> {
                    "I'm putting this on my résumé.",
                    "My good deed. Back to being difficult.",
                    "Somewhere, my guidance counselor just smiled.",
                },
                ["sorry"] = new List<string> {
                    "Apology accepted. No paperwork necessary.",
                    "Let's blame the moon and move on.",
                    "I'm going to pretend we just met.",
                },
                ["insult"] = new List<string> {
                    "There goes our matching tattoo idea.",
                    "That's coming out of your birthday card.",
                    "We're definitely taking separate vacation photos.",
                },
            },
        };

        public static string ChatVariant(World w, string k)
        {
            var b = w.driver.brain;
            if (b == null || w.incident.id.Starts("case-")) return null;
            var style = Manner(w);
            // Leave room for the incident and personality's own authored lines.
            if (b.traits[style].Value < 0.6 || BrainTraits.HashId(Js.Str(w.seed) + "|" + k) % 3 == 0) return null;
            var pool = smallTalk[style][k];
            var used = w.events.Slice(-64).FindAll(
                e => e.type == "speak"
                && Js.Same(e.who, "driver")
                && (e.si ?? 0) == w.si
            );
            var offset = BrainTraits.HashId(k + "|" + Js.Str(w.seed)) % pool.Count;
            return new List<string>(pool.Slice(offset)) {
                Js.Spread(pool.Slice(0, offset)),
            }.Find(line => !used.Exists(e => e.text != null && e.text == line));
        }
    }
}
