// From packages/sim/src/dialogue/unasked.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DialogueUnasked
    {
        /// <summary>
        /// People start things (plans/10-dialogue-flow.md, step 6). When the talk goes quiet, the person
        /// brings something up on their own: a line nobody asked for, or a question for the officer, which
        /// puts two or three quick answers on the player's list for a few seconds. They also remark on what
        /// the officer does: a gun out on someone doing as they are told, backup being called, a search
        /// that found nothing. All of it waits for real quiet, so it never talks over anyone, and no dice
        /// are rolled: the same call always goes the same way.
        /// </summary>
        /// <summary>Seconds an officer has been with them before the first thing they bring up.</summary>
        public const double UNASKED_FIRST = 8;

        /// <summary>Seconds between the things they bring up.</summary>
        public const double UNASKED_EVERY = 22;

        /// <summary>Seconds of quiet at the scene before they start something.</summary>
        public const double UNASKED_QUIET = 4;

        /// <summary>Left to the silence rules first when the officer has just asked something.</summary>
        internal const double AFTER_QUESTION = 12;

        /// <summary>How long their question stays open for an answer.</summary>
        public const double BACK_OPEN_S = 14;

        /// <summary>A weapon out on a compliant person for this long gets a remark.</summary>
        public const double DRAWN_S = 2;

        /// <summary>A remark waits for this much quiet.</summary>
        internal const double COMMENT_QUIET = 0.8;

        internal static readonly List<string> COMPLIANT = new List<string> {
            "in_car",
            "standing",
            "hands_up",
            "kneeling",
        };

        /// <summary>One of what is left, picked from the seed and the moment.</summary>
        internal static double PickLeft(World world, double count, List<double> used, double salt)
        {
            var left = Js.Range<double>(count, (_, i) => i).FindAll(i => !used.Contains(i));
            return left.Count != 0 ? left[(int)Math.Floor(DialogueBeats.Chance(world, salt) * left.Count)] : -1;
        }

        /// <summary>The question the person asked that is still open (null: none).</summary>
        public static QuestionBack OpenBack(World world)
        {
            var b = world.floor.unasked.back;
            return b != null ? (DriverPersonality.DefOf(world.driver)?.questionsBack?.At(b.q)) : null;
        }

        /// <summary>The quick answers on offer right now.</summary>
        public static List<QuestionBackAnswers> BackAnswers(World world) =>
            OpenBack(world)?.answers ?? new List<QuestionBackAnswers>();

        /// <summary>The officer answers the person's question with one of the quick answers.</summary>
        public static void AnswerBack(World world, double a)
        {
            var u = world.floor.unasked;
            var ans = BackAnswers(world).At(a);
            if (u.back == null || ans == null || !DialogueTalk.Ready(world)) return;
            DialogueFloor.Say(
                world,
                new Line { type = "ask", id = $"back:{Js.Str(a)}", text = ans.say },
                new SayOpts { how = "listen" }
            );
            if (Js.Truthy(ans.anger)) DriverMood.Bump(world, "anger", ans.anger.Value);
            if (Js.Truthy(ans.panic)) DriverMood.Bump(world, "panic", ans.panic.Value);
            if (Js.Truthy(ans.fear)) DriverMood.Bump(world, "fear", ans.fear.Value);
            world.events.Add(new SimEvent { t = world.t, type = "answered", q = u.back.q, a = a });
            if (Js.Truthy(ans.reply)) DriverActions.DriverSay(world, ans.reply, true);
            u.back = null;
            u.nextAt = Math.Max(u.nextAt, world.t + UNASKED_EVERY);
        }

        /// <summary>Reads what the officers have done since last tick and lines up the remark it earns.</summary>
        internal static void Notice(World world, double weapon)
        {
            var u = world.floor.unasked;
            var d = world.driver;
            void Want(string kind)
            {
                if (!Js.Truthy(u.due) && !u.comments.Contains(kind)) u.due = kind;
            }
            for (; u.seen < world.events.Count; u.seen++)
            {
                var e = world.events[(int)u.seen];
                if (e.type == "cmd" && e.id == "backup") Want("backup");
                else if (e.type == "search" && !Js.Truthy(e.found)) Want("searchClean");
            }
            // A pistol out on someone who is doing as they are told.
            if (weapon == 1 && COMPLIANT.Contains(d.state) && !d.gunOut)
            {
                if (u.drawnAt < 0) u.drawnAt = world.t;
                else if (world.t - u.drawnAt >= DRAWN_S) Want("drawn");
            }
            else u.drawnAt = -1;
        }

        /// <summary>Once a tick, after the silence rules.</summary>
        public static void UpdateUnasked(World world)
        {
            var f = world.floor;
            var u = f.unasked;
            var d = world.driver;
            var part1 = DialogueSilence.OfficerNear(world);
            var near = part1.near;
            var weapon = part1.weapon;
            Notice(world, near <= DialogueSilence.SILENCE_RANGE ? weapon : 0);
            if (u.back != null && world.t > u.back.until) u.back = null;
            var able = DialogueSilence.CAN_TALK.Contains(d.state) && !Js.Truthy(d.slump) && d.hide?.phase != "down";
            if (!able || near > DialogueSilence.SILENCE_RANGE)
            {
                // Nobody to say it to: the remark is dropped, and the clock starts again when they are back.
                u.due = null;
                u.nextAt = Math.Max(u.nextAt, world.t + UNASKED_FIRST);
                return;
            }
            // Only into real quiet: nobody at the scene speaking or about to, and no answer on its way.
            var now = f.now.talk;
            if (now != null
                && now.until > world.t
                || f.waiting.Exists(w => w.lane == "talk")
                || f.held.Keys().Count != 0)
                return;
            if (d.pending != null || world.t < f.convUntil) return;
            var quiet = world.t - f.endedAt.talk;
            var mood = d.temper.kind;

            if (Js.Truthy(u.due))
            {
                if (quiet < COMMENT_QUIET) return;
                var about = u.due;
                var lines = DialogueStory.COMMON.comments[about][mood];
                u.due = null;
                u.comments.Add(about);
                u.nextAt = Math.Max(u.nextAt, world.t + UNASKED_EVERY / 2);
                f.silence.from = world.t;
                world.events.Add(new SimEvent { t = world.t, type = "unasked", kind = "comment", about = about });
                DialogueSilence.Speak(world, lines[(int)Math.Floor(DialogueBeats.Chance(world, 33) * lines.Count)]);
                return;
            }

            // Things of their own: only people with a personality, once the officer has met them.
            var def = DriverPersonality.DefOf(d);
            var p = d.personality;
            if (def == null || p == null || u.back != null || world.t < u.nextAt) return;
            if (d.state == "in_car" && !p.greeted) return;
            var s = f.silence;
            var justAsked = s.asked >= 0 && s.moved != s.asked;
            if (quiet < (justAsked ? AFTER_QUESTION : UNASKED_QUIET)) return;
            var lines1 = new List<string>(def.unasked ?? new List<string>()) {
                Js.Spread(DriverPersonality.HookOf(d)?.unasked ?? new List<string>()),
            };
            var questions = def.questionsBack ?? new List<QuestionBack>();
            var li = PickLeft(world, lines1.Count, u.said, 31);
            var qi = PickLeft(world, questions.Count, u.asked, 32);
            // Every second thing is a question, while there are both.
            double turn = u.said.Count + u.asked.Count;
            var question = qi >= 0 && (li < 0 || turn % 2 == 1);
            if (!question && li < 0) return;
            u.nextAt = world.t + UNASKED_EVERY;
            s.from = world.t;
            if (question)
            {
                u.asked.Add(qi);
                u.back = new FloorUnaskedBack { q = qi, until = world.t + BACK_OPEN_S };
                world.events.Add(new SimEvent { t = world.t, type = "unasked", kind = "question", n = qi });
                DialogueSilence.Speak(world, questions[(int)qi].ask);
            }
            else
            {
                u.said.Add(li);
                world.events.Add(new SimEvent { t = world.t, type = "unasked", kind = "line" });
                var text = lines1[(int)li];
                double index = DialogueCheckin.continuations.FindIndex(t => t.personality == p.id && t.open == text);
                DialogueSilence.Speak(world, text, index < 0 || Js.Truthy(world.si) ? (double?)null : index);
            }
        }
    }
}
