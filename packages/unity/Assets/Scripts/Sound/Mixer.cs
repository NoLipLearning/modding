using System;
using System.Collections.Generic;

namespace PaidLeave
{
    /// Everything that sounds, mixed 128 samples at a time: what a web browser's Web Audio does, for the game's own
    /// sound code (client/src/audio, by way of bridge/sound.ts). Knows nothing of Unity.
    /// `Orders` comes from the game's thread, `Fill` from the sound card's.
    public sealed class Mixer
    {
        public const int N = 128;
        public readonly double Rate;
        /// The first sample of the quantum being made, and the same in seconds.
        public long Frame { get; private set; }
        public double Time => Frame / Rate;
        /// When the next quantum begins: the soonest that anything asked for now can be heard.
        public double Next => (made ? Frame + N : Frame) / Rate;
        public readonly Shelf Shelf;
        public readonly Ears Ears;
        /// How ears hear from every side; without it sounds only come from left or right.
        public volatile Heads Heads;
        readonly Master master;
        readonly Dictionary<int, Part> parts = new Dictionary<int, Part>();
        readonly Queue<double[]> post = new Queue<double[]>();
        readonly List<Source> going = new List<Source>();
        readonly List<int> ended = new List<int>();
        int left;
        /// Something in the mixing went wrong, once: for the log.
        public Action<string> Log = s => { };

        public Mixer(double rate, Shelf shelf)
        {
            (Rate, Shelf) = (rate, shelf);
            parts[0] = master = new Master(this);
            parts[1] = Ears = new Ears(this);
        }

        public int Parts => parts.Count;
        public int Going => going.Count;

        /// What comes in from outside while the game runs, by number (Line.cs).
        public Wire Wire(int id) { lock (wires) return wires.TryGetValue(id, out var w) ? w : wires[id] = new Wire(Rate); }
        public void Unwire(int id) { lock (wires) wires.Remove(id); }
        readonly Dictionary<int, Wire> wires = new Dictionary<int, Wire>();

        /// What the films hear (Tapes.cs), 128 samples at a time, on the sound card's thread.
        public Action<float[], float[]> Taped;
        readonly List<Tap> taps = new List<Tap>();

        public void Post(double[] orders) { lock (post) post.Enqueue(orders); }

        public int Ended(double[] to)
        {
            lock (ended)
            {
                var n = Math.Min(to.Length, ended.Count);
                for (var i = 0; i < n; i++) to[i] = ended[i];
                ended.RemoveRange(0, n);
                return n;
            }
        }

        /// The next samples, left and right in turn, `wide` channels of them.
        public void Fill(float[] to, int wide)
        {
            for (var at = 0; at < to.Length; at += wide)
            {
                if (left == 0) { Step(); left = N; }
                var k = N - left--;
                to[at] = Hold(master.L[k]);
                if (wide > 1) to[at + 1] = Hold(master.R[k]);
                for (var c = 2; c < wide; c++) to[at + c] = 0;
            }
        }
        static float Hold(float v) => v > 1 ? 1 : v < -1 ? -1 : v;

        void Step()
        {
            if (made) Frame += N;
            made = true;
            lock (post)
                while (post.Count > 0)
                {
                    var o = post.Dequeue();
                    try { Do(o); } catch (Exception e) { Log("sound orders: " + e); }
                }
            master.Pull();
            for (var i = 0; i < taps.Count; i++) taps[i].Pull();
            for (var i = going.Count - 1; i >= 0; i--)
            {
                // Also what is joined to nothing has to come to its end.
                going[i].Pull();
                if (!going[i].Over) continue;
                // A sound is only ever started once, so it has no more business here, whoever still holds it.
                going[i].Leave();
                lock (ended) ended.Add(going[i].Id);
                going.RemoveAt(i);
            }
        }
        bool made;

        Part Make(int kind)
        {
            switch (kind)
            {
                case 2: return new Gain(this);
                case 3: return new Record(this);
                case 4: return new Tone(this);
                case 5: return new Filter(this);
                case 6: return new SoundPlace(this);
                case 7: return new Shaper(this);
                case 8: return new Squeeze(this);
                case 9: return new Room(this);
                case 10: return new WireEnd(this);
                case 11: { var t = new Tap(this); taps.Add(t); return t; }
                default: throw new ArgumentException("no part " + kind);
            }
        }

        void Do(double[] o)
        {
            for (var i = 0; i < o.Length;)
            {
                var what = (int)o[i++];
                var id = (int)o[i++];
                if (what == 1) { var kind = (int)o[i++]; if (kind > 1) { var p = Make(kind); p.Id = id; parts[id] = p; } continue; }
                if (what == 13) { Shelf.Forget(id); continue; }
                parts.TryGetValue(id, out var on);
                switch (what)
                {
                    case 2: { var to = parts[(int)o[i++]]; if (!to.Ins.Contains(on)) { to.Ins.Add(on); on.Outs.Add(to); } break; }
                    case 3: { var k = parts[(int)o[i++]].Knobs[(int)o[i++]]; if (!k.Ins.Contains(on)) { k.Ins.Add(on); on.Bends.Add(k); } break; }
                    case 4: on.Leave(); break;
                    case 5: { var to = parts[(int)o[i++]]; to.Ins.Remove(on); on.Outs.Remove(to); break; }
                    case 6: on.Hear(Shelf.Get((int)o[i++])); break;
                    case 7: { var s = (Source)on; s.Start(o[i++], o[i++], o[i++]); going.Add(s); break; }
                    case 8: ((Source)on).Stop(o[i++]); break;
                    case 9: ((Record)on).Loop(o[i++] != 0, o[i++], o[i++]); break;
                    case 10: on.Kind = (int)o[i++]; break;
                    case 11: ((Shaper)on).Curve = Some(o, ref i, (int)o[i++]); break;
                    case 12: on.Dropped = true; parts.Remove(id); break;
// `.value = `: at once if nobody has heard it yet, and otherwise when the rest of this picture's orders hold.
                    case 19: { var k = on.Knobs[(int)o[i++]]; var v = (float)o[i++]; var t = o[i++]; if (t <= Time || k.New) k.Set(v); else k.SetAt(v, t); break; }
                    case 20: { var k = on.Knobs[(int)o[i++]]; k.SetAt((float)o[i++], o[i++]); break; }
                    case 21: case 22: { var k = on.Knobs[(int)o[i++]]; k.Ramp((float)o[i++], o[i++], what == 22); break; }
                    case 23: { var k = on.Knobs[(int)o[i++]]; k.Toward((float)o[i++], o[i++], o[i++]); break; }
                    case 24: { var k = on.Knobs[(int)o[i++]]; i++; var t = o[i++]; var s = o[i++]; var n = (int)o[i++]; k.Follow(Some(o, ref i, n), t, s); break; }
                    case 25: on.Knobs[(int)o[i++]].Cancel(o[i++]); break;
                    case 31: ((WireEnd)on).Wire = Wire((int)o[i++]); break;
                    case 30: ((SoundPlace)on).Put((int)o[i++], o[i++]); break;
                    default: throw new ArgumentException("no order " + what);
                }
            }
        }
        static float[] Some(double[] o, ref int i, int n)
        {
            var all = new float[n];
            for (var k = 0; k < n; k++) all[k] = (float)o[i++];
            return all;
        }
    }

    /// One part of the mix: it takes the sum of what is joined to it and makes 128 samples of its own.
    public abstract class Part
    {
        protected const int N = Mixer.N;
        protected readonly Mixer Mixer;
        public int Id, Kind;
        public Knob[] Knobs = Array.Empty<Knob>();
        public readonly List<Part> Ins = new List<Part>(), Outs = new List<Part>();
        public readonly List<Knob> Bends = new List<Knob>();
        /// What comes out: one channel or two (with one, only L counts).
        public float[] L = new float[N], R = new float[N];
        public int Wide = 1;
        public bool Silent = true;
        /// The game let go of it: once nothing can come out of it any more it leaves the mix by itself.
        public bool Dropped;
        public bool Gone { get; protected set; }
        long done = -1;
        // The sum of what comes in.
        protected float[] InL = new float[N], InR = new float[N];
        protected int InWide = 1;
        protected bool InSilent = true;

        protected Part(Mixer mixer) => Mixer = mixer;

        public void Leave()
        {
            foreach (var o in Outs) o.Ins.Remove(this);
            foreach (var k in Bends) k.Ins.Remove(this);
            Outs.Clear();
            Bends.Clear();
        }

        public virtual void Hear(Shelf.Clip clip) { }

        public void Pull()
        {
            if (done == Mixer.Frame) return;
            done = Mixer.Frame;
            Sum();
            Turn();
            if (Dropped && Silent && Ins.Count == 0 && Finished) { Gone = true; for (var i = 0; i < Knobs.Length; i++) Knobs[i].Ins.Clear(); }
        }
        protected virtual bool Finished => true;
        protected abstract void Turn();

        void Sum()
        {
            InSilent = true;
            InWide = 1;
            for (var i = Ins.Count - 1; i >= 0; i--)
            {
                var p = Ins[i];
                p.Pull();
                if (p.Gone) { Ins.RemoveAt(i); p.Outs.Remove(this); continue; }
                if (p.Wide > InWide) { if (!InSilent) Array.Copy(InL, InR, N); InWide = 2; }
                if (p.Silent) continue;
                var r = p.Wide == 2 ? p.R : p.L;
                if (InSilent)
                {
                    Array.Copy(p.L, InL, N);
                    if (InWide == 2) Array.Copy(r, InR, N);
                    InSilent = false;
                    continue;
                }
                float[] a = InL, b = p.L;
                for (var k = 0; k < N; k++) a[k] += b[k];
                if (InWide == 1) continue;
                a = InR;
                for (var k = 0; k < N; k++) a[k] += r[k];
            }
            // With nothing coming in, whoever still has something to say (an echo) hears silence.
            if (InSilent && HearsSilence) { Array.Clear(InL, 0, N); Array.Clear(InR, 0, N); }
        }
        protected virtual bool HearsSilence => false;

        /// Values go on moving while nobody hears them.
        protected void Idle() { Silent = true; for (var i = 0; i < Knobs.Length; i++) Knobs[i].Turn(); }
    }

    public sealed class Master : Part
    {
        public Master(Mixer m) : base(m) { }
        protected override void Turn()
        {
            if (InSilent) { Array.Clear(L, 0, N); Array.Clear(R, 0, N); return; }
            Array.Copy(InL, L, N);
            Array.Copy(InWide == 2 ? InR : InL, R, N);
        }
    }

    /// Where the player's head is and which way it looks.
    public sealed class Ears : Part
    {
        public Ears(Mixer m) : base(m)
        {
            Knobs = new Knob[9];
            for (var i = 0; i < 9; i++) Knobs[i] = new Knob(m, i == 5 ? -1 : i == 7 ? 1 : 0);
        }
        protected override void Turn() { for (var i = 0; i < 9; i++) Knobs[i].Turn(); }
    }

    public sealed class Gain : Part
    {
        public Gain(Mixer m) : base(m) => Knobs = new[] { new Knob(m, 1) };
        /// Nothing gets through here just now, whatever comes in.
        public bool Shut => !Knobs[0].Turn() && Knobs[0].Now == 0;
        protected override void Turn()
        {
            Wide = InWide;
            var k = Knobs[0];
            var moving = k.Turn();
            if (Silent = InSilent || !moving && k.Now == 0) return;
            float[] a = InL, to = L, all = k.All;
            for (var c = 0; c < Wide; c++, a = InR, to = R)
                if (moving) for (var i = 0; i < N; i++) to[i] = a[i] * all[i];
                else { var v = k.Now; for (var i = 0; i < N; i++) to[i] = a[i] * v; }
        }
    }

    public sealed class Shaper : Part
    {
        public Shaper(Mixer m) : base(m) { }
        public float[] Curve = Array.Empty<float>();
        protected override void Turn()
        {
            Wide = InWide;
            if (Silent = InSilent) return;
            float[] a = InL, to = L;
            var top = Curve.Length - 1;
            for (var c = 0; c < Wide; c++, a = InR, to = R)
                for (var i = 0; i < N; i++)
                {
                    if (top < 0) { to[i] = a[i]; continue; }
                    var x = 0.5 * (a[i] + 1) * top;
                    if (!(x > 0)) to[i] = Curve[0];
                    else if (x >= top) to[i] = Curve[top];
                    else { var j = (int)x; var f = x - j; to[i] = (float)((1 - f) * Curve[j] + f * Curve[j + 1]); }
                }
        }
    }

    /// Something that starts at one time and stops at another.
    public abstract class Source : Part
    {
        double from, till = -1;
        bool set, playing;
        /// It has come to its end. A sound is only ever started once.
        public bool Over { get; protected set; }
        protected Source(Mixer m) : base(m) { }
        protected override bool Finished => !set || Over;

        public virtual void Start(double when, double at, double seconds) => (from, set) = (Math.Max(when, Mixer.Time), true);
        public void Stop(double when) => till = when;

        // A time that is a whole sample but for the last digits of the sum.
        long Up(double t) { var f = t * Mixer.Rate; var r = Math.Round(f); return Math.Abs(f - r) < 1e-6 ? (long)r : (long)Math.Ceiling(f); }

        protected abstract bool Ready { get; }
        /// `n` samples from `at` on. `late`: how far before its first sample the sound began, in samples (0 to 1).
        protected abstract void Play(int at, int n, double late);

        protected override void Turn()
        {
            Silent = true;
            if (!set || Over) return;
            long start = Up(from), end = till < 0 ? long.MaxValue : Up(till), now = Mixer.Frame;
            if (end <= now) { Over = true; return; }
            if (start >= now + N || !Ready) { Idle(); return; }
            var late = playing ? 0 : Math.Max(0, start - from * Mixer.Rate);
            if (late < 1e-6) late = 0;
            playing = true;
            var at = (int)Math.Max(0, start - now);
            var n = (int)Math.Min(N, end - now) - at;
            if (n > 0)
            {
                Silent = false;
                Array.Clear(L, 0, N);
                if (Wide == 2) Array.Clear(R, 0, N);
                Play(at, n, late);
            }
            if (end <= now + N) Over = true;
        }
    }

    /// A recording, or a noise the game made.
    public sealed class Record : Source
    {
        Shelf.Clip clip;
        float[] a, b;
        bool loop, limited;
        double loopFrom, loopTill, first, last, at, played, offset, length;

        public Record(Mixer m) : base(m) => Knobs = new[] { new Knob(m, 1), new Knob(m, 0) };
        public override void Hear(Shelf.Clip c) { clip = c; Wide = c?.Wide ?? 1; }
        protected override bool Ready
        {
            get
            {
                if (a != null) return true;
                if (clip == null) { Over = true; return false; }
                if (!clip.Take(out a, out b)) return false;
                Ends();
                at = offset * clip.Rate;
                if (Math.Abs(at - Math.Round(at)) < 1e-6) at = Math.Round(at);
                return true;
            }
        }

        public override void Start(double when, double from, double seconds)
        {
            base.Start(when, from, seconds);
            (offset, limited, length) = (from, seconds >= 0, seconds);
        }
        public void Loop(bool on, double from, double till) { (loop, loopFrom, loopTill) = (on, from, till); if (a != null) Ends(); }

        void Ends()
        {
            (first, last) = (0, a.Length);
            if (!loop) return;
            var whole = a.Length / clip.Rate;
            double s = Math.Min(Math.Max(loopFrom, 0), whole), e = loopTill == 0 ? whole : Math.Min(Math.Max(loopTill, 0), whole);
            if (s >= e) return;
            first = s * clip.Rate;
            if (e < whole) last = e * clip.Rate;
        }

        protected override void Play(int to, int n, double late)
        {
            Knobs[0].Turn();
            Knobs[1].Turn();
            var rate = clip.Rate / Mixer.Rate * Value(0);
            var detune = Value(1);
            if (detune != 0) rate *= Math.Pow(2, detune / 1200);
            var span = last - first;
            if (a.Length == 0 || span <= 0) { Over = true; return; }
            if (Math.Abs(rate) > span) return;
            if (loop && at >= last) at = Math.Min(first, a.Length - 1);
            if (late > 0) { at += late * rate; played += late * rate; }
            if (limited)
            {
                var more = length * clip.Rate - played;
                if (more <= 0) { Over = true; return; }
                var left = Math.Ceiling(more / Math.Abs(rate));
                if (left < n) { n = (int)left; Over = true; }
            }
            if (!loop && at >= a.Length) { Over = true; return; }
            played += n * rate;
            var top = a.Length - 1;
            if (rate == 1 && at == Math.Floor(at) && last == Math.Floor(last) && first == Math.Floor(first))
            {
                while (n > 0)
                {
                    var some = Math.Min(n, (int)(last - at));
                    Array.Copy(a, (int)at, L, to, some);
                    if (Wide == 2) Array.Copy(b, (int)at, R, to, some);
                    (at, to, n) = (at + some, to + some, n - some);
                    if (at < last) continue;
                    if (!loop) { Over = true; return; }
                    at = first;
                }
                return;
            }
            for (; n > 0; n--, to++)
            {
                var i = (int)at;
                var f = at - i;
                var j = i + 1;
                if (loop && j >= last) j = (int)Math.Max(0, at + 1 - span);
                else if (j > top) j = i;
                if (i > top) i = top;
                if (j > top) j = top;
                if (i == j && i >= 1)
                {
                    L[to] = (float)(a[i] + (a[i] - a[i - 1]) * f);
                    if (Wide == 2) R[to] = (float)(b[i] + (b[i] - b[i - 1]) * f);
                }
                else
                {
                    L[to] = (float)((1 - f) * a[i] + f * a[j]);
                    if (Wide == 2) R[to] = (float)((1 - f) * b[i] + f * b[j]);
                }
                at += rate;
                if (at < last) continue;
                if (!loop) { Over = true; return; }
                at = first + (at - last) % span;
            }
        }
        // Its speed holds for 128 samples at a time, as in a browser.
        float Value(int k) => Knobs[k].Moving ? Knobs[k].All[0] : Knobs[k].Now;
    }
}
