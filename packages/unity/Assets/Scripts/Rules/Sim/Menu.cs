// From packages/sim/src/menu.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Menu
    {
        /// <summary>What a civilian you're facing looks like they're doing.</summary>
        internal static List<string> CivCues(Civilian c)
        {
            var @out = new List<string> { c.name.ToUpperInvariant() };
            if (c.phoneOut) @out.Add("filming");
            if (c.state == "argue") @out.Add("arguing");
            if (c.state == "handsUp") @out.Add("hands up");
            if (c.state == "cower" || c.state == "kneel") @out.Add("down low");
            if (c.state == "walk") @out.Add(c.goal == "flee" ? "running" : "moving");
            if (c.scared && c.state != "walk") @out.Add("scared");
            return @out;
        }

        /// <summary>Top-level orders that make sense for each driver state, most useful first.</summary>
        internal static readonly Table<List<string>> ORDERS = new Table<List<string>> {
            ["in_car"] = new List<string> { "out", "hands", "engine", "wheel" },
            ["exiting"] = new List<string> { "hands", "stop" },
            ["standing"] = new List<string> { "hands", "ground", "knees", "stop", "turn" },
            ["reaching"] = new List<string> { "hands", "stop" },
            ["holding"] = new List<string> { "hands", "ground", "knees", "stop" },
            ["armed"] = new List<string> { "drop", "hands", "ground" },
            ["hands_up"] = new List<string> { "knees", "ground", "turn", "walkback", "behind" },
            ["kneeling"] = new List<string> { "ground", "behind", "hands" },
            ["prone"] = new List<string> { "behind", "hands" },
            ["flee"] = new List<string> { "stop", "ground" },
            ["tased"] = new List<string> { "behind" },
            ["struggling"] = new List<string> { "ground", "behind" },
            ["rising"] = new List<string> { "ground", "stop" },
            ["down"] = new List<string>(),
            ["cuffed"] = new List<string>(),
        };

        /// <summary>What every call offers; the traffic-stop endings and license checks are for calls that list them.</summary>
        public static readonly List<string> TALK = SharedSchemas.TALK_IDS.FindAll(
            id => !SharedSchemas.STOP_TALK_IDS.Contains(id)
        );

        public static readonly List<string> RESTRAIN = new List<string> { "search", "cuff" };

        public static readonly List<string> RADIO = SharedSchemas.RADIO_IDS.FindAll(
            id => id != "k9"
            && !FleetRules.FLEET_IDS.Contains(id)
            && !SharedSchemas.STOP_RADIO_IDS.Contains(id)
        );

        /// <summary>Old fixed questions that a call with a story asks its own way (see `storyLines`).</summary>
        internal static readonly List<string> STORY_REPLACES = new List<string> { "license", "whose" };

        /// <summary>Questions offered on the wheel for this call (the incident can narrow them).</summary>
        public static List<string> TalkFor(World w)
        {
            var list = w.incident.talk ?? TALK;
            return w.incident.story != null ? list.FindAll(id => !STORY_REPLACES.Contains(id)) : list;
        }

        public static bool IsAsk(string id) => id.Starts("ask:");

        /// <summary>Mic mode's talk that is not an order or a question.</summary>
        internal static readonly Table<string> CHAT_LABEL = new Table<string> {
            ["insult"] = "Insult them",
            ["thanks"] = "Thank them",
            ["sorry"] = "Apologise",
            ["small"] = "Small talk",
        };

        /// <summary>
        /// Whether a mic-mode line can be said right now: an order that is enabled, a question still open
        /// (or asked again), or a bit of chat with someone close enough to hear it.
        /// </summary>
        public static bool MicLineEnabled(World w, string id)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => MicLineEnabledNow(w, id));
        }

        internal static bool MicLineEnabledNow(World w, string id)
        {
            if (!IsAsk(id)) return CommandEnabled(w, id);
            var a = id.Slice(4);
            if (a.Starts(StreetWork.ASK)) return StreetWork.Offers(w).Contains(id);
            if (a.Starts("scene:")) return SceneRules.SceneChoice(w, a) != null;
            if (SceneRules.SceneHolds(w)) return false;
            if (a == "check:story") return DialogueCheckin.CheckinLines(w).Contains("ask:check:open");
            if (a.Starts("back:"))
                return DialogueTalk.CanChat(w)
                && DialogueUnasked.BackAnswers(w).Some((_, i) => a == "back:" + Js.Str(i));
            if (a.Starts("check:")) return DialogueCheckin.CheckinLines(w).Contains(id);
            if (a.Starts("chat:")) return DialogueTalk.CanChat(w);
            if (a == "accuse") return w.driver.story != null && DialogueTalk.CanChat(w);
            if (w.driver.story == null || !DialogueTalk.CanChat(w)) return false;
            return DialogueStory.QuestionById(w, a) != null && LineFits(w, a);
        }

        /// <summary>The short label for any quick-list line.</summary>
        internal static string LineLabelNow(World w, string id)
        {
            if (!IsAsk(id)) return Commands.COMMANDS[id].label;
            var a = id.Slice(4);
            if (a.Starts(StreetWork.ASK)) return StreetWork.Of(a)?.label ?? "";
            if (a.Starts("scene:")) return SceneRules.SceneChoice(w, a)?.label ?? "";
            if (a.Starts("check:")) return DialogueCheckin.Prompt(w, a.Slice(6), false);
            if (a == "accuse") return DialogueStory.COMMON.accuse.label;
            if (a == "witness") return DialogueStory.COMMON.witness.label;
            if (a.Starts("chat:")) return CHAT_LABEL[a.Slice(5)] ?? "Say something";
            if (a.Starts("back:")) return DialogueUnasked.BackAnswers(w).At(Js.Num(a.Slice(5)))?.label ?? "";
            if (a.Starts("callout:"))
            {
                var f = w.driver.story?.facts.Find(x => x.id == a.Slice(8));
                return $"Call out: {(f?.label ?? "lie")}";
            }
            return DialogueStory.QuestionById(w, a)?.label ?? a;
        }

        /// <summary>A line that has been said and answered already (the wheel dims it).</summary>
        public static bool LineSaid(World w, string id)
        {
            if (IsAsk(id)) return w.driver.askedQ.Contains(id.Slice(4));
            return Commands.COMMANDS[id].group == "talk" && w.proc.asked.Contains(id);
        }

        /// <summary>What the officer would say for a line (the wheel's hint).</summary>
        internal static string LineTextNow(World w, string id)
        {
            if (!IsAsk(id)) return Commands.COMMANDS[id].text;
            var a = id.Slice(4);
            var story = w.driver.story;
            if (a.Starts(StreetWork.ASK)) return StreetWork.Of(a)?.text ?? "";
            if (a.Starts("scene:")) return SceneRules.SceneChoice(w, a)?.say ?? "";
            if (a.Starts("check:")) return DialogueCheckin.Prompt(w, a.Slice(6), true);
            if (a == "accuse") return DialogueStory.COMMON.accuse.text;
            if (a == "witness") return DialogueStory.COMMON.witness.text;
            if (a.Starts("chat:")) return DialogueStory.COMMON.chat.officer[a.Slice(5)]?.At(0) ?? "";
            if (a.Starts("back:")) return DialogueUnasked.BackAnswers(w).At(Js.Num(a.Slice(5)))?.say ?? "";
            if (a.Starts("callout:"))
            {
                var f = story?.facts.Find(x => x.id == a.Slice(8));
                var def = w.incident.story?.facts.Find(x => x.id == f?.id);
                return story != null
                && f != null
                    ? DialogueStory.StoryText(story, def?.callout ?? "That's not what this says.", f)
                    : "";
            }
            var q = DialogueStory.QuestionById(w, a);
            return story != null && q != null ? DialogueStory.StoryText(story, q.text) : "";
        }

        /// <summary>Where a person has to be for a line to make sense: you do not ask a man in cuffs for his license.</summary>
        internal static readonly List<string> ON_FEET = new List<string> {
            "in_car",
            "standing",
            "hands_up",
            "holding",
        };

        /// <summary>
        /// The stop has stopped being about a taillight: shot, tased, a weapon out, run off, or a pistol pointed at them
        /// now. "Know why I stopped you?" was still on top after a taser.
        /// </summary>
        public static bool PastTalk(World w)
        {
            var d = w.driver;
            return d.wounded
                || d.tasedCount > 0
                || d.ragdolled
                || d.gunOut
                || d.knifeOut
                || d.fledOnce
                || d.state == "flee"
                || w.officer.weapon == 1 && w.officer.aimBlend > 0.6 && DriverActions.AimedAtDriver(w);
        }

        /// <summary>Badly hurt: what they need is a medic, not an order or a question.</summary>
        internal static bool Hurt(World w) => w.driver.wounded && w.driver.state is "prone" or "down" or "cuffed";

        internal static readonly Table<Func<World, bool>> FITS = new Table<Func<World, bool>> {
            ["why"] = w => (w.driver.state == "in_car"
            || w.driver.state == "standing") && !PastTalk(w),
            ["record"] = w => !PastTalk(w),
            ["license"] = w => ON_FEET.Contains(w.driver.state) && !PastTalk(w),
            ["explain"] = w => ON_FEET.Contains(w.driver.state) && !PastTalk(w),
            ["whose"] = w => !PastTalk(w),
            ["sobriety"] = w => !PastTalk(w),
            ["weapons"] = w => w.proc.searchedAt < 0,
            ["stash"] = w => w.proc.searchedAt < 0,
        };

        /// <summary>Whether a talk line or question fits what is going on right now.</summary>
        public static bool LineFits(World w, string id) => FITS[id]?.Invoke(w) ?? true;

        /// <summary>Story questions not asked yet that can be asked now, in the call's order.</summary>
        internal static List<string> OpenQuestions(World w)
        {
            var d = w.driver;
            if (d.story == null) return new List<string>();
            return DialogueStory.QuestionsFor(w).FindAll(
                q => !d.askedQ.Contains(q.id)
                && (q.needs ?? new List<string>()).TrueForAll(n => d.askedQ.Contains(n))
                && LineFits(w, q.id)
            ).ConvertAll(q => q.id);
        }

        /// <summary>Story lines for the Talk page: every question still open, call-outs, and "are you lying?".</summary>
        internal static List<string> StoryLinesNow(World w)
        {
            if (SceneRules.SceneHolds(w)) return new List<string>();
            var d = w.driver;
            var check = DialogueCheckin.CheckinLines(w);
            if (check.Contains("ask:check:open")) check.Add("ask:check:story");
            if (d.story == null || !DialogueTalk.TALKABLE.Contains(d.state)) return check;
            var @out = DialogueTalk.CallOuts(w).ConvertAll(f => $"ask:callout:{f.id}");
            @out.AddAll(check);
            foreach (var id in OpenQuestions(w)) @out.Add($"ask:{id}");
            if (d.story.facts.Exists(f => f.said)) @out.Add("ask:accuse");
            return @out;
        }

        /// <summary>
        /// Radio calls offered on the wheel for this call, the K9 while he can still be asked for, and fleet
        /// services. Between calls the ambulance and fleet services are all there is to ask for.
        /// </summary>
        public static List<string> RadioFor(World w)
        {
            if (w.opts.patrol == true)
                return w.mission.ended
                || w.pursuit != null
                    ? FleetRules.FleetCalls(w)
                    : new List<string> { "ems", Js.Spread(FleetRules.FleetCalls(w)) };
            var list = w.incident.radio ?? RADIO;
            return new List<string>(list) {
                Js.Spread(K9FindRules.CanCallDog(w) ? new List<string> { "k9" } : new List<string>()),
                Js.Spread(FleetRules.FleetCalls(w)),
            };
        }

        /// <summary>Orders shown on the top wheel right now (at most 5, leaving room for Talk / Restrain / Radio).</summary>
        internal static List<string> AvailableOrdersNow(World w)
        {
            if (CiviliansTarget.CommandTarget(w).kind == "civilian") return new List<string>(CIV_ORDERS);
            var d = w.driver;
            // Down with a hole in them, or with a medic at work on them: no orders left, but for the hands on the way to cuffs.
            if (w.incident.real == null && d.wounded && d.state == "prone")
                return d.handsBehind || w.ems?.medics.Exists(m => !m.gone && SharedMath.Dist2d(m.pos, d.pos) < 2.5) == true
                    ? new List<string>()
                    : new List<string> { "behind" };
            // Once his back is turned, "Turn around" makes way for "Walk back".
            var list = d.facingAway
                ? ORDERS[d.state].ConvertAll(id => id == "turn" ? "walkback" : id)
                : HandsUp.Wanting(w)
                    ? new List<string> { "hands", Js.Spread(ORDERS[d.state]) }
                    : ORDERS[d.state];
            return new List<string>(new JsSet<string>(list)).Slice(0, 5);
        }

        /// <summary>Orders for a bystander you're facing.</summary>
        internal static readonly List<string> CIV_ORDERS = new List<string> {
            "leave",
            "comeHere",
            "getBack",
            "hands",
            "ground",
        };

        /// <summary>Name of the person an order would go to right now (the suspect is just "suspect").</summary>
        internal static string TargetNameNow(World w)
        {
            var t = CiviliansTarget.CommandTarget(w);
            return t.kind == "civilian" ? t.civ.name : (w.driver.extra?.label);
        }

        /// <summary>Whether a wheel slice would do anything now (greyed out if not).</summary>
        internal static bool CommandEnabledNow(World w, string id)
        {
            // On the ground you can still key the radio for help, and nothing else.
            if (w.officer.down != null) return id == "backup";
            if (!w.officer.alive) return false;
            if (id == "ammo" || id == "repair") return FleetRules.FleetCalls(w).Contains(id);
            if (w.opts.patrol == true) return RadioFor(w).Contains(id);
            // A scene answers its own questions, and the radio waits for a gap in it.
            var group = Commands.COMMANDS[id].group;
            if (SceneRules.SceneHolds(w) && group == "talk")
                return SceneRules.SceneOffers(w).Exists(c => c.choice.cmd == id);
            if (SceneRules.ScenePlaying(w)
                && SceneRules.SceneHolds(w)
                && group == "radio"
                && SceneRules.SceneChoices(w).Count == 0)
                return false;
            if (id == "search") return Commands.CanSearch(w);
            if (id == "cuff") return Interactions.CanCuff(w);
            if (id == "warn" || id == "ticket") return StopRules.CanEndStop(w);
            if (id == "sobriety") return StopRules.CanSobriety(w) && LineFits(w, id);
            if (id == "k9") return K9FindRules.CanCallDog(w);
            if (id == "runLicense") return StopRules.CanRunByRadio(w);
            if (id == "laptop") return StopRules.CanRunByLaptop(w);
            if (Commands.COMMANDS[id].group == "talk") return LineFits(w, id);
            return true;
        }

        /// <summary>True when the officer is at the window of a driver who stays seated.</summary>
        internal static bool AtSeatedWindow(World w)
        {
            var door = Points.PointAt(w, "driverDoor");
            return w.incident.roles.driver.staysInCar == true && door != null && SharedMath.Dist2d(
                w.officer.pos,
                door
            ) < 2.6;
        }

        /// <summary>
        /// Whether the person in front of the officer shows a reason to want their hands seen: something in
        /// a hand, a tell, getting out uninvited, looking worked up or hostile, or a record that says wanted.
        /// Only what the officer can see or knows, never the hidden intent.
        /// </summary>
        public static bool ThreatShown(World w)
        {
            var d = w.driver;
            if (d.gunOut || d.knifeOut || d.phoneOut || d.tell != null) return true;
            if (PastTalk(w)) return true;
            if (d.state == "exiting" && w.proc.lastOrder != "out") return true;
            if (d.temper.kind == "hostile" || d.mood.anger > 55 || d.mood.panic > 60) return true;
            // Off a traffic stop (a robbery, a shoplifter) the person is a suspect from the start.
            if (!StopRules.IsStop(w)) return true;
            return StopRules.LicenseRan(w) && StopRules.WANTED.Contains(StopRules.RecordOf(w));
        }

        /// <summary>The best single order for the moment: what a tap of Q gives.</summary>
        internal static string SmartDefaultNow(World w)
        {
            var t = CiviliansTarget.CommandTarget(w);
            if (t.kind == "civilian") return t.civ.state == "walk" ? null : "leave";
            var d = w.driver;
            var searched = w.proc.searchedAt >= 0;
            if (w.officer.down != null) return "backup";
            if (!w.officer.alive) return null;
            switch (d.state)
            {
                case "in_car":
                    // At the window of a driver who stays seated, the first thing is to talk to them.
                    if (AtSeatedWindow(w)) return null;
                    return "out";
                case "armed":
                    return "drop";
                case "reaching":
                case "holding":
                    return "hands";
                case "exiting":
                case "standing":
                    // "Show me your hands" is for when something looks wrong. A calm driver who stepped out
                    // because you asked gets talked to; the talk line (why, license...) comes first instead.
                    return ThreatShown(w) ? "hands" : null;
                case "hands_up":
                    if (HandsUp.Wanting(w)) return "hands";
                    // Hands behind him already: there is nothing left to order, only the cuffs.
                    return d.handsBehind ? (Interactions.CanCuff(w) ? "cuff" : null) : "ground";
                case "kneeling":
                case "prone":
                case "tased":
                    if (Interactions.CanCuff(w)) return "cuff";
                    return d.state == "kneeling" ? "ground" : "behind";
                case "struggling":
                    return Interactions.CanCuff(w) ? "cuff" : "ground";
                case "rising":
                    return "ground";
                case "flee":
                    return "stop";
                case "cuffed":
                    return searched ? null : "search";
                case "down":
                    return d.wounded && !w.proc.emsCalled && !d.aided ? "ems" : null;
            }
            return null;
        }

        /// <summary>Seated tells that are about what his hands are doing (they replace "hands on the wheel").</summary>
        internal static readonly List<string> HAND_TELLS = new List<string> { "grip", "drift", "film", "eat" };

        /// <summary>What his hands are doing at the window. Everyone starts with "hands on the wheel"; the tell says if not.</summary>
        internal static string SeatHandsCue(Driver d)
        {
            var k = DriverPersonality.SeatTellKind(d);
            return Js.Truthy(k) && HAND_TELLS.Contains(k) ? SharedPersonality.SEAT_TELL_CUE[k] : "hands on the wheel";
        }

        /// <summary>What the officer can see: shown in the hint bar. Never the hidden numbers.</summary>
        internal static List<string> VisibleCuesNow(World w)
        {
            var t = CiviliansTarget.CommandTarget(w);
            if (t.kind == "civilian") return CivCues(t.civ);
            var d = w.driver;
            var m = d.mood;
            var @out = new List<string>();
            if (d.state == "in_car") @out.Add("in vehicle");
            if (d.gunOut) @out.Add("GUN");
            else if (d.knifeOut) @out.Add("KNIFE");
            else if (d.phoneOut) @out.Add("object in hand");
            else if (d.state == "reaching") @out.Add("reaching");
            else if (d.state == "hands_up") @out.Add(d.handsBehind ? "hands behind back" : "hands up");
            else if (d.handsBehind && (d.state == "kneeling" || d.state == "prone")) @out.Add("hands behind back");
            else if (d.state == "in_car" && AtSeatedWindow(w)) @out.Add(SeatHandsCue(d));
            else if (d.state == "standing" || d.state == "exiting" || d.state == "in_car")
                @out.Add("hands not visible");
            if (d.state == "kneeling") @out.Add("kneeling");
            if (d.state == "prone" || d.state == "tased") @out.Add("on the ground");
            if (d.state == "struggling") @out.Add("fighting to get up");
            if (d.state == "rising") @out.Add(d.grab == true ? "going for the weapon" : "getting up");
            if (d.state == "flee") @out.Add("running");
            if (d.state == "cuffed") @out.Add("cuffed");
            if (d.state == "down") @out.Add(d.hp > 0 ? "injured" : "not moving");
            // A seated tell that is not about his hands (a glance, a look at the time).
            var seat = DriverPersonality.SeatTellKind(d);
            if (d.state == "in_car" && Js.Truthy(seat) && !HAND_TELLS.Contains(seat))
                @out.Add(SharedPersonality.SEAT_TELL_CUE[seat]);
            // A tell, for as long as it shows: the officer reads it, never the hidden truth.
            if (d.tell != null) @out.Add(DialogueTalk.TELL_CUE[d.tell.kind]);
            if (d.state != "down" && d.state != "cuffed" && d.state != "tased" && d.state != "struggling")
            {
                if (d.temper.kind == "drunk") @out.Add("unsteady");
                else if (m.panic > 60) @out.Add("panicking");
                else if (m.anger > 55) @out.Add("agitated");
                else if (m.anger < 25 && m.panic < 25) @out.Add("calm");
            }
            return @out;
        }

        /// <summary>Lines that just became worth saying because of what the person answered (gone after a few seconds).</summary>
        internal static List<string> FollowUpsNow(World w)
        {
            var d = w.driver;
            var story = d.story != null
            && w.t < d.followQUntil
                ? d.followQ.FindAll(id => !d.askedQ.Contains(id)).ConvertAll(id => $"ask:{id}")
                : new List<string>();
            return new List<string>(story) { Js.Spread(FixedFollowUps(w)) };
        }

        internal static List<string> FixedFollowUps(World w)
        {
            if (w.t >= w.proc.followUntil) return new List<string>();
            var talk = TalkFor(w);
            var radio = RadioFor(w);
            return w.proc.followUps.FindAll(
                id =>
                {
                    var g = Commands.COMMANDS[id].group;
                    if (g == "talk") return talk.Contains(id);
                    if (g == "radio") return radio.Contains(id);
                    return true;
                }
            );
        }

        /// <summary>The question worth asking next: calm them first if they look worked up, else the first one not yet asked.</summary>
        internal static string NextQuestion(World w)
        {
            var d = w.driver;
            if (!DialogueTalk.TALKABLE.Contains(d.state)) return null;
            // Face down or on his knees and not yet cuffed: finish that first. Small talk can wait.
            if (d.state == "prone" || d.state == "kneeling" || w.incident.real == null && Hurt(w)) return null;
            if (d.story != null)
            {
                var worked = d.mood.anger > 55
                || d.mood.panic > 60;
                if (worked && TalkFor(w).Contains("calm") && !w.proc.asked.Contains("calm")) return "calm";
                var q = OpenQuestions(w).At(0);
                if (Js.Truthy(q)) return $"ask:{q}";
            }
            var talk = TalkFor(w);
            var worked1 = d.mood.anger > 55 || d.mood.panic > 60;
            if (worked1 && talk.Contains("calm")) return "calm";
            return talk.Find(id => id != "calm" && id != "arrest" && !w.proc.asked.Contains(id) && LineFits(w, id));
        }

        /// <summary>Somebody is lying there hurt, this call has a medical radio, and it has not been used.</summary>
        internal static bool NeedsMedics(World w)
        {
            if (w.proc.emsCalled || w.ems != null || !(w.incident.radio ?? RADIO).Contains("ems")) return false;
            var id = EmsPatient.PickPatient(w);
            return id != null && EmsPatient.Lying(w, id);
        }

        /// <summary>
        /// The short list under the crosshair (at most 4): the best line first (what a tap of Q says),
        /// then anything the last answer opened up, then what else fits the moment. Scrolling picks one.
        /// </summary>
        internal static List<string> QuickLinesNow(World w)
        {
            var @out = new List<string>();
            // (All five for somebody stopped on the street: the ticket was nowhere to be seen.)
            var most = w.opts.patrol == true ? StreetWork.CHOICES.Count : 4;
            void Add(string id)
            {
                if (Js.Truthy(id) && @out.Count < most && !@out.Contains(id) && (IsAsk(id) || CommandEnabled(w, id)))
                    @out.Add(id);
            }
            // Between calls: whoever has been stopped on the street.
            if (w.officer.alive && w.opts.patrol == true) foreach (var id in StreetWork.Offers(w)) Add(id);
            if (!w.officer.alive || w.opts.patrol == true) return @out;
            // Somebody is on the ground hurt and nobody is coming for them: that goes on top, under a witness's (Eric,
            // Dec 26: "need EMS option quicker").
            var medics = NeedsMedics(w) && CommandEnabled(w, "ems");
            // A scene script is in charge: its choices, and nothing while people are talking.
            if (SceneRules.SceneHolds(w))
            {
                var offers = SceneRules.SceneOffers(w).ConvertAll(c => $"ask:{c.id}");
                return medics ? new List<string>(offers) { "ems" }.Slice(0, 4) : offers;
            }
            var target = CiviliansTarget.CommandTarget(w);
            // A bystander who saw what happened: ask them first.
            if (target.kind == "civilian" && DialogueTalk.CanAskWitness(w, target.civ)) Add("ask:witness");
            if (medics) Add("ems");
            Add(SmartDefault(w));
            if (target.kind == "civilian")
            {
                CIV_ORDERS.ForAll(Add);
                return @out;
            }
            // They asked the officer something: the quick answers, while the question is open.
            DialogueUnasked.BackAnswers(w).ForAll(
                (_, i) =>
                {
                    Add($"ask:back:{Js.Str(i)}");
                }
            );
            var replying = w.floor.exchange != null || w.floor.remark != null && w.t <= w.floor.remark.end + 18;
            if (replying) DialogueCheckin.CheckinLines(w).ForAll(Add);
            // A lie the evidence just caught out is the most interesting thing to say.
            if (DialogueTalk.TALKABLE.Contains(w.driver.state))
            {
                DialogueTalk.CallOuts(w).ForAll(
                    f =>
                    {
                        Add($"ask:callout:{f.id}");
                    }
                );
            }
            // What the stop is waiting on, then what the last answer opened up.
            Add(DialogueOnekey.StopNext(w));
            FollowUps(w).ForAll(Add);
            // They just gave something away: press them.
            if (w.driver.tell != null && w.driver.story?.facts.Exists(f => f.said) == true) Add("ask:accuse");
            if (Interactions.CanCuff(w)) Add("cuff");
            if (Commands.CanSearch(w)) Add("search");
            // On a traffic stop: the laptop in the patrol car, then the quiet ways to end it.
            if (StopRules.IsStop(w)) Add("laptop");
            Add(NextQuestion(w));
            if (StopRules.IsStop(w) && StopRules.HasLicense(w))
            {
                if (w.driver.story?.facts.Exists(f => f.id == "drinking" && f.said) == true) Add("sobriety");
                Add("warn");
                Add("ticket");
            }
            AvailableOrders(w).ForAll(Add);
            // Keep the established one-key default. Optional small talk is also on the full wheel.
            if (!replying && (w.incident.real != null || !PastTalk(w)))
            {
                foreach (var id in DialogueCheckin.CheckinLines(w))
                {
                    if (@out.Count == 4) @out.Put(3, id);
                    else Add(id);
                }
            }
            return @out;
        }

        /// <summary>availableOrders, for the suspect the officer is facing on a call with more than one.</summary>
        public static List<string> AvailableOrders(World w)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => AvailableOrdersNow(w));
        }

        /// <summary>targetName, for the suspect the officer is facing on a call with more than one.</summary>
        public static string TargetName(World w)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => TargetNameNow(w));
        }

        /// <summary>commandEnabled, for the suspect the officer is facing on a call with more than one.</summary>
        public static bool CommandEnabled(World w, string id)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => CommandEnabledNow(w, id));
        }

        /// <summary>smartDefault, for the suspect the officer is facing on a call with more than one.</summary>
        public static string SmartDefault(World w)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => SmartDefaultNow(w));
        }

        /// <summary>visibleCues, for the suspect the officer is facing on a call with more than one.</summary>
        public static List<string> VisibleCues(World w)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => VisibleCuesNow(w));
        }

        /// <summary>storyLines, for the suspect the officer is facing on a call with more than one.</summary>
        public static List<string> StoryLines(World w)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => StoryLinesNow(w));
        }

        /// <summary>followUps, for the suspect the officer is facing on a call with more than one.</summary>
        public static List<string> FollowUps(World w)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => FollowUpsNow(w));
        }

        /// <summary>quickLines, for the suspect the officer is facing on a call with more than one.</summary>
        public static List<string> QuickLines(World w)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => QuickLinesNow(w));
        }

        /// <summary>The short label for a quick-list or Talk-page line, about the suspect the officer is facing.</summary>
        public static string LineLabel(World w, string id)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => LineLabelNow(w, id));
        }

        /// <summary>What the officer would say for a line, about the suspect the officer is facing.</summary>
        public static string LineText(World w, string id)
        {
            return Suspects.AsSuspect(w, Suspects.TargetSuspect(w), () => LineTextNow(w, id));
        }
    }
}
