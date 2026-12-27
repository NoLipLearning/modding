// The way a value moves follows Chromium's Web Audio (audio_param_handler.cc, BSD licence, see docs/unity-play.md),
// so a fade that the game's sound code asks for sounds here as it does in the browser.
using System;
using System.Collections.Generic;

namespace PaidLeave
{
    /// One setting of a sound part that can move over time: a loudness, a pitch, a place.
    public sealed class Knob
    {
        enum How { Set, Linear, Steep, Toward, Follow, Followed }
        struct Move { public How how; public float v; public double t, tau, seconds; public float[] curve; }

        public const int N = Mixer.N;
        readonly Mixer mixer;
        readonly float low, high;
        readonly List<Move> moves = new List<Move>();
        /// What it stands at now.
        public float Now { get; private set; }
        /// Sounds that push it about (a wobble).
        public readonly List<Part> Ins = new List<Part>();
        /// After `Turn`: every sample's value when `Moving`, otherwise only `Now`.
        public readonly float[] All = new float[N];
        public bool Moving { get; private set; }
        long done = -1;
        /// Nobody has heard it yet, so its first value holds from the start.
        public bool New => done < 0 && moves.Count == 0;

        public Knob(Mixer mixer, float first, float low = float.MinValue, float high = float.MaxValue) => (this.mixer, Now, this.low, this.high) = (mixer, first, low, high);

        float Fit(float v) => v < low ? low : v > high ? high : v;

        public void Set(float v) { if (moves.Count == 0) Now = Fit(v); else Add(new Move { how = How.Set, v = v, t = mixer.Time }); }
        public void SetAt(float v, double t) => Add(new Move { how = How.Set, v = v, t = t });
        public void Ramp(float v, double t, bool steep) => Add(new Move { how = steep ? How.Steep : How.Linear, v = v, t = t });
        public void Toward(float v, double t, double tau) => Add(new Move { how = tau == 0 ? How.Set : How.Toward, v = v, t = t, tau = tau });
        public void Follow(float[] curve, double t, double seconds)
        {
            t = Math.Max(t, mixer.Time);
            Add(new Move { how = How.Follow, curve = curve, v = curve[0], t = t, seconds = seconds });
            Add(new Move { how = How.Followed, v = curve[curve.Length - 1], t = t + seconds });
        }
        public void Cancel(double t)
        {
            t = Math.Max(t, mixer.Time);
            for (var i = 0; i < moves.Count; i++)
                if (moves[i].t >= t || moves[i].how == How.Follow && moves[i].t + moves[i].seconds > t) { moves.RemoveRange(i, moves.Count - i); break; }
        }

        void Add(Move m)
        {
            m.t = Math.Max(m.t, mixer.Time);
            var old = 0;
            while (old < moves.Count && !Current(old, mixer.Frame)) old++;
            if (old > 0) moves.RemoveRange(0, old);
            if (moves.Count == 0 && (m.how == How.Linear || m.how == How.Steep)) moves.Add(new Move { how = How.Set, v = Now, t = mixer.Time });
            var at = moves.Count;
            while (at > 0 && moves[at - 1].t > m.t) at--;
            moves.Insert(at, m);
        }

        bool Current(int i, long frame)
        {
            if (i == moves.Count - 1 || moves[i + 1].t * mixer.Rate >= frame) return true;
            var at = moves[i].t * mixer.Rate;
            return (moves[i].how == How.Set || moves[i].how == How.Followed) && at <= frame && frame < at + 1;
        }

        /// Works out this quantum, once. True when the value changes within it.
        public bool Turn()
        {
            if (done == mixer.Frame) return Moving;
            done = mixer.Frame;
            Moving = false;
            if (moves.Count > 0 && moves[0].t < (mixer.Frame + N) / mixer.Rate) { Run(); Moving = !Same(); }
            if (Ins.Count == 0) return Moving;
            var on = false;
            for (var i = Ins.Count - 1; i >= 0; i--)
            {
                var p = Ins[i];
                p.Pull();
                if (p.Gone) { Ins.RemoveAt(i); continue; }
                if (p.Silent) continue;
                if (!on && !Moving) for (var k = 0; k < N; k++) All[k] = Now;
                on = true;
                if (p.Wide == 1) for (var k = 0; k < N; k++) All[k] += p.L[k];
                else for (var k = 0; k < N; k++) All[k] += 0.5f * (p.L[k] + p.R[k]);
            }
            if (on) for (var k = 0; k < N; k++) All[k] = float.IsNaN(All[k]) ? Now : Fit(All[k]);
            return Moving |= on;
        }

        bool Same()
        {
            var a = All[0];
            for (var k = 1; k < N; k++) if (All[k] != a) return false;
            return true;
        }

        void Run()
        {
            var rate = mixer.Rate;
            long start = mixer.Frame, end = start + N, frame = start;
            var value = Now;
            var last = moves[moves.Count - 1];
            if (last.t + 1.5 * N / rate < mixer.Time && (last.how != How.Toward || There(value, last, mixer.Time)))
            {
                if (last.how == How.Toward) value = last.v;
                moves.Clear();
                Now = Fit(value);
                for (var k = 0; k < N; k++) All[k] = Now;
                return;
            }
            var at = 0;
            if (moves[0].t > mixer.Time)
            {
                at = (int)Math.Min(N, Math.Ceiling(moves[0].t * rate) - start);
                for (var k = 0; k < at; k++) All[k] = value;
                frame += at;
            }
            var old = 0;
            for (var i = 0; i < moves.Count && at < N; i++)
            {
                if (!Current(i, frame)) { old++; continue; }
                var m = moves[i];
                var more = i + 1 < moves.Count;
                var next = more ? moves[i + 1] : default;
                var ramp = more && (next.how == How.Linear || next.how == How.Steep);
                if (m.how == How.Toward && ramp)
                {
                    // On its way somewhere when a ramp begins: the ramp starts from where it got to.
                    var t = Math.Min(Math.Max(frame / rate, m.t), next.t);
                    if (Math.Abs(2 * rate * m.t - 2 * frame + 1) <= 1) { if (t > m.t) value = (float)(m.v + (value - m.v) * Math.Exp((m.t - t) / m.tau)); }
                    else value += (float)((m.v - value) * (1 - Math.Exp(-1 / (rate * m.tau))));
                    m = moves[i] = new Move { how = How.Set, v = value, t = t };
                }
                double t1 = m.t, t2 = more ? next.t : end / rate + 1;
                var stop = end > t2 * rate ? (long)Math.Ceiling(t2 * rate) : end;
                var to = (int)Math.Max(at, Math.Min(stop - start, N));
                if (ramp && next.how == How.Linear)
                {
                    var k = t2 - t1 <= 1.2e-38 ? 0 : (float)(1 / (t2 - t1));
                    for (; at < to; at++, frame++) All[at] = value = m.v + (float)((Math.Min(Math.Max(frame / rate, t1), t2) - t1) * k) * (next.v - m.v);
                }
                else if (ramp)
                {
                    if (m.v == 0 || m.v < 0 != next.v < 0 || t2 <= t1) { value = t2 <= t1 && m.v != 0 ? next.v : m.v; for (; at < to; at++, frame++) All[at] = value; }
                    else
                    {
                        var grow = Math.Pow(next.v / (double)m.v, 1 / ((t2 - t1) * rate));
                        var v = m.v * Math.Pow(next.v / (double)m.v, (Math.Min(Math.Max(frame / rate, t1), t2) - t1) / (t2 - t1));
                        for (; at < to; at++, frame++) { All[at] = value = (float)v; v *= grow; }
                        if (frame > t2 * rate - 0.5) value = next.v;
                    }
                }
                else if (m.how == How.Toward)
                {
                    var step = 1 - Math.Exp(-1 / (rate * m.tau));
                    if (t1 * rate <= frame && frame < t1 * rate + 1) { var gone = frame / rate - t1; if (gone > 0) value = (float)(m.v + (value - m.v) * Math.Exp(-gone / m.tau)); }
                    else value += (float)((m.v - value) * step);
                    if (There(value, m, frame / rate)) { value = m.v; for (; at < to; at++) All[at] = value; }
                    else
                    {
                        double v = value;
                        for (; at < to; at++) { All[at] = value = (float)v; v += (m.v - v) * step; }
                    }
                    frame = stop;
                }
                else if (m.how == How.Follow)
                {
                    var top = m.curve.Length - 1;
                    var step = Math.Min(top / m.seconds / rate, top);
                    var from = t1 < frame / rate ? Math.Min(step * (frame - t1 * rate), top) : 0;
                    var till = (int)Math.Min(to, Math.Max(0, Math.Ceiling(rate * (t1 + m.seconds)) - start));
                    for (var k = 0; at < till; at++, k++)
                    {
                        var x = from + k * step;
                        var a = Math.Min((int)x, top);
                        All[at] = value = (float)(m.curve[a] + (m.curve[Math.Min(a + 1, top)] - m.curve[a]) * Math.Min(x - a, 1));
                    }
                    if (at < to) value = m.curve[top];
                    for (; at < to; at++) All[at] = value;
                    frame = stop;
                }
                else { value = m.v; for (; at < to; at++) All[at] = value; frame = stop; }
            }
            if (old > 0) moves.RemoveRange(0, old);
            for (; at < N; at++) All[at] = value;
            for (var k = 0; k < N; k++) All[k] = Fit(All[k]);
            Now = All[N - 1];
        }

        static bool There(float v, in Move m, double now) =>
            now > m.t + 10 * m.tau || (m.v == 0 ? Math.Abs(v) < 4.54e-5f : Math.Abs(m.v - v) < 4.54e-5f * Math.Abs(v));
    }
}
