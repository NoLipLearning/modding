// From packages/sim/src/commands.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CommandInfo
    {
        public string group;
        public string label;
        public string text;
    }

    public static class Commands
    {
        /// <summary>Orders about where somebody's body goes, and what they say to one they do not follow yet.</summary>
        internal static readonly List<string> BODY = new List<string> { "hands", "knees", "ground", "stop" };

        internal const string WHY = "Why? What for?";

        /// <summary>
        /// He lies there because the scene has him lie there, and the scene goes on whatever he is ordered: he does not get up for it.
        /// </summary>
        internal static bool StaysDown(World w) =>
            w.driver.state == "standing" && w.driver.stage?.body == "lie" && SceneRules.SceneNow(w)?.ignores?.Contains("order") == true;

        /// <summary>Every order, question and radio call: wheel label, what the officer says, and its group.</summary>
        public static readonly Table<CommandInfo> COMMANDS = new Table<CommandInfo> {
            ["out"] = new CommandInfo {
                group = "order",
                label = "Step out",
                text = "Step out of the vehicle! Keep your hands where I can see them!",
            },
            ["engine"] = new CommandInfo {
                group = "order",
                label = "Engine off",
                text = "Turn off the engine! Do it now!",
            },
            ["wheel"] = new CommandInfo {
                group = "order",
                label = "Hands on wheel",
                text = "Put both hands on the steering wheel!",
            },
            ["hands"] = new CommandInfo { group = "order", label = "Show hands", text = "Police! Show me your hands!" },
            ["stop"] = new CommandInfo { group = "order", label = "Don't move", text = "Stop! Don't move!" },
            ["turn"] = new CommandInfo {
                group = "order",
                label = "Turn around",
                text = "Turn around! Face away from me!",
            },
            ["walkback"] = new CommandInfo {
                group = "order",
                label = "Walk back",
                text = "Walk backwards toward my voice! Slowly!",
            },
            ["knees"] = new CommandInfo { group = "order", label = "On your knees", text = "Get on your knees! Now!" },
            ["ground"] = new CommandInfo {
                group = "order",
                label = "On the ground",
                text = "Get on the ground! Get down!",
            },
            ["drop"] = new CommandInfo { group = "order", label = "Drop it", text = "Drop the gun! Drop it!" },
            ["behind"] = new CommandInfo {
                group = "order",
                label = "Hands behind back",
                text = "Put your hands behind your back!",
            },
            ["comeHere"] = new CommandInfo {
                group = "order",
                label = "Come here",
                text = "You! Come here, come to me!",
            },
            ["leave"] = new CommandInfo {
                group = "order",
                label = "Leave the area",
                text = "Get out of here! Go, leave the area!",
            },
            ["getBack"] = new CommandInfo { group = "order", label = "Get back", text = "Get back! Back up, now!" },
            ["license"] = new CommandInfo {
                group = "talk",
                label = "License",
                text = "License and registration, please.",
            },
            ["weapons"] = new CommandInfo {
                group = "talk",
                label = "Any weapons?",
                text = "Do you have any weapons on you?",
            },
            ["whose"] = new CommandInfo { group = "talk", label = "Whose car?", text = "Whose car is this?" },
            ["calm"] = new CommandInfo {
                group = "talk",
                label = "Calm down",
                text = "Hey. Calm down, talk to me. Nobody's getting hurt.",
            },
            ["explain"] = new CommandInfo {
                group = "talk",
                label = "Explain",
                text = "Police. I just need to talk to you and make sure everyone is okay.",
            },
            ["arrest"] = new CommandInfo { group = "talk", label = "Under arrest", text = "You're under arrest." },
            ["warn"] = new CommandInfo {
                group = "talk",
                label = "Warning",
                text = "I'm letting you off with a warning. Drive safe.",
            },
            ["ticket"] = new CommandInfo {
                group = "talk",
                label = "Write ticket",
                text = "I'm writing you a ticket for {reason}.",
            },
            ["sobriety"] = new CommandInfo {
                group = "talk",
                label = "Sobriety test",
                text = "I need you to do a few tests for me.",
            },
            ["search"] = new CommandInfo {
                group = "restrain",
                label = "Pat down",
                text = "I'm going to pat you down. Don't move.",
            },
            ["cuff"] = new CommandInfo {
                group = "restrain",
                label = "Handcuff",
                text = "I'm putting you in handcuffs.",
            },
            ["backup"] = new CommandInfo {
                group = "radio",
                label = "Backup",
                text = "Unit 12, requesting backup at my location.",
            },
            ["plate"] = new CommandInfo {
                group = "radio",
                label = "Run plate",
                text = "Unit 12, run that plate again for me.",
            },
            ["runLicense"] = new CommandInfo {
                group = "radio",
                label = "Run license",
                text = "Unit 12, run a license for me. Name on it is {name}.",
            },
            ["laptop"] = new CommandInfo {
                group = "radio",
                label = "Run license",
                text = "Running his license on the laptop.",
            },
            ["ems"] = new CommandInfo {
                group = "radio",
                label = "Request EMS",
                text = "Unit 12, requesting E.M.S. to my location.",
            },
            ["k9"] = new CommandInfo {
                group = "radio",
                label = "Call the K9",
                text = "Unit 12, can you send the K9 to my location?",
            },
            ["ammo"] = new CommandInfo {
                group = "radio",
                label = "More ammo",
                text = "Unit 12, I'm low on ammo. Can somebody bring me some?",
            },
            ["repair"] = new CommandInfo {
                group = "radio",
                label = "Fix my car",
                text = "Unit 12, my car's pretty beat up. Can fleet take a look?",
            },
            ["shotsFired"] = new CommandInfo {
                group = "radio",
                label = "Shots fired",
                text = "Unit 12, shots fired! Shots fired!",
            },
        };

        public static readonly Table<string> COMMAND_TEXT = new Table<string>(COMMANDS.Entries().ConvertAll(
            pair => (pair.Item1, pair.Item2.text)
        ));

        internal static readonly Table<double?> INTENT_FACTOR = new Table<double?> {
            ["fight"] = 0.5,
            ["flee"] = 0.8,
            ["comply"] = 1.25,
        };

        internal static readonly Table<double?> DROP_FACTOR = new Table<double?> {
            ["fight"] = 0.6,
            ["flee"] = 1,
            ["comply"] = 1.3,
        };

        /// <summary>How long a follow-up line stays on the quick list after the answer that opened it.</summary>
        public const double FOLLOW_S = 10;

        /// <summary>True when saying this order now would be the second time in a row: it comes out louder and firmer.</summary>
        public static bool LouderNext(World w, string id)
        {
            var p = w.proc;
            return COMMANDS[id].group == "order" && CiviliansTarget.CommandTarget(w).kind != "civilian" && p.lastOrder == id && w.t - p.lastOrderAt < 4 && p.orderStreak == 1;
        }

        /// <summary>The same order again within this long is the same moment: he gets angrier instead of starting over.</summary>
        internal const double AGAIN_S = 25;

        /// <summary>The angriest take of an order (take 1 is the calmest, see tools/voice-studio/takes.py).</summary>
        internal const double ANGRIEST = 8;

        /// <summary>Said firmly, he starts this angry.</summary>
        internal const double FIRM_TAKE = 4;

        /// <summary>
        /// Which take of an order he says now. Each repeat is one angrier; past the top he moves between the
        /// four angriest, so no recording ever plays twice in a row. A new moment starts calm again, and
        /// two calm starts in a row differ too.
        /// </summary>
        internal static double NextTake(World w, string id, bool firm)
        {
            var said = w.proc.said ??= new Table<ProcedureSaidEntry>();
            var last = said[id];
            var again = last != null && w.t - last.at < AGAIN_S;
            var take = again ? last.take + 1 : last?.take == 1 ? 2 : 1;
            if (firm && take < FIRM_TAKE) take = FIRM_TAKE;
            if (take > ANGRIEST) take = ANGRIEST - 3;
            said[id] = new ProcedureSaidEntry { at = w.t, take = take, n = again ? last.n + 1 : 1 };
            return take;
        }

        /// <summary>Offers these lines on the quick list for a few seconds (what the person just said opened them up).</summary>
        internal static void Follow(World w, List<string> ids = null)
        {
            w.proc.followUps = ids;
            w.proc.followUntil = w.t + FOLLOW_S;
        }

        /// <summary>The story vars of the call's main suspect, for filling {reason} and the like into what the officer says.</summary>
        internal static Table<string> MainSuspectVars(World w) =>
            Suspects.MainSuspect(w).story?.vars ?? new Table<string>();

        internal static bool Near(World w, double r) => SharedMath.Dist2d(w.officer.pos, w.driver.pos) < r;

        /// <summary>True when the pat-down can be done right now (close, and he's under control).</summary>
        public static bool CanSearch(World w)
        {
            var d = w.driver;
            // Not through the shut doors of the ambulance.
            if (Ems.OnGurney(w, Js.Truthy(w.si) ? $"extra{Js.Str(w.si)}" : "driver")) return false;
            return w.officer.alive && w.proc.searchedAt < 0 && Near(w, 1.9) && (DriverMood.SUBMITTING.Contains(d.state) || d.state == "tased" && d.t > 1 || d.state == "down" && d.hp > 0);
        }

        /// <summary>A line with its blanks filled in. Who was stopped for nothing in particular gets a ticket all the same.</summary>
        public static string Filled(string said, Table<string> vars) =>
            SharedDialogue.FillText(vars["reason"] == null ? said.Replace(" for {reason}", "") : said, vars);

        /// <summary>Officer shouts a command; compliance moves by distance, aim, intent, mood and repetition.</summary>
        public static void IssueCommand(World world, string id, bool firm = false)
        {
            var m = world.mission;
            var o = world.officer;
            var d = world.driver;
            // An officer on the ground can still call for backup.
            if (world.t < m.cmdReadyAt || !o.alive && !(o.down != null && id == "backup")) return;
            // Only on a stop is there a license to run, and a name to read out.
            if ((id == "runLicense" || id == "laptop") && !StopRules.IsStop(world)) return;
            var info = COMMANDS[id];
            // A shouted order cuts in on anyone, and a pat-down or a radio call is done now with its line
            // said when there is room. Conversation waits for the officer's own mouth to be free.
            if (info.group == "talk" && !DialogueFloor.OfficerMayTalk(world)) return;
            var order = info.group == "order";
            var take = order ? NextTake(world, id, firm) : 1;
            var loud = order && (firm || world.proc.said[id].n > 1);
            m.cmdReadyAt = world.t + 1.1;
            var said = id == "drop"
            && d.knifeOut
                ? "Drop the knife! Drop it now!"
                : world.incident.commandText?[id] ?? (id == "backup"
                    ? BackupText(world)
                    : Suspects.AboutSuspectText(world, info.text));
            // Said again while they still haven't listened, it comes out as a shout.
            var filled = Filled(said, MainSuspectVars(world));
            var text = loud ? filled.ToUpperInvariant() : filled;
            DialogueFloor.Say(
                world,
                new Line {
                    type = "cmd",
                    id = id,
                    text = text,
                    group = info.group,
                    take = take > 1 ? take : (double?)null,
                },
                new SayOpts { how = order ? "cut" : "wait" }
            );
            if (info.group == "radio")
            {
                RadioCall(world, id);
                return;
            }
            // Hiding, he keeps his mouth shut and stays down.
            if (d.hide?.phase == "down" && CiviliansTarget.CommandTarget(world).kind == "driver") return;
            // Held a moment longer: said firmly.
            var firmer = firm ? DialogueOnekey.Firmly(world, info.group) : 1;
            m.cmdTotal += 1;
            d.lastCmd = world.t;
            if (info.group == "talk")
            {
                Talk(world, id);
                return;
            }
            if (info.group == "restrain")
            {
                Restrain(world, id);
                return;
            }
            var target = CiviliansTarget.CommandTarget(world);
            if (target.kind == "civilian")
            {
                CiviliansAi.CivilianOrder(world, target.civ, id);
                return;
            }

            var p = world.proc;
            p.orderStreak = p.lastOrder == id && world.t - p.lastOrderAt < 4 ? p.orderStreak + 1 : 1;
            p.lastOrder = id;
            p.lastOrderAt = world.t;
            if (p.orderStreak >= 3) DriverMood.Aggression(world, "shouted the same order over and over");
            // The second, louder time adds pressure; a third becomes shouting at them.
            var pressure = (p.orderStreak == 2 ? 1.3 : 1) * firmer;
            if (p.orderStreak == 2) DriverMood.Bump(world, "fear", 4);

            var dist = SharedMath.Dist2d(o.pos, d.pos);
            var rep = d.cmdCount[id] = (d.cmdCount[id] ?? 0) + 1;
            var aimed = DriverActions.AimedAtDriver(world);
            var factor = (aimed ? 1.45 : 1) * (dist < 12 ? 1 : 0.55) * INTENT_FACTOR[d.intent].Value * DriverMood.MoodFactor(
                world
            ) * pressure / (1 + 0.2 * (rep.Value - 1));
            var st = d.state;
            switch (id)
            {
                case "out":
                    if (st != "in_car")
                    {
                        d.compliance += 4 * factor;
                        break;
                    }
                    if (world.twists.Contains("stall") && !world.proc.explained && d.stallOuts < 2)
                    {
                        d.stallOuts += 1;
                        DriverTwists.FireTwist(world, "stall");
                        DriverMood.Bump(world, "anger", 4);
                        DriverActions.DriverSay(world, DriverLines.FreshLine(world, "stall"), true);
                        return;
                    }
                    if (StopCar.StopCar_(world) != null)
                    {
                        // One who can drive off isn't getting out because somebody said so.
                        DriverActions.DriverSay(world, DriverLines.FreshLine(world, "refuse"), true);
                        return;
                    }
                    DriverPersonality.PersonalSay(world, "out");
                    DriverActions.StartExit(world);
                    return;
                case "engine":
                case "wheel":
                    d.compliance += (st == "in_car" ? 5 : 2) * factor;
                    if (st == "in_car")
                    {
                        if (id == "wheel") DriverPersonality.HandsOnWheel(world);
                        DriverMood.Bump(world, "fear", -2);
                        DriverActions.DriverSay(
                            world,
                            id == "engine" ? "It's off, it's off." : "Okay. Hands are on the wheel.",
                            true
                        );
                    }
                    break;
                case "hands":
                    d.compliance += 22 * factor;
                    if (d.compliance >= 40) HandsUp.Told(world, HandsUp.Suspect(world));
                    else if (st == "standing" || st == "holding")
                    {
                        HandsUp.Refuse(world, HandsUp.Suspect(world));
                        if (HandsUp.On && !StaysDown(world)) DriverActions.DriverSay(world, DriverLines.FreshLine(world, "refuse"), true);
                    }
                    if (StaysDown(world))
                    {
                        if (d.compliance < 40) break;
                        DriverActions.DropPhone(world);
                        StageRules.RunAct(world, new PersonAct { who = "driver", @do = "throwHands", secs = 4 });
                        DriverActions.DriverSay(world, "Okay! Okay! My hands are up!", true);
                        break;
                    }
                    if (d.compliance >= 40 && (st == "standing" || st == "holding"))
                    {
                        DriverActions.DropPhone(world);
                        DriverActions.SetState(world, "hands_up");
                        DriverActions.DriverSay(world, "Okay! Okay! My hands are up!", true);
                    }
                    break;
                case "stop":
                    d.compliance += 8 * factor;
                    if (StaysDown(world))
                    {
                        if (d.compliance >= 45) DriverActions.DriverSay(world, "Alright, I ain't moving!", true);
                        break;
                    }
                    if (st == "flee" && d.compliance >= 50 && world.rng.Next() < 0.3 * DriverMood.MoodFactor(world))
                    {
                        DriverActions.SetState(world, "hands_up");
                        DriverActions.DriverSay(world, "Okay! Okay! I'm stopping!", true);
                    }
                    else if (st == "standing" && d.compliance >= 45)
                    {
                        DriverActions.SetState(world, "hands_up");
                        DriverActions.DriverSay(world, "Alright, I ain't moving!", true);
                    }
                    break;
                case "turn":
                case "walkback":
                    d.compliance += 8 * factor;
                    if (st != "hands_up" && st != "standing" || StaysDown(world)) break;
                    if (d.compliance >= (id == "turn" ? 35 : 40))
                    {
                        // Walking back is done with his back to you, so it turns him around too.
                        d.facingAway = true;
                        if (id == "walkback")
                            d.walkBack = SharedMath.Dist2d(d.pos, world.officer.pos) > DriverActions.WALKBACK_STOP;
                        DriverActions.DriverSay(
                            world,
                            id == "turn" ? "Alright, I'm turning." : "Okay, I'm coming back.",
                            true
                        );
                    }
                    else
                        DriverActions.DriverSay(
                            world,
                            id == "turn" ? "Why? What for?" : "I'm not walking anywhere, man.",
                            true
                        );
                    break;
                case "knees":
                case "ground":
                    if (st == "struggling" || st == "rising")
                    {
                        StopResisting(world, aimed, dist, rep.Value);
                        break;
                    }
                    if (StageRules.Tied(d))
                    {
                        DriverActions.DriverSay(world, "I can't! I can't bend down, I'm locked to it!", true);
                        break;
                    }
                    d.compliance += (id == "knees" ? 17 : 15) * factor;
                    if (st == "kneeling" && id == "ground")
                    {
                        d.stayKneel = false;
                        break;
                    }
                    if (d.compliance >= (id == "knees" ? 50 : 55)
                        && (st == "standing"
                        || st == "hands_up"
                        || st == "holding"))
                    {
                        DriverActions.DropPhone(world);
                        d.stayKneel = id == "knees";
                        DriverActions.SetState(world, "kneeling");
                        world.events.Add(new SimEvent { t = world.t, type = "kneel" });
                        DriverActions.DriverSay(
                            world,
                            id == "knees" ? "Okay, I'm on my knees!" : "Alright! I'm getting down!",
                            true
                        );
                    }
                    // Not yet: the first time they say so, rather than stand there as if nobody had spoken.
                    else if (rep == 1 && st == "standing" && world.incident.real == null)
                        DriverActions.DriverSay(world, WHY, true);
                    break;
                case "behind":
                    if (st == "struggling") StopResisting(world, aimed, dist, rep.Value);
                    else if (DriverMood.SUBMITTING.Contains(st) && st != "cuffed")
                    {
                        d.compliance += 8 * factor;
                        if (st == "hands_up") DriverActions.TurnForCuffs(d);
                        else d.handsBehind = true;
                        DriverActions.DriverSay(world, "Okay, they're behind my back.", true);
                    }
                    else d.compliance += 3 * factor;
                    break;
                case "drop":
                    if (st == "armed")
                    {
                        d.compliance += (aimed ? 20 : 8) * DROP_FACTOR[d.intent].Value * DriverMood.MoodFactor(world);
                        if (d.compliance >= 75 && world.rng.Next() < 0.5)
                        {
                            DriverActions.DropGun(world);
                            DriverActions.SetState(world, "hands_up");
                            d.intent = "comply";
                            DriverActions.DriverSay(world, "Okay! Don't shoot! Don't shoot!", true);
                        }
                    }
                    else d.compliance += 5 * factor;
                    break;
            }
            d.compliance = Math.Max(0, Math.Min(100, d.compliance));
        }

        /// <summary>
        /// "Stop resisting! Stay down!" to a man fighting to get up: it makes him hesitate (he loses some
        /// ground), and enough of it gets him to quit. Unlike other orders it works on fighters too: he has
        /// just been tased and knows what comes next.
        /// </summary>
        internal static void StopResisting(World world, bool aimed, double dist, double rep)
        {
            var d = world.driver;
            d.compliance += 14 * (aimed ? 1.45 : 1) * (dist < 12 ? 1 : 0.55) / (1 + 0.2 * (rep - 1));
            d.rise = Math.Max(0, d.rise - 0.2);
            if (d.compliance >= 40 && world.rng.Next() < 0.6) DriverStruggle.GiveUp(world);
        }

        internal static bool Hiding(World w) => w.driver.waistGun || w.driver.intent == "fight" && !w.driver.gunOut;

        internal static void Talk(World world, string id)
        {
            var d = world.driver;
            var mood = d.mood;
            var p = world.proc;
            if (d.state == "down" || d.state == "tased" || d.state == "struggling" || d.state == "rising") return;
            if (!p.asked.Contains(id)) p.asked.Add(id);
            var recentlyYelled = world.t - p.lastAggroAt < 4;
            switch (id)
            {
                case "license":
                    if (mood.anger > 60)
                    {
                        DriverActions.DriverSay(world, DriverLines.FreshLine(world, "refuse"), true);
                        Follow(world, new List<string> { "calm" });
                    }
                    else if (d.intent == "comply")
                    {
                        d.compliance += 6;
                        DriverActions.DriverSay(world, "Yeah, okay. It's in my wallet.", true);
                        Follow(world, new List<string> { "weapons" });
                    }
                    else
                    {
                        DriverActions.DriverSay(world, "I left it at home, man.", true);
                        Follow(world, new List<string> { "whose" });
                    }
                    break;
                case "weapons":
                    p.askedWeapons = true;
                    if (Hiding(world))
                    {
                        DriverMood.Bump(world, "panic", 8);
                        DriverActions.DriverSay(
                            world,
                            mood.deception > 50 ? "No. Nothing." : "...Why you asking me that?",
                            true
                        );
                        Follow(world, new List<string> { "hands", "search" });
                    }
                    else DriverActions.DriverSay(world, "No, man. Nothing. I swear.", true);
                    break;
                case "whose":
                    if (world.twists.Contains("liesCar"))
                    {
                        d.liedAboutCar = true;
                        DriverActions.DriverSay(world, "It's my cousin's. I'm just borrowing it.", true);
                        Follow(world, new List<string> { "plate" });
                    }
                    else DriverActions.DriverSay(world, "It's mine. Why?", true);
                    break;
                case "calm":
                    if (recentlyYelled)
                    {
                        DriverActions.DriverSay(world, DriverLines.FreshLine(world, "yelled"), true);
                        break;
                    }
                    p.deescalated += 1;
                    DriverMood.Bump(world, "anger", -12);
                    DriverMood.Bump(world, "panic", -12);
                    DriverMood.Bump(world, "fear", -5);
                    d.compliance += 6;
                    DriverActions.DriverSay(
                        world,
                        DriverLines.FreshLine(world, d.intent == "comply" || mood.anger < 30 ? "calmOk" : "calmMeh"),
                        true
                    );
                    break;
                case "explain":
                    p.explained = true;
                    if (d.intent == "comply")
                    {
                        DriverMood.Bump(world, "anger", -8);
                        DriverMood.Bump(world, "fear", 6);
                        if (!DriverPersonality.ExplainSay(world))
                            DriverActions.DriverSay(world, DriverLines.FreshLine(world, "explainOk"), true);
                        if (StopRules.IsStop(world)) Follow(world, new List<string> { "ticket", "warn" });
                        else Follow(world, new List<string> { "arrest" });
                    }
                    else
                    {
                        DriverMood.Bump(world, "panic", 10);
                        DriverMood.Bump(world, "anger", -4);
                        if (!DriverPersonality.ExplainSay(world))
                            DriverActions.DriverSay(world, DriverLines.FreshLine(world, "explainNo"), true);
                        Follow(world, new List<string> { "calm" });
                    }
                    break;
                case "warn":
                    StopRules.Warn(world);
                    return;
                case "ticket":
                    StopRules.Ticket(world);
                    return;
                case "sobriety":
                    StopRules.Sobriety(world);
                    return;
                case "arrest":
                {
                    if (d.state == "cuffed")
                    {
                        DriverActions.CuffWords(world);
                        break;
                    }
                    var loose = d.state == "standing" || d.state == "hands_up" || d.state == "holding";
                    DriverMood.Bump(world, "panic", d.intent == "comply" ? 6 : 18);
                    if (d.intent == "flee" && !d.fledOnce && loose && d.mood.panic > 60)
                    {
                        d.fledOnce = true;
                        DriverActions.DropPhone(world);
                        DriverActions.SetState(world, "flee");
                        world.events.Add(new SimEvent { t = world.t, type = "flee" });
                        DriverActions.DriverSay(
                            world,
                            DriverYelps.PainOf(world, "running", new List<string> { "Nah! I ain't going back!" })[0],
                            true
                        );
                    }
                    else
                    {
                        d.compliance += 8;
                        DriverPersonality.PersonalSay(world, "arrest");
                        Follow(world, new List<string> { "behind", "cuff" });
                    }
                    break;
                }
            }
            d.compliance = Math.Max(0, Math.Min(100, d.compliance));
        }

        internal static void Restrain(World world, string id)
        {
            var d = world.driver;
            // Cuffs and a pat-down need both hands: not with a long gun in them (plan 08, L2).
            if (LongGuns.HandsFull(world.officer))
            {
                LongGuns.RefuseTwoHands(world);
                return;
            }
            if (id == "cuff")
            {
                world.officer.autoCuff = true;
                return;
            }
            if (!CanSearch(world)) return;
            if (DriverTwists.HasTwist(world, "boltPatdown") && d.state != "cuffed" && d.state != "down" && !d.fledOnce)
            {
                DriverTwists.FireTwist(world, "boltPatdown");
                d.fledOnce = true;
                d.intent = "flee";
                DriverActions.SetState(world, "flee");
                world.events.Add(new SimEvent { t = world.t, type = "flee" });
                DriverActions.DriverSay(
                    world,
                    DriverYelps.PainOf(world, "running", new List<string> { "Nope!" })[0],
                    true
                );
                return;
            }
            world.proc.searchedAt = world.t;
            var found = d.waistGun ? "gun" : null;
            var finds = Search.RollFinds(world, Js.Truthy(found));
            d.waistGun = false;
            d.drawAt = 0;
            world.events.Add(new SimEvent { t = world.t, type = "search", found = found, finds = finds });
            DialogueTalk.GainEvidence(world, "search");
            MissionRules.OfficerSay(world, Suspects.AboutSuspectText(world, Search.FindsLine(finds)), Js.Truthy(found));
        }

        /// <summary>The backup call, naming the place this call is at.</summary>
        internal static string BackupText(World world)
        {
            var place = world.incident.place;
            return Js.Truthy(place) ? $"Unit 12, requesting backup, {place}." : COMMANDS["backup"].text;
        }

        /// <summary>What a radio call sets going, once it has been said.</summary>
        public static void RadioCall(World world, string id)
        {
            var p = world.proc;
            switch (id)
            {
                case "backup":
                    p.backupCalled = true;
                    Backup.RequestBackup(world, Backup.MAX_BACKUP_OFFICERS);
                    break;
                case "plate":
                    if (world.driver.liedAboutCar)
                    {
                        DriverTwists.FireTwist(world, "liesCar");
                        DriverMood.Bump(world, "panic", 20);
                        MissionRules.Radio(
                            world,
                            world.incident.radioText?["plateLie"] ?? "Unit 12, that plate does not belong to this vehicle."
                        );
                    }
                    else
                        MissionRules.Radio(
                            world,
                            world.incident.radioText?["plate"] ?? "Unit 12, plate comes back clean. No warrants."
                        );
                    DialogueTalk.GainEvidence(world, "plate");
                    break;
                case "runLicense":
                    StopRules.RunLicense(world, "radio");
                    break;
                case "laptop":
                    StopRules.RunLicense(world, "laptop");
                    break;
                case "ems":
                    p.emsCalled = true;
                    Ems.RequestEms(world);
                    break;
                case "k9":
                    K9FindRules.CallDog(world);
                    break;
                case "ammo":
                case "repair":
                    FleetRules.CallFleet(world, id);
                    break;
                case "shotsFired":
                {
                    var shot = world.events.Exists(e => e.type == "shot");
                    if (shot)
                    {
                        // Said by hand before he got to it himself: it is only called in once.
                        world.mission.shots = new ShotsFired {
                            at = world.t,
                            by = world.oiTag,
                            step = 2,
                            answer = world.t,
                        };
                        ShotsFiredRules.SendEverybody(world);
                    }
                    MissionRules.Radio(
                        world,
                        shot
                            ? $"All units, shots fired{(Js.Truthy(world.incident.place) ? $", {world.incident.place}" : " at the officer's location")}. Units responding code three."
                            : "Unit 12, confirm, shots fired? All units stand by."
                    );
                    break;
                }
            }
        }
    }
}
