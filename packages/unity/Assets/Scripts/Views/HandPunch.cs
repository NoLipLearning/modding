using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.Views
{
    /// Where the punching fist is (camera space).
    public struct FistLook
    {
        /// The wrist's place.
        public double x, y, z;
        /// Wrist turn (radians): roll, yaw, pitch.
        public double rz, ry, rx;
        public bool visible;
        /// A small kick of the camera as the swing goes through (radians); a comfort setting scales it.
        public double roll;
    }

    /// The officer's own fists, seen from the chest camera (handPunch.ts). A pure function of the time since the punch's wind-up
    /// started, so play and the incident video draw the same thing. The house punch is a pitcher's hook.
    public static class HandPunch
    {
        static double Clamp01(double x) => Math.Min(1, Math.Max(0, x));
        static double Ease(double x) => x * x * (3 - 2 * x);
        static double Lerp(double a, double b, double t) => a + (b - a) * t;
        const double SWING = 0.12;
        /// Seconds the whole punch is on screen.
        public static readonly double PUNCH_SHOWN = Fists.PUNCH.windup + SWING + 0.4;

        /// `u`: seconds since the wind-up started. `hand`: "R" or "L".
        public static FistLook Fist(double u, string hand)
        {
            double s = hand == "R" ? 1 : -1, windup = Fists.PUNCH.windup;
            if (u < 0 || u > PUNCH_SHOWN) return new FistLook { y = -1, z = -0.4 };
            // Wind-up: rises from below the frame at its own side, cocked back and out.
            var w = Ease(Clamp01(u / windup));
            if (u < windup)
                return new FistLook
                {
                    x = s * Lerp(0.3, 0.34, w), y = Lerp(-0.6, -0.04, w), z = Lerp(-0.45, -0.42, w),
                    rz = s * Lerp(0.2, 0.9, w), ry = s * Lerp(0, 0.5, w), rx = 0.2, visible = true,
                };
            // The swing: right across the view, a little up, out at arm's length.
            var k = Clamp01((u - windup) / SWING);
            if (k < 1)
            {
                var e = k * k;
                return new FistLook
                {
                    x = s * Lerp(0.34, -0.4, e), y = Lerp(-0.04, 0.02, Math.Sin(k * Math.PI)), z = Lerp(-0.42, -0.55, Math.Sin(k * Math.PI * 0.5)),
                    rz = s * Lerp(0.9, -0.3, e), ry = s * Lerp(0.5, -0.9, e), rx = 0.1, visible = true, roll = -s * 0.05 * Math.Sin(k * Math.PI),
                };
            }
            // Follow-through: carries on past and drops out of view.
            var f = Ease(Clamp01((u - windup - SWING) / 0.4));
            return new FistLook
            {
                x = s * Lerp(-0.4, -0.65, f), y = Lerp(-0.05, -0.7, f), z = Lerp(-0.55, -0.45, f), rz = s * -0.3, ry = s * -0.9, rx = 0.1, visible = f < 0.98,
            };
        }

        /// How long a fist takes from cocked to home (s), and how long the guard stays up after a punch before the hands drop.
        static double Out(string blow) => blow == "haymaker" ? 0.1 : 0.07;
        const double GUARD_S = 0.75, DROP_S = 0.3;

        struct At
        {
            public double x, y, z, rz, ry, rx;
            public At(double x, double y, double z, double rz, double ry, double rx) { this.x = x; this.y = y; this.z = z; this.rz = rz; this.ry = ry; this.rx = rx; }
        }
        static At Mix(At a, At b, double k) => new At(Lerp(a.x, b.x, k), Lerp(a.y, b.y, k), Lerp(a.z, b.z, k), Lerp(a.rz, b.rz, k), Lerp(a.ry, b.ry, k), Lerp(a.rx, b.rx, k));
        // For the right hand; the left one is mirrored.
        static readonly At DOWN = new At(0.28, -0.62, -0.4, 0.2, 0, 0.2), GUARD = new At(0.17, -0.25, -0.42, 0.35, 0.15, 0.55);
        static readonly Dictionary<string, (At back, At home)> WAYS = new Dictionary<string, (At, At)>
        {
            ["jab"] = (new At(0.19, -0.2, -0.36, 0.5, 0.1, 0.4), new At(0.01, -0.07, -0.7, -1.2, -0.06, 0.06)),
            ["cross"] = (new At(0.27, -0.15, -0.3, 0.7, 0.25, 0.3), new At(-0.04, -0.03, -0.74, -1.3, -0.2, 0.04)),
            ["haymaker"] = (new At(0.5, 0.02, -0.34, 1.1, 0.75, 0.1), new At(-0.08, 0.03, -0.62, -0.5, -0.75, 0.05)),
        };

        /// The guard the hands come up to and go back to, `u` seconds after a punch began: 0 down, 1 up.
        static double Up(double u, string blow)
        {
            var end = Combo.Like(blow).windup + Out(blow) + GUARD_S;
            return Ease(Clamp01(u / 0.1)) * (1 - Ease(Clamp01((u - end) / DROP_S)));
        }

        static FistLook Look(At a, double s, bool visible, double roll = 0) => new FistLook { x = s * a.x, y = a.y, z = a.z, rz = s * a.rz, ry = s * a.ry, rx = a.rx, visible = visible, roll = roll };

        /// The fist that throws one of the quick ones (Combo.cs): up into the guard, back a little, out, and home again faster than it is
        /// missed. The haymaker starts behind his own ear and takes the long way round. `run`: his hands were up already.
        public static FistLook Blow(double u, string hand, string blow, bool run)
        {
            if (!WAYS.TryGetValue(blow ?? "", out var way)) return Fist(u, hand);
            double s = hand == "R" ? 1 : -1, windup = Combo.Like(blow).windup, go = Out(blow);
            if (u < 0) return new FistLook { y = -1, z = -0.4 };
            var up = Up(u, blow);
            if (up <= 0.02 && u > windup) return new FistLook { y = -1, z = -0.4 };
            if (u < windup)
            {
                var k = Ease(Clamp01(u / (windup * 0.85)));
                return Look(Mix(run ? GUARD : DOWN, way.back, k), s, true, s * 0.03 * k * Combo.Weight(blow));
            }
            var hit = Clamp01((u - windup) / go);
            if (hit < 1)
            {
                var at = Mix(way.back, way.home, hit * hit * (2 - hit));
                // Round the outside, not through the middle.
                if (blow == "haymaker") at.z -= 0.2 * Math.Sin(hit * Math.PI);
                return Look(at, s, true, s * Lerp(0.03, -0.06, hit) * Combo.Weight(blow));
            }
            // It stays there for a blink, and the haymaker carries on past.
            var since = u - windup - go;
            var home = way.home;
            if (blow == "haymaker") home = Mix(home, new At(-0.42, -0.1, -0.5, -0.4, -1.1, 0.1), Ease(Clamp01(since / 0.16)));
            var hold = blow == "haymaker" ? 0.18 : 0.045;
            var rest = Mix(DOWN, GUARD, up);
            return Look(Mix(home, rest, Ease(Clamp01((since - hold) / (blow == "haymaker" ? 0.32 : 0.14)))), s, true, -s * 0.06 * Combo.Weight(blow) * (1 - Clamp01(since / 0.2)));
        }

        /// The other fist meanwhile: by his chin, and it gives a little with every punch.
        public static FistLook Other(double u, string hand, string blow, bool run)
        {
            if (u < 0 || !WAYS.ContainsKey(blow ?? "")) return new FistLook { y = -1, z = -0.4 };
            var s = hand == "R" ? -1 : 1;
            var up = run ? Math.Max(Up(u, blow), u < 0.5 ? 1 : 0) : Up(u, blow);
            if (up <= 0.02) return new FistLook { y = -1, z = -0.4 };
            var at = Mix(DOWN, GUARD, up);
            var give = Math.Sin(Clamp01((u - Combo.Like(blow).windup) / 0.25) * Math.PI);
            at.z += 0.05 * give;
            at.y -= 0.03 * give;
            // The haymaker comes across where this one is: it swings back and down out of the way, as it would.
            if (blow == "haymaker") at = Mix(at, new At(0.4, -0.66, -0.3, 0.3, 0.1, 0.4), Ease(Clamp01(u / 0.3)) * (1 - Ease(Clamp01((u - Combo.Like(blow).windup - 0.42) / 0.25))));
            return Look(at, s, true);
        }

        /// Both open hands thrust forward and back: `u` seconds since the shove.
        public static (double reach, bool visible) Shove(double u)
        {
            if (u < 0 || u > Fists.SHOVE.cd * 0.6) return (0, false);
            var r = u < 0.12 ? Ease(u / 0.12) : 1 - Ease(Clamp01((u - 0.12) / 0.3));
            return (r, r > 0.01);
        }
    }
}
