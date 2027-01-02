// From packages/sim/src/othersActing.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// What the ambulance crew, the firefighters, the dog's handler and passers-by feel about what they are
    /// doing. A line gives them a face and gestures the way it does anybody (`reactions.ts`, `gestures.ts`);
    /// this is for the rest of the time. Picked from the clock and who they are, never the dice, so it
    /// changes nothing else and every player sees the same.
    /// </summary>
    public sealed partial class Cue
    {
        /// <summary>A new key is a new moment: its first face and gesture come at once.</summary>
        public string key;
        public List<string> faces;
        /// <summary>What the hands or head do as it begins, and now and then while it lasts.</summary>
        public string first;
        public List<string> idle;
        public string hands;
        /// <summary>Seconds a face lasts before the next.</summary>
        public double? every;
        /// <summary>What they have their eyes on, if it isn't whoever is there.</summary>
        public XZ gaze;
    }

    /// <summary>The part of it a recorded frame carries: the picture lays the gestures over the pose itself.</summary>
    public sealed partial class OtherFrame
    {
        /// <summary>The hands that are free to talk with just now.</summary>
        public string hands;
        /// <summary>Small gestures on the words being said, and since when (beats.ts).</summary>
        public List<Doing> beats;
        /// <summary>Where the eyes go this tick instead of the officer (null: straight ahead).</summary>
        public XZ gaze;
        public IExpressionCue expression;
    }

    public static class OthersActing
    {
        internal static Cue MedicCue(World world, double i)
        {
            var e = world.ems;
            var m = e.medics[(int)i];
            var grave = world.incident.serious != null || DialogueTakes.NO_JOKE.Contains(world.incident.id);
            // Hands on the gurney, on him or under him.
            var hands = EmsPose.FreeHands(m.act);
            if (e.medics.Exists(x => x.down == true))
                return new Cue {
                    key = "shot",
                    faces = new List<string> { "panicked", "furious", "disbelief", "chokingUp" },
                    first = "openUp",
                    idle = new List<string> { "lookDown", "shake", "fling" },
                    hands = hands,
                    every = 3,
                };
            switch (e.phase)
            {
                case "approach":
                    return e.staged
                        ? new Cue {
                            key = "staged",
                            faces = grave
                                ? new List<string> { "listening", "dreading" }
                                : new List<string> { "bored", "skeptical", "sideeye" },
                            idle = new List<string> { "watch", "scan", "shift", "puff" },
                            hands = hands,
                        }
                        : new Cue {
                            key = "in",
                            faces = new List<string> { "alarmed", "stubborn" },
                            idle = new List<string> { "scan", "chinUp" },
                            hands = hands,
                        };
                case "treat":
                {
                    var at = $"treat:{e.outcome}";
                    // The one who isn't bent over him stands there with the gurney and an opinion.
                    if (e.outcome == "dead")
                        return new Cue {
                            key = at,
                            faces = new List<string> { "resigned", "disappointed" },
                            first = "shake",
                            idle = new List<string> { "lookDown", "sag" },
                            hands = hands,
                        };
                    if (e.outcome == "narcan")
                        return new Cue {
                            key = at,
                            faces = new List<string> { "stubborn", "hopeful", "relieved" },
                            idle = new List<string> { "lookDown", "nod" },
                            hands = hands,
                            every = 2.4,
                        };
                    if (e.outcome == "fine")
                        return new Cue {
                            key = at,
                            faces = grave
                                ? new List<string> { "relieved" }
                                : new List<string> { "eyeRoll", "deadpan", "judgmental" },
                            first = "puff",
                            idle = new List<string> { "shake", "lookUp" },
                            hands = hands,
                        };
                    if (e.outcome == "release")
                        return new Cue {
                            key = at,
                            faces = grave
                                ? new List<string> { "listening" }
                                : new List<string> { "wincing", "amused", "judgmental" },
                            idle = new List<string> { "cock", "nod" },
                            hands = hands,
                        };
                    return new Cue {
                        key = at,
                        faces = Js.Truthy(i)
                            ? new List<string> { "dreading", "listening", "stubborn" }
                            : new List<string> { "stubborn", "dreading", "wincing" },
                        idle = new List<string> { "lookDown", "nod", "scan" },
                        hands = hands,
                        every = 3,
                    };
                }
                case "load":
                    return new Cue {
                        key = "load",
                        faces = new List<string> { "wincing", "bitingBack" },
                        first = "nods",
                        hands = hands,
                        every = 1.6,
                    };
                case "wheel":
                case "board":
                    return e.outcome == "transport"
                        ? new Cue {
                            key = "roll",
                            faces = new List<string> { "stubborn", "alarmed" },
                            idle = new List<string> { "lookDown", "chinUp" },
                            hands = hands,
                        }
                        : new Cue {
                            key = "back",
                            faces = grave
                            || e.outcome == "dead"
                                ? new List<string> { "resigned", "exhausted" }
                                : new List<string> { "exhausted", "eyeRoll" },
                            first = "puff",
                            idle = new List<string> { "shake", "sag" },
                            hands = hands,
                        };
            }
            return null;
        }

        internal static Cue HandlerCue(World world)
        {
            var k = world.k9;
            var dog = new XZ { x = k.dog.pos.x, z = k.dog.pos.z };
            Cue Cue(string key, List<string> faces, string first = null, List<string> idle = null, Cue more = null)
            {
                more ??= new Cue();
                return Js.Make(new Cue {
                    key = key,
                    faces = faces,
                    first = Js.Truthy(first) ? first : null,
                    idle = idle != null ? idle : null,
                    hands = "both",
                }, o1 =>
                {
                    o1.Assign(more);
                });
            }
            if (k.outcry != null && (k.outcry.dead || world.t - k.outcry.at < 9))
                return k.outcry.dead
                    ? Cue(
                        "dogDead",
                        new List<string> { "devastated", "disbelief", "chokingUp" },
                        "openUp",
                        new List<string> { "lookDown", "shake", "headBack" },
                        new Cue { gaze = dog, every = 4 }
                    )
                    : Cue(
                        "dogHurt",
                        new List<string> { "panicked", "furious", "disbelief" },
                        "openUp",
                        new List<string> { "fling", "shake", "plead" },
                        new Cue { gaze = dog, every = 3 }
                    );
            if (k.bolt != null)
                return Cue(
                    "bolt",
                    new List<string> { "alarmed", "pleading", "embarrassed" },
                    "whoa",
                    new List<string> { "beckon", "plead" },
                    new Cue { gaze = dog, every = 3 }
                );
            if (k.chase != null)
                return k.chase.caught < 0
                    ? Cue(
                        "chase",
                        new List<string> { "yelling", "manic" },
                        "point",
                        new List<string> { "fling", "outThere" },
                        new Cue { gaze = dog, every = 2 }
                    )
                    : Cue(
                        "caught",
                        new List<string> { "bragging", "impressed", "proud" },
                        "fistShake",
                        new List<string> { "nods", "clap" },
                        new Cue { gaze = dog }
                    );
            if (k.dog.mode == "pet")
                return Cue("pet", new List<string> { "amused", "lovestruck" }, "laugh", new List<string> { "nod" });
            if (k.track != null)
                return Cue(
                    "track",
                    new List<string> { "suspicious", "scheming" },
                    "point",
                    new List<string> { "scan", "cock" },
                    new Cue { gaze = dog }
                );
            if (k.calm != null)
                return Cue(
                    $"calm:{k.calm.phase}",
                    new List<string> { "hopeful", "listening", "chokingUp" },
                    null,
                    new List<string> { "slowNod", "lookDown" }
                );
            if (k.find != null)
                return Cue(
                    $"find:{k.find.leg}",
                    new List<string> { "suspicious", "impressed" },
                    null,
                    new List<string> { "nod", "outThere" },
                    new Cue { gaze = dog }
                );
            switch (k.phase)
            {
                case "approach":
                    return Cue("approach", new List<string> { "smug", "proud" }, "chinUp", new List<string> { "nod" });
                case "sniff":
                    return Cue(
                        "sniff",
                        new List<string> { "listening", "suspicious", "hopeful" },
                        null,
                        new List<string> { "cock", "watch", "nod", "shift" }
                    );
                case "result":
                    if (k.hit)
                        return Cue(
                            "alert",
                            new List<string> { "proud", "smug", "bragging" },
                            "point",
                            new List<string> { "nods", "openUp", "chinUp" }
                        );
                    return k.dog.mode == "drool"
                        ? Cue(
                            "food",
                            new List<string> { "embarrassed", "forcedSmile", "disappointed" },
                            "facepalm",
                            new List<string> { "shrug", "shake" }
                        )
                        : Cue(
                            "clear",
                            new List<string> { "sheepish", "proud", "innocent" },
                            "shrug",
                            new List<string> { "watch", "shift", "scan", "nod" }
                        );
                case "leaving":
                    return Cue(
                        "leaving",
                        new List<string> { "proud", "exhausted" },
                        "wave",
                        new List<string> { "nod" }
                    );
            }
            return null;
        }

        internal static readonly Table<LifeEntry> LIFE = new Table<LifeEntry> {
            ["phone"] = new LifeEntry {
                faces = new List<string> { "amused", "spacedOut", "disbelief" },
                idle = new List<string> { "laugh", "shake" },
            },
            ["smoke"] = new LifeEntry {
                faces = new List<string> { "spacedOut", "bored" },
                idle = new List<string> { "lookUp", "puff", "shift" },
            },
            ["browse"] = new LifeEntry {
                faces = new List<string> { "remembering", "skeptical", "impressed" },
                idle = new List<string> { "cock", "leanIn", "chinUp" },
            },
            ["wait"] = new LifeEntry {
                faces = new List<string> { "bored", "irritated", "eyeRoll" },
                idle = new List<string> { "puff", "shift", "scan", "lookUp" },
            },
            ["sit"] = new LifeEntry {
                faces = new List<string> { "relieved", "bored", "spacedOut" },
                idle = new List<string> { "lookUp", "scan", "sag" },
            },
            ["chat"] = new LifeEntry {
                faces = new List<string> { "amused", "bragging", "disbelief", "laughing", "skeptical", "smug" },
                idle = new List<string> {
                    "openUp",
                    "nods",
                    "outThere",
                    "laugh",
                    "shrug",
                    "palm",
                    "shake",
                    "fling",
                    "headBack",
                },
                every = 2.6,
            },
            ["stare"] = new LifeEntry {
                faces = new List<string> { "judgmental", "suspicious" },
                first = "chinUp",
                idle = new List<string> { "shake", "cock" },
            },
            ["greet"] = new LifeEntry { faces = new List<string> { "grateful" }, first = "nods" },
            ["gawk"] = new LifeEntry {
                faces = new List<string> { "mockShock", "impressed", "wincing" },
                first = "doubleTake",
                idle = new List<string> { "leanIn", "shake", "drawBack" },
                every = 3,
            },
            ["report"] = new LifeEntry {
                faces = new List<string> { "panicked", "alarmed", "whispering" },
                first = "outThere",
                idle = new List<string> { "outThere", "nods", "scan", "fling" },
                every = 3,
            },
        };

        internal static readonly Table<LifeEntry> CROWD = new Table<LifeEntry> {
            ["duck"] = new LifeEntry {
                faces = new List<string> { "terrified", "trembling" },
                first = "flinch",
                every = 2,
            },
            ["flee"] = new LifeEntry {
                faces = new List<string> { "panicked", "terrified", "wailing" },
                idle = new List<string> { "doubleTake" },
                every = 2.5,
            },
            ["freeze"] = new LifeEntry {
                faces = new List<string> { "frozen", "begging" },
                idle = new List<string> { "shake" },
                every = 2.5,
            },
            ["film"] = new LifeEntry {
                faces = new List<string> { "starstruck", "mockShock", "amused" },
                first = "leanIn",
                idle = new List<string> { "shake", "headBack", "scan" },
                every = 3,
            },
            ["return"] = new LifeEntry {
                faces = new List<string> { "relieved", "dreading" },
                first = "puff",
                idle = new List<string> { "doubleTake", "shake" },
            },
        };

        /// <summary>Just walking: something on their mind, once there is somebody near enough to see it.</summary>
        internal static readonly LifeEntry STROLL = new LifeEntry {
            faces = new List<string> { "spacedOut", "remembering", "proud", "bored", "amused", "skeptical" },
            idle = new List<string> { "scan", "lookUp", "nod", "cock", "shrug", "lookAway" },
            every = 6,
        };

        internal const double SEEN = 16;

        /// <summary>Stopped, chased, cuffed and driven off: not one of them thinks it is fair.</summary>
        internal static readonly Table<List<string>> STOPPED = new Table<List<string>> {
            ["held"] = new List<string> { "offended", "skeptical", "innocent" },
            ["ran"] = new List<string> { "alarmed", "manic" },
            ["cuffed"] = new List<string> { "embarrassed", "offended", "sheepish" },
            ["riding"] = new List<string> { "fuming", "sheepish" },
            ["booked"] = new List<string> { "bored" },
        };

        internal static Cue WalkerCue(World world, Walker w)
        {
            if (w.stop != null)
                return new Cue {
                    key = $"stop:{w.stop.phase}",
                    faces = STOPPED[w.stop.phase],
                    hands = Js.Truthy(StreetStop.StopPose(w, world)) ? "none" : "both",
                };
            var pose = (Crowd.CrowdPose(w, world) ?? RoadworkRules.WorkPose(w)) ?? BrainLife.LifePose(w);
            // The phone is in the right hand; kneeling or hands up, both are taken.
            var hands = pose == "holdPhone" ? "left" : Js.Truthy(pose) && pose != "converse" ? "none" : "both";
            var r = w.react;
            if (r != null) return r.delay > 0 ? null : new Cue(CROWD[r.mode]) { key = r.mode, hands = hands };
            var act = w.life?.act;
            var on = Js.Truthy(act) ? LIFE[act] : null;
            if (on != null) return new Cue(on) { key = act, hands = hands };
            if (w.life?.phase == "tag")
                return new Cue {
                    key = "tag",
                    faces = new List<string> { "amused", "smug" },
                    idle = new List<string> { "nod" },
                    hands = hands,
                };
            if (!Js.Truthy(act) && world.officers.Exists(o => SharedMath.Dist2d(o.pos, w.pos) < SEEN))
                return new Cue(STROLL) { key = "stroll", hands = hands };
            return null;
        }

        internal static readonly List<string> HOSING = new List<string> { "hose", "hoseBack", "whip" };

        internal static readonly Table<(List<string>, string)?> CREW = new Table<(List<string>, string)?> {
            ["stand"] = (new List<string> { "proud", "exhausted", "innocent" }, "puff"),
            ["walk"] = (new List<string> { "sheepish", "exhausted", "proud" }, null),
            ["run"] = (new List<string> { "alarmed", "manic" }, "doubleTake"),
            ["panic"] = (new List<string> { "terrified", "wailing", "panicked" }, null),
            ["bucketRun"] = (new List<string> { "alarmed", "stubborn", "manic" }, null),
            ["hose"] = (new List<string> { "snarling", "manic", "stubborn", "wincing" }, null),
            ["hoseBack"] = (new List<string> { "dreading", "bitingBack", "wincing" }, null),
            ["whip"] = (new List<string> { "panicked", "mockShock" }, null),
            ["throw"] = (new List<string> { "yelling" }, null),
            ["extinguish"] = (new List<string> { "smug", "goofy" }, null),
            ["chop"] = (new List<string> { "furious", "manic" }, null),
            ["megaphone"] = (new List<string> { "furious", "yelling", "fuming" }, null),
            ["wave"] = (new List<string> { "bragging", "proud" }, null),
            ["fallen"] = (new List<string> { "stunned", "hurt" }, null),
            ["getUp"] = (new List<string> { "embarrassed", "offended" }, null),
        };

        /// <summary>Who carries something: the captain's megaphone leaves him a hand, the rest need both.</summary>
        internal const double CAPTAIN = 0;

        internal static readonly List<double> LADEN = new List<double> { 6, 7, 8, 10 };

        /// <summary>The hands a firefighter has left over for talking and swearing.</summary>
        internal static string CrewHands(string act, double i)
        {
            if (!new List<string> { "stand", "walk", "run", "wave", "megaphone" }.Contains(act) || LADEN.Contains(i))
                return "none";
            return i == CAPTAIN ? "left" : "both";
        }

        internal static readonly Table<List<string>> CREW_IDLE = new Table<List<string>> {
            ["stand"] = new List<string> { "nods", "openUp", "wipeEyes", "scan", "shrug" },
            ["walk"] = new List<string> { "shrug", "wipeEyes", "fling" },
            ["run"] = new List<string> { "point", "beckon", "fling" },
            ["megaphone"] = new List<string> { "point", "fling", "fistShake", "chop", "beckon" },
            ["wave"] = new List<string> { "fistShake", "clap", "openUp", "nods" },
        };

        internal static Cue CrewCue(World world, double i)
        {
            var c = world.fireCrew;
            var m = c.men[(int)i];
            if (m.act == "down" || m.act == "tased") return null;
            var part1 = CREW[m.act];
            var faces = part1.Value.Item1;
            var first = part1.Value.Item2;
            var watching = m.act == "stand" || HOSING.Contains(m.act);
            return new Cue {
                key = m.act,
                faces = faces,
                first = Js.Truthy(first) ? first : null,
                idle = CREW_IDLE[m.act] != null ? CREW_IDLE[m.act] : null,
                hands = CrewHands(m.act, i),
                every = m.act == "stand" ? 4 : 2.6,
                gaze = watching && c.phase != "pack" && c.phase != "leaving" ? new XZ { x = c.at.x, z = c.at.z } : null,
            };
        }

        /// <summary>A steady number for each person, so no two change face on the same tick.</summary>
        internal static double Own(string who)
        {
            double h = 7;
            for (int i = 0; i < who.Length; i++) h = Js.Ushr(Js.Imul(h, 31) + who.CodeAt(i), 0);
            return Js.Ushr(Js.Imul(h, 2654435761d), 0);
        }

        internal static void Act(World world, string who, Cue cue)
        {
            var had = world.acting?[who];
            if (cue == null && had == null) return;
            var b = Others.OtherBody(world, who);
            if (b == null) return;
            var t = world.t;
            if (b.beats != null)
            {
                b.beats = b.beats.FindAll(x => t < x.from + Beats.BeatSecs(x.@do, x.hold ?? 0));
                if (b.beats.Count == 0) b.beats = null;
            }
            b.hands = cue?.hands ?? "both";
            if (cue?.gaze != null) b.gaze = cue.gaze;
            else b.gaze = null;
            var n = Own(who);
            if (cue == null)
            {
                // Nothing going on: the last face melts, and then there is nothing to keep.
                if (b.key != null)
                {
                    b.key = null;
                    if (StageRules.FacePassing(world, who) == null)
                        StageRules.ActBeat(world, who, new ActBeatB { face = "" });
                }
                if (b.beats == null && !(b.face != null && t < (b.face.release ?? 0))) world.acting.Remove(who);
                return;
            }
            if (b.key != cue.key)
            {
                b.key = cue.key;
                // Nobody takes it in at the same instant.
                b.since = t + 0.05 + n % 9 * 0.04;
                b.turn = -1;
            }
            var every = (cue.every ?? 5) * (0.9 + n % 5 * 0.05);
            var turn = Math.Floor((t - b.since.Value) / every);
            // A face that has only just come is seen first; this one follows.
            if (turn < 0 || turn == b.turn || b.next != null || StageRules.FaceFresh(world, who)) return;
            b.turn = turn;
            var face = cue.faces[(int)(Js.Truthy(turn) ? (turn + n) % cue.faces.Count : 0)];
            // Still in the face of something just said: this one is waiting underneath.
            if (StageRules.FacePassing(world, who) != null && b.passing != null) b.passing.@base = face;
            else StageRules.ActBeat(world, who, new ActBeatB { face = face });
            var beat = Js.Truthy(turn) ? cue.idle?.At((turn + n) % cue.idle.Count) : cue.first;
            if (Js.Truthy(beat) && b.beats == null) StageRules.ActBeat(world, who, new ActBeatB { @do = beat });
        }

        /// <summary>The face of a noise: at once, or as soon as the one that has only just come has been seen.</summary>
        internal static void NoiseFace(World world, string who, OtherBody b, string name, double until)
        {
            if (StageRules.FaceFresh(world, who)) b.next = new OtherBodyNext { name = name, until = until };
            else
            {
                b.next = null;
                StageRules.FaceUntil(world, who, name, until);
            }
        }

        /// <summary>What was yelled over the hoses, a cough, a soaking: these never go through the floor, where lines do.</summary>
        internal static void Overheard(World world)
        {
            for (int i = world.events.Count - 1; i >= 0; i--)
            {
                var e = world.events[i];
                if (e.t < world.t) return;
                if (e.type == "yell")
                {
                    var who = Others.FireWho(e.man.Value);
                    var b = Others.OtherBody(world, who);
                    if (b == null) continue;
                    NoiseFace(
                        world,
                        who,
                        b,
                        Js.Or(Js.Truthy(e.words) ? DialogueGuessFace.GuessFace(e.words) : null, "yelling"),
                        world.t + e.dur.Value + 0.5
                    );
                    if (!Js.Truthy(e.words) || b.beats != null) continue;
                    var said = Beats.AutoBeats(e.words, who, e.dur.Value).Slice(0, 2);
                    if (said.Count != 0)
                        b.beats = said.ConvertAll(
                            x => new Doing {
                                @do = x.@do,
                                from = world.t + Math.Max(
                                    0,
                                    Beats.WordTime(e.words, x.on, e.dur.Value) - Beats.StrokeAt(x)
                                ),
                            }
                        );
                }
                else if (e.type == "cough" && Js.Re(@"^(fire:|officer)", "").IsMatch((string)e.who))
                {
                    var who = ((string)e.who).Starts("fire:") ? (string)e.who : Others.OfficerWho(e.oi ?? 0);
                    var b = Others.OtherBody(world, who);
                    if (b == null) continue;
                    b.beats = null;
                    NoiseFace(world, who, b, "gagging", world.t + e.dur.Value);
                    StageRules.ActBeat(world, who, new ActBeatB { @do = "cough" });
                }
                else if (e.type == "soaked" || e.type == "trip" && e.phase == "hit")
                {
                    var who = e.type == "soaked"
                    && e.man != null
                        ? Others.FireWho(e.man.Value)
                        : Others.OfficerWho(e.oi ?? 0);
                    var b = Others.OtherBody(world, who);
                    if (b != null) NoiseFace(world, who, b, "mockShock", world.t + 1.2);
                }
            }
        }

        /// <summary>Once a tick, after they have all moved.</summary>
        public static void ActOthers(World world)
        {
            if (world.incident.real != null) return;
            var here = Others.OthersIn(world);
            if (world.acting != null)
            {
                var up = new JsSet<string>(here.FindAll(o => o.up).ConvertAll(o => o.who));
                foreach (var who in world.acting.Keys()) if (!up.Has(who)) world.acting.Remove(who);
            }
            foreach (var (who, b) in (world.acting ?? new Table<OtherBody>()).Entries())
                if (b.next != null) NoiseFace(world, who, b, b.next.name, b.next.until);
            world.ems?.medics.ForAll(
                (m, i) =>
                {
                    if (!m.gone
                    && m.down != true) Act(world, Others.MedicWho(i), MedicCue(world, i));
                }
            );
            if (here.Exists(o => o.who == Others.HANDLER)) Act(world, Others.HANDLER, HandlerCue(world));
            if (world.fireCrew != null && world.fireCrew.phase != "gone")
            {
                world.fireCrew.men.ForAll(
                    (m, i) =>
                    {
                        if (!m.gone) Act(world, Others.FireWho(i), CrewCue(world, i));
                    }
                );
            }
            world.walkers.ForAll(
                (w, i) =>
                {
                    if (w.down != true) Act(world, Others.WalkerWho(i), WalkerCue(world, w));
                }
            );
            world.officers.ForAll(
                (o, i) =>
                {
                    var who = Others.OfficerWho(i);
                    var b = o.alive && o.down == null ? Others.OtherBody(world, who) : null;
                    if (b == null) return;
                    Act(world, who, OfficerActing.OfficerCue(world, o));
                    if (o.hp < (b.hp ?? o.hp) - 0.5) NoiseFace(world, who, b, "wincing", world.t + 1.4);
                    b.hp = o.hp;
                }
            );
            Overheard(world);
        }

        public static Table<OtherFrame> OthersFrame(World world)
        {
            var @out = new Table<OtherFrame>();
            var any = false;
            foreach (var (who, b) in (world.acting ?? new Table<OtherBody>()).Entries())
            {
                any = true;
                @out[who] = new OtherFrame {
                    beats = b.beats != null ? b.beats : null,
                    hands = Js.Truthy(b.hands) ? b.hands : null,
                    gaze = b.gaze != null ? b.gaze : null,
                    expression = b.face != null && world.t < (b.face.release ?? b.face.until) ? b.face : null,
                };
            }
            return any ? @out : null;
        }
    }
}
