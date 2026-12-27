using System;
using System.Collections.Generic;

namespace PaidLeave.Made
{
    /// <summary>
    /// The town's background: spots on the map with a few made-up loops each (a hum, crickets, water, a far dog...), one
    /// set for day and one for night. Today's game: audio/soundZones.ts, with the same numbers and the same rules. No
    /// Unity in here. The spots are `sounds` in the level file.
    ///
    ///   var town = new TownSounds(zones);
    ///   town.Update(dt, x, z, isDay, inWorld);     // every frame, where the listener is
    ///   town.Fill(data, channels);                 // in OnAudioFilterRead: writes over `data`
    ///
    /// It is the same in both ears (the browser does not place it either), and today's game turns it with the volume of the
    /// sound effects. Give the spots and the listener both in the game's own metres or both mirrored: only the distance
    /// counts. `Fill` may run on the sound thread while `Update` runs on the main one.
    /// `tools/unity/made/town.mjs` plays it next to the browser's.
    /// </summary>
    public sealed class TownSounds
    {
        /// At most this many spots sound at once, nearest first.
        public const int MaxZones = 4;
        /// How loud a spot is at its centre.
        public const double ZoneLevel = 0.22;

        public sealed class Zone
        {
            public double x, z, r;
            public string[] day, night;
        }

        sealed class Live
        {
            public Zone zone;
            public TownLoop[] loops;
            public double gain, target, quietFor;
        }

        readonly IReadOnlyList<Zone> zones;
        readonly Func<double> dice;
        readonly int rate;
        readonly double glide;
        readonly List<Live> live = new List<Live>();
        readonly object door = new object();
        double[] sum = new double[1024], one = new double[1024];
        bool? lastDay;

        /// `dice` gives numbers from 0 to 1; left out, every shift sounds different.
        public TownSounds(IReadOnlyList<Zone> zones, Func<double> dice = null, int rate = 48000)
        {
            this.zones = zones;
            this.rate = rate;
            this.dice = dice ?? new Random().NextDouble;
            glide = 1 - Math.Exp(-1 / (0.4 * rate));
            TownLoop.Noise(rate); // now, not at the first step into a spot
        }

        /// How many spots sound now, the ones fading away included.
        public int Playing { get { lock (door) return live.Count; } }

        /// `inWorld`: out in a call or on patrol. Never under the menu or a quiet screen.
        public void Update(double dt, double x, double z, bool day, bool inWorld)
        {
            lock (door)
            {
                if (day != lastDay)
                {
                    // The set changes at dusk and dawn: start again with the right loops.
                    live.Clear();
                    lastDay = day;
                }
                foreach (var l in live) l.target = -1;
                double past = -1;
                var pastAt = -1;
                for (var n = 0; inWorld && n < MaxZones; n++)
                {
                    // The next nearest one; of two just as near, the first in the list.
                    var best = -1;
                    double bestD = 0;
                    for (var i = 0; i < zones.Count; i++)
                    {
                        var d = Far(zones[i], x, z);
                        if (d >= zones[i].r || d < past || (d == past && i <= pastAt)) continue;
                        if (best >= 0 && d >= bestD) continue;
                        best = i;
                        bestD = d;
                    }
                    if (best < 0) break;
                    past = bestD;
                    pastAt = best;
                    var k = 1 - bestD / zones[best].r;
                    var l = live.Find(v => v.zone == zones[best]) ?? Start(zones[best], day);
                    l.target = ZoneLevel * k * k;
                    l.quietFor = 0;
                }
                for (var i = live.Count - 1; i >= 0; i--)
                {
                    if (live[i].target >= 0) continue;
                    live[i].target = 0;
                    live[i].quietFor += dt;
                    if (live[i].quietFor > 3) live.RemoveAt(i);
                }
            }
        }

        static double Far(Zone zone, double x, double z) => Math.Sqrt((zone.x - x) * (zone.x - x) + (zone.z - z) * (zone.z - z));

        Live Start(Zone zone, bool day)
        {
            var kinds = day ? zone.day : zone.night;
            var l = new Live { zone = zone, loops = new TownLoop[kinds.Length] };
            for (var i = 0; i < kinds.Length; i++) l.loops[i] = new TownLoop(kinds[i], dice, rate);
            live.Add(l);
            return l;
        }

        /// The next piece of sound, the same in every channel.
        public void Fill(float[] data, int channels = 1)
        {
            var n = data.Length / channels;
            lock (door)
            {
                if (sum.Length < n) { sum = new double[n]; one = new double[n]; }
                Array.Clear(sum, 0, n);
                foreach (var l in live)
                {
                    Array.Clear(one, 0, n);
                    foreach (var loop in l.loops) loop.Add(one, n);
                    for (var i = 0; i < n; i++)
                    {
                        sum[i] += one[i] * l.gain;
                        l.gain += (l.target - l.gain) * glide;
                    }
                }
                for (var i = 0; i < n; i++)
                    for (var c = 0; c < channels; c++) data[i * channels + c] = (float)sum[i];
            }
        }
    }

    /// <summary>One loop that never ends and never repeats: <see cref="Add"/> gives the next piece of it each time.</summary>
    public sealed class TownLoop
    {
        public static readonly string[] Kinds =
        {
            "hum", "buzz", "crickets", "frog", "water", "buoy", "bass", "cheer", "wind", "dog", "tv", "radio", "phone",
            "birds", "gulls", "ding", "engine", "kids",
        };

        /// Things start on a multiple of this many samples, as in the browser.
        const int Step = 128;

        struct Blip
        {
            public Wave wave;
            public double f, f2, dur, g, phase;
            public long from;
        }
        struct Tone
        {
            public Wave wave;
            public double f, g, phase;
        }

        readonly Func<double> dice;
        readonly int rate;
        readonly double[] noise;
        readonly List<Tone> tones = new List<Tone>();
        readonly List<Blip> blips = new List<Blip>(16);
        long now;

        // The hiss: noise through a filter. Its pitch and loudness can sway, or follow what happens.
        MadeSounds.Filter filter;
        double read, speed, hissHz, hissGain;
        double swayHz, swayHzBy, swayGain, swayGainBy;
        Func<double, double> envelope; // seconds since it last happened, to loudness
        double tvTo;
        long since = long.MinValue;

        // What happens now and then.
        double min, max;
        Action happens;
        long next = long.MaxValue;

        public TownLoop(string kind, Func<double> dice, int rate = 48000)
        {
            this.dice = dice;
            this.rate = rate;
            noise = Noise(rate);
            switch (kind)
            {
                case "hum": // mains hum: a transformer, a canopy, a fridge
                    Osc(Wave.Sine, 60, 0.25);
                    Osc(Wave.Sine, 120, 0.12);
                    break;
                case "buzz": // a neon sign or a yard lamp
                    Hiss(Pass.Band, 240, 8, 0.25);
                    Osc(Wave.Sawtooth, 120, 0.02);
                    break;
                case "crickets":
                    Hiss(Pass.Band, 4600, 14, 0);
                    envelope = t => t < 0.25 ? 0.9 : 0.9 * Math.Exp(-(t - 0.25) / 0.05);
                    Every(0.4, 1.2, () => since = now);
                    break;
                case "frog":
                    Every(3, 9, () =>
                    {
                        Tick(Wave.Square, 140, 90, 0.12, 0.2);
                        Tick(Wave.Square, 130, 85, 0.12, 0.18, 0.18);
                    });
                    break;
                case "water":
                    Hiss(Pass.Low, 420, 0.7, 0.6);
                    (swayHz, swayHzBy, swayGain, swayGainBy) = (0.18, 160, 0.11, 0.25);
                    break;
                case "buoy":
                    Every(5, 11, () =>
                    {
                        Tick(Wave.Sine, 620, 620 * 0.995, 3.5, 0.22);
                        Tick(Wave.Sine, 1480, 1480 * 0.995, 3.5, 0.08);
                    });
                    break;
                case "bass": // music through a wall
                    Every(0.48, 0.52, () => Tick(Wave.Sine, 70, 45, 0.22, 0.5));
                    Hiss(Pass.Low, 180, 0.7, 0.15);
                    break;
                case "cheer":
                    envelope = t => t < 0.3 ? 0.5 * t / 0.3 : t < 2.2 ? 0.5 * (2.2 - t) / 1.9 : 0;
                    Every(25, 60, () => { Hiss(Pass.Band, 900, 0.8, 0); since = now; });
                    break;
                case "wind":
                    Hiss(Pass.Band, 500, 0.9, 0.5);
                    (swayHz, swayHzBy) = (0.07, 300);
                    break;
                case "dog":
                    Every(6, 20, () =>
                    {
                        var n = 1 + (int)(dice() * 3);
                        for (var i = 0; i < n; i++) Tick(Wave.Sawtooth, 520, 260, 0.14, 0.18, i * 0.3);
                    });
                    break;
                case "tv":
                    Hiss(Pass.Band, 1200, 1.5, 0.25);
                    tvTo = 1200;
                    Every(0.3, 0.9, () => tvTo = 700 + dice() * 1500);
                    break;
                case "radio": // dispatch chatter behind glass
                    double talks = 0;
                    envelope = t => t < talks ? 0.5 : 0;
                    Every(4, 10, () => { Hiss(Pass.Band, 1800, 2, 0); since = now; talks = 0.6 + dice(); });
                    break;
                case "phone":
                    Every(12, 30, () => { for (var i = 0; i < 4; i++) Tick(Wave.Square, 880, 880, 0.08, 0.06, i * 0.12); });
                    break;
                case "birds":
                    Every(0.8, 3, () =>
                    {
                        var f = 2500 + dice() * 1800;
                        Tick(Wave.Sine, f, f * 1.4, 0.09, 0.08);
                        Tick(Wave.Sine, f * 1.2, f * 0.9, 0.08, 0.06, 0.12);
                    });
                    break;
                case "gulls":
                    Every(4, 12, () =>
                    {
                        Tick(Wave.Triangle, 1300, 700, 0.35, 0.1);
                        Tick(Wave.Triangle, 1250, 650, 0.3, 0.08, 0.45);
                    });
                    break;
                case "ding": // a rail crossing bell
                    Every(0.48, 0.52, () => Tick(Wave.Triangle, 1650, 1640, 0.3, 0.12));
                    break;
                case "engine":
                    Hiss(Pass.Low, 120, 1, 0.35);
                    Osc(Wave.Sawtooth, 38, 0.02);
                    break;
                case "kids":
                    Every(5, 14, () =>
                    {
                        var f = 600 + dice() * 400;
                        Tick(Wave.Triangle, f, f * 1.6, 0.25, 0.05);
                    });
                    break;
                // A kind nobody knows is silent, as in today's game.
            }
        }

        // ---- the pieces, in the order of today's arguments ----

        void Osc(Wave wave, double f, double g) => tones.Add(new Tone { wave = wave, f = f, g = g });

        void Hiss(Pass pass, double f, double q, double g)
        {
            speed = 0.9 + dice() * 0.2;
            read = dice() * 2 * rate;
            filter = new MadeSounds.Filter(pass, q, rate);
            hissHz = f;
            hissGain = g;
        }

        /// A short tone now: `f` Hz going to `f2`, `dur` seconds, at `g`.
        void Tick(Wave wave, double f, double f2, double dur, double g, double at = 0) =>
            blips.Add(new Blip { wave = wave, f = f, f2 = Math.Max(20, f2), dur = dur, g = g, from = now + (long)Math.Ceiling(at * rate) });

        void Every(double min, double max, Action happens)
        {
            this.min = min;
            this.max = max;
            this.happens = happens;
            next = After(dice() * max);
        }

        long After(double seconds) => (now + (long)(seconds * rate) + Step - 1) / Step * Step;

        /// Adds the next `n` samples to `o`.
        public void Add(double[] o, int n)
        {
            for (var at = 0; at < n;)
            {
                while (now >= next)
                {
                    happens();
                    next = Math.Max(now + 1, After(min + dice() * (max - min)));
                }
                var some = (int)Math.Min(n - at, next - now);
                Some(o, at, some);
                at += some;
                now += some;
            }
        }

        void Some(double[] o, int at, int n)
        {
            for (var k = 0; k < tones.Count; k++)
            {
                var t = tones[k];
                var step = t.f / rate;
                for (var i = 0; i < n; i++)
                {
                    o[at + i] += MadeSounds.Turn(t.wave, t.phase, step) * t.g;
                    t.phase = (t.phase + step) % 1;
                }
                tones[k] = t;
            }
            for (var k = blips.Count - 1; k >= 0; k--)
            {
                var b = blips[k];
                var length = (long)((b.dur + 0.05) * rate);
                for (var i = (int)Math.Max(0, Math.Min(n, b.from - now)); i < n && now + i < b.from + length; i++)
                {
                    var t = (now + i - b.from) / (double)rate;
                    var x = Math.Min(1, t / b.dur);
                    // Up from nearly nothing in a hundredth of a second, then back down to it.
                    var g = t < 0.01 ? 0.0001 * Math.Pow(b.g / 0.0001, t / 0.01)
                        : t < b.dur ? b.g * Math.Pow(0.0001 / b.g, (t - 0.01) / (b.dur - 0.01)) : 0.0001;
                    var step = b.f * Math.Pow(b.f2 / b.f, x) / rate;
                    o[at + i] += MadeSounds.Turn(b.wave, b.phase, step) * g;
                    b.phase = (b.phase + step) % 1;
                }
                if (now + n >= b.from + length) blips.RemoveAt(k);
                else blips[k] = b;
            }
            if (filter == null) return;
            for (var i = 0; i < n; i++)
            {
                var t = (now + i) / (double)rate;
                if ((now + i) % 8 == 0 || i == 0)
                {
                    if (tvTo > 0 && (now + i) % 8 == 0) hissHz += (tvTo - hissHz) * (1 - Math.Exp(-8 / (0.05 * rate)));
                    filter.At(hissHz + (swayHzBy > 0 ? swayHzBy * Math.Sin(2 * Math.PI * swayHz * t) : 0));
                }
                var g = envelope != null ? (since < 0 ? 0 : envelope((now + i - since) / (double)rate))
                    : hissGain + (swayGainBy > 0 ? swayGainBy * Math.Sin(2 * Math.PI * swayGain * t) : 0);
                var a = (int)read;
                var b = a + 1 < noise.Length ? a + 1 : 0;
                o[at + i] += filter.Next(noise[a] + (noise[b] - noise[a]) * (read - a)) * g;
                read += speed;
                if (read >= noise.Length) read -= noise.Length;
            }
        }

        static double[] made;
        static int madeAt;

        /// Two seconds of soft noise, the same every time: to the number what today's game makes, rounding included.
        internal static double[] Noise(int rate)
        {
            if (made != null && madeAt == rate) return made;
            var o = new double[rate * 2];
            double last = 0;
            long seed = 12345;
            for (var i = 0; i < o.Length; i++)
            {
                // Two steps, so that no compiler joins them into one with another rounding.
                double big = seed * 1103515245.0;
                big = big + 12345;
                seed = (long)big & 0x7fffffff;
                var white = seed / (double)0x7fffffff * 2 - 1;
                last = last * 0.92 + white * 0.08;
                o[i] = last * 3;
            }
            madeAt = rate;
            return made = o;
        }
    }
}
