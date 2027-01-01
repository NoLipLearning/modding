// From packages/sim/src/driver/temper.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Temperament: how a person reads at a glance. Every suspect rolls one of four (calm, nervous, drunk,
    /// hostile) from their own seeded stream, so it never reshuffles the call. It sits on top of the hidden
    /// fear/anger/panic numbers (`mood.ts`): the roll nudges them, and the numbers flip it back and forth
    /// as the officer treats the person well or badly. Plain data on the driver, so a co-op snapshot carries it.
    /// </summary>
    public sealed partial class TemperState
    {
        public string kind;
        /// <summary>The one he started the call with; a drunk who settles down goes back to drunk, not calm.</summary>
        public string start;
        /// <summary>Its own dice (lines and wording), so nothing here moves the call's main stream.</summary>
        public double rng;
        /// <summary>When it last flipped (flips are spaced out so a caption is never a flicker).</summary>
        public double flipAt;
        /// <summary>The officer has been close enough to take his measure: the notebook may say how he seems.</summary>
        public bool seen;
    }

    public sealed partial class Flip
    {
        public string to;
        public string why;
    }

    public sealed partial class Flip2
    {
        public string from;
        public Flip flip;
        public string text;
    }

    public static class DriverTemper
    {
        public static readonly List<string> TEMPERS = new List<string> { "calm", "nervous", "drunk", "hostile" };

        public static TemperState NewTemper() =>
            new TemperState { kind = "calm", start = "calm", rng = 1, flipAt = -99, seen = false };

        /// <summary>Rolling odds by what the person means to do.</summary>
        internal static readonly Table<Table<double?>> WEIGHTS = new Table<Table<double?>> {
            ["comply"] = new Table<double?> {
                ["calm"] = 0.45,
                ["nervous"] = 0.35,
                ["drunk"] = 0.08,
                ["hostile"] = 0.12,
            },
            ["flee"] = new Table<double?> { ["calm"] = 0.05, ["nervous"] = 0.65, ["drunk"] = 0.15, ["hostile"] = 0.15 },
            ["fight"] = new Table<double?> { ["calm"] = 0.05, ["nervous"] = 0.15, ["drunk"] = 0.2, ["hostile"] = 0.6 },
        };

        /// <summary>A small push to the hidden numbers, so a nervous man starts jumpy and a hostile one starts hot.</summary>
        internal static readonly Table<Table<double?>> OFFSET = new Table<Table<double?>> {
            ["calm"] = new Table<double?> { ["anger"] = -3, ["panic"] = -3 },
            ["nervous"] = new Table<double?> { ["fear"] = 10, ["panic"] = 18 },
            ["drunk"] = new Table<double?> { ["anger"] = 4, ["fear"] = -8 },
            ["hostile"] = new Table<double?> { ["anger"] = 32 },
        };

        /// <summary>How well orders land: calm people listen, a drunk or a hostile one does not.</summary>
        internal static readonly Table<double?> LISTEN = new Table<double?> {
            ["calm"] = 1.1,
            ["nervous"] = 0.95,
            ["drunk"] = 0.7,
            ["hostile"] = 0.75,
        };

        public static double TemperListen(Driver d) => LISTEN[d.temper.kind].Value;

        /// <summary>What the cue bar and the notebook say.</summary>
        public static readonly Table<string> TEMPER_WORD = new Table<string> {
            ["calm"] = "calm",
            ["nervous"] = "nervous",
            ["drunk"] = "drunk",
            ["hostile"] = "hostile",
        };

        internal static T WithDice<T>(Driver d, Func<Rng, T> fn)
        {
            var rng = RngRules.CreateRng(0);
            rng.SetState(d.temper.rng);
            var @out = fn(rng);
            d.temper.rng = rng.State();
            return @out;
        }

        internal static void WithDice(Driver d, Action<Rng> fn) =>
            WithDice(d, a1 => { fn(a1); return true; });

        /// <summary>Who is drunk on a call: the stop's story says so, a slumped driver may be, a bar is full of them.</summary>
        internal static double DrunkWeight(World world, Driver d, double @base)
        {
            var story = d.story?.vars["drunk"];
            if (Js.Truthy(story)) return story == "yes" ? 1000000 : 0;
            if (SharedGenerator.CallKey((ICallKeyInc)world.incident) == "bar-fight") return @base * 4;
            return @base;
        }

        /// <summary>
        /// Rolls a person's temperament and shifts their mood to match. `key` keeps each person's dice apart
        /// (0 = the main suspect, n = the nth extra). A pinned temper (tests, developer menu) wins for the main one.
        /// </summary>
        public static void RollTemper(World world, Driver d, double key)
        {
            var rng = RngRules.CreateRng(
                Js.Ushr(Js.Xor32(Js.Xor32(world.seed, 0x51a7c3d9), Js.Imul(key + 1, 2654435761d)), 0)
            );
            var pinned = key == 0
                ? world.opts.temper ?? world.incident.roles.driver.temper
                : world.incident.roles.extras?.At(key - 1)?.temper;
            string kind = null;
            if (Js.Truthy(pinned)) kind = pinned;
            else if (d.slump == "drunk") kind = "drunk";
            else if (Js.Truthy(d.slump)) kind = "nervous";
            else
            {
                var w = TEMPERS.ConvertAll(
                    k => (k == "drunk"
                        ? DrunkWeight(world, d, WEIGHTS[d.intent]["drunk"].Value)
                        : WEIGHTS[d.intent][k]).Value
                );
                var total = w.Reduce(0d, (a, b) => a + b);
                var x = rng.Next() * total;
                kind = "calm";
                for (int i = 0; i < TEMPERS.Count; i++)
                {
                    x -= w[i];
                    if (x < 0)
                    {
                        kind = TEMPERS[i];
                        break;
                    }
                }
            }
            d.temper = new TemperState { kind = kind, start = kind, rng = rng.State(), flipAt = -99, seen = false };
            var off = OFFSET[kind];
            foreach (var k in new List<string> { "fear", "anger", "panic" })
                d.mood[k] = SharedMath.Clamp(d.mood[k].Value + (off[k] ?? 0), 0, 100);
        }

        /// <summary>What a flip says, in the officer's own head ("He's calming down.").</summary>
        internal static readonly Table<string> FLIP_TEXT = new Table<string> {
            ["nervous>calm"] = "They're calming down.",
            ["hostile>calm"] = "They're calming down.",
            ["hostile>drunk"] = "They're settling down. Still drunk.",
            ["calm>nervous"] = "They're getting nervous.",
            ["calm>hostile"] = "They're getting angry.",
            ["nervous>hostile"] = "They're getting angry.",
            ["drunk>hostile"] = "The drunk is getting belligerent.",
        };

        /// <summary>Does the numbers' state call for a different temperament?</summary>
        internal static Flip Wanted(Driver d, bool aimed, bool talked)
        {
            var m = d.mood;
            var k = d.temper.kind;
            var home = d.temper.start == "drunk" ? "drunk" : "calm";
            if (k == "hostile")
                return m.anger < 32 && m.panic < 50 ? new Flip { to = home, why = talked ? "talk" : "time" } : null;
            if (k == "nervous")
            {
                if (m.anger > 60 && m.anger > m.panic) return new Flip { to = "hostile", why = "rough" };
                if (m.panic < 16 && m.anger < 40) return new Flip { to = "calm", why = talked ? "talk" : "time" };
                return null;
            }
            if (k == "calm")
            {
                if (m.anger > 62) return new Flip { to = "hostile", why = "rough" };
                if (m.panic > 42) return new Flip { to = "nervous", why = aimed ? "gun" : "rough" };
                return null;
            }
            // Drunk: only a lot of anger changes him.
            return m.anger > 68 ? new Flip { to = "hostile", why = "rough" } : null;
        }

        /// <summary>Minimum seconds between two flips.</summary>
        internal const double FLIP_GAP = 5;

        /// <summary>Close enough that the officer has taken his measure.</summary>
        internal const double SEEN_M = 9;

        /// <summary>Somebody fired in the last 15 seconds.</summary>
        internal static bool ShotsLately(World world)
        {
            for (var i = world.events.Count - 1; i >= 0 && world.t - world.events[i].t < 15; i--)
                if (world.events[i].type == "shot") return true;
            return false;
        }

        /// <summary>Each tick: the numbers may flip the temperament. Returns the flip (and says nothing: the caller does).</summary>
        public static Flip2 UpdateTemper(World world, bool aimed)
        {
            var d = world.driver;
            var T = d.temper;
            if (!T.seen && V8.Hypot(world.officer.pos.x - d.pos.x, world.officer.pos.z - d.pos.z) < SEEN_M)
                T.seen = true;
            if (world.t - T.flipAt < FLIP_GAP) return null;
            if (d.state == "cuffed" || d.state == "down" || d.state == "tased" || Js.Truthy(d.slump)) return null;
            if (FpvRules.FpvFlying(world)) return null;
            var flip = Wanted(d, aimed, world.t - d.lastCmd < 12);
            if (flip == null || flip.to == T.kind) return null;
            // Nobody settles down while shots are still ringing in their ears.
            if (T.kind != "calm" && (flip.to == "calm" || flip.to == "drunk") && ShotsLately(world)) return null;
            var from = T.kind;
            T.kind = flip.to;
            T.flipAt = world.t;
            return new Flip2 { from = from, flip = flip, text = FLIP_TEXT[$"{from}>{flip.to}"] ?? "They're changing." };
        }

        /// <summary>A gun in a calm person's face makes them nervous: panic climbs until they flip (never to a runner).</summary>
        public static void GunInTheFace(World world)
        {
            var d = world.driver;
            if (d.temper.kind == "calm" && d.mood.panic < 50) d.mood.panic += 6 * Types.DT;
        }

        /// <summary>The notebook line: how he seems, once the officer has been close.</summary>
        public static string SeemsNote(World world)
        {
            var d = world.driver;
            return d.temper.seen && d.state != "down" ? $"Seems: {TEMPER_WORD[d.temper.kind]}" : null;
        }

        /// <summary>The caption tag for each mood that has one (plan W10): a new player can tell without a tutorial.</summary>
        internal static readonly Table<string> TEMPER_TAG = new Table<string> {
            ["drunk"] = "slurring",
            ["nervous"] = "won't look at you",
            ["hostile"] = "snapping",
        };

        /// <summary>How many of the suspect's lines carry the tag before it stops being news.</summary>
        internal const double TAGGED_LINES = 3;

        /// <summary>The tag for the main suspect's next line, while it is still among the first few in this mood.</summary>
        public static string TemperTag(World world, Driver d)
        {
            var tag = TEMPER_TAG[d.temper.kind];
            // Nobody is near enough to see that from a drone.
            if (!Js.Truthy(tag) || d != world.driver || FpvRules.FpvFlying(world)) return null;
            double n = 0;
            foreach (var e in world.events) if (e.type == "speak" && e.tag == tag && ++n >= TAGGED_LINES) return null;
            return tag;
        }

        internal static readonly List<string> DRUNK_LINES = new List<string> {
            "I had two. I had like, two. Two or three.",
            "No, I'm good. I'm good, I'm just, let me stand here a second.",
            "Do you know my brother-in-law? He knows a cop. He knows one of you.",
            "Hold on. Hold on, I had a thing I was gonna say.",
            "I'm not even driving. I don't even know where the car is.",
            "You're being really nice about this. Is he being nice? He's being nice.",
            "I love you guys. I don't care what anybody says.",
            "What? No. What'd you ask me?",
        };

        internal static readonly List<string> NERVOUS_LINES = new List<string> {
            "Sorry. Sorry, I'm just, I get like this with police.",
            "Did I do something? I didn't do anything. Did I?",
            "I'm shaking, that's not, I just shake. I shook at the dentist.",
            "Okay. Okay, okay. Just tell me what to do.",
            "Do I call somebody? Should I be calling somebody?",
            "I've never, I've never been in trouble. You can look it up.",
        };

        internal static readonly List<string> HOSTILE_LINES = new List<string> {
            "Oh, here we go. Here we fucking go.",
            "No, you tell me. You tell me what I did.",
            "What are you looking at? What?",
            "Back up. Back up off me, man.",
            "You got nothing better to do? Seriously, nothing?",
            "I know how this works. I'm not saying shit.",
        };

        internal static readonly Table<List<string>> POOL = new Table<List<string>> {
            ["drunk"] = DRUNK_LINES,
            ["nervous"] = NERVOUS_LINES,
            ["hostile"] = HOSTILE_LINES,
        };

        internal static readonly List<string> CALM_LINES = new List<string> {
            "Hey. Is this about the taillight?",
            "That's okay, take your time.",
            "My license is in my back pocket. You want me to get it?",
            "Was I going too fast? I wasn't really looking.",
            "I'm just on my way home.",
            "Long night?",
            "Okay. What do you need?",
            "I can turn the car off, if you want.",
            "My wife's gonna think I made this up.",
            "Is it okay if I put my hands down?",
        };

        /// <summary>What a calm or nervous person says where the roadside set would have them pick a fight (null for anyone else).</summary>
        public static string MildLine(Driver d, Func<string, bool> saidLately)
        {
            var pool = d.temper.kind == "calm" ? CALM_LINES : d.temper.kind == "nervous" ? NERVOUS_LINES : null;
            if (pool == null) return null;
            return WithDice(
                d,
                rng =>
                {
                    var fresh = pool.FindAll(l => !saidLately(l));
                    return rng.Pick(fresh.Count != 0 ? fresh : pool);
                }
            );
        }

        /// <summary>Sometimes a line only this temperament would say, for the moods that fill most of the talk (null: use the call's own).</summary>
        public static string TemperLine(Driver d, string set)
        {
            var pool = POOL[d.temper.kind];
            if (pool == null || !new List<string> { "agit", "stall", "yelled", "gunOut", "refuse" }.Contains(set))
                return null;
            return WithDice(d, rng => rng.Next() < 0.3 ? rng.Pick(pool) : null);
        }

        /// <summary>How he moves: a sway, a fidget, a squared stance. Added on top of the pose he is blending to; no dice.</summary>
        public static void TemperPose(World world, Driver d, List<double> @out)
        {
            var st = d.state;
            if (st != "standing" && st != "hands_up") return;
            var t = world.t;
            // Each person's own phase, so a crowd doesn't sway in step.
            var ph = d.temper.rng % 628 / 100;
            switch (d.temper.kind)
            {
                case "drunk":
                    @out[3] += V8.Sin(t * 1.3 + ph) * 0.14;
                    @out[1] += V8.Sin(t * 0.9 + ph) * 0.06;
                    @out[5] += V8.Sin(t * 0.7 + ph * 2) * 0.18;
                    @out[4] += 0.14;
                    @out[13] += 0.08 + Math.Max(0, V8.Sin(t * 1.3 + ph)) * 0.1;
                    break;
                case "nervous":
                {
                    var j = V8.Sin(t * 9 + ph) * 0.07;
                    @out[6] += j;
                    @out[9] -= j;
                    @out[8] += V8.Sin(t * 7.3 + ph) * 0.12;
                    @out[11] -= V8.Sin(t * 6.1 + ph) * 0.12;
                    @out[5] += V8.Sin(t * 1.9 + ph) * 0.3;
                    @out[12] += V8.Sin(t * 2.6 + ph) * 0.04;
                    break;
                }
                case "hostile":
                    @out[2] -= 0.07;
                    @out[4] += 0.12;
                    @out[7] += 0.14;
                    @out[10] -= 0.14;
                    @out[0] -= 0.01;
                    @out[3] += V8.Sin(t * 1.1 + ph) * 0.04;
                    break;
                case "calm":
                    // Relaxed: arms drop toward his sides and he breathes.
                    if (st == "standing")
                    {
                        foreach (var item in new List<List<double>> {
                            new List<double> { 6, 0.05 },
                            new List<double> { 8, -0.15 },
                            new List<double> { 9, 0.05 },
                            new List<double> { 11, -0.15 },
                        })
                        {
                            var i = item[0];
                            var rest = item[1];
                            @out.Put(i, @out[(int)i] * 0.45 + rest * 0.55);
                        }
                    }
                    @out[2] += V8.Sin(t * 1.6 + ph) * 0.01;
                    break;
            }
        }
    }
}
