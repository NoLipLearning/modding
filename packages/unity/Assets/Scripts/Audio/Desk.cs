using System;
using System.Collections.Concurrent;
using System.Collections.Generic;

namespace PaidLeave.GameSound
{
    /// Where recordings and made samples go, and what a desk needs to know of the sound card (Sound/SoundCard.cs).
    public interface ISoundHost
    {
        double Rate { get; }
        double Late { get; }
        /// One channel of a sound made here. `whole`: how many channels it has.
        void Made(int id, int channel, int whole, double rate, float[] pcm);
        /// A list (`voice/index.json`), or null.
        string Text(string path);
        /// Reads a recording on another thread; `Engine.Arrived` is told.
        void Load(int id, string path);
        float[] Pcm(int id, int channel);
    }

    /// What the game's sounds are wired up on: the parts of a browser's Web Audio they use. Nothing is heard here. Every
    /// part and every turn of a knob is written down as numbers for the mixer (Sound/Mixer.cs has the list), which are
    /// sent once a picture. Today's stand-in for the browser's is bridge/sound.ts, with the same numbers.
    public class Desk
    {
        internal const int Make = 1, Join = 2, Bend = 3, Part = 4, Leave = 5, Sound = 6, Start = 7, Stop = 8, Loop = 9, Kind = 10,
            Curve = 11, Drop = 12, Forget = 13, Value = 19, Set = 20, Linear = 21, Steep = 22, Toward = 23, Follow = 24, Cancel = 25,
            Place = 30, Line = 31;

        /// Parts and sounds are numbered over all desks.
        public sealed class Numbers
        {
            internal int Parts, Sounds;
            public Numbers(int parts = 2, int sounds = 1) => (Parts, Sounds) = (parts, sounds);
        }

        internal readonly List<double> orders = new List<double>(1024);
        internal readonly ConcurrentQueue<int> gone = new ConcurrentQueue<int>();
        /// Sounds that were started: kept, with whatever waits for their end, until the mixer says they are over.
        internal readonly Dictionary<int, Started> going = new Dictionary<int, Started>();
        internal readonly Numbers numbers;
        internal readonly ISoundHost host;
        public double Now;
        public double Rate => host.Rate;
        public double Late => host.Late;
        /// A clip's desk: its clock stands still at the moment being drawn.
        public readonly bool Offline;
        public readonly Node Speakers;
        public readonly Listener Ears;

        public Desk(ISoundHost host, Numbers numbers, bool offline = false)
        {
            (this.host, this.numbers, Offline) = (host, numbers, offline);
            Speakers = new Node(this, 0);
            Ears = new Listener(this);
        }

        internal void Say(double a, double b, double c) { orders.Add(a); orders.Add(b); orders.Add(c); }
        internal void Say(double a, double b, double c, double d) { Say(a, b, c); orders.Add(d); }

        /// What was asked for since the last time, for `Mixer.Post`; null when that is nothing.
        public double[] Take()
        {
            // Whatever the game has let go of can go on the mixer's side too, once it is silent.
            while (gone.TryDequeue(out var id)) { orders.Add(id > 0 ? Drop : Forget); orders.Add(Math.Abs(id)); }
            if (orders.Count == 0) return null;
            var all = orders.ToArray();
            orders.Clear();
            return all;
        }
        public int Going => going.Count;

        /// A sound has come to its end. False: it is not one of this desk's.
        public bool Ended(int id)
        {
            if (!going.TryGetValue(id, out var s)) return false;
            going.Remove(id);
            s.Over?.Invoke();
            return true;
        }

        public Gain Gain(double at = double.NaN) { var g = new Gain(this); if (!double.IsNaN(at)) g.Level.Value = at; return g; }
        public Source Source() => new Source(this);
        public Tone Tone() => new Tone(this);
        public Filter Filter() => new Filter(this);
        public Panner Panner() => new Panner(this);
        public Shaper Shaper() => new Shaper(this);
        public Squeeze Squeeze() => new Squeeze(this);
        public Room Room() => new Room(this);
        public Node Tape() => new Node(this, 11);
        /// A friend's voice or a microphone, by the number the mixer knows it by.
        public Node Wire(int line)
        {
            var n = new Node(this, 10);
            if (line != 0) Say(Line, n.Id, line);
            return n;
        }
        /// A part that somebody else has made and looks after: only something to join to.
        internal Node Theirs(int id) => new Node(this, id, true);
        public Clip Clip(int channels, int length, double rate) => new Clip(this, numbers.Sounds++, channels, length, rate, false);
        internal int Load(string path)
        {
            var id = numbers.Sounds++;
            host.Load(id, path);
            return id;
        }
    }

    /// A knob of a part, that can be turned now or at a time to come.
    public sealed class Knob
    {
        readonly Node node;
        readonly int which;
        // The last thing asked of it, to answer `Value` with: from `v0` at `t0` to `v1`, over or by `span` seconds.
        int how;
        double t0, v0, v1, span;

        internal Knob(Node node, int which, double first) => (this.node, this.which, v0, v1) = (node, which, (float)first, (float)first);
        internal Node Node => node;
        internal int Which => which;

        double At(double t)
        {
            if (t < t0) return v0;
            if (how == Desk.Toward) return v1 + (v0 - v1) * Math.Exp((t0 - t) / span);
            if (how == Desk.Linear && t < t0 + span) return v0 + (v1 - v0) * (t - t0) / span;
            if (how == Desk.Steep && t < t0 + span) return v0 * Math.Pow(v1 / v0, (t - t0) / span);
            return v1;
        }
        void Say(int code, int how, double v, double t, double from, double span)
        {
            v0 = At(from);
            (this.how, t0, v1, this.span) = (how, from, (float)v, span);
            node.Desk.Say(code, node.Id, which, v);
            node.Desk.orders.Add(t);
        }
        double Last => Math.Max(t0 + (how == Desk.Set ? 0 : span), 0);

        public double Value
        {
            get => At(node.Desk.Now);
            set => Say(Desk.Value, Desk.Set, value, node.Desk.Now, node.Desk.Now, 0);
        }
        public void Set(double v, double t) => Say(Desk.Set, Desk.Set, v, t, Math.Max(t, node.Desk.Now), 0);
        public void Linear(double v, double t) { var from = Last; Say(Desk.Linear, Desk.Linear, v, t, from, t - from); }
        public void Steep(double v, double t) { var from = Last; Say(Desk.Steep, Desk.Steep, v, t, from, t - from); }
        public void Toward(double v, double t, double tau)
        {
            Say(Desk.Toward, Desk.Toward, v, t, Math.Max(t, node.Desk.Now), tau == 0 ? 1e-9 : tau);
            node.Desk.orders.Add(tau);
        }
        public void Follow(float[] curve, double t, double seconds)
        {
            Say(Desk.Follow, Desk.Follow, curve[curve.Length - 1], t, Math.Max(t, node.Desk.Now) + seconds, 0);
            var o = node.Desk.orders;
            o.Add(seconds);
            o.Add(curve.Length);
            foreach (var v in curve) o.Add(v);
        }
        public void Cancel(double t) => node.Desk.Say(Desk.Cancel, node.Id, which, t);
    }

    public class Node
    {
        public readonly int Id;
        internal readonly Desk Desk;
        internal Node(Desk desk, int kind)
        {
            Desk = desk;
            Id = kind < 2 ? kind : desk.numbers.Parts++;
            desk.Say(GameSound.Desk.Make, Id, kind);
        }
        readonly bool theirs;
        internal Node(Desk desk, int id, bool theirs) => (Desk, Id, this.theirs) = (desk, id, theirs);
        // Nobody holds it any more: the mixer lets it go once nothing can come out of it.
        ~Node() { if (Id > 1 && !theirs) Desk?.gone.Enqueue(Id); }

        /// Gives back what it was joined to, so a chain reads from left to right.
        public T To<T>(T to) where T : Node { Desk.Say(GameSound.Desk.Join, Id, to.Id); return to; }
        public void To(Knob to) => Desk.Say(GameSound.Desk.Bend, Id, to.Node.Id, to.Which);
        /// Takes all its cables out.
        public void Out() { Desk.orders.Add(GameSound.Desk.Part); Desk.orders.Add(Id); }
        public void Out(Node from) => Desk.Say(GameSound.Desk.Leave, Id, from.Id);
    }

    public sealed class Gain : Node
    {
        public readonly Knob Level;
        internal Gain(Desk d) : base(d, 2) => Level = new Knob(this, 0, 1);
    }

    public sealed class Listener : Node
    {
        public readonly Knob X, Y, Z, FwdX, FwdY, FwdZ, UpX, UpY, UpZ;
        internal Listener(Desk d) : base(d, 1)
        {
            (X, Y, Z) = (new Knob(this, 0, 0), new Knob(this, 1, 0), new Knob(this, 2, 0));
            (FwdX, FwdY, FwdZ) = (new Knob(this, 3, 0), new Knob(this, 4, 0), new Knob(this, 5, -1));
            (UpX, UpY, UpZ) = (new Knob(this, 6, 0), new Knob(this, 7, 1), new Knob(this, 8, 0));
        }
    }

    public abstract class Started : Node
    {
        /// Called when it has come to its end.
        public Action Over;
        bool on;
        internal Started(Desk d, int kind) : base(d, kind) { }
        protected void Begin(double when, double from, double seconds)
        {
            if (on) throw new InvalidOperationException("This sound was started before.");
            on = true;
            Desk.going[Id] = this;
            Desk.Say(GameSound.Desk.Start, Id, when, from);
            Desk.orders.Add(seconds);
        }
        public void Start(double when = 0) => Begin(when, 0, -1);
        public void Stop(double when = 0)
        {
            if (!on) throw new InvalidOperationException("This sound was never started.");
            Desk.Say(GameSound.Desk.Stop, Id, when);
        }
    }

    public sealed class Source : Started
    {
        public readonly Knob Speed, Detune;
        Clip clip;
        bool loop;
        double from, to;
        internal Source(Desk d) : base(d, 3) => (Speed, Detune) = (new Knob(this, 0, 1), new Knob(this, 1, 0));
        void Again() { Desk.Say(GameSound.Desk.Loop, Id, loop ? 1 : 0, from); Desk.orders.Add(to); }
        public Clip Clip { get => clip; set { clip = value; if (value != null) Desk.Say(GameSound.Desk.Sound, Id, value.Hand()); } }
        public bool Loop { get => loop; set { loop = value; Again(); } }
        public double LoopStart { get => from; set { from = value; Again(); } }
        public double LoopEnd { get => to; set { to = value; Again(); } }
        public void Start(double when, double from, double seconds = -1) => Begin(when, from, seconds);
    }

    public enum Wave { Sine, Square, Saw, Triangle }
    public sealed class Tone : Started
    {
        public readonly Knob Pitch, Detune;
        internal Tone(Desk d) : base(d, 4) => (Pitch, Detune) = (new Knob(this, 0, 440), new Knob(this, 1, 0));
        public Wave Wave { set => Desk.Say(GameSound.Desk.Kind, Id, (int)value); }
    }

    public enum Pass { Low, High, Band }
    public sealed class Filter : Node
    {
        public readonly Knob Pitch, Detune, Q, Level;
        internal Filter(Desk d) : base(d, 5) => (Pitch, Detune, Q, Level) = (new Knob(this, 0, 350), new Knob(this, 1, 0), new Knob(this, 2, 1), new Knob(this, 3, 0));
        public Pass Pass { set => Desk.Say(GameSound.Desk.Kind, Id, (int)value); }
    }

    /// Puts a sound somewhere around the ears.
    public sealed class Panner : Node
    {
        public readonly Knob X, Y, Z;
        internal Panner(Desk d) : base(d, 6) => (X, Y, Z) = (new Knob(this, 0, 0), new Knob(this, 1, 0), new Knob(this, 2, 0));
        void Put(int what, double v) => Desk.Say(GameSound.Desk.Place, Id, what, v);
        /// As two ears and a head hear it; else only from left to right.
        public bool Heads { set => Put(0, value ? 1 : 0); }
        public Fade Fade { set => Put(1, (int)value); }
        public double Near { set => Put(2, value); }
        public double Rolloff { set => Put(3, value); }
        public double Far { set => Put(4, value); }
    }
    /// How a sound gets quieter with distance.
    public enum Fade { Inverse, Linear, Exponential }

    public sealed class Shaper : Node
    {
        internal Shaper(Desk d) : base(d, 7) { }
        public float[] Curve
        {
            set
            {
                Desk.Say(GameSound.Desk.Curve, Id, value.Length);
                foreach (var v in value) Desk.orders.Add(v);
            }
        }
    }

    public sealed class Squeeze : Node
    {
        public readonly Knob Threshold, Knee, Ratio, Attack, Release;
        internal Squeeze(Desk d) : base(d, 8) =>
            (Threshold, Knee, Ratio, Attack, Release) = (new Knob(this, 0, -24), new Knob(this, 1, 30), new Knob(this, 2, 12), new Knob(this, 3, 0.003f), new Knob(this, 4, 0.25));
    }

    /// The echo of a space.
    public sealed class Room : Node
    {
        internal Room(Desk d) : base(d, 9) { }
        public Clip Clip { set => Desk.Say(GameSound.Desk.Sound, Id, value.Hand()); }
    }

    /// Samples: made here, or a recording the sound card has read.
    public sealed class Clip
    {
        public readonly int Id, Channels, Length;
        public readonly double Rate, Seconds;
        readonly Desk desk;
        readonly bool recorded;
        float[][] pcm;
        bool handed;

        internal Clip(Desk desk, int id, int channels, int length, double rate, bool recorded)
        {
            (this.desk, Id, Channels, Length, Rate, Seconds, this.recorded) = (desk, id, channels, length, rate, length / rate, recorded);
            if (recorded) return;
            pcm = new float[channels][];
            for (var c = 0; c < channels; c++) pcm[c] = new float[length];
        }
        ~Clip() => desk?.gone.Enqueue(-Id);

        /// Its samples. Those of a recording are only for looking at: they are the sound card's own.
        public float[] Pcm(int channel) => recorded ? desk.host.Pcm(Id, channel) ?? new float[Length] : pcm[channel];
        internal int Hand()
        {
            if (recorded || handed) return Id;
            handed = true;
            for (var c = 0; c < Channels; c++) desk.host.Made(Id, c, Channels, Rate, pcm[c]);
            return Id;
        }
    }
}
