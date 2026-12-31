// From packages/sim/src/civilians/target.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CiviliansTargetTarget
    {
        public string kind;
        public Civilian civ;
    }

    public static class CiviliansTarget
    {
        /// <summary>Widest angle off the bodycam's centre a person can be and still be the one you're talking to.</summary>
        internal const double AIM_CONE = 0.35;

        internal const double RANGE = 15;

        /// <summary>
        /// Who an order goes to: the person nearest the centre of the bodycam view that the officer can see
        /// (within a narrow cone). Anyone else, or nobody in view, means the suspect.
        /// </summary>
        public static CiviliansTargetTarget CommandTarget(World world)
        {
            var o = world.officer;
            var eye = Player.EyeOf(o);
            var fx = -V8.Sin(o.yaw);
            var fz = -V8.Cos(o.yaw);
            double AngleTo(XZ p)
            {
                var dx = p.x - eye.x;
                var dz = p.z - eye.z;
                var l = V8.Hypot(dx, dz);
                return l < 1e-6 ? 0 : V8.Acos(Math.Max(-1, Math.Min(1, (dx * fx + dz * fz) / l)));
            }
            var best = new CiviliansTargetTarget { kind = "driver" };
            var d = world.driver;
            var bestA = d.escaped ? double.PositiveInfinity : AngleTo(d.pos);
            foreach (var c in world.civilians.Each())
            {
                if (!CiviliansAi.CivActive(c) || SharedMath.Dist2d(c.pos, o.pos) > RANGE) continue;
                var a = AngleTo(c.pos);
                if (a > AIM_CONE || a >= bestA) continue;
                if (!Raycast.LineOfSight(world, eye, Raycast.Above(world, c.pos, 1.3))) continue;
                best = new CiviliansTargetTarget { kind = "civilian", civ = c };
                bestA = a;
            }
            return best;
        }

        /// <summary>How far off the bodycam's centre the suspect can be and still count as "in front of you".</summary>
        internal const double VIEW_CONE = 0.6;

        internal const double VIEW_RANGE = 18;

        /// <summary>
        /// Whether someone you could talk to is in front of you right now: a bystander you're facing, or the
        /// suspect within range, near the centre of the view and not hidden behind a wall. The HUD only offers
        /// lines then, so nothing pops up while you face an empty lot.
        /// </summary>
        public static bool SomeoneInView(World world)
        {
            if (CommandTarget(world).kind == "civilian") return true;
            var d = world.driver;
            if (d.escaped) return false;
            var o = world.officer;
            if (SharedMath.Dist2d(d.pos, o.pos) > VIEW_RANGE) return false;
            var eye = Player.EyeOf(o);
            var dx = d.pos.x - eye.x;
            var dz = d.pos.z - eye.z;
            var l = V8.Hypot(dx, dz);
            if (l > 2)
            {
                var dot = (dx * -V8.Sin(o.yaw) + dz * -V8.Cos(o.yaw)) / l;
                if (V8.Acos(Math.Max(-1, Math.Min(1, dot))) > VIEW_CONE) return false;
            }
            // Through car glass counts. So does lying behind a counter in the same open room: a voice carries over it
            // (nothing points at them there, the outline and the word KNIFE ask `seesSuspect` themselves).
            return SightRules.SeesSuspect(world, d) || Raycast.LineOfSight(
                world,
                eye,
                Raycast.Above(world, d.pos, 1.55)
            );
        }
    }
}
