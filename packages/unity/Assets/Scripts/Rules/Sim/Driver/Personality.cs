// From packages/sim/src/driver/personality.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>What a personality is doing right now.</summary>
    public sealed partial class PersonalityState
    {
        public string id;
        /// <summary>Its own dice, so tells and wording never reshuffle the story or anything else.</summary>
        public double rng;
        /// <summary>The officer has reached his window and he has greeted them.</summary>
        public bool greeted;
        /// <summary>Times he has refused the license.</summary>
        public double refusals;
        /// <summary>Times the officer has explained the stop to him.</summary>
        public double explains;
        /// <summary>A tell showing right now, and when the next one comes (-1: not scheduled yet).</summary>
        public PersonalityStateSeatTell seatTell;
        public double nextTell;
        /// <summary>When he next talks to himself while the officer is away (-1: not scheduled yet).</summary>
        public double nextIdle;
        /// <summary>Told to keep his hands on the wheel: no drifting hand until then.</summary>
        public double calmUntil;
        /// <summary>The one thing he is a bit obsessed with (content/dialogue/hooks.json), if any.</summary>
        public string hook;
        /// <summary>The last few lines he said from his own pools, so none comes round again too soon.</summary>
        public List<string> recent;
    }

    public sealed partial class PersonalityStateSeatTell
    {
        public string kind;
        public double until;
    }

    public static class DriverPersonality
    {
        internal static readonly JsonPersonalities JsonPersonalities = Content.Load<JsonPersonalities>("dialogue/personalities.json");
        internal static readonly JsonHooks JsonHooks = Content.Load<JsonHooks>("dialogue/hooks.json");

        /// <summary>
        /// Who the driver is as a person (docs/traffic-stop.md, "Personalities"): rolled once per run from
        /// its own seeded stream, it nudges his mood and lie odds, speaks for him at the key moments of a
        /// stop, and decides which seated tells the officer sees at the window. Everything it keeps is plain
        /// data on `driver.personality`, so a co-op snapshot carries it.
        /// </summary>
        public static readonly List<PersonalityDef> PERSONALITIES = Schemas.Parse<Shape10>(
            Schemas.PersonalitiesFileSchema,
            JsonPersonalities
        ).personalities;

        public static readonly List<HookDef> HOOKS = Schemas.Parse<Shape11>(Schemas.HooksFileSchema, JsonHooks).hooks;

        /// <summary>The types added with mic mode. Tests with fixed seeds keep drawing only from the older six.</summary>
        public static readonly JsSet<string> EXTRA_TYPES = new JsSet<string>(new List<string> {
            "over",
            "bored",
            "theater",
        });

        internal static bool classicOnly = false;

        /// <summary>Tests: draw only the older six types, so seeds tuned before the newer ones keep their person.</summary>
        public static void SetClassicTypesOnly(bool on)
        {
            classicOnly = on;
        }

        /// <summary>How many of his last lines a new pick avoids.</summary>
        public const double RECENT_KEEP = 5;

        /// <summary>Chance a person has a hook at all.</summary>
        internal const double HOOK_ODDS = 0.7;

        public static PersonalityDef PersonalityById(string id) => PERSONALITIES.Find(p => p.id == id);

        /// <summary>The driver's personality definition (undefined on a call without them).</summary>
        public static PersonalityDef DefOf(Driver d)
        {
            return d.personality != null ? PersonalityById(d.personality.id) : null;
        }

        /// <summary>How likely each personality is for this intent and record.</summary>
        internal static double WeightOf(PersonalityDef p, string intent, string record)
        {
            return (p.weight.@base ?? 1) * (p.weight.intent?[intent] ?? 1) * (p.weight.record?[record] ?? 1);
        }

        /// <summary>
        /// Rolls the driver's personality from its own stream (null on a call that has none). `record` is
        /// the story's cast, so a stoner leans to the drinking cast and a warrant driver is rarely a first-timer.
        /// </summary>
        public static PersonalityState RollPersonality(World world, string intent, string record)
        {
            if (world.incident.personalities != true) return null;
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x7e4501a1), 0));
            var pinned = Js.Truthy(world.opts?.personality) ? PersonalityById(world.opts.personality) : null;
            var pool = classicOnly ? PERSONALITIES.FindAll(p => !EXTRA_TYPES.Has(p.id)) : PERSONALITIES;
            var weights = pool.ConvertAll(p => WeightOf(p, intent, record));
            var total = weights.Reduce(0d, (a, b) => a + b);
            var x = rng.Next() * total;
            var pick = pool[pool.Count - 1];
            for (int i = 0; i < pool.Count; i++)
            {
                x -= weights[i];
                if (x < 0)
                {
                    pick = pool[i];
                    break;
                }
            }
            var def = pinned ?? pick;
            return new PersonalityState {
                id = def.id,
                rng = rng.State(),
                greeted = false,
                refusals = 0,
                explains = 0,
                seatTell = null,
                nextTell = -1,
                nextIdle = -1,
                calmUntil = 0,
                hook = rng.Next() < HOOK_ODDS
                && HOOKS.Count != 0
                    ? HOOKS[(int)Math.Floor(rng.Next() * HOOKS.Count)].id
                    : null,
            };
        }

        /// <summary>The driver's hook, if he has one.</summary>
        public static HookDef HookOf(Driver d) =>
            Js.Truthy(d.personality?.hook) ? HOOKS.Find(h => h.id == d.personality.hook) : null;

        /// <summary>Adds the personality's mood offsets to the mood the intent started with.</summary>
        public static void ApplyPersonalityMood(Driver d)
        {
            var def = DefOf(d);
            if (def == null) return;
            foreach (var k in new List<string> { "fear", "anger", "panic", "deception" })
                d.mood[k] = SharedMath.Clamp(d.mood[k].Value + (def.mood[k] ?? 0), 0, 100);
        }

        /// <summary>Multiplier on how often he lies.</summary>
        public static double LieMultiplier(Driver d) => DefOf(d)?.lieOdds ?? 1;

        /// <summary>Runs `fn` with the personality's own dice, saving where they got to.</summary>
        internal static T WithDice<T>(Driver d, Func<Rng, T> fn)
        {
            var p = d.personality;
            var rng = RngRules.CreateRng(0);
            rng.SetState(p.rng);
            var @out = fn(rng);
            p.rng = rng.State();
            return @out;
        }

        internal static void WithDice(Driver d, Action<Rng> fn) =>
            WithDice(d, a1 => { fn(a1); return true; });

        internal static List<string> PoolOf(Driver d, string moment) => DefOf(d)?.lines[moment];

        /// <summary>Picks from `lines`, skipping what he said lately (when there is anything else to say).</summary>
        public static string PickFresh(Driver d, List<string> lines)
        {
            var p = d.personality;
            var recent = p?.recent ?? new List<string>();
            var fresh = lines.FindAll(l => !recent.Contains(l));
            var pool = fresh.Count != 0 ? fresh : lines;
            var text = WithDice(d, rng => rng.Pick(pool));
            if (p != null) p.recent = new List<string>(recent) { text }.Slice(-RECENT_KEEP);
            return text;
        }

        /// <summary>One of the personality's lines for a moment (null: it has none, use the shared ones).</summary>
        public static string PersonalLine(World world, string moment)
        {
            var d = world.driver;
            var lines = PoolOf(d, moment);
            return Js.Truthy(lines?.Count) ? PickFresh(d, lines) : null;
        }

        /// <summary>Says the personality's line for a moment; false when it has none.</summary>
        public static bool PersonalSay(World world, string moment, bool force = true)
        {
            var text = PersonalLine(world, moment);
            if (!Js.Truthy(text)) return false;
            DriverActions.DriverSay(world, text, force);
            return true;
        }

        /// <summary>Lower-cases the first letter after a prefix ("Oh no. yeah, that's..."), unless it is an "I".</summary>
        internal static string LowerFirst(string s) =>
            Js.Re(@"^I\b", "").IsMatch(s) ? s : s.CharOr(0).ToLowerInvariant() + s.Slice(1);

        /// <summary>An opener that ends its own sentence ("Uh-huh.") leaves the answer's capital letter alone.</summary>
        internal static bool RunsOn(string opener) => Js.Re(@"[,\u2014\u2026-]$|\.\.\.$", "").IsMatch(opener.Trim());

        /// <summary>The most words a flavoured answer runs to (about five seconds said aloud).</summary>
        public const double WHY_WORDS = 22;

        internal static double WordsIn(string s) => s.SplitBy(Js.Re(@"\s+", "")).FindAll(x => Js.Truthy(x)).Count;

        /// <summary>Wraps his "why I stopped you" answer in the personality's flavour.</summary>
        public static string FlavourWhy(World world, string answer)
        {
            var d = world.driver;
            if (DefOf(d) == null) return answer;
            var pre = WithDice(
                d,
                rng =>
                {
                    var l = PoolOf(d, "whyPrefix");
                    return Js.Truthy(l?.Count) && rng.Next() < 0.7 ? rng.Pick(l) : null;
                }
            );
            var suf = WithDice(
                d,
                rng =>
                {
                    var l = PoolOf(d, "whySuffix");
                    return Js.Truthy(l?.Count) && rng.Next() < 0.45 ? rng.Pick(l) : null;
                }
            );
            // Short enough to land before the officer's next line: the closer goes first, then the opener.
            var body = Js.Truthy(pre) && RunsOn(pre) ? LowerFirst(answer) : answer;
            var full = new List<string> { pre, body, suf }.FindAll(x => Js.Truthy(x)).Join(" ");
            if (WordsIn(full) <= WHY_WORDS) return full;
            var noCloser = new List<string> { pre, body }.FindAll(x => Js.Truthy(x)).Join(" ");
            return WordsIn(noCloser) <= WHY_WORDS ? noCloser : answer;
        }

        /// <summary>The officer asks for the license: does he refuse this time? (Says so and returns true.)</summary>
        public static bool RefusesLicense(World world)
        {
            var d = world.driver;
            var p = d.personality;
            var def = DefOf(d);
            if (p == null || def == null || p.refusals >= def.refuseLicense || p.explains > 0) return false;
            p.refusals += 1;
            d.compliance = Math.Max(0, d.compliance - 2);
            world.proc.followUps = new List<string> { "explain", "calm" };
            world.proc.followUntil = world.t + 9;
            return PersonalSay(world, "licenseRefuse");
        }

        /// <summary>The lines he hands the license over with: the personality's, giving in if he had refused.</summary>
        public static List<string> LicenseLines(World world)
        {
            var d = world.driver;
            var def = DefOf(d);
            if (def == null) return null;
            var relent = (d.personality?.refusals ?? 0) > 0 ? def.lines["licenseRelent"] : null;
            return relent ?? def.lines["licenseOk"];
        }

        /// <summary>The officer explains the stop: his reaction, if the personality has one (first time, then again).</summary>
        public static bool ExplainSay(World world)
        {
            var p = world.driver.personality;
            if (p == null) return false;
            p.explains += 1;
            var again = p.explains > 1 && PoolOf(world.driver, "explainAgain") != null;
            return PersonalSay(world, again ? "explainAgain" : "explain");
        }

        /// <summary>Dispatch's answer is back: a proud man deflates, a clean one gloats.</summary>
        public static void RecordBack(World world, bool bad)
        {
            var d = world.driver;
            var def = DefOf(d);
            if (def == null || d.state == "down" || d.state == "cuffed") return;
            if (bad && def.foldsOnRecord)
            {
                DriverMood.Bump(world, "anger", -25);
                DriverMood.Bump(world, "fear", 15);
                d.compliance = Math.Min(100, d.compliance + 15);
            }
            PersonalSay(world, bad ? "recordBad" : "recordClean");
        }

        /// <summary>Hands on the wheel: a hand drifting down comes back up, and stays up for a while.</summary>
        public static void HandsOnWheel(World world)
        {
            var p = world.driver.personality;
            if (p == null) return;
            if (p.seatTell?.kind == "drift") p.seatTell = null;
            p.calmUntil = world.t + 15;
        }

        /// <summary>What the officer jotted down about him, once they have met.</summary>
        public static string VibeNote(World world)
        {
            var p = world.driver.personality;
            return p?.greeted == true ? (DefOf(world.driver)?.vibe) : null;
        }

        /// <summary>A driver with a gun on him or in the car (the real warning sign when his hand drifts).</summary>
        public static bool HasGun(World world)
        {
            var d = world.driver;
            var reach = Modifiers.ModReachItem(world.opts.mods, world.seed, world.incident.reachItem.fight);
            return !d.gunOut && (d.waistGun || d.intent == "fight" && reach == "gun");
        }

        /// <summary>Which tells he could show now, repeated to weight them.</summary>
        internal static List<string> EligibleTells(World world, PersonalityDef def)
        {
            var d = world.driver;
            var p = d.personality;
            var @out = new List<string>(def.seatTells) { Js.Spread(def.seatTells) };
            var stash = d.story?.facts.Find(f => f.id == "stash");
            if (stash?.lying == true && !stash.caught)
            {
                @out.Add("glance");
                @out.Add("glance");
            }
            if (HasGun(world))
            {
                @out.Add("glance");
                if (world.t >= p.calmUntil)
                {
                    @out.Add("drift");
                    @out.Add("drift");
                }
            }
            return @out;
        }

        /// <summary>Close enough to the window to read his hands.</summary>
        internal const double READ_M = 3.4;

        /// <summary>Further than this and he is on his own at the car.</summary>
        internal const double AWAY_M = 5.5;

        /// <summary>
        /// Seated drivers: greets the officer at the window, shows tells on a timer while they're near,
        /// and talks to himself while they're away. `fromWindow` is the officer's distance to his door.
        /// </summary>
        public static void UpdateSeated(World world, double fromWindow, bool atWindow)
        {
            var d = world.driver;
            var p = d.personality;
            var def = DefOf(d);
            if (p == null || def == null || Js.Truthy(d.slump)) return;
            var t = world.t;
            if (!p.greeted && atWindow)
            {
                p.greeted = true;
                PersonalSay(world, "greet");
            }
            if (fromWindow < READ_M)
            {
                var every = def.tellEvery ?? new List<double> { 5, 11 };
                if (p.nextTell < 0) p.nextTell = t + WithDice(d, r => r.Range(1.5, 4));
                if (p.seatTell != null && t > p.seatTell.until)
                {
                    p.seatTell = null;
                    p.nextTell = t + WithDice(d, r => r.Range(every[0], every[1]));
                }
                else if (p.seatTell == null && t >= p.nextTell)
                {
                    var kinds = EligibleTells(world, def);
                    if (kinds.Count == 0) p.nextTell = t + 8;
                    else
                    {
                        var kind = WithDice(d, r => r.Pick(kinds));
                        p.seatTell = new PersonalityStateSeatTell {
                            kind = kind,
                            until = t + WithDice(d, r => r.Range(2.6, 4.4)),
                        };
                    }
                }
            }
            else if (p.seatTell != null)
            {
                p.seatTell = null;
                p.nextTell = -1;
            }
            if (!p.greeted) return;
            if (fromWindow < READ_M) p.nextIdle = -1;
            else if (fromWindow > AWAY_M)
            {
                if (p.nextIdle < 0) p.nextIdle = t + WithDice(d, r => r.Range(7, 12));
                else if (t >= p.nextIdle && t >= d.speakAt && PersonalSay(world, "idle", false))
                    p.nextIdle = t + WithDice(d, r => r.Range(16, 26));
            }
        }

        /// <summary>The tell showing now, if any.</summary>
        public static string SeatTellKind(Driver d) => d.personality?.seatTell?.kind;

        internal static readonly Table<Table<double?>> SEAT_ADJUST = new Table<Table<double?>> {
            ["grip"] = new Table<double?> { ["spineX"] = 0.02 },
            ["glance"] = new Table<double?>(),
            ["drift"] = new Table<double?> { ["shRx"] = 0.05, ["elR"] = -0.15, ["spineX"] = 0.08 },
            ["film"] = new Table<double?> { ["shRx"] = -1.45, ["shRz"] = 0.15, ["elR"] = -1 },
            ["eat"] = new Table<double?> { ["shRx"] = -1.05, ["elR"] = -1.75, ["headX"] = 0.12 },
            ["clock"] = new Table<double?> { ["shLx"] = -0.8, ["elL"] = -1.55, ["headX"] = 0.15 },
        };

        /// <summary>The seated body for what he is doing: the usual sit, with the tell's arm or head changed.</summary>
        public static List<double> SeatPose(Driver d)
        {
            var kind = SeatTellKind(d);
            if (!Js.Truthy(kind)) return SkeletonRules.POSES["sit"];
            var adj = SEAT_ADJUST[kind];
            return SkeletonRules.POSE_KEYS.Map((k, i) => adj[k] ?? SkeletonRules.POSES["sit"][(int)i]);
        }

        /// <summary>Which way he turns: a glance goes across the car, away from the window. Null: no change.</summary>
        public static double? SeatLook(Driver d, double faceYaw, double ahead)
        {
            return SeatTellKind(d) == "glance"
                ? ahead + (SharedMath.WrapAngle(faceYaw - ahead) >= 0 ? -0.8 : 0.8)
                : (double?)null;
        }
    }
}
