using System;
using System.Collections.Generic;

namespace PaidLeave
{
    /// Bodies with weight: somebody shoved, hit, stopping dead or limping. No Unity types in here, so the cloud runs and measures
    /// this very file (tools/unity/grip). It draws nothing and decides nothing: the rules say where a person is and what they are
    /// doing. This answers how the body gets there: a shove that the rules carry out in one tick is a metre he staggers.
    ///
    /// The trunk is a weight balanced on the hips, the head one balanced on the trunk, the arms hang from the shoulders. They are
    /// thrown about by what the hips do and by blows, and the muscles bring them back. A fixed step on the call's own clock.
    public sealed class Balance
    {
        public const int In = 21, Out = 16;
        const double Rate = 120;
        const float Dt = 1 / 120f;
        /// From the hips to the shoulders and on to the middle of the head, shoulder to hand (m).
        const float Trunk = 0.36f, Head = 0.26f, Arm = 0.3f;
        /// How fast he goes after the spot the rules have him on (1/s): the push of a metre takes a second to walk off.
        const float After = 4.3f;
        /// Nobody on foot is moved faster than this by the rules (m/s), unless they put him somewhere else.
        const float Fast = 7.5f;
        /// A shove is carried out within this time (s): the film takes a metre at 7 m/s.
        const float Carried = 0.24f;
        /// Thrown out of balance he reels from one side to the other for this long (s), this far (m), this fast (rad/s).
        const float Reels = 1.5f, Wide = 0.2f, Sway = 8.4f;

        /// Somebody running has this pace at least (m/s), and all of the rest of this from there.
        const float Runs = 2.0f, Flat = 1.6f;
        /// So much of the speed he loses or turns away from carries him on past the rules' spot, and never faster than this (m/s).
        const float Carry = 0.85f, Slides = 2.4f;

        struct Hinge { public float a, v; }
        /// A bang: how long he stays ducked (s), at the least and on top of it for the loudest, and how much less the next one does.
        const float Ducks = 0.14f, Longer = 0.34f, Used = 0.62f;

        struct Bang { public double t; public float k, x, z; }
        struct Blow { public double t; public float k, x, z, up, side; }
        sealed class Man
        {
            public long n;
            public bool on;
            public float x, z, yaw, px, pz, pyaw;
            /// Off the rules' spot, and how fast that changes.
            public float ox, oz, ovx, ovz;
            /// The hips' own speed, smoothed as a body does.
            public float vx, vz, turn;
            /// How much of a run he was in a moment ago (0 to 1), and what his feet do about it: to the front and to his left (m/s2).
            public float fast, drive, bend, skid;
            /// Moved by a shove until then, and his own pace before it (m/s).
            public double armed = -1;
            public float gx, gz;
            /// How hard he reels, to which side first, for how long already.
            public float reel, way = 1, since = 9;
            public float limp = 1, out_, wheel, hips, push;
            /// Was he on the ground, and is he getting up from it?
            public bool low;
            public Hinge pitch, yawS, roll, nod, look, tip, lx, lz, rx, rz, sink, hip;
            /// Ducked away from a bang: how far (0 to 1), how far he wants to, for how long yet, which way is away from it,
            /// and how many he has heard lately.
            public Hinge duck;
            public float scare, hold, ax, az, heard;
            public readonly List<Blow> blows = new();
            public readonly List<Bang> bangs = new();
        }
        readonly Dictionary<int, Man> men = new();

        /// Running with weight, too (off with --old-run).
        public bool running = true;
        public void Clear() => men.Clear();
        public void Forget(int who) => men.Remove(who);

        public void Hit(int who, double t, float k, float dx, float dz, float up, float side)
        {
            if (!men.TryGetValue(who, out var m)) return;
            foreach (var b in m.blows) if (b.t == t && b.k == k) return;
            m.blows.Add(new Blow { t = t, k = k, x = dx, z = dz, up = up, side = side });
        }

        /// He hears a bang at `t` (the time it takes to reach him and to be noticed is in there). `dx`, `dz`: the way from it to him.
        public void Startle(int who, double t, float k, float dx, float dz)
        {
            if (men.TryGetValue(who, out var m)) m.bangs.Add(new Bang { t = t, k = k, x = dx, z = dz });
        }

        /// A muscle: pulls towards `to` with the strength `w` (1/s) and the damping `z`.
        static void Pull(ref Hinge h, float to, float w, float z, float push, float most)
        {
            h.v += (push - w * w * (h.a - to) - 2 * z * w * h.v) * Dt;
            h.a += h.v * Dt;
            // A joint has an end, and it is not a wall.
            if (h.a > most) { h.a = most; if (h.v > 0) h.v *= -0.15f; }
            else if (h.a < -most) { h.a = -most; if (h.v < 0) h.v *= -0.15f; }
        }
        /// How loosely an arm hangs, 0 to 1. One that is up, bent or at work keeps its place, or the hand ends up in his face.
        /// Unless he is reeling: then he has let go of whatever he was doing.
        static float Free(float[] f, int i) => f[11] > 0 ? 0.15f
            : 1 - 0.85f * (1 - f[10]) * Math.Clamp(MathF.Max((MathF.Abs(f[14 + i * 3]) - 0.4f) / 0.5f, (-f[16 + i * 3] - 0.7f) / 0.6f), 0, 1);
        static float Turn(float a) => MathF.IEEERemainder(a, 2 * MathF.PI);
        static float Near(float a, float to, float k) => a + (to - a) * (1 - MathF.Exp(-k * Dt));

        /// One picture. `f`: 0 and 1 where the rules have him (world, m), 2 which way he faces, 3 is he on his feet, 4 is he on the move,
        /// 5 where in his stride (0: left foot down under him), 6 how fast, 7 1 at a run, 8 and 9 does he limp on the left, the right,
        /// 10 how much he reels (0 to 1), 11 are his hands busy, 12 and 13 do his arms hang dead, 14 to 19 the arms as posed (swing, out, elbow),
        /// 20 how high his hips are (1: standing).
        /// `o` as in render/moves.ts: 0 and 1 off the rules' spot, 2 hips down, 3 trunk (forward, to his left, tipped to his right), 6 head,
        /// 9 left arm (swing, out, elbow), 12 right arm, 15 hips tipped.
        public void Step(int who, double t, float[] f, float[] o)
        {
            var to = (long)Math.Floor(t * Rate + 1e-6);
            if (!men.TryGetValue(who, out var m)) men[who] = m = new Man();
            if (!m.on || to < m.n || to > m.n + Rate / 2)
            {
                men[who] = m = new Man { on = true, n = to };
                (m.x, m.z, m.yaw, m.px, m.pz, m.pyaw, m.hips) = (f[0], f[1], f[2], f[0], f[1], f[2], f[20]);
                // Already on his way when he is first seen.
                if (f[4] > 0)
                {
                    (m.vx, m.vz) = (MathF.Sin(f[2]) * f[6], MathF.Cos(f[2]) * f[6]);
                    if (running) (m.gx, m.gz) = (m.vx, m.vz);
                }
            }
            var steps = (int)(to - m.n);
            Rise(m, t, f, steps * Dt);
            for (var i = 1; i <= steps; i++) Tick(m, (m.n + i) / Rate, f, (float)i / steps);
            m.n = to;
            if (steps > 0) (m.px, m.pz, m.pyaw) = (f[0], f[1], f[2]);
            m.blows.RemoveAll(b => t > b.t + 0.5);

            var aside = Wide * Reeling(m) * m.way * MathF.Sin(m.since * Sway);
            (o[0], o[1], o[2]) = (m.ox + aside * MathF.Cos(m.yaw), m.oz - aside * MathF.Sin(m.yaw), m.sink.a);
            (o[3], o[4], o[5]) = (m.pitch.a, m.yawS.a, m.roll.a);
            (o[6], o[7], o[8]) = (m.nod.a, m.look.a, m.tip.a);
            // Swung up in front an elbow bends, thrown back it straightens.
            (o[9], o[10], o[11]) = (m.lx.a, m.lz.a, -0.8f * MathF.Max(0, -m.lx.a) - 0.5f * m.out_ * Free(f, 0) * (1 - f[10]) - 0.75f * f[10] * MathF.Min(0, f[16]));
            (o[12], o[13], o[14]) = (m.rx.a, -m.rz.a, -0.8f * MathF.Max(0, -m.rx.a) - 0.5f * m.out_ * Free(f, 1) * (1 - f[10]) - 0.75f * f[10] * MathF.Min(0, f[19]));
            o[15] = m.hip.a;
            Ducked(m, f, o);
        }

        /// Away from the noise, chin down, shoulder first, and the arm on that side over his head. What he was doing stays under it.
        static void Ducked(Man m, float[] f, float[] o)
        {
            var s = m.duck.a;
            if (MathF.Abs(s) < 1e-4f) return;
            float sin = MathF.Sin(m.yaw), cos = MathF.Cos(m.yaw);
            float ahead = m.ax * sin + m.az * cos, left = m.ax * cos - m.az * sin;
            o[2] += (f[3] > 0 ? 0.11f : 0) * s;
            o[3] += (0.2f + 0.2f * ahead) * s;
            o[4] += 0.4f * left * s;
            o[5] -= 0.2f * left * s;
            o[6] += 0.34f * s;
            o[7] += 0.3f * left * s;
            o[8] -= 0.14f * left * s;
            for (var i = 0; i < 2; i++)
            {
                var side = i == 0 ? 1 : -1;
                var up = MathF.Max(0, s) * (f[11] > 0 ? 0 : Free(f, i)) * (1 - f[12 + i]) * (0.62f - 0.38f * side * left);
                o[9 + i * 3] -= 1.5f * up;
                o[10 + i * 3] += 0.3f * side * up;
                o[11 + i * 3] -= 1.7f * up;
            }
        }

        /// Off the ground: he heaves himself up with his head hanging, comes up too far, and has to find his feet.
        void Rise(Man m, double t, float[] f, float dt)
        {
            if (dt <= 0) return;
            var fast = (f[20] - m.hips) / dt;
            m.hips = f[20];
            if (f[20] < 0.68f) m.low = true;
            m.push = m.low && fast > 0.15f ? 1 : m.low ? m.push : 0;
            if (!m.low || f[20] < 0.88f) return;
            (m.low, m.push) = (false, 0);
            float sin = MathF.Sin(f[2]), cos = MathF.Cos(f[2]);
            var s = Lose(m, t, 0.75f);
            m.limp = 0.25f;
            m.pitch.v -= 4.2f;
            m.roll.v += 2.4f * s;
            m.ovx += -sin * 1.2f - cos * 0.8f * s;
            m.ovz += -cos * 1.2f + sin * 0.8f * s;
            m.sink.v += 0.7f;
            m.out_ = MathF.Max(m.out_, 0.6f);
        }

        /// He has lost his balance. Which way he goes first hangs on the tick it happened in, so both players see the same.
        static float Lose(Man m, double t, float hard)
        {
            var n = (long)Math.Round(t * 30);
            (m.reel, m.way, m.since) = (MathF.Max(hard, Reeling(m)), n % 2 == 0 ? 1 : -1, 0);
            m.wheel = n * 2.4f % 6.28f;
            return m.way;
        }
        static float Reeling(Man m) => m.reel * MathF.Max(0, 1 - m.since / Reels);

        /// Running, a body has a way of its own. He leans into it to get going and into the bend, and what he turns away from or stops
        /// doing carries him on for a step: his feet slide, he sits back into it and comes back. `ax`, `az`: how his pace changes (m/s).
        static void Run(Man m, float ax, float az, float sin, float cos, bool up)
        {
            var v = MathF.Sqrt(m.gx * m.gx + m.gz * m.gz);
            var run = up ? Math.Clamp((v - Runs) / Flat, 0, 1) : 0;
            m.fast = run > m.fast ? Near(m.fast, run, 14) : Near(m.fast, run, 3);
            var lost = 0f;
            if (m.fast > 0.02f && v > 0.05f)
            {
                float along = (ax * m.gx + az * m.gz) / v;
                // Getting faster is work and carries him nowhere.
                float bx = ax - MathF.Max(0, along) * m.gx / v, bz = az - MathF.Max(0, along) * m.gz / v;
                m.ovx -= bx * Carry * m.fast;
                m.ovz -= bz * Carry * m.fast;
                var o = MathF.Sqrt(m.ovx * m.ovx + m.ovz * m.ovz);
                if (o > Slides && m.reel <= 0) { m.ovx *= Slides / o; m.ovz *= Slides / o; }
                lost = MathF.Max(0, -along) / Dt * m.fast;
            }
            m.drive = Near(m.drive, (ax * sin + az * cos) / Dt * m.fast, 12);
            m.bend = Near(m.bend, (ax * cos - az * sin) / Dt * m.fast, 12);
            m.skid = Near(m.skid, MathF.Min(1, lost / 14), lost / 14 > m.skid ? 20 : 5);
        }

        void Tick(Man m, double t, float[] f, float at)
        {
            float x = m.px + (f[0] - m.px) * at, z = m.pz + (f[1] - m.pz) * at, yaw = m.pyaw + Turn(f[2] - m.pyaw) * at;
            var up = f[3] > 0;
            float sin = MathF.Sin(yaw), cos = MathF.Cos(yaw);
            float dx = x - m.x, dz = z - m.z;
            (m.x, m.z) = (x, z);
            var spin = Turn(yaw - m.yaw) / Dt;
            m.yaw = yaw;

            for (var i = 0; i < m.blows.Count; i++)
            {
                var b = m.blows[i];
                // The rules move him in the tick of the blow, so the picture is on its way there one tick earlier.
                if (b.t < 0 || t < b.t - 1 / 30.0 - 1e-6) continue;
                if (b.k <= 0) m.armed = b.t + Carried;
                if (up && (b.k <= 0 || b.up > 1.2f)) Lose(m, b.t, b.k <= 0 ? 1 : 0.7f);
                m.blows[i] = new Blow { t = -1, k = b.k };
                if (b.k <= 0 || !up) continue;
                float ahead = b.x * sin + b.z * cos, left = b.x * cos - b.z * sin;
                // The higher it lands the more it tips him; beside the middle it turns him.
                var chest = MathF.Min(1, b.up);
                m.pitch.v += ahead * b.k * 4.2f * chest;
                m.roll.v -= left * b.k * 3.4f * chest;
                m.yawS.v += (left * 0.6f - ahead * b.side * 16) * b.k;
                var head = b.up > 1.2f ? 1f : 0f;
                m.nod.v += ahead * b.k * (head > 0 ? 12 : -4);
                m.tip.v -= left * b.k * (head > 0 ? 8 : -3);
                m.look.v += (left * 7 - ahead * b.side * 45) * b.k * head;
                m.ovx += b.x * b.k * 0.45f;
                m.ovz += b.z * b.k * 0.45f;
                m.limp = MathF.Min(m.limp, 1 - 0.55f * MathF.Min(1, b.k));
                if (b.up < 0.3f) m.sink.v += b.k * 0.9f;
            }

            for (var i = m.bangs.Count - 1; i >= 0; i--)
            {
                var b = m.bangs[i];
                if (t < b.t - 1e-6) continue;
                m.bangs.RemoveAt(i);
                // The first one gets him. By the tenth he is only keeping his head down.
                var k = b.k * MathF.Max(0.25f, MathF.Pow(Used, m.heard));
                m.heard += 1;
                if (k < m.scare * 0.5f && m.hold > 0) { m.hold = MathF.Max(m.hold, Ducks); continue; }
                (m.scare, m.hold, m.ax, m.az) = (k, Ducks + Longer * k, b.x, b.z);
            }
            m.heard = MathF.Max(0, m.heard - 0.4f * Dt);
            m.hold -= Dt;
            var low = m.hold > 0 ? m.scare : 0;
            // Down in a tenth of a second, up again when he dares.
            Pull(ref m.duck, low, low > m.duck.a ? 27 : 5.5f, 0.78f, 0, 1.1f);

            // Moved by a shove: he is not there yet, he is on his way there.
            var far = MathF.Sqrt(dx * dx + dz * dz);
            if (t < m.armed)
            {
                float ex = dx - m.gx * Dt, ez = dz - m.gz * Dt, l = MathF.Sqrt(ex * ex + ez * ez);
                // What he can do himself in that time stays his.
                var over = l > 1.5f * Dt ? 1 : 0;
                (ex, ez) = (ex * over, ez * over);
                (m.ox, m.oz) = (m.ox - ex, m.oz - ez);
                (dx, dz) = (dx - ex, dz - ez);
                float ahead = ex * sin + ez * cos, left = ex * cos - ez * sin;
                m.ovx += ex * 2.1f;
                m.ovz += ez * 2.1f;
                // Pushed at the chest: that goes first and the hips after it.
                m.pitch.v += ahead * 6.5f;
                m.roll.v -= left * 6;
                m.nod.v -= ahead * 7;
                m.tip.v += left * 6;
                m.limp = MathF.Max(0.3f, m.limp - l * over * 1.1f);
            }
            else
            {
                if (far > Fast * 1.6f * Dt) (dx, dz) = (m.vx * Dt, m.vz * Dt);
                float gx = Near(m.gx, dx / Dt, 14), gz = Near(m.gz, dz / Dt, 14);
                if (running) Run(m, gx - m.gx, gz - m.gz, sin, cos, up && f[11] <= 0 || f[7] > 0);
                (m.gx, m.gz) = (gx, gz);
            }

            var off = MathF.Sqrt(m.ox * m.ox + m.oz * m.oz);
            m.ovx += (-After * After * m.ox - 2 * After * m.ovx) * Dt;
            m.ovz += (-After * After * m.oz - 2 * After * m.ovz) * Dt;
            m.ox += m.ovx * Dt;
            m.oz += m.ovz * Dt;
            if (!up) { m.ox = Near(m.ox, 0, 12); m.oz = Near(m.oz, 0, 12); }

            // What the hips do is what throws the rest.
            float vx = Near(m.vx, dx / Dt + m.ovx, 22), vz = Near(m.vz, dz / Dt + m.ovz, 22);
            float ax = Math.Clamp((vx - m.vx) / Dt, -30, 30), az = Math.Clamp((vz - m.vz) / Dt, -30, 30);
            (m.vx, m.vz) = (vx, vz);
            var turned = Near(m.turn, Math.Clamp(spin, -9, 9), 14);
            var twist = (turned - m.turn) / Dt;
            m.turn = turned;
            float fwd = ax * sin + az * cos, side = ax * cos - az * sin;

            m.limp = Near(m.limp, 1, 1.9f);
            var busy = f[11] > 0;
            m.since += Dt;
            var reel = Reeling(m);
            // Out of balance: moving another way than his feet were going, or leaning over them. The arms go out for it.
            var tipped = MathF.Min(1, MathF.Sqrt(m.ovx * m.ovx + m.ovz * m.ovz) / 1.5f + MathF.Max(0, MathF.Abs(m.pitch.a) + MathF.Abs(m.roll.a) - 0.22f) + f[10] + 0.9f * reel + 0.8f * m.skid);
            m.out_ = Near(m.out_, up && !busy ? tipped : 0, tipped > m.out_ ? 16 : 4.5f);
            m.wheel += (5 + 9 * m.out_) * Dt;

            // A leg that hurts is not stood on: he drops off it as soon as he is on it, and heaves himself over it.
            float phase = f[5], limp = f[4] > 0 && up ? MathF.Min(1, f[6] / 0.7f) : 0;
            float onL = MathF.Max(0, MathF.Cos(phase)) * f[8] * limp, onR = MathF.Max(0, -MathF.Cos(phase)) * f[9] * limp;
            var on = onL + onR;
            // And up on the good one again, as high as it goes, to swing the bad one through.
            var heave = limp * MathF.Max(0, -MathF.Cos(phase) * (f[8] - f[9]));

            if (!up) { m.out_ = Near(m.out_, 0, 10); fwd = side = 0; }
            var tone = m.limp;
            var w = 5 + 7 * tone;
            var stand = up ? 1f : 0f;
            // A runner meets it with his weight instead of being thrown by it.
            var meets = 1 - 0.75f * m.fast;
            var forth = stand * (Math.Clamp(0.022f * m.drive, -0.3f, 0.2f) - 0.12f * m.skid);
            var into = stand * Math.Clamp(-0.9f * MathF.Atan(m.bend / 9.8f), -0.38f, 0.38f);
            // Backwards it goes until the feet have caught up.
            Pull(ref m.pitch, forth + stand * (0.38f * on - 0.1f * heave) + 0.22f * m.push, w, 0.42f, -fwd * 0.42f / Trunk * stand * meets, 0.62f);
            Pull(ref m.roll, into + stand * (0.36f * (onR - onL) - 0.26f * reel * m.way * MathF.Cos(m.since * Sway - 0.5f)), w, 0.42f, side * 0.36f / Trunk * stand * meets, 0.45f);
            Pull(ref m.yawS, 0, w + 1, 0.4f, -twist * 0.12f, 0.6f);
            float nodded = m.pitch.v, tippedV = m.roll.v;
            // The head stays behind what the trunk does, then comes after it. The eyes want to be level.
            Pull(ref m.nod, -0.55f * m.pitch.a + 0.5f * m.push, 7 + 7 * tone, 0.42f, -fwd * 0.12f / Head - nodded * 3.2f, 0.6f);
            Pull(ref m.tip, -0.6f * m.roll.a, 7 + 7 * tone, 0.42f, side * 0.12f / Head - tippedV * 3.2f, 0.45f);
            Pull(ref m.look, -0.5f * m.yawS.a, 8 + 7 * tone, 0.45f, -m.yawS.v * 3, 0.8f);

            // Arms are hung up: gravity, the shoulder going from under them, and him rowing for balance.
            var row = m.out_ * m.out_;
            for (var i = 0; i < 2; i++)
            {
                ref var swing = ref (i == 0 ? ref m.lx : ref m.rx);
                ref var wide = ref (i == 0 ? ref m.lz : ref m.rz);
                var s = i == 0 ? 1f : -1f;
                var dead = f[12 + i];
                // An arm that is up or at work is held, and only shakes.
                var free = Free(f, i);
                var rowing = row * free * (1 - dead);
                var hung = 5.2f + 5.5f * (1 - free);
                var give = 0.2f + 0.35f * (1 - free);
                var reach = MathF.Sin(m.wheel + i * 2.6f) * 1.0f - 0.25f;
                Pull(ref swing, rowing * reach, hung + 5 * rowing, give + 0.3f * rowing,
                    ((fwd * 0.75f / Arm) + s * -twist * 0.25f) * free - m.pitch.v * 2 * free, 1.5f);
                var spread = MathF.Max(0, 1.05f - s * f[15 + i * 3]) * rowing * (0.8f + 0.2f * MathF.Cos(m.wheel * 0.8f + i));
                Pull(ref wide, spread + (on * 0.2f + (i == 0 ? onR : onL) * 0.35f) * free, hung + 5 * rowing, give + 0.25f,
                    (-s * side * 0.5f / Arm + MathF.Abs(m.turn) * m.turn * m.turn * 0.02f) * free, 1.2f);
                // Not into his own side.
                if (wide.a < -0.04f) { wide.a = -0.04f; if (wide.v < 0) wide.v *= -0.3f; }
            }
            // Knees that give: what a stagger, a limp and catching himself have in common.
            var give2 = 0.11f * on - 0.03f * heave + 0.07f * m.out_ + 0.04f * MathF.Min(1, off) + 0.09f * m.skid;
            Pull(ref m.sink, stand * give2 + 0.05f * m.push, 15, 0.7f, 0, 0.16f);
            if (m.sink.a < -0.03f) m.sink.a = -0.03f;
            Pull(ref m.hip, 0.17f * (onL - onR) + 0.35f * into, 14, 0.6f, 0, 0.2f);
        }
    }
}
