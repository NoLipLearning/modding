// From packages/sim/src/dialogue/heardOf.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>What the officers did at an earlier call, and which call it was (`n`: which of the shift's, two can be alike).</summary>
    public sealed partial class HeardOf
    {
        public string deed;
        public string call;
        public double? n;
    }

    public sealed partial class HeardLines
    {
        public List<string> driver;
        public List<string> officer;
    }

    public static class DialogueHeardOf
    {
        internal static readonly JsonHeard JsonHeard = Content.Load<JsonHeard>("dialogue/heard.json");

        /// <summary>How many times in one shift somebody brings it up.</summary>
        public const double HEARD_MAX = 2;

        /// <summary>How long the question stands before he drops it (seconds).</summary>
        public const double HEARD_OPEN_S = 12;

        /// <summary>
        /// Where in a call's talk he can bring it up: parts whose choices start something new, so it never comes
        /// between a question and its answer. A call that is about somebody's life has none.
        /// </summary>
        internal static readonly Table<List<string>> SPOTS = JsonHeard.spots;

        public static bool HeardSpot(World world, string node) => SPOTS[world.incident.id]?.Contains(node) == true;

        /// <summary>
        /// The worst thing the players did (or had done to them) at a call, if anybody would talk about it. What the
        /// backup officer did or got is not on them, and the lines all say "that guy".
        /// </summary>
        public static string DeedOf(World world)
        {
            var ours = new JsSet<string>(world.cars.FindAll(c => c.police && c.ai == null).ConvertAll(c => c.id));
            var ev = world.events.FindAll(
                e => world.officers.At(Js.Or(e.oi != null ? e.oi : (double?)null, 0))?.ai == null
            );
            var roles = world.incident.roles;
            var civilians = world.incident.civilians;
            bool Guy(string id = "driver", double? si = null) =>
                !Js.Same(
                    id == "driver"
                        ? (object)(Js.Truthy(si) ? si : roles.driver.look?.sex)
                        : civilians?.ConvertAll(c => c.id == id ? c.sex ?? c.look?.sex : "").Join(""),
                    "f"
                );
            if (ev.Exists(
                    e => e.type == "shot"
                    && Js.Same(e.by, "officer")
                    && (((Hit)e.hit)?.kind == "driver"
                        ? Guy("driver", e.si)
                        : ((Hit)e.hit)?.kind == "civilian"
                        && Guy(((Hit)e.hit).id))
                ))
                return "shot";
            if (ev.Exists(
                    e => e.type == "carHit"
                    && Js.Same(e.kind, "hit")
                    && ours.Has((string)e.car)
                    && Guy((string)e.who)
                ))
                return "car";
            if (ev.Exists(e => e.type == "k9" && e.result == "grab" && Guy())) return "dog";
            if (ev.Exists(
                    e => (e.type == "tased"
                    || e.type == "taser"
                    && Js.Truthy(e.hit)
                    && e.critter != true)
                    && Guy("driver", e.si != null ? e.si : 0)
                ))
                return "tased";
            if (ev.Exists(e => e.type == "spray" && Js.Truthy(e.hit) && Guy("driver", e.si))) return "sprayed";
            if (ev.Exists(e => e.type == "officerDown" || e.type == "officerFell")) return "hurt";
            return null;
        }

        internal static T Pick<T>(List<T> list, string key) => list[(int)(Modifiers.HashSeed(key) % list.Count)];

        /// <summary>What he asks, in this call: the place by name when he knows it.</summary>
        public static string HeardAsk(World world)
        {
            var h = world.opts.heardOf;
            if (h == null) return null;
            var places = JsonHeard.places;
            return places[h.deed]?.Find(p => p.calls.Contains(h.call))?.say ?? Pick(
                JsonHeard.asks[h.deed],
                $"{Js.Str(world.seed)}/heard"
            );
        }

        public static readonly List<JsonHeardAnswers> HEARD_ANSWERS = JsonHeard.answers;

        /// <summary>What he can say back to an answer: about an officer who got hurt, only some of it fits.</summary>
        public static List<string> HeardReplies(World world, double a)
        {
            var part1 = HEARD_ANSWERS[(int)a];
            var replies = part1.replies;
            var hurt = part1.hurt;
            return world.opts.heardOf?.deed == "hurt" ? hurt.ConvertAll(i => replies[(int)i]) : replies;
        }

        public static string HeardReply(World world, double a) =>
            Pick(HeardReplies(world, a), $"{Js.Str(world.seed)}/heard/{Js.Str(a)}");

        /// <summary>Everything they and the officer can say about it, for the voices.</summary>
        public static readonly HeardLines HEARD_LINES = new HeardLines {
            driver = new List<string>(JsonHeard.asks.Values().Flat()) {
                Js.Spread(JsonHeard.places.Values().FlatMap(l => l.ConvertAll(p => p.say))),
                Js.Spread(HEARD_ANSWERS.FlatMap(a => a.replies)),
            },
            officer = HEARD_ANSWERS.ConvertAll(a => a.say),
        };
    }
}
