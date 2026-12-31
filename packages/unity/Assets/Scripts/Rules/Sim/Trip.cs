// From packages/sim/src/trip.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The powder (Eric, Dec 23: "the suspect throws some kind of drug at you and it instantly affects
    /// you"). A call with a `trip` has a suspect who, once an officer gets near, grabs a fistful of
    /// something and throws it in their face. It always lands. From then until the call is over the client
    /// warps the colours and draws everyone with a big head (render/sculpt/bigHead.ts), and heads are that
    /// much bigger to hit. Everyone on the call is in the cloud, so co-op players see the same thing.
    ///
    /// Plain data, stepped once a tick, no dice but the call's seed.
    /// </summary>
    public sealed partial class TripState
    {
        /// <summary>Seconds he has had an officer close and in plain view.</summary>
        public double near;
        /// <summary>When his arm started back, and at which officer (by place in the list).</summary>
        public double? windAt;
        public double? oi;
        /// <summary>When it left his hand, and when it burst.</summary>
        public double? threwAt;
        public double? hitAt;
        /// <summary>How many of the lines after it have been said.</summary>
        public double said;
    }

    public static class Trip
    {
        /// <summary>Arm back, then the powder's time in the air (seconds).</summary>
        public const double TRIP_WIND = 0.65;

        public const double TRIP_FLY = 0.3;

        /// <summary>His arm comes back down over this long.</summary>
        internal const double FOLLOW = 0.5;

        internal const double FACING = 8;

        internal static readonly List<string> CAN_THROW = new List<string> {
            "standing",
            "reaching",
            "holding",
            "armed",
            "hands_up",
            "flee",
        };

        /// <summary>The powder is working: warped colours and big heads, until the call is over.</summary>
        public static bool Tripping(World world) => world.trip?.hitAt != null && !world.mission.ended;

        internal static bool Free(Officer o) => o.alive && o.away != true && o.seated != true && o.ai == null;

        public static void UpdateTrip(World world)
        {
            var def = world.incident.trip;
            if (def == null || world.opts.patrol == true || world.opts.horde == true || world.mission.ended) return;
            var s = world.trip ??= new TripState { near = 0, said = 0 };
            var d = world.driver;
            FaceThem(world, s);
            if (s.hitAt != null)
            {
                var next = def.after?.At(s.said);
                if (next != null && world.t >= s.hitAt.Value + next.at)
                {
                    s.said += 1;
                    var @out = next.say.who == "driver"
                    && (d.ragdoll != null
                    || d.escaped);
                    if (!@out) Speak(world, next.say.who, next.say.text, Speaker(world, s), "butt");
                }
                if (s.threwAt != null) ThrowPose(world, s);
                return;
            }
            if (s.threwAt != null)
            {
                // In the air: it finds them whatever happens to him now.
                if (d.ragdoll == null) ThrowPose(world, s);
                if (world.t < s.threwAt.Value + TRIP_FLY - Types.DT / 2) return;
                s.hitAt = world.t;
                var o = world.officers.At(s.oi.Value) ?? world.officers[0];
                world.events.Add(
                    new SimEvent { t = world.t, type = "trip", phase = "hit", at = Player.EyeOf(o), oi = s.oi.Value }
                );
                return;
            }
            var able = CAN_THROW.Contains(d.state) && d.ragdoll == null && !d.escaped;
            if (s.windAt != null)
            {
                if (!able)
                {
                    // Dropped before he could let go. If he gets another chance, he takes it.
                    s.windAt = null;
                    s.near = -1.5;
                    return;
                }
                ThrowPose(world, s);
                if (world.t < s.windAt.Value + TRIP_WIND - Types.DT / 2) return;
                s.threwAt = world.t;
                var o = world.officers.At(s.oi.Value) ?? world.officers[0];
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "trip",
                        phase = "throw",
                        at = Hand(world),
                        to = Player.EyeOf(o),
                        oi = s.oi.Value,
                    }
                );
                return;
            }
            double oi = -1;
            var best = def.range;
            if (able)
            {
                world.officers.ForAll(
                    (o, i) =>
                    {
                        var m = SharedMath.Dist2d(o.pos, d.pos);
                        if (Free(o)
                            && m < best
                            && Raycast.LineOfSight(world, new Vec3(d.pos) { y = 1.3 }, Player.EyeOf(o)))
                            (best, oi) = (m, i);
                    }
                );
            }
            if (oi < 0)
            {
                s.near = Math.Max(Math.Min(s.near, 0), s.near - Types.DT);
                return;
            }
            s.near += Types.DT;
            if (s.near < def.after_s) return;
            s.windAt = world.t;
            s.oi = oi;
            Speak(world, "driver", def.@throw[(int)(world.seed % def.@throw.Count)].say.text, oi, "cut");
        }

        /// <summary>Everyone is in the cloud: when the one it hit is down or has dropped out, whoever is left talks.</summary>
        internal static double Speaker(World world, TripState s)
        {
            var o = world.officers.At(s.oi.Value);
            if (o?.alive == true && o.away != true) return s.oi.Value;
            var by = Player.NearestPlayer(world, world.driver.pos);
            return by < 0 ? s.oi.Value : by;
        }

        internal static void Speak(World world, string who, string text, double oi, string how)
        {
            var was = world.oiTag;
            if (who == "officer") world.oiTag = oi;
            Suspects.AsSuspect(
                world,
                0,
                () => DialogueFloor.Say(
                    world,
                    new Line { type = "speak", who = who, text = text },
                    new SayOpts { how = how }
                )
            );
            world.oiTag = was;
        }

        /// <summary>About where his right hand is as he lets go.</summary>
        internal static Vec3 Hand(World world)
        {
            var pos = world.driver.pos;
            var yaw = world.driver.yaw;
            var f = new XZ { x = V8.Sin(yaw), z = V8.Cos(yaw) };
            return new Vec3 { x = pos.x + f.x * 0.45 - f.z * 0.15, y = 1.25, z = pos.z + f.z * 0.45 + f.x * 0.15 };
        }

        /// <summary>He turns from the grill to whoever he is throwing at, and stays facing them while he works out what he did.</summary>
        internal static void FaceThem(World world, TripState s)
        {
            var d = world.driver;
            var o = world.officers.At(s.oi ?? -1);
            if (o == null
                || s.windAt == null
                || d.ragdoll != null
                || !new List<string> { "standing", "holding", "reaching" }.Contains(d.state))
                return;
            if (s.hitAt != null && world.t > s.hitAt.Value + FACING) return;
            var want = V8.Atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z);
            d.yaw = SharedMath.WrapAngle(d.yaw + SharedMath.WrapAngle(want - d.yaw) * (1 - V8.Exp(-14 * Types.DT)));
        }

        internal static readonly List<string> UPPER = new List<string> {
            "spineX",
            "spineY",
            "headY",
            "shRx",
            "shRz",
            "elR",
        };

        internal static readonly List<double> IX = UPPER.ConvertAll(k => (double)SkeletonRules.POSE_KEYS.IndexOf(k));

        /// <summary>Lays the throw over whatever he was doing: arm back, whipped across, and down again. His legs carry on.</summary>
        internal static void ThrowPose(World world, TripState s)
        {
            var d = world.driver;
            if (d.pose == null || d.ragdoll != null) return;
            var t = world.t;
            double Ease(double x)
            {
                var k = Math.Min(1, Math.Max(0, x));
                return k * k * (3 - 2 * k);
            }
            var back = Ease((t - s.windAt.Value) / (TRIP_WIND * 0.6));
            var across = s.threwAt == null ? 0 : Ease((t - s.threwAt.Value + 0.1) / 0.16);
            var left = s.threwAt == null ? 1 : 1 - Ease((t - s.threwAt.Value - TRIP_FLY) / FOLLOW);
            if (left <= 0) return;
            var pose = d.pose.Slice();
            foreach (var i in IX)
            {
                var to = SkeletonRules.POSES["hookWindR"][(int)i] + (SkeletonRules.POSES["hookR"][(int)i] - SkeletonRules.POSES["hookWindR"][(int)i]) * across;
                pose.Put(i, pose[(int)i] + (to - pose[(int)i]) * back * left);
            }
            d.pose = pose;
        }
    }
}
