// From packages/sim/src/modifiers.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ModDef
    {
        public string id;
        public string name;
        /// <summary>One line, in the department's voice.</summary>
        public string blurb;
        /// <summary>The daily roll never picks two modifiers from one group.</summary>
        public string group;
        /// <summary>
        /// The first UTC date ("YYYY-MM-DD") the daily roll may pick it. Modifiers added later carry one,
        /// so the days already played keep the modifiers they had.
        /// </summary>
        public string since;
    }

    public sealed partial class ModIntentOddsOdds
    {
        public double fight;
        public double comply;
    }

    /// <summary>What dispatch says (and the MDT shows) about a call, and what is really there.</summary>
    public sealed partial class Told
    {
        public string kind;
        public string address;
    }

    public static class Modifiers
    {
        /// <summary>The day the second batch of modifiers joined the daily roll.</summary>
        internal const string BATCH_2 = "2026-12-02";

        public static readonly List<ModDef> MODIFIERS = new List<ModDef> {
            new ModDef {
                id = "fullMoon",
                name = "Full Moon",
                blurb = "Everyone is a little weirder. Suspects run, argue and howl more often.",
                group = "weather",
            },
            new ModDef {
                id = "heatwave",
                name = "Heatwave",
                blurb = "Suspects tire fast and snap faster. The whole night looks like a fever dream.",
                group = "weather",
            },
            new ModDef {
                id = "rain",
                name = "Rain Night",
                blurb = "Wet, dark and hard to see. Nobody wants to fight in the rain. Everybody wants to run home.",
                group = "weather",
                since = BATCH_2,
            },
            new ModDef {
                id = "rookie",
                name = "Rookie Partner",
                blurb = "Rides along and narrates. Has never once been helpful.",
                group = "dispatch",
            },
            new ModDef {
                id = "fog",
                name = "Fog of Paperwork",
                blurb = "Dispatch details are vague, outdated or flat wrong.",
                group = "dispatch",
            },
            new ModDef {
                id = "viral",
                name = "Going Viral",
                blurb = "Everyone is filming. Half the things people pull out are phones. Don't shoot a phone.",
                group = "dispatch",
                since = BATCH_2,
            },
            new ModDef {
                id = "taser5",
                name = "Taser at 5%",
                blurb = "One shot, no spare cartridges. Do not spend it on a bystander.",
                group = "gear",
            },
            new ModDef {
                id = "budget",
                name = "Budget Cuts",
                blurb = "One spare magazine, and backup is a rumour. The money went to a mural.",
                group = "gear",
            },
            new ModDef {
                id = "surplus",
                name = "Taser Surplus",
                blurb = "Procurement ordered 400 tasers by mistake. Three spare cartridges, one spare magazine.",
                group = "gear",
                since = BATCH_2,
            },
            new ModDef {
                id = "donut",
                name = "Donut Run",
                blurb = "Bonus XP for clearing calls fast. The donuts are getting cold.",
                group = "xp",
            },
            new ModDef {
                id = "manual",
                name = "Nobody Reads the Manual",
                blurb = "Key hints are off. +50% XP for figuring it out yourself.",
                group = "xp",
            },
            new ModDef {
                id = "audit",
                name = "Audit Week",
                blurb = "Internal Affairs is reading every report. S and A grades pay extra. Everything else pays in paperwork.",
                group = "xp",
                since = BATCH_2,
            },
        };

        internal static readonly List<string> IDS = MODIFIERS.ConvertAll(m => m.id);

        public static bool IsModId(object v) => IDS.Contains((string)v);

        public static ModDef ModById(string id) => MODIFIERS.Find(m => m.id == id);

        public static bool HasMod(List<string> mods, string id) => mods?.Contains(id) == true;

        /// <summary>Keeps known, distinct ids in the catalogue's order (anything else a save or a peer sent is dropped).</summary>
        public static List<string> CleanMods(object raw)
        {
            // (A list of words or of anything: the co-op host sends words.)
            var list = new List<object>();
            if (Js.IsList(raw)) foreach (var x in (System.Collections.IEnumerable)raw) list.Add(x);
            return IDS.FindAll(id => list.Contains(id));
        }

        /// <summary>32-bit FNV-1a of a string, as a seed the sim accepts (0 to 2^31-1).</summary>
        public static double HashSeed(string text)
        {
            var h = 2166136261d;
            for (int i = 0; i < text.Length; i++) h = Js.Ushr(Js.Imul(Js.Xor32(h, text.CodeAt(i)), 0x01000193), 0);
            return Js.And32(h, 0x7fffffff);
        }

        /// <summary>The Daily Shift's seed: the same for every player on one UTC date ("YYYY-MM-DD").</summary>
        public static double DailySeed(string date) => HashSeed($"paid-leave-pd-daily:{date}");

        internal static readonly List<string> GROUPS = new List<string> { "weather", "dispatch", "gear", "xp" };

        /// <summary>Today's two modifiers: two different groups, one modifier from each, rolled from the date alone.</summary>
        public static List<string> DailyMods(string date)
        {
            var rng = RngRules.CreateRng(HashSeed($"paid-leave-pd-mods:{date}"));
            var first = Math.Floor(rng.Next() * GROUPS.Count);
            var second = (first + 1 + Math.Floor(rng.Next() * (GROUPS.Count - 1))) % GROUPS.Count;
            string Pick(string g) =>
                rng.Pick(
                    MODIFIERS.FindAll(
                        m => m.group == g
                        && (!Js.Truthy(m.since)
                        || string.CompareOrdinal(m.since, date) <= 0)
                    )
                ).id;
            var chosen = new List<string> { Pick(GROUPS[(int)first]), Pick(GROUPS[(int)second]) };
            return IDS.FindAll(id => chosen.Contains(id));
        }

        /// <summary>"Full Moon + Rookie Partner".</summary>
        public static string ModNames(List<string> mods) => mods.ConvertAll(m => ModById(m).name).Join(" + ");

        // ---- effects -------------------------------------------------------------------------------
        /// <summary>
        /// The loadout for a shift's mods: Taser at 5% has no spare cartridge, Budget Cuts one spare magazine,
        /// and the Taser Surplus three more cartridges but one spare magazine.
        /// </summary>
        public static Equipment ModEquipment(Equipment eq, List<string> mods)
        {
            if (!Js.Truthy(mods?.Count)) return eq;
            return new Equipment(eq) {
                pistol = HasMod(mods, "budget")
                || HasMod(mods, "surplus")
                    ? new EquipmentPistol(eq.pistol) { mags = Math.Min(eq.pistol.mags, 1) }
                    : eq.pistol,
                taser = HasMod(mods, "taser5")
                    ? new EquipmentTaser(eq.taser) { spareCartridges = 0 }
                    : HasMod(mods, "surplus")
                        ? new EquipmentTaser(eq.taser) { spareCartridges = eq.taser.spareCartridges + 3 }
                        : eq.taser,
            };
        }

        /// <summary>
        /// The odds a suspect fights or complies, shifted: under a full moon fewer people stay calm, and
        /// the ones who don't split between fighting and running; in the rain fewer fight and more run.
        /// Odds are `fight`, `comply`; the rest flee.
        /// </summary>
        public static IModIntentOddsOdds ModIntentOdds(IModIntentOddsOdds odds, List<string> mods)
        {
            var fight = odds.fight;
            var comply = odds.comply;
            if (HasMod(mods, "fullMoon"))
            {
                comply = Math.Max(0, comply - 0.26);
                fight = Math.Min(1, fight + 0.1);
            }
            if (HasMod(mods, "rain")) fight = Math.Max(0, fight - 0.1);
            return fight == odds.fight
            && comply == odds.comply
                ? (IModIntentOddsOdds)odds
                : new ModIntentOddsOdds { fight = fight, comply = comply };
        }

        /// <summary>
        /// Going Viral: what a suspect who meant to fight actually pulls out. On about half the calls
        /// (picked from the seed, so every peer and replay agrees) the gun is a phone, and he films instead.
        /// </summary>
        public static string ModReachItem(List<string> mods, double seed, string item)
        {
            if (item != "gun" || !HasMod(mods, "viral")) return item;
            return HashSeed($"viral:{Js.Str(seed)}") % 2 == 0 ? "phone" : item;
        }

        /// <summary>A suspect's starting mood, nudged: a full moon and a heatwave both make people grumpier.</summary>
        public static Mood ModMood(Mood mood, List<string> mods)
        {
            double anger = (HasMod(mods, "fullMoon") ? 12 : 0) + (HasMod(mods, "heatwave") ? 18 : 0);
            if (!Js.Truthy(anger)) return mood;
            return new Mood(mood) { anger = Math.Min(100, mood.anger + anger) };
        }

        /// <summary>How fast a suspect can still run `t` seconds into a call: a heatwave wears them out.</summary>
        public static double ModStamina(double t, List<string> mods)
        {
            return HasMod(mods, "heatwave") ? Math.Max(0.5, 1 - t / 110) : 1;
        }

        // ---- the rookie, the moon and the paperwork -----------------------------------------------
        public const string PARTNER = "Dale";

        public static readonly List<string> QUIPS = new List<string> {
            "Is it weird that I can hear my own pulse? Asking for me.",
            "I am 90 percent sure I locked the car. The other 10 percent is doing a lot of work.",
            "Should I be writing this down? What if I write it down wrong?",
            "I brought snacks. They are mine.",
            "Want me to hold the thing? I can hold the thing.",
            "Stay calm, everyone. I am mostly saying that for me.",
            "Quick question: which one is the siren?",
            "That guy is staring at us. Oh. It is a mailbox.",
            "My training officer said \"trust your gut.\" My gut said \"lunch.\"",
            "I could take him. I have not been asked to. But I could.",
            "Do we say \"ten four\" or \"copy\"? I have been saying both.",
            "I think I left the stove on. At the academy. In 2019.",
        };

        internal static readonly List<string> RAIN_LINES = new List<string> {
            "Be advised, heavy rain tonight. Suspects are running for cover. So is dispatch.",
            "All units, it is raining. Your cruiser windows are not, in fact, closed.",
            "Rain advisory: the department umbrella has been checked out. By the chief. In 2021.",
        };

        internal static readonly List<string> VIRAL_LINES = new List<string> {
            "Heads up, everyone out there is filming tonight. Smile, and check what is in their hand before you do anything.",
            "All units, the press office reminds you a phone is not a weapon. It just feels like one.",
            "Be advised, last night's stop has two million views. Do not make tonight's.",
        };

        internal static readonly List<string> MOON_LINES = new List<string> {
            "Be advised, full moon tonight. Every caller is exactly as normal as they sound.",
            "All units, full moon. Please do not engage with the owl.",
            "Dispatch notes the moon is full and the staff are not. Stay safe.",
        };

        internal static double Mix(double a, double b) => HashSeed($"{Js.Str(a)}:{Js.Str(b)}");

        /// <summary>
        /// The rookie partner's remark for a clock reading, or null. He talks every `every` seconds of the
        /// world he is in; which line is a function of the seed and the count, so it needs no saved state.
        /// </summary>
        public static string PartnerQuip(List<string> mods, double seed, double t, double dt, double every)
        {
            if (!HasMod(mods, "rookie")) return null;
            var n = Math.Floor(t / every);
            if (n < 1 || n == Math.Floor((t - dt) / every)) return null;
            return QUIPS[(int)(Mix(seed, n) % QUIPS.Count)];
        }

        /// <summary>Dispatch's remark when a call starts under a full moon (once, shortly after it begins).</summary>
        public static string MoonLine(List<string> mods, double seed, double t, double dt)
        {
            if (!HasMod(mods, "fullMoon")) return null;
            var at = 2.5;
            if (t < at || t - dt >= at) return null;
            return MOON_LINES[(int)(seed % MOON_LINES.Count)];
        }

        /// <summary>Dispatch's word on the rain and the cameras, a couple of seconds after a call starts (once each).</summary>
        public static string WeatherLine(List<string> mods, double seed, double t, double dt, bool night = true)
        {
            bool Due(double at) => t >= at && t - dt < at;
            // By day, only the lines that don't say "tonight".
            List<string> Fit(List<string> lines) =>
                night ? lines : lines.FindAll(l => !Js.Re(@"\btonight\b|\blast night\b", "i").IsMatch(l));
            string Pick(List<string> lines) => Fit(lines)[(int)(seed % Fit(lines).Count)];
            if (HasMod(mods, "rain") && Due(4.5)) return Pick(RAIN_LINES);
            if (HasMod(mods, "viral") && Due(7)) return Pick(VIRAL_LINES);
            return null;
        }

        internal static readonly Table<string> VAGUE_KINDS = new Table<string> {
            ["traffic stop"] = "Vehicle matter",
            ["domestic disturbance"] = "Noise, possibly yelling",
            ["welfare check"] = "Somebody is a concern",
            ["person in crisis"] = "A feeling, reported",
            ["shoplifter"] = "Retail incident",
            ["slumped driver"] = "Parking irregularity",
            ["barricaded man"] = "Door situation",
            ["fight at the anchor bar"] = "Hospitality dispute",
            ["armed man at the gas station"] = "Gas station, something",
        };

        /// <summary>
        /// Fog of Paperwork: dispatch gets the call's details wrong now and then. `roll` is a draw in 0-1
        /// from the shift's own stream. Returns what was said, or null when dispatch got it right.
        /// </summary>
        public static ITold FogTold(string kind, string address, double roll, double roll2)
        {
            if (roll < 0.25) return null;
            var vague = VAGUE_KINDS[kind.ToLowerInvariant()] ?? $"{kind}, probably";
            if (roll < 0.62) return new Told { kind = vague, address = address };
            // Same street, wrong number.
            var m = Js.Exec(Js.Re(@"^(\d+)(\s.*)$", ""), address);
            var wrong = m != null
                ? $"{Js.Str(Js.Num(m.At(1)) + 2 + Math.Floor(roll2 * 40))}{m.At(2)}"
                : $"across from {address}";
            return new Told { kind = kind, address = wrong };
        }

        public static string FOG_CORRECTION(string kind, string address) =>
            $"Correction: it is a {kind.ToLowerInvariant()} at {address}. The paperwork regrets the error.";

        // ---- XP -------------------------------------------------------------------------------------
        /// <summary>Seconds from taking a call to clearing it, for the Donut Run bonus tiers.</summary>
        internal static readonly List<List<double>> DONUT_TIERS = new List<List<double>> {
            new List<double> { 180, 20 },
            new List<double> { 300, 10 },
        };

        /// <summary>Audit Week's bonus by grade, as a share of the call's own XP.</summary>
        internal static readonly Table<double?> AUDIT_BONUS = new Table<double?> { ["S"] = 0.6, ["A"] = 0.3 };

        /// <summary>
        /// Extra XP a modifier pays on a call that was worth `base` XP: a line each, in the department's
        /// voice. `seconds` is accept-to-clear (null when unknown); `grade` is the call's grade.
        /// </summary>
        public static List<(string, double)> ModCallXp(
            List<string> mods,
            double @base,
            double? seconds,
            string grade = null
        )
        {
            var parts = new List<(string, double)>();
            if (HasMod(mods, "donut") && seconds != null)
            {
                var tier = DONUT_TIERS.Find(pair => seconds.Value <= pair[0]);
                if (tier != null) parts.Add(("Donut Run: quick clear", tier[1]));
            }
            if (HasMod(mods, "manual") && @base > 0) parts.Add(("Never read the manual", Js.Round(@base * 0.5)));
            var audit = Js.Truthy(grade) ? AUDIT_BONUS[grade] : (double?)null;
            if (HasMod(mods, "audit") && Js.Truthy(audit) && @base > 0)
                parts.Add(("Audit Week: survived", Js.Round(@base * audit.Value)));
            return parts;
        }

        /// <summary>What finishing the day's official Daily Shift pays, on top of its calls.</summary>
        public const double DAILY_BONUS_XP = 25;
    }
}
