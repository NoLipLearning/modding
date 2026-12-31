// From packages/sim/src/stop.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class StopRules
    {
        /// <summary>
        /// The ordinary traffic stop (docs/traffic-stop.md): who the driver really is (his record), running
        /// the license, the field sobriety tests, and the two quiet endings, a warning and a ticket.
        /// </summary>
        /// <summary>Seconds from "run it" to the answer: on the patrol car's laptop, and by radio.</summary>
        public const double LAPTOP_S = 4;

        public const double RADIO_LICENSE_S = 8;

        /// <summary>Ways a stop can end besides an arrest or "Code 4".</summary>
        public static readonly List<string> STOP_ENDINGS = new List<string> { "warned", "ticketed" };

        /// <summary>Records worth an arrest: letting these drive off is the worst call of the night.</summary>
        public static readonly List<string> WANTED = new List<string> { "warrant", "stolen", "dui" };

        internal static readonly List<string> CALM = new List<string> { "in_car", "standing", "hands_up" };

        /// <summary>How close to the patrol car's driver door counts as being at it (m).</summary>
        internal const double DOOR_REACH_M = 1.9;

        internal static Table<string> Vars(World w) => w.driver.story?.vars ?? new Table<string>();

        /// <summary>The driver's record, or '' on a call that is not a traffic stop.</summary>
        public static string RecordOf(World w) => Vars(w)["record"] ?? "";

        public static bool IsStop(World w) => RecordOf(w) != "";

        internal static bool Given(World w, string src) =>
            w.driver.story?.facts.Exists(f => f.ev.Exists(e => e.src == src)) == true;

        /// <summary>The driver has handed over his license.</summary>
        public static bool HasLicense(World w) => Given(w, "license");

        /// <summary>Dispatch's (or the laptop's) answer on the license is back.</summary>
        public static bool LicenseRan(World w) => Ran(w);

        internal static bool Ran(World w) => w.events.Exists(e => e.type == "licenseRun");

        /// <summary>True when the officer sits in, or stands at the driver door of, their own patrol car.</summary>
        public static bool AtPatrolCar(World w)
        {
            var o = w.officer;
            if (VehicleRules.SeatOf(w, w.officers.IndexOf(o)) != null) return true;
            foreach (var car in w.cars.Each())
            {
                if (car.ai == null && car.police && car.ambulance != true && car.rail == null)
                {
                    var p = VehicleRules.CarPoint(car, VehicleRules.DRIVER_DOOR);
                    if (SharedMath.Dist2d(o.pos, p) < DOOR_REACH_M) return true;
                }
            }
            // A roadside stop's patrol car is part of the scene.
            var prop = w.level.props.Find(x => x.id == "patrol");
            var at = Points.PointAt(w, "patrolCar") ?? prop?.pos;
            if (at == null) return false;
            var p1 = VehicleRules.CarPoint(
                new StandUpWas { pos = at, yaw = prop?.rotY ?? 0 },
                VehicleRules.DRIVER_DOOR
            );
            return SharedMath.Dist2d(o.pos, p1) < DOOR_REACH_M;
        }

        /// <summary>The license can be run on the radio now.</summary>
        public static bool CanRunByRadio(World w) =>
            IsStop(w)
            && w.officer.alive
            && HasLicense(w)
            && !Ran(w)
            && w.proc.licenseRun == null;

        /// <summary>The license can be run on the patrol car's laptop now.</summary>
        public static bool CanRunByLaptop(World w) => CanRunByRadio(w) && AtPatrolCar(w);

        /// <summary>Starts a license check; the answer comes in a few seconds.</summary>
        public static void RunLicense(World w, string how)
        {
            if (!IsStop(w)) return;
            if (how == "radio" && !HasLicense(w) && !Ran(w))
            {
                MissionRules.Radio(w, "Unit 12, I have nothing to run. Get a license from him first.");
                return;
            }
            if (how == "laptop" ? !CanRunByLaptop(w) : !CanRunByRadio(w)) return;
            w.proc.licenseRun = new ProcedureLicenseRun {
                at = w.t + (how == "laptop" ? LAPTOP_S : RADIO_LICENSE_S),
                how = how,
            };
        }

        /// <summary>Brings the answer in once its time is up, and plays out the sobriety tests.</summary>
        public static void UpdateStop(World w)
        {
            var r = w.proc.licenseRun;
            if (r != null && w.t >= r.at)
            {
                w.proc.licenseRun = null;
                var result = Vars(w)["runResult"] ?? "Valid. No wants, no warrants.";
                w.events.Add(new SimEvent { t = w.t, type = "licenseRun", how = r.how, result = result });
                DialogueTalk.GainEvidence(w, "dispatch");
                if (r.how == "radio") MissionRules.Radio(w, $"Unit 12, that license returns: {result}");
                else MissionRules.OfficerSay(w, $"Laptop's back. {result}", true);
                DriverPersonality.RecordBack(w, RecordOf(w) != "clean");
            }
            var s = w.proc.sobrietyRun;
            while (s != null
            && s.steps.Count != 0
            && w.t >= s.steps[0].at)
            {
                var step = s.steps.Shift();
                if (step.text.Starts(">")) MissionRules.OfficerSay(w, step.text.Slice(1));
                else DriverActions.DriverSay(w, step.text, true);
                if (s.steps.Count == 0)
                {
                    w.proc.sobrietyRun = null;
                    w.proc.sobrietyDone = true;
                    w.events.Add(new SimEvent { t = w.t, type = "sobriety", pass = s.pass });
                    DialogueTalk.GainEvidence(w, "tests");
                    if (!s.pass)
                    {
                        w.proc.followUps = new List<string> { "arrest" };
                        w.proc.followUntil = w.t + 10;
                    }
                }
            }
        }

        /// <summary>Warn or ticket: he is calm (in the car, standing, hands up), and you have talked to him.</summary>
        public static bool CanEndStop(World w)
        {
            var d = w.driver;
            return IsStop(w) && !w.mission.ended && w.officer.alive && !Js.Truthy(d.slump) && CALM.Contains(d.state) && (d.askedQ.Contains(
                "why"
            ) || d.askedQ.Contains("license") || w.proc.explained);
        }

        /// <summary>The tests need him out of the car and calm.</summary>
        public static bool CanSobriety(World w) =>
            IsStop(w)
            && !w.mission.ended
            && w.officer.alive
            && !w.proc.sobrietyDone
            && w.proc.sobrietyRun == null
            && (w.driver.state == "standing"
            || w.driver.state == "hands_up");

        internal static readonly List<string> WARN_OK = new List<string> {
            "Thank you, officer! I will drive like my mother is in the back seat.",
            "Seriously? You're the best. I'm going to be a better person. Starting now.",
            "Wow. Thanks. I'm telling everybody. Is the chief on Yelp?",
        };

        internal static readonly List<string> WARN_BAD = new List<string> {
            "Really? Wow. Okay. Thanks. I'll be, uh, going. Far.",
            "Appreciate it, officer. Real nice. Don't look in the trunk. I mean, you didn't. Bye.",
            "You won't regret this. You will, a little. Bye!",
        };

        internal static readonly List<string> TICKET = new List<string> {
            "A ticket. For that. Wow. Great way to fund the department's snack budget.",
            "That's my third one this week. Do I get a punch card?",
            "Sure. Write it. I love paying for your pension.",
            "You know the ticket costs more than the car, right?",
        };

        /// <summary>"I'm letting you off with a warning." He thanks you and drives off; the call ends.</summary>
        public static void Warn(World w)
        {
            if (!CanEndStop(w)) return;
            var bad = WANTED.Contains(RecordOf(w));
            DriverActions.DriverSay(
                w,
                DriverPersonality.PersonalLine(w, bad ? "warnBad" : "warn") ?? Pick(w, bad ? WARN_BAD : WARN_OK),
                true
            );
            MissionRules.EndMission(w, 3.5, "warned");
        }

        /// <summary>"I'm writing you a ticket for {reason}." He grumbles; the call ends.</summary>
        public static void Ticket(World w)
        {
            if (!CanEndStop(w)) return;
            DriverActions.DriverSay(w, DriverPersonality.PersonalLine(w, "ticket") ?? Pick(w, TICKET), true);
            MissionRules.EndMission(w, 3.5, "ticketed");
        }

        /// <summary>"A few tests for me": walk the line, touch your nose, the alphabet backwards.</summary>
        public static void Sobriety(World w)
        {
            if (!IsStop(w)) return;
            var d = w.driver;
            if (d.state == "in_car")
            {
                DriverActions.DriverSay(w, "Here? In the car? Let me out first, I guess?", true);
                return;
            }
            if (!CanSobriety(w)) return;
            var pass = Vars(w)["drunk"] != "yes" && d.temper.start != "drunk";
            var t = w.t;
            w.proc.sobrietyRun = new ProcedureSobrietyRun {
                pass = pass,
                steps = new List<IncidentDispatch> {
                    new IncidentDispatch {
                        at = t + 2,
                        text = pass
                            ? "Heel to toe, nine steps. Look at me, I am a gymnast."
                            : "One... two... whoa. Who moved the line?",
                    },
                    new IncidentDispatch {
                        at = t + 4.6,
                        text = pass ? "Nose. Left hand, then right. Nailed it." : "Nose? This is my ear. Close enough.",
                    },
                    new IncidentDispatch {
                        at = t + 7.2,
                        text = pass
                            ? "Z, Y, X, W, V, U... want the rest, or is this enough?"
                            : "Z, Y, ... uh ... W? ...No. Hold on. Start over.",
                    },
                    new IncidentDispatch {
                        at = t + 9.4,
                        text = pass ? ">He's steady. He passed." : ">He failed. He is drunk.",
                    },
                },
            };
        }

        internal static string Pick(World w, List<string> lines)
        {
            var story = w.driver.story;
            return story != null ? DialogueStory.WithStoryRng(story, rng => rng.Pick(lines)) : lines[0];
        }
    }
}
