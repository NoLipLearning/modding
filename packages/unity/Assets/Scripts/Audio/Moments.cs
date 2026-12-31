using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.GameSound
{
    /// Which sound goes with what happens, live and in the incident video alike. Each part has the name of the file it is in
    /// today's game (client/src/audio).
    public sealed partial class Moments
    {
        readonly Engine all;
        Sfx S => all.Sfx;
        public Moments(Engine all) => this.all = all;
        double R(double a, double b) => a + all.Random() * (b - a);

        // ---- sceneSound ----
        /// A stage direction of a scene's script.
        public void Scene(Happening e, V3? at = null)
        {
            // A jump ahead in the day is nobody pressing a button.
            if (e.cue == "camOff" && !string.IsNullOrEmpty(e.later)) return;
            if (e.cue == "camOff" || e.cue == "camOn") S.CamOff();
            else if (e.cue != "sound") return;
            else if (e.id == "phone") S.Phone(at);
            else if (e.id == "carDoor") S.Door(at, false, false);
            else if (e.id == "crinkle") S.Crinkle(at);
            else if (e.id == "squish") S.Squish(at);
        }

        // ---- smallSounds ----
        /// Something let go of, broken or got out of the trunk, a landing. `at`: where the one doing it is; null: your own hands.
        public void Small(Happening e, V3? at = null)
        {
            switch (e.type)
            {
                case "coneHit": S.Clatter(e.pos); break;
                case "drop": { var p = e.pos.Value; S.Clatter(new V3(p.x, 0.1, p.z)); break; }
                case "stripTaken": case "stripStowed": S.Clatter(at); break;
                case "trunkOpened": S.Door(at, false, true); break;
                case "longGun": S.Door(at, false, e.how == "taken"); break;
                case "hordeProp":
                    if (e.phase != "break") break;
                    if (e.kind == "bottle") S.Glass(at);
                    else S.Kick(at);
                    break;
                // The paddles: the same crackle as a taser.
                case "emsShock": S.Taser(e.at); break;
                case "mess": S.Kick(e.at); S.Clatter(e.at); break;
                case "carSkid": S.Skid(e.at); break;
                case "land": if (e.hard) S.Thud(at); break;
            }
        }
        /// Shot, struck or run through: somebody who dies of it is heard to, whoever they are.
        public void LastBreath(V3 at, long? pick = null) => S.Voice(new[] { "dying_groan" }, at, 0.9, 0.2, pick);
        /// How hard a crash is felt: 1 behind the wheel, less and less on foot nearby, 0 across the street.
        public static double CrashFelt(V3 at, V3 ear, bool inside) => inside ? 1 : Math.Max(0, 0.4 * (1 - V3.FarFlat(at, ear) / 12));

        // ---- boomSound ----
        /// An ambulance blowing up: the crack, the roar, a long low tail, its siren giving out, and bits of it coming down.
        public void Boom(Happening e)
        {
            if (e.type != "emsBoom") return;
            var d = S.Out(e.at);
            S.Hit(d, 0.1, 3600, 500, 1, Pass.Low, 0.8);
            S.Hit(d, 1.1, 1100, 55, 1.5, Pass.Low, 0.7, 0.01);
            S.Beep(d, 105, 0.6, 1, Wave.Sine, 30);
            S.Hit(d, 2.6, 260, 40, 0.7, Pass.Low, 0.7, 0.35);
            S.Beep(d, 900, 1.9, 0.12, Wave.Saw, 70, 0.35);
            S.Boom(e.at);
            // What went up comes down again, and the wheel is still going.
            var i = 0;
            foreach (var s in new[] { 0.85, 1.15, 1.5, 2.1 })
            {
                S.Hit(d, 0.09, 3200 - i * 500, 900, 0.45, Pass.Band, 3, s);
                S.Beep(d, 1300 - i * 170, 0.16, 0.12, Wave.Triangle, 700, s);
                i++;
            }
            for (i = 0; i < 7; i++) S.Beep(d, 520, 0.05, 0.08, Wave.Triangle, 430, 5 + 0.34 * (1 - Math.Pow(0.8, i)) * 3);
        }

        // ---- fistSound ----
        /// Seconds into an officer's wind-up when the arm comes round, so the air is heard just before the fist lands.
        const double ComesRound = 0.16;
        /// A punch: the arm through the air, then the fist if it finds somebody. `by`, `who`: where the two of them are; null: your
        /// own arm.
        public void Fist(Happening e, V3? by = null, V3? who = null)
        {
            if (e.phase == "windup")
            {
                // Theirs is a long tell with a grunt of its own: the air comes with the swing itself.
                if (e.by == "officer") S.Swing(by, ComesRound);
                return;
            }
            // On an officer it is heard with their own hit, which knows which officer it was.
            if (e.hit && e.target != "officer") S.Punch(who);
            else if (!e.hit && e.by != "officer") S.Swing(by);
        }

        // ---- shiftRadio ----
        public sealed class RadioLine { public string who, text, name, slot; public V3? at; }
        /// One line of the shift's radio: dispatch, your own replies, and things you notice as a caption only. `caption` is told who
        /// speaks, the words, and once it starts how long it sounds (null: it never did). `ear`: a passer-by further off is quieter.
        public void ShiftLine(RadioLine l, Action<string, string, Spoken> caption, V3? ear = null)
        {
            void Say(string who, string voice, double loud = 1, V3? at = null, string slot = null) =>
                all.Speech.Say(l.text, voice, false, loud, at, slot, s => caption(who, l.text, s));
            switch (l.who)
            {
                case "partner": Say("DALE", "civilian", slot: "dale"); break;
                case "sergeant": Say("SGT. DOZER", "dispatch", slot: "dozer"); break;
                case "local":
                    if (l.at is { } at) Say("PASSER-BY", "civilian", Math.Min(1, 6 / Math.Max(6, ear is { } e ? V3.FarFlat(at, e) : 0)), at, l.slot);
                    else Say((l.name ?? "Passer-by").ToUpperInvariant(), "civilian");
                    break;
                case "notice": caption("NOTICE", l.text, new Spoken { Seconds = 5.4 }); break;
                case "dispatch": Say("DISPATCH", "dispatch", slot: "dispatch"); break;
                default: Say("YOU", "officer"); break;
            }
        }

        // ---- carAudio ----
        /// How far the siren drops while anybody is talking: it never drowns a line.
        const double SirenUnder = 0.5;
        /// The speed of sound (m/s), and how much more than real the pitch bends as a car goes by.
        const double Speed = 343, Bend = 1.3;
        /// How loud sliding tyres are, and how far they drop while anybody is talking.
        const double Squeal = 0.11, SquealUnder = 0.45;

        /// Its back tyres slide over the road: the handbrake is on at speed, or the tail is out.
        public static bool TyresSlide(Car c) => Math.Abs(c.drift) > 0.14 && Math.Abs(c.speed) > 2.5 || c.hand && Math.Abs(c.speed) > 4;
        /// The pitch a car's siren has here: over 1 coming at you, under 1 going away.
        public static double PassingPitch(Car car, V3 ear)
        {
            double dx = car.pos.x - ear.x, dz = car.pos.z - ear.z, d = V3.Hypot(dx, dz);
            // In the car, or on top of it: it isn't coming or going.
            if (d < 1.5) return 1;
            var away = (dx * Math.Sin(car.yaw) + dz * Math.Cos(car.yaw)) / d * car.speed;
            return Speed / (Speed + Math.Max(-60, Math.Min(60, away)) * Bend);
        }
        /// Engines and sirens: the nearest car's engine, and the siren of the nearest car that has it on. With no cars, the idling
        /// engine of the call's parked car. `held`: the game is paused, so they all wait.
        public void Cars(V3 ear, IReadOnlyList<Car> cars, bool held = false)
        {
            if (held)
            {
                S.SetSiren(0);
                S.SetEngine(0);
                S.SetSqueal(0);
                return;
            }
            double Far(Car c) => V3.FarFlat(c.pos, ear);
            if (cars == null || cars.Count == 0)
            {
                S.SetSqueal(0);
                S.SetSiren(0);
                S.SetEngine(Math.Min(0.05, 0.05 / (1 + V3.Hypot(ear.x + 4.4, ear.z + 3) * 0.25)));
                return;
            }
            Car car = cars[0], loud = null, slider = null;
            foreach (var c in cars)
            {
                if (Far(c) < Far(car)) car = c;
                if (c.siren && (loud == null || Far(c) < Far(loud))) loud = c;
                if (TyresSlide(c) && (slider == null || Far(c) < Far(slider))) slider = c;
            }
            var rev = Math.Min(1, Math.Abs(car.speed) / 24);
            S.SetEngine(Math.Min(0.08, (0.05 + rev * 0.05) / (1 + Far(car) * 0.25)), rev);
            var talk = all.Clips.Count > 0;
            if (slider == null) S.SetSqueal(0);
            else S.SetSqueal((talk ? SquealUnder : 1) * Squeal * Math.Min(1, 0.35 + Math.Abs(slider.speed) / 14) / (1 + Far(slider) * 0.12), Math.Min(1, Math.Abs(slider.speed) / 20));
            if (loud == null) { S.SetSiren(0); return; }
            S.SetSiren((talk ? SirenUnder : 1) / (1 + Far(loud) * 0.08), new V3(loud.pos.x, loud.pos.y + 1.6, loud.pos.z), PassingPitch(loud, ear));
        }

        // ---- raccoonSounds: made on the spot ----
        double screamAt, nextChat;
        void Chitter(V3 at, double loud)
        {
            var d = S.Out(at);
            var f = R(620, 980);
            var n = V3.Round(R(4, 9));
            for (var i = 0; i < n; i++)
            {
                S.Beep(d, f * R(0.92, 1.1), 0.035, loud, Wave.Saw, f * 0.7, i * 0.052);
                S.Hit(d, 0.025, 2600, 1500, loud * 0.7, Pass.Band, 2, i * 0.052);
            }
        }
        void Scream(V3 at, double loud, double seconds)
        {
            var d = S.Out(at);
            var f = R(850, 1250);
            S.Beep(d, f, seconds, loud, Wave.Saw, f * 0.5);
            S.Beep(d, f * 1.51, seconds * 0.8, loud * 0.5, Wave.Square, f * 0.8, 0.02);
            S.Hit(d, seconds * 0.9, 3400, 1200, loud * 0.9, Pass.Band, 1.6);
        }
        void Splat(V3 at, bool big)
        {
            var d = S.Out(at);
            S.Hit(d, big ? 0.22 : 0.1, big ? 900 : 700, 120, big ? 0.5 : 0.32);
            S.Beep(d, big ? 95 : 130, 0.1, 0.35, Wave.Sine, 45);
            if (big) for (var i = 0; i < 4; i++) S.Hit(d, 0.05, 1400, 300, 0.14, Pass.Low, 1, 0.14 + i * R(0.05, 0.09));
        }
        /// The K9: one high cry, and a couple of smaller ones after it if he is still with us.
        void Yelp(V3 at, bool dead)
        {
            var d = S.Out(at);
            var f = R(980, 1180);
            for (var i = 0; i < (dead ? 1 : 3); i++)
            {
                double from = i > 0 ? i * 0.24 + 0.1 : 0, loud = i > 0 ? 0.09 : 0.2;
                S.Beep(d, f * (1 - i * 0.08), i > 0 ? 0.13 : 0.2, loud, Wave.Triangle, f * 0.52, from);
                S.Beep(d, f * 2.02 * (1 - i * 0.08), i > 0 ? 0.1 : 0.15, loud * 0.35, Wave.Saw, f * 1.1, from);
                S.Hit(d, 0.05, 2400, 1200, loud * 0.5, Pass.Band, 1.4, from);
            }
        }
        /// Many can die in one round, so only a few of them get to scream.
        public void Raccoon(Happening e)
        {
            var now = all.Wall;
            switch (e.type)
            {
                case "critterHit":
                    S.Note(e.dead ? "raccoon:dead" : "raccoon:hurt");
                    Splat(e.p.Value, e.burst);
                    if (e.body || !(now - screamAt > 0.12)) return;
                    screamAt = now;
                    Scream(e.p.Value, e.dead ? 0.13 : 0.17, e.dead ? 0.18 : 0.34);
                    break;
                case "k9Hit":
                    S.Note(e.dead ? "k9:dead" : e.body ? "k9:body" : "k9:hurt");
                    if (e.by != "taser") Splat(e.p.Value, false);
                    if (e.body || !(now - screamAt > 0.12)) return;
                    screamAt = now;
                    Yelp(e.p.Value, e.dead);
                    break;
                case "critterBite":
                    S.Note("raccoon:bite");
                    var at = new V3(e.at.Value.x, 0.7, e.at.Value.z);
                    Scream(at, 0.2, 0.26);
                    S.Hit(S.Out(at), 0.05, 1900, 500, 0.4, Pass.Band, 1.5);
                    break;
                case "critterWave": if (e.n == 1) S.Note("raccoon:flood"); break;
                case "critterFood":
                    S.Note("raccoon:food");
                    var d = S.Out(e.at);
                    for (var i = 0; i < 14; i++) { var loud = R(0.05, 0.12); S.Hit(d, 0.02, 4200, 2200, loud, Pass.Band, 3, i * R(0.015, 0.035)); }
                    break;
            }
        }
        /// When one of them is to be heard next, in seconds of the call: before that there is nothing to do for the crowd.
        public double NextChat => nextChat;
        /// The crowd of them: chatter from one of them, more of it the more there are. `up`: seven numbers for each.
        public void RaccoonChatter(IReadOnlyList<double> up, double t, V3 ear)
        {
            const int Stride = 7;
            if (up == null || up.Count == 0) return;
            if (t < nextChat && nextChat - t < 5) return;
            var n = up.Count / (double)Stride;
            var i = (int)Math.Floor(all.Random() * n) * Stride;
            var at = new V3(up[i + 1], 0.3, up[i + 3]);
            // Running, or winding up for a leap.
            var wild = up[i + 5] == 2 || up[i + 5] == 4;
            nextChat = t + R(0.5, 1.4) * (wild ? 0.5 : 1.6) * (n > 20 ? 0.6 : 1);
            if (V3.FarFlat(at, ear) > 22) return;
            Chitter(at, wild ? 0.11 : 0.06);
            S.Hit(S.Out(at), 0.12, 2200, 700, 0.04, Pass.Band, 0.8);
        }
    }

    /// A call's, or its video's, own sounds that go on from picture to picture.
    public sealed class Scenery
    {
        readonly Engine all;
        Sfx S => all.Sfx;
        /// The steady noises come in swells a quarter of a second apart that hand over to each other, so they stop by themselves with
        /// the call, the pause key or whatever makes them.
        double fireBeat = -1, fleetBeat = -1, fpvBeat = -1, swarmBeat = -1;
        public Scenery(Engine all) => this.all = all;
        static bool Beat(ref double last, double t)
        {
            var b = Math.Floor(t * 4);
            if (b == last) return false;
            last = b;
            return true;
        }

        // ---- fireSound: a fire and the fire department ----
        /// Screams with no words in them, by who it is: mostly fear, some effort, nobody dignified.
        static readonly string[] Screams = { "fear_squeal", "surrender_wail", "cuffed_tantrum", "pain_high_voice", "hit_yelp_sharp" };
        static readonly string[] Grunts = { "resist_grunt", "punch_effort", "fear_gasp", "pain_deep_man" };
        /// Heard this far off (m) before it starts to fade.
        const double Loud = 10;
        /// How long a hosed lens takes to clear (s).
        public const double WetSeconds = 4.5;
        /// They all shout at once, but no more of them than this.
        const int AtOnce = 3;
        public static string Yeller(int man) => man == 0 ? "FIRE CAPTAIN" : "FIREFIGHTER";
        List<double> busy = new List<double>();

        /// `call`: the call's id, which with somebody's name on it is their voice.
        public void Fire(Happening e, V3 ear, string call)
        {
            switch (e.type)
            {
                case "fire":
                    if (e.phase == "out") S.FireOut(e.at);
                    else S.FireUp(e.at);
                    break;
                case "soaked":
                    S.Note("soaked");
                    S.Hit(S.Out(new V3(e.at.Value.x, 1, e.at.Value.z)), 0.5, 2600, 500, e.man == null ? 0.5 : 0.3, Pass.Band, 0.6);
                    break;
                case "cough":
                {
                    // The one wearing the camera coughs right behind the microphone.
                    var own = e.who.StartsWith("officer", StringComparison.Ordinal) && V3.FarFlat(e.at.Value, ear) < 0.6;
                    var slot = e.who.StartsWith("fire:", StringComparison.Ordinal) ? "fire/" + e.who.Substring(5) : call + "/" + e.who;
                    S.Voice(new[] { "cough" }, own ? null : e.at, own ? 0.5 : 0.75, 0, VoiceTone.Pick(slot));
                    break;
                }
                case "yell":
                {
                    busy = busy.Where(t => t > e.t && t < e.t + 8).ToList();
                    if (busy.Count >= AtOnce) return;
                    busy.Add(e.t + e.dur);
                    // Somebody in the scene is saying something: they are still yelling, but behind it.
                    var loud = Math.Min(1, Loud / Math.Max(Loud, V3.FarFlat(e.at.Value, ear))) * (all.Speech.Talking ? 0.35 : 0.9);
                    var slot = VoiceTone.FireSlot(e.man ?? 0);
                    var words = !string.IsNullOrEmpty(e.words);
                    // Every word of theirs is yelled, also the ones without an exclamation mark.
                    var how = new Delivery { loud = Math.Max(VoiceTone.Shout, VoiceTone.Effort(e.words ?? "")) };
                    if (words && all.Clips.Play(e.words, "civilian", loud, 0, 1, e.at, 0, slot, null, how) != null) return;
                    // Not recorded yet, or no words in it.
                    var from = words ? Grunts : Screams;
                    S.Voice(new[] { from[(int)(V3.Round(e.t * 10) % from.Length)] }, e.at, loud * 0.8, 0, VoiceTone.Pick(slot));
                    break;
                }
            }
        }
        public void Fires(Around f)
        {
            if (!Beat(ref fireBeat, f.t)) return;
            if (f.fires != null) foreach (var x in f.fires) if (!x.own && x.@out == null) S.FireBurn(new V3(x.x, x.y + 0.5, x.z));
            // Rubber on tarmac, on fire.
            if (f.tyres != null) foreach (var o in f.tyres)
            {
                var d = S.Out(new V3(o.x, 0.4, o.z));
                S.Swell(d, 260, Pass.Band, 0.8, 0.05 * o.speed);
                S.Swell(d, 1100, Pass.Band, 0.5, 0.05);
            }
            // A hydrant that has lost its top spouts for a while.
            if (f.mess != null) foreach (var h in f.mess)
            {
                if (h.kind != "hydrant" || !(h.age < 75)) continue;
                var d = S.Out(new V3(h.x, 1.5, h.z));
                S.Swell(d, 2600, Pass.Band, 0.5, 0.2);
                S.Swell(d, 520, Pass.Band, 0.7, 0.16);
            }
            if (f.jets == null || f.jets.Count == 0) return;
            // One hiss for all the hoses, where they are between them.
            var mid = new V3(0, 1, 0);
            foreach (var j in f.jets)
            {
                mid.x += j.x / f.jets.Count;
                mid.z += j.z / f.jets.Count;
            }
            var to = S.Out(mid);
            var k = 0.6 + 0.2 * f.jets.Count;
            // The gun on the roof roars; foam only fizzes.
            if (f.jets.Any(j => j.man >= 20)) S.Swell(to, 180, Pass.Low, 0.7, 0.3);
            if (f.foamy) { S.Swell(to, 5200, Pass.Band, 0.4, 0.14 * k); return; }
            S.Swell(to, 3200, Pass.Band, 0.5, 0.16 * k);
            S.Swell(to, 700, Pass.Band, 0.7, 0.12 * k);
        }

        // ---- fleetSound: fleet services' drone ----
        public void Fleet(Happening e, bool mine)
        {
            if (e.type == "crateDown") S.Crate(new V3(e.at.Value.x, 0.2, e.at.Value.z));
            else if (e.type == "cruiserFixed") S.Fixed(new V3(e.at.Value.x, 1, e.at.Value.z));
            else if (e.type == "ammoTaken" && mine) S.StockUp();
        }
        public void Fleet(Around f)
        {
            if (!Beat(ref fleetBeat, f.t) || f.fleet == null) return;
            foreach (var n in f.fleet)
            {
                var d = S.Out(n.pos);
                // Four rotors never quite in tune with each other.
                var wob = 1 + Math.Sin(f.t * 2.7) * 0.04;
                S.Swell(d, 420 * wob, Pass.Band, 5, 0.5);
                S.Swell(d, 1150 * wob, Pass.Band, 7, 0.28);
                S.Swell(d, 2600, Pass.Band, 0.8, 0.05);
                // The welder.
                if (n.fixing != null && Math.Sin(f.t * 5.3) > -0.75) for (var i = 0; i < 4; i++) S.Hit(d, 0.05, 5200, 2400, 0.22, Pass.Band, 1.6, all.Random() * 0.24);
            }
        }

        // ---- fpvSound: the racing drones ----
        double warned = -1;
        /// `me`: whose ears these are (an officer's number).
        public void Fpv(Happening e, int me)
        {
            var mine = (e.oi ?? 0) == me;
            Node d;
            switch (e.type)
            {
                case "fpvSwipe":
                    // Somebody else's: only that one's props are heard, from where they are.
                    if (!mine) return;
                    // The props going past an ear.
                    d = S.Out(null);
                    S.Hit(d, 0.34, 1500, 380, 0.3, Pass.Band, 1.4);
                    S.Beep(d, 720, 0.3, 0.05, Wave.Saw, 340);
                    break;
                case "fpvBump":
                    d = S.Out(e.at);
                    S.Hit(d, 0.07, 3800, 900, 0.5, Pass.Band, 1.6);
                    if (e.dead)
                    {
                        S.Clatter(e.at);
                        S.Hit(d, 0.5, 6500, 500, 0.4, Pass.High, 0.6, 0.04);
                    }
                    else for (var i = 0; i < 4; i++) S.Hit(d, 0.03, 5200, 3000, 0.22, Pass.Band, 3, 0.05 + i * 0.035);
                    break;
                case "fpvSwat": S.Hit(S.Out(e.at), 0.14, 700, 120, 0.8); break;
                case "fpvNet":
                    if (e.left < 0 && !mine) return;
                    d = S.Out(e.at);
                    if (e.left < 0) S.Hit(d, 0.03, 2400, 1200, 0.25, Pass.Band, 4);
                    else if (e.si == null)
                    {
                        // Gas thump, then the cord paying out.
                        S.Hit(d, 0.12, 900, 120, 0.8);
                        S.Hit(d, 0.3, 3200, 1200, 0.22, Pass.Band, 1.2, 0.05);
                    }
                    else
                    {
                        S.Hit(d, 0.16, 500, 90, 0.8);
                        for (var i = 0; i < 4; i++) S.Hit(d, 0.05, 2600, 1500, 0.2, Pass.Band, 4, 0.04 + i * 0.05);
                    }
                    break;
                case "fpvBonk":
                    // Two heads, one hollow knock.
                    d = S.Out(e.at);
                    S.Beep(d, 310, 0.16, 0.5, Wave.Sine, 170);
                    S.Beep(d, 640, 0.07, 0.25, Wave.Triangle, 420);
                    S.Hit(d, 0.05, 900, 300, 0.5, Pass.Band, 2);
                    break;
                case "fpvPop":
                    // A cork, then the cords going past.
                    d = S.Out(e.at);
                    S.Beep(d, 260, 0.09, 0.45, Wave.Sine, 720);
                    S.Hit(d, 0.05, 1800, 700, 0.4, Pass.Band, 2);
                    for (var i = 0; i < 5; i++) S.Hit(d, 0.05, 3000 - i * 300, 1500, 0.18, Pass.Band, 4, 0.08 + i * 0.06);
                    break;
                case "fpvPhase":
                    // The three notes the motors play when they are armed.
                    if (e.to == "fly" || e.to == "spare" && mine) Notes(0.11, 0.07, Wave.Square, 523, 659, 784);
                    break;
            }
        }
        /// Notes one after the other, 0.12 s apart.
        void Notes(double each, double loud, Wave wave, params double[] notes)
        {
            var d = S.Out(null);
            for (var i = 0; i < notes.Length; i++) S.Beep(d, notes[i], each, loud, wave, notes[i], i * 0.12);
        }
        static readonly (double m, double q, double v)[] Whine = { (1, 14, 0.5), (1.03, 16, 0.4), (2.02, 14, 0.3), (4.1, 9, 0.14) };
        /// Four small props scream higher with the throttle; from inside the goggles it is right in the ears, and the wind comes up
        /// with speed. `flown`: whose drone the picture comes from; -1: nobody's.
        public void Fpv(Around f, int flown)
        {
            if (!Beat(ref fpvBeat, f.t) || f.fpv == null) return;
            var first = f.fpv;
            void Props(Around.Flight n, bool mine)
            {
                if (n.off || n.dead || n.throttle <= 0.03) return;
                var d = S.Out(mine ? (V3?)null : n.pos);
                double k = mine ? 0.34 : 0.8, hz = 330 + n.throttle * 520;
                foreach (var (m, q, v) in Whine) S.Swell(d, hz * m * (1 + Math.Sin(f.t * 2.7 + m) * 0.02), Pass.Band, q, v * k * (0.55 + n.throttle * 0.6));
            }
            // The first flight is one drone's.
            var tour = first.phase == "tour";
            Props(first, tour ? flown >= 0 : flown == 0);
            if (!tour && first.wing != null) for (var i = 0; i < first.wing.Count; i++) Props(first.wing[i], i + 1 == flown);
            if (flown < 0) return;
            var own = !tour && flown > 0 && first.wing != null && flown <= first.wing.Count ? first.wing[flown - 1] : first;
            var to = S.Out(null);
            S.Swell(to, 500 + own.speed * 45, Pass.Low, 0.6, Math.Min(0.16, own.speed * 0.009));
            if (own.snow > 0.12) S.Swell(to, 3400, Pass.High, 0.5, own.snow * 0.1);
            // The battery beeps at the pilot, faster toward the end.
            if (first.phase != "fly" || first.battery > 0.2) return;
            if (fpvBeat % (first.battery < 0.08 ? 2 : 4) == 0 && fpvBeat != warned) S.Beep(to, 1900, 0.07, 0.06, Wave.Square);
            warned = fpvBeat;
        }

        // ---- swarmSound ----
        /// When each one was last heard going past, by id; which ones were heard diving; how many the free trial has found.
        readonly Dictionary<double, double> passed = new Dictionary<double, double>();
        readonly HashSet<double> dived = new HashSet<double>();
        int locks;
        public void Swarm(Happening e)
        {
            Node d;
            switch (e.type)
            {
                case "swarmHit":
                    d = S.Out(e.p);
                    S.Hit(d, 0.05, 4200, 1800, 0.5, Pass.Band, 3);
                    S.Beep(d, 1500, 0.09, 0.2, Wave.Triangle, 700);
                    if (e.dead) S.Clatter(e.p);
                    break;
                case "swarmBoom":
                    d = S.Out(e.at);
                    var big = e.what == "scrap" ? 0.45 : e.kind == "2" ? 1.5 : 1;
                    S.Hit(d, 0.09, 3000, 500, 0.7 * big, Pass.Low, 0.8);
                    S.Hit(d, 0.75 * big, 900, 60, 1.1 * big, Pass.Low, 0.7, 0.01);
                    S.Beep(d, 95, 0.4, 0.7 * big, Wave.Sine, 34);
                    if (e.what == "tank") S.Hit(d, 1.2, 1800, 500, 0.4, Pass.Band, 0.8, 0.12);
                    if (e.what == "generator" || e.what == "chiller") S.Beep(d, 210, 0.7, 0.3, Wave.Triangle, 150, 0.03);
                    break;
                case "swarmWave":
                    locks = 0;
                    passed.Clear();
                    dived.Clear();
                    // The site's own alarm, which was the cheapest one.
                    d = S.Out(null);
                    for (var i = 0; i < 3; i++)
                    {
                        S.Beep(d, 620, 0.2, 0.09, Wave.Square, 620, i * 0.5);
                        S.Beep(d, 465, 0.2, 0.09, Wave.Square, 465, i * 0.5 + 0.23);
                    }
                    break;
                case "swarmClear":
                    // The trial ends the way software does.
                    if (e.n == 1) Notes(0.13, 0.08, Wave.Triangle, 660, 520, 390, 260);
                    else Notes(0.13, 0.08, Wave.Triangle, 523, 659, 784);
                    break;
                case "swarmSupply":
                    if ((e.oi ?? 0) != 0) break;
                    S.Hit(S.Out(null), 0.06, 2600, 1400, 0.3, Pass.Band, 3);
                    S.Hit(S.Out(null), 0.06, 1900, 900, 0.3, Pass.Band, 3, 0.12);
                    break;
                // Somebody pulled the plug on a very large computer.
                case "swarmUnplug": S.Beep(S.Out(null), 700, 1.5, 0.16, Wave.Saw, 38); break;
                case "swarmEnd":
                    if (e.held) break;
                    S.Beep(S.Out(null), 220, 2.6, 0.2, Wave.Saw, 28);
                    S.Hit(S.Out(null), 2.2, 700, 50, 0.4, Pass.Low, 0.7);
                    break;
            }
        }
        static readonly double[] Buzz = { 410, 230, 128 };
        /// The closest few buzz (higher coming at you, lower going away), one going overhead rips past, and one that is about to dive
        /// beeps and then howls.
        public void Swarm(Around f, V3 ear)
        {
            var k = f.swarm;
            if (k == null) return;
            var near = new List<(double d, double close, int kind, V3 at)>();
            for (var i = 0; i + 9 <= k.list.Length; i += 10)
            {
                double id = k.list[i], st = k.list[i + 8];
                var kind = (int)k.list[i + 1];
                if (kind == 3 || st == 6) continue;
                var at = new V3(k.list[i + 2], k.list[i + 3], k.list[i + 4]);
                double vx = k.list[i + 5], vy = k.list[i + 6], vz = k.list[i + 7];
                double dx = ear.x - at.x, dy = ear.y - at.y, dz = ear.z - at.z, d = V3.Hypot(dx, dy, dz);
                if (d == 0) d = 1;
                near.Add((d, (vx * dx + vy * dy + vz * dz) / d, kind, at));
                if (kind == 0 && d < 8 && f.t - (passed.TryGetValue(id, out var last) ? last : -9) > 1.6 && V3.Hypot(vx, vz) > 12)
                {
                    passed[id] = f.t;
                    var o = S.Out(at);
                    S.Hit(o, 0.42, 2400, 420, 0.75, Pass.Band, 1.2);
                    S.Beep(o, 920, 0.4, 0.14, Wave.Saw, 380);
                }
                if (st == 3 && d < 60 && dived.Add(id))
                {
                    for (var n = 0; n < 4; n++) S.Beep(S.Out(at), 1650, 0.05, 0.22, Wave.Square, 1650, n * 0.12);
                    S.Beep(S.Out(at), 420, 0.9, 0.2, Wave.Saw, 1250, 0.6);
                }
            }
            // The free trial finds them one by one, and is very proud of it.
            if (k.phase == "wave" && k.n == 1)
            {
                var n = (int)Math.Min(6, Math.Floor((f.t - k.at - 1) / 0.42));
                if (n > locks)
                {
                    locks = n;
                    S.Beep(S.Out(null), 1180 + n * 90, 0.06, 0.07, Wave.Square);
                }
            }
            if (!Beat(ref swarmBeat, f.t)) return;
            var rank = 0;
            foreach (var n in near.OrderBy(n => n.d).Take(5))
            {
                var o = S.Out(n.at);
                var hz = Buzz[n.kind] * (1 + Math.Max(-0.35, Math.Min(0.45, n.close / 55)));
                S.Swell(o, hz, Pass.Band, 14, 0.75 - rank * 0.1);
                S.Swell(o, hz * 2.03, Pass.Band, 13, 0.42 - rank * 0.06);
                if (n.d < 25) S.Swell(o, hz * 4.1, Pass.Band, 8, 0.18);
                rank++;
            }
            if (k.gens) S.Swell(S.Out(new V3(23.5, 2, -3)), 85, Pass.Low, 2, 0.5);
            if (k.deluge) S.Swell(S.Out(new V3(-20, 9, -12)), 1500, Pass.Band, 0.6, 0.35);
            if (k.phase == "wave" && k.hp <= 25 && swarmBeat % 4 == 0) S.Beep(S.Out(null), 880, 0.12, 0.05, Wave.Square);
        }

        // ---- pieceSounds: things of the scene an act changes ----
        readonly Dictionary<string, double> heard = new Dictionary<string, double>(), burnt = new Dictionary<string, double>();
        /// Each change sounds once, and nothing that was already so when the call (or the video) started makes a noise.
        public void Pieces(IReadOnlyList<Piece> props, IReadOnlyDictionary<string, PieceState> state, double t)
        {
            if (state == null) { heard.Clear(); return; }
            foreach (var kv in state)
            {
                var (id, s) = (kv.Key, kv.Value);
                var p = props?.FirstOrDefault(x => x.id == id);
                var fresh = Math.Abs(t - s.t) <= 0.5;
                var known = heard.TryGetValue(id, out var was) && was == s.t;
                var fire = p?.model == "groundFire" ? p : props?.FirstOrDefault(x => x.id == id && x.model == "groundFire");
                if (fire != null)
                {
                    var lit = s.set != "gone" && s.set != "out";
                    var beat = Math.Floor(t * 4);
                    if (lit && !(burnt.TryGetValue(id, out var b) && b == beat)) S.FireBurn(fire.pos);
                    burnt[id] = beat;
                    if (!known && fresh && s.set != "gone")
                    {
                        if (lit) S.FireUp(fire.pos);
                        else S.FireOut(fire.pos);
                    }
                }
                if (known) continue;
                heard[id] = s.t;
                if (!fresh || p == null) continue;
                // Something happened there that is heard more than seen.
                if (s.set == "buzz") S.Trimmer(p.pos);
                else if (s.set == "knock") S.BreadKnock(p.pos);
                else if (s.set == "bell") S.ShopBell(p.pos);
                switch (p.model)
                {
                    // On a timer: it beeps, then the bolts and the heavy door.
                    case "bankVault": if (s.set == "open") { S.Fob(p.pos); S.Door(p.pos, true, true); } break;
                    // A bang and a long hiss.
                    case "dyeBag": if (s.set == "burst") { S.Boom(p.pos); S.FireOut(p.pos); } break;
                    // A lid that was stuck, and two pounds of powder.
                    case "pinkCase": if (s.set == "open") { S.BreadKnock(p.pos); S.FireOut(p.pos); } break;
                    case "parkedCar":
                        if (s.set == "flash") S.Fob(p.pos);
                        else if (s.set == "shut") S.Door(p.pos, false, false);
                        break;
                }
            }
        }

        // ---- pieceMusic: loud music at a call ----
        /// How loud a party is a couple of metres from its speaker, and how far it dips under speech.
        const double Party = 0.5, PartyUnder = 0.3;
        /// At this distance (m) it is half as loud.
        const double PartyRef = 3;
        Clip song;
        bool asked;
        (Source src, Filter low, Gain gain)? party;
        public void StopMusic()
        {
            if (!(party is { } p)) return;
            p.src.Stop();
            p.gain.Out();
            party = null;
            S.NoteOnly("music:off");
        }
        /// One song, over and over, from the speaker in the scene, which an act turns off and on. Walls and shut doors take the top off
        /// it, as they do for voices. `held`: the game is paused, and the song with it.
        public void Music(Piece speaker, IReadOnlyDictionary<string, PieceState> state, V3 ear, bool held = false)
        {
            var set = speaker != null && state != null && state.TryGetValue(speaker.id, out var s) ? s.set : null;
            if (speaker == null || set == "off" || set == "gone" || S.Graph == null) { StopMusic(); return; }
            if (!asked)
            {
                asked = true;
                all.Samples.When("radio_lounge", c => song = c);
            }
            var d = S.Desk;
            if (party == null)
            {
                if (song == null) return;
                var src = d.Source();
                src.Clip = song;
                src.Loop = true;
                var low = d.Filter();
                low.Pass = Pass.Low;
                var gain = d.Gain(0);
                src.To(low).To(gain).To(S.W.Bus);
                src.Start();
                party = (src, low, gain);
                S.NoteOnly("music:on");
            }
            var h = all.Acoustics.At("music", new V3(speaker.pos.x, 1, speaker.pos.z));
            var level = (held ? 0 : Party) * S.Volumes.music * h.Gain * (PartyRef / (PartyRef + V3.FarFlat(speaker.pos, ear))) * (all.Clips.Count > 0 ? PartyUnder : 1);
            party.Value.gain.Level.Toward(level, d.Now, 0.08);
            party.Value.low.Pitch.Toward(h.Cutoff == 0 ? 16000 : h.Cutoff, d.Now, 0.08);
        }
        /// The speaker among a scene's pieces, if there is one.
        public static Piece Speaker(IEnumerable<Piece> props)
        {
            var p = props?.FirstOrDefault(x => x.model == "speaker");
            return string.IsNullOrEmpty(p?.id) ? null : p;
        }

        // ---- bodyFalls and fallSurface: a body hitting the ground ----
        /// A body that was coming down at least this fast (m/s) and is down to this has met the ground.
        const double Coming = 1, Stopped = 0.45;
        /// They are read this often at most (s): between two steps of the game they stand still. A longer gap than the other is a jump
        /// in the recording: nothing fell meanwhile.
        const double Step = 1 / 31.0, Gap = 0.5;
        /// One body lands once in this long, and no more than this many in one step.
        const double Again = 0.8;
        const int BodiesAtOnce = 3;
        sealed class Seen { public double Neck, Hips, Fell, Heard = double.NegativeInfinity; }
        Dictionary<string, Seen> bodies = new Dictionary<string, Seen>();
        double lastFall = double.NaN;

        /// Everybody who is falling or down is watched, at the moment the picture shows it, so no kind of person and no way of going
        /// down can be left out. `ground`: what the level has to land on (null: nothing but ground).
        public void Falls(double t, IEnumerable<Falling> down, Ground ground, IReadOnlyList<Car> cars)
        {
            var dt = t - lastFall;
            if (dt >= 0 && dt < Step) return;
            var jumped = !(dt > 0 && dt < Gap);
            lastFall = t;
            var next = new Dictionary<string, Seen>();
            var now = 0;
            foreach (var b in down)
            {
                Seen was = null;
                if (!jumped) bodies.TryGetValue(b.id, out was);
                var s = next[b.id] = new Seen { Neck = b.neck, Hips = b.hips.y };
                if (was == null) continue;
                (s.Fell, s.Heard) = (was.Fell, was.Heard);
                var speed = Math.Max(was.Neck - b.neck, was.Hips - b.hips.y) / dt;
                s.Fell = Math.Max(s.Fell, speed);
                if (s.Fell < Coming || speed > Stopped) continue;
                s.Fell = 0;
                if (t - s.Heard < Again || ++now > BodiesAtOnce) continue;
                s.Heard = t;
                S.Fall(Ground.Under(ground, b.hips, cars), b.hips);
            }
            bodies = next;
        }
    }

    /// Everything in a level that isn't plain ground to land on.
    public sealed class Ground
    {
        public sealed class Block { public string tag; public V3 center, half; }
        public sealed class Area { public double minX, maxX, minZ, maxZ; }
        public sealed class Edge { public string kind; public Area area; }
        struct Thing { public double MinX, MaxX, MinZ, MaxZ, Floor, Top; public FallOn On; }
        /// What a thing sounds like with somebody landing on it or against it, by its tag.
        static readonly Dictionary<string, FallOn> Sounds = new Dictionary<string, FallOn>
        {
            ["bin"] = FallOn.Bin, ["trashcan"] = FallOn.Bin, ["car"] = FallOn.Car, ["pump"] = FallOn.Car, ["wagon"] = FallOn.Car, ["fence"] = FallOn.Fence,
        };
        /// How far from a body's hips a thing can be and still be what they hit (m).
        const double Reach = 0.45;
        /// A car on the move: half its length and width, and how high the hood is. Lying beside one is just the road.
        const double CarLong = 2.25, CarWide = 0.95, Hood = 0.55;
        readonly List<Thing> things = new List<Thing>();

        /// The level's solid things and its edges (water, piers).
        public Ground(IEnumerable<Block> blocks, IEnumerable<Edge> edges)
        {
            foreach (var b in blocks)
                if (Sounds.TryGetValue(b.tag ?? "", out var on))
                    things.Add(new Thing { MinX = b.center.x - b.half.x, MaxX = b.center.x + b.half.x, MinZ = b.center.z - b.half.z, MaxZ = b.center.z + b.half.z, Floor = b.center.y - b.half.y, Top = b.center.y + b.half.y, On = on });
            Thing Flat(Area a, FallOn on) => new Thing { MinX = a.minX, MaxX = a.maxX, MinZ = a.minZ, MaxZ = a.maxZ, On = on };
            foreach (var e in edges) if (e.kind == "water" && e.area != null) things.Add(Flat(e.area, FallOn.Water));
            // The pier and the boardwalk stand over it: those are boards.
            foreach (var e in edges) if ((e.kind == "pier" || e.kind == "boardwalk") && e.area != null) things.Insert(0, Flat(e.area, FallOn.Ground));
        }

        /// What somebody whose hips came to rest at `at` landed on or against.
        public static FallOn Under(Ground level, V3 at, IReadOnlyList<Car> cars)
        {
            if (cars != null) foreach (var c in cars)
            {
                double dx = at.x - c.pos.x, dz = at.z - c.pos.z, sin = Math.Sin(c.yaw), cos = Math.Cos(c.yaw);
                if (Math.Abs(dx * sin + dz * cos) < CarLong && Math.Abs(dx * cos - dz * sin) < CarWide && at.y > c.pos.y + Hood) return FallOn.Car;
            }
            var best = FallOn.Ground;
            if (level == null) return best;
            var near = Reach;
            foreach (var s in level.things)
            {
                // In the water means in it: the boards beside it are dry. Everything else is hit from beside or above.
                if (s.On == FallOn.Water || s.On == FallOn.Ground)
                {
                    if (at.x > s.MinX && at.x < s.MaxX && at.z > s.MinZ && at.z < s.MaxZ && at.y < 0.2) return s.On;
                    continue;
                }
                if (at.y > s.Top + 0.6 || s.On == FallOn.Car && at.y < s.Floor + Hood) continue;
                var d = V3.Hypot(Math.Max(Math.Max(s.MinX - at.x, 0), at.x - s.MaxX), Math.Max(Math.Max(s.MinZ - at.z, 0), at.z - s.MaxZ));
                if (d >= near) continue;
                near = d;
                best = s.On;
            }
            return best;
        }
    }

    /// The patrol car's radio station, KPLD. The rules say whether it is on; what plays comes from the shift's clock and seed, so
    /// everyone in the car hears the same. Songs go through a small, boxy speaker; ads are read by the narrator, who `readAd` asks.
    /// Today's game: audio/carRadio.ts and sim/src/carRadio.ts.
    public sealed class CarRadio
    {
        /// How loud it sits under everything else, and how far it dips while anyone is talking.
        const double Level = 0.32, Under = 0.25;
        /// One block: this many seconds of a song, then an ad.
        const double Block = 60, Song = 44;
        static readonly string[] Songs = { "lounge", "oldies" };
        /// Fictional businesses only.
        public static readonly string[][] Ads =
        {
            new[]
            {
                "Honest Dale's Used Cars. Every car has a story, and Dale will not be telling it.",
                "No credit? No problem. No brakes? We'll talk. Honest Dale's, on Route 9.",
            },
            new[]
            {
                "The Alibi Inn. Wherever you were tonight, you were here with us.",
                "Two-for-one wings until close, and our bartender saw nothing. The Alibi Inn.",
            },
            new[]
            {
                "Arrested? Accused? Merely nearby? Call Gary Pruitt, Attorney at Law.",
                "Gary Pruitt. He went to a law school. One eight hundred, not guilty.",
            },
            new[]
            {
                "A message from the Maple Ridge Homeowners Association. Your lawn is too long. We have measured it.",
                "The HOA. Watching, so you can relax. Please do not relax on the lawn.",
            },
            new[]
            {
                "This is KPLD, the station that is legally required to be on in this vehicle.",
                "Proud sponsor of the Paid Leave PD. Drive safe, or at least drive away.",
            },
        };

        readonly Engine all;
        readonly Action<string> readAd;
        readonly Dictionary<string, Clip> clips = new Dictionary<string, Clip>();
        bool loaded;
        (string key, Source src, Gain gain)? song;
        double adBlock = -1;
        /// What is playing, for checks: the song and block, "ad:n", or nothing.
        public string Now { get; private set; } = "";
        public CarRadio(Engine all, Action<string> readAd) => (this.all, this.readAd) = (all, readAd);

        void StopSong()
        {
            if (!(song is { } s)) return;
            s.src.Stop();
            s.gain.Out();
            song = null;
        }
        public void Stop() { StopSong(); Now = ""; }

        /// What the station plays `t` seconds into a shift: which song or ad, and how far in.
        public static (string song, int ad, double block, double at) At(double seed, double t)
        {
            var block = Math.Floor(Math.Max(0, t) / Block);
            var at = Math.Max(0, t) - block * Block;
            var mix = Math.Abs((double)unchecked((int)(uint)(long)((seed * 31 + block * 17) % 4294967296.0)));
            return at < Song ? (Songs[(int)(mix % Songs.Length)], -1, block, at) : (null, (int)(mix % Ads.Length), block, at - Song);
        }

        /// `t`: seconds into the shift. `held`: the game is paused, and the radio with it.
        public void Update(double seed, double t, bool on, bool held = false)
        {
            if (!loaded)
            {
                loaded = true;
                foreach (var s in Songs) all.Samples.When("radio_" + s, c => clips[s] = c);
            }
            if (!on || all.Sfx.Graph == null) { Stop(); return; }
            var d = all.Sfx.Desk;
            var now = At(seed, t);
            if (now.song == null)
            {
                StopSong();
                Now = "ad:" + now.ad;
                if (adBlock == now.block || now.at >= 2) return;
                adBlock = now.block;
                all.Sfx.NoteOnly("radio:ad:" + now.ad);
                foreach (var line in Ads[now.ad]) readAd(line);
                return;
            }
            var key = Now = now.song + ":" + now.block;
            if (song?.key != key)
            {
                StopSong();
                if (!clips.TryGetValue(now.song, out var clip) || now.at >= clip.Seconds) return;
                var src = d.Source();
                src.Clip = clip;
                // A car speaker: no deep bass, no sparkle.
                var hp = Sfx.Band(d, Pass.High, 180);
                var lp = Sfx.Band(d, Pass.Low, 4500);
                var gain = d.Gain(0);
                src.To(hp).To(lp).To(gain).To(all.Sfx.W.Bus);
                src.Start(0, now.at);
                song = (key, src, gain);
                all.Sfx.NoteOnly("radio:" + key);
            }
            song.Value.gain.Level.Toward((held ? 0 : Level) * all.Sfx.Volumes.music * (all.Clips.Count > 0 ? Under : 1), d.Now, 0.15);
        }
    }
}
