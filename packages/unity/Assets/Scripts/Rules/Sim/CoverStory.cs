// From packages/sim/src/coverStory.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class CoverStory
    {
        /// <summary>
        /// The department's cover story (Dec 20 audit, Eric's "chaos gets a reaction, not a score"): one line
        /// that explains away the worst thing the officer actually did on this call, naming who it happened to.
        /// It replaces scolding with spin. Pure and seeded, so every co-op player reads the same line.
        ///
        /// Picks the most outrageous fact first: a partner, a bystander, a bad shot, a lot of tasing, force
        /// before any words, a dead or runaway suspect. A clean call gets suspicion instead.
        /// </summary>
        /// <summary>A pick that is the same for the same call (seed) and topic.</summary>
        internal static string Pick(double seed, string salt, List<string> list)
        {
            var h = Js.Ushr(Js.Xor32(seed, 2654435769d), 0);
            foreach (var ch in Js.Chars(salt)) h = Js.Ushr(Js.Imul(Js.Xor32(h, ch.CodeAt(0)), 16777619), 0);
            return list[(int)(h % list.Count)];
        }

        internal static string Fill(string s, string who, double n = 0) =>
            s.Replace1(
                Js.Re(@"^\{who\}", ""),
                who.CharOr(0).ToUpperInvariant()
                + who.Slice(1)
            ).ReplaceAll("The {who}", who.Replace1(Js.Re(@"^the ", ""), "The ")).ReplaceAll(
                "the {who}",
                who
            ).ReplaceAll("{who}", who).ReplaceAll("{n}", Js.Str(n));

        internal static readonly Table<List<string>> LINES = new Table<List<string>> {
            ["partnerShot"] = new List<string> {
                "The officer's partner walked into a round the department describes as \"friendly\".",
                "Both officers agree the partner was standing where the bullet was going to be.",
            },
            ["partnerRoughed"] = new List<string> {
                "The officers were conducting an unscheduled training exercise. Both passed.",
                "What looks like one officer assaulting another was a trust exercise. Trust was lost.",
            },
            ["medic"] = new List<string> {
                "The medic was mistaken for a threat because of his loud uniform.",
                "The department reminds medics that running toward an emergency looks suspicious.",
            },
            ["bystanderTaser"] = new List<string> {
                "{who} was tased after making what the officer called \"aggressive eye contact\". {who} has been placed on paid leave.",
                "{who} has been thanked for volunteering for the department's taser calibration program.",
                "{who} \"fit the description\". The description was \"nearby\".",
            },
            ["bystanderGun"] = new List<string> {
                "{who} was struck by a round the department describes as \"self-directed\".",
                "{who} stepped into the officer's line of fire, which the department considers trespassing.",
            },
            ["bystanderSpray"] = new List<string> {
                "{who} was lightly seasoned for officer safety. The department does not apologise for flavour.",
                "{who} has been reclassified as a crowd-control success story.",
            },
            ["bystanderFist"] = new List<string> {
                "{who} walked into the officer's fist at speed. The fist is recovering.",
                "{who} was de-escalated by hand.",
            },
            ["bystanderCar"] = new List<string> {
                "{who} was struck by a patrol car that the department says had the right of way. It was on the sidewalk.",
                "{who} damaged the hood of a patrol car. The department will be sending {who} the bill.",
            },
            ["bystanderBeanbag"] = new List<string> {
                "{who} was struck by a \"less-lethal\" bag of beans, which the department notes was organic.",
            },
            ["phoneShot"] = new List<string> {
                "The {who} was holding a phone, which the officer reasonably took for a phone with a gun in it.",
                "The {who} was filming the officer. The department considers that a weapon.",
            },
            ["badShot"] = new List<string> {
                "The {who} was shot while reaching for an explanation.",
                "The officer felt threatened by the {who}'s general vibe, which has been entered into evidence.",
                "The {who} made a sudden movement, in the officer's memory.",
            },
            ["manyTases"] = new List<string> {
                "The {who} was tased {n} times, once for each concern the officer had.",
                "The {who} was tased {n} times. The department calls this \"thorough\".",
                "{n} taser cycles were used. The {who} has asked that the department stop counting.",
            },
            ["forceFirst"] = new List<string> {
                "Force was used before any questions, which saved everyone time.",
                "The officer skipped the talking part, citing the department's commitment to efficiency.",
            },
            ["dead"] = new List<string> {
                "The {who} died of natural causes, the cause being the officer.",
                "The {who} is no longer a threat to the community, or to anything.",
            },
            ["fled"] = new List<string> {
                "The {who} is not in custody, by choice. The department respects his choice.",
                "The {who} left the scene to continue the investigation on his own.",
            },
            ["sprayed"] = new List<string> {
                "The {who} was pepper-sprayed for his own comfort.",
                "The {who} received a complimentary eye rinse, administered in advance.",
            },
            ["tased"] = new List<string> {
                "The {who} was tased as a courtesy.",
                "The {who} was briefly paused for everyone's safety.",
            },
            ["force"] = new List<string> {
                "Force was used. The department puts the amount at \"some\".",
                "Force was used on the {who}, all of it the approved kind.",
            },
            ["officerShot"] = new List<string> {
                "The officer was shot. The department is investigating where the officer was standing.",
                "The department would like to stress that most of the officer was not shot.",
                "The officer stopped a bullet, and will be written up for not saving it as evidence.",
            },
            ["officerHurt"] = new List<string> {
                "The officer lost a fight. The department has recorded it as a draw.",
                "The {who} assaulted the officer, who has asked that the video be described as \"grainy\".",
            },
            ["shotsFired"] = new List<string> {
                "Shots were fired and nobody was hit. The department calls this a success at both ends.",
                "Several rounds were discharged. The department is confident they all landed somewhere.",
            },
            ["othersHurt"] = new List<string> {
                "Somebody was hurt, and it was not the officer. Internal Affairs is checking twice.",
                "People were hurt on this call. For once the department has nothing to explain, and is explaining it anyway.",
            },
            ["clean"] = new List<string> {
                "Nothing happened. Internal Affairs is suspicious.",
                "No force was used. The officer has been asked to explain himself.",
                "The call ended without incident. Command staff are monitoring the officer for signs of stress.",
            },
        };

        public static string CoverStory_(Recording rec, CoverStoryR r)
        {
            var ev = rec.events;
            var seed = rec.seed;
            var suspect = SharedPronouns.CalledInText(rec.suspect ?? "Driver");
            string Say(string key, string who = null, double n = 0)
            {
                who ??= suspect;
                var text = Pick(seed, key, LINES[key]);
                // "his choice", "his own comfort": the suspect. The clean lines' "himself" is the officer.
                return Fill(
                    who == suspect && text.Contains("{who}") ? SharedPronouns.AboutPerson(text, rec.suspectSex) : text,
                    who,
                    n
                );
            }

            if (ev.Exists(e => e.type == "officerHit" && e.ff != null && ((string)e.by ?? "gun") == "gun"))
                return Say("partnerShot");
            if (ev.Exists(e => e.type == "officerHit" && e.ff != null)) return Say("partnerRoughed");
            var hits = ev.FindAll(e => e.type == "civilianHit" && Js.Same(e.by, "officer"));
            if (hits.Exists(e => e.id.Starts("medic:") && e.weapon != "car")) return Say("medic");
            // The worst thing done to a bystander: a gun, then the taser, spray, fists, beanbag.
            var order = new List<string> { "pistol", "car", "taser", "spray", "fist", "beanbag" };
            var worst = new List<SimEvent>(hits).SortJs(
                (a, b) => (double)(order.IndexOf(a.weapon) - order.IndexOf(b.weapon))
            ).At(0);
            if (worst != null)
            {
                var name = r.civilians.Find(c => c.id == worst.id)?.name ?? "A bystander";
                var key = new Table<string> {
                    ["pistol"] = "bystanderGun",
                    ["taser"] = "bystanderTaser",
                    ["spray"] = "bystanderSpray",
                    ["fist"] = "bystanderFist",
                    ["beanbag"] = "bystanderBeanbag",
                    ["car"] = "bystanderCar",
                };
                return Say(key[worst.weapon], name);
            }
            if (r.unjustified > 0)
            {
                var phone = ev.Exists(e => e.type == "reveal" && e.item == "phone");
                return Say(phone ? "phoneShot" : "badShot");
            }
            double tases = ev.FindAll(e => e.type == "tased").Count;
            if (tases >= 3) return Say("manyTases", suspect, tases);
            if (r.items.Exists(pair => pair.Item1.Starts("Force used before any verbal command")))
                return Say("forceFirst");
            if (r.dead) return Say("dead");
            if (r.fled) return Say("fled");
            if (r.sprayed > 0) return Say("sprayed");
            if (tases > 0) return Say("tased");
            // Beanbags, fists and tackles: "no force was used" is a lie even this department can't print.
            if (ev.Exists(e => e.type == "beanbag" && Js.Truthy(e.hit) && e.critter != true))
                return Say("bystanderBeanbag");
            // Fists only when a fist or a tackle landed: a justified round or a missed dart is not "de-escalated by hand".
            if (ev.Exists(
                    e => e.type == "punch"
                    && Js.Same(e.by, "officer")
                    && Js.Truthy(e.hit)
                    || e.type == "takedown"
                    && e.ok == true
                ))
                return Say("bystanderFist");
            if (r.verdict.tone != "none") return Say("force");
            // No force of ours, but somebody else's: "nothing happened" is for calls where nothing did.
            var hurt = ev.FindAll(e => e.type == "officerHit");
            if (hurt.Exists(e => e.by == null || Js.Same(e.by, "gun"))) return Say("officerShot");
            if (hurt.Count > 0) return Say("officerHurt");
            if (ev.Exists(e => e.type == "civilianHit") || r.injured) return Say("othersHurt");
            if (ev.Exists(e => e.type == "shot")) return Say("shotsFired");
            return Say("clean");
        }
    }
}
