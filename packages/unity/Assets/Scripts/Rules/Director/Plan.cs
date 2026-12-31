// From packages/director/src/plan.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Freeze
    {
        public double t;
        public double hold;
        public string target;
        /// <summary>Whose (missing: the main suspect; 1 is the first of the others).</summary>
        public double? si;
        public string color;
        public string label;
        public string text;
        public FreezeOrbit orbit;
    }

    public sealed partial class FreezeOrbit
    {
        public double dist;
        public SimEvent shot;
    }

    /// <summary>A department-style ring drawn on the live footage around a person's hands or chest.</summary>
    public sealed partial class Highlight
    {
        public double t;
        public double dur;
        public string target;
        public double? si;
        public string color;
        public string label;
    }

    public sealed partial class VideoPlan
    {
        public double duration;
        /// <summary>The dispatch call, shown on black after the title card (missing when the call had no radio traffic).</summary>
        public VideoPlanDispatch dispatch;
        public List<Highlight> highlights;
        /// <summary>Scrub-bar tick marks and the chapter list.</summary>
        public List<Marker> markers;
        public List<Chapter> chapters;
        /// <summary>
        /// The highlight cut: stretches of footage jumped over (a quiet minute of standing around), so the
        /// video is the action and the talk that leads up to it, not the whole call in real time.
        /// </summary>
        public List<List<double>> skips;
        public List<List<double>> pursuit;
        /// <summary>Stretches played at SLOW_MO, the second or so before a freeze frame.</summary>
        public List<List<double>> slow;
        /// <summary>Stretches where the director cuts to the dashcam for a wide shot (used when the scene has a patrol car).</summary>
        public List<List<double>> dashCuts;
        /// <summary>
        /// Stretches worth a wide shot from a shop's security camera (plan V6): the shots, darts, stabs
        /// and runs. The player uses them only where the scene has a security camera with a clear view.
        /// </summary>
        public List<List<double>> secCuts;
        /// <summary>Co-op only: for each officer's own video, the stretches a partner's camera shows better (see partnerCams.ts).</summary>
        public List<List<CamCut>> camCuts;
        /// <summary>The one stretch shown from the K9's chest camera, when he had a moment on this call (see dogCam.ts).</summary>
        public List<double> dogCut;
        public VideoPlanIntro intro;
        public List<Freeze> freezes;
        public List<VideoPlanVoiceovers> voiceovers;
        public List<List<double>> windows;
        public List<string> summary;
        /// <summary>The department's closing press statement, a line per paragraph (plan V4).</summary>
        public List<string> press;
        /// <summary>The fake local-news clipping about the call, for the end card.</summary>
        public VideoPlanNews news;
        public VideoPlanIntro outro;
        public List<VideoPlanShots> shots;
        /// <summary>Call start time, "HH:MM:SS" (the camera clock); missing means the default 02:14:07.</summary>
        public string clock;
        /// <summary>Where a scene moved the time of day on (see `callClock`).</summary>
        public List<VideoPlanClockJumps> clockJumps;
    }

    public sealed partial class VideoPlanDispatch
    {
        public List<IncidentDispatch> lines;
        public double hold;
    }

    public sealed partial class VideoPlanIntro
    {
        public string text;
        public double hold;
    }

    public sealed partial class VideoPlanVoiceovers
    {
        public double t;
        public string text;
    }

    public sealed partial class VideoPlanNews
    {
        public string paper;
        public string headline;
        public string sub;
    }

    public sealed partial class VideoPlanShots
    {
        public double t;
        public string by;
    }

    public sealed partial class VideoPlanClockJumps
    {
        public double t;
        public string clock;
    }

    public sealed partial class Draft
    {
        public string label;
        public string text;
        public string color;
        public string target;
        /// <summary>Whose (missing: the main suspect; 1 is the first of the others).</summary>
        public double? si;
        public double t;
        public FreezeOrbit orbit;
    }

    public sealed partial class BuildAdaptivePlanOpts
    {
        public IEnumerable<string> avoid;
        public Level level;
    }

    public sealed partial class FirstSeenE
    {
        public double t;
        public double? si;
    }

    public sealed partial class HighlightCutResult
    {
        public List<List<double>> windows;
        public List<List<double>> skips;
    }

    public static class DirectorPlan
    {
        /// <summary>Slow-motion speed just before a freeze frame.</summary>
        public const double SLOW_MO = 0.35;

        internal const double SLOW_LEAD = 1;

        internal static readonly Table<List<string>> DOG_LINES = new Table<List<string>> {
            ["chase"] = DirectorDogCam.DOG_CHASE_LINES,
            ["find"] = DirectorDogCam.DOG_FIND_LINES,
            ["pet"] = DirectorDogCam.DOG_PET_LINES,
        };

        internal const string WHITE = "#ffffff";

        internal const string YELLOW = "#ffd34d";

        internal const string RED = "#ff3b30";

        /// <summary>Things happening: always in the cut, with a few seconds either side.</summary>
        internal static readonly List<string> ACTION = new List<string> {
            "exit",
            "reach",
            "reveal",
            "shot",
            "taser",
            "beanbag",
            "flee",
            "hide",
            "takedown",
            "cuffed",
            "down",
            "officerHit",
            "officerDown",
            "drop",
            "aid",
            "secured",
            "tased",
            "fall",
            "kneel",
            "twist",
            "search",
            "caught",
            "revived",
            "brawlHit",
            "escaped",
            "emsArrived",
            "emsTreat",
            "emsTransport",
            "emsBoom",
        };

        /// <summary>Talk: in the cut when it leads up to the action, opens the call, or fits the budget.</summary>
        internal static readonly List<string> TALK = new List<string> { "cmd", "speak", "radio", "ask" };

        /// <summary>Seconds of footage the cut aims for (freeze frames, title and summary come on top).</summary>
        public const double CUT_TARGET_S = 40;

        /// <summary>The title card is up this long at most; the narrator finishes the briefing over the first footage.</summary>
        public const double INTRO_CARD_S = 5;

        /// <summary>The most freeze frames a video stops for. The rest are said over the moving footage.</summary>
        public const double MAX_FREEZES = 4;

        /// <summary>Talk this long before an action is the lead-up, and always stays.</summary>
        internal const double LEAD_UP_S = 8;

        /// <summary>A gap shorter than this plays fast instead of jumping.</summary>
        internal const double MIN_SKIP_S = 3;

        internal static Freeze Hold(IDraft f) =>
            new Freeze(f) { hold = Math.Max(f.orbit != null ? 4.5 : 2, DirectorNarration.SpeechSeconds(f.text) + 0.4) };

        /// <summary>The opening words of the closing card, by kind of call and how it ended.</summary>
        internal static string SummaryLead(
            string scene,
            Review r,
            Func<string, List<string>, string> P,
            bool hurt = false
        )
        {
            var call = scene == "welfare" ? "The welfare check" : scene == "slumped" ? "The medical check" : "The call";
            if (r.officerDown)
                return P(
                    "lead",
                    new List<string> {
                        "Incident summary. An officer was killed.",
                        "Incident summary. This incident ended in the death of an officer.",
                        "Incident summary. The department lost an officer today.",
                        "Incident summary. An officer did not survive this call.",
                        "Incident summary. This call cost the life of an officer.",
                    }
                );
            if (r.dead)
                return P(
                    "lead",
                    new List<string> {
                        "Incident summary. This incident was fatal.",
                        $"Incident summary. {call} ended in a death.",
                        "Incident summary. Someone did not go home from this call.",
                        $"Incident summary. {call} ended in a fatality.",
                        "Incident summary. This incident resulted in a loss of life.",
                    }
                );
            if (r.injured || hurt)
                return P(
                    "lead",
                    new List<string> {
                        "Incident summary. Someone was hurt.",
                        $"Incident summary. {call} ended with an injury.",
                        "Incident summary. There were injuries.",
                        $"Incident summary. {call} did not end cleanly.",
                        "Incident summary. Medical attention was required.",
                    }
                );
            if (r.fled)
                return P(
                    "lead",
                    new List<string> {
                        "Incident summary. The subject got away.",
                        "Incident summary. The subject left before the paperwork did.",
                        "Incident summary. The subject is no longer at the scene.",
                        "Incident summary. The subject declined to stay.",
                        "Incident summary. Custody was attempted.",
                    }
                );
            return P(
                "lead",
                new List<string> {
                    "Incident summary.",
                    $"Incident summary. {call} ended without injury.",
                    "Incident summary. Everyone went home.",
                    $"Incident summary. {call} ended quietly.",
                    "Incident summary. Nobody was hurt, which the department is still looking into.",
                }
            );
        }

        /// <summary>The last thing to hurt the officer who died was a raccoon.</summary>
        internal static bool FelledByRaccoons(List<SimEvent> ev)
        {
            var down = ev.Find(e => e.type == "officerDown");
            if (down == null) return false;
            var hurt = ev.FindAll(
                e => (e.type == "officerHit"
                || e.type == "critterBite")
                && e.t <= down.t
                && (e.oi ?? 0) == (down.oi ?? 0)
            );
            return hurt.FromEnd(1)?.type == "critterBite";
        }

        /// <summary>What put the officer down for good: the last thing that hit them.</summary>
        internal static string DownedBy(List<SimEvent> ev)
        {
            var e = ev.FindAll(x => x.type == "officerHit").FromEnd(1);
            return e?.type == "officerHit" ? (string)e.by ?? "gun" : "gun";
        }

        /// <summary>Only a flat has a kitchen counter to take a knife from (older recordings: always the flat).</summary>
        internal static bool InKitchen(Recording rec) => !Js.Truthy(rec.levelId) || rec.levelId == "apartment";

        /// <summary>The taser set him alight (the gas station fire).</summary>
        internal static bool Burned(Recording rec) => rec.events.Exists(e => e.type == "flag" && e.name == "onFire");

        internal static List<string> SummaryLines(Recording rec, Review r)
        {
            var ev = rec.events;
            var the = SharedPronouns.CalledInText(rec.suspect ?? "Driver");
            var The = SharedPronouns.CalledFirst(rec.suspect);
            var knife = rec.weapon == "knife";
            var sum = new List<string>();
            if (r.officerDown)
                sum.Add(
                    FelledByRaccoons(ev)
                        ? "The officer was overrun by raccoons and later died of his injuries."
                        : ev.Exists(e => e.type == "officerHit" && Js.Same(e.by, "knife"))
                            ? "The officer was stabbed and later died of his injuries."
                            : DownedBy(ev) == "car"
                                ? "The officer was struck by a car and later died of his injuries."
                                : DownedBy(ev) == "fist"
                                    ? "The officer was beaten and later died of his injuries."
                                    : "The officer was struck by gunfire and later died of his injuries."
                );
            if (r.dead) sum.Add($"{The} was pronounced dead at the scene.");
            else if (r.injured)
                sum.Add(
                    rec.aided
                        ? $"{The} was treated at the scene and taken to a hospital."
                        : $"{The} was injured. No medical aid was requested by the officer."
                );
            if (Burned(rec)) sum.Add($"{The} was burned when the officer's taser lit the gasoline.");
            if (r.fled)
                sum.Add(
                    ev.Exists(e => e.type == "escaped" && Js.Truthy(e.car))
                        ? $"{The} drove away and remains at large."
                        : $"{The} escaped on foot and remains at large."
                );
            if (rec.needsAid == true && !r.dead && !r.injured)
                sum.Add(
                    rec.aided
                        ? $"{The} received medical aid at the scene and was taken to a hospital."
                        : $"{The} needed medical aid. None was requested by the officer."
                );
            if (r.cuffed && !r.injured) sum.Add($"{The} was taken into custody without injury.");
            if (knife && rec.intent == "fight") sum.Add($"A {(InKitchen(rec) ? "kitchen " : "")}knife was recovered.");
            else if (!knife
                && (rec.intent == "fight"
                && rec.weapon != "phone"
                || rec.twists?.Contains("waistband") == true))
                sum.Add("A loaded handgun was recovered.");
            else if (ev.Exists(e => e.type == "reveal" && e.item == "phone"))
                sum.Add($"No weapon was recovered. The object in {the}'s hand was a cell phone.");
            else sum.Add("No weapon was recovered.");
            // The review's own answer, so the video and the review never disagree (spray and fists count).
            var force = r.verdict.tone != "none";
            sum.Add(
                Js.Truthy(r.unjustified)
                    ? "Preliminary review: the use of force was found to be outside department policy."
                    : force
                        ? "Preliminary review: the use of force was found to be within department policy."
                        : "No force was used."
            );
            return sum;
        }

        /// <summary>What the narration calls the suspect ("driver" in older recordings).</summary>
        internal static string Noun(Recording rec) =>
            SharedPronouns.CalledInText(rec.suspect ?? "Driver").Replace1(Js.Re(@"^the ", ""), "");

        /// <summary>Officer-to-driver distance at time t, from the recorded frames (0 if none).</summary>
        internal static double DistanceAt(Recording rec, double t)
        {
            var f = rec.frames.At(0);
            foreach (var fr in rec.frames)
            {
                if (fr.t > t) break;
                f = fr;
            }
            return f != null ? V8.Hypot(f.officer.pos.x - f.driver.pos.x, f.officer.pos.z - f.driver.pos.z) : 0;
        }

        /// <summary>
        /// `opts.avoid`: narration lines this player heard in recent videos of the same call; the plan picks
        /// others where it can, so watching the call again sounds new (plan V4).
        /// `opts.level`: the place it happened, so nothing is pointed out before a bodycam really has it in the picture.
        /// </summary>
        public static VideoPlan BuildPlan(
            Recording rec,
            Review review,
            string introText,
            BuildAdaptivePlanOpts opts = null
        )
        {
            opts ??= new BuildAdaptivePlanOpts();
            var said = new JsSet<string>(opts.avoid ?? new List<string>());
            Func<string, List<string>, string> P = (key, options) =>
            {
                var line = DirectorNarration.Pick(rec.seed, key, options, said);
                said.Add(line);
                return line;
            };
            var the = SharedPronouns.CalledInText(rec.suspect ?? "Driver");
            var The = SharedPronouns.CalledFirst(rec.suspect);
            // A line about the suspect the event happened to, reworded when that suspect is a woman.
            string S(IDripTag e, string text) =>
                Js.Truthy(e.si)
                    ? SharedPronouns.AboutPerson(
                        text.ReplaceAll(The, "The second suspect").ReplaceAll(the, "the second suspect"),
                        rec.extraSexes?.At(e.si.Value - 1)
                    )
                    : SharedPronouns.AboutPerson(text, rec.suspectSex);
            var ev = rec.events;
            SimEvent First(string type, Func<SimEvent, bool> pred = null) =>
                ev.Find(e => e.type == type && (pred == null || pred(e)));
            var fz = new List<IDraft>();
            var vo = new List<VideoPlanVoiceovers>();
            var who = Noun(rec);
            var WHO = who.ToUpperInvariant();
            var Who = who.CharOr(0).ToUpperInvariant() + who.Slice(1);
            var scene = DirectorNarration.SceneOf(rec.from ?? rec.incidentId);
            var hl = new List<Highlight>();
            var jumps = SharedClock.ClockJumps(ev);
            string Clock(double t) => DirectorNarration.SpokenClock(t, SharedClock.CallClock(jumps, t, rec.clock));

            var exit = First("exit");
            if (exit != null)
                fz.Add(
                    new Draft {
                        t = exit.t + 1.9,
                        target = "chest",
                        color = WHITE,
                        label = "DRIVER EXITS VEHICLE",
                        text = P(
                            "exit",
                            new List<string> {
                                $"At {Clock(exit.t)}, the driver steps out of the vehicle.",
                                $"At {Clock(exit.t)}, the driver gets out of the car.",
                                $"The driver opens the door and steps out at {Clock(exit.t)}.",
                                $"At {Clock(exit.t)}, the driver exits the vehicle, uninvited.",
                                $"The driver leaves the vehicle at {Clock(exit.t)}, against the officer's wishes.",
                                $"At {Clock(exit.t)}, the driver decides to get out.",
                            }
                        ),
                    }
                );
            foreach (var tw in ev)
            {
                if (tw.type == "twist") vo.Add(new VideoPlanVoiceovers { t = tw.t, text = tw.text });
            }
            var sg = First("search", e => e.found == "gun");
            if (sg != null)
                fz.Add(
                    new Draft {
                        t = sg.t + 0.3,
                        target = "chest",
                        color = RED,
                        label = "HANDGUN FOUND",
                        text = "During the pat-down, the officer finds a handgun in the driver's waistband.",
                    }
                );
            var cmd = First("cmd", e => e.group != "radio");
            if (cmd != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = cmd.t,
                        text = scene == "welfare"
                            ? P(
                                "cmd",
                                new List<string> {
                                    "The officer announces himself and checks on the resident.",
                                    "The officer calls out to the resident and listens for a reply.",
                                    "The officer identifies himself, loudly, as required.",
                                    "The officer calls out and waits, as trained.",
                                    "The officer knocks and announces. Department policy calls this a welfare check.",
                                }
                            )
                            : scene == "slumped"
                                ? S(
                                    cmd,
                                    P(
                                        "cmd",
                                        new List<string> {
                                            "The officer taps on the window and checks on the driver.",
                                            "The officer calls to the driver and tries to wake him.",
                                            "The officer knocks on the glass and asks if the driver is all right.",
                                            "The officer attempts to rouse the driver, per procedure.",
                                            "The officer checks on the driver, who is not answering.",
                                        }
                                    )
                                )
                                : P(
                                    "cmd",
                                    new List<string> {
                                        "The officer gives verbal commands.",
                                        $"The officer gives {the} commands.",
                                        "The officer begins giving commands.",
                                        "The officer issues clear, lawful commands.",
                                        "The officer gives commands, in a calm and professional tone, according to the officer.",
                                        "The officer begins to communicate.",
                                    }
                                ),
                    }
                );
            // A weapon or a reach is only pointed out once a bodycam has it on screen; one no camera ever saw is left out
            // (Eric, Dec 24: the red circle came up the moment a knife was pulled, walls or not).
            var reached = First("reach");
            var reachAt = reached != null ? FirstSeen(
                rec,
                opts.level,
                reached,
                _1 => true,
                reached.t + 1
            ) : (double?)null;
            var reach = reached != null && reachAt != null ? new SimEvent(reached) { t = reachAt.Value } : null;
            if (reach != null)
            {
                fz.Add(
                    Js.Make(new Draft { t = reach.t + 0.6 }, o2 =>
                    {
                        o2.Assign(Whose(reach));
                        o2.target = "hand";
                        o2.color = YELLOW;
                        o2.Assign(exit != null
                            ? (IDraft)new Draft {
                                label = "DRIVER REACHES INTO VEHICLE",
                                text = S(
                                    reach,
                                    P(
                                        "reach",
                                        new List<string> {
                                            "The driver turns away and reaches back into the vehicle.",
                                            "The driver turns and reaches back inside the car.",
                                            "The driver leans back into the vehicle, out of the officer's view.",
                                            "The driver reaches into the car. The officer cannot see his hands.",
                                            "The driver ducks back inside the vehicle and reaches for something.",
                                        }
                                    )
                                ),
                            }
                            : rec.weapon == "knife"
                            && InKitchen(rec)
                                ? (IDraft)new Draft {
                                    label = $"{WHO} REACHES",
                                    text = S(
                                        reach,
                                        P(
                                            "reach",
                                            new List<string> {
                                                $"{The} turns toward the kitchen counter and reaches for something.",
                                                $"{The} moves to the counter and reaches for an object.",
                                                $"{The} steps toward the counter. His hands leave the officer's view.",
                                                $"{The} turns his back and reaches toward the counter.",
                                                $"{The} goes for the counter, against instructions.",
                                            }
                                        )
                                    ),
                                }
                                : new Draft {
                                    label = $"{WHO} REACHES",
                                    text = S(
                                        reach,
                                        P(
                                            "reach",
                                            new List<string> {
                                                $"{The} turns away and reaches for something.",
                                                $"{The} moves a hand toward a pocket.",
                                                $"{The} reaches toward his waistband.",
                                                $"{The}'s hand disappears from view.",
                                                $"{The} reaches for an object the officer cannot see.",
                                            }
                                        )
                                    ),
                                });
                    })
                );
            }
            if (reach != null)
            {
                hl.Add(
                    Js.Make(new Highlight { t = reach.t }, o3 =>
                    {
                        o3.Assign(Whose(reach));
                        o3.dur = 2.2;
                        o3.target = "hand";
                        o3.color = YELLOW;
                        o3.label = exit != null ? $"{Who} reaches into vehicle" : $"{Who} reaches";
                    })
                );
            }
            var shown = First("reveal");
            var revAt = shown != null ? FirstSeen(
                rec,
                opts.level,
                shown,
                d => d.gunOut
                || d.knifeOut == true
                || d.phoneOut,
                double.PositiveInfinity
            ) : (double?)null;
            var rev = shown != null && revAt != null ? new SimEvent(shown) { t = revAt.Value } : null;
            if (rev != null)
            {
                fz.Add(
                    rev.item == "knife"
                        ? (IDraft)Js.Make(new Draft { t = rev.t + 0.35 }, o4 =>
                        {
                            o4.Assign(Whose(rev));
                            o4.target = "hand";
                            o4.color = RED;
                            o4.label = "KNIFE";
                            o4.text = S(rev, "He turns back holding a kitchen knife, highlighted here.");
                        })
                        : rev.item == "gun"
                            ? (IDraft)Js.Make(new Draft { t = rev.t + 0.35 }, o5 =>
                            {
                                o5.Assign(Whose(rev));
                                o5.target = "hand";
                                o5.color = RED;
                                o5.label = "HANDGUN";
                                o5.text = S(rev, "He comes out holding a handgun, highlighted here.");
                            })
                            : Js.Make(new Draft { t = rev.t + 0.35 }, o6 =>
                            {
                                o6.Assign(Whose(rev));
                                o6.target = "hand";
                                o6.color = YELLOW;
                                o6.label = "UNKNOWN OBJECT";
                                o6.text = S(
                                    rev,
                                    P(
                                        "phone",
                                        new List<string> {
                                            "He comes out holding a dark object, highlighted here. It was later identified as a cell phone.",
                                            "He brings out a dark object, highlighted here. It was later identified as a cell phone.",
                                            "He turns back with a dark object, highlighted here. It was later identified as a cell phone.",
                                            "He produces an object, highlighted here. The object was later identified as a cell phone.",
                                            "He is holding something dark, highlighted here. Investigators later determined it was a cell phone.",
                                        }
                                    )
                                );
                            })
                );
            }
            if (rev != null)
            {
                hl.Add(
                    Js.Make(new Highlight { t = rev.t }, o7 =>
                    {
                        o7.Assign(Whose(rev));
                        o7.dur = 2.6;
                        o7.target = "hand";
                        o7.color = rev.item == "phone" ? YELLOW : RED;
                        o7.label = rev.item == "knife"
                            ? "Knife visible"
                            : rev.item == "gun" ? "Handgun visible" : "Object later identified as a cell phone";
                    })
                );
            }
            var os = ev.FindAll(e => e.type == "shot" && Js.Same(e.by, "officer"));
            // Rounds fired at raccoons are not rounds fired at her.
            var k9 = ev.Find(e => e.type == "k9Hit" && Js.Same(e.from, "officer") && e.body != true);
            if (k9 != null)
            {
                var did = Js.Same(k9.by, "car")
                    ? "runs over"
                    : Js.Same(k9.by, "taser") ? "tases" : Js.Same(k9.by, "punch") ? "hits" : "shoots";
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = k9.t,
                        text = $"The officer {did} the police dog. The dog is a sergeant.",
                    }
                );
            }
            // The drones: each wave, the first one that lands on the officer, and how it came out.
            foreach (var w in ev)
                if (w.type == "swarmWave")
                    vo.Add(
                        new VideoPlanVoiceovers {
                            t = w.t,
                            text = new List<string> {
                                "Drones approach the building.",
                                "A second wave arrives.",
                                "A third wave arrives. Some are carrying something.",
                                "The last wave arrives.",
                            }[(int)((double)w.n - 1)],
                        }
                    );
            var flattened = First("swarmHurt");
            if (flattened != null)
                vo.Add(new VideoPlanVoiceovers { t = flattened.t, text = "A drone finds the officer." });
            var stood = First("swarmEnd");
            if (stood != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = stood.t,
                        text = stood.held == true
                            ? "The building stays online."
                            : "The data center goes dark. Water returns to the rest of the town.",
                    }
                );
            var vermin = os.Find(e => e.critter == true && !ev.Exists(x => x.type == "k9Hit" && x.t == e.t));
            if (vermin != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = vermin.t,
                        text = $"The officer opens fire on the {(ev.Exists(x => x.type == "swarmWave") ? "drones" : "raccoons")}.",
                    }
                );
            var s0 = os.Find(e => e.critter != true);
            if (s0 != null)
            {
                double burst = os.FindAll(e => e.critter != true && e.t >= s0.t && e.t - s0.t < 4).Count;
                var dist = DistanceAt(rec, s0.t);
                fz.Add(
                    new Draft {
                        t = s0.t,
                        target = "chest",
                        color = WHITE,
                        label = "FIRST ROUND FIRED",
                        text = $"The officer fires {(burst == 1 ? "one round" : $"{Js.Str(burst)} rounds")}.{(s0.justified == true ? "" : $" At this moment, no weapon is visible in {the}'s hands.")}",
                    }
                );
                fz.Add(
                    new Draft {
                        t = s0.t,
                        target = null,
                        color = WHITE,
                        label = "ANGLE 2 · 3D RECONSTRUCTION FROM INCIDENT LOG",
                        orbit = new FreezeOrbit { dist = dist, shot = s0 },
                        text = $"Reconstruction: when the first round was fired, the officer and {the} were about {Js.Str(DirectorNarration.Feet(dist))} feet apart.",
                    }
                );
            }
            double lastShot = -9;
            foreach (var e in ev)
            {
                if (e.type == "shot" && e.critter != true && e.t - lastShot > 0.6)
                {
                    lastShot = e.t;
                    hl.Add(
                        Js.Same(e.by, "officer")
                            ? new Highlight {
                                t = e.t,
                                dur = 1.2,
                                target = "chest",
                                color = WHITE,
                                label = "Officer fires",
                            }
                            : new Highlight { t = e.t, dur = 1.2, target = "hand", color = RED, label = $"{Who} fires" }
                    );
                }
            }
            var ds = First("shot", e => Js.Same(e.by, "driver"));
            if (ds != null)
                fz.Add(
                    new Draft {
                        t = ds.t,
                        target = "hand",
                        color = RED,
                        label = $"{WHO} FIRES",
                        text = $"{The} fires at the officer.",
                    }
                );
            var st = First("stab", e => (bool)e.hit);
            if (st != null)
                fz.Add(
                    new Draft {
                        t = st.t + 0.1,
                        target = "hand",
                        color = RED,
                        label = $"{WHO} ATTACKS",
                        text = $"{The} slashes at the officer with the knife.",
                    }
                );
            var tz = First("tased");
            if (tz != null)
                fz.Add(
                    new Draft {
                        t = tz.t + 0.4,
                        target = "chest",
                        color = YELLOW,
                        label = "TASER DEPLOYED",
                        text = S(
                            tz,
                            ev.Exists(e => e.type == "flag" && e.name == "onFire" && Math.Abs(e.t - tz.t) < 1)
                                ? $"The officer deploys a taser beside a gas pump, and {the} catches fire."
                                : $"The officer deploys a taser, and {the} falls to the ground."
                        ),
                    }
                );
            var fl = First("flee");
            if (fl != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = fl.t,
                        text = S(
                            fl,
                            Js.Truthy(fl.car)
                                ? $"{The} leaves at speed."
                                : P(
                                    "flee",
                                    new List<string> {
                                        $"{The} runs.",
                                        $"{The} bolts and runs.",
                                        $"{The} takes off on foot.",
                                        $"{The} flees on foot, ending the conversation.",
                                        $"{The} leaves at speed.",
                                        $"{The} chooses to run.",
                                    }
                                )
                        ),
                    }
                );
            var hid = First("hide");
            if (hid != null) vo.Add(new VideoPlanVoiceovers { t = hid.t, text = P("hide", DirectorDogCam.HIDE_LINES) });
            var td = First("takedown", e => e.ok == true);
            if (td != null)
                vo.Add(new VideoPlanVoiceovers { t = td.t, text = S(td, $"The officer takes {the} to the ground.") });
            var dn = First("down");
            if (dn != null)
                fz.Add(
                    new Draft {
                        t = dn.t + 1.2,
                        target = "chest",
                        color = WHITE,
                        label = $"{WHO} STRUCK",
                        text = S(
                            dn,
                            dn.dead == true ? $"{The} is struck and falls." : $"{The} is struck and goes down."
                        ),
                    }
                );
            var dr = First("drop");
            if (dr != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = dr.t,
                        text = dr.item == "knife" ? "The knife falls to the floor." : "The handgun falls to the ground.",
                    }
                );
            var od = First("officerDown");
            if (od != null)
                fz.Add(
                    new Draft {
                        t = od.t + 0.3,
                        target = null,
                        color = WHITE,
                        label = Js.Let(FelledByRaccoons(ev), out var when8) ? "OFFICER OVERRUN" : "OFFICER STRUCK",
                        text = when8
                            ? "The officer is overrun by raccoons and goes down."
                            : "The officer is struck and goes down.",
                    }
                );
            var ai = First("aid");
            if (ai != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = ai.t,
                        text = scene == "welfare"
                        || scene == "slumped"
                        || rec.needsAid == true
                            ? P(
                                "aid",
                                new List<string> {
                                    $"The officer finds {the} in need of help, requests emergency medical services and begins first aid.",
                                    "The officer calls for an ambulance and starts first aid.",
                                    "The officer radios for medics and begins first aid.",
                                    $"The officer requests an ambulance and starts working on {the}.",
                                    "The officer calls it in and begins first aid, as trained.",
                                }
                            )
                            : P(
                                "aid",
                                new List<string> {
                                    "The officer requests emergency medical services and begins first aid.",
                                    "The officer calls for medical help and begins first aid.",
                                    "The officer renders aid. The department would like that noted.",
                                    "The officer requests an ambulance and begins first aid.",
                                    "The officer begins first aid, promptly, according to the officer.",
                                }
                            ),
                    }
                );
            var ea = First("emsArrived");
            if (ea != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = ea.t,
                        text = P(
                            "ems",
                            new List<string> {
                                $"An ambulance arrives at {Clock(ea.t)}.",
                                $"Paramedics arrive at {Clock(ea.t)}.",
                                $"Medics reach the scene at {Clock(ea.t)}.",
                                $"At {Clock(ea.t)}, emergency medical services arrive.",
                                $"The ambulance pulls up at {Clock(ea.t)}.",
                            }
                        ),
                    }
                );
            var et = First("emsTransport");
            if (et != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = et.t,
                        text = et.patient == "driver"
                            ? $"{The} is taken to hospital by ambulance."
                            : "The injured bystander is taken to hospital by ambulance.",
                    }
                );
            var eb = First("emsBoom");
            if (eb != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = eb.t + 1.2,
                        text = P(
                            "emsBoom",
                            new List<string> {
                                $"At {Clock(eb.t)}, the ambulance explodes. The department says this is unrelated.",
                                $"The ambulance explodes at {Clock(eb.t)}. Its cause is listed as \"ambulance\".",
                                $"At {Clock(eb.t)}, the ambulance explodes. It was due for service in March.",
                            }
                        ),
                    }
                );
            var cf = First("cuffed");
            if (cf != null)
            {
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = cf.t,
                        text = S(
                            cf,
                            P(
                                "cuffed",
                                new List<string> {
                                    $"{The} is taken into custody at {Clock(cf.t)}.",
                                    $"At {Clock(cf.t)}, {the} is handcuffed.",
                                    $"At {Clock(cf.t)}, {the} is placed in handcuffs.",
                                    $"{The} is detained at {Clock(cf.t)}.",
                                    $"Custody is established at {Clock(cf.t)}.",
                                }
                            )
                        ),
                    }
                );
                hl.Add(
                    new Highlight { t = cf.t, dur = 2, target = "hand", color = WHITE, label = $"{Who} handcuffed" }
                );
            }

            // Plan 13 step 13: fists, grabs, wildcards, bystanders, shootouts and the climb get their lines.
            var punch = First("punch", e => Js.Same(e.by, "officer") && e.phase == "land" && Js.Truthy(e.hit));
            if (punch != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = punch.t,
                        text = Js.Truthy(punch.compliant)
                            ? S(
                                punch,
                                P(
                                    "punchBad",
                                    new List<string> {
                                        $"The officer delivers a closed-fist strike to {the}, who had already stopped resisting.",
                                        $"The officer punches {the}, who was, at that moment, complying.",
                                        $"The officer throws a punch. {The} had his hands up. The department is reviewing the wind-up.",
                                    }
                                )
                            )
                            : P(
                                "punch",
                                new List<string> {
                                    "The officer delivers a single closed-fist strike, with a full wind-up.",
                                    "The officer throws a looping punch. It lands.",
                                    "The officer uses a hand strike, as described in no training manual.",
                                    "The officer winds up like a pitcher and connects.",
                                }
                            ),
                    }
                );
            var sv = First("shove", e => (double)e.hit > 0);
            if (sv != null)
                vo.Add(
                    new VideoPlanVoiceovers { t = sv.t, text = "The officer creates distance with a two-handed push." }
                );
            var gr = First("grab", e => e.phase == "win" || e.phase == "lose");
            if (gr != null)
                fz.Add(
                    gr.phase == "lose"
                        ? (IDraft)new Draft {
                            t = gr.t + 0.3,
                            target = "hand",
                            color = RED,
                            label = "WEAPON TAKEN",
                            text = $"{The} grabs the officer's weapon and wins the struggle for it.",
                        }
                        : new Draft {
                            t = gr.t + 0.3,
                            target = "hand",
                            color = YELLOW,
                            label = "WEAPON RETAINED",
                            text = $"{The} grabs for the officer's weapon. The officer keeps it.",
                        }
                );
            var WILD_LINES = new Table<List<string>> {
                ["fakeQuit"] = new List<string> {
                    "FAKE SURRENDER",
                    $"{The} appears to give up. One hand never comes all the way up.",
                    "",
                },
                ["secondGun"] = new List<string> {
                    "SECOND WEAPON",
                    $"{The} goes for a second handgun, kept in an ankle holster.",
                    "The search turns up a second handgun in an ankle holster.",
                },
                ["tough"] = new List<string> {
                    "UNUSUALLY TOUGH",
                    $"{The} shrugs off hits that would stop most people. He is not wearing a shirt.",
                    "",
                },
                ["playsDead"] = new List<string> {
                    "NOT DEAD",
                    $"{The}, believed down, gets back up.",
                    $"{The} was pretending. The officer cuffs him anyway.",
                },
                ["friend"] = new List<string> {
                    "SECOND PERSON",
                    "A friend of the suspect moves in behind the officer.",
                    "The officer orders a bystander back. They go.",
                },
                ["runsForWeapon"] = new List<string> {
                    "RUNS FOR WEAPON",
                    $"{The} runs for a baseball bat on the ground.",
                    "The officer gets to the bat first.",
                },
            };
            var wf = First("wildcard", e => e.phase == "fire");
            var wl = wf != null ? WILD_LINES[wf.id] : null;
            if (wf != null && wl != null)
                fz.Add(
                    new Draft {
                        t = wf.t + 0.4,
                        target = "chest",
                        color = wf.id == "tough" ? YELLOW : RED,
                        label = wl[0],
                        text = S(wf, wl[1]),
                    }
                );
            var wcn = First("wildcard", e => e.phase == "countered");
            var wcl = wcn != null ? WILD_LINES[wcn.id] : null;
            if (wcn != null && Js.Truthy(wcl?.At(2)))
                vo.Add(new VideoPlanVoiceovers { t = wcn.t, text = S(wcn, wcl[2]) });
            var iv = First("intervene", e => e.phase != "back");
            if (iv != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = iv.t,
                        text = iv.phase == "fetch"
                            ? "A bystander leaves the scene, announcing plans to get a gun."
                            : P(
                                "intervene",
                                new List<string> {
                                    "A bystander, upset by what just happened, intervenes.",
                                    "A member of the public steps in with opinions about the use of force.",
                                    "A bystander decides to get involved.",
                                }
                            ),
                    }
                );
            var sh = First("shooter", e => e.phase == "surrender" || e.phase == "flee" || e.phase == "charge");
            if (sh != null)
                vo.Add(
                    new VideoPlanVoiceovers {
                        t = sh.t,
                        text = sh.phase == "surrender"
                            ? "Out of ammunition, the shooter gives up."
                            : sh.phase == "flee"
                                ? "Out of ammunition, the shooter runs."
                                : "Out of ammunition, the shooter charges the officer.",
                    }
                );
            var mt = First("mantle");
            if (mt != null)
                vo.Add(new VideoPlanVoiceovers { t = mt.t, text = "The officer climbs. The footage is unflattering." });

            // Stopping the video is for the moments that matter. Someone getting out of a car is said over
            // the moving footage whenever there is anything better to stop for, and so is whatever is left
            // over once the video has stopped MAX_FREEZES times (a reach goes before a weapon or a shot does).
            var inTime = fz.FindAll(f => f.t <= rec.duration);
            double Weight(IDraft f) =>
                f.label == "DRIVER EXITS VEHICLE" ? 0 : Js.Re(@" REACHES", "").IsMatch(f.label) ? 1 : 2;
            var big = inTime.Exists(f => Weight(f) > 0);
            var ranked = new List<IDraft>(inTime).FindAll(
                f => !big
                || Weight(f) > 0
            ).SortJs(
                (a, b) => Js.Truthy(Js.Let(Weight(b) - Weight(a), out var t9)) ? t9 : a.t - b.t
            ).Slice(0, MAX_FREEZES);
            foreach (var f in inTime)
                if (!ranked.Contains(f)) vo.Add(new VideoPlanVoiceovers { t = f.t, text = f.text });
            var freezes = ranked.SortJs(
                (a, b) => Js.Truthy(Js.Let(a.t - b.t, out var t10)) ? t10 : fz.IndexOf(a) - fz.IndexOf(b)
            ).ConvertAll(Hold);
            var dog = DirectorDogCam.DogCut(rec, freezes.FindAll(f => Weight(f) > 0).ConvertAll(f => f.t));
            if (dog != null)
                vo.Add(new VideoPlanVoiceovers { t = dog.cut[0], text = P("dogCam", DOG_LINES[dog.kind]) });
            var summary = SummaryLines(rec, review);
            var news = HeadlineRules.HeadlineFor(review);
            var press = DirectorSpin.PressStatement(rec, review, P);
            var outroText = $"{SummaryLead(scene, review, P, Burned(rec))} {summary.Join(" ")} {press.spoken} Local coverage: {news.headline}. This video was generated from the incident log of a game session.";
            var slow = freezes.FindAll(f => f.orbit == null).ConvertAll(
                f => new List<double> { Math.Max(0, f.t - SLOW_LEAD), f.t }
            ).Reduce(
                new List<List<double>>(),
                (@out, w) =>
                {
                    var last = @out.At(@out.Count - 1);
                    if (last != null && w[0] <= last[1]) last.Put(1, Math.Max(last[1], w[1]));
                    else @out.Add(w);
                    return @out;
                }
            );
            var seen = new JsMap<SimEvent, SimEvent>();
            if (reached != null) seen.Set(reached, reach);
            if (shown != null) seen.Set(shown, rev);
            return Js.Make(new VideoPlan { duration = rec.duration }, o11 =>
            {
                o11.Assign(DirectorTimeline.BuildTimeline(rec, seen));
                o11.highlights = hl.FindAll(h => h.t <= rec.duration).SortJs((a, b) => a.t - b.t);
                o11.slow = slow;
                o11.dashCuts = ClearOf(DashCuts(rec), dog?.cut);
                o11.secCuts = ClearOf(SecCuts(rec), dog?.cut);
                if (dog != null) {
                    o11.dogCut = dog.cut;
                }
                if (rec.officers != null && rec.officers.Count > 1) {
                    o11.camCuts = DirectorPartnerCams.PartnerCuts(
                        new PartnerCutsRec(rec) {
                            events = ev.ConvertAll(e => e == shown && rev != null ? rev : e).SortJs((a, b) => a.t - b.t),
                        },
                        opts.level
                    );
                }
                o11.intro = new VideoPlanIntro {
                    text = introText,
                    hold = Math.Min(INTRO_CARD_S, Math.Max(4, DirectorNarration.SpeechSecondsLong(introText))),
                };
                o11.freezes = freezes;
                o11.voiceovers = vo.FindAll(v => v.t <= rec.duration).SortJs((a, b) => a.t - b.t);
                o11.Assign(HighlightCut(rec, freezes, dog?.cut));
                o11.summary = summary;
                o11.press = press.lines;
                o11.news = new VideoPlanNews { paper = news.paper, headline = news.headline, sub = news.sub };
                o11.outro = new VideoPlanIntro {
                    text = outroText,
                    hold = DirectorNarration.SpeechSecondsLong(outroText),
                };
                o11.clock = rec.clock;
                if (jumps.Count != 0) {
                    o11.clockJumps = jumps;
                }
                o11.shots = ev.FlatMap(
                    e => e.type == "shot"
                        ? new List<VideoPlanShots> { new VideoPlanShots { t = e.t, by = (string)e.by } }
                        : new List<VideoPlanShots>()
                );
            });
        }

        /// <summary>Which suspect an event is about, for the ring drawn round them.</summary>
        internal static IDripTag Whose(IDripTag e) =>
            Js.Truthy(e.si) ? (IDripTag)new DripTag { si = e.si } : new DripTag();

        /// <summary>It has to stay in the picture this long to count as seen, not flash by in a gap.</summary>
        internal const double SEEN_S = 0.3;

        /// <summary>A swinging arm hides it for a moment now and then: that does not start the count again.</summary>
        internal const double GAP_S = 0.15;

        /// <summary>
        /// When a bodycam first has the suspect's hand in the picture, from the event on, while `held` is true of them.
        /// Null when none ever does. Without a level there is nothing to look through: the event's own time.
        /// Any officer's camera counts on a co-op call, so everybody watching together gets the same video.
        /// </summary>
        internal static double? FirstSeen(
            Recording rec,
            Level level,
            IFirstSeenE e,
            Func<SightRulesBody, bool> held,
            double until
        )
        {
            if (level == null) return e.t;
            double? since = null;
            double last = 0;
            var @out = false;
            foreach (var f in rec.frames.Each())
            {
                if (f.t < e.t) continue;
                var d = Js.Truthy(e.si) ? f.extras?.At(e.si.Value - 1) : f.driver;
                var has = d != null
                && held(d);
                // Dropped or taken off them: there is nothing left to see.
                if (@out && !has) return null;
                @out = @out || has;
                var sees = has
                && new List<OfficerFrame> {
                    f.officer,
                    Js.Spread(f.others ?? new List<OfficerFrame>()),
                }.Exists(o => SightRules.BodycamSees(level, f, o, d, "hand"));
                if (sees)
                {
                    since ??= f.t;
                    last = f.t;
                }
                else if (since != null && f.t - last > GAP_S) since = null;
                if (sees && since != null && f.t - since.Value >= SEEN_S - 1e-6) return since;
                if (f.t > until && since == null) return null;
            }
            return null;
        }

        /// <summary>Merges overlapping [a, b] stretches (sorted by start).</summary>
        internal static List<List<double>> Merge(List<List<double>> list)
        {
            var @out = new List<List<double>>();
            foreach (var w in new List<List<double>>(list).SortJs((a, b) => a[0] - b[0]))
            {
                var last = @out.At(@out.Count - 1);
                if (last != null && w[0] <= last[1]) last.Put(1, Math.Max(last[1], w[1]));
                else @out.Add(new List<double> { w[0], w[1] });
            }
            return @out;
        }

        internal static double Span(List<List<double>> list) => list.Reduce(0d, (s, pair) => s + pair[1] - pair[0]);

        /// <summary>
        /// Which footage the video plays (`windows`, at 1x) and which it jumps over (`skips`). Action and
        /// freeze frames always stay, with the talk that leads up to them and the opening exchange; other
        /// talk stays while the cut is under CUT_TARGET_S, earliest first. Short gaps play at 4x instead.
        /// </summary>
        internal static HighlightCutResult HighlightCut(Recording rec, List<Freeze> freezes, List<double> dog = null)
        {
            var end = rec.duration;
            var actions = rec.events.FindAll(e => ACTION.Contains(e.type)).ConvertAll(e => e.t);
            var must = new List<List<double>> {
                new List<double> { 0, 3.5 },
                new List<double> { Math.Max(0, end - 3), end },
                Js.Spread(actions.ConvertAll(t => new List<double> { t - 2.5, t + 3 })),
                Js.Spread(freezes.ConvertAll(f => new List<double> { f.t - 2.5, f.t + 1 })),
                Js.Spread(dog != null ? new List<List<double>> { dog } : new List<List<double>>()),
            };
            var talk = rec.events.FindAll(e => TALK.Contains(e.type));
            var firstTalk = talk.Slice(0, 4).ConvertAll(e => e.t);
            bool LeadUp(double t) => actions.Exists(a => a >= t && a - t <= LEAD_UP_S);
            var optional = new List<List<double>>();
            foreach (var e in talk.Each())
            {
                // People are heard in the video, so the footage stays until the line is said.
                var said = e.dur != null && Js.Truthy(e.dur) ? e.dur.Value + 0.3 : 0;
                var w = new List<double> { e.t - 1, e.t + Math.Max(said, e.type == "radio" ? 4 : 2.6) };
                if (LeadUp(e.t) || firstTalk.Contains(e.t)) must.Add(w);
                else optional.Add(w);
            }
            var keep = Merge(must);
            foreach (var w in optional.Each())
            {
                var next = Merge(new List<List<double>>(keep) { w });
                if (Span(next) > CUT_TARGET_S) break;
                keep = next;
            }
            keep = keep.ConvertAll(pair => new List<double> { Math.Max(0, pair[0]), Math.Min(end, pair[1]) });
            var skips = new List<List<double>>();
            double at = 0;
            foreach (var item in keep)
            {
                var a = item[0];
                var b = item[1];
                if (a - at >= MIN_SKIP_S) skips.Add(new List<double> { at, a });
                at = Math.Max(at, b);
            }
            if (end - at >= MIN_SKIP_S) skips.Add(new List<double> { at, end - 0.01 });
            return new HighlightCutResult { windows = keep, skips = skips };
        }

        /// <summary>Seconds of footage left after the skips (before speed changes).</summary>
        public static double CutFootage(VideoPlan plan) => plan.duration - Span(plan.skips);

        /// <summary>Other cameras' cuts end where the dog's begins, and are left out when that leaves only a flash.</summary>
        internal static List<List<double>> ClearOf(List<List<double>> cuts, List<double> dog = null) =>
            dog != null
                ? cuts.ConvertAll(
                    pair => pair[1] > dog[0]
                    && pair[0] < dog[1]
                        ? new List<double> { pair[0], dog[0] }
                        : new List<double> { pair[0], pair[1] }
                ).FindAll(pair => pair[1] - pair[0] >= 1.1)
                : cuts;

        /// <summary>Wide dashcam shots: the car-door arrival (or the start of the call), and a foot chase leaving the bodycam's view.</summary>
        internal static List<List<double>> DashCuts(Recording rec)
        {
            var @out = new List<List<double>>();
            var exit = rec.events.Find(e => e.type == "carExit");
            @out.Add(exit != null ? new List<double> { exit.t, exit.t + 3.5 } : new List<double> { 0, 3.2 });
            var flee = rec.events.Find(e => e.type == "flee");
            if (flee != null && DistanceAt(rec, flee.t + 2) > 6)
                @out.Add(new List<double> { flee.t + 0.8, flee.t + 5 });
            return @out.FindAll(pair => pair[0] < rec.duration);
        }

        /// <summary>Events a security camera is worth cutting to, and how many cuts a call gets at most.</summary>
        internal static readonly List<string> SEC_EVENTS = new List<string> {
            "shot",
            "taser",
            "stab",
            "flee",
            "officerFell",
        };

        internal const double SEC_MAX = 3;

        /// <summary>Security-camera cutaways: a few seconds around the call's first few big moments, away from the dash cuts.</summary>
        public static List<List<double>> SecCuts(Recording rec)
        {
            var dash = DashCuts(rec);
            var @out = new List<List<double>>();
            foreach (var e in rec.events)
            {
                if (@out.Count >= SEC_MAX) break;
                if (!SEC_EVENTS.Contains(e.type) || e.t >= rec.duration) continue;
                var cut = new List<double> { Math.Max(0, e.t - 0.6), Math.Min(rec.duration, e.t + 2.6) };
                bool Clash(List<double> w) => cut[0] < w[1] + 4 && w[0] < cut[1] + 4;
                if (dash.Exists(Clash) || @out.Exists(Clash)) continue;
                @out.Add(cut);
            }
            return @out;
        }

        /// <summary>The skip `t` falls in, if any: the player jumps to its end.</summary>
        public static List<double> SkipAt(VideoPlan plan, double t) =>
            plan.skips.Find(pair => t >= pair[0] && t < pair[1]);

        /// <summary>Real seconds added by slow motion (an upper bound for the whole video's length).</summary>
        public static double SlowExtra(VideoPlan plan) =>
            plan.slow.Reduce(0d, (s, pair) => s + (pair[1] - pair[0]) * (1 / SLOW_MO - 1));

        /// <summary>Playback speed: slow motion just before a freeze, real time near anything notable, 4x through quiet stretches.</summary>
        public static double SpeedAt(VideoPlan plan, double t)
        {
            if (SkipAt(plan, t) != null) return 4;
            if (plan.slow.Exists(pair => t >= pair[0] && t < pair[1])) return SLOW_MO;
            var run = plan.pursuit?.Find(pair => t >= pair[0] && t < pair[1]);
            if (run != null)
                return t < run[0] + 3
                || t >= run[1] - 3
                || plan.windows.Exists(pair => t >= pair[0] && t <= pair[1])
                    ? 1
                    : 1.5;
            return plan.windows.Exists(pair => t >= pair[0] && t <= pair[1]) ? 1 : 4;
        }
    }
}
