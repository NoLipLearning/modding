// From packages/sim/src/ia.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class IaCard
    {
        /// <summary>Each policy broken: a made-up section number and what was done.</summary>
        public List<IaCardViolations> violations;
        public string consequence;
        /// <summary>One satirical line from the department about it.</summary>
        public string memo;
        /// <summary>The department's cover story: the worst thing done on this call, explained away (coverStory.ts).</summary>
        public string cover;
        /// <summary>Weeks of paid leave, when the consequence is paid leave: doubles with each broken policy.</summary>
        public double? weeks;
        /// <summary>What happened to each person afterwards: the suspect, extra suspects, hurt bystanders.</summary>
        public List<IaCardFates> fates;
    }

    public sealed partial class IaCardViolations
    {
        public string code;
        public string text;
    }

    public sealed partial class IaCardFates
    {
        public string who;
        public string fate;
    }

    public static class Ia
    {
        /// <summary>A section number that is always the same for the same wording.</summary>
        internal static readonly Table<string> ROUGHED = new Table<string> {
            ["taser"] = "Tased your own partner",
            ["spray"] = "Pepper-sprayed your own partner",
            ["beanbag"] = "Shot your own partner with a beanbag",
            ["fist"] = "Punched your own partner",
        };

        internal static string Code(string text)
        {
            var h = 2166136261d;
            foreach (var ch in Js.Chars(text)) h = Js.Ushr(Js.Imul(Js.Xor32(h, ch.CodeAt(0)), 16777619), 0);
            return $"§{Js.Str(h % 9 + 1)}.{Js.Str(Js.Ushr(h, 4) % 40)}";
        }

        /// <summary>A pick that is the same for the same call (seed) and topic, so co-op players agree.</summary>
        internal static T Pick<T>(double seed, string salt, List<T> list)
        {
            var h = Js.Ushr(seed, 0);
            foreach (var ch in Js.Chars(salt)) h = Js.Ushr(Js.Imul(Js.Xor32(h, ch.CodeAt(0)), 16777619), 0);
            return list[(int)(h % list.Count)];
        }

        internal static readonly Table<List<string>> MEMOS = new Table<List<string>> {
            ["Promoted"] = new List<string> {
                "Textbook. The union is suspicious. Congratulations, Sergeant.",
                "Nobody got hurt and the paperwork is legible. Promoted on the spot.",
            },
            ["Commended"] = new List<string> {
                "A letter of commendation goes in your file. Nobody will read it.",
                "Solid work. You get a coffee mug that says \"Not Indicted\".",
            },
            ["Cleared"] = new List<string> {
                "No findings. Internal Affairs is suspicious.",
                "Cleared. IA was at lunch anyway.",
                "No findings. Go back out there and try harder to get some.",
            },
            ["Paid leave"] = new List<string> {
                "Pending a review that will never end.",
                "Enjoy Cabo. The investigation will find you did nothing wrong.",
                "Full benefits, and a GoFundMe someone started for you.",
                "The union sends its warmest regards and a fruit basket.",
                "You have been awarded a medal for restraint, to be presented in your absence.",
            },
            ["Fired"] = new List<string> {
                "Terminated. Even the union hung up. Hired by the next county over by Friday.",
                "Fired. Your badge has been fed to a shredder. You get to keep the mustache.",
            },
        };

        /// <summary>Co-op: one partner roughed up the other. The department calls it team building.</summary>
        internal static readonly List<string> PARTNER_MEMOS = new List<string> {
            "Ruled a \"team-building exercise.\" Both officers placed on paid leave. Together. In Cabo.",
            "IA reviewed the bodycam, laughed for six minutes, and filed it under \"morale\".",
            "Your partner has filed a complaint. It was lost. Paid leave while we look for it.",
        };

        /// <summary>Co-op: one partner shot the other. Even here, that's too far.</summary>
        internal static readonly List<string> PARTNER_SHOT_MEMOS = new List<string> {
            "You shot your partner. The union said \"we can't spin that\" for the first time in its history. Fired.",
            "Fired. Your partner will be fine. Your partner is also the one writing your evaluation.",
        };

        /// <summary>How the main suspect ended up, for a serious call's own words.</summary>
        public static string HowHeEnded(IHowHeEndedR r) =>
            r.dead ? "dead" : r.injured ? "hurt" : r.cuffed ? "held" : "free";

        public static IaCard IaCard(Recording rec, CoverStoryR r)
        {
            var ev = rec.events;
            var seed = rec.seed;
            var violations = r.items.FindAll(pair => pair.Item2 < 0).ConvertAll(
                pair => new IaCardViolations { code = Code(pair.Item1), text = pair.Item1 }
            );
            var shotMedic = ev.Exists(
                e => e.type == "civilianHit"
                && Js.Same(e.by, "officer")
                && (e.weapon ?? "pistol") == "pistol"
                && e.id.Starts("medic:")
            );
            // Friendly fire: a round in a partner is a firing offence; a taser or a fist is "a training exercise".
            var shotCop = ev.Exists(e => e.type == "officerHit" && e.ff != null && ((string)e.by ?? "gun") == "gun");
            var roughedCop = ev.Find(
                e => e.type == "officerHit"
                && e.ff != null
                && Js.Truthy(e.by)
                && !Js.Same(e.by, "gun")
                && !Js.Same(e.by, "car")
            );
            var serious = r.unjustified > 0 || r.civiliansHitByOfficer > 0 || shotCop || roughedCop != null;
            var killedBystander = r.civilians.Exists(c => c.outcome == "killed");

            string consequence = null;
            // A partner, a medic or a killing without cause: the only things even this department can't spin.
            // Everything else, however chaotic, is paid leave (Dec 20: chaos gets a reaction, not a scolding).
            if (shotCop || shotMedic || r.unjustified > 0 && (killedBystander || r.dead)) consequence = "Fired";
            else if (serious) consequence = "Paid leave";
            else if (r.grade == "F" || r.grade == "D") consequence = "Paid leave";
            else if (r.grade == "S" && violations.Count == 0) consequence = "Promoted";
            else if ((r.grade == "A" || r.grade == "S") && violations.Count <= 1) consequence = "Commended";
            else consequence = "Cleared";

            var found = ev.FlatMap(
                e => e.type == "search" ? e.finds ?? new List<IPersonnelEntry>() : new List<IPersonnelEntry>()
            );
            // Pulled a weapon on camera: nobody walks out of that one "innocent".
            var armed = ev.Exists(
                e => !Js.Truthy(e.si)
                && (e.type == "reveal"
                && e.item != "phone"
                || e.type == "stab")
            );
            var evidence = found.Exists(f => f.kind != "junk") || ev.Exists(e => e.type == "search" && e.found == "gun") || ev.Exists(
                e => e.type == "k9"
                && e.result == "alert"
            ) || armed || rec.slump == "drunk" || Js.Re(@"warrant|stolen|DUI|arrest", "i").IsMatch(r.outcome);
            var tainted = r.unjustified > 0;
            // Him, not a bystander: they take whoever is worst.
            var toHospital = ev.Exists(e => e.type == "emsTransport" && e.patient == "driver");

            var boom = ev.Exists(e => e.type == "emsBoom" && e.patient == "driver");

            var shotDown = ev.Exists(e => e.type == "down" && !Js.Truthy(e.si) && e.ragdoll == true);

            var fates = new List<IaCardFates>();
            string fate = null;
            if (rec.serious != null) fate = rec.serious.fates[HowHeEnded(r)];
            else if (r.dead)
                fate = Pick(
                    seed,
                    "dead",
                    new List<string> {
                        "Pronounced dead at the scene.",
                        "Deceased. The family has retained a lawyer with a billboard.",
                    }
                );
            else if (boom)
                fate = Pick(
                    seed,
                    "boom",
                    new List<string> {
                        "Survived the ambulance. Was billed for all of it.",
                        "Left in one ambulance. Arrived in several. Expected to recover, and to sue.",
                        "Walked the rest of the way to the hospital. Out of network.",
                    }
                );
            else if (r.fled || r.officerDown && armed && !r.cuffed && !r.injured && !toHospital && !shotDown)
                fate = Pick(
                    seed,
                    "fled",
                    new List<string> {
                        "Still at large. Posted your bodycam footage with a laughing emoji.",
                        "Never found. Rumored to be running a food truck two towns over.",
                    }
                );
            else if ((r.injured || toHospital) && Pick(seed, "hosp", new List<bool> { true, false, false }))
                fate = "Died later in hospital. The department called it \"a medical event\".";
            else if (r.cuffed && tainted)
                fate = Pick(
                    seed,
                    "taint",
                    new List<string> {
                        "Case thrown out over the officer's conduct. Sued the city and won $2.1 million.",
                        "Acquitted. The jury watched the bodycam twice and laughed once.",
                    }
                );
            else if (r.cuffed && evidence)
                fate = Pick(
                    seed,
                    "conv",
                    new List<string> {
                        "Convicted. Took a plea deal before lunch.",
                        "Convicted. Sentenced to 18 months and a court-ordered podcast hiatus.",
                        "Convicted. Blamed the officer's \"energy\" at sentencing.",
                    }
                );
            else if (r.cuffed)
                fate = Pick(
                    seed,
                    "drop",
                    new List<string> {
                        "Released without charges. Innocent, and now deeply online about it.",
                        "Charges dropped. Wrote a one-star review of the department.",
                    }
                );
            else if (r.injured) fate = "Recovered. Suing the city for an amount with a lot of zeros.";
            else
                fate = Pick(
                    seed,
                    "home",
                    new List<string> {
                        "Went home. Told everyone at dinner.",
                        "Free to go. Innocent, and late for work.",
                    }
                );
            fates.Add(new IaCardFates { who = SharedPronouns.CalledFirst(rec.suspect), fate = fate });
            foreach (var x in r.extras ?? new List<ExtraReview>())
            {
                var f = x.outcome == "custody"
                    ? (evidence && !tainted ? "Convicted as an accessory." : "Released. Charges dropped.")
                    : x.outcome == "dead"
                        ? "Deceased."
                        : x.outcome == "fled"
                            ? "Got away."
                            : x.outcome == "down" ? "Recovered in hospital, then sued." : "Went home.";
                fates.Add(new IaCardFates { who = x.label, fate = f });
            }
            foreach (var c in r.civilians)
                if (c.outcome == "hurt" || c.outcome == "killed")
                    fates.Add(
                        new IaCardFates {
                            who = c.name,
                            fate = c.outcome == "killed"
                                ? "Killed in the crossfire. The city settled quietly."
                                : "Recovered. Settled with the city out of court.",
                        }
                    );
            if (shotMedic)
                fates.Add(
                    new IaCardFates {
                        who = "Medic 7",
                        fate = ev.Exists(e => e.type == "civilianHit" && e.id.Starts("medic:") && e.dead == true)
                            ? "Killed in the crossfire. The city settled quietly."
                            : "Survived. Now wears a vest that says \"NOT A SUSPECT\".",
                    }
                );

            if (shotCop)
                violations.Add(new IaCardViolations { code = Code("partner shot"), text = "Shot your own partner" });
            else if (roughedCop?.type == "officerHit")
                violations.Add(
                    new IaCardViolations {
                        code = Code("partner roughed"),
                        text = ROUGHED[(string)roughedCop.by] ?? "Punched your own partner",
                    }
                );
            var memo = consequence == "Paid leave"
            && roughedCop?.type == "officerHit"
                ? Pick(seed, "partner", PARTNER_MEMOS)
                : consequence == "Fired"
                && shotCop
                    ? Pick(seed, "partnerShot", PARTNER_SHOT_MEMOS)
                    : Pick(seed, consequence, MEMOS[consequence]);
            var cover = rec.serious != null
                ? rec.serious.cover[r.civiliansHitByOfficer > 0 ? "bystander" : HowHeEnded(r)]
                : CoverStory.CoverStory_(rec, r);
            if (consequence != "Paid leave")
                return new IaCard {
                    violations = violations,
                    consequence = consequence,
                    memo = memo,
                    fates = fates,
                    cover = cover,
                };
            // The worse it gets, the longer the holiday: 1, 2, 4, 8... weeks, capped at a year.
            var weeks = Math.Min(52, V8.Pow(2, Math.Min(6d, violations.Count)));
            var head = weeks == 52
                ? "A full year of paid leave."
                : $"{Js.Str(weeks)} {(weeks == 1 ? "week" : "weeks")} paid leave.";
            return new IaCard {
                violations = violations,
                consequence = consequence,
                memo = $"{head} {memo}",
                fates = fates,
                cover = cover,
                weeks = weeks,
            };
        }
    }
}
