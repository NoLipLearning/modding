// From packages/sim/src/k9Round.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Sergeant Biscuit walks round people, not through them (Eric, Dec 24: nothing passes through anything).
    /// Whatever job is moving him, this bends the step he has just taken past anybody on their feet.
    /// </summary>
    public sealed partial class K9Round
    {
        /// <summary>Who he is going round, and on which side of them (1 or -1).</summary>
        public string who;
        public double side;
        /// <summary>How long he has been getting nowhere (s).</summary>
        public double stuck;
        /// <summary>He could not get past on either side: he squeezes by until then.</summary>
        public double? squeeze;
    }

    public static class K9RoundRules
    {
        /// <summary>From somebody's middle to his, going by: their feet and his ribs.</summary>
        internal const double PAST_M = 0.45;

        /// <summary>He starts to go round this far off.</summary>
        internal const double SEES_M = 1.15;

        internal const double OTHER_SIDE_S = 0.8;

        internal const double GIVE_UP_S = 2;

        internal const double SQUEEZE_S = 1.5;

        /// <summary>The one he is on his way to sit with: right up against their leg, but not through it.</summary>
        internal const double LEAN_M = 0.36;

        /// <summary>Everybody on their feet, but whoever he is after.</summary>
        internal static List<ICivs> InTheWay(World world)
        {
            var chase = world.k9.chase;
            return new List<ICivs>(Others.OthersIn(world).FindAll(
                o => o.up
                && !(o.who.Starts("officer:")
                && Seated(world, o.who))
            ).ConvertAll<ICivs>(x1 => x1)) {
                Js.Spread(new List<Driver> {
                    world.driver,
                    Js.Spread(world.extras),
                }.FlatMap(
                    (d, i) => d.hp > 0
                    && d.ragdoll == null
                    && !d.escaped
                    && d.state != "in_car"
                    && chase?.who != i
                        ? new List<ICivs> { new Civs { who = $"s{Js.Str(i)}", pos = d.pos } }
                        : new List<ICivs>()
                )),
                Js.Spread(world.civilians.FlatMap(
                    c => c.hp > 0
                    && c.state != "gone"
                    && c.state != "down"
                        ? new List<ICivs> { new Civs { who = $"c:{c.id}", pos = c.pos } }
                        : new List<ICivs>()
                )),
            };
        }

        internal static bool Seated(World world, string who)
        {
            var o = world.officers[(int)Js.Num(who.Slice(8))];
            return o.seated == true || o.away == true;
        }

        /// <summary>He was at `was` and has just walked: past people, with `clear` to keep him out of the walls and the cars.</summary>
        public static void RoundPeople(World world, Vec3 was, Action<Vec3> clear)
        {
            var k = world.k9;
            var p = k.dog.pos;
            var mx = p.x - was.x;
            var mz = p.z - was.z;
            var s = V8.Hypot(mx, mz);
            if (s < 1e-4 || k.down != null || k.dog.mode == "pet" || k.dog.mode == "tug") return;
            if ((k.round?.squeeze ?? 0) > world.t) return;
            ICivs near = null;
            var dNear = SEES_M;
            var past = PAST_M;
            foreach (var o in InTheWay(world))
            {
                var dx = o.pos.x - was.x;
                var dz = o.pos.z - was.z;
                var d = V8.Hypot(dx, dz);
                var room = o.who == k.calm?.who ? LEAN_M : PAST_M;
                // Behind him, or well off to the side.
                if (d >= dNear || dx * mx + dz * mz <= 0 || Math.Abs(dx * mz - dz * mx) / s >= room) continue;
                past = room;
                near = o;
                dNear = d;
            }
            if (near == null)
            {
                k.round = null;
                return;
            }
            var dx1 = near.pos.x - was.x;
            var dz1 = near.pos.z - was.z;
            if (k.round?.who != near.who)
                k.round = new K9Round { who = near.who, side = dx1 * mz - dz1 * mx >= 0 ? 1 : -1, stuck = 0 };
            var r = k.round;
            // Along the edge of the room they need, or a little out of it when he is in it already.
            var off = dNear > past ? V8.Asin(past / dNear) : Math.PI / 2 + 0.4;
            var yaw = V8.Atan2(dx1, dz1) + off * r.side;
            p.x = was.x + V8.Sin(yaw) * s;
            p.z = was.z + V8.Cos(yaw) * s;
            clear(p);
            k.dog.yaw = yaw;
            // The corner he was making for is where they stand: on to the next.
            var next = k.path.At(0);
            if (next != null
                && near.who != k.calm?.who
                && V8.Hypot(next.x - near.pos.x, next.z - near.pos.z) < PAST_M + 0.1
                && V8.Hypot(next.x - p.x, next.z - p.z) < SEES_M)
                k.path.Shift();
            if (V8.Hypot(p.x - was.x, p.z - was.z) > s * 0.4) return;
            var before = r.stuck;
            r.stuck += Types.DT;
            if (before < OTHER_SIDE_S && r.stuck >= OTHER_SIDE_S) r.side = -r.side;
            if (r.stuck >= GIVE_UP_S)
            {
                r.squeeze = world.t + SQUEEZE_S;
                r.stuck = 0;
            }
        }
    }
}
