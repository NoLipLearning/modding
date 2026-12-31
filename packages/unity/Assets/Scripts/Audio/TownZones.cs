using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.GameSound
{
    /// The background sounds of the patrol map: spots with a radius and a few loops made here (a hum, crickets, water, a far dog),
    /// one set for the day and one for the night. The four nearest the ears play, each fading with distance. They go through the
    /// same mix as everything else. Today's game: audio/soundZones.ts.
    public sealed class TownZones
    {
        /// One spot, as the level has it.
        public sealed class Zone { public V3 at; public double r; public string[] day, night; }
        const int Most = 4;
        /// How loud one is at its centre, before the sound volume.
        const double Level = 0.22;
        sealed class Live { public Zone Zone; public Gain Gain; public double QuietFor; public readonly List<Loop> Loops = new List<Loop>(); public void Stop() { foreach (var l in Loops) l.Stop(); Gain.Out(); } }

        readonly Engine all;
        readonly IReadOnlyList<Zone> zones;
        readonly List<Live> live = new List<Live>();
        Clip noise;
        bool? lastDay;
        public TownZones(Engine all, IReadOnlyList<Zone> zones) => (this.all, this.zones) = (all, zones ?? new Zone[0]);
        public int Playing => live.Count;

        public void Update(double dt, bool day)
        {
            var d = all.Sfx.Desk;
            if (all.Sfx.Graph == null) return;
            Update(dt, day, d, all.Sfx.W.Bus, new V3(d.Ears.X.Value, 0, d.Ears.Z.Value), all.Sfx.Scene == Scene.World);
        }
        /// The same on a desk of its own, for as long as the other sounds are still today's: `bus` is theirs, and so is where the
        /// ears are. `world`: the game is on the screen, not a menu.
        public void Update(double dt, bool day, Desk d, Node bus, V3 ear, bool world)
        {
            if (zones.Count == 0) return;
            if (day != lastDay)
            {
                // The set changes at dusk and dawn: start again with the right loops.
                Stop();
                lastDay = day;
            }
            // Only out in the world: never under the menu or a quiet screen.
            var near = (world ? zones : new Zone[0]).Select(z => (z, far: V3.FarFlat(z.at, ear))).Where(x => x.far < x.z.r).OrderBy(x => x.far).Take(Most).ToList();
            foreach (var (z, far) in near)
            {
                var v = live.Find(l => l.Zone == z);
                if (v == null)
                {
                    v = new Live { Zone = z, Gain = d.Gain(0) };
                    v.Gain.To(bus);
                    foreach (var kind in day ? z.day : z.night) v.Loops.Add(new Loop(this, d, kind, v.Gain));
                    live.Add(v);
                }
                var k = 1 - far / z.r;
                v.Gain.Level.Toward(Level * k * k, d.Now, 0.4);
                v.QuietFor = 0;
            }
            foreach (var v in live.ToList())
            {
                if (near.Any(x => x.z == v.Zone)) continue;
                v.Gain.Level.Toward(0, d.Now, 0.4);
                v.QuietFor += dt;
                if (v.QuietFor <= 3) continue;
                v.Stop();
                live.Remove(v);
            }
        }
        /// Another map, or none.
        public void Stop()
        {
            foreach (var v in live) v.Stop();
            live.Clear();
        }

        /// Noise with its top taken off, so the loops made of it sound soft.
        Clip Noise(Desk d)
        {
            if (noise != null) return noise;
            noise = d.Clip(1, (int)(d.Rate * 2), d.Rate);
            var pcm = noise.Pcm(0);
            double last = 0;
            var seed = 12345L;
            for (var i = 0; i < pcm.Length; i++)
            {
                // Worked out in doubles, as the browser's numbers are, so it is the same noise.
                seed = (long)((double)seed * 1103515245 + 12345) & 0x7fffffff;
                last = last * 0.92 + (seed / (double)0x7fffffff * 2 - 1) * 0.08;
                pcm[i] = (float)(last * 3);
            }
            return noise;
        }

        /// One loop of a spot, going into `to`.
        sealed class Loop
        {
            readonly TownZones on;
            readonly Desk d;
            readonly Node to;
            readonly List<Started> sounds = new List<Started>();
            int alarm;
            bool over;
            double Random() => on.all.Random();

            /// A steady tone.
            void Hum(Wave wave, double pitch, double loud)
            {
                var (o, g) = Tone(wave, pitch, loud);
                g.To(to);
                o.Start();
            }
            /// Sways a knob slowly up and down.
            void Sway(double pitch, double depth, Knob knob)
            {
                var (o, g) = Tone(Wave.Sine, pitch, depth);
                g.To(knob);
                o.Start();
            }
            (Tone, Gain) Tone(Wave wave, double pitch, double loud)
            {
                var o = d.Tone();
                o.Wave = wave;
                o.Pitch.Value = pitch;
                var g = d.Gain(loud);
                o.To(g);
                sounds.Add(o);
                return (o, g);
            }
            (Filter f, Gain g) Hiss(Pass pass, double pitch, double q, double loud)
            {
                var s = d.Source();
                s.Clip = on.Noise(d);
                s.Loop = true;
                s.Speed.Value = 0.9 + Random() * 0.2;
                var f = Sfx.Band(d, pass, pitch);
                f.Q.Value = q;
                var g = d.Gain(loud);
                s.To(f).To(g).To(to);
                s.Start(0, Random() * 2);
                sounds.Add(s);
                return (f, g);
            }
            /// A short tone, falling or rising to `f1`.
            void Blip(Wave wave, double f0, double f1, double dur, double loud, double at = 0)
            {
                var t = d.Now + at;
                var o = d.Tone();
                o.Wave = wave;
                o.Pitch.Set(f0, t);
                o.Pitch.Steep(Math.Max(20, f1), t + dur);
                var g = d.Gain();
                g.Level.Set(0.0001, t);
                g.Level.Steep(loud, t + 0.01);
                g.Level.Steep(0.0001, t + dur);
                o.To(g).To(to);
                o.Start(t);
                o.Stop(t + dur + 0.05);
            }
            /// Does `f` every `min` to `max` seconds.
            void Every(double min, double max, Action f)
            {
                void Go()
                {
                    if (over) return;
                    f();
                    alarm = on.all.After((min + Random() * (max - min)) * 1000, Go);
                }
                alarm = on.all.After(Random() * max * 1000, Go);
            }

            public Loop(TownZones on, Desk d, string kind, Node to)
            {
                (this.on, this.d, this.to) = (on, d, to);
                switch (kind)
                {
                    // The mains: a transformer, a canopy, a fridge.
                    case "hum": Hum(Wave.Sine, 60, 0.25); Hum(Wave.Sine, 120, 0.12); break;
                    // A neon sign or a yard lamp.
                    case "buzz": Hiss(Pass.Band, 240, 8, 0.25); Hum(Wave.Saw, 120, 0.02); break;
                    case "crickets":
                    {
                        var g = Hiss(Pass.Band, 4600, 14, 0).g;
                        Every(0.4, 1.2, () =>
                        {
                            var t = d.Now;
                            g.Level.Cancel(t);
                            g.Level.Set(0.9, t);
                            g.Level.Toward(0, t + 0.25, 0.05);
                        });
                        break;
                    }
                    case "frog": Every(3, 9, () => { Blip(Wave.Square, 140, 90, 0.12, 0.2); Blip(Wave.Square, 130, 85, 0.12, 0.18, 0.18); }); break;
                    case "water":
                    {
                        var (f, g) = Hiss(Pass.Low, 420, 0.7, 0.6);
                        Sway(0.18, 160, f.Pitch);
                        Sway(0.11, 0.25, g.Level);
                        break;
                    }
                    case "buoy": Every(5, 11, () => { Blip(Wave.Sine, 620, 620 * 0.995, 3.5, 0.22); Blip(Wave.Sine, 1480, 1480 * 0.995, 3.5, 0.08); }); break;
                    // Music through a wall.
                    case "bass": Every(0.48, 0.52, () => Blip(Wave.Sine, 70, 45, 0.22, 0.5)); Hiss(Pass.Low, 180, 0.7, 0.15); break;
                    case "cheer":
                        Every(25, 60, () =>
                        {
                            var g = Hiss(Pass.Band, 900, 0.8, 0).g;
                            var t = d.Now;
                            g.Level.Set(0, t);
                            g.Level.Linear(0.5, t + 0.3);
                            g.Level.Linear(0, t + 2.2);
                        });
                        break;
                    case "wind": Sway(0.07, 300, Hiss(Pass.Band, 500, 0.9, 0.5).f.Pitch); break;
                    case "dog":
                        Every(6, 20, () =>
                        {
                            var n = 1 + Math.Floor(Random() * 3);
                            for (var i = 0; i < n; i++) Blip(Wave.Saw, 520, 260, 0.14, 0.18, i * 0.3);
                        });
                        break;
                    case "tv":
                    {
                        var f = Hiss(Pass.Band, 1200, 1.5, 0.25).f;
                        Every(0.3, 0.9, () => f.Pitch.Toward(700 + Random() * 1500, d.Now, 0.05));
                        break;
                    }
                    // Dispatch chatter behind glass.
                    case "radio":
                        Every(4, 10, () =>
                        {
                            var g = Hiss(Pass.Band, 1800, 2, 0).g;
                            var t = d.Now;
                            g.Level.Set(0.5, t);
                            g.Level.Set(0, t + 0.6 + Random());
                        });
                        break;
                    case "phone": Every(12, 30, () => { for (var i = 0; i < 4; i++) Blip(Wave.Square, 880, 880, 0.08, 0.06, i * 0.12); }); break;
                    case "birds":
                        Every(0.8, 3, () =>
                        {
                            var f = 2500 + Random() * 1800;
                            Blip(Wave.Sine, f, f * 1.4, 0.09, 0.08);
                            Blip(Wave.Sine, f * 1.2, f * 0.9, 0.08, 0.06, 0.12);
                        });
                        break;
                    case "gulls": Every(4, 12, () => { Blip(Wave.Triangle, 1300, 700, 0.35, 0.1); Blip(Wave.Triangle, 1250, 650, 0.3, 0.08, 0.45); }); break;
                    // A rail crossing's bell.
                    case "ding": Every(0.48, 0.52, () => Blip(Wave.Triangle, 1650, 1640, 0.3, 0.12)); break;
                    case "engine": Hiss(Pass.Low, 120, 1, 0.35); Hum(Wave.Saw, 38, 0.02); break;
                    case "kids": Every(5, 14, () => { var f = 600 + Random() * 400; Blip(Wave.Triangle, f, f * 1.6, 0.25, 0.05); }); break;
                }
            }
            public void Stop()
            {
                over = true;
                on.all.Never(alarm);
                foreach (var s in sounds) s.Stop();
            }
        }
    }
}
