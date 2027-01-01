using System;
using System.Linq;
using PaidLeave.GameSound;
using PaidLeave.Sim;
using F = PaidLeave.Front;
using V3 = PaidLeave.GameSound.V3;

namespace PaidLeave.Core
{
    /// All the sound of the game without the script engine, on the sound card that is there (`SoundUnity.On(eye, patient).Card`).
    /// Once a picture, also in the menus: `Begin` before the menus' and the play's turn (`Play.Frame`), `End` after all of it, the
    /// video's turn included. The play itself says where the ears are and what the walls let through (`PlayEars`), and the video
    /// does for its own pictures. `Engine` is for `PlayDeps.sound`, `Engine` and `Turns` for `VideoNeeds`.
    public sealed class LiveSounds : ISounds
    {
        public readonly Engine Engine;
        public readonly Turns Turns;
        readonly SoundCard card;
        readonly Speakers speakers;
        readonly Func<F.Settings> settings;
        readonly Func<World> world;
        readonly Func<Level> level;
        (double, double, double, double, double)? volumes;
        Level town;
        TownZones zones;
        double? last;

        /// `world`: the call that is played, or null. `level`: the one the views have on show (`Views.SetLevel`), or null.
        public LiveSounds(SoundCard card, Func<F.Settings> settings, Func<World> world, Func<Level> level, Func<double> random = null)
        {
            (this.card, this.settings, this.world, this.level) = (card, settings, world, level);
            speakers = new Speakers(card);
            Sfx.Layered = () => Smash.On;
            Engine = speakers.Sounds(random);
            Turns = new Turns(Engine, speakers);
            Engine.Ledger.Clock = () => this.world()?.t;
        }
        /// What makes the films: a clip has a mixer of its own.
        public void Films(Tapes tapes)
        {
            card.Side = () => tapes.Side;
            (speakers.TapeLoud, speakers.TapeMix) = (tapes.Loud, tapes.Mix);
        }

        // ---- Once a picture ----

        /// `ms`: the picture's own clock in thousandths, the same as the menus' and the play's.
        public void Begin(double ms)
        {
            Volumes();
            Turns.Begin(ms);
        }
        public void End()
        {
            // One bad noise of the town is no reason to lose the picture's other sounds.
            try { Town(); }
            catch (Exception e) { Engine.Wrong(e); }
            Turns.End();
        }

        /// The settings say how loud it is, at once when somebody moves a slider.
        void Volumes()
        {
            var s = settings();
            if (s == null) return;
            var now = (s.Volume, s.SfxVolume, s.RadioVolume, s.VoiceVolume, s.MusicVolume);
            if (now == volumes) return;
            volumes = now;
            Engine.Sfx.SetVolumes(new Volumes { master = s.Volume, sfx = s.SfxVolume, radio = s.RadioVolume, voice = s.VoiceVolume, music = s.MusicVolume });
        }

        /// The background of the town on show (crickets, water, a hum). A call that only adds cars and lamps to it keeps it going.
        void Town()
        {
            var dt = last is { } was ? Math.Max(0, Engine.Wall - was) : 0;
            last = Engine.Wall;
            var on = level();
            if (on != null) on = SharedLevel.SiteExtrasOf(on)?.@base ?? on;
            if (on != town)
            {
                zones?.Stop();
                town = on;
                zones = on?.sounds == null || on.sounds.Count == 0 ? null : new TownZones(Engine, on.sounds.Select(z => new TownZones.Zone
                {
                    at = new V3(z.at.x, 0, z.at.z), r = z.r, day = z.day.ToArray(), night = z.night.ToArray(),
                }).ToList());
            }
            zones?.Update(dt, PaidLeave.Town.TimeOfDay.LitLevel() < 0.5);
        }

        // ---- What the menus ask ----

        public void Wake() => Turns.Wake();
        public void Scene(string name) => Engine.Sfx.SetScene(name switch
        {
            "world" => GameSound.Scene.World, "menu" => GameSound.Scene.Menu, "quiet" => GameSound.Scene.Quiet,
            _ => throw new ArgumentException("there is no scene " + name),
        });
        public void Sting(string name) => Engine.Sfx.Sting(name);
        public void StopSpeech() => Engine.Speech.Stop();
        public void MarkCall() => Engine.Ledger.MarkCall();
        public string VoicesLine() => Engine.Ledger.VoicesLine();
        public void HoverTick() => Engine.Sfx.HoverTick();
        public void Click() => Engine.Sfx.Click();
        public void CardSlam() => Engine.Sfx.CardSlam();
        public void CardStamp() => Engine.Sfx.CardStamp();
        public void FilmVoices() => Engine.Sfx.UpdateClipMics();
        /// Only a browser has a voice of its own. Here the switch is kept, and a line without a recording is murmured either way.
        public bool BrowserVoice { get; set; }
    }
}
