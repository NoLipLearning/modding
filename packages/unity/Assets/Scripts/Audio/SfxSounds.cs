using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.GameSound
{
    public sealed partial class Sfx
    {
        // ---- What the made-up sounds are put together from ----
        /// What placing a voice in the world costs it.
        internal const double PlacedMakeUp = 1.6;
        /// The same for shots, screams and the taser: they are not talk.
        const double PlacedNoise = 2.2;
        /// Sounds people make without raising their voice, where the recording is louder than talk.
        static readonly Dictionary<string, double> Calm = new Dictionary<string, double> { ["winded_gasp"] = 0.52, ["fear_gasp"] = 0.72, ["w_gasp"] = 0.8, ["cuffed_sigh"] = 0.71, ["dying_groan"] = 0.67 };
        /// Footsteps on each ground: length, pitch from and to, loudness, filter, how sharp, and extra crunches.
        static readonly Dictionary<string, (double, double, double, double, Pass, double, int)> Steps = new Dictionary<string, (double, double, double, double, Pass, double, int)>
        {
            ["grass"] = (0.09, 700, 160, 0.09, Pass.Low, 0.7, 0),
            ["road"] = (0.06, 2200, 500, 0.12, Pass.Low, 0.9, 0),
            ["concrete"] = (0.05, 2600, 600, 0.13, Pass.Low, 1, 0),
            ["gravel"] = (0.05, 3200, 1400, 0.1, Pass.Band, 1.4, 3),
            ["wood"] = (0.08, 500, 180, 0.16, Pass.Band, 3, 0),
            ["carpet"] = (0.1, 380, 120, 0.06, Pass.Low, 0.6, 0),
            ["tile"] = (0.04, 3400, 900, 0.13, Pass.Band, 2.2, 0),
        };

        bool Rec(string name, Node to, double loud = 1, double delay = 0, double speed = 1, long? pick = null) => all.Samples.Play(name, to, loud, delay, speed, pick);

        /// Where a sound goes: placed in the world when `at` is given, else straight into the bus. `near`: as loud as it gets up to this far (m).
        internal Node Out(V3? at, Node bus = null, double near = 2)
        {
            bus ??= W.Bus;
            if (W.Desk == null || bus == null) return null;
            if (!(at is { } p)) return bus;
            var place = W.Desk.Panner();
            // A wall or closed door in the way: quieter and dull.
            var heard = all.Acoustics.At(Whole(p.x) + "," + Whole(p.z), p);
            Node first = place;
            if (heard.Cutoff != 0)
            {
                var lp = Band(W.Desk, Pass.Low, heard.Cutoff);
                lp.To(W.Desk.Gain(heard.Gain)).To(place);
                first = lp;
            }
            place.Heads = true;
            place.Fade = Fade.Inverse;
            place.Near = near;
            place.Rolloff = 1;
            place.X.Value = heard.At.x;
            place.Y.Value = heard.At.y;
            place.Z.Value = heard.At.z;
            place.To(bus);
            return first;
        }
        static string Whole(double v) => ((long)V3.Round(v)).ToString(System.Globalization.CultureInfo.InvariantCulture);

        /// A burst of noise, its filter going from `f0` to `f1` while it dies away.
        internal void Hit(Node to, double dur, double f0, double f1, double loud, Pass pass = Pass.Low, double q = 0.7, double delay = 0)
        {
            var d = W.Desk;
            if (d == null || to == null || W.Noise == null) return;
            var t = d.Now + delay;
            var s = d.Source();
            s.Clip = W.Noise;
            s.Speed.Value = 0.9 + Random() * 0.2;
            var f = d.Filter();
            f.Pass = pass;
            f.Q.Value = q;
            f.Pitch.Set(f0, t);
            f.Pitch.Steep(Math.Max(40, f1), t + dur);
            var g = d.Gain();
            g.Level.Set(loud, t);
            g.Level.Steep(0.0005, t + dur);
            s.To(f).To(g).To(to);
            s.Start(t, Random());
            s.Stop(t + dur + 0.05);
        }
        /// A tone that dies away, on its way to `f1` if that is given.
        internal void Beep(Node to, double pitch, double dur, double loud, Wave wave = Wave.Sine, double? f1 = null, double delay = 0)
        {
            var d = W.Desk;
            if (d == null || to == null) return;
            var t = d.Now + delay;
            var o = d.Tone();
            o.Wave = wave;
            o.Pitch.Set(pitch, t);
            if (f1 != null) o.Pitch.Steep(f1.Value, t + dur);
            var g = d.Gain();
            g.Level.Set(loud, t);
            g.Level.Steep(0.0005, t + dur);
            o.To(g).To(to);
            o.Start(t);
            o.Stop(t + dur + 0.05);
        }
        /// How long one swell of a steady noise lasts: twice the time between them.
        internal const double SwellSeconds = 0.5;
        /// Up and down like half a sine wave, so two of them half a swell apart always add up to the same loudness.
        static readonly float[] SwellShape = Enumerable.Range(0, 33).Select(i => (float)Math.Sin(Math.PI * i / 32)).ToArray();
        /// One swell of noise. Started every half of `SwellSeconds` they run together into one steady sound.
        internal void Swell(Node to, double pitch, Pass pass, double q, double loud)
        {
            var d = W.Desk;
            if (d == null || to == null || W.Noise == null) return;
            var t = d.Now;
            var s = d.Source();
            s.Clip = W.Noise;
            s.Loop = true;
            var f = d.Filter();
            f.Pass = pass;
            f.Q.Value = q;
            f.Pitch.Value = pitch;
            var g = d.Gain(0);
            var shape = new float[SwellShape.Length];
            for (var i = 0; i < shape.Length; i++) shape[i] = (float)(SwellShape[i] * loud);
            g.Level.Follow(shape, t, SwellSeconds);
            s.To(f).To(g).To(to);
            s.Start(t, Random() * 1.9);
            s.Stop(t + SwellSeconds);
        }
        /// Glass coming down after a crack: `n` pieces, each a little softer, `gap` seconds apart.
        void GlassFalls(Node d, int n, double loud, double from, double gap)
        {
            for (var i = 0; i < n; i++) Hit(d, 0.09, 6200 - i * 250, 3600, loud - i * 0.03, Pass.High, 2, from + i * gap + Random() * 0.05);
        }
        /// Steel on a hard floor.
        void Rattle(V3? at)
        {
            var d = Out(at);
            for (var i = 0; i < 5; i++) Hit(d, 0.05, 4200, 2200, 0.3 - i * 0.04, Pass.Band, 5, i * 0.06);
        }
        /// Four soft voices a hair out of tune with each other, through a filter that opens and closes slowly.
        Gain StartHum()
        {
            var d = W.Desk;
            var gain = d.Gain(0);
            var low = Band(d, Pass.Low, 620);
            low.To(gain);
            if (W.Bus != null) gain.To(W.Bus);
            void Sway(double rate, double depth, Knob on)
            {
                var o = d.Tone();
                var g = d.Gain();
                o.Pitch.Value = rate;
                g.Level.Value = depth;
                o.To(g).To(on);
                o.Start();
            }
            Sway(0.13, 320, low.Pitch);
            var i = 0;
            foreach (var f in new[] { 98, 98.7, 146.4, 233.6 })
            {
                var o = d.Tone();
                o.Wave = i < 2 ? Wave.Triangle : Wave.Sine;
                o.Pitch.Value = f;
                Sway(0.21 + i * 0.09, 14 + i * 9, o.Detune);
                o.To(low);
                o.Start();
                i++;
            }
            return gain;
        }

        /// A high whine that fades over a few seconds while the rest of the sound dips; longer and louder indoors.
        void EarRing(double strength)
        {
            if (W.Desk == null || W.Master == null || W.Duck == null || strength < 0.15) return;
            var t = Now;
            if (t < W.RingTill - 1) return; // one ring at a time
            var indoors = all.Acoustics.Space != Space.Outdoors;
            var dur = (indoors ? 3.6 : 1.8) * strength + 0.6;
            var loud = (indoors ? 0.05 : 0.025) * strength;
            W.RingTill = t + dur;
            Note("ring");
            Beep(W.Master, 3900, dur, loud, Wave.Sine, 3700, 0.04);
            Beep(W.Master, 5200, dur * 0.7, loud * 0.35, Wave.Sine, null, 0.04);
            foreach (var d in Two(W.Duck, W.Friends?.Duck))
            {
                d.Level.Cancel(t);
                d.Level.Toward(1 - 0.5 * strength, t, 0.03);
                d.Level.Toward(1, t + dur * 0.55, dur * 0.25);
            }
        }

        // ---- The sounds ----
        /// How loud a fire's roar is at its edge: well over the crickets, well under somebody talking.
        const double FireRoar = 0.5;
        /// A horn is heard out to this far (m); past it, nothing.
        const double HornRange = 70;
        /// Horns sounding now (when each ends), and when the last one started: so a jam is a honk or two.
        readonly List<double> hornEnds = new List<double>();
        double hornLast = -1;

        /// A car horn, placed at the car: two tones a third apart. `rage` is the long blare of a driver having a moment. Never more
        /// than three at once, or two within a fifth of a second.
        public void TrafficHorn(V3 at, bool rage = false)
        {
            if (W.Desk == null || W.Bus == null) return;
            var far = V3.Far(at, all.Acoustics.Ear);
            if (far > HornRange) return;
            var d = W.Desk;
            var now = Now;
            while (hornEnds.Count > 0 && hornEnds[0] <= now) hornEnds.RemoveAt(0);
            if (hornEnds.Count >= 3 || !rage && now - hornLast < 0.2) return;
            Note(rage ? "carRage" : "carHorn");
            var dur = rage ? 0.75 : 0.28 + Random() * 0.14;
            hornLast = now;
            hornEnds.Add(now + dur + 0.08);
            hornEnds.Sort();
            var to = Out(at);
            if (to == null) return;
            // Quieter with distance on top of the panner's own, so a far horn is a murmur, not a siren.
            var near = Math.Max(0, 1 - far / HornRange);
            var pitch = 0.94 + Random() * 0.12;
            var g = d.Gain();
            g.Level.Set(0, now);
            g.Level.Linear(0.16 * near * near + 0.01, now + 0.02);
            g.Level.Set(0.16 * near * near + 0.01, now + dur);
            g.Level.Linear(0.0005, now + dur + 0.07);
            var lp = Band(d, Pass.Low, 1900);
            g.To(lp).To(to);
            foreach (var f in new[] { 420, 525 })
            {
                var o = d.Tone();
                o.Wave = Wave.Saw;
                o.Pitch.Value = f * pitch;
                if (rage)
                {
                    // Leaning on it: the pitch wavers a little.
                    var sway = d.Tone();
                    var depth = d.Gain();
                    sway.Pitch.Value = 7;
                    depth.Level.Value = 9;
                    sway.To(depth).To(o.Pitch);
                    sway.Start(now);
                    sway.Stop(now + dur + 0.1);
                }
                o.To(g);
                o.Start(now);
                o.Stop(now + dur + 0.1);
            }
        }
        /// Hit confirm: a sharp crack and a low thump on top of the shot, so a landed hit feels different from a miss.
        public void HitConfirm()
        {
            Note("hitConfirm");
            if (W.Bus == null) return;
            Hit(W.Bus, 0.07, 6500, 1500, 0.35);
            Beep(W.Bus, 110, 0.2, 0.55, Wave.Sine, 45);
        }
        /// The end-of-shift card landing: a low thud, then a paper-stamp crack. UI sound, not placed in the world.
        public void CardSlam()
        {
            Note("cardSlam");
            if (W.Bus == null) return;
            Beep(W.Bus, 120, 0.28, 0.7, Wave.Sine, 40);
            Hit(W.Bus, 0.15, 900, 200, 0.4, Pass.Low, 0.7, 0.02);
        }
        public void CardStamp()
        {
            Note("cardStamp");
            if (W.Bus == null) return;
            Hit(W.Bus, 0.08, 6000, 300, 0.8, Pass.High, 0.7);
            Beep(W.Bus, 90, 0.3, 0.4, Wave.Square, 45);
        }
        /// Officer's own shot when `at` is missing; otherwise a shot placed in the world.
        public void Shot(V3? at = null)
        {
            Note("shot");
            EarRing(Acoustics.Ring(at is { } p ? V3.Far(p, all.Acoustics.Ear) : 0));
            var d = Out(at);
            // Twice the recording: it dips the world as it goes off, itself included, and came out softer than talk.
            if (Rec("shot", d, at != null ? 2 * PlacedNoise : 2)) { Rec("shotTail", W.Bus, 0.5, 0.04); return; }
            Hit(d, 0.32, 7000, 700, 1.6);
            Beep(d, 110, 0.18, 1.4, Wave.Sine, 38);
            Hit(W.Bus, 1.2, 900, 200, 0.12, Pass.Low, 0.7, 0.05); // the street's echo, not placed
        }
        /// The shotgun's extra weight on top of `shot`: a low thump and a longer roll.
        public void Boom(V3? at = null)
        {
            Note("boom");
            var d = Out(at);
            Beep(d, 62, 0.34, 1.6, Wave.Sine, 30);
            Hit(d, 0.5, 2400, 300, 1.2, Pass.Low, 0.8);
            Hit(W.Bus, 1.6, 600, 140, 0.14, Pass.Low, 0.7, 0.07);
        }
        /// Someone is about to do something: leather creak and a short rising scrape.
        public void Tell(V3? at = null)
        {
            Note("tell");
            var d = Out(at);
            if (Rec("tell", d, 0.8)) return;
            Hit(d, 0.22, 700, 2200, 0.35, Pass.Band, 2.5);
            Beep(d, 140, 0.3, 0.22, Wave.Triangle, 220);
        }
        /// The bodycam's two-tone power-off beep (high, then low), with the button's click.
        public void CamOff()
        {
            Note("camOff");
            Hit(W.Bus, 0.015, 3000, 2000, 0.2, Pass.High, 1);
            Beep(W.Bus, 880, 0.11, 0.22, Wave.Square, null, 0.02);
            Beep(W.Bus, 660, 0.16, 0.22, Wave.Square, null, 0.15);
        }
        /// A phone ringing in somebody's pocket: two short trills, muffled by the cloth.
        public void Phone(V3? at = null)
        {
            Note("phone");
            var d = Out(at);
            foreach (var start in new[] { 0, 0.42 })
                for (var i = 0; i < 6; i++)
                    Beep(d, i % 2 == 1 ? 1180 : 940, 0.05, 0.16, Wave.Triangle, null, start + i * 0.055);
        }
        /// A car answering its key fob: two short chirps and the locks.
        public void Fob(V3? at = null)
        {
            Note("fob");
            var d = Out(at);
            foreach (var start in new[] { 0, 0.4 })
            {
                Beep(d, 2050, 0.07, 0.3, Wave.Square, 2350, start);
                Hit(d, 0.05, 900, 300, 0.35, Pass.Low, 0.8, start + 0.02);
            }
        }
        /// An electric hedge trimmer indoors, given one squeeze by somebody who shouldn't: winds up, chatters, stops.
        public void Trimmer(V3? at = null)
        {
            Note("trimmer");
            var d = Out(at);
            Beep(d, 70, 0.18, 0.3, Wave.Saw, 118);
            Beep(d, 118, 0.75, 0.3, Wave.Saw, 124, 0.18);
            Beep(d, 122, 0.3, 0.22, Wave.Saw, 45, 0.93);
            for (var i = 0; i < 16; i++) Hit(d, 0.025, 3200, 2400, 0.22, Pass.Band, 2, 0.14 + i * 0.052);
        }
        /// A loaf from Tuesday on a counter: it doesn't sound like bread.
        public void BreadKnock(V3? at = null)
        {
            Note("breadKnock");
            var d = Out(at);
            foreach (var start in new[] { 0, 0.24 })
            {
                Beep(d, 310, 0.07, 0.5, Wave.Triangle, 190, start);
                Hit(d, 0.03, 2600, 900, 0.4, Pass.Band, 1.4, start);
            }
        }
        /// A diaper on the move: thin plastic, three uneven rustles.
        public void Crinkle(V3? at = null)
        {
            Note("crinkle");
            var d = Out(at);
            foreach (var (start, len, vol) in new[] { (0, 0.09, 0.3), (0.13, 0.05, 0.2), (0.24, 0.12, 0.34), (0.42, 0.06, 0.18) })
            {
                Hit(d, len, 5200, 3000, vol, Pass.Band, 0.9, start);
                Hit(d, len * 0.4, 7600, 5200, vol * 0.6, Pass.High, 0.7, start + len * 0.5);
            }
        }
        /// The same diaper, full: a wet press, a bubble or three, and it lets go again.
        public void Squish(V3? at = null)
        {
            Note("squish");
            var d = Out(at);
            Hit(d, 0.2, 520, 190, 0.6, Pass.Low, 3);
            foreach (var (start, hz, vol) in new[] { (0.06, 150, 0.3), (0.15, 215, 0.24), (0.22, 170, 0.26) })
                Beep(d, hz, 0.06, vol, Wave.Sine, hz * 1.9, start);
            Hit(d, 0.13, 260, 900, 0.42, Pass.Band, 4, 0.3);
            Beep(d, 105, 0.12, 0.2, Wave.Triangle, 70, 0.3);
        }
        /// Petrol catching: a soft heavy whoomp, then air rushing in.
        public void FireUp(V3? at = null)
        {
            Note("fireUp");
            var d = Out(at);
            Beep(d, 95, 0.55, 0.8, Wave.Sine, 32);
            Hit(d, 0.7, 900, 160, 0.75, Pass.Low, 0.7);
            Hit(d, 1.1, 420, 240, 0.35, Pass.Band, 0.6, 0.15);
        }
        /// A quarter of a second of something burning, called once every quarter second while it does: a low roar
        /// and its hiss, each a swell that hands over to the next one, and a snap or two on top.
        public void FireBurn(V3? at = null)
        {
            var d = Out(at);
            var flare = 0.85 + Random() * 0.3;
            Swell(d, 260, Pass.Low, 0.6, FireRoar * flare);
            Swell(d, 900, Pass.Band, 0.5, FireRoar * 0.55 * flare);
            for (var i = 0; i < 3; i++)
                if (Random() < 0.6) Hit(d, 0.03, 3800, 1800, 0.5, Pass.Band, 2.5, Random() * 0.25);
        }
        /// Patted out: a hiss.
        public void FireOut(V3? at = null)
        {
            Note("fireOut");
            Hit(Out(at), 0.9, 4200, 1800, 0.16, Pass.High, 0.6);
        }
        /// The bell over a shop door.
        public void ShopBell(V3? at = null)
        {
            Note("shopBell");
            var d = Out(at);
            foreach (var (start, vol) in new[] { (0, 0.24), (0.16, 0.15), (0.3, 0.09) })
            {
                Beep(d, 2093, 0.7, vol, Wave.Sine, null, start);
                Beep(d, 5274, 0.35, vol * 0.4, Wave.Sine, null, start);
            }
        }
        public void Taser(V3? at = null)
        {
            Note("taser");
            var d = Out(at);
            if (Rec("taser", d, 0.8)) return;
            for (var i = 0; i < 14; i++) Hit(d, 0.05, 3500, 2500, 0.35, Pass.Band, 4, i * 0.055);
            Beep(d, 70, 0.8, 0.15, Wave.Square);
        }
        /// A recorded sound somebody makes: one take of the first of `names` that has any. False, and silent, when none has. `pick`
        /// (VoiceTone.Pick) keeps one person on the same take every time, so nobody yelps in somebody else's voice.
        public bool Voice(IReadOnlyList<string> names, V3? at = null, double loud = 0.9, double delay = 0, long? pick = null)
        {
            // A woman makes her own sounds where there are any; otherwise the man's, pitched well up.
            var woman = all.Tone.Woman(pick);
            var hers = woman ? names.Select(n => VoiceTone.Hers.TryGetValue(n, out var w) ? w : null).Where(n => n != null && all.Samples.Has(n)).Distinct().ToList() : null;
            var own = hers?.Count > 0;
            var have = own ? hers : names.Where(all.Samples.Has).ToList();
            if (have.Count == 0) return false;
            var name = have[pick == null ? (int)(Random() * have.Count) : (int)(pick.Value % have.Count)];
            Note(name);
            return Rec(name, Out(at), loud * (Calm.TryGetValue(name, out var calm) ? calm : 1) * (at != null ? PlacedNoise : 1), delay,
                VoiceTone.Rate(pick) * (woman && !own ? VoiceTone.HerPitch : 1), pick / 7);
        }
        /// Somebody being tased, for `seconds`.
        public void TasedScream(V3? at = null, double seconds = 2.4, long? pick = null)
        {
            Note("tasedScream");
            var d = Out(at);
            // The recordings first: a short yelp for a flash of the taser, the long screams for a full cycle.
            var woman = all.Tone.Woman(pick);
            var hers = woman && all.Samples.Has("w_taser_scream");
            var heard = hers ? new List<string> { "w_taser_scream" }
                : (seconds > 2 ? new[] { "taser_scream_long", "taser_mama", "taser_scream_short" } : new[] { "taser_scream_short" }).Where(all.Samples.Has).ToList();
            var which = pick == null ? (int)(Random() * heard.Count) : (int)(pick.Value % Math.Max(1, heard.Count));
            if (heard.Count > 0 && Rec(heard[which], d, at != null ? PlacedNoise : 1, 0, VoiceTone.Rate(pick) * (woman && !hers ? VoiceTone.HerPitch : 1), pick / 7)) return;
            if (W.Desk == null || d == null) return;
            // Made up: one long yell that climbs, with the taser's own rattle shaking it, and the crackle of the cycle under it.
            var t = Now;
            var voice = W.Desk.Tone();
            voice.Wave = Wave.Saw;
            voice.Pitch.Set(210, t);
            voice.Pitch.Steep(430, t + 0.25);
            voice.Pitch.Steep(520, t + seconds * 0.6);
            voice.Pitch.Steep(260, t + seconds);
            // The shake: his whole chest is being drummed about fourteen times a second.
            var shake = W.Desk.Tone();
            shake.Wave = Wave.Square;
            shake.Pitch.Value = 14;
            var depth = W.Desk.Gain(0.45);
            var trem = W.Desk.Gain(0.55);
            shake.To(depth).To(trem.Level);
            var wobble = W.Desk.Gain(28);
            shake.To(wobble).To(voice.Pitch);
            // An open "aah": the mouth rings at three pitches.
            var env = W.Desk.Gain();
            env.Level.Set(0.0005, t);
            env.Level.Steep(0.5, t + 0.06);
            env.Level.Set(0.5, t + seconds * 0.8);
            env.Level.Steep(0.0005, t + seconds);
            foreach (var (f, q, g) in new[] { (820, 5, 1), (1250, 7, 0.6), (2700, 6, 0.25) })
            {
                var bp = Band(W.Desk, Pass.Band, f);
                bp.Q.Value = q;
                var fg = W.Desk.Gain(g);
                voice.To(trem).To(bp).To(fg).To(env);
            }
            env.To(d);
            voice.Start(t);
            shake.Start(t);
            voice.Stop(t + seconds + 0.05);
            shake.Stop(t + seconds + 0.05);
            for (var i = 0; i < Math.Floor(seconds / 0.07); i++) Hit(d, 0.04, 4200, 2600, 0.12, Pass.Band, 5, i * 0.07);
        }
        /// Pepper spray: a stream out of a can under pressure, and the patter of it where it lands.
        public void Spray(V3? at = null)
        {
            Note("spray");
            var d = Out(at);
            Hit(d, 0.45, 6400, 4600, 0.14, Pass.High, 0.8);
            Hit(d, 0.5, 2300, 1500, 0.34, Pass.Band, 1.1, 0.01);
            Hit(d, 0.45, 760, 520, 0.2, Pass.Band, 1.6, 0.05);
            for (var i = 0; i < 9; i++) Hit(d, 0.035, 900 + Random() * 1500, 500, 0.1 + Random() * 0.16, Pass.Band, 3, 0.16 + i * 0.045 + Random() * 0.03);
        }
        /// One puff of a fire extinguisher; five of them a second run together into a roar.
        public void Extinguisher(V3? at = null)
        {
            Note("extinguisher");
            var d = Out(at);
            Hit(d, 0.34, 1800, 1100, 0.26, Pass.Low, 0.7);
            Hit(d, 0.3, 5200, 4200, 0.12, Pass.High, 0.8);
        }
        /// A fistful of powder in the face: a soft slap of air, and the grit after it.
        public void Powder(V3? at = null)
        {
            Note("powder");
            var d = Out(at);
            Hit(d, 0.22, 700, 260, 0.5, Pass.Low, 0.8);
            Hit(d, 0.6, 3200, 1500, 0.16, Pass.Band, 0.9, 0.04);
        }
        /// What the powder sounds like from the inside: a low chord that never quite settles (0 to stop).
        public void TripHum(double level)
        {
            if (W.Desk == null || level <= 0 && W.Hum == null) return;
            W.Hum ??= StartHum();
            W.Hum.Level.Toward(Math.Min(1, level) * 0.055, Now, 0.2);
        }
        /// Radio key-up: squelch, a bed of static for `dur` seconds, then the closing chirp.
        public void Radio(double dur = 0)
        {
            Note("radio");
            if (!Rec("radioOn", W.Radio, 0.8)) Hit(W.Radio, 0.14, 2200, 1800, 0.35, Pass.Band, 1.2);
            if (W.Desk == null || W.Static == null) return;
            var t = Now;
            W.Static.Level.Cancel(t);
            W.Static.Level.Set(W.StaticLevel, t + 0.1);
            W.Static.Level.Set(0, t + 0.1 + dur);
            if (!Rec("radioOff", W.Radio, 0.8, 0.12 + dur))
                Hit(W.Radio, 0.1, 2600, 2000, 0.3, Pass.Band, 1.5, 0.12 + dur);
        }
        /// The hiss under dispatch's voice: on as the line starts, off as it ends (with the closing chirp, unless
        /// the line was cut off by somebody talking).
        public void RadioBed(bool on, bool chirp = false)
        {
            if (on)
            {
                Note("radio");
                if (!Rec("radioOn", W.Radio, 0.8)) Hit(W.Radio, 0.14, 2200, 1800, 0.35, Pass.Band, 1.2);
            }
            if (W.Desk == null || W.Static == null) return;
            var t = Now;
            if (!on && !W.BedOn) return;
            W.BedOn = on;
            W.Static.Level.Cancel(t);
            W.Static.Level.Set(on ? W.StaticLevel : 0, t);
            if (chirp && !Rec("radioOff", W.Radio, 0.8))
                Hit(W.Radio, 0.1, 2600, 2000, 0.3, Pass.Band, 1.5);
        }
        /// A radio key-up or key-down: the short burst of static on a shoulder mic.
        public void Squelch(bool open)
        {
            Note(open ? "squelch:open" : "squelch:close");
            if (Rec(open ? "radioOn" : "radioOff", W.Radio, 0.7)) return;
            Hit(W.Radio, open ? 0.06 : 0.11, 2400, 1600, open ? 0.22 : 0.3, Pass.Band, 1.1);
        }
        /// grass, road, concrete, gravel, wood, carpet or tile.
        public void Step(string surface = "grass")
        {
            Note("step:" + surface);
            if (Rec("step_" + surface, W.Bus, 0.55)) return;
            var (dur, f0, f1, vol, pass, q, bursts) = Steps[surface];
            Hit(W.Bus, dur, f0, f1, vol, pass, q);
            for (var i = 1; i <= bursts; i++) Hit(W.Bus, 0.03, f0 * 1.2, f1, vol * 0.6, pass, q, i * 0.025 + Random() * 0.01);
        }
        public void Thud(V3? at = null)
        {
            Note("thud");
            var d = Out(at);
            if (Rec("thud", d, 0.9)) return;
            Beep(d, 80, 0.12, 0.5, Wave.Sine, 40);
            Hit(d, 0.08, 900, 200, 0.3);
        }
        /// A body landing: what it lands on is what is heard (see `fallSurface.ts`).
        public void Fall(FallOn on, V3? at = null)
        {
            if (on == FallOn.Ground) { Thud(at); return; }
            Note("fall:" + on.ToString().ToLowerInvariant());
            var d = Out(at);
            if (Rec("fall" + on, d, 0.7)) return;
            Beep(d, 80, 0.12, 0.5, Wave.Sine, 40);
            if (on == FallOn.Water) Hit(d, 0.6, 1800, 500, 0.4, Pass.Band, 0.8);
            else for (var i = 0; i < 4; i++) Hit(d, 0.08, 2600, 900, 0.28 - i * 0.05, Pass.Band, 4, i * 0.09);
        }
        /// A fist that lands.
        public void Punch(V3? at = null)
        {
            Note("punch");
            var d = Out(at);
            if (Rec("punch", d, 0.75)) return;
            Beep(d, 90, 0.12, 0.6, Wave.Sine, 45);
            Hit(d, 0.07, 1400, 300, 0.4);
        }
        /// An arm going through the air, `delay` seconds from now: all there is to hear of a punch that misses.
        public void Swing(V3? at = null, double delay = 0)
        {
            Note("swing");
            var d = Out(at);
            if (!Rec("swing", d, 0.45, delay)) Hit(d, 0.24, 500, 1500, 0.2, Pass.Band, 1.2, delay);
        }
        /// A whole person against the front of a car (`metal`), or coming down flat after a flight: low, heavy, and heard from further off
        /// than what is said around it.
        public void BodyHit(V3? at, double speed, bool metal = true)
        {
            Note("bodyHit");
            var hard = Math.Min(1, Math.Max(0.4, speed / 12));
            var d = Out(at, null, 9);
            Beep(d, metal ? 105 : 85, 0.34, 2.4 * hard, Wave.Sine, 36);
            Beep(d, 190, 0.07, 1.1 * hard, Wave.Triangle, 70);
            Hit(d, 0.16, 1100, 110, 1.9 * hard, Pass.Low, 0.8);
            if (!metal) return;
            Hit(d, 0.05, 2600, 700, 0.9 * hard, Pass.Band, 1);
            Rec("carCrash", d, 0.8 * hard);
        }
        /// A car into something hard: a scrape is a knock, full speed is the whole front of the car.
        public void CarCrash(V3? at = null, double speed = 12)
        {
            Note("carCrash");
            if (Layered?.Invoke() == true) { Smashed(at, speed); return; }
            var d = Out(at);
            var hard = Math.Min(1, Math.Max(0.35, speed / 18));
            if (Rec("carCrash", d, 0.95 * hard)) return;
            Beep(d, 70, 0.3, hard, Wave.Sine, 34);
            Hit(d, 0.45, 1800, 200, 0.9 * hard, Pass.Low, 0.8);
        }
        /// Is a car crash made of layers (`Smash.On`)? Told by who knows the rules (Core/LiveSounds.cs).
        public static Func<bool> Layered;
        /// The last crash of a row of them: when, where, and how many there were.
        double rowAt = -9;
        V3? rowOf;
        int row;
        /// The thud, the metal folding up, glass from 10 m/s on, a hubcap and small bits rolling out, and from 12 m/s the radiator.
        /// Cars that run into one another within a moment are one crash: the later ones only knock, each softer, and a fifth is not heard.
        void Smashed(V3? at, double speed)
        {
            var t = W.Desk?.Now ?? 0;
            var near = rowOf is { } a && at is { } b ? Math.Abs(a.x - b.x) + Math.Abs(a.z - b.z) < 30 : rowOf == null == (at == null);
            row = near && t >= rowAt && t - rowAt < 0.5 ? row + 1 : 0;
            (rowAt, rowOf) = (t, at);
            if (row > 3) return;
            // (As loud as up close for the first nine metres: it is heard down the street.)
            var d = Out(at, null, 9);
            var hard = Math.Min(1, Math.Max(0.35, speed / 18)) * Math.Pow(0.55, row);
            if (!Rec("carCrash", d, 1.15 * hard)) Hit(d, 0.45, 1800, 200, 1.1 * hard, Pass.Low, 0.8);
            Beep(d, 84, 0.42, 1.3 * hard, Wave.Sine, 32);
            Hit(d, 0.22, 900, 90, 1.1 * hard, Pass.Low, 0.8);
            // Sheet metal gives way in steps, each lower than the last.
            var folds = row > 0 ? 1 : 2 + (int)(3 * hard);
            for (var i = 0; i < folds; i++) Hit(d, 0.11, 1900 - i * 240, 480, (0.5 - i * 0.06) * hard, Pass.Band, 2.6, 0.03 + i * 0.065 + Random() * 0.02);
            if (row > 0) return;
            if (speed > 10)
            {
                Hit(d, 0.06, 5200, 2400, 0.3 * hard, Pass.High, 0.8, 0.05);
                GlassFalls(d, 3 + (int)(5 * hard), 0.25 * hard, 0.16, 0.08);
            }
            if (speed > 8)
            {
                // A hubcap: it rings, and rocks faster and faster until it lies flat.
                Beep(d, 1320, 0.9, 0.035 * hard, Wave.Triangle, 1210, 0.55);
                double when = 0.6, gap = 0.17;
                for (var i = 0; i < 9; i++)
                {
                    Hit(d, 0.04, 3900, 2300, (0.15 - i * 0.012) * hard, Pass.Band, 5, when);
                    when += gap;
                    gap *= 0.84;
                }
                for (var i = 0; i < 3; i++) Beep(d, 2350 + Random() * 1500, 0.07, 0.03 * hard, Wave.Triangle, null, 0.45 + i * 0.3 + Random() * 0.2);
            }
            if (speed > 12) Hit(d, 3.2, 5200, 3300, 0.085 * hard, Pass.High, 0.7, 0.3);
        }
        public void Cuff(V3? at = null)
        {
            Note("cuff");
            var d = Out(at);
            if (Rec("cuff", d, 0.8)) return;
            Beep(d, 2300, 0.05, 0.25, Wave.Triangle);
            Beep(d, 1900, 0.06, 0.25, Wave.Triangle, null, 0.09);
            Beep(d, 2100, 0.05, 0.2, Wave.Triangle, null, 0.3);
        }
        /// A door or gate swinging: hinge creak then a latch (closing) or a knock against the stop.
        public void Door(V3? at, bool gate, bool open, bool peek = false)
        {
            Note((gate ? "gate:" : "door:") + (peek ? "peek" : open ? "open" : "close"));
            var d = Out(at);
            var rec = peek ? "doorPeek" : (gate ? "gate" : "door") + (open ? "Open" : "Close");
            if (Rec(rec, d, 0.8)) return;
            if (peek)
            {
                // Just the latch and a short creak.
                Beep(d, 1400, 0.03, 0.12, Wave.Square);
                Beep(d, 320, 0.18, 0.04, Wave.Saw, 260, 0.05);
                return;
            }
            if (gate)
            {
                Beep(d, 620, 0.35, 0.08, Wave.Saw, 480);
                Beep(d, 180, 0.2, 0.25, Wave.Triangle, 120, open ? 0.45 : 0.3);
                Hit(d, 0.12, 3000, 900, 0.2, Pass.Band, 3, open ? 0.45 : 0.3);
            }
            else
            {
                Beep(d, 300, 0.4, 0.06, Wave.Saw, 220);
                Beep(d, 90, 0.1, 0.4, Wave.Sine, 50, open ? 0.5 : 0.35);
            }
        }
        /// One that won't stay open: it slams, a boot knocks a wedge in under it, or it creaks against the wedge.
        public void StickyDoor(V3? at, string how)
        {
            Note("door:" + how);
            var d = Out(at);
            if (how == "creak")
            {
                if (Rec("doorPeek", d, 0.6)) return;
                Beep(d, 300, 0.5, 0.05, Wave.Saw, 235);
            }
            else if (how == "wedge")
            {
                Beep(d, 150, 0.08, 0.5, Wave.Sine, 80);
                Hit(d, 0.1, 1900, 700, 0.35, Pass.Band, 2, 0.05);
            }
            else
            {
                Beep(d, 82, 0.2, 1, Wave.Sine, 38);
                Hit(d, 0.14, 2200, 320, 0.8, Pass.Low, 0.8);
                Hit(d, 0.25, 900, 500, 0.15, Pass.Band, 4, 0.12);
            }
        }
        /// A door kicked in: boot thud, splintering frame, the door slamming the wall.
        public void Kick(V3? at = null)
        {
            Note("door:kick");
            var d = Out(at);
            if (Rec("kick", d, 1)) return;
            Beep(d, 70, 0.16, 1.1, Wave.Sine, 35);
            Hit(d, 0.22, 2600, 500, 0.9, Pass.Band, 1.2);
            Hit(d, 0.12, 1800, 300, 0.7, Pass.Low, 0.8, 0.18);
            Beep(d, 95, 0.12, 0.8, Wave.Sine, 45, 0.2);
        }
        /// Trying a locked door: the handle rattles.
        public void Locked(V3? at = null)
        {
            Note("door:locked");
            var d = Out(at);
            if (Rec("locked", d, 0.8)) return;
            for (var i = 0; i < 3; i++) Hit(d, 0.04, 2400, 1600, 0.25, Pass.Band, 4, i * 0.07);
        }
        /// A tyre going over a spike strip: the bang, then the air leaving.
        public void Tyre(V3? at = null)
        {
            Note("tyre");
            var d = Out(at);
            Beep(d, 110, 0.09, 0.9, Wave.Sine, 50);
            Hit(d, 0.06, 3200, 900, 0.8, Pass.Band, 1.5);
            Hit(d, 1.1, 5200, 2600, 0.22, Pass.High, 0.7, 0.05);
        }
        /// What happens to somebody's blow-up suit (`Protest`). A suit for two is lower.
        public void Suit(string phase, V3? at, double size = 1, long? pick = null)
        {
            Note("suit:" + phase);
            var d = Out(at);
            var low = size > 1 ? 0.62 : 1;
            // Air past wet vinyl: a low buzz that flutters, with the hiss over it.
            void Raspberry(double from, double to, double dur, double loud, double delay = 0)
            {
                var n = (int)Math.Ceiling(dur / 0.055);
                for (var i = 0; i < n; i++)
                {
                    double k = (double)i / n, hz = (from + (to - from) * k) * (0.9 + Random() * 0.2) * low;
                    Beep(d, hz, 0.07, loud * (1 - 0.5 * k), Wave.Saw, hz * 0.8, delay + i * 0.055);
                }
                Hit(d, dur, 2600 * low, 900, loud * 0.5, Pass.Band, 1.2, delay);
            }
            void Boing(double hz, double loud)
            {
                Beep(d, hz * low, 0.1, loud, Wave.Triangle, hz * 2.1 * low);
                Beep(d, hz * 2 * low, 0.22, loud * 0.7, Wave.Sine, hz * 1.1 * low, 0.09);
                Hit(d, 0.05, 900, 300, loud * 0.8);
            }
            switch (phase)
            {
                // Pepper into the blades: they choke on it and come back.
                case "fan": Hit(d, 0.3, 3200, 1500, 0.34, Pass.Band, 1.5); Beep(d, 210 * low, 0.28, 0.22, Wave.Saw, 120 * low); Beep(d, 120 * low, 0.3, 0.14, Wave.Saw, 205 * low, 0.26); break;
                case "squirt": Spray(at); break;
                case "snatch": Hit(d, 0.09, 1800, 5200, 0.4, Pass.Band, 3); Boing(210, 0.22); break;
                case "squash": Boing(90, 0.5); Boing(135, 0.4); Hit(d, 0.16, 420, 110, 0.9, Pass.Low, 1); Raspberry(100, 60, 0.35, 0.2, 0.05); break;
                case "gush": Hit(d, 0.3, 900, 200, 1, Pass.Low, 1); Boing(70, 0.7); break;
                case "glide": Hit(d, 0.5, 2600, 700, 0.3, Pass.Band, 1.2); Boing(260, 0.25); break;
                case "wash": Hit(d, 0.25, 3200, 1500, 0.2, Pass.Band, 1.5); break;
                case "boxdown": Hit(d, 0.08, 700, 200, 0.5, Pass.Low, 1); Hit(d, 0.03, 4200, 2600, 0.3, Pass.Band, 3, 0.35); break;
                case "boxoff": Beep(d, 420, 0.5, 0.5, Wave.Saw, 60); Hit(d, 0.12, 2600, 500, 0.5, Pass.Band, 1.5); break;
                // The line dance, two beats at a time: a bass that walks, a thump, a clap, and a tune out of a small speaker (our own).
                case "beat0": case "beat1": case "beat2": case "beat3":
                {
                    var bar = phase[4] - '0';
                    double root = new[] { 98.0, 98.0, 130.8, 146.8 }[bar];
                    var tune = new[] { new[] { 392.0, 493.9, 587.3, 493.9 }, new[] { 659.3, 587.3, 493.9, 0 }, new[] { 523.3, 659.3, 784.0, 659.3 }, new[] { 587.3, 523.3, 440.0, 370.0 } }[bar];
                    for (var i = 0; i < 4; i++)
                    {
                        var at1 = i * 0.25;
                        Beep(d, i % 2 == 0 ? root : root * 1.5, 0.17, 0.5, Wave.Saw, root, at1);
                        if (tune[i] > 0) Beep(d, tune[i], 0.2, 0.3, Wave.Square, tune[i] * 0.995, at1);
                        Hit(d, 0.04, 7200, 5200, 0.16, Pass.High, 1, at1 + 0.125);
                    }
                    Beep(d, 120, 0.14, 0.9, Wave.Sine, 44);
                    Hit(d, 0.11, 1900, 1100, 0.7, Pass.Band, 1.4, 0.5);
                    break;
                }
                // Three men high, and it lands on its belly.
                case "loose": Raspberry(70, 210, 1.1, 0.5); Boing(60, 0.8); break;
                case "thud": Hit(d, 0.35, 240, 60, 1, Pass.Low, 1); Boing(62, 0.8); break;
                case "flung": Boing(170, 0.5); Hit(d, 0.08, 800, 300, 0.5, Pass.Low, 1); break;
                case "giveback": Hit(d, 0.06, 2600, 900, 0.3, Pass.Band, 2.5); break;
                case "drip": Hit(d, 0.12, 2400, 900, 0.16, Pass.Band, 2); break;
                // The recordings, each in the voice of whoever is in there, out through a layer of vinyl.
                case "coughfit": if (!Voice(new[] { "coughfit" }, at, 1, 0, pick)) Voice(new[] { "cough" }, at, 1, 0, pick); Hit(d, 0.1, 500, 200, 0.2, Pass.Low, 2); break;
                case "sick" when Voice(new[] { "vomit" }, at, 1, 0, pick): Rec("splat", d, 0.55, 1.15, low); break;
                // Out of the back of it: the pump of the fan, then all of it on the road.
                case "hurl": if (!Voice(new[] { "retch" }, at, 0.9, 0, pick)) Raspberry(95, 70, 0.3, 0.2); Raspberry(150, 70, 0.7, 0.2, 0.1); if (!Rec("splat", d, 1, 0.3, low)) Hit(d, 0.3, 620, 200, 0.6, Pass.Low, 3, 0.3); Rec("splat", d, 0.7, 0.62, 0.85 * low); break;
                case "rain": Rec("splat", d, 0.45, 0.35, 1.25); break;
                case "slip": Beep(d, 900, 0.16, 0.16, Wave.Sine, 2300); Hit(d, 0.12, 1900, 3600, 0.3, Pass.Band, 6); Thud(at); Rec("splat", d, 0.5, 0.3, 1.1); break;
                // Everything the wrong way round: in, tighter, and it creaks.
                case "tight": Beep(d, 620, 0.7, 0.14, Wave.Triangle, 150); Hit(d, 0.7, 3200, 500, 0.4, Pass.Band, 1.6); for (var i = 0; i < 6; i++) Hit(d, 0.05, 2300 - i * 180, 1900, 0.2, Pass.Band, 9, 0.35 + i * 0.1); break;
                case "hop": Hit(d, 0.06, 1500, 2100, 0.18, Pass.Band, 8); Hit(d, 0.07, 300, 110, 0.35, Pass.Low, 1, 0.3); break;
                case "plank": Beep(d, 420, 0.4, 0.1, Wave.Triangle, 190); Hit(d, 0.16, 400, 90, 0.9, Pass.Low, 1, 0.42); Hit(d, 0.06, 2200, 900, 0.3, Pass.Band, 2, 0.42); break;
                case "ball": Boing(95, 0.4); for (var i = 1; i < 9; i++) Hit(d, 0.1, 380, 150, 0.45, Pass.Low, 1, i * 0.3); break;
                case "sick": Raspberry(95, 70, 0.3, 0.2); Hit(d, 0.2, 620, 200, 0.6, Pass.Low, 3, 0.26); foreach (var i in new[] { 0, 1, 2 }) Beep(d, 150 + i * 35, 0.06, 0.22, Wave.Sine, 300 + i * 50, 0.34 + i * 0.1); break;
                // Blown up too far: rubber stretching, higher and higher.
                case "fill": Beep(d, 170 * low, 0.9, 0.16, Wave.Triangle, 620 * low); Hit(d, 0.9, 900, 3400, 0.16, Pass.Band, 2); for (var i = 0; i < 4; i++) Hit(d, 0.05, 1700 + i * 350, 2300 + i * 350, 0.16, Pass.Band, 9, 0.2 + i * 0.17); break;
                case "fly": Hit(d, 0.06, 2200, 700, 0.5, Pass.Band, 1.5); Raspberry(260, 120, 1.5, 0.26); break;
                case "trail": Raspberry(150 + Random() * 90, 120, 0.28, 0.14); break;
                case "burst": Beep(d, 150 * low, 0.34, 2.8, Wave.Sine, 38); Hit(d, 0.06, 5200, 1500, 3.2, Pass.Band, 0.7); Hit(d, 0.65, 1700, 130, 3.6, Pass.Low, 0.7); Hit(d, 0.9, 4200, 1800, 0.22, Pass.High, 0.7, 0.04); Raspberry(120, 60, 0.4, 0.14, 0.25); break;
                // "Paid! Leave! For all!" by a dozen people in balloons: no words, only the beat and the vowels.
                case "chant":
                    foreach (var (when, hz, vowel, dur, loud) in new[] { (0.0, 175.0, 620.0, 0.28, 1.1), (0.38, 185.0, 420.0, 0.28, 1.1), (0.76, 150.0, 480.0, 0.14, 0.8), (0.94, 165.0, 560.0, 0.38, 1.15) })
                    {
                        for (var i = 0; i < 6; i++)
                        {
                            double at1 = when + Random() * 0.07, own = hz * (i % 3 == 2 ? 1.5 : 1) * (0.9 + Random() * 0.2);
                            Beep(d, own, dur, 0.1 * loud, Wave.Triangle, own * 0.88, at1);
                            Beep(d, own * 3, dur * 0.7, 0.025 * loud, Wave.Triangle, own * 2.7, at1);
                        }
                        Hit(d, dur, vowel, vowel * 0.8, 0.5 * loud, Pass.Band, 2.2, when);
                        // Somebody brought a bucket.
                        Hit(d, 0.08, 900, 260, 0.35, Pass.Band, 2, when);
                    }
                    break;
                case "land": Thud(at); Raspberry(110, 65, 0.35, 0.18, 0.08); break;
                case "boing": Boing(150 + Random() * 60, 0.34); break;
                case "sag": Raspberry(140, 52, 1.3, 0.17); break;
                case "shed": Hit(d, 0.45, 1500, 3800, 0.2, Pass.Band, 5); Hit(d, 0.3, 1100, 300, 0.22, Pass.Low, 0.8, 0.45); Raspberry(90, 55, 0.3, 0.1, 0.55); break;
                case "waddle": for (var i = 0; i < 3; i++) Hit(d, 0.07, 1300 + i * 200, 2000, 0.13, Pass.Band, 8, i * 0.2); break;
                case "roll": Boing(120, 0.28); for (var i = 1; i < 4; i++) Hit(d, 0.09, 420, 180, 0.3, Pass.Low, 1, i * 0.32); break;
                // Straps and buckles of riot gear.
                case "gear": for (var i = 0; i < 3; i++) Hit(d, 0.05, 2600, 900, 0.2, Pass.Band, 2.5, i * 0.1); if (!Rec("cuff", d, 0.5, 0.3)) Beep(d, 2100, 0.05, 0.2, Wave.Triangle, null, 0.3); break;
            }
        }
        /// Tyres letting go on a wet road: a long squeal that wanders down as it slows.
        public void Skid(V3? at = null)
        {
            Note("skid");
            var d = Out(at);
            Beep(d, 1050, 1.5, 0.1, Wave.Saw, 620);
            Beep(d, 1390, 1.1, 0.06, Wave.Saw, 760, 0.12);
            Hit(d, 1.6, 2600, 1100, 0.3, Pass.Band, 1.4);
        }
        /// A car going into a building: the thump, the wall giving way, then glass coming down for a while.
        public void Crash(V3? at = null)
        {
            Note("crash");
            var d = Out(at);
            Rec("carCrash", d, 0.8);
            Beep(d, 70, 0.35, 1, Wave.Sine, 32);
            Hit(d, 0.5, 900, 120, 1, Pass.Low, 0.8);
            Hit(d, 0.9, 2600, 500, 0.5, Pass.Band, 0.9, 0.04);
            GlassFalls(d, 9, 0.34, 0.15, 0.11);
            // The hubcap ringing off down the road.
            Beep(d, 1320, 1.4, 0.07, Wave.Triangle, 1180, 0.5);
        }
        /// A bottle broken over somebody: one crack, and the pieces coming down.
        public void Glass(V3? at = null)
        {
            Note("glass");
            var d = Out(at);
            Hit(d, 0.07, 5200, 2400, 0.7, Pass.Band, 1.2);
            GlassFalls(d, 6, 0.4, 0.04, 0.05);
        }
        /// A car window going: the crack, then its bits falling on the road and the seat.
        public void CarGlass(V3? at = null)
        {
            Note("carGlass");
            var d = Out(at);
            Hit(d, 0.05, 5200, 2400, 0.7, Pass.High, 0.8);
            for (var i = 0; i < 6; i++)
                Hit(d, 0.05, 6400 - i * 300, 4200, 0.26 - i * 0.03, Pass.High, 2.2, 0.05 + i * 0.055);
        }
        /// The building's alarm afterwards: two notes, over and over, for a quarter of a minute.
        public void Alarm(V3? at = null)
        {
            Note("alarm");
            if (W.Desk == null || W.Bus == null) return;
            // On a tap of its own, so leaving the call or pausing it can shut it up.
            W.Alarms ??= W.Desk.Gain();
            W.Alarms.To(W.Bus);
            var d = Out(at, W.Alarms);
            for (var i = 0; i < 30; i++) Beep(d, i % 2 == 1 ? 760 : 960, 0.42, 0.11, Wave.Square, null, 0.9 + i * 0.5);
        }
        /// A crate of ammo set down hard: the thump, and everything in it jumping.
        public void Crate(V3? at = null)
        {
            Note("crate");
            var d = Out(at);
            Beep(d, 105, 0.14, 0.8, Wave.Sine, 48);
            Hit(d, 0.08, 1500, 400, 0.5, Pass.Low, 0.9);
            for (var i = 0; i < 4; i++) Hit(d, 0.04, 4600, 2600, 0.16, Pass.Band, 5, 0.03 + i * 0.045);
        }
        /// Filling your belt: magazines going into pouches, one after another.
        public void StockUp()
        {
            Note("stockUp");
            for (var i = 0; i < 4; i++)
            {
                Hit(W.Bus, 0.05, 2600, 900, 0.24, Pass.Band, 2.5, i * 0.13);
                Beep(W.Bus, 720 + (i % 2) * 130, 0.035, 0.12, Wave.Square, null, 0.03 + i * 0.13);
            }
        }
        /// The cruiser put right: a last ratchet, a slap on the hood.
        public void Fixed(V3? at = null)
        {
            Note("fixed");
            var d = Out(at);
            for (var i = 0; i < 7; i++) Hit(d, 0.025, 4200, 2600, 0.3, Pass.Band, 6, i * 0.05);
            Beep(d, 160, 0.12, 0.6, Wave.Sine, 80, 0.48);
            Hit(d, 0.06, 1300, 500, 0.5, Pass.Band, 1.2, 0.48);
        }
        /// A spike strip thrown out across the road: steel clattering on tarmac.
        public void Strip(V3? at = null)
        {
            Note("strip");
            Rattle(at);
        }
        /// Something of steel var go of, or picked up in a heap: the same clatter.
        public void Clatter(V3? at = null)
        {
            Note("clatter");
            Rattle(at);
        }
        /// A train horn, very close: a loud two-note chord with no train behind it.
        public void Horn(V3? at = null)
        {
            Note("horn");
            var d = Out(at);
            foreach (var f in new[] { 311, 370, 466 }) Beep(d, f, 1.6, 0.18, Wave.Saw, f * 0.98);
        }
        /// A two-note car horn, half a second.
        public void CarHorn()
        {
            Note("carHorn");
            if (W.Bus == null) return;
            Beep(W.Bus, 392, 0.55, 0.14, Wave.Saw);
            Beep(W.Bus, 494, 0.55, 0.14, Wave.Saw);
        }
        /// A very quiet tick under the mouse as it crosses a menu button.
        public void HoverTick() { Note("hoverTick"); Beep(W.Bus, 900, 0.04, 0.05); }
        public void Click() { Note("click"); if (!Rec("click", W.Bus, 0.7)) Beep(W.Bus, 1500, 0.03, 0.2, Wave.Square); }
        public void Reload()
        {
            Note("reload");
            if (Rec("reload", W.Bus, 0.8)) return;
            Beep(W.Bus, 900, 0.04, 0.2, Wave.Square);
            Beep(W.Bus, 600, 0.05, 0.25, Wave.Square, null, 0.25);
        }
        public void Whiz() { Note("whiz"); if (!Rec("whiz", W.Bus, 0.7)) Hit(W.Bus, 0.18, 5000, 1500, 0.25, Pass.Band, 3); }

        /// The engine of the car nearest by: how loud, and how fast it goes (0 to 1).
        public void SetEngine(double v, double rev = 0)
        {
            if (W.EngineRec != null && W.Desk != null)
            {
                W.EngineRec.Gain.Level.Toward(v * 4, Now, 0.1);
                W.EngineRec.Source.Speed.Toward(0.75 + rev * 0.9, Now, 0.1);
                if (W.Engine != null) W.Engine.Level.Value = 0;
                return;
            }
            if (W.Engine != null) W.Engine.Level.Value = v;
            // Idle at 46 Hz, up to about 120 Hz at full speed.
            if (W.Desk != null) W.EngineTone?.Pitch.Toward(46 + rev * 75, Now, 0.1);
        }
        /// The notes tyres ring at: pitch (Hz), how clean, how loud. Below the pitch of a voice's hiss, and never a pure tone.
        static readonly (double hz, double q, double loud)[] SquealAt = { (820, 22, 3.2), (1130, 26, 2.6), (1690, 18, 1.2), (420, 1.2, 0.5) };
        /// Tyres sliding over the road: rubber stuttering, so noise rung at a few pitches. `v` 0 is off, `rev` the speed.
        public void SetSqueal(double v, double rev = 0)
        {
            if (v > 0 && (W.Squeal == null || W.Squeal.Value.gain.Level.Value == 0)) Note("squeal");
            if (W.Desk == null || W.Bus == null || W.Noise == null || W.Squeal == null && v == 0) return;
            if (W.Squeal == null)
            {
                var d = W.Desk;
                var s = d.Source();
                s.Clip = W.Noise;
                s.Loop = true;
                var gain = d.Gain(0);
                var rings = new Filter[SquealAt.Length];
                for (var i = 0; i < rings.Length; i++)
                {
                    rings[i] = Band(d, Pass.Band, SquealAt[i].hz);
                    rings[i].Q.Value = SquealAt[i].q;
                    var g = d.Gain(SquealAt[i].loud);
                    s.To(rings[i]).To(g).To(gain);
                }
                gain.To(W.Bus);
                s.Start();
                W.Squeal = (gain, rings);
            }
            var t = Now;
            var on = W.Squeal.Value;
            on.gain.Level.Toward(v, t, v != 0 ? 0.05 : 0.09);
            for (var i = 0; i < SquealAt.Length; i++)
                on.rings[i].Pitch.Toward(SquealAt[i].hz * (0.82 + rev * 0.3 + Math.Sin(t * (9 + i * 4)) * 0.03), t, 0.05);
        }
        /// The siren, 0 (off) to 1. `at`: where that car is, so it goes by from one side to the other. `rate`: its pitch, higher
        /// coming at you and lower going away.
        public void SetSiren(double v, V3? at = null, double rate = 1)
        {
            if (W.SirenRec != null && W.Desk != null)
            {
                var t = Now;
                W.SirenRec.Gain.Level.Toward(v * 0.1, t, 0.05);
                W.SirenRec.Source.Speed.Toward(rate, t, 0.08);
                if (!(at is { } p)) return;
                W.SirenRec.Place.X.Toward(p.x, t, 0.04);
                W.SirenRec.Place.Y.Toward(p.y, t, 0.04);
                W.SirenRec.Place.Z.Toward(p.z, t, 0.04);
            }
            else if (W.Desk != null) W.Siren?.Level.Toward(v * 0.09, Now, 0.05);
        }
    }
}
