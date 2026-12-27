using System;
using System.Collections.Generic;

namespace PaidLeave.Made
{
    public enum Wave { Sine, Square, Sawtooth, Triangle }
    public enum Pass { Low, High, Band }

    /// <summary>
    /// The sounds nobody recorded, made from the same three pieces as in today's game (audio/sfx.ts: tone, noiseHit,
    /// noiseSwell), with the same numbers. No Unity in here: a name goes in, a mono float[] comes out.
    ///
    ///   var data = MadeSounds.Make("glass", out var loud);              // peak at most 1; play it `loud` times as loud
    ///   var data = MadeSounds.Make("glass", out var loud, seed: 7);     // another throw of the same dice
    ///
    /// Keep the rate at 48000: noise made at another rate is thinner or fuller in the part one hears.
    /// The ones in <see cref="Beats"/> are half a second long and are started again every quarter second for as long as
    /// the thing goes on; then they run together into one steady sound. The ones in <see cref="Loops"/> loop by themselves.
    /// `tools/unity/made/check.mjs` compares every number in here with the browser's.
    /// </summary>
    public sealed class MadeSounds
    {
        /// How long one swell of a steady noise lasts: twice the time between them.
        public const double SwellS = 0.5;

        public struct Part
        {
            public string kind;
            public double f0, f1, dur, vol, q, delay;
            public Wave wave;
            public Pass pass;
        }

        readonly List<Part> parts = new List<Part>();
        readonly Func<double> dice;
        MadeSounds(Func<double> dice) { this.dice = dice; }

        // ---- the three pieces, in the order of today's arguments ----

        void Tone(double freq, double dur, double vol, Wave wave = Wave.Sine, double f1 = 0, double delay = 0) =>
            parts.Add(new Part { kind = "tone", f0 = freq, f1 = f1, dur = dur, vol = vol, wave = wave, delay = delay });

        void Hit(double dur, double f0, double f1, double vol, Pass pass = Pass.Low, double q = 0.7, double delay = 0) =>
            parts.Add(new Part { kind = "hit", f0 = f0, f1 = Math.Max(40, f1), dur = dur, vol = vol, pass = pass, q = q, delay = delay });

        void Swell(double freq, Pass pass, double q, double vol) =>
            parts.Add(new Part { kind = "swell", f0 = freq, f1 = freq, dur = SwellS, vol = vol, pass = pass, q = q });

        double Between(double a, double b) => a + dice() * (b - a);

        // ---- the sounds, by the name today's game writes in its log ----

        static readonly Dictionary<string, Action<MadeSounds>> Book = new Dictionary<string, Action<MadeSounds>>
        {
            // On the officer and the menus (not placed in the world).
            ["hitConfirm"] = s => { s.Hit(0.07, 6500, 1500, 0.35); s.Tone(110, 0.2, 0.55, Wave.Sine, 45); },
            ["cardSlam"] = s => { s.Tone(120, 0.28, 0.7, Wave.Sine, 40); s.Hit(0.15, 900, 200, 0.4, Pass.Low, 0.7, 0.02); },
            ["cardStamp"] = s => { s.Hit(0.08, 6000, 300, 0.8, Pass.High, 0.7); s.Tone(90, 0.3, 0.4, Wave.Square, 45); },
            ["camOff"] = s =>
            {
                s.Hit(0.015, 3000, 2000, 0.2, Pass.High, 1);
                s.Tone(880, 0.11, 0.22, Wave.Square, 0, 0.02);
                s.Tone(660, 0.16, 0.22, Wave.Square, 0, 0.15);
            },
            ["stockUp"] = s =>
            {
                for (var i = 0; i < 4; i++)
                {
                    s.Hit(0.05, 2600, 900, 0.24, Pass.Band, 2.5, i * 0.13);
                    s.Tone(720 + i % 2 * 130, 0.035, 0.12, Wave.Square, 0, 0.03 + i * 0.13);
                }
            },
            ["hoverTick"] = s => s.Tone(900, 0.04, 0.05),
            ["whiz"] = s => s.Hit(0.18, 5000, 1500, 0.25, Pass.Band, 3),
            ["step:tile"] = s => s.Hit(0.04, 3400, 900, 0.13, Pass.Band, 2.2),
            // The own car's horn (`carHorn` in sfx.ts; the log uses that name for traffic too, see trafficHorn).
            ["carHorn"] = s => { s.Tone(392, 0.55, 0.14, Wave.Sawtooth); s.Tone(494, 0.55, 0.14, Wave.Sawtooth); },

            // The radio's clicks: through the shoulder radio's band and crunch.
            ["radioOn"] = s => s.Hit(0.14, 2200, 1800, 0.35, Pass.Band, 1.2),
            ["radioOff"] = s => s.Hit(0.1, 2600, 2000, 0.3, Pass.Band, 1.5),
            ["squelch:open"] = s => s.Hit(0.06, 2400, 1600, 0.22, Pass.Band, 1.1),
            ["squelch:close"] = s => s.Hit(0.11, 2400, 1600, 0.3, Pass.Band, 1.1),

            // Tools in the hands. The slide, magOut and magIn are silent: the recorded reload has them.
            ["tool:draw"] = s => { s.Hit(0.09, 1800, 600, 0.08, Pass.Band, 1.2); s.Hit(0.02, 3600, 2400, 0.1, Pass.High, 1, 0.07); },
            ["tool:holster"] = s => { s.Hit(0.11, 900, 400, 0.08, Pass.Band, 1.2); s.Tone(240, 0.04, 0.06, Wave.Triangle, 150, 0.08); },
            ["tool:slideLock"] = s => s.Hit(0.025, 4200, 2600, 0.14, Pass.Band, 3),
            ["tool:casing:grass"] = s => s.Casing(0.03, 2400, 900, 0.03),
            ["tool:casing:road"] = s => s.Casing(0.05, 6800, 4200, 0.09),
            ["tool:casing:concrete"] = s => s.Casing(0.06, 7400, 4600, 0.1),
            ["tool:casing:gravel"] = s => s.Casing(0.04, 5200, 2600, 0.07),
            ["tool:casing:wood"] = s => s.Casing(0.05, 3800, 1800, 0.08),
            ["tool:casing:carpet"] = s => s.Casing(0.03, 1800, 700, 0.025),
            ["tool:casing:tile"] = s => s.Casing(0.07, 8200, 5200, 0.11),
            ["tool:taserArc"] = s => { for (var i = 0; i < 3; i++) s.Hit(0.03, 4200, 3000, 0.12, Pass.Band, 5, i * 0.04); },
            ["tool:taserTick"] = s => s.Hit(0.02, 3800, 3000, 0.07, Pass.Band, 6),
            ["tool:wire"] = s => s.Hit(0.12, 5200, 1600, 0.04, Pass.Band, 2),
            ["tool:guard"] = s => s.Tone(1400, 0.02, 0.08, Wave.Square, 900),

            // Weapons and what they do.
            ["boom"] = s => // on top of the recorded shot: the shotgun. `boom:street` goes with it, not placed.
            {
                s.Tone(62, 0.34, 1.6, Wave.Sine, 30);
                s.Hit(0.5, 2400, 300, 1.2, Pass.Low, 0.8);
            },
            ["boom:street"] = s => s.Hit(1.6, 600, 140, 0.14, Pass.Low, 0.7, 0.07),
            ["taser"] = s =>
            {
                for (var i = 0; i < 14; i++) s.Hit(0.05, 3500, 2500, 0.35, Pass.Band, 4, i * 0.055);
                s.Tone(70, 0.8, 0.15, Wave.Square);
            },
            ["spray"] = s => { s.Hit(0.7, 5200, 3800, 0.3, Pass.High, 0.8); s.Hit(0.5, 2600, 2200, 0.18, Pass.Band, 2, 0.05); },
            ["extinguisher"] = s => { s.Hit(0.34, 1800, 1100, 0.26, Pass.Low, 0.7); s.Hit(0.3, 5200, 4200, 0.12, Pass.High, 0.8); },
            ["powder"] = s => { s.Hit(0.22, 700, 260, 0.5, Pass.Low, 0.8); s.Hit(0.6, 3200, 1500, 0.16, Pass.Band, 0.9, 0.04); },
            ["tell"] = s => { s.Hit(0.22, 700, 2200, 0.35, Pass.Band, 2.5); s.Tone(140, 0.3, 0.22, Wave.Triangle, 220); },

            // Doors that have no recording.
            ["gate:open"] = s =>
            {
                s.Tone(620, 0.35, 0.08, Wave.Sawtooth, 480);
                s.Tone(180, 0.2, 0.25, Wave.Triangle, 120, 0.45);
                s.Hit(0.12, 3000, 900, 0.2, Pass.Band, 3, 0.45);
            },
            ["door:wedge"] = s => { s.Tone(150, 0.08, 0.5, Wave.Sine, 80); s.Hit(0.1, 1900, 700, 0.35, Pass.Band, 2, 0.05); },
            ["door:slam"] = s =>
            {
                s.Tone(82, 0.2, 1, Wave.Sine, 38);
                s.Hit(0.14, 2200, 320, 0.8, Pass.Low, 0.8);
                s.Hit(0.25, 900, 500, 0.15, Pass.Band, 4, 0.12);
            },

            // Things in a scene.
            ["phone"] = s =>
            {
                foreach (var start in new[] { 0, 0.42 })
                    for (var i = 0; i < 6; i++) s.Tone(i % 2 == 1 ? 1180 : 940, 0.05, 0.16, Wave.Triangle, 0, start + i * 0.055);
            },
            ["fob"] = s =>
            {
                foreach (var start in new[] { 0, 0.4 })
                {
                    s.Tone(2050, 0.07, 0.3, Wave.Square, 2350, start);
                    s.Hit(0.05, 900, 300, 0.35, Pass.Low, 0.8, start + 0.02);
                }
            },
            ["trimmer"] = s =>
            {
                s.Tone(70, 0.18, 0.3, Wave.Sawtooth, 118);
                s.Tone(118, 0.75, 0.3, Wave.Sawtooth, 124, 0.18);
                s.Tone(122, 0.3, 0.22, Wave.Sawtooth, 45, 0.93);
                for (var i = 0; i < 16; i++) s.Hit(0.025, 3200, 2400, 0.22, Pass.Band, 2, 0.14 + i * 0.052);
            },
            ["breadKnock"] = s =>
            {
                foreach (var start in new[] { 0, 0.24 })
                {
                    s.Tone(310, 0.07, 0.5, Wave.Triangle, 190, start);
                    s.Hit(0.03, 2600, 900, 0.4, Pass.Band, 1.4, start);
                }
            },
            ["crinkle"] = s =>
            {
                foreach (var (start, len, vol) in new[] { (0, 0.09, 0.3), (0.13, 0.05, 0.2), (0.24, 0.12, 0.34), (0.42, 0.06, 0.18) })
                {
                    s.Hit(len, 5200, 3000, vol, Pass.Band, 0.9, start);
                    s.Hit(len * 0.4, 7600, 5200, vol * 0.6, Pass.High, 0.7, start + len * 0.5);
                }
            },
            ["squish"] = s =>
            {
                s.Hit(0.2, 520, 190, 0.6, Pass.Low, 3);
                foreach (var (start, hz, vol) in new[] { (0.06, 150, 0.3), (0.15, 215, 0.24), (0.22, 170, 0.26) })
                    s.Tone(hz, 0.06, vol, Wave.Sine, hz * 1.9, start);
                s.Hit(0.13, 260, 900, 0.42, Pass.Band, 4, 0.3);
                s.Tone(105, 0.12, 0.2, Wave.Triangle, 70, 0.3);
            },
            ["shopBell"] = s =>
            {
                foreach (var (start, vol) in new[] { (0, 0.24), (0.16, 0.15), (0.3, 0.09) })
                {
                    s.Tone(2093, 0.7, vol, Wave.Sine, 0, start);
                    s.Tone(5274, 0.35, vol * 0.4, Wave.Sine, 0, start);
                }
            },
            ["glass"] = s => { s.Hit(0.07, 5200, 2400, 0.7, Pass.Band, 1.2); s.GlassFalls(6, 0.4, 0.04, 0.05); },
            ["crate"] = s =>
            {
                s.Tone(105, 0.14, 0.8, Wave.Sine, 48);
                s.Hit(0.08, 1500, 400, 0.5, Pass.Low, 0.9);
                for (var i = 0; i < 4; i++) s.Hit(0.04, 4600, 2600, 0.16, Pass.Band, 5, 0.03 + i * 0.045);
            },
            ["fixed"] = s =>
            {
                for (var i = 0; i < 7; i++) s.Hit(0.025, 4200, 2600, 0.3, Pass.Band, 6, i * 0.05);
                s.Tone(160, 0.12, 0.6, Wave.Sine, 80, 0.48);
                s.Hit(0.06, 1300, 500, 0.5, Pass.Band, 1.2, 0.48);
            },
            ["strip"] = s => s.Rattle(),
            ["clatter"] = s => s.Rattle(),
            ["horn"] = s => { foreach (var f in new[] { 311, 370, 466 }) s.Tone(f, 1.6, 0.18, Wave.Sawtooth, f * 0.98); },
            ["alarm"] = s => // 16 seconds; has to stop with the call or the pause key
            {
                for (var i = 0; i < 30; i++) s.Tone(i % 2 == 1 ? 760 : 960, 0.42, 0.11, Wave.Square, 0, 0.9 + i * 0.5);
            },

            // Cars.
            ["tyre"] = s =>
            {
                s.Tone(110, 0.09, 0.9, Wave.Sine, 50);
                s.Hit(0.06, 3200, 900, 0.8, Pass.Band, 1.5);
                s.Hit(1.1, 5200, 2600, 0.22, Pass.High, 0.7, 0.05);
            },
            ["skid"] = s =>
            {
                s.Tone(1050, 1.5, 0.1, Wave.Sawtooth, 620);
                s.Tone(1390, 1.1, 0.06, Wave.Sawtooth, 760, 0.12);
                s.Hit(1.6, 2600, 1100, 0.3, Pass.Band, 1.4);
            },
            ["crash"] = s => // on top of the recorded carCrash at 0.8
            {
                s.Tone(70, 0.35, 1, Wave.Sine, 32);
                s.Hit(0.5, 900, 120, 1, Pass.Low, 0.8);
                s.Hit(0.9, 2600, 500, 0.5, Pass.Band, 0.9, 0.04);
                s.GlassFalls(9, 0.34, 0.15, 0.11);
                s.Tone(1320, 1.4, 0.07, Wave.Triangle, 1180, 0.5);
            },
            ["carGlass"] = s =>
            {
                s.Hit(0.05, 5200, 2400, 0.7, Pass.High, 0.8);
                for (var i = 0; i < 6; i++) s.Hit(0.05, 6400 - i * 300, 4200, 0.26 - i * 0.03, Pass.High, 2.2, 0.05 + i * 0.055);
            },
            ["emsBoom"] = s => // with `boom` and `boom:street` on top (boomSound.ts)
            {
                s.Hit(0.1, 3600, 500, 1, Pass.Low, 0.8);
                s.Hit(1.1, 1100, 55, 1.5, Pass.Low, 0.7, 0.01);
                s.Tone(105, 0.6, 1, Wave.Sine, 30);
                s.Hit(2.6, 260, 40, 0.7, Pass.Low, 0.7, 0.35);
                s.Tone(900, 1.9, 0.12, Wave.Sawtooth, 70, 0.35);
                var i = 0;
                foreach (var at in new[] { 0.85, 1.15, 1.5, 2.1 })
                {
                    s.Hit(0.09, 3200 - i * 500, 900, 0.45, Pass.Band, 3, at);
                    s.Tone(1300 - i * 170, 0.16, 0.12, Wave.Triangle, 700, at);
                    i++;
                }
                for (i = 0; i < 7; i++) s.Tone(520, 0.05, 0.08, Wave.Triangle, 430, 5 + 0.34 * (1 - Math.Pow(0.8, i)) * 3);
            },

            // Fire.
            ["fireUp"] = s =>
            {
                s.Tone(95, 0.55, 0.8, Wave.Sine, 32);
                s.Hit(0.7, 900, 160, 0.75, Pass.Low, 0.7);
                s.Hit(1.1, 420, 240, 0.35, Pass.Band, 0.6, 0.15);
            },
            ["fireOut"] = s => s.Hit(0.9, 4200, 1800, 0.16, Pass.High, 0.6),
            ["soaked"] = s => s.Hit(0.5, 2600, 500, 0.5, Pass.Band, 0.6), // a fireman's own soaking: 0.6 times as loud
            ["fireBurn"] = s =>
            {
                var flare = 0.85 + s.dice() * 0.3;
                s.Swell(260, Pass.Low, 0.6, 0.5 * flare);
                s.Swell(900, Pass.Band, 0.5, 0.5 * 0.55 * flare);
                for (var i = 0; i < 3; i++)
                    if (s.dice() < 0.6) s.Hit(0.03, 3800, 1800, 0.5, Pass.Band, 2.5, s.dice() * 0.25);
            },
            ["hydrant"] = s => { s.Swell(2600, Pass.Band, 0.5, 0.2); s.Swell(520, Pass.Band, 0.7, 0.16); },
            // One hose. Several are one sound in the middle of them, (0.6 + 0.2 x hoses) / 0.8 times as loud.
            ["hose"] = s => { s.Swell(3200, Pass.Band, 0.5, 0.16 * 0.8); s.Swell(700, Pass.Band, 0.7, 0.12 * 0.8); },
            ["hose:foam"] = s => s.Swell(5200, Pass.Band, 0.4, 0.14 * 0.8),
            ["hose:roof"] = s => s.Swell(180, Pass.Low, 0.7, 0.3), // the gun on the engine's roof, on top of `hose`
            // A burning tyre rolling by at 1 metre a second: the low half gets louder with its speed.
            ["burningTyre:low"] = s => s.Swell(260, Pass.Band, 0.8, 0.05),
            ["burningTyre:high"] = s => s.Swell(1100, Pass.Band, 0.5, 0.05),

            // Raccoons and the dog. Every seed is another animal.
            ["raccoon:chitter"] = s => s.Chitter(0.06),
            ["raccoon:chitterWild"] = s => s.Chitter(0.11),
            ["raccoon:rustle"] = s => s.Hit(0.12, 2200, 700, 0.04, Pass.Band, 0.8), // goes with every chitter
            ["raccoon:hurt"] = s => s.Scream(0.17, 0.34),
            ["raccoon:dead"] = s => s.Scream(0.13, 0.18),
            ["raccoon:bite"] = s => { s.Scream(0.2, 0.26); s.Hit(0.05, 1900, 500, 0.4, Pass.Band, 1.5); },
            ["raccoon:food"] = s =>
            {
                for (var i = 0; i < 14; i++) s.Hit(0.02, 4200, 2200, s.Between(0.05, 0.12), Pass.Band, 3, i * s.Between(0.015, 0.035));
            },
            ["splat"] = s => { s.Hit(0.1, 700, 120, 0.32); s.Tone(130, 0.1, 0.35, Wave.Sine, 45); },
            ["splat:burst"] = s =>
            {
                s.Hit(0.22, 900, 120, 0.5);
                s.Tone(95, 0.1, 0.35, Wave.Sine, 45);
                for (var i = 0; i < 4; i++) s.Hit(0.05, 1400, 300, 0.14, Pass.Low, 1, 0.14 + i * s.Between(0.05, 0.09));
            },
            ["k9:hurt"] = s => s.Yelp(3),
            ["k9:dead"] = s => s.Yelp(1),

            // Fleet services' drone.
            ["fleet:rotors"] = s => { s.Swell(420, Pass.Band, 5, 0.5); s.Swell(1150, Pass.Band, 7, 0.28); s.Swell(2600, Pass.Band, 0.8, 0.05); },
            ["fleet:weld"] = s => { for (var i = 0; i < 4; i++) s.Hit(0.05, 5200, 2400, 0.22, Pass.Band, 1.6, s.dice() * 0.24); },

            // The racing drone.
            ["fpv:swipe"] = s => { s.Hit(0.34, 1500, 380, 0.3, Pass.Band, 1.4); s.Tone(720, 0.3, 0.05, Wave.Sawtooth, 340); },
            ["fpv:bump"] = s =>
            {
                s.Hit(0.07, 3800, 900, 0.5, Pass.Band, 1.6);
                for (var i = 0; i < 4; i++) s.Hit(0.03, 5200, 3000, 0.22, Pass.Band, 3, 0.05 + i * 0.035);
            },
            ["fpv:dead"] = s => { s.Hit(0.07, 3800, 900, 0.5, Pass.Band, 1.6); s.Rattle(); s.Hit(0.5, 6500, 500, 0.4, Pass.High, 0.6, 0.04); },
            ["fpv:swat"] = s => s.Hit(0.14, 700, 120, 0.8),
            ["fpv:netEmpty"] = s => s.Hit(0.03, 2400, 1200, 0.25, Pass.Band, 4),
            ["fpv:net"] = s => { s.Hit(0.12, 900, 120, 0.8); s.Hit(0.3, 3200, 1200, 0.22, Pass.Band, 1.2, 0.05); },
            ["fpv:netHit"] = s =>
            {
                s.Hit(0.16, 500, 90, 0.8);
                for (var i = 0; i < 4; i++) s.Hit(0.05, 2600, 1500, 0.2, Pass.Band, 4, 0.04 + i * 0.05);
            },
            ["fpv:bonk"] = s =>
            {
                s.Tone(310, 0.16, 0.5, Wave.Sine, 170);
                s.Tone(640, 0.07, 0.25, Wave.Triangle, 420);
                s.Hit(0.05, 900, 300, 0.5, Pass.Band, 2);
            },
            ["fpv:pop"] = s =>
            {
                s.Tone(260, 0.09, 0.45, Wave.Sine, 720);
                s.Hit(0.05, 1800, 700, 0.4, Pass.Band, 2);
                for (var i = 0; i < 5; i++) s.Hit(0.05, 3000 - i * 300, 1500, 0.18, Pass.Band, 4, 0.08 + i * 0.06);
            },
            ["fpv:armed"] = s => s.Notes(0.11, 0.07, Wave.Square, 523, 659, 784),
            ["fpv:battery"] = s => s.Tone(1900, 0.07, 0.06, Wave.Square),

            // The swarm.
            ["swarm:hit"] = s => { s.Hit(0.05, 4200, 1800, 0.5, Pass.Band, 3); s.Tone(1500, 0.09, 0.2, Wave.Triangle, 700); },
            ["swarm:boom"] = s => s.SwarmBoom(1),
            ["swarm:boomBig"] = s => s.SwarmBoom(1.5), // the big kind
            ["swarm:boomScrap"] = s => s.SwarmBoom(0.45),
            ["swarm:boomTank"] = s => { s.SwarmBoom(1); s.Hit(1.2, 1800, 500, 0.4, Pass.Band, 0.8, 0.12); },
            ["swarm:boomMachine"] = s => { s.SwarmBoom(1); s.Tone(210, 0.7, 0.3, Wave.Triangle, 150, 0.03); }, // generator, chiller
            ["swarm:wave"] = s =>
            {
                for (var i = 0; i < 3; i++)
                {
                    s.Tone(620, 0.2, 0.09, Wave.Square, 620, i * 0.5);
                    s.Tone(465, 0.2, 0.09, Wave.Square, 465, i * 0.5 + 0.23);
                }
            },
            ["swarm:trialOver"] = s => s.Notes(0.13, 0.08, Wave.Triangle, 660, 520, 390, 260), // after wave 1
            ["swarm:clear"] = s => s.Notes(0.13, 0.08, Wave.Triangle, 523, 659, 784),
            ["swarm:supply"] = s => { s.Hit(0.06, 2600, 1400, 0.3, Pass.Band, 3); s.Hit(0.06, 1900, 900, 0.3, Pass.Band, 3, 0.12); },
            ["swarm:unplug"] = s => s.Tone(700, 1.5, 0.16, Wave.Sawtooth, 38),
            ["swarm:lost"] = s => { s.Tone(220, 2.6, 0.2, Wave.Sawtooth, 28); s.Hit(2.2, 700, 50, 0.4, Pass.Low, 0.7); },
            ["swarm:pass"] = s => { s.Hit(0.42, 2400, 420, 0.75, Pass.Band, 1.2); s.Tone(920, 0.4, 0.14, Wave.Sawtooth, 380); },
            ["swarm:dive"] = s =>
            {
                for (var n = 0; n < 4; n++) s.Tone(1650, 0.05, 0.22, Wave.Square, 1650, n * 0.12);
                s.Tone(420, 0.9, 0.2, Wave.Sawtooth, 1250, 0.6);
            },
            ["swarm:alarm"] = s => s.Tone(880, 0.12, 0.05, Wave.Square),
            ["swarm:generators"] = s => s.Swell(85, Pass.Low, 2, 0.5),
            ["swarm:deluge"] = s => s.Swell(1500, Pass.Band, 0.6, 0.35),
        };

        void Casing(double dur, double f0, double f1, double vol)
        {
            Hit(dur, f0, f1, vol, Pass.Band, 6);
            Hit(dur * 0.7, f0 * 0.9, f1, vol * 0.5, Pass.Band, 6, 0.09);
        }
        /// Glass coming down after a crack: `n` pieces, each a little softer, `gap` seconds apart.
        void GlassFalls(int n, double vol, double from, double gap)
        {
            for (var i = 0; i < n; i++) Hit(0.09, 6200 - i * 250, 3600, vol - i * 0.03, Pass.High, 2, from + i * gap + dice() * 0.05);
        }
        /// Steel on a hard floor.
        void Rattle() { for (var i = 0; i < 5; i++) Hit(0.05, 4200, 2200, 0.3 - i * 0.04, Pass.Band, 5, i * 0.06); }
        void Notes(double dur, double vol, Wave wave, params double[] hz)
        {
            for (var i = 0; i < hz.Length; i++) Tone(hz[i], dur, vol, wave, hz[i], i * 0.12);
        }
        void Chitter(double vol)
        {
            var f = Between(620, 980);
            var n = Math.Floor(Between(4, 9) + 0.5);
            for (var i = 0; i < n; i++)
            {
                Tone(f * Between(0.92, 1.1), 0.035, vol, Wave.Sawtooth, f * 0.7, i * 0.052);
                Hit(0.025, 2600, 1500, vol * 0.7, Pass.Band, 2, i * 0.052);
            }
        }
        void Scream(double vol, double lasts)
        {
            var f = Between(850, 1250);
            Tone(f, lasts, vol, Wave.Sawtooth, f * 0.5);
            Tone(f * 1.51, lasts * 0.8, vol * 0.5, Wave.Square, f * 0.8, 0.02);
            Hit(lasts * 0.9, 3400, 1200, vol * 0.9, Pass.Band, 1.6);
        }
        void Yelp(int cries)
        {
            var f = Between(980, 1180);
            for (var i = 0; i < cries; i++)
            {
                var from = i > 0 ? i * 0.24 + 0.1 : 0;
                var vol = i > 0 ? 0.09 : 0.2;
                Tone(f * (1 - i * 0.08), i > 0 ? 0.13 : 0.2, vol, Wave.Triangle, f * 0.52, from);
                Tone(f * 2.02 * (1 - i * 0.08), i > 0 ? 0.1 : 0.15, vol * 0.35, Wave.Sawtooth, f * 1.1, from);
                Hit(0.05, 2400, 1200, vol * 0.5, Pass.Band, 1.4, from);
            }
        }
        void SwarmBoom(double big)
        {
            Hit(0.09, 3000, 500, 0.7 * big, Pass.Low, 0.8);
            Hit(0.75 * big, 900, 60, 1.1 * big, Pass.Low, 0.7, 0.01);
            Tone(95, 0.4, 0.7 * big, Wave.Sine, 34);
        }

        // ---- what others call ----

        public static IEnumerable<string> Names => Book.Keys;
        /// Started again every `SwellS / 2` seconds while the thing goes on.
        public static readonly string[] Beats =
        {
            "fireBurn", "hydrant", "hose", "hose:foam", "hose:roof", "burningTyre:low", "burningTyre:high", "fleet:rotors",
            "swarm:generators", "swarm:deluge",
        };
        /// Made by <see cref="Loop"/>.
        public static readonly string[] Loops = { "squeal", "tripHum" };

        /// What a sound is made of. `dice`: numbers from 0 to 1.
        public static List<Part> Parts(string name, Func<double> dice)
        {
            var s = new MadeSounds(dice);
            Book[name](s);
            return s.parts;
        }

        /// One sound. The array peaks at 1 at most; `loud` is how many times louder than the array it should play
        /// (over 1 only for the big bangs).
        public static float[] Make(string name, out float loud, int seed = 1, int rate = 48000)
        {
            var dice = new Random(seed);
            return Whole(Parts(name, dice.NextDouble), dice, rate, out loud);
        }

        /// One swell of steady noise whose pitch follows something, one every quarter second (drones: fpvSound.ts,
        /// swarmSound.ts; a hose or a fire further away needs no other pitch, only another volume).
        public static float[] MakeSwell(double freq, Pass pass, double q, double vol, out float loud, int seed = 1, int rate = 48000)
        {
            var s = new MadeSounds(null);
            s.Swell(freq, pass, q, vol);
            return Whole(s.parts, new Random(seed), rate, out loud);
        }

        /// The racing drone's four props for one beat. `throttle` 0 to 1, `t` the call's clock. `mine`: through the goggles.
        public static float[] MakeProps(double throttle, double t, bool mine, out float loud, int seed = 1, int rate = 48000)
        {
            var s = new MadeSounds(null);
            var k = mine ? 0.34 : 0.8;
            var hz = 330 + throttle * 520;
            foreach (var (m, q, v) in new[] { (1, 14, 0.5), (1.03, 16, 0.4), (2.02, 14, 0.3), (4.1, 9, 0.14) })
                s.Swell(hz * m * (1 + Math.Sin(t * 2.7 + m) * 0.02), Pass.Band, q, v * k * (0.55 + throttle * 0.6));
            return Whole(s.parts, new Random(seed), rate, out loud);
        }

        /// Somebody else's horn (at the car, `near` = max(0, 1 - metres / 70), nothing past that). `rage`: leaning on it.
        /// Never more than three at once, nor two within a fifth of a second.
        public static float[] MakeTrafficHorn(bool rage, double near, out float loud, int seed = 1, int rate = 48000)
        {
            var dice = new Random(seed);
            var dur = rage ? 0.75 : 0.28 + dice.NextDouble() * 0.14;
            var pitch = 0.94 + dice.NextDouble() * 0.12;
            return Horn(rage, near, dur, pitch, rate, out loud);
        }

        static float[] Horn(bool rage, double near, double dur, double pitch, int rate, out float loud)
        {
            var o = new double[(int)((dur + 0.1) * rate)];
            var top = 0.16 * near * near + 0.01;
            var filter = new Filter(Pass.Low, 1, rate);
            filter.At(1900);
            double a = 0, b = 0;
            for (var i = 0; i < o.Length; i++)
            {
                var t = i / (double)rate;
                var g = t < 0.02 ? top * t / 0.02 : t < dur ? top : t < dur + 0.07 ? top + (0.0005 - top) * (t - dur) / 0.07 : 0.0005;
                var waver = rage ? 9 * Math.Sin(2 * Math.PI * 7 * t) : 0;
                double da = (420 * pitch + waver) / rate, db = (525 * pitch + waver) / rate;
                o[i] = filter.Next((Turn(Wave.Sawtooth, a, da) + Turn(Wave.Sawtooth, b, db)) * g);
                a = (a + da) % 1;
                b = (b + db) % 1;
            }
            return Level(o, out loud);
        }

        /// `squeal`: tyres sliding, at half speed; play it at volume 0 to 1 and pitch (0.82 + speed * 0.3) / 0.97.
        /// `tripHum`: the powder from the inside; volume is min(1, level) * 0.055.
        public static float[] Loop(string name, out float loud, int seed = 1, int rate = 48000)
        {
            var seconds = name == "squeal" ? 4 : 20;
            // The last half second is blended into the first, so the ends meet.
            int n = seconds * rate, over = rate / 2;
            var o = name == "squeal" ? Squeal(n + over, rate, new Random(seed)) : Hum(n + over, rate);
            var loop = new double[n];
            for (var i = 0; i < n; i++)
            {
                var x = i < over ? (i + 0.5) / over * Math.PI / 2 : 0;
                loop[i] = i < over ? o[i] * Math.Sin(x) + o[n + i] * Math.Cos(x) : o[i];
            }
            return Level(loop, out loud);
        }

        static double[] Squeal(int n, int rate, Random dice)
        {
            var o = new double[n];
            var white = Noise(dice, rate);
            var at = new[] { (820, 22, 3.2), (1130, 26, 2.6), (1690, 18, 1.2), (420, 1.2, 0.5) };
            for (var k = 0; k < at.Length; k++)
            {
                var (hz, q, vol) = at[k];
                var f = new Filter(Pass.Band, q, rate);
                for (var i = 0; i < n; i++)
                {
                    if (i % 16 == 0) f.At(hz * (0.97 + Math.Sin(i / (double)rate * (9 + k * 4)) * 0.03));
                    o[i] += f.Next(white[i % white.Length]) * vol;
                }
            }
            return o;
        }

        static double[] Hum(int n, int rate)
        {
            var o = new double[n];
            var hz = new[] { 98, 98.7, 146.4, 233.6 };
            var turn = new double[4];
            var f = new Filter(Pass.Low, 1, rate);
            for (var i = 0; i < n; i++)
            {
                var t = i / (double)rate;
                if (i % 16 == 0) f.At(620 + 320 * Math.Sin(2 * Math.PI * 0.13 * t));
                double sum = 0;
                for (var k = 0; k < 4; k++)
                {
                    var step = hz[k] * Math.Pow(2, (14 + k * 9) * Math.Sin(2 * Math.PI * (0.21 + k * 0.09) * t) / 1200) / rate;
                    sum += Turn(k < 2 ? Wave.Triangle : Wave.Sine, turn[k], step);
                    turn[k] = (turn[k] + step) % 1;
                }
                o[i] = f.Next(sum);
            }
            return o;
        }

        // ---- how they are worked out: the same sums as the browser's own ----

        static float[] Whole(List<Part> parts, Random dice, int rate, out float loud)
        {
            double end = 0;
            foreach (var p in parts) end = Math.Max(end, p.delay + p.dur + (p.kind == "swell" ? 0 : 0.05));
            var o = new double[(int)Math.Ceiling(end * rate)];
            var white = Noise(dice, rate);
            foreach (var p in parts) Add(o, p, white, dice, rate);
            return Level(o, out loud);
        }

        static double[] Noise(Random dice, int rate)
        {
            var white = new double[rate * 2];
            for (var i = 0; i < white.Length; i++) white[i] = dice.NextDouble() * 2 - 1;
            return white;
        }

        static float[] Level(double[] o, out float loud)
        {
            double peak = 1;
            foreach (var x in o) peak = Math.Max(peak, Math.Abs(x));
            var data = new float[o.Length];
            for (var i = 0; i < o.Length; i++) data[i] = (float)(o[i] / peak);
            loud = (float)peak;
            return data;
        }

        static void Add(double[] o, Part p, double[] white, Random dice, int rate)
        {
            var from = (int)Math.Ceiling(p.delay * rate);
            var n = (int)((p.dur + (p.kind == "swell" ? 0 : 0.05)) * rate);
            var tone = p.kind == "tone";
            double phase = 0, read = 0, speed = 1;
            Filter f = null;
            if (!tone)
            {
                f = new Filter(p.pass, p.q, rate);
                f.At(p.f0);
                if (p.kind == "hit") speed = 0.9 + dice.NextDouble() * 0.2;
                read = Math.Floor(dice.NextDouble() * (p.kind == "hit" ? 1 : 1.9) * rate);
            }
            var glide = p.f1 > 0 && p.f1 != p.f0;
            for (var i = 0; i < n && from + i < o.Length; i++)
            {
                var x = Math.Min(1, i / (p.dur * rate));
                var gain = p.kind == "swell" ? p.vol * Rise(x) : p.vol * Math.Pow(0.0005 / p.vol, x);
                double v;
                if (tone)
                {
                    var step = (glide ? p.f0 * Math.Pow(p.f1 / p.f0, x) : p.f0) / rate;
                    v = Turn(p.wave, phase, step);
                    phase = (phase + step) % 1;
                }
                else
                {
                    if (glide && i % 8 == 0) f.At(p.f0 * Math.Pow(p.f1 / p.f0, x));
                    var a = (int)read;
                    v = f.Next(white[a % white.Length] + (white[(a + 1) % white.Length] - white[a % white.Length]) * (read - a));
                    read += speed;
                }
                o[from + i] += v * gain;
            }
        }

        /// Up and down like half a sine wave, in 32 straight pieces.
        static double Rise(double x)
        {
            var k = x * 32;
            var i = Math.Min(31, (int)k);
            var a = Math.Sin(Math.PI * i / 32);
            return a + (Math.Sin(Math.PI * (i + 1) / 32) - a) * (k - i);
        }

        /// The browser draws its saws and squares so that their little overshoot just reaches 1.
        const double Edge = 0.848;

        /// One wave at `phase` (0 to 1), `step` further every sample. The corners are rounded so nothing whistles.
        internal static double Turn(Wave wave, double phase, double step)
        {
            switch (wave)
            {
                case Wave.Sine: return Math.Sin(2 * Math.PI * phase);
                case Wave.Triangle: return phase < 0.25 ? 4 * phase : phase < 0.75 ? 2 - 4 * phase : 4 * phase - 4;
                case Wave.Square: return Edge * ((phase < 0.5 ? 1 : -1) + Corner(phase, step) - Corner((phase + 0.5) % 1, step));
                default:
                    var p = (phase + 0.5) % 1;
                    return Edge * (2 * p - 1 - Corner(p, step));
            }
        }
        static double Corner(double p, double step)
        {
            if (p < step) { p /= step; return p + p - p * p - 1; }
            if (p > 1 - step) { p = (p - 1) / step; return p * p + p + p + 1; }
            return 0;
        }

        /// The browser's filter (Web Audio, "BiquadFilterNode"): for low and high pass the q is in decibels.
        internal sealed class Filter
        {
            readonly Pass pass;
            readonly double q, rate;
            double b0, b1, b2, a1, a2, x1, x2, y1, y2;
            public Filter(Pass pass, double q, double rate) { this.pass = pass; this.q = q; this.rate = rate; }

            public void At(double hz)
            {
                var w = 2 * Math.PI * Math.Min(hz, rate * 0.499) / rate;
                double cos = Math.Cos(w), alpha = Math.Sin(w) / 2 / (pass == Pass.Band ? q : Math.Pow(10, q / 20)), a0 = 1 + alpha;
                switch (pass)
                {
                    case Pass.Low: b1 = (1 - cos) / a0; b0 = b2 = b1 / 2; break;
                    case Pass.High: b1 = -(1 + cos) / a0; b0 = b2 = -b1 / 2; break;
                    default: b0 = alpha / a0; b1 = 0; b2 = -b0; break;
                }
                a1 = -2 * cos / a0;
                a2 = (1 - alpha) / a0;
            }
            public double Next(double x)
            {
                var y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
                x2 = x1; x1 = x; y2 = y1; y1 = y;
                return y;
            }
        }
    }
}
