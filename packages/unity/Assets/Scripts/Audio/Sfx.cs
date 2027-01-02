using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.GameSound
{
    /// What the speakers should be playing: a call or its video, the title screens, or the report after a call.
    public enum Scene { World, Menu, Quiet }
    /// What a body can land on that has a sound of its own.
    public enum FallOn { Ground, Bin, Car, Fence, Water }

    public sealed class Volumes
    {
        public double master = 0.8, sfx = 1, radio = 1, voice = 1, music = 0.7;
        internal Volumes Copy() => (Volumes)MemberwiseClone();
    }

    /// Everything that belongs to one set of speakers: the game's own, or a clip's tape.
    internal sealed class Wires
    {
        public Desk Desk;
        public Gain Master, OutTrim;
        public Node Tap;
        /// Voices that stay dry (the officer's own) go to `Dry`: as loud as the rest, but without the room's echo. Everything but the
        /// ear ring passes through `Duck`, so a loud shot can dip the world.
        public Gain Bus, Dry, Duck, Send, Radio, Amb, Music, MusicFade;
        public readonly Gain[] Wet = new Gain[3];
        public Friends Friends;
        public Clip Noise;
        public double RingTill;
        public Gain Engine, Siren, Static, Alarms, Hum;
        public Tone EngineTone;
        public (Gain gain, Filter[] rings)? Squeal;
        /// The recording needs more than the made-up hiss.
        public double StaticLevel = 0.025;
        public bool BedOn, MusicStarted, MusicLoaded;
        /// Recorded loops, once they are in: they take the place of the made-up ones.
        public Looped EngineRec, SirenRec, AmbRec;
        public Clip AmbClip;
        public Scene Scene = Scene.Menu;
        public double LastSting = -99;
        public Space? WetSpace;
        public Volumes Volumes = new Volumes();
    }
    /// Friends' voices have a mic chain of their own.
    internal sealed class Friends { public Gain Bus, Radio, Duck, Master; }

    /// The buses, and everything that is played through the clipping "bodycam mic". World sounds are placed around the ears when
    /// they are given a place; the radio is a shoulder mic, narrow and crunchy. Silent until `Begin`. Today's game: audio/sfx.ts.
    /// The sounds themselves are in SfxSounds.cs.
    public sealed partial class Sfx
    {
        readonly Engine all;
        internal Wires W = new Wires();
        double Random() => all.Random();
        double Now => W.Desk.Now;

        public Sfx(Engine all) => this.all = all;

        /// The last sounds played, newest last, for checks.
        public readonly List<string> Log = new List<string>();
        internal void Note(string name)
        {
            var sting = name.StartsWith("sting:", StringComparison.Ordinal);
            all.Ledger.Note(sting ? new Ledger.Entry { kind = "sting", speaker = name.Substring(6), bus = "music" } : new Ledger.Entry { kind = "event", speaker = name });
            NoteOnly(name);
        }
        internal void NoteOnly(string name)
        {
            Log.Add(name);
            if (Log.Count > 60) Log.RemoveAt(0);
        }

        public Desk Desk => W.Desk;
        public Volumes Volumes => W.Volumes;

        /// Mutes everything while a clip is drawn off the screen.
        public void Silence(bool on)
        {
            foreach (var m in Two(W.Master, W.Friends?.Master)) m.Level.Value = on ? 0 : W.Volumes.master;
        }
        static IEnumerable<Gain> Two(Gain a, Gain b) { if (a != null) yield return a; if (b != null) yield return b; }

        public void SetVolumes(Volumes v) { W.Volumes = v.Copy(); Turn(); }
        void Turn()
        {
            var v = W.Volumes;
            foreach (var m in Two(W.Master, W.Friends?.Master)) m.Level.Value = v.master;
            foreach (var b in Two(W.Bus, W.Friends?.Bus)) b.Level.Value = v.sfx;
            if (W.Dry != null) W.Dry.Level.Value = v.sfx;
            foreach (var b in Two(W.Radio, W.Friends?.Radio)) b.Level.Value = v.radio;
            // Music skips the mic chain's compressor, so it sits a little lower to match.
            if (W.Music != null) W.Music.Level.Value = v.master * v.music * 0.55;
        }

        public Scene Scene => W.Scene;
        public (double ambience, double music, bool loaded) Levels => (W.Amb?.Level.Value ?? 0, W.MusicFade?.Level.Value ?? 0, W.MusicLoaded);

        /// Leaving a call fades out the crickets, engine, siren and static, so nothing of it carries on behind the menu; starting
        /// one brings the crickets back from the top.
        public void SetScene(Scene next)
        {
            var was = W.Scene;
            W.Scene = next;
            Note(next == Scene.World ? "scene:world" : next == Scene.Menu ? "scene:menu" : "scene:quiet");
            if (W.Desk == null) return;
            var t = Now;
            var world = next == Scene.World;
            if (world && was != Scene.World) RestartAmbience();
            W.Amb?.Level.Cancel(t);
            W.Amb?.Level.Toward(world ? 1 : 0, t, world ? 0.3 : 0.15);
            // Its beeps are booked a quarter of a minute ahead: cut the wire, or they carry on over the report.
            W.Alarms?.Out();
            W.Alarms = null;
            if (!world)
            {
                SetSiren(0);
                SetEngine(0);
                SetSqueal(0);
                W.Static?.Level.Cancel(t);
                W.Static?.Level.Set(0, t);
            }
            if (next == Scene.Menu) StartMusic();
            W.MusicFade?.Level.Cancel(t);
            W.MusicFade?.Level.Toward(next == Scene.Menu ? 1 : 0, t, next == Scene.Menu ? 0.8 : 0.25);
        }

        /// The game is paused, or going again: an alarm set off on the call waits with it.
        public void HoldAlarms(bool held) => W.Alarms?.Level.Toward(held ? 0 : 1, Now, 0.03);

        void RestartAmbience()
        {
            if (W.Desk == null || W.Amb == null || W.AmbClip == null) return;
            W.AmbRec?.Source.Stop();
            W.AmbRec?.Gain.Out();
            W.AmbRec = all.Samples.Loop(W.AmbClip, W.Amb);
            // Crickets sit well under everything else.
            if (W.AmbRec != null) W.AmbRec.Gain.Level.Value = 0.16;
        }

        /// A short musical sting (shiftStart, callAccepted, clean, disaster, rankUp), clean and at most one at a time.
        public void Sting(string name)
        {
            if (W.Desk == null || W.Music == null) return;
            var now = Now;
            if (now - W.LastSting < 0.8) return;
            W.LastSting = now;
            var id = "sting_" + name;
            if (all.Samples.Play(id, W.Music, 0.9)) { Note("sting:" + name); return; }
            // Not in yet (the first of a session): it is played if it arrives while it still fits.
            all.Samples.When(id, _ => { if (W.Desk != null && Now - now < 1.5 && all.Samples.Play(id, W.Music, 0.9)) Note("sting:" + name); });
        }

        /// The menu's tune starts once its file is in, and then goes on, faded in and out.
        void StartMusic()
        {
            if (W.MusicStarted || W.Desk == null || W.MusicFade == null) return;
            W.MusicStarted = true;
            all.Samples.When("menuMusic", c =>
            {
                var l = all.Samples.Loop(c, W.MusicFade);
                if (l == null) return;
                l.Source.LoopStart = 0;
                // 32 bars at 84 beats a minute, so it goes round on the beat.
                l.Source.LoopEnd = Math.Min(c.Seconds, 32 * 4 * 60 / 84.0);
                l.Gain.Level.Value = 1;
                W.MusicLoaded = true;
                Note("music:menu");
            });
        }

        /// Where friends' voices go: the same buses and mic chain as the game's own sound, only without the room's echo, and past
        /// everything that records. A bug video is sent away, and a friend never pressed Send.
        public (Node bus, Node radio)? FriendGraph()
        {
            if (W.Desk == null) return null;
            if (W.Friends == null)
            {
                var d = W.Desk;
                var f = new Friends { Bus = d.Gain(), Radio = d.Gain(), Duck = d.Gain(), Master = d.Gain() };
                MicChain(d, f.Master).To(d.Speakers);
                f.Duck.To(f.Master);
                f.Bus.To(f.Duck);
                ShoulderRadio(d, f.Radio).To(f.Duck);
                W.Friends = f;
                Turn();
            }
            return (W.Friends.Bus, W.Friends.Radio);
        }
        /// The ways into the mix: the world, the radio, and dry.
        public (Node bus, Node radio, Node dry)? Graph => W.Desk != null && W.Bus != null && W.Radio != null && W.Dry != null ? (W.Bus, W.Radio, W.Dry) : ((Node, Node, Node)?)null;

        static readonly double[] WetLevel = { 0.25, 0.45, 0.65 };
        /// How long each space rings (s), and how fast it dies away.
        static readonly (double seconds, double decay)[] Impulse = { (0.7, 7), (0.4, 12), (1.6, 3.2) };
        /// The echo glides to the space the ears are in. Only a change does anything.
        void SetSpace(Space s)
        {
            if (W.Desk == null || s == W.WetSpace || W.Wet[0] == null) return;
            W.WetSpace = s;
            for (var i = 0; i < 3; i++) W.Wet[i].Level.Toward(i == (int)s ? WetLevel[i] : 0, Now, 0.35);
        }
        /// An echo made up of noise that dies away.
        Clip MakeImpulse(Desk d, int space)
        {
            var (seconds, decay) = Impulse[space];
            var n = (int)Math.Floor(d.Rate * seconds);
            var clip = d.Clip(2, n, d.Rate);
            for (var c = 0; c < 2; c++)
            {
                var pcm = clip.Pcm(c);
                for (var i = 0; i < n; i++)
                {
                    var t = i / d.Rate;
                    var env = Math.Exp(-decay * t) * (1 - Math.Exp(-t * 400));
                    // Outdoors the tail is thin and short; indoors it is a fuller wash.
                    pcm[i] = (float)((Random() * 2 - 1) * env * (space == 0 ? 0.25 : 0.7));
                }
            }
            return clip;
        }
        /// `loud`: how much louder than itself a quiet sound comes out (as much as `drive` if not said).
        static float[] MakeCurve(double drive, double? loud = null)
        {
            var curve = new float[2048];
            for (var i = 0; i < curve.Length; i++) curve[i] = (float)(Math.Tanh(i / 2048.0 * 2 * drive - drive) * (loud ?? drive) / drive);
            return curve;
        }

        // ---- What the films and bug clips hear ----
        /// Everything the player hears goes onto the tape as well from now on. False: there is no sound yet.
        public bool Record()
        {
            if (W.Tap != null) return true;
            if (W.Desk == null || W.OutTrim == null || W.Music == null) return false;
            W.Tap = W.Desk.Tape();
            W.OutTrim.To(W.Tap);
            W.Music.To(W.Tap);
            return true;
        }
        /// A microphone the game listens to. `Line`: the number the mixer knows it by.
        public interface IMic { bool Plugged { get; } bool Live { get; } int Line { get; } }
        readonly List<(IMic mic, Gain gain)> clipMics = new List<(IMic, Gain)>();
        /// It is on the bug clip while it is live (the talk key is held), and never on the speakers.
        public void AddMicToClip(IMic mic) { if (!clipMics.Any(m => m.mic == mic)) clipMics.Add((mic, null)); }
        /// Every picture while a clip is recorded.
        public void UpdateClipMics()
        {
            if (W.Desk == null || W.Tap == null) return;
            for (var i = clipMics.Count - 1; i >= 0; i--)
            {
                var (mic, gain) = clipMics[i];
                if (!mic.Plugged) { gain?.Out(); clipMics.RemoveAt(i); continue; }
                if (gain == null)
                {
                    gain = W.Desk.Gain(0);
                    W.Desk.Wire(mic.Line).To(gain).To(W.Tap);
                    clipMics[i] = (mic, gain);
                }
                gain.Level.Toward(mic.Live ? 1 : 0, Now, 0.03);
            }
        }

        // ---- The wiring ----
        /// The sound comes on, once. `now`: the mixer's clock.
        public void Begin(double now)
        {
            if (W.Desk != null) return;
            Build(new Desk(all.Host, all.Numbers) { Now = now }, false);
        }

        /// The bodycam mic: soft clipping, a hard compressor, and the trim that comes out. The chain runs hot, so it is turned down
        /// before the speakers.
        static Gain MicChain(Desk d, Node from)
        {
            var shaper = d.Shaper();
            // As loud as it always was (2.2), but bent half as hard: at 2.2 a voice at full strength came out rough, like a robot.
            shaper.Curve = MakeCurve(1.2, 2.2);
            var comp = d.Squeeze();
            comp.Threshold.Value = -18;
            comp.Ratio.Value = 8;
            var trim = d.Gain(0.5);
            return from.To(shaper).To(comp).To(trim);
        }
        /// Shoulder radio: telephone band, hard clipping.
        static Node ShoulderRadio(Desk d, Node from)
        {
            var hp = Band(d, Pass.High, 420);
            var lp = Band(d, Pass.Low, 2800);
            var crunch = d.Shaper();
            crunch.Curve = MakeCurve(5);
            return from.To(hp).To(lp).To(crunch);
        }
        internal static Filter Band(Desk d, Pass pass, double pitch)
        {
            var f = d.Filter();
            f.Pass = pass;
            f.Pitch.Value = pitch;
            return f;
        }

        /// The buses, the mic chain and the loops. `taped`: for a clip's own sound, not the speakers.
        void Build(Desk d, bool taped)
        {
            W.Desk = d;
            // A tape takes the loops that are here; one that lands later belongs to the speakers.
            void WhenLoop(string name, Action<Clip> then) { if (!taped || all.Samples.Has(name)) all.Samples.When(name, then); }
            W.Master = d.Gain();
            W.OutTrim = MicChain(d, W.Master);
            W.OutTrim.To(d.Speakers);
            W.Duck = d.Gain();
            W.Duck.To(W.Master);
            W.Bus = d.Gain();
            W.Bus.To(W.Duck);
            W.Dry = d.Gain();
            W.Dry.To(W.Duck);
            W.Amb = d.Gain();
            if (taped) W.Amb.Level.Value = 0;
            W.Amb.To(W.Duck);
            W.Music = d.Gain();
            W.Music.To(d.Speakers);
            W.MusicFade = d.Gain(0);
            W.MusicFade.To(W.Music);
            // The world's bus feeds one echo for each kind of space; only the ears' own is turned up, and the levels glide when they
            // walk through a door.
            W.Send = d.Gain(0.35);
            W.Bus.To(W.Send);
            for (var s = 0; s < 3; s++)
            {
                var room = d.Room();
                room.Clip = MakeImpulse(d, s);
                var wet = d.Gain(s == 0 ? WetLevel[0] : 0);
                W.Send.To(room).To(wet).To(W.Duck);
                W.Wet[s] = wet;
            }
            W.Radio = d.Gain();
            ShoulderRadio(d, W.Radio).To(W.Duck);
            Turn();
            if (!taped)
            {
                all.Samples.Begin();
                all.Clips.Begin();
            }

            W.Noise = d.Clip(1, (int)(d.Rate * 2), d.Rate);
            var noise = W.Noise.Pcm(0);
            for (var i = 0; i < noise.Length; i++) noise[i] = (float)(Random() * 2 - 1);
            Gain LoopNoise(Node to, double pitch, double loud)
            {
                var s = d.Source();
                s.Clip = W.Noise;
                s.Loop = true;
                var f = Band(d, Pass.Low, pitch);
                var g = d.Gain(loud);
                s.To(f).To(g).To(to);
                s.Start();
                return g;
            }
            var hiss = LoopNoise(W.Amb, 380, 0.05);
            W.Static = LoopNoise(W.Radio, 6000, 0);
            WhenLoop("ambience", c =>
            {
                W.AmbClip = c;
                RestartAmbience();
                hiss.Level.Value = 0;
            });
            WhenLoop("static", c =>
            {
                var l = all.Samples.Loop(c, W.Radio);
                if (l != null) (W.Static, W.StaticLevel) = (l.Gain, 0.2);
            });
            WhenLoop("engine", c => W.EngineRec = all.Samples.Loop(c, W.Amb));
            WhenLoop("siren", c =>
            {
                // How loud it is from there is worked out by the caller: this only says which side it is on.
                var place = d.Panner();
                place.Heads = false;
                place.Rolloff = 0;
                place.To(W.Bus);
                var l = all.Samples.Loop(c, place);
                if (l != null) { l.Place = place; W.SirenRec = l; }
                W.Siren?.Level.Set(0, d.Now);
            });

            W.EngineTone = d.Tone();
            W.EngineTone.Wave = Wave.Saw;
            W.EngineTone.Pitch.Value = 46;
            var low = Band(d, Pass.Low, 140);
            W.Engine = d.Gain(0);
            W.EngineTone.To(low).To(W.Engine).To(W.Amb);
            W.EngineTone.Start();

            // A patrol car's siren: a wail that goes slowly up and down, quiet until it is switched on.
            var wail = d.Tone();
            wail.Wave = Wave.Triangle;
            wail.Pitch.Value = 950;
            var sway = d.Tone();
            sway.Pitch.Value = 0.22;
            var depth = d.Gain(420);
            sway.To(depth).To(wail.Pitch);
            W.Siren = d.Gain(0);
            wail.To(W.Siren).To(W.Bus);
            wail.Start();
            sway.Start();
            // Whatever was asked for before the sound could start (the menu, usually) takes effect now.
            SetScene(W.Scene);
        }

        /// Moves the ears to the camera. `fwd` and `up` are one long.
        public void SetListener(V3 pos, V3 fwd, V3 up)
        {
            all.Ledger.Listener(pos, fwd);
            if (W.Desk == null) return;
            SetSpace(all.Acoustics.Space);
            var l = W.Desk.Ears;
            var t = Now;
            l.X.Toward(pos.x, t, 0.02);
            l.Y.Toward(pos.y, t, 0.02);
            l.Z.Toward(pos.z, t, 0.02);
            l.FwdX.Toward(fwd.x, t, 0.02);
            l.FwdY.Toward(fwd.y, t, 0.02);
            l.FwdZ.Toward(fwd.z, t, 0.02);
            l.UpX.Toward(up.x, t, 0.02);
            l.UpY.Toward(up.y, t, 0.02);
            l.UpZ.Toward(up.z, t, 0.02);
        }

        // ---- A clip's tape ----
        Tape taping;
        internal bool OnTape => taping != null;
        /// For later: what it plays then goes where sounds go now, to the speakers or onto the tape.
        internal Action SameSound(Action f) { var t = taping; return t == null ? f : () => t.Run(f); }

        /// A second, complete set of buses for the sound of a clip: the same mix as in the game, at the volumes the game comes with
        /// (somebody who plays with the sound off still shares a clip that has it). It is only switched in while `Run` runs.
        public sealed class Tape
        {
            readonly Sfx on;
            Wires wires = new Wires { Scene = Scene.Quiet };
            public readonly Desk Desk;
            internal Tape(Sfx on) { this.on = on; Desk = new Desk(on.all.Host, on.all.Numbers, true); Run(() => on.Build(Desk, true)); }
            public void Run(Action f)
            {
                if (on.taping == this) { f(); return; }
                var (live, was) = (on.W, on.taping);
                (on.W, on.taping) = (wires, this);
                try { f(); }
                finally { (wires, on.W, on.taping) = (on.W, live, was); }
            }
        }
        /// Null while the game has no sound.
        public Tape NewTape() => Graph == null ? null : new Tape(this);
    }
}
