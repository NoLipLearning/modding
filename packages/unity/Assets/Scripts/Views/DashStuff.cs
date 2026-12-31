using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// One loose thing on the dashboard.
    public sealed class Loose
    {
        /// Along the dashboard (m, + is the car's left), how fast, and how much room it takes either side.
        public double x, v, r;
        /// Sideways push it stands before it lets go (m/s²).
        public double grip;
        /// How far it has turned as it slid, and how far it tips (rad).
        public double turn, tip;
        /// Off the dash after a bump (m), and how fast.
        public double y, vy;
    }

    /// Loose things on a patrol car's dashboard: a ticket, a coffee and two donuts. They slide across in a corner, bunch up at the
    /// end and slide back. Drawn only.
    public sealed class DashStuff
    {
        /// The dashboard ends here either side.
        public const double DASH_END = 0.7;
        const double G = 9.8;
        /// Height of the dashboard's top and the free strip behind the gauge hood (car space).
        const double TOP = 1.06, LANE = 0.8;

        public static Loose[] LooseThings() => new[]
        {
            new Loose { x = -0.5, r = 0.075, grip = 7 }, new Loose { x = -0.08, r = 0.04, grip = 5 },
            new Loose { x = 0.06, r = 0.055, grip = 3.5 }, new Loose { x = 0.18, r = 0.055, grip = 4 },
        };

        /// Moves them on by `dt` in a car that pulls `lat` m/s² toward its left; `bump` is how hard it was hit (m/s).
        public static void StepLoose(Loose[] things, double lat, double dt, double bump = 0)
        {
            var n = Math.Max(1, Math.Ceiling(dt / (1.0 / 120)));
            var h = dt / n;
            foreach (var o in things)
                if (bump > 0.4) o.vy = Math.Max(o.vy, Math.Min(1.1, bump * (0.5 + o.r * 4)));
            for (var i = 0; i < n; i++)
            {
                foreach (var o in things)
                {
                    // They keep going straight while the car turns under them.
                    var push = -lat;
                    if (o.y <= 0)
                    {
                        if (Math.Abs(o.v) < 0.02 && Math.Abs(push) < o.grip) o.v = 0;
                        else
                        {
                            o.v += push * h;
                            var slow = o.grip * 0.7 * h;
                            o.v -= Math.Sign(o.v) * Math.Min(Math.Abs(o.v), slow);
                        }
                    }
                    o.v = Math.Max(-1.6, Math.Min(1.6, o.v));
                    o.x += o.v * h;
                    o.turn += o.v / o.r * h * 0.5;
                    o.vy -= G * h;
                    o.y += o.vy * h;
                    if (o.y < 0)
                    {
                        o.y = 0;
                        o.vy = o.vy < -0.4 ? -o.vy * 0.3 : 0;
                    }
                    o.tip += (Math.Max(-0.14, Math.Min(0.14, push * 0.012)) - o.tip) * Math.Min(1, 9 * h);
                    var end = DASH_END - o.r;
                    if (Math.Abs(o.x) > end)
                    {
                        o.x = Math.Sign(o.x) * end;
                        if (o.v * o.x > 0) o.v *= -0.3;
                    }
                }
                // Nothing slides through its neighbour: they always stay in the same order.
                for (var k = 0; k < things.Length; k++)
                    for (var j = 0; j + 1 < things.Length; j++)
                    {
                        Loose a = things[j], b = things[j + 1];
                        var over = a.x + a.r + b.r - b.x;
                        if (over <= 0) continue;
                        a.x -= over / 2;
                        b.x += over / 2;
                        if (a.v > b.v) (a.v, b.v) = (b.v * 0.7, a.v * 0.7);
                        a.x = Math.Max(a.x, a.r - DASH_END);
                        b.x = Math.Min(b.x, DASH_END - b.r);
                    }
            }
        }

        public readonly Loose[] things = LooseThings();
        readonly IReadOnlyList<Group> shapes;
        bool hasLast;
        double last, drop;

        /// `shapes`: ticket, cup and two donuts, already hung in the car (`PaintedCars.OnTheRoad("police").dash`).
        public DashStuff(IReadOnlyList<Group> shapes)
        {
            this.shapes = shapes;
            Place();
        }

        void Place()
        {
            for (var i = 0; i < things.Length; i++)
            {
                var o = things[i];
                shapes[i].position.Set(o.x, TOP + o.y, LANE);
                // Tipped about the car's length; a flat sheet stays flat.
                shapes[i].rotation.Set(0, i == 0 ? 0.3 + o.turn * 0.15 : o.turn, i == 1 ? -o.tip : 0, "ZYX");
            }
        }

        /// Where they are when somebody else works it out: x, y, turn and tip of each.
        public void Put(IReadOnlyList<float> all)
        {
            for (var i = 0; i < things.Length; i++)
            {
                var o = things[i];
                (o.x, o.y, o.turn, o.tip) = (all[i * 4], all[i * 4 + 1], all[i * 4 + 2], all[i * 4 + 3]);
            }
            Place();
        }

        public void Update(MotionState m, double t)
        {
            var dt = !hasLast ? 0 : t - last;
            (hasLast, last) = (true, t);
            if (dt <= 0 || dt > 0.5) return;
            // The body's bounce dropping suddenly is a hit.
            StepLoose(things, m.lat, dt, Math.Max(0, drop - m.vh) * 3);
            drop = m.vh;
            Place();
        }
    }
}
