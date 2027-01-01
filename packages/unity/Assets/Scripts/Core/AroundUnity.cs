using System;
using System.IO;
using PaidLeave.Front;
using PaidLeave.Online;
using PaidLeave.People;
using PaidLeave.Replay;
using PaidLeave.Talk;
using PaidLeave.Views;
using UnityEngine;

namespace PaidLeave.Core
{
    using Doc = PaidLeave.Front.Doc;
    using Films = PaidLeave.Replay.Films;
    using MicMode = PaidLeave.Talk.Mic;
    using Sheet = PaidLeave.Front.Sheet;

    /// What is around the live call, put together once and without the script engine: the incident video with its clips, the films of the play
    /// itself, the microphone with voice control, and the co-op room with the friends' voices. Everything is shared with the live call.
    /// In this order: make the views and the sound, then this; `Fill` the play's parts and make the play; make the `CallDesk` with
    /// `Videos.Keep` and `Videos.Forget`; `Connect` the two; `Open` the menus' doors and make the menus. Every picture: `Begin` first of all, then
    /// the menus and the call, `Turn`, and `End` last.
    /// Takes the place of `Listener`, `NetUnity` and `VoiceUnity` in Game.cs: never have both, or two of them share one microphone.
    public sealed class AroundUnity : IDisposable
    {
        /// The live call's own, all of them.
        public sealed class Parts
        {
            public Views Views;
            public IGore Gore;
            public ChestRig Chest;
            public ITaserWires Wires;
            public ISprayMist Mist;
            public ScreenUnity Screen;
            public GameFiles Files;
            public LiveSounds Sounds;
            public Mixer Mixer;
            public Store Store;
            /// The C# page: what is downloaded goes where the player finds it.
            public PageUnity Page;
            /// What the friends' speakers hang on.
            public Transform Under;
            /// The menus, which are made after this.
            public Func<IScreens> Screens;
            /// A film or a check, which reaches nobody outside this computer.
            public bool Home;
            /// Another microphone than the computer's, for a check.
            public IMic Microphone;
        }

        readonly Parts p;
        readonly Tapes tapes;
        public readonly Films Films;
        public readonly FilmDoor FilmDoor;
        public readonly VideoKit Video;
        public readonly TalkUnity Talk;
        public RoomUnity Online { get; private set; }
        /// For `CallDesk`: `Keep` and `Forget`.
        public Videos Videos => Video.Videos;
        /// For the falls (`Ragdolls`), which are made before this: whoever is in the same co-op call, or null.
        public CoopRoom Falls() => scene?.Falls();

        MicMode mic;
        SceneRoom scene;
        CallDesk desk;
        Play play;
        /// What the voices read of the call on the screen: one and the same object for as long as it is the same call.
        SimWorld world;

        /// Before the first street is built: the models of signs, masts and the like (`StreetModels`).
        public static void Places() =>
            Town.StreetModels.file = name => Path.Combine(Rules.Files, "models", name) is var f && File.Exists(f) ? File.ReadAllBytes(f) : null;

        public AroundUnity(Parts parts)
        {
            p = parts;
            tapes = Eye.Tapes = new Tapes(p.Mixer, Path.Combine(Application.temporaryCachePath, "films"));
            p.Sounds.Films(tapes);
            Films = new Films(new TapesUnity(tapes));
            FilmDoor = new FilmDoor(tapes, Films, p.Sounds.Engine.Sfx.Record, Debug.LogWarning);
            Talk = new TalkUnity(p.Microphone ?? new MicUnity(), Path.Combine(Rules.Files, "listener"), p.Store, (m, live) => Online?.ToClip(m, live));
            Video = new VideoKit(new VideoNeeds
            {
                Views = p.Views, Gore = p.Gore, Chest = p.Chest, Wires = p.Wires, Mist = p.Mist, Book = p.Files.Book, Screen = p.Screen,
                Sound = p.Sounds.Engine, Turns = p.Sounds.Turns, Own = Talk.Voices, Voices = p.Sounds.Engine.Tone,
                Films = Films, Heard = () => p.Sounds.Engine.Sfx.Record() ? p.Mixer : null, Keep = p.Page.Page.Keep, Memory = new VideoMemoryUnity(p.Store), Screens = p.Screens,
            });
        }

        /// The microphone's part of `PlayDeps`.
        public PlayDeps Fill(PlayDeps deps)
        {
            deps.mic = d => mic = Talk.MakeMic(d);
            deps.voice = Talk.MakeVoice;
            deps.said = Talk.Voices;
            deps.now = () => Talk.Now;
            return deps;
        }

        /// Once the play and its desk are there: the room, and the keys that talk.
        public void Connect(Play play, CallDesk desk)
        {
            (this.play, this.desk) = (play, desk);
            Online = new RoomUnity(p.Screens, desk, World, p.Files.Book, p.Store, p.Files.Number, p.Sounds.Engine, p.Mixer, Talk.Sound, p.Under, p.Home);
            Online.Room.Fps = () => desk.Fps;
            scene = new SceneRoom(Online.Room, () => play.Coop != null);
            Doc.On("keydown", e =>
            {
                mic?.KeyDown(e.Code, e.Repeat, Typing);
                Online.Voice.KeyDown(e.Code, e.Repeat);
            });
            Doc.On("keyup", e =>
            {
                mic?.KeyUp(e.Code);
                Online.Voice.KeyUp(e.Code);
            });
            Doc.On("blur", _ =>
            {
                mic?.Blur();
                Online.Voice.Blur();
            });
        }
        static bool Typing => Doc.Focus is { Types: true };

        IWorld World()
        {
            var now = play.World;
            return now == null ? world = null : world != null && world.Of == now ? world : world = new SimWorld(now);
        }

        /// The doors of the menus that lead here.
        public MenuDoors Open(MenuDoors doors)
        {
            doors.Videos = Videos;
            doors.Films = FilmDoor;
            doors.Room = Online.Room;
            doors.Voice = Online.Voice;
            doors.Mic = new MicInput(Talk.Sound);
            doors.MicTest = MicTest.Hooks(Talk.Sound, Talk.Voices);
            return doors;
        }

        /// `now`: the picture's own clock in seconds, the same one everything else is drawn with.
        public void Begin(double now)
        {
            Talk.Begin();
            Online.Begin(now);
            // Another level has other cars.
            scene.Connect(p.Views.Springs, p.Views.Falls);
            Video.Page.Begin();
        }

        /// The video has the picture: nothing of the live call, or of the town behind the menu, may be drawn in it.
        public bool Showing => desk.Mode == "video";
        /// A clip is being made, and draws by itself in `Begin`: then nobody else may draw at all.
        public bool Making => desk.Mode == "clip" || desk.Mode == "review" && p.Screens().MakingClip;

        /// The video's own turn, after the menus had theirs. Does nothing while a call is played.
        public void Turn(double dt)
        {
            if (Showing) Videos.Turn(dt);
        }

        /// The words of the video, for the display's painter (`Draw.W` by `Draw.H`), while `Showing` or `Making`.
        public Sheet Words => Video.Page.Screen;

        /// True: a picture of a clip was handed over, and Unity has to render it now (`eye.Render()`).
        public bool End()
        {
            Online.Update(desk.Mode == "play" && play.Coop != null, FilmDoor.Recording);
            return Video.Page.End();
        }

        /// The game is being closed.
        public void Bye() => Online?.Bye();

        public void Dispose()
        {
            Online?.Dispose();
            Talk.Dispose();
            Eye.Shut();
        }
    }
}
