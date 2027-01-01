// From packages/sim/src/firstShift.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The guided first shift (plan W4). Sgt. Dozer rides along in shift one only and says one short
    /// line, once, at each moment a new player tends to get lost. And the first shift's calls are
    /// picked, not rolled: each one teaches one new thing, close together.
    /// </summary>
    public sealed partial class Moment
    {
        public string id;
        public string text;
        public Func<Shift, bool> when;
    }

    public sealed partial class FirstShiftShape
    {
        public IIncident inc;
        public double d;
    }

    public static class FirstShift
    {
        internal static double LastLine(Shift s) => s.radio.FromEnd(1)?.t ?? -99;

        /// <summary>Seconds since anything happened on the call (any event).</summary>
        internal static double CallQuiet(Shift s) => s.call != null ? s.call.t - (s.call.events.FromEnd(1)?.t ?? 0) : 0;

        /// <summary>The spike-strip pursuit, while it is the current call (the first shift's finale, plan K7).</summary>
        internal static ShiftCall Chase(Shift s)
        {
            var c = s.calls.FromEnd(1);
            return c?.pursuit == true && (c.state == "offered" || c.state == "enRoute") ? c : null;
        }

        internal static Officer Me(Shift s) => s.patrol.officers[0];

        internal static bool StripDown(Shift s) => Js.Truthy(s.patrol.strips?.Count);

        /// <summary>In the order they tend to come up. Each is said at most once per shift; under 15 in all.</summary>
        internal static readonly List<Moment> MOMENTS = new List<Moment> {
            new Moment {
                id = "offer",
                text = "That's us. Hit Y and answer it. If you don't, it goes to Fourteen, and then I gotta hear about it.",
                when = s => s.calls.Count == 1
                && s.calls[0].state == "offered"
                && s.t - s.calls[0].offeredAt > 3,
            },
            new Moment {
                id = "drive",
                text = "Follow the arrow. L is your lights. Hold it down if you want the siren. You don't need the siren.",
                when = s => s.call == null
                && s.calls.Exists(c => c.state == "enRoute")
                && VehicleRules.SeatOf(s.patrol, 0)?.seat == 0,
            },
            new Moment {
                id = "walk",
                text = "Where are you going? The car's back there. F at the door.",
                when = s => s.call == null
                && s.calls.Exists(c => c.state == "enRoute" && s.t - (c.acceptedAt ?? 0) > 12)
                && VehicleRules.SeatOf(s.patrol, 0) == null,
            },
            new Moment {
                id = "arrive",
                text = "Alright, this is it. Go talk to them. T to talk, hold T and you get the whole list. I'm staying here, my knee's bad.",
                when = s => s.call != null
                && s.call.t > 1
                && s.call.t < 20,
            },
            new Moment {
                id = "stall",
                text = "You gotta say something to him. T. Just say anything.",
                when = s => s.call != null
                && s.call.t > 20
                && CallQuiet(s) > 25,
            },
            new Moment {
                id = "code4",
                text = "You done? Okay, hit Z when you're done. That's Code Four. Then we gotta watch the tape.",
                when = s => s.call != null
                && s.call.t > 15
                && Interactions.CanClear(s.call),
            },
            new Moment {
                id = "spike",
                text = "Oh, no. No, that's a pursuit. They want the spikes. Hit Y, and get to the marker. Go, go.",
                when = s => Chase(s)?.state == "offered"
                && s.t - Chase(s).offeredAt > 2,
            },
            new Moment {
                id = "trunk",
                text = "The strip's in the trunk. Back of the car, F. Move my lunch.",
                when = s =>
                {
                    var c = Chase(s);
                    return c?.state == "enRoute"
                    && VehicleRules.SeatOf(s.patrol, 0) == null
                    && Me(s).strip != true
                    && !StripDown(s);
                },
            },
            new Moment {
                id = "throw",
                text = "Okay, side of the road. Face across it and hit F. Then get out of the road. I'm serious, get out of the road.",
                when = s => Chase(s)?.state == "enRoute"
                && Me(s).strip == true,
            },
            new Moment {
                id = "clear",
                text = "Get off the road! Get behind the car! Behind it!",
                when = s => Chase(s)?.state == "enRoute"
                && StripDown(s)
                && s.patrol.pursuit?.phase == "chase",
            },
            new Moment {
                id = "crashed",
                text = "Huh. Okay. That worked. I've never seen that work.",
                when = s => s.patrol.pursuit?.outcome == "spiked"
                && s.patrol.pursuit.phase == "over",
            },
            new Moment {
                id = "review",
                text = "That wasn't bad. I've seen worse. I've done worse. Don't write that down.",
                when = s => s.call == null
                && s.calls.Exists(c => c.state == "done")
                && s.t - LastLine(s) > 4,
            },
            new Moment {
                id = "quiet",
                text = "It's quiet. Don't say it's quiet. I know I said it.",
                when = s => s.call == null
                && s.calls.Exists(c => c.state == "done")
                && s.t - LastLine(s) > 20,
            },
        };

        /// <summary>One step of Dozer's first-shift lines: at most one new line, never on top of another.</summary>
        public static void DozerTick(Shift shift, Action<string> say)
        {
            if (shift.opts.firstShift != true || shift.opts.tutorial != null) return;
            if (shift.t - LastLine(shift) < 4) return;
            var said = shift.dozer ??= new List<string>();
            var m = MOMENTS.Find(x => !said.Contains(x.id) && x.when(shift));
            if (m == null) return;
            said.Add(m.id);
            say(m.text);
        }

        /// <summary>Every line Dozer can say on a first shift (for the voice list and tests).</summary>
        public static readonly List<string> DOZER_LINES = MOMENTS.ConvertAll(m => m.text);

        /// <summary>
        /// The first shift's calls in teaching order, after the opening traffic stop: one where you only
        /// talk, one with a door, one where someone runs. Each step lists what fits, best first; the time
        /// of day decides which of them can come out.
        /// </summary>
        internal static readonly List<List<string>> TEACHING_ORDER = new List<List<string>> {
            new List<string> { "traffic-stop" },
            new List<string> { "noise-complaint", "hedge-feud", "slumped-driver", "drunk-disorderly" },
            new List<string> { "welfare-check", "gamer-welfare", "domestic-3b", "noise-complaint" },
            new List<string> { "shoplifter", "park-streaker", "alley-prowler", "drunk-disorderly" },
        };

        /// <summary>First-shift calls come from sites this close to the officer when there are any (m).</summary>
        public const double FIRST_SHIFT_NEAR = 150;

        /// <summary>Narrows the options for the next first-shift call: the teaching order, then the nearest sites.</summary>
        public static List<T> FirstShiftOptions<T>(Shift shift, List<T> options) where T : IFirstShiftShape
        {
            double n = shift.calls.Count;
            if (shift.opts.firstShift != true || n >= TEACHING_ORDER.Count) return options;
            var used = new JsSet<string>(shift.calls.ConvertAll(c => c.incidentId));
            var pool = options;
            foreach (var id in TEACHING_ORDER[(int)n])
            {
                var hit = options.FindAll(o => o.inc.id == id && (n == 0 || !used.Has(id)));
                if (hit.Count != 0)
                {
                    pool = hit;
                    break;
                }
            }
            var near = pool.FindAll(o => o.d <= FIRST_SHIFT_NEAR);
            return near.Count != 0 ? near : pool;
        }
    }
}
