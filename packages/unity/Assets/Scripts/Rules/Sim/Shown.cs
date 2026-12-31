// From packages/sim/src/shown.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Shown
    {
        /// <summary>The fastest anybody turns on their feet (rad/s): right round to look behind them takes about 0.4 s.</summary>
        public double turn;
        /// <summary>Slower than this it isn't touched, and how much faster per radian still to go: it eases out at the end.</summary>
        public double least;
        public double gain;
        /// <summary>The fastest somebody on their feet catches up with their own place (m/s), and is lifted or let down.</summary>
        public double slide;
        public double lift;
        /// <summary>
        /// How quickly somebody gets going, or going again the other way (m/s for every second): who turns back at a
        /// run puts a foot down and pushes off. And how far behind their own place that may leave them (m): a suspect
        /// is aimed at, so not far.
        /// </summary>
        public double push;
        public double behind;
        public double aimedAt;
        /// <summary>Further than this (m) they were put somewhere else, by a cut or a new call: there at once.</summary>
        public double cut;
    }

    public sealed partial class ShownRulesShown
    {
        public double x;
        public double y;
        public double z;
        public double yaw;
        public double t;
        /// <summary>Their own place (the rules'), the last step of it, and the step that was seen.</summary>
        public double px;
        public double pz;
        public double dx;
        public double dz;
        public double vx;
        public double vz;
    }

    public sealed partial class Seen
    {
        public Vec3 pos;
        public double yaw;
        public double? up;
    }

    public static class ShownRules
    {
        /// <summary>
        /// Nobody is seen to turn or move faster than a body can. The rules put people where they need them (a medic
        /// at the handles, a bystander facing the way out), now and then all in one tick; on screen they snapped round
        /// in a thirtieth of a second and their legs wound up under them. The rules keep what they say, and the
        /// recording, which is what everybody sees, gets there at a pace somebody could.
        /// </summary>
        public static readonly Shown SHOWN = new Shown {
            turn = 9,
            least = 2.5,
            gain = 14,
            slide = 7,
            lift = 2.6,
            push = 22,
            behind = 0.4,
            aimedAt = 0.16,
            cut = 2.2,
        };

        /// <summary>`loose`: somebody else has them (a ragdoll, a seat, a car), and only where they are is noted.</summary>
        internal static void Ease(
            World world,
            string id,
            ISeen p,
            bool loose,
            string height,
            double? behindGiven = null
        )
        {
            double behind = behindGiven ?? SHOWN.behind;
            var all = world.shown ??= new Table<ShownRulesShown>();
            var was = all[id];
            var y = height == "up" ? p.up ?? 0 : p.pos.y;
            var far = was != null ? V8.Hypot(p.pos.x - was.x, p.pos.z - was.z) : 0;
            if (was == null
                || loose
                || far > SHOWN.cut
                || world.t - was.t > Types.DT * 1.5
                || Math.Abs(y - was.y) > SHOWN.cut)
            {
                // Carried or thrown until now, they are already moving when they are on their own feet again.
                var near = was != null ? far <= SHOWN.cut : (bool?)null;
                var part1 = near == true
                    ? new List<object> { p.pos.x - was.x, p.pos.z - was.z }
                    : new List<object> { 0d, 0d };
                var vx = part1[0];
                var vz = part1[1];
                all[id] = new ShownRulesShown {
                    x = p.pos.x,
                    y = y,
                    z = p.pos.z,
                    yaw = p.yaw,
                    t = world.t,
                    px = p.pos.x,
                    pz = p.pos.z,
                    dx = (double)vx,
                    dz = (double)vz,
                    vx = (double)vx,
                    vz = (double)vz,
                };
                return;
            }
            var off = SharedMath.WrapAngle(p.yaw - was.yaw);
            var most = Math.Min(SHOWN.turn, SHOWN.least + SHOWN.gain * Math.Abs(off)) * Types.DT;
            if (Math.Abs(off) > most) p.yaw = SharedMath.WrapAngle(was.yaw + Js.Sign(off) * most);
            var px = p.pos.x;
            var pz = p.pos.z;
            var dx = px - was.px;
            var dz = pz - was.pz;
            // Two who want the same spot push each other to and fro on every tick: neither of them trembles, they stand.
            var shaking = dx * was.dx + dz * was.dz < 0;
            var part2 = shaking
                ? new List<object> { (px + was.px) / 2 - was.x, (pz + was.pz) / 2 - was.z }
                : new List<object> { px - was.x, pz - was.z };
            var tx = part2[0];
            var tz = part2[1];
            var left = V8.Hypot((double)tx, (double)tz);
            // As fast as they were already going that way, and a push: nothing of a run is left when it is turned round.
            var had = left > 1e-6 ? Math.Max(0, (was.vx * (double)tx + was.vz * (double)tz) / left) : 0;
            var step = Math.Min(Math.Min(left, SHOWN.slide * Types.DT), had + SHOWN.push * Types.DT * Types.DT);
            var k = left > 1e-6 ? step / left : 0;
            var x = was.x + (double)tx * k;
            var z = was.z + (double)tz * k;
            var lag = V8.Hypot(px - x, pz - z);
            if (lag > behind && step < SHOWN.slide * Types.DT)
            {
                var most1 = Math.Min(lag - behind, SHOWN.slide * Types.DT - step) / lag;
                x += (px - x) * most1;
                z += (pz - z) * most1;
            }
            p.pos.x = x;
            p.pos.z = z;
            var up = y;
            if (Js.Truthy(height))
            {
                var lift = SHOWN.lift * Types.DT;
                up = was.y + Math.Min(lift, Math.Max(-lift, y - was.y));
                if (up != y)
                {
                    if (height == "up") p.up = up;
                    else p.pos.y = up;
                }
            }
            all[id] = new ShownRulesShown {
                x = x,
                y = up,
                z = z,
                yaw = p.yaw,
                t = world.t,
                px = px,
                pz = pz,
                dx = dx,
                dz = dz,
                vx = x - was.x,
                vz = z - was.z,
            };
        }

        /// <summary>The frame that is about to be recorded, everybody in it.</summary>
        public static void EaseShown(World world, TypesFrame f)
        {
            var suspects = new List<Driver> { world.driver, Js.Spread(world.extras) };
            new List<SightRulesBody> { f.driver, Js.Spread(f.extras ?? new List<SightRulesBody>()) }.ForAll(
                (d, i) =>
                {
                    var s = suspects[(int)i];
                    var loose = s.ragdoll != null
                    || s.state == "in_car"
                    || s.state == "exiting"
                    || s.state == "tased";
                    Ease(world, $"suspect:{Js.Str(i)}", d, loose, "y", SHOWN.aimedAt);
                }
            );
            f.civilians?.ForAll(
                (c, i) =>
                {
                    var id = world.civilians.At(i)?.id;
                    if (Js.Truthy(id)) Ease(world, id, c, c.body != null || c.gone, "y");
                }
            );
            f.walkers?.ForAll(
                (w, i) => Ease(world, Raycast.WalkerId(i), w, w.body != null || Js.Truthy(w.up) || w.ride != null, null)
            );
            f.ems?.medics.ForAll(
                (m, n) =>
                {
                    var i = m.i ?? n;
                    Ease(world, $"medic:{Js.Str(i)}", m, m.body != null || world.ems?.medics.At(i)?.seat != null, "up");
                }
            );
            // Riding, or whirled about by a hose that got away, is as fast as it is.
            f.fireCrew?.men.ForAll(
                m =>
                {
                    var it = new StandUpWas { pos = new Vec3 { x = m.x, y = 0, z = m.z }, yaw = m.yaw };
                    var man = world.fireCrew?.men.At(m.i);
                    Ease(
                        world,
                        $"fire:{Js.Str(m.i)}",
                        (ISeen)it,
                        m.body != null
                        || m.ride != null
                        || man?.spin != null,
                        null
                    );
                    m.x = it.pos.x;
                    m.z = it.pos.z;
                    m.yaw = it.yaw;
                }
            );
            var g = f.ems?.gurney;
            if (g != null) Ease(world, "gurney", g, false, null);
            if (f.k9 != null) Ease(world, "handler", f.k9.handler, f.k9.handler.body != null, null);
        }
    }
}
