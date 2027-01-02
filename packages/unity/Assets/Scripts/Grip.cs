using System;
using System.Collections.Generic;
using System.Numerics;

namespace PaidLeave
{
    /// Two pairs of arms with hold of each other: an officer putting the cuffs on, and whoever does not want them.
    /// No Unity types in here, so the cloud runs and measures this very file (tools/unity/grip). It draws nothing and decides nothing:
    /// the rules say how far the cuffing is (0 to 1) and how it ends; this answers where the arms are on the way there.
    ///
    /// Everything is in the space of his chest (metres; +x his left, +y up his back, +z the way he faces). His arms and the officer's
    /// hands are weights with muscles that pull on them. Once a hand has closed on a forearm the two are one, and whoever
    /// pulls harder moves both. A fixed step, and the wrenching is a sum of sines of the call's own clock, so two players see the same.
    public sealed class Grip
    {
        public const int In = 32, Out = 28;
        const float Step = 1 / 120f;
        /// How far up the forearm the hand closes, from the wrist (0) to the elbow (1).
        const float Up = 0.32f;
        const float ArmR = 0.062f, HandR = 0.07f;
        /// His trunk without the arms: half as wide, as deep behind and in front, from the hips to the shoulders.
        const float Wide = 0.235f, Back = 0.155f, Front = 0.18f, Low = -0.05f, High = 0.44f;

        sealed class Arm
        {
            public Vector3 e, w, h, ve, vw, vh, from;
            public bool held, ring, there;
            public float round;
        }
        sealed class Man
        {
            public double t;
            public float prog, k = 1, jerk, late;
            public bool behind, over;
            public Vector3 turn, spin;
            public readonly Arm[] arms = { new(), new() };
        }
        readonly Dictionary<int, Man> men = new();

        static Vector3 V(float[] f, int i) => new(f[i], f[i + 1], f[i + 2]);
        static void Put(float[] f, int i, Vector3 v) => (f[i], f[i + 1], f[i + 2]) = (v.X, v.Y, v.Z);
        static float Ease(float a, float b, float x) { x = Math.Clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }

        /// When each thing happens, in shares of the whole (0 to 1). His left arm first.
        static readonly float[] Take = { 0.2f, 0.53f }, Bring = { 0.22f, 0.56f }, Home = { 0.44f, 0.8f }, Click = { 0.48f, 0.87f };
        static readonly float[] TakeBehind = { 0.16f, 0.52f }, ClickBehind = { 0.42f, 0.85f };

        public void Clear() => men.Clear();

        /// One picture. `f`: 0 how hard he fights (0 to 1), 1 is he free to be moved (0: his body is somebody else's, only the hands follow),
        /// 2 did it end with the cuffs on (2: they came off, and he is let go of), 3 upper arm, 4 forearm, 5 the officer's reach,
        /// 6 and 9 his shoulders, 12 elbow and 15 wrist as posed (left), 18 and 21 (right), 24 and 27 the officer's shoulders, 30 his head's
        /// height, 31 its half width. `o`: 0 elbow 3 wrist (left), 6 and 9 (right), 12 how the trunk is wrung (a turn vector), 15 and 18
        /// the officer's hands, 21 and 22 how closed they are, 23 and 24 which bracelets are on, 25 how much of this to show, 26 how hard it shakes,
        /// 27 is there anything left to show.
        public void Hold(int who, double t, float prog, bool behind, float[] f, float[] o)
        {
            if (men.TryGetValue(who, out var m) && (t < m.t - 1e-6 || t > m.t + 0.4)) { men.Remove(who); m = null; }
            if (m != null && m.over && prog > 0) { men.Remove(who); m = null; }
            if (m == null)
            {
                if (prog <= 0) { Array.Clear(o, 0, Out); return; }
                men[who] = m = new Man { t = t, behind = behind };
                for (var i = 0; i < 2; i++)
                {
                    var a = m.arms[i];
                    (a.e, a.w, a.round) = (V(f, 12 + i * 6), V(f, 15 + i * 6), behind ? 1 : 0);
                    // From where hands hang in front of an officer.
                    a.h = Rest(f, i);
                }
            }
            if (prog <= 0 && !m.over)
            {
                m.over = true;
                // Torn loose, not let go of.
                if (f[2] < 0.5f && f[1] > 0.5f)
                    for (var i = 0; i < 2; i++)
                    {
                        if (!m.arms[i].held) continue;
                        var side = i == 0 ? 1 : -1;
                        m.arms[i].vw += new Vector3(3.2f * side, 1.6f, 0.8f);
                        m.arms[i].vh -= new Vector3(-0.8f * side, 0.6f, 1.8f);
                        m.spin += new Vector3(0, 3f * side, 0);
                    }
            }
            var start = m.prog;
            var n = Math.Max(1, (int)Math.Round((t - m.t) / Step));
            var dt = (float)((t - m.t) / n);
            if (dt > 1e-6f)
                for (var j = 1; j <= n; j++) One(who, m, m.t + dt * j, m.over ? m.prog : start + (prog - start) * j / n, dt, f);
            if (!m.over) m.prog = prog;
            m.t = t;
            for (var i = 0; i < 2; i++)
            {
                var a = m.arms[i];
                Put(o, i * 6, a.e);
                Put(o, 3 + i * 6, a.w);
                Put(o, 15 + i * 3, a.h);
                var take = (m.behind ? TakeBehind : Take)[i];
                o[21 + i] = m.over ? 0 : Ease(take - 0.05f, take + 0.03f, m.prog);
                o[23 + i] = a.ring && !m.over ? 1 : 0;
            }
            Put(o, 12, m.turn);
            o[25] = m.k * m.k * (3 - 2 * m.k);
            o[26] = m.jerk;
            o[27] = m.k > 0 ? 1 : 0;
            if (m.k <= 0) men.Remove(who);
        }

        /// How hard one arm wrenches just now (0 to 1): a jerk now and then, never both arms alike.
        static float Tug(int who, int arm, double t)
        {
            var s = who * 2.3 + arm * 1.9;
            var a = Math.Sin(t * 7.1 + s) + Math.Sin(t * 11.3 + s * 1.7) * 0.7 + Math.Sin(t * 3.7 + s * 0.6) * 0.6;
            return (float)Math.Clamp((a - 0.35) * 0.75, 0, 1);
        }

        void One(int who, Man m, double t, float prog, float dt, float[] f)
        {
            float upper = f[3], fore = f[4];
            var free = f[1] > 0.5f;
            var take = m.behind ? TakeBehind : Take;
            var click = m.behind ? ClickBehind : Click;
            // The cuffs are on, but the pose he goes over to still has his arms out in front, or wider apart than the chain is long: they stay
            // where they are until it has them together behind him.
            var keep = m.over && f[2] > 0.5f && f[2] < 1.5f && free && m.late < 3f && (f[17] > -0.12f || f[23] > -0.12f || Vector3.Distance(V(f, 15), V(f, 21)) > 0.27f);
            if (keep) m.late += dt;
            else if (m.over) m.k = Math.Max(0, m.k - dt / 0.32f);
            Vector3 goal = default;
            float shake = 0;
            for (var i = 0; i < 2; i++)
            {
                var a = m.arms[i];
                var side = i == 0 ? 1 : -1;
                var s = V(f, 6 + i * 3);
                var pe = V(f, 12 + i * 6);
                var pw = V(f, 15 + i * 6);
                var on = !m.over && prog >= take[i];
                if (on && !a.held) (a.held, a.from, a.there) = (true, a.w, a.w.Z < -0.12f && MathF.Abs(a.w.X) < 0.3f);
                a.ring |= prog >= click[i];
                var tug = free ? f[0] * Tug(who, i, t) : 0;
                // Where the officer wants it: out round his side, then up behind his back.
                var back = new Vector3(0.095f * side, 0.2f, -0.225f);
                var aside = new Vector3(0.47f * side, 0.24f, -0.06f);
                if (!m.behind && a.held && !m.over) a.round = Ease(Bring[i], Home[i], prog);
                var r = a.round;
                var path = m.behind || a.there ? back : a.from * ((1 - r) * (1 - r)) + aside * (2 * r * (1 - r)) + back * (r * r);
                var grip = Vector3.Lerp(a.w, a.e, Up);

                // The officer's hand: on its way, or with hold of him.
                Vector3 want;
                if (a.held) want = grip;
                else if (i == 1 && prog > take[0] && free)
                {
                    // The right one has the cuffs, and the left wrist gets the first bracelet.
                    var l = m.arms[0];
                    var near = l.w + new Vector3(-0.05f, -0.02f, -0.075f);
                    want = Vector3.Lerp(near, grip + new Vector3(0, 0, -0.05f), Ease(click[0], take[1] - 0.01f, prog));
                    if (prog < click[0]) want += new Vector3(0, 0, -0.1f * (1 - Ease(click[0] - 0.12f, click[0], prog)));
                }
                // Not before he has his back turned: the way there would be through his face.
                else want = Vector3.Lerp(Rest(f, i), grip, Ease(take[i] * 0.4f, take[i], prog) * Math.Clamp(-f[26] * 6 - 0.5f, 0, 1));
                if (m.over) want = Rest(f, i);

                if (!a.held || !free)
                {
                    // Nobody has hold of it yet (or the body is not ours to move): as posed, and the hand goes there.
                    a.ve = a.vw = default;
                    (a.e, a.w) = (pe, pw);
                    var p = on ? 1 - MathF.Exp(-40 * dt) : 1 - MathF.Exp(-14 * dt);
                    a.h += (want - a.h) * p;
                    Reach(ref a.h, V(f, 24 + i * 3), f[5]);
                    if (!on) Out_(ref a.h, HandR, f, 1);
                    continue;
                }

                // His own muscles: he goes along with it, or wrenches his arm out to the side.
                var wish = new Vector3(0.5f * side, 0.42f, 0.12f);
                a.vw += (wish - a.w) * (520 * tug * dt);
                if (m.over && !keep)
                {
                    a.vw += (pw - a.w) * (160 * dt);
                    a.ve += (pe - a.e) * (160 * dt);
                }
                else
                {
                    // The officer's pull, through the hand. A pull he can't match gives a little before it holds.
                    var g = path - a.w;
                    var hard = 900 * (m.over ? 1 : Ease(take[i], take[i] + 0.06f, prog));
                    a.vw += g * (hard * dt);
                    var elbow = Vector3.Lerp(pe, new Vector3(0.2f * side, 0.31f, -0.14f), m.behind || a.there ? 1 : r);
                    a.ve += (elbow - a.e) * (260 * dt);
                }
                var drag = MathF.Exp(-(m.over && !keep ? 9 : 30) * dt);
                (a.ve, a.vw) = (a.ve * drag, a.vw * drag);
                Vector3 we = a.e, ww = a.w;
                a.e += a.ve * dt;
                a.w += a.vw * dt;
                for (var j = 0; j < 4; j++)
                {
                    Rod(s, ref a.e, upper);
                    Tie(ref a.e, ref a.w, fore);
                    Out_(ref a.w, HandR, f, 1);
                    Out_(ref a.e, ArmR, f, 0.6f);
                    var mid = (a.e + a.w) / 2;
                    var was = mid;
                    Out_(ref mid, ArmR, f, 1);
                    a.w += mid - was;
                    a.e += mid - was;
                }
                Rod(s, ref a.e, upper);
                a.w = a.e + Vector3.Normalize(a.w - a.e) * fore;
                (a.ve, a.vw) = ((a.e - we) / dt, (a.w - ww) / dt);
                a.h = m.over ? a.h + (a.vh = a.vh * MathF.Exp(-6 * dt) + (want - a.h) * (40 * dt)) * dt : Vector3.Lerp(a.w, a.e, Up);
                // What the arm does to the rest of him.
                goal += new Vector3(-0.1f * tug, 0.42f * tug * side, 0.2f * tug * side);
                if (!m.over) goal.X += 0.07f * a.round;
                shake += tug;
            }
            // Both bracelets on: the chain is no longer than it is.
            if (free && !m.over && m.arms[0].ring && m.arms[1].ring)
            {
                var gap = m.arms[1].w - m.arms[0].w;
                var far = gap.Length();
                if (far > 0.23f)
                {
                    gap *= (far - 0.23f) / far / 2;
                    m.arms[0].w += gap;
                    m.arms[1].w -= gap;
                }
                foreach (var a in m.arms)
                {
                    a.w = a.e + Vector3.Normalize(a.w - a.e) * fore;
                    a.h = Vector3.Lerp(a.w, a.e, Up);
                }
            }
            if (m.over) goal = default;
            m.spin += (goal - m.turn) * (190 * dt);
            m.spin *= MathF.Exp(-13 * dt);
            m.turn += m.spin * dt;
            m.jerk += ((m.over ? 0 : shake) - m.jerk) * (1 - MathF.Exp(-16 * dt));
        }

        /// Where the officer's hand waits: low in front of him.
        static Vector3 Rest(float[] f, int i)
        {
            var s = V(f, 24 + i * 3);
            var to = new Vector3(-s.X, 0, -s.Z);
            return s + new Vector3(0, -0.27f, 0) + to * (0.1f / Math.Max(0.1f, to.Length()));
        }
        static void Reach(ref Vector3 h, Vector3 s, float far)
        {
            var d = h - s;
            var l = d.Length();
            if (l > far) h = s + d * (far / l);
        }
        static void Rod(Vector3 s, ref Vector3 e, float l) => e = s + Vector3.Normalize(e - s) * l;
        static void Tie(ref Vector3 e, ref Vector3 w, float l)
        {
            var d = w - e;
            var far = d.Length();
            d *= (far - l) / Math.Max(1e-5f, far);
            e += d * 0.35f;
            w -= d * 0.65f;
        }

        /// Out of his trunk and his head, the shortest way round.
        static void Out_(ref Vector3 p, float r, float[] f, float part)
        {
            if (p.Y > Low - r && p.Y < High + r)
            {
                float a = Wide + r, b = (p.Z < 0 ? Back : Front) + r;
                var d = MathF.Sqrt(p.X * p.X / (a * a) + p.Z * p.Z / (b * b));
                if (d < 1)
                {
                    if (d < 1e-3f) (p.Z, d) = (-b * 0.01f, 0.01f);
                    // Along the slope of the oval, so a hand slides round it and does not jump.
                    var n = new Vector2(p.X / (a * a), p.Z / (b * b));
                    n /= n.Length();
                    var deep = (1 - d) * MathF.Sqrt(p.X * p.X + p.Z * p.Z) / d * part;
                    deep = Math.Min(deep, 0.2f);
                    p.X += n.X * deep;
                    p.Z += n.Y * deep;
                }
            }
            var c = new Vector3(0, f[30], 0.02f);
            var q = p - c;
            var far = q.Length();
            if (far < f[31] + r && far > 1e-4f) p = c + q * ((f[31] + r) / far);
        }
    }
}
