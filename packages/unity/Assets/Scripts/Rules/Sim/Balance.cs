// From packages/sim/src/balance.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The long-gun balance bot (plan L7). The rookie bot plays a call the plain way; the long-gun bot
    /// is the same rookie, except it walks up with a long gun already out of the trunk, slings it only
    /// when it needs its hands (close to the suspect), and fires it instead of the pistol. Comparing the
    /// two over many seeded calls shows whether a long gun pays: it should cost on ordinary calls and
    /// not on the ones that warrant it.
    /// </summary>
    public sealed partial class BalanceResult
    {
        public string call;
        public double seed;
        public string gun;
        public bool warranted;
        public bool ended;
        public double score;
        /// <summary>The score before it is held to 0..100, so a penalty on an already perfect call still shows.</summary>
        public double raw;
        public string grade;
        /// <summary>Where the bot had no next step for over a minute.</summary>
        public double stuck;
        /// <summary>Plan 13 step 12: the officer went down at least once.</summary>
        public bool downed;
        /// <summary>Seconds the call took (or the cap).</summary>
        public double secs;
        public string style;
    }

    public sealed partial class BalanceCallOpts
    {
        public double seed;
        public string gun;
        public string style;
    }

    public static class Balance
    {
        /// <summary>How long a call may run before the bot is counted as not finishing it (s).</summary>
        public static readonly double BALANCE_MAX_S = 6 * 60;

        /// <summary>Within this of the suspect the long-gun bot slings the gun to free its hands (m).</summary>
        public const double SLING_AT = 3;

        public static BalanceResult BalanceCall(Level level, IIncident incident, BalanceCallOpts opts)
        {
            var gun = opts.gun;
            var w = WorldRules.CreateWorld(
                level,
                incident,
                new WorldOpts { seed = opts.seed, driverMode = "random", twists = "random" }
            );
            var bot = RookieRules.RookieBot(opts.seed);
            if (Js.Truthy(gun))
            {
                // As if fetched from the trunk before walking up: the gun is out and the people see it.
                w.officer.longGun = LongGuns.FreshGun(gun, w.equipment);
                w.officer.weapon = 4;
                w.events.Add(new SimEvent { t = 0, type = "longGun", gun = gun, how = "taken" });
            }
            var style = opts.style ?? "careful";
            double t = 0;
            for (; t < BALANCE_MAX_S
            && !WorldRules.IsFinished(w); t += Types.DT)
            {
                var input = bot.input(null, w);
                var o = w.officer;
                if (style == "rampage") input = Rampage(w, input);
                if (Js.Truthy(gun) && o.longGun != null)
                {
                    var d = Suspects.MainSuspect(w);
                    var near = V8.Hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z) < SLING_AT;
                    var calm = d.state == "cuffed"
                    || d.state == "down"
                    || near;
                    // The rookie draws the pistol when it wants to shoot: the long gun goes up instead.
                    if (input.weapon == 1 || input.fire) input.weapon = 4;
                    else if (calm && o.weapon == 4) input.weapon = 0;
                    else if (!calm && o.weapon != 4 && input.weapon == null) input.weapon = 4;
                }
                WorldRules.Step(w, input);
            }
            var downed = w.events.Exists(e => e.type == "officerFell" || e.type == "officerDown");
            var r = ReviewRules.ComputeReview(Recorder.ToRecording(w));
            return new BalanceResult {
                call = incident.id,
                seed = opts.seed,
                gun = gun,
                warranted = incident.longGun == "warranted",
                ended = WorldRules.IsFinished(w),
                score = r.score,
                raw = 100 + r.items.Reduce(0d, (a, pair) => a + pair.Item2),
                grade = r.grade,
                stuck = bot.stuck.Count,
                downed = downed,
                secs = Js.Round(t),
                style = style,
            };
        }

        /// <summary>Shoots the suspect on sight once on scene; otherwise plays like the rookie.</summary>
        internal static PlayerInput Rampage(World w, PlayerInput input)
        {
            var o = w.officer;
            var d = Suspects.MainSuspect(w);
            if (o.seated == true || d.state == "down" || d.state == "cuffed" || d.state == "in_car") return input;
            var eye = Player.EyeOf(o);
            var dx = d.pos.x - eye.x;
            var dz = d.pos.z - eye.z;
            var dist = V8.Hypot(dx, dz);
            if (dist > 20) return input;
            return new PlayerInput(input) {
                yaw = V8.Atan2(-dx, -dz),
                pitch = V8.Atan2(SkeletonRules.CHEST_Y - eye.y, dist),
                weapon = 1,
                aim = true,
                command = null,
                interact = false,
                fire = o.weapon == 1
                && Math.Floor(w.t * 30) % 8 == 0,
                reload = o.ammo == 0,
            };
        }
    }
}
