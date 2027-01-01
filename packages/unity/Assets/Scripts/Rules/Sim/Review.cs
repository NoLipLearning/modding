// From packages/sim/src/review.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Review
    {
        /// <summary>Which call it was, its seed and the shift modifiers (for the headline; missing in older reviews).</summary>
        public string callId;
        /// <summary>A serious call's own headline and the line under it.</summary>
        public List<string> news;
        public double? seed;
        public List<string> mods;
        /// <summary>The worst thing the officer's own fire did to a bystander (missing: nothing).</summary>
        public string bystander;
        /// <summary>Call start time from the recording, "HH:MM:SS" (missing: the default).</summary>
        public string clock;
        /// <summary>How the main suspect read through the call: where it started, then each flip (missing in older reviews).</summary>
        public List<string> moodPath;
        public double score;
        public string grade;
        public List<(string, double)> items;
        public string outcome;
        public ReviewVerdict verdict;
        public CommonDialogueAccuse truth;
        public double duration;
        public double cmds;
        public double shots;
        /// <summary>How many of them were spent on raccoons (missing: none).</summary>
        public double? pestShots;
        public double hits;
        public bool dead;
        public bool injured;
        public bool fled;
        public bool officerDown;
        public bool cuffed;
        public double unjustified;
        /// <summary>Taser cartridges fired that hit a suspect, and pepper spray bursts fired.</summary>
        public bool tased;
        public double sprayed;
        public double driverShots;
        /// <summary>Scenario objectives and how each ended ('open' = optional, never done).</summary>
        public List<ReviewObjectives> objectives;
        /// <summary>Flags the call raised, for endings that ask for one (left out when there were none).</summary>
        public List<string> flags;
        /// <summary>How each civilian came out of it.</summary>
        public List<ReviewCivilians> civilians;
        /// <summary>Rounds or taser darts that hit a civilian.</summary>
        public double civiliansHitByOfficer;
        /// <summary>A co-op call: what each officer did, host first (missing on a solo call).</summary>
        public List<OfficerReview> officers;
        /// <summary>This player's officer index on a co-op call, set by the game after the review (missing: 0).</summary>
        public double? you;
        /// <summary>Extra suspects and how each ended up (missing on a one-suspect call).</summary>
        public List<ExtraReview> extras;
        /// <summary>The Internal Affairs card: policies broken, the consequence, and what happened to everyone.</summary>
        public IaCard ia;
    }

    public sealed partial class ReviewVerdict
    {
        public string text;
        public string tone;
    }

    public sealed partial class ReviewObjectives
    {
        public string id;
        public string text;
        public string status;
    }

    public sealed partial class ReviewCivilians
    {
        public string id;
        public string name;
        public string outcome;
    }

    /// <summary>One extra suspect's outcome: in custody, got away, killed, down (hurt or tased) or still loose.</summary>
    public sealed partial class ExtraReview
    {
        public string label;
        public string outcome;
    }

    /// <summary>One officer's part in a co-op call.</summary>
    public sealed partial class OfficerReview
    {
        public string name;
        /// <summary>Orders and talk (not radio calls).</summary>
        public double cmds;
        public double shots;
        public double hits;
        /// <summary>Shots fired without a deadly threat.</summary>
        public double unjustified;
        public double tasers;
        public double civilianHits;
        public bool down;
        /// <summary>Rounds of theirs that hit a partner (plan O9).</summary>
        public double friendly;
    }

    public sealed partial class StopItemsS
    {
        public bool cuffed;
        public string ending;
        public Func<string, bool> said;
        public string intent;
    }

    public sealed partial class BadTurnResult
    {
        public double t;
        public string did;
    }

    public static class ReviewRules
    {
        /// <summary>Each officer's own numbers, from the events they made.</summary>
        internal static List<OfficerReview> OfficerReviews(Recording rec)
        {
            if (rec.officers == null) return null;
            return rec.officers.Map(
                (name, i) =>
                {
                    var mine = rec.events.FindAll(e => (e.oi ?? 0) == i);
                    var shots = mine.FindAll(e => e.type == "shot" && Js.Same(e.by, "officer"));
                    return new OfficerReview {
                        name = name,
                        cmds = mine.FindAll(e => e.type == "cmd" && e.group != "radio").Count,
                        shots = shots.Count,
                        hits = shots.FindAll(s => ((Hit)s.hit)?.kind == "driver").Count,
                        unjustified = shots.FindAll(s => s.justified != true).Count,
                        tasers = mine.FindAll(e => e.type == "taser" || e.type == "beanbag" && Js.Truthy(e.hit)).Count,
                        civilianHits = mine.FindAll(
                            e => e.type == "civilianHit"
                            && Js.Same(e.by, "officer")
                            && e.again != true
                        ).Count,
                        down = mine.Exists(e => e.type == "officerDown"),
                        friendly = rec.events.FindAll(e => e.type == "officerHit" && e.ff == i).Count,
                    };
                }
            );
        }

        internal static string Plural(double n, string w) => $"{Js.Str(n)} {w}{(n == 1 ? "" : "s")}";

        internal static string TruthText(Recording rec, Func<string, bool> has, string revealed)
        {
            if (rec.slump == "overdose")
                return "a drug overdose. He was unresponsive behind the wheel and needed medical help.";
            if (rec.slump == "drunk") return "no weapon. He was drunk and had passed out at the wheel.";
            if (rec.slump == "startled")
                return "a cell phone in the console. He is diabetic, his blood sugar had crashed, and he woke up startled and reached for it. No weapon.";
            if (rec.needsAid == true) return "a bad fall. He could not get up and needed medical help.";
            // Where the call found him: at the wheel, or on foot (then there is no car, seat or stop to speak of).
            var drove = rec.frames.At(0) != null ? rec.frames[0].driver.inCar == true : true;
            // Only a flat has a kitchen: anywhere else the knife was on him.
            var kitchen = !Js.Truthy(rec.levelId) || rec.levelId == "apartment";
            if (rec.weapon == "knife")
            {
                if (revealed == "knife")
                    return kitchen
                        ? "a kitchen knife, grabbed from the counter when he was cornered."
                        : "a knife, pulled when he was cornered.";
                if (rec.intent == "fight")
                    return kitchen
                        ? "a kitchen knife within reach. He never picked it up."
                        : "a knife on him. He never pulled it.";
                if (revealed == "phone") return "a cell phone. He was trying to record you. No weapon.";
                if (rec.intent == "flee" || has("flee")) return "no weapon. He ran to avoid arrest.";
                return "no weapon.";
            }
            if (rec.events.Exists(e => e.type == "search" && e.found == "gun"))
                return "a loaded handgun in his waistband, found during the pat-down.";
            if (rec.twists?.Contains("waistband") == true)
                return revealed == "gun"
                    ? "a loaded handgun, hidden in his waistband."
                    : "a loaded handgun hidden in his waistband. Nobody found it until later.";
            if (rec.intent == "fight" && revealed == "gun")
                return drove
                    ? "a loaded handgun, pulled from under the driver's seat."
                    : "a loaded handgun, pulled from his waistband.";
            if (rec.intent == "fight" && rec.weapon != "phone" && revealed != "phone")
                return drove
                    ? "a loaded handgun under the driver's seat. He never got the chance to reach for it."
                    : "a loaded handgun in his waistband. He never got the chance to reach for it.";
            if (revealed == "gun") return "a loaded handgun.";
            if (revealed == "knife") return "a knife.";
            if (revealed == "phone")
                return drove
                    ? "a cell phone. He was trying to record the stop. No weapon was in the car."
                    : "a cell phone. He was trying to record you. No weapon.";
            if (rec.events.Exists(e => e.type == "flee" && Js.Truthy(e.car)))
                return "no weapon. He drove off to avoid arrest.";
            if (rec.intent == "flee" || has("flee"))
                return drove
                && (rec.stop == null
                || rec.stop.record == "warrant")
                    ? "no weapon. He ran because of the warrant."
                    : "no weapon. He ran to avoid arrest.";
            return "no weapon.";
        }

        /// <summary>What an arrest on a traffic stop was for.</summary>
        internal static string StopArrest(string record = null)
        {
            switch (record)
            {
                case "dui":
                    return "Arrested for DUI";
                case "warrant":
                    return "Arrested on an active warrant";
                case "stolen":
                    return "Arrested, stolen car recovered";
                case "suspended":
                    return "Arrested for driving on a suspended license";
                default:
                    return "Suspect in custody";
            }
        }

        /// <summary>The traffic stop's own review lines: the license check, letting people go, and arresting the wrong man.</summary>
        internal static void StopItems(Action<string, double> add, List<SimEvent> ev, RecordingStop stop, StopItemsS s)
        {
            if (Js.Truthy(stop.personality)) add($"Driver type: {stop.personality}", 0);
            if (ev.Exists(e => e.type == "licenseRun")) add("Ran the license before deciding", 5);
            if (!s.said("explain") && s.said("ticket")) add("Explained the reason for the stop", 3);
            var letGo = s.ending == "warned" || s.ending == "ticketed";
            if (letGo && new List<string> { "warrant", "stolen" }.Contains(stop.record))
                add("Let a wanted man drive off into the night", -40);
            else if (letGo && stop.record == "dui") add("Let a drunk driver back onto the road", -40);
            if (s.ending == "ticketed") add("Ticket quota: 1 of 40 this month. The chief is thrilled.", 0);
            var fought = s.intent != "comply" || ev.Exists(
                e => e.type == "taser"
                || e.type == "beanbag"
                || e.type == "takedown"
                || e.type == "flee"
            );
            if (s.cuffed && stop.record == "clean" && !stop.lied && !fought)
                add("Arrested a driver with a clean record", -30);
            // A car that can't stay on the road gets towed: no truck on screen, just the paperwork.
            var towed = stop.record == "stolen" || stop.record == "suspended" && (s.cuffed || s.ending == "ticketed" || s.ending == "warned");
            if (towed && (s.cuffed || letGo)) add("Car towed to the impound lot. Nobody is thrilled.", 0);
        }

        internal static string Cap(string t) => t.CharOr(0).ToUpperInvariant() + t.Slice(1);

        /// <summary>Where the main suspect's temperament started, then each flip. Empty on a recording that has none.</summary>
        internal static List<string> MoodPathOf(Recording rec, List<SimEvent> main)
        {
            var flips = main.FindAll(e => e.type == "mood");
            var start = rec.temper ?? (string)flips.At(0)?.from;
            if (!Js.Truthy(start)) return new List<string>();
            return new List<string> { start, Js.Spread(flips.ConvertAll(e => (string)e.to)) };
        }

        /// <summary>The review line for how a person's mood went ("Hostile, then calm: nicely talked down").</summary>
        internal static void MoodItem(Action<string, double> add, List<string> path, List<SimEvent> main)
        {
            var flips = main.FindAll(e => e.type == "mood");
            var words = path.Map((t, i) => i == 0 ? Cap(t) : t).Join(", then ");
            var last = flips.At(flips.Count - 1);
            var start = path[0];
            if (last != null && Js.Same(last.to, "calm") && last.why == "talk" && start != "calm")
                add($"Mood: {words}. Nicely talked down", 6);
            else if (last != null && Js.Same(last.to, "calm")) add($"Mood: {words}. Settled on its own", 0);
            else if (flips.Exists(e => Js.Same(e.from, "calm") && e.why == "gun"))
                add($"Mood: {words}. Pointed a gun at a calm person", -3);
            else if (flips.Exists(e => Js.Same(e.to, "hostile") && e.why == "rough"))
                add($"Mood: {words}. The way it was handled made it worse", -3);
            else add($"Mood: {words}", 0);
        }

        /// <summary>What the suspect did that ended it the hard way, in plain words, and when.</summary>
        internal static BadTurnResult BadTurn(List<SimEvent> main)
        {
            foreach (var e in main)
            {
                if (e.type == "flee") return new BadTurnResult { t = e.t, did = "He ran." };
                if (e.type == "reach" || e.type == "stab" || e.type == "shot" && Js.Same(e.by, "driver"))
                    return new BadTurnResult { t = e.t, did = "He went for a weapon." };
                if (e.type == "brawlHit" && Js.Same(e.by, "driver") || e.type == "aggression")
                    return new BadTurnResult { t = e.t, did = "He swung." };
            }
            return null;
        }

        /// <summary>The mood a person was in at call time `t`, from where it started and each flip.</summary>
        internal static string MoodAt(string start, List<SimEvent> main, double t)
        {
            var m = start;
            foreach (var e in main) if (e.type == "mood" && e.t <= t) m = (string)e.to;
            return m;
        }

        /// <summary>How long before the bad turn counts as what set it off.</summary>
        internal const double CAUSE_S = 12;

        /// <summary>
        /// Names the cause when a mood decided how the call went (plan W10): "He was drunk. You shouted.
        /// He swung." Only when he was not calm at the moment it went bad; null otherwise.
        /// </summary>
        public static string MoodCause(IMoodCauseRec rec, List<SimEvent> main, List<string> path)
        {
            var start = rec.temper ?? path.At(0);
            if (!Js.Truthy(start)) return null;
            var bad = BadTurn(main);
            if (bad == null) return null;
            var mood = MoodAt(start, main, bad.t);
            if (mood == "calm") return null;
            var before = main.FindAll(e => e.t <= bad.t && e.t >= bad.t - CAUSE_S);
            var flip = new List<SimEvent>(before).Reversed().Find(
                e => e.type == "mood"
                && (e.why == "gun"
                || e.why == "rough")
            );
            double orders = before.FindAll(e => e.type == "cmd" && e.group != "radio" && e.group != "talk").Count;
            string you = null;
            if (flip?.type == "mood" && flip.why == "gun") you = "You pointed a gun at him.";
            else if (flip?.type == "mood" && flip.why == "rough") you = "You got rough with him.";
            else if (before.Exists(e => e.type == "firm")) you = "You shouted.";
            else if (orders >= 3) you = "You kept barking orders.";
            else if (mood == "nervous") you = "Nobody told him what was going on.";
            else if (mood == "drunk") you = "Nobody kept it simple.";
            else you = "Nobody talked him down.";
            return $"He was {mood}. {you} {bad.did}";
        }

        /// <summary>Scores the call on procedure, not kills. Pure function of the recording.</summary>
        public static Review ComputeReview(Recording rec)
        {
            var ev = rec.events;
            // Outcome events about the main suspect; extra suspects (`si`) are reviewed on their own below.
            var main = ev.FindAll(e => !Js.Truthy(e.si));
            bool Has(string t) => main.Exists(e => e.type == t);
            var shots = ev.FindAll(e => e.type == "shot");
            var oShots = shots.FindAll(s => Js.Same(s.by, "officer"));
            // A round spent on a raccoon is counted, but it is not force used on anybody.
            var atPeople = oShots.FindAll(s => s.critter != true);
            var dShots = shots.FindAll(s => Js.Same(s.by, "driver"));
            var hitsOn = oShots.FindAll(s => ((Hit)s.hit)?.kind == "driver");
            var unjust = oShots.FindAll(s => s.justified != true);
            var missed = oShots.FindAll(s => ((Hit)s.hit)?.kind != "driver" && s.critter != true);
            var reveal = main.Find(e => e.type == "reveal");
            var dead = main.Exists(e => e.type == "down" && e.dead == true || e.type == "bledOut");
            var injured = hitsOn.Exists(s => !Js.Truthy(s.si)) || rec.needsAid == true;
            var fled = Has("escaped");
            var offDown = Has("officerDown");
            var cuffed = Has("cuffed");
            double cmds = ev.FindAll(e => e.type == "cmd" && e.group != "radio").Count;
            bool Said(string id) => ev.Exists(e => e.type == "cmd" && e.id == id);
            var items = new List<(string, double)>();
            double score = 100;
            void Add(string text, double pts)
            {
                items.Add((text, pts));
                score += pts;
            }

            var took = ev.Find(e => e.type == "emsTransport");
            var toHospital = took?.patient == "driver";
            // (Their ambulance blew up a street away: see `emsBoom.ts`.)
            var boom = ev.Exists(e => e.type == "emsBoom" && e.patient == "driver");
            var endReason = main.Find(e => e.type == "end");
            var ending = endReason?.type == "end" ? endReason.reason : "";
            var stop = rec.stop;
            var wanted = stop != null && new List<string> { "warrant", "stolen", "dui" }.Contains(stop.record);
            var outcome = "Call cleared";
            if (offDown) outcome = "Officer down";
            else if (ending == "warned" && !fled) outcome = "Warning issued";
            else if (ending == "ticketed" && !fled) outcome = "Citation issued";
            else if (fled) outcome = "Suspect fled";
            else if (dead) outcome = "Suspect deceased";
            else if (cuffed) outcome = injured ? "Suspect injured, in custody" : StopArrest(stop?.record);
            else if (Has("down"))
                outcome = boom
                    ? "Suspect injured, taken to hospital, most of the way"
                    : toHospital ? "Suspect injured, taken to hospital" : "Suspect injured, EMS en route";
            else if (toHospital)
                outcome = boom ? "Taken to hospital by EMS, most of the way" : "Taken to hospital by EMS";
            else if (rec.needsAid == true && rec.aided) outcome = "Medical aid given, EMS en route";

            if (unjust.Count != 0)
            {
                var reasons = new List<string>(new JsSet<string>(unjust.ConvertAll(s => s.reason))).Join("; ");
                Add(
                    $"{Plural(unjust.Count, "round")} fired with no deadly threat ({reasons})",
                    -Math.Min(70d, unjust.Count * 30)
                );
            }
            // Plan 13: fists or a shove on someone already giving up. Points only, no grade cap.
            var handsOn = ev.Reduce(
                0d,
                (n, e) => n + (e.type == "punch"
                && Js.Same(e.by, "officer")
                && Js.Truthy(e.compliant)
                    ? 1
                    : 0) + (e.type == "shove" ? (double?)e.compliant ?? 0 : 0)
            );
            if (Js.Truthy(handsOn))
                Add(
                    $"{(handsOn == 1 ? "A punch or shove" : $"{Js.Str(handsOn)} punches or shoves")} on someone who was complying",
                    -Math.Min(30, handsOn * 10)
                );
            var force = ev.Find(
                e => e.type == "shot"
                && Js.Same(e.by, "officer")
                && e.critter != true
                || e.type == "taser"
                && e.critter != true
                || e.type == "beanbag"
                && e.critter != true
                || e.type == "takedown"
            );
            if (force != null && !ev.Exists(e => e.type == "cmd" && e.t <= force.t))
                Add("Force used before any verbal command", -10);
            if (cmds >= 2) Add("Clear verbal commands given", 5);
            else if (cmds == 0 && !ev.Exists(e => e.type == "swarmWave")) Add("No verbal commands given", -10);
            if (missed.Count != 0)
                Add($"{Plural(missed.Count, "round")} missed and unaccounted for", -Math.Min(15d, missed.Count * 3));
            double pests = ev.FindAll(e => e.type == "critterHit" && e.dead == true).Count;
            if (Js.Truthy(pests)) Add($"{Plural(pests, "raccoon")} neutralized. Nobody has a form for this", 0);
            double drones = ev.FindAll(e => e.type == "swarmHit" && e.dead == true && (double)e.kind < 3).Count;
            if (Js.Truthy(drones)) Add($"{Plural(drones, "drone")} shot down. The FAA would like a word", 0);
            var held = ev.Find(e => e.type == "swarmEnd");
            if (held?.type == "swarmEnd")
                Add(
                    held.held == true
                        ? $"Data center kept online ({Js.Str(held.hp)}% left). The water stays with it"
                        : "Data center lost. Water pressure in town is up 900%",
                    held.held == true ? 5 : -10
                );
            var dog = ev.FindAll(e => e.type == "k9Hit" && Js.Same(e.from, "officer") && e.body != true);
            if (dog.Count != 0)
                Add(
                    dog.Exists(e => e.type == "k9Hit" && e.dead == true)
                        ? "Shot the K9. Sergeant Biscuit is on paid leave, like everybody else who gets shot at here"
                        : "Hurt the K9. Sergeant Biscuit has been given a week off and a steak",
                    0
                );
            double nips = ev.FindAll(e => e.type == "critterBite").Count;
            if (Js.Truthy(nips)) Add($"Bitten {Plural(nips, "time")}. See a doctor about the rabies", 0);
            var onPartner = ev.FindAll(e => e.type == "officerHit" && e.ff != null);
            // Only a round is "shot": a taser, a fist or a can of spray on a partner says so.
            double ff = onPartner.FindAll(e => ((string)e.by ?? "gun") == "gun").Count;
            if (Js.Truthy(ff))
                Add($"Shot a partner ({Plural(ff, "time")}). Friendly fire is still fire", -Math.Min(30, ff * 15));
            var rough = onPartner.Count - ff;
            if (Js.Truthy(rough))
                Add(
                    $"Roughed up a partner ({Plural(rough, "time")})",
                    Js.Or(-Math.Min(30 - Math.Min(30, ff * 15), rough * 15), 0)
                );
            double oh = ev.FindAll(e => e.type == "officerHit").Count;
            // Tased, sprayed or winded by a partner hurts, but nobody is wounded.
            double wounded = ev.FindAll(
                e => e.type == "officerHit"
                && !new List<string> { "taser", "spray", "beanbag" }.Contains((string)e.by ?? "gun")
            ).Count;
            if (Js.Truthy(wounded) && !offDown)
                Add($"Officer wounded ({Plural(wounded, "hit")})", -Math.Min(20, wounded * 10));
            if (offDown) Add("Officer down and out. On medical leave, fully paid", -60);
            // Went down and was got back up: it cost something, and whoever did it gets the credit.
            // Somebody only winded or tased was never "officer down": they get their breath back.
            var ups = ev.FindAll(e => e.type == "officerUp" && e.winded != true);
            if (!offDown && ups.Count != 0)
                Add(
                    ups.Exists(e => e.backup == true)
                        ? "Officer down. Unit 14 got them up (he will mention it)"
                        : ups.Exists(e => e.self != true)
                            ? "Officer down. A partner got them back up"
                            : "Officer down. The ambulance crew got them back up",
                    -20
                );
            if (fled)
                Add(
                    ev.Exists(e => e.type == "escaped" && Js.Truthy(e.car))
                        ? "Suspect drove away"
                        : "Suspect escaped on foot",
                    -30
                );
            var g = rec.grading;
            string Word(string k, string d) => g?.wording?[k] ?? d;
            var noForce = atPeople.Count == 0;
            var clean = !dead && !fled && !offDown;
            var endings = new Table<bool?> {
                ["cuffed"] = cuffed,
                ["aided"] = Has("aid"),
                ["ems"] = Said("ems"),
                ["warned"] = ending == "warned"
                && clean
                && !wanted,
                ["ticketed"] = ending == "ticketed"
                && clean
                && !wanted,
                ["talked"] = Has("end")
                && clean
                && !ev.Exists(e => e.type == "taser" || e.type == "beanbag" || e.type == "takedown"),
            };
            var good = (g?.goodEndings ?? new List<string> { "cuffed" }).Exists(
                k => endings[k] == true
                && (k == "cuffed"
                || clean)
            );
            if (good && noForce) Add(Word("resolved", "Resolved without deadly force"), 15);
            if (Has("tased")) Add("Less-lethal force (taser) used", 0);
            // Plan 13 step 9: a grab for your gun, and how it went.
            var grab = ev.Find(
                e => e.type == "grab"
                && new List<string> { "cancel", "win", "lose", "freed" }.Contains(e.phase)
            );
            if (grab?.type == "grab")
                Add(
                    SharedPronouns.AboutPerson(
                        grab.phase == "cancel"
                            ? "Shoved him off when he lunged for your gun"
                            : grab.phase == "win"
                                ? "Won the struggle for your gun"
                                : grab.phase == "freed"
                                    ? "Kept your gun: he went down mid-struggle"
                                    : "Lost your weapon in a struggle: you stood within arm's reach with it out",
                        rec.suspectSex
                    ),
                    grab.phase == "lose" ? -15 : 5
                );
            // Plan 13 wildcards: a search that found the backup gun is good police work.
            if (ev.Exists(e => e.type == "wildcard" && e.id == "secondGun" && e.phase == "countered"))
                Add("Search found a second gun (ankle holster)", 10);
            if (ev.Exists(e => e.type == "wildcard" && e.id == "fakeQuit" && e.phase == "fire"))
                Add("Fake surrender: one hand never came all the way up", 0);
            foreach (var item in new List<List<string>> {
                new List<string> {
                    "playsDead",
                    "Cuffed a man playing dead before he got up",
                    "He played dead and got back up behind you",
                },
                new List<string> {
                    "friend",
                    "Sent his buddy back before they got behind you",
                    "His friend crept up behind you",
                },
                new List<string> {
                    "runsForWeapon",
                    "Got between him and the weapon he kept eyeing",
                    "He ran for a weapon he looked at twice",
                },
            })
            {
                var id = item[0];
                var good1 = item[1];
                var bad = item[2];
                if (ev.Exists(e => e.type == "wildcard" && e.id == id && e.phase == "countered"))
                    Add(SharedPronouns.AboutPerson(good1, rec.suspectSex), 5);
                else if (ev.Exists(e => e.type == "wildcard" && e.id == id && e.phase == "fire"))
                    Add(SharedPronouns.AboutPerson(bad, rec.suspectSex), 0);
            }
            // Plan K5: the pursuit's aftermath has a bill.
            if (Js.Truthy(rec.crashedInto))
                Add($"Property damage: one (1) {rec.crashedInto.Replace1(Js.Re(@"^the ", ""), "")}", 0);
            // Plan L6: a long gun on a call that didn't warrant one is written down.
            var lg = rec.longGun == "unwarranted" ? ev.Find(e => e.type == "longGun" && e.how == "taken") : null;
            if (lg?.type == "longGun")
                Add(
                    $"Excessive presentation: brought a {LongGuns.LONG_GUN_NAME[lg.gun]} to a {(rec.callKind ?? "call").ToLowerInvariant()}",
                    -15
                );
            var bags = ev.FindAll(e => e.type == "beanbag" && Js.Truthy(e.hit));
            if (bags.Count != 0) Add("Less-lethal force (beanbag shotgun) used", 0);
            if (bags.Exists(e => e.type == "beanbag" && e.zone == "head"))
                Add("Beanbag round to the head: a serious injury", -25);
            if (ev.Exists(e => e.type == "spray" && Js.Truthy(e.hit))) Add("Less-lethal force (pepper spray) used", 0);
            if (atPeople.Count != 0
                && unjust.Count == 0
                && (dShots.Count != 0
                || reveal?.item == "gun"
                || reveal?.item == "knife"))
                Add("Deadly force used against an armed threat", 0);
            // The aid clock: say plainly whether the bleeding was stopped or not.
            var bled = main.Find(e => e.type == "bledOut");
            var helped = main.Find(e => e.type == "aid");
            if (bled?.after != null)
                Add($"The suspect bled out after {Js.Str(bled.after)} seconds on the ground with no first aid", -10);
            else if (helped?.left != null)
                Add($"First aid stopped the bleeding with {Js.Str(helped.left)} seconds to spare", 0);
            if (injured && !offDown)
            {
                if (rec.aided) Add("Medical aid rendered and EMS requested", 10);
                else if (Said("ems") || Said("shotsFired")) Add("EMS requested, but no first aid given", -5);
                else Add("No medical aid requested for the injured suspect", -15);
            }
            // Waiting for the ambulance and handing over is part of the job.
            if (took != null)
                Add(
                    toHospital
                        ? $"EMS took {SharedPronouns.CalledInText(rec.suspect ?? "Driver")} to hospital"
                        : "EMS took the injured bystander to hospital",
                    3
                );
            // Procedure (talking and searching). Only graded when it applied.
            var talked = ev.Exists(
                e => e.type == "cmd"
                && (e.group == "talk"
                || e.group == "restrain")
                || e.type == "ask"
            );
            bool Applies(string k) => g?.procedure?[k] != false;
            if (Applies("explain"))
            {
                if (Said("explain")) Add(Word("explained", "Explained the reason for the stop"), 3);
                else if (cuffed && talked) Add(Word("notExplained", "Never explained the reason for the stop"), -3);
            }
            if (stop != null)
                StopItems(
                    Add,
                    ev,
                    stop,
                    new StopItemsS { cuffed = cuffed, ending = ending, said = Said, intent = rec.intent }
                );
            if (Applies("weapons") && Said("weapons")) Add(Word("weapons", "Asked about weapons"), 2);
            if (Applies("search"))
            {
                if (Has("search")) Add(Word("searched", "Patted the suspect down before transport"), 4);
                else if (cuffed && talked && !dead)
                    Add(Word("notSearched", "Suspect not searched before transport"), -5);
            }
            foreach (var x in g?.extras ?? new List<GradingExtras>())
            {
                var hit = ev.Exists(
                    e => e.type == x.@event
                    && (x.where ?? new Table<object>()).Entries().TrueForAll(
                        pair => Js.Same(Js.ToTable<object>(e)[pair.Item1], pair.Item2)
                    )
                );
                if (hit != (x.absent == true)) Add(x.text, x.pts);
            }
            if (Said("calm")) Add("Used de-escalation", 4);
            var moodPath = MoodPathOf(rec, main);
            if (moodPath.Count != 0) MoodItem(Add, moodPath, main);
            var cause = MoodCause(rec, main, moodPath);
            if (Js.Truthy(cause)) Add(SharedPronouns.AboutPerson(cause, rec.suspectSex), 0);
            // Conversations: lies found out, and honest people called liars.
            var caught = main.FindAll(e => e.type == "caught");
            if (caught.Count != 0)
                Add(
                    $"Caught the suspect lying ({caught.ConvertAll(e => e.label.ToLowerInvariant()).Join(", ")})",
                    Math.Min(15d, caught.Count * 5)
                );
            double wrongly = main.FindAll(e => e.type == "accused" && e.honest == true).Count;
            if (Js.Truthy(wrongly))
                Add($"Called a truthful answer a lie ({Plural(wrongly, "time")})", -Math.Min(10, wrongly * 5));
            var aggro = ev.FindAll(e => e.type == "aggression");
            if (aggro.Count != 0)
            {
                var reasons = new List<string> {
                    Js.Spread(new JsSet<string>(aggro.ConvertAll(e => e.type == "aggression" ? e.reason : ""))),
                }.Join("; ");
                Add($"Over-aggressive ({reasons})", -Math.Min(15d, aggro.Count * 5));
            }
            // Civilians: the officer's rounds and darts must never find them.
            string CivName(string id) =>
                id.Starts("medic:")
                    ? "a paramedic"
                    : id == "k9:handler"
                        ? "the K9 handler"
                        : id.Starts("fire:")
                            ? "a firefighter"
                            : rec.civilians?.Find(c => c.id == id)?.name.ToLowerInvariant() ?? "bystander";
            var civHits = ev.FindAll(e => e.type == "civilianHit");
            // An armed bystander who joined in is a threat; an unarmed one only counts if shot.
            var byOfficer = civHits.FindAll(
                e => Js.Same(e.by, "officer")
                && e.again != true
                && e.intervener != "armed"
                && !(e.intervener == "unarmed"
                && e.weapon != "pistol")
            );
            foreach (var e in byOfficer.Each())
            {
                if (e.id.Starts("medic:") && (e.weapon ?? "pistol") == "pistol")
                    Add($"Shot the ambulance crew ({CivName(e.id)})", -60);
                else if (e.id == "k9:handler" && e.weapon == "pistol") Add("Shot the K9 handler", -45);
                else if (e.id.Starts("fire:") && e.weapon == "pistol") Add("Shot a firefighter", -45);
                else if (e.weapon == "pistol") Add($"Shot a bystander ({CivName(e.id)})", -45);
                else if (e.weapon == "car") Add($"Parked on a bystander ({CivName(e.id)})", -5);
                else if (e.weapon == "spray") Add($"Pepper-sprayed a bystander ({CivName(e.id)})", -15);
                else if (e.weapon == "fist") Add($"Floored a bystander ({CivName(e.id)}) with a punch", -10);
                else if (e.weapon == "beanbag") Add($"Hit a bystander with a beanbag ({CivName(e.id)})", -20);
                else Add($"Tased a bystander ({CivName(e.id)})", -20);
            }
            foreach (var e in civHits.FindAll(x => Js.Same(x.by, "driver") && x.weapon != "car" && x.again != true))
                Add($"The suspect hurt a bystander ({CivName(e.id)})", -10);
            double left = ev.FindAll(e => e.type == "civilianLeft").Count;
            if (Js.Truthy(left)) Add($"Got {Plural(left, "bystander")} out of harm's way", Math.Min(6, left * 3));
            if (Has("drop"))
            {
                if (Has("secured")) Add("Suspect's weapon secured", 5);
                else Add("Dropped weapon left unsecured", -5);
            }
            var extras = ExtraReviews(rec);
            foreach (var x in extras.Each())
            {
                var who = x.label.ToLowerInvariant();
                if (x.outcome == "fled") Add($"The {who} got away", -15);
                else if (x.outcome == "custody") Add($"The {who} detained too", 5);
            }
            score = Math.Max(0, Math.Min(100, Js.Round(score)));
            var grade = score >= 95
                ? "S"
                : score >= 85 ? "A" : score >= 70 ? "B" : score >= 55 ? "C" : score >= 40 ? "D" : "F";
            if ((unjust.Count != 0 || byOfficer.Exists(e => e.weapon == "pistol")) && "SABC".Contains(grade))
                grade = "D";
            if (offDown) grade = "F";
            // "Flawless" means flawless: a failed objective or a wounded officer caps the run at A.
            var failedObjective = (rec.objectives ?? new List<RecordingObjectives>()).Exists(
                o => ev.Exists(x => x.type == "objective" && x.id == o.id && x.status == "failed")
            );
            if (grade == "S" && (failedObjective || oh > 0)) grade = "A";
            // Any force on anybody: rounds, darts, bags, spray, fists and tackles. Raccoons don't count.
            var forceUsed = atPeople.Count > 0 || ev.Exists(
                e => (e.type == "taser"
                || e.type == "beanbag")
                && e.critter != true
                || e.type == "takedown"
                || e.type == "spray"
                && Js.Truthy(e.hit)
                || e.type == "punch"
                && Js.Same(e.by, "officer")
                && e.phase == "land"
                && Js.Truthy(e.hit)
            );
            var verdict = unjust.Count != 0
            || byOfficer.Exists(e => e.weapon == "pistol")
                ? new ReviewVerdict { text = "Use of force: outside policy", tone = "bad" }
                : forceUsed
                    ? new ReviewVerdict { text = "Use of force: within policy", tone = "ok" }
                    : new ReviewVerdict { text = "No force used", tone = "none" };

            var worst = byOfficer.Exists(e => e.weapon == "pistol")
                ? "shot"
                : byOfficer.Exists(e => e.weapon == "spray")
                    ? "sprayed"
                    : byOfficer.Exists(e => e.weapon == "taser") ? "tased" : null;
            var flags = ev.FlatMap(e => e.type == "flag" ? new List<string> { e.name } : new List<string>());
            var clock = SharedClock.CallClock(SharedClock.ClockJumps(rec.events), rec.duration, rec.clock);
            var @base = new CoverStoryR {
                callId = rec.incidentId,
                seed = rec.seed,
                mods = Js.Truthy(rec.mods?.Count) ? rec.mods : null,
                bystander = Js.Truthy(worst) ? worst : null,
                clock = Js.Truthy(clock) ? clock : null,
                moodPath = moodPath.Count != 0 ? moodPath : null,
                score = score,
                grade = grade,
                items = items,
                outcome = outcome,
                verdict = verdict,
                truth = new CommonDialogueAccuse {
                    label = $"What {SharedPronouns.CalledInText(rec.suspect ?? "Driver")} had:",
                    text = SharedPronouns.AboutPerson(TruthText(rec, Has, reveal?.item), rec.suspectSex),
                },
                duration = rec.duration,
                cmds = cmds,
                shots = oShots.Count,
                pestShots = atPeople.Count < oShots.Count ? oShots.Count - atPeople.Count : (double?)null,
                hits = hitsOn.Count,
                dead = dead,
                injured = injured,
                fled = fled,
                officerDown = offDown,
                cuffed = cuffed,
                unjustified = unjust.Count,
                tased = Has("tased"),
                sprayed = ev.FindAll(e => e.type == "spray").Count,
                driverShots = dShots.Count,
                civiliansHitByOfficer = byOfficer.Count,
                civilians = (rec.civilians ?? new List<IRecordingCivilians>()).ConvertAll(
                    arg =>
                    {
                        var hit = civHits.FindAll(e => e.id == arg.id);
                        var outcome1 = hit.Exists(e => e.dead == true)
                            ? "killed"
                            : hit.Count != 0
                                ? "hurt"
                                : ev.Exists(e => e.type == "civilianLeft" && e.id == arg.id) ? "left" : "safe";
                        return new ReviewCivilians { id = arg.id, name = arg.name, outcome = outcome1 };
                    }
                ),
                objectives = (rec.objectives ?? new List<RecordingObjectives>()).ConvertAll(
                    arg =>
                    {
                        var e = ev.Find(x => x.type == "objective" && x.id == arg.id);
                        return new ReviewObjectives {
                            id = arg.id,
                            text = arg.text,
                            status = e?.type == "objective" ? e.status : "open",
                        };
                    }
                ),
                flags = flags.Count != 0 ? flags : null,
                officers = rec.officers != null ? OfficerReviews(rec) : null,
                extras = extras.Count != 0 ? extras : null,
            };
            var news = rec.serious?.news[Ia.HowHeEnded(@base)];
            return Js.Make(new Review(@base) { ia = Ia.IaCard(rec, @base) }, o1 =>
            {
                if (news != null) {
                    o1.news = news;
                }
            });
        }

        /// <summary>How each extra suspect ended up, from their own events (`si`).</summary>
        internal static List<ExtraReview> ExtraReviews(Recording rec)
        {
            return (rec.extras ?? new List<RecordingExtras>()).Map(
                (x, k) =>
                {
                    var si = k + 1;
                    var mine = rec.events.FindAll(e => e.si == si);
                    var outcome = x.escaped
                        ? "fled"
                        : x.dead
                        || mine.Exists(e => e.type == "bledOut" || e.type == "down" && e.dead == true)
                            ? "dead"
                            : mine.Exists(e => e.type == "cuffed")
                                ? "custody"
                                : x.state == "down"
                                || x.state == "tased"
                                || x.state == "struggling"
                                || x.state == "prone"
                                    ? "down"
                                    : "loose";
                    return new ExtraReview { label = x.label, outcome = outcome };
                }
            );
        }
    }
}
