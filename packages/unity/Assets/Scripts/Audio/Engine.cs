using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.GameSound
{
    /// A place in the game's own metres (right-handed, as the rules have it).
    public struct V3
    {
        public double x, y, z;
        public V3(double x, double y, double z) => (this.x, this.y, this.z) = (x, y, z);
        public static double Far(V3 a, V3 b) => Hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        public static double FarFlat(V3 a, V3 b) => Hypot(a.x - b.x, a.z - b.z);
        public static double Hypot(double a, double b, double c = 0) => Math.Sqrt(a * a + b * b + c * c);
        /// The nearest whole number, halves up.
        public static double Round(double v) => Math.Floor(v + 0.5);
    }

    /// Where a speaker stands: somebody who walks while they talk is heard from where they have got to.
    public sealed class Speaker
    {
        public V3 At;
        public static implicit operator Speaker(V3? at) => at is { } p ? new Speaker { At = p } : null;
        public static implicit operator Speaker(V3 at) => new Speaker { At = at };
    }

    /// All the game's own sounds: what plays when, where and how loud. Today's game: client/src/audio. It holds no Unity and
    /// no rules; both tell it what happened. Once a picture: `Begin`, then whatever happened, then `End`.
    public sealed class Engine
    {
        public readonly ISoundHost Host;
        public readonly Desk.Numbers Numbers;
        public readonly Func<double> Random;
        /// Milliseconds on the picture's own clock.
        public double Ms { get; private set; }
        public double Wall => Ms / 1000;

        public readonly Ledger Ledger;
        public readonly Acoustics Acoustics;
        public readonly Samples Samples;
        public readonly VoiceCast Cast;
        public readonly VoiceTone Tone;
        public readonly Sfx Sfx;
        public readonly Mouths Mouths;
        public readonly Lips Lips;
        public readonly VoiceClips Clips;
        public readonly Speech Speech;
        public readonly ToolSounds Tools;
        public readonly Moments Moments;
        /// Something went wrong in one sound: told, and the others go on.
        public Action<Exception> Wrong = e => { };

        public Engine(ISoundHost host, Func<double> random, Desk.Numbers numbers = null)
        {
            (Host, Random, Numbers) = (host, random, numbers ?? new Desk.Numbers());
            Ledger = new Ledger(this);
            Acoustics = new Acoustics(this);
            Samples = new Samples(this);
            Cast = new VoiceCast();
            Tone = new VoiceTone(Cast);
            Sfx = new Sfx(this);
            Lips = new Lips(this);
            Mouths = new Mouths(Lips);
            Clips = new VoiceClips(this);
            Speech = new Speech(this);
            Tools = new ToolSounds(this);
            Moments = new Moments(this);
        }

        // ---- Recordings on their way ----
        readonly Dictionary<int, Action<Clip>> reading = new Dictionary<int, Action<Clip>>();
        internal void Load(string path, Action<Clip> done)
        {
            var id = Numbers.Sounds++;
            reading[id] = done;
            Host.Load(id, path);
        }
        public int Reading => reading.Count;
        /// A recording is in; no samples: there is no such recording. False: this engine never asked for it.
        public bool Arrived(int id, int length, int channels)
        {
            if (!reading.TryGetValue(id, out var done)) return false;
            reading.Remove(id);
            Safely(() => done(length > 0 ? new Clip(Sfx.W.Desk, id, channels, length, Host.Rate, true) : null));
            return true;
        }

        // ---- Things to do later. The picture's clock moves them, so a paused or slowly filmed game stays in step. ----
        sealed class Alarm { public double at; public Action f; }
        readonly SortedDictionary<int, Alarm> alarms = new SortedDictionary<int, Alarm>();
        readonly Queue<Action> next = new Queue<Action>();
        int alarmIds;
        internal int After(double ms, Action f) { alarms[++alarmIds] = new Alarm { at = Ms + Math.Max(0, ms), f = f }; return alarmIds; }
        internal void Never(int id) => alarms.Remove(id);
        /// As soon as whoever is busy now is done.
        internal void Soon(Action f) => next.Enqueue(f);
        void Safely(Action f) { try { f(); } catch (Exception e) { Wrong(e); } }
        /// After a picture.
        public void Settle() { Lips.Hear(); while (next.Count > 0) Safely(next.Dequeue()); }

        /// A new picture, `ms` on its clock: what was to happen by now happens. What that leads to waits for `Settle`, which comes
        /// once the picture's own sounds are asked for.
        public void Tick(double ms)
        {
            Ms = ms;
            foreach (var a in alarms.Where(a => a.Value.at <= ms).OrderBy(a => a.Value.at).ToList())
                if (alarms.Remove(a.Key)) Safely(a.Value.f); // else called off by one before it
        }
    }
}
