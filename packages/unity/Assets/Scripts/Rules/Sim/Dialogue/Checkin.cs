// From packages/sim/src/dialogue/checkin.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Exchange
    {
        public double? owner;
        public bool? promised;
        public double? pausedUntil;
        public bool? resumed;
        public string step;
        public string reply;
        public double? until;
        public bool? listened;
        public double? source;
        public bool? extended;
    }

    public static class DialogueCheckin
    {
        internal static readonly List<object> JsonContinuations = Content.Load<List<object>>("dialogue/continuations.json");
        internal static readonly Table<List<object>> JsonCheckins = Content.Load<Table<List<object>>>("dialogue/checkins.json");
        internal static readonly Table<Table<string>> JsonQuickReplies = Content.Load<Table<Table<string>>>("dialogue/quickReplies.json");

        /// <summary>Follow-ups to a thing a driver brought up by himself (none today: the drivers talk in scenes now).</summary>
        public static readonly List<Continuations> continuations = JsonContinuations.ConvertAll(x1 => (Continuations)x1);

        public static readonly Table<List<Table<string>>> fullTopics = JsonCheckins.With(x1 => x1.ConvertAll(x2 => Js.TableOf<string>(
            x2
        )));

        public static readonly Table<List<Table<string>>> topics = new Table<List<Table<string>>>(fullTopics.Entries().ConvertAll(
            pair => (
                pair.Item1,
                pair.Item2.ConvertAll(
                    row => Js.Make(new Table<string>(row), o1 =>
                    {
                        o1.Merge(JsonQuickReplies[row["label"]]);
                    })
                )
            )
        ));

        // Keep the same script and facts. Talkative drivers give longer details only when asked.
        internal static readonly JsMap<Table<string>, Table<string>> talkative = new JsMap<Table<string>, Table<string>>();

        public const double FOLLOW_WINDOW = 18;

        public static readonly Table<string> prompts = new Table<string> {
            ["open"] = "Everything alright?",
            ["listen"] = "Go on.",
            ["close"] = "Okay then.",
            ["help"] = "Can I help you?",
        };

        internal static readonly Table<string> labels = new Table<string> {
            ["open"] = "Check in",
            ["listen"] = "Let them talk",
            ["close"] = "Move on",
            ["help"] = "Offer help",
            ["heard"] = "Respond",
        };

        internal static double? Source(World w)
        {
            var r = w.floor.remark;
            if (r != null && w.t <= r.end + FOLLOW_WINDOW) return r.index;
            var x = w.floor.exchange;
            return x != null && x.step != "done" ? x.source : (double?)null;
        }

        public static Table<string> TopicFor(World w)
        {
            var indexOfRemark = Source(w);
            if (indexOfRemark != null)
            {
                var topic = continuations.At(indexOfRemark.Value);
                return topic?.personality == w.driver.personality?.id ? Js.ToTable<string>(topic) : null;
            }
            var key = topics.Has(w.incident.id) ? w.incident.id : w.driver.personality?.id;
            if (!Js.Truthy(key) || !topics.Has(key)) return null;
            var pool = (w.floor.exchange?.extended == true ? fullTopics : topics)[key];
            // Do not advance story dice merely by opening the wheel.
            var index = Js.Ushr(Js.Imul(Js.Xor32(w.seed, 2654435769d), 2246822507d), 0) % pool.Count;
            var row = pool[(int)index];
            return (w.driver.brain?.traits["chatty"] ?? 0.5) >= 0.75 ? talkative.Get(row) ?? row : row;
        }

        public static List<string> Options(World w)
        {
            var d = w.driver;
            if (Js.Truthy(w.si)
                || Js.Truthy(DialoguePersonal.Distraction(w, w.oiTag))
                || !w.officer.alive
                || w.officer.down != null
                || d.hp <= 0
                || Js.Truthy(d.slump)
                || w.mission.ended
                || !new List<string> { "standing", "in_car", "hands_up" }.Contains(d.state)
                || d.gunOut
                || d.knifeOut
                || w.floor.unasked.back != null
                || SharedMath.Dist2d(w.officer.pos, d.pos) > 4
                || TopicFor(w) == null
                || CiviliansTarget.CommandTarget(w).kind == "civilian")
                return new List<string>();
            var r = w.floor.remark;
            if (r != null && w.t <= r.end + FOLLOW_WINDOW)
                return w.t < r.end ? new List<string>() : new List<string> { "detail", "listen", "close" };
            var x = w.floor.exchange;
            if (x == null) return new List<string> { "open" };
            if (x.pausedUntil != null) return new List<string>();
            // The reply must have actually played. A cancelled answer cannot unlock a question about it.
            if (x.step == "done" || x.until == null || w.t < x.until.Value || w.t > x.until.Value + FOLLOW_WINDOW)
                return new List<string>();
            return x.step == "opening"
                ? new List<string> { "detail", "listen", "close" }
                : new List<string> { "help", "heard" };
        }

        // The short path is unchanged. Extra branches live on the full Talk page and in mic mode.
        public static List<string> Choices(World w)
        {
            var basic = Options(w);
            var x = w.floor.exchange;
            if (x?.pausedUntil != null
                && x.owner == w.oiTag
                && x.pausedUntil.Value >= w.t
                && !Js.Truthy(w.si)
                && !Js.Truthy(DialoguePersonal.Distraction(w, w.oiTag))
                && SharedMath.Dist2d(w.officer.pos, w.driver.pos) <= 4
                && w.floor.unasked.back == null
                && CiviliansTarget.CommandTarget(w).kind != "civilian")
                return new List<string> { "resume" };
            if (basic.Contains("listen")) return new List<string>(basic) { "promise" };
            return basic;
        }

        public static List<string> CheckinLines(World w)
        {
            return Choices(w).ConvertAll(t => $"ask:check:{t}");
        }

        public static string Prompt(World w, string turn, bool hint)
        {
            if (DialoguePersonal.questions.Has(turn)) return DialoguePersonal.questions[turn][hint ? 1 : 0];
            if (turn == "story") return hint ? "Tell me the whole story." : "Full story";
            if (turn == "detail") return TopicFor(w)?[hint ? "question" : "label"] ?? "";
            if (turn == "heard")
                return hint
                    ? TopicFor(w)?[w.floor.exchange?.listened == true ? "afterListen" : "afterDetail"] ?? ""
                    : labels["heard"];
            if (!labels.Has(turn)) return "";
            return (hint ? prompts : labels)[turn];
        }

        public static void Checkin(World w, string choice)
        {
            var turn = choice == "story" ? "open" : choice;
            if (!Choices(w).Contains(turn) || w.t < w.mission.cmdReadyAt) return;
            var f = w.floor;

            if (turn == "resume")
            {
                var saved = f.exchange;
                f.exchange = new Exchange(saved) { resumed = true };
                f.exchange.pausedUntil = null;
                f.exchange.until = null;
                w.mission.cmdReadyAt = w.t + 1.1;
                w.mission.cmdTotal++;
                w.driver.lastCmd = w.t;
                DialogueFloor.Say(
                    w,
                    new Line { type = "ask", id = "check:resume", text = DialoguePersonal.questions["resume"][1] },
                    new SayOpts { how = "listen" }
                );
                DialogueFloor.Say(
                    w,
                    new Line { type = "speak", who = "driver", text = saved.reply, checkin = true },
                    new SayOpts { beat = 0.3 }
                );
                return;
            }
            var extended = choice == "story" || f.exchange?.extended == true;
            var selectedTopic = TopicFor(w);
            var topic = choice == "story"
                ? (fullTopics[w.incident.id] ?? fullTopics[w.driver.personality?.id ?? ""])?.Find(
                    t => t["label"] == selectedTopic["label"]
                )
                : selectedTopic;
            if (topic == null) return;
            var reply = topic[turn == "promise" ? "listen" : turn];
            var step = turn == "open"
                ? "opening"
                : turn == "detail" || turn == "listen" || turn == "promise" ? "follow" : "done";
            w.mission.cmdReadyAt = w.t + 1.1;
            w.mission.cmdTotal++;
            w.driver.lastCmd = w.t;
            var text = Prompt(w, choice, true);
            var selected = Source(w);
            f.remark = null;
            f.exchange = new Exchange {
                step = step,
                reply = reply,
                owner = w.oiTag,
                promised = turn == "promise" ? true : (bool?)null,
                extended = extended ? true : (bool?)null,
                source = selected != null ? selected : (double?)null,
                listened = turn == "listen" || turn == "promise" ? true : (bool?)null,
            };
            DialogueFloor.Say(
                w,
                new Line { type = "ask", id = "check:" + choice, text = text },
                new SayOpts { how = "listen" }
            );
            DialogueFloor.Say(
                w,
                new Line { type = "speak", who = "driver", text = reply, checkin = true },
                new SayOpts {
                    beat = extended
                    || turn == "listen"
                        ? DialogueBeats.ReplyBeat(w)
                        : Math.Min(0.36, DialogueBeats.ReplyBeat(w)),
                }
            );
            if (turn == "listen" || turn == "promise") DriverMood.Bump(w, "anger", -3);
            if (turn == "help") DriverMood.Bump(w, "fear", -4);
            if (turn == "detail") DriverMood.Bump(w, "panic", -2);
        }

        static DialogueCheckin()
        {
            foreach (var (key, rows) in topics.Entries())
            {
                rows.ForAll(
                    (row, i) =>
                    {
                        var detail = fullTopics[key][(int)i]["detail"];
                        if (detail.Length > row["detail"].Length)
                            talkative.Set(row, new Table<string>(row) { ["detail"] = detail });
                    }
                );
            }
        }
    }
}
