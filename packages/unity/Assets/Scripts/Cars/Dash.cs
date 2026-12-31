using System;

namespace PaidLeave
{
    /// The loose things on a patrol car's dashboard: a ticket nobody wrote up, a coffee and two donuts. They slide across in a
    /// corner, bunch up at the end, slide back, and hop in a crash. For the eye only. It goes by the rules' ticks and not by what
    /// this computer draws, so co-op players in one car see the same coffee slide the same way.
    public sealed partial class Cars
    {
        /// What `Sits` says of each, after the lamps: how far along the dash (m, to the car's left), how far off it (m), how far it
        /// has turned and how far it tips (rad).
        public const int Things = 4, Thing = 4, DashAt = LampsAt + Lamp;
        /// The dashboard ends here either side.
        const float DashEnd = 0.7f;
        /// Where they stand at first, how much room they take either side, and the push they stand before they let go (m/s²).
        static readonly (float x, float r, float grip)[] Laid = { (-0.5f, 0.075f, 7), (-0.08f, 0.04f, 5), (0.06f, 0.055f, 3.5f), (0.18f, 0.055f, 4) };

        struct Loosely { public float x, v, turn, tip, y, vy; }

        sealed class Dash
        {
            public readonly Loosely[] now = new Loosely[Things], was = new Loosely[Things];
            float felt;
            public Dash() { for (var i = 0; i < Things; i++) now[i].x = was[i].x = Laid[i].x; }

            /// `left`: how hard the car is pulled to its left (m/s²); `knock`: how much its speed changed in a crash (m/s).
            public void Step(float left, float knock)
            {
                Array.Copy(now, was, Things);
                felt += (left - felt) * (1 - MathF.Exp(-14 * Tick));
                var bump = Math.Min(1.5f, knock * 0.09f);
                if (bump > 0.4f)
                    for (var i = 0; i < Things; i++) now[i].vy = Math.Max(now[i].vy, Math.Min(1.1f, bump * (0.5f + Laid[i].r * 4)));
                const int steps = 4;
                const float h = Tick / steps;
                // They keep going straight while the car turns under them.
                var push = -felt;
                for (var s = 0; s < steps; s++)
                {
                    for (var i = 0; i < Things; i++)
                    {
                        ref var o = ref now[i];
                        var (_, r, grip) = Laid[i];
                        if (o.y <= 0)
                        {
                            if (Math.Abs(o.v) < 0.02f && Math.Abs(push) < grip) o.v = 0;
                            else
                            {
                                o.v += push * h;
                                o.v -= Math.Sign(o.v) * Math.Min(Math.Abs(o.v), grip * 0.7f * h);
                            }
                        }
                        o.v = Within(o.v, 1.6f);
                        o.x += o.v * h;
                        o.turn += o.v / r * h * 0.5f;
                        o.vy -= 9.8f * h;
                        o.y += o.vy * h;
                        if (o.y < 0) (o.y, o.vy) = (0, o.vy < -0.4f ? -o.vy * 0.3f : 0);
                        o.tip += (Within(push * 0.012f, 0.14f) - o.tip) * Math.Min(1, 9 * h);
                        var end = DashEnd - r;
                        if (Math.Abs(o.x) <= end) continue;
                        o.x = Math.Sign(o.x) * end;
                        if (o.v * o.x > 0) o.v *= -0.3f;
                    }
                    // Nothing slides through its neighbour: they always stay in the same order.
                    for (var k = 0; k < Things; k++)
                        for (var j = 0; j + 1 < Things; j++)
                        {
                            ref var a = ref now[j];
                            ref var b = ref now[j + 1];
                            var (ra, rb) = (Laid[j].r, Laid[j + 1].r);
                            var over = a.x + ra + rb - b.x;
                            if (over <= 0) continue;
                            a.x -= over / 2;
                            b.x += over / 2;
                            if (a.v > b.v) (a.v, b.v) = (b.v * 0.7f, a.v * 0.7f);
                            a.x = Math.Max(a.x, ra - DashEnd);
                            b.x = Math.Min(b.x, DashEnd - rb);
                        }
                }
            }

            public void Say(float k, float[] o, int at)
            {
                for (var i = 0; i < Things; i++)
                {
                    var (a, b, n) = (was[i], now[i], at + i * Thing);
                    (o[n], o[n + 1], o[n + 2], o[n + 3]) = (a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.turn + (b.turn - a.turn) * k, a.tip + (b.tip - a.tip) * k);
                }
            }
        }
    }
}
