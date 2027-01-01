using System;
using System.Collections.Generic;
using PaidLeave.GameSound;
using PaidLeave.Core;
using PaidLeave.Front;

namespace PaidLeave.Replay
{
    using Ground = PaidLeave.GameSound.Ground;
    using VoiceTone = PaidLeave.GameSound.VoiceTone;

    /// What the incident video shares with the game round it. Nothing of this is made twice: the video plays on the people, the street,
    /// the hands, the mist and the wires of the live game (`createVideoPlayer({ ... })` in client/src/app.ts).
    public sealed class VideoNeeds
    {
        public IViews Views;
        public IGore Gore;
        /// Views/ChestRig.cs, and of the play: Views/TaserScene.cs `wires`, Views/SprayMist.cs.
        public IChest Chest;
        public ITaserWires Wires;
        public ISprayMist Mist;
        public CallBook Book;
        /// Puts the picture on the screen, through the bodycam's glass.
        public IVideoScreen Screen;
        /// The sounds, and what the player said into the microphone.
        public Engine Sound;
        public Turns Turns;
        public Talk.VoiceStore Own;
        public VoiceTone Voices;
        /// What makes films of the screen and clips, and who waits for which.
        public Films Films;
        /// What the player hears, for a film of the screen; null: a film without sound.
        public Func<object> Heard = () => null;
        /// Puts a finished film where the player finds it: path and name.
        public Func<string, string, bool> Keep;
        public IVideoMemory Memory;
        /// The menus, which are made after this.
        public Func<IScreens> Screens;
    }

    /// The whole incident video: the player with everything it needs, and `Videos`, which the menus get. Once a picture: `Page.Begin`
    /// before the game's turn, `Videos.Turn` while the mode is "video" or a clip is being made, `Page.End` after it.
    public sealed class VideoKit
    {
        public readonly Videos Videos;
        public readonly Films Films;
        public readonly VideoPlayer Player;
        public readonly VideoPage Page;
        public readonly VideoScene Scene;
        public readonly VideoSound Sound;
        readonly CallBook book;

        public VideoKit(VideoNeeds n)
        {
            (book, Films) = (n.Book, n.Films);
            var rules = new VideoRules(n.Book);
            var bar = new VideoBar();
            Page = new VideoPage(n.Films, bar, n.Screens, n.Keep, n.Heard);
            Scene = new VideoScene(n.Views, n.Gore, n.Chest, n.Book, n.Voices, n.Screen, Page, n.Wires != null, n.Mist != null);
            Sound = new VideoSound(n.Sound, n.Turns, n.Own, () => Under(Scene.OnShow), () => Page.Making);
            var tools = new ChestReplay(n.Chest, Scene, Sound, n.Wires, n.Mist);
            Player = new VideoPlayer(rules, Scene, Sound, Page, Scene, tools,
                p => new ReplayVoices(Sound, l => p.Place(l.e, l.voice), p.Skips), new HeardLines(n.Memory)) { ReadyBehindCards = true };
            bar.Player = Player;
            Scene.Follow(Player.Cam3D);
            Videos = new Videos(Player, Page, rules, () => n.Films.Tapes.Can);
        }

        Sim.Level of;
        Ground ground;
        /// What there is to fall on in the scene on show.
        Ground Under(Sim.Level level)
        {
            if (level == of) return ground;
            of = level;
            return ground = level == null ? null : GroundOf(level);
        }
        static Ground GroundOf(Sim.Level level) => new Ground(
            Sim.SharedInterior.LevelGeometry(level).colliders.FindAll(b => b.tag != null)
                .ConvertAll(b => new Ground.Block { tag = b.tag, center = V(b.center), half = V(b.half) }),
            (level.edges ?? new List<Sim.LevelEdges>()).FindAll(e => e.area != null)
                .ConvertAll(e => new Ground.Edge { kind = e.kind, area = new Ground.Area { minX = e.area.minX, maxX = e.area.maxX, minZ = e.area.minZ, maxZ = e.area.maxZ } }));
        static GameSound.V3 V(Sim.Vec3 v) => new GameSound.V3(v.x, v.y, v.z);
    }
}
