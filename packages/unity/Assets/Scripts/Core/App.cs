using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.CarPaint;
using PaidLeave.Front;
using PaidLeave.People;
using PaidLeave.Replay;
using PaidLeave.Talk;
using PaidLeave.Town;
using PaidLeave.Views;
using Json = PaidLeave.Front.Json;
using Sim = PaidLeave.Sim;
using Vector3 = PaidLeave.Three.Vector3;

namespace PaidLeave.Core
{
    /// The screen: for the live game and for the video (ScreenUnity.cs).
    public interface IAppScreen : IVideoScreen, IPlayRenderer
    {
        void SetQuality(QualityPreset preset);
        void ResetExposure();
        /// Behind the loading card: how long (ms) new things may take in one picture (0: as long as it takes), and whether all of them are there.
        double Share { set; }
        bool Settled { get; }
        /// Something covers all of the 3D: none of it is drawn until this is false again. The page and the display still are.
        bool Covered { set; }
        /// What it holds on to at the moment, for the developer menu: shapes, pictures, and paints.
        (double shapes, double pictures, double paints) Kept { get; }
    }
    /// The microphone with its listener (Talk/TalkUnity.cs).
    public interface IAppTalk
    {
        MicSound Sound { get; }
        /// For the play, which makes them when it is made itself (`PlayDeps.mic`, `.voice`).
        Mic MakeMic(MicDeps deps);
        VoiceCommands MakeVoice(Action<Heard> onHeard);
        VoiceStore Voices { get; }
        void Begin();
    }
    /// The co-op room with its voices (Online/RoomUnity.cs).
    public interface IAppRoom
    {
        ICoopRoom Room { get; }
        IRoomVoice Voice { get; }
        /// The cars and falls on the screen: a friend's knocks reach them, and theirs the friend (SceneRoom.cs).
        void Connect(SprungCars cars, Ragdolls falls);
        CoopRoom Falls();
        /// The talk key of the voice chat.
        void Key(string code, bool down, bool repeat);
        void Blur();
        void Begin(double now);
        void Update(bool playing, bool filming);
        void Bye();
    }

    /// What the computer lends the game. The page (`Doc.Open`) and the saves (`Kept.Use`) are there before the game is made.
    public sealed class AppParts
    {
        /// The folder with the levels, calls and lines (build/content.mjs).
        public string Content;
        public bool Demo;
        /// A place is built beside the game, behind a card that moves (`Loads`). Otherwise the game stands still meanwhile, as a film wants it.
        public bool Aside;
        /// How much of a crowd comes, always; null: as many as this computer has shown it can hold (CrowdRoom.cs).
        public double? CrowdRoom;
        /// The battery is nearly empty: the computer slows itself down then, which says nothing about how many people it can hold.
        public Func<bool> Weak;
        /// The player's own calls, and how that folder is opened for them; null: there is none.
        public string Calls;
        public Action OpenCalls;
        /// Smoke, water and chips, and who draws them: `Effects.Drawn` is his to call, after the picture.
        public EffectsLent Effects;
        public IAppScreen Screen;
        public SoundCard Sound;
        public Store Store;
        /// May be null: nothing is filmed.
        public Tapes Tapes;
        public ITapes VideoTapes;
        /// Real hands when somebody is pulled out of a fight (off with --old-pull).
        public bool Haul = true;
        /// Falls on Unity's physics; null: the rules' own.
        public ILimpPhysics Limp;
        public IAppTalk Talk;
        public Func<App, IAppRoom> Room;
        /// Gets where the footage is (`Videos.Footage`).
        public Func<Func<Json, string>, IReports> Reports;
        /// The drawn display (`DisplayUnder.Take`).
        public Action<double[], string, bool> Display;
        /// Puts a finished film where the player finds it: path and name.
        public Func<string, string, bool> Keep;
        /// A file of the models folder, or null.
        public Func<string, byte[]> Model;
        /// How wide the picture is for its height.
        public Func<double> Aspect = () => 16 / 9.0;
        public string Gpu;
        public Action Quit;
        public Action<bool> Full;
        public Action<Exception> Wrong = e => throw e;
        /// For the log.
        public Action<string> Say;
    }

    /// The whole game without the script engine: makes every part once and runs the pictures (`createApp` of client/src/app.ts). The calls are
    /// CallDesk.cs, the menus Front/App/Menus.cs, the play Play.cs, the video Replay/Player/VideoKit.cs. Knows nothing about Unity.
    public sealed class App : IDeskPicture, IHintStore
    {
        public readonly GameFiles Files;
        public readonly Views Views;
        public readonly Gore Gore;
        public readonly Play Play;
        public readonly CallDesk Desk;
        public readonly LiveSounds Sounds;
        public readonly IAppTalk Talk;
        public readonly IAppRoom Room;
        public readonly VideoKit Video;
        public readonly Menus Menus;

        readonly AppParts parts;
        readonly PlayDeps deps;
        readonly ChestRig chest;
        readonly IReports reports;
        readonly Mover weight;
        readonly FilmDoor films;
        Mic mic;
        /// The level on show.
        Sim.Level level;
        double clock;

        sealed class Mover { public Func<IMover> Make; }

        public App(AppParts parts)
        {
            this.parts = parts;
            var settings = Settings.Load();
            governor = new PerfGovernor(settings.Quality == "auto" || settings.Quality == "custom" ? "medium" : settings.Quality);
            deps = new PlayDeps { settings = settings };
            crowdRoom = new CrowdRoom(parts.CrowdRoom);
            Sim.Gather.Share = crowdRoom.Share;
            BodyShapes.Low = Graphics.Sculpt == "low";

            Files = new GameFiles(parts.Content, parts.Calls, parts.Demo);

            // The hooks by which the town, the cars, the people and the effects find each other. All of them before the first level.
            StreetModels.file = parts.Model;
            BodyLight.LitLevel = TimeOfDay.LitLevel;
            Poser.On = true;
            parts.Effects.Install();
            var lent = parts.Effects.Lent;
            lent.level += l => level = l;
            if (parts.Limp != null) lent.falls = new Ragdolls(() => Play?.World, parts.Limp, true, () => Room?.Falls());

            Sounds = new LiveSounds(parts.Sound, () => deps.settings, () => Play?.World, () => level);
            Sounds.Engine.Wrong = parts.Wrong;
            if (parts.Tapes != null) Sounds.Films(parts.Tapes);

            weight = new Mover { Make = () => new Weight(() => Play?.World) };
            Views = new Views(MenuLevel(), 8, new PeopleMaker { weight = weight.Make }, Sounds.Engine.Mouths, () => Play?.World, lent);
            chest = new ChestRig(Views.camera);
            var gore = Gore = new Gore(Views.scene, () => Settings.GoreAmount(deps.settings.Gore), () => Views.level.root,
                () => Views.camera.GetWorldPosition(new Vector3()), () => parts.Effects.Solids, parts.Effects.Flecks);
            var wires = new TaserWires(Views.scene);
            var mist = new SprayMist(Views.scene, Views.camera, parts.Effects.Mist);

            Talk = parts.Talk;
            deps.voice = Talk.MakeVoice;
            deps.mic = from => mic = Talk.MakeMic(from);
            deps.said = Talk.Voices;
            deps.hints = this;
            deps.rideAlongDone = () => Menus?.RideAlongDone == true;
            deps.dressHands = look =>
            {
                if (look == null) Menus.Dress();
                else WeaponModels.SetSleeveColor(look.outfit == "judge" ? 0x222224 : look.outfit == "robe" || look.outfit == "hoodie" ? look.top : look.skin);
            };
            deps.sound = Sounds.Engine;
            deps.show = (orders, words, fresh) => { if (!loading) parts.Display?.Invoke(orders, words, fresh); };
            deps.now = () => clock;
            PlayLinks.Connect(deps, Views, chest, gore, wires, mist, parts.Screen);
            HoldsLink.Install(() => Play?.World, parts.Haul);
            deps.sculptAhead = looks => Views.SculptAhead(looks);
            Play = new Play(deps);

            Desk = new CallDesk(Play, Views, Files, this, () => Menus, (r, v) => Video.Videos.Keep(r, v), () => Video.Videos.Forget()) { Ahead = r => Video.Videos.Ahead(r), Loads = Loads, Began = () => loading = parts.Aside };
            Views.Aside = parts.Aside;
            Video = new VideoKit(new VideoNeeds
            {
                Views = Views, Gore = gore, Chest = chest, Wires = wires, Mist = mist, Book = Files.Book, Screen = parts.Screen,
                Sound = Sounds.Engine, Turns = Sounds.Turns, Own = Talk.Voices, Voices = Sounds.Engine.Tone, Films = new Films(parts.VideoTapes),
                Heard = () => Sounds.Engine.Sfx.Record() ? parts.Tapes : null, Keep = parts.Keep, Memory = new Remembers(parts.Store), Screens = () => Menus,
            });
            Room = parts.Room(this);
            lan = new Online.LanServer(Files, parts.Wrong);
            reports = parts.Reports(Video.Videos.Footage);
            films = new FilmDoor(parts.Tapes, Video.Films, Sounds.Engine.Sfx.Record, s => parts.Wrong(new InvalidOperationException(s)));
            TakeMouse();
            TakeKeys();
            Menus = new Menus(new MenuDoors
            {
                Calls = Desk, Sounds = Sounds, Room = Room.Room, Voice = Room.Voice, Videos = Video.Videos, Reports = reports,
                Films = films,
                Contents = Files.Contents, Mic = new MicInput(Talk.Sound), MicTest = MicTest.Hooks(Talk.Sound, Talk.Voices),
                DrawLivery = CarPicture.Draw, FreeMouse = Play.Input.Loose, OpenCallsFolder = parts.OpenCalls, Lan = lan, Quit = parts.Quit, Full = parts.Full,
            });
            deps.settings = Menus.Settings;
            SettingsChanged();
            (reports as ReportDoor)?.Watch(Menus.Context);
            Clock.Settle();
        }

        /// The mouse, when it is not on the page. The keys the play hears by itself.
        void TakeMouse()
        {
            var hands = Play.Input;
            PageWindow.Held = () => hands.Held;
            PageWindow.GameMove = (dx, dy) => { if (hands.Held || Desk.Mode == "play" || Desk.Mode == "video") hands.Move(dx, dy); };
            PageWindow.GameButton = hands.Button;
            PageWindow.GameScroll = hands.Scroll;
            PageWindow.GameAway = hands.Away;
            PageWindow.GameLoose = hands.Loose;
        }

        /// The keys that talk: to suspects, and to friends.
        void TakeKeys()
        {
            Doc.On("keydown", e =>
            {
                mic?.KeyDown(e.Code, e.Repeat, Doc.Focus is { Types: true });
                Room.Key(e.Code, true, e.Repeat);
            });
            Doc.On("keyup", e =>
            {
                mic?.KeyUp(e.Code);
                Room.Key(e.Code, false, false);
            });
            Doc.On("blur", _ =>
            {
                mic?.Blur();
                Room.Blur();
            });
        }

        /// The level of the call that is picked in the menu.
        Sim.Level MenuLevel() => Files.Book.LevelOf(Files.Book.IncidentOf(deps.settings.Mission).level);

        // ---- One picture ----

        /// `dt` in seconds, `now` the page's clock in thousandths (the one that `Clock.Ring` was told). Afterwards whoever draws the smoke and
        /// the water does so. True: a picture of a clip was handed over, and has to be rendered at once.
        public bool Frame(double dt, double now)
        {
            clock = now;
            making.Restart();
            Views.camera.aspect = parts.Aspect();
            lan.Turn();
            Room.Begin(now / 1000);
            // Another level has other cars.
            if (!Views.Building) Room.Connect(Views.Springs, Views.Falls);
            Talk.Begin();
            using (Timed.Of("sound")) Sounds.Begin(now);
            try
            {
                Video.Page.Begin();
                // Behind the loading card the pictures are slow on purpose: no reason to draw it all rougher.
                if (!loading && deps.settings.Quality == "auto" && (Desk.Mode == "play" || Desk.Mode == "video") && governor.Frame(dt * 1000) != null) Use(Graphics);
                Desk.Frame(dt, now);
                if (untidy) { untidy = false; Tidy(); }
                // Left before it was there.
                if (loading && Desk.Mode != "play")
                {
                    // The title screen can wait for what is still being built, a video can't.
                    if (Desk.Mode == "video" || Desk.Mode == "clip") Views.Finish();
                    Loaded();
                }
                if (loading) card.Draw(dt, parts.Display);
                Room.Update(Desk.Mode == "play" && Desk.Now.Coop, films.Recording);
                if (filmWords && Desk.Mode != "video")
                {
                    filmWords = false;
                    parts.Display?.Invoke(Array.Empty<double>(), "", true);
                    Play.DisplayAgain();
                }
                var behind = Desk.Mode != "play" && Desk.Mode != "video" && Desk.Mode != "clip" && !Menus.MakingClip;
                if (!behind) { Unveil(); parts.Screen.Covered = false; }
                if (Desk.Mode == "video")
                {
                    Video.Videos.Turn(dt);
                    // Its words and cards go where the play's display goes, whole every time.
                    var words = Video.Page.Screen;
                    parts.Display?.Invoke(words.Orders.ToArray(), string.Join("\u0001", words.Book.List), true);
                    filmWords = true;
                }
                // A clip that is made draws by itself (`Begin`), and nobody else may.
                else if (behind) Behind(dt, now / 1000);
            }
            finally { using (Timed.Of("sound")) Sounds.End(); }
            if (Sim.Gather.On) Crowd(dt);
            return Video.Page.End();
        }

        /// How much of a crowd comes to the next call or shift (CrowdRoom.cs).
        readonly CrowdRoom crowdRoom;
        readonly System.Diagnostics.Stopwatch making = new System.Diagnostics.Stopwatch();
        void Crowd(double dt)
        {
            var came = !loading && Desk.Mode == "play" && Play.World != null ? Sim.Gather.Of(Play.World) : 0;
            if (came > 0 && parts.Weak?.Invoke() != true) crowdRoom.Frame(dt * 1000, making.Elapsed.TotalMilliseconds, came, deps.settings.Quality == "auto" && governor.Quality != "high");
            else crowdRoom.Over();
            Sim.Gather.Share = crowdRoom.Share;
        }

        // ---- Before a call or shift is there ----

        bool loading, drawing;
        /// The loading card is up.
        public bool Waiting => loading;
        /// Real time since it began, and since the place was built.
        readonly System.Diagnostics.Stopwatch since = new System.Diagnostics.Stopwatch(), built = new System.Diagnostics.Stopwatch();
        double handed;
        /// The rules' step at which the play began behind the card.
        double began;
        int waits;
        readonly LoadingCard card = new LoadingCard();
        /// How much of a picture's time (ms) new things may take meanwhile, and how long (s) it may last once the place is built.
        const double LoadShare = 45, LoadMost = 2.5;
        /// Once a picture before the play has its turn. True: it has to wait. First the place is built beside the game, then it is handed to
        /// whoever draws in small shares, and then the play begins behind the card, until everybody in the street has a body.
        bool Loads(double dt)
        {
            if (!loading) return false;
            if (!since.IsRunning) since.Restart();
            waits++;
            if (!Views.Built(parts.Wrong))
            {
                drawing = false;
                built.Reset();
                return true;
            }
            built.Start();
            var late = built.Elapsed.TotalSeconds > LoadMost;
            parts.Screen.Share = LoadShare;
            if (!drawing)
            {
                // From where the player will stand: things far off come in a rougher version.
                var (w, cam) = (Play.World, Views.camera);
                if (w != null) cam.position.Set(w.officer.pos.x, w.officer.pos.y + 1.5, w.officer.pos.z);
                Views.level.Update(clock / 1000);
                Views.BeforeDraw(cam);
                parts.Screen.Render(Views.scene, cam, new PostParams(), dt);
                drawing = parts.Screen.Settled || late;
                handed = built.Elapsed.TotalSeconds;
                return true;
            }
            // (Who is in the street is only known once the rules have taken some steps. With the town there already the card was gone before that, and
            // everybody's body was made in one picture, 0.3 s into the play.)
            if (Views.Gently && Play.World?.tick - began >= 12 && Views.Everybody && parts.Screen.Settled || late)
            {
                var (all, after) = (since.Elapsed.TotalSeconds, built.Elapsed.TotalSeconds);
                parts.Say?.Invoke($"LOADED in {all:0.0} s and {waits} pictures: built {all - after:0.0}, handed over {handed:0.0}, people {after - handed:0.0}{(late ? ", not waited for the rest" + (parts.Screen.Settled ? "" : " of the street") + (Views.Everybody ? "" : " of the people") : "")}");
                Loaded();
                Tidy();
                return false;
            }
            if (!Views.Gently) began = Play.World?.tick ?? 0;
            Views.Gently = true;
            return false;
        }
        /// Building a place leaves up to a gigabyte behind that nobody has any more. Swept up by itself, that held up a picture in the first
        /// seconds of a call (77 ms in the bar fight on the PC), so it is done while nothing moves yet. Not for a call of a shift: that one begins
        /// in the middle of play.
        static void Tidy()
        {
            using var timed = Timed.Of("sweeping up after building");
            GC.Collect();
        }
        /// A call that began without the card: after its first picture, which is a slow one anyway.
        bool untidy;
        void Loaded()
        {
            (loading, drawing, waits, Views.Gently, parts.Screen.Share) = (false, false, 0, false, 0);
            since.Reset();
            built.Reset();
            card.Again();
            Play.DisplayAgain();
        }

        /// The same for the street behind the menus: dark until it is there, and the menus go on meanwhile. `veiled`: it can't be seen yet;
        /// `handing`: some of it is still on its way to whoever draws.
        bool veiled, handing;
        void Veil()
        {
            (veiled, handing) = (true, true);
            card.Dark(parts.Display);
        }
        void Unveil()
        {
            if (!handing) return;
            if (!loading) parts.Screen.Share = 0;
            if (veiled && Desk.Mode != "play") parts.Display?.Invoke(Array.Empty<double>(), "", true);
            (veiled, handing) = (false, false);
            built.Reset();
        }

        /// Co-op hosted on this computer.
        readonly Online.LanServer lan;
        /// The display shows the incident video's words.
        bool filmWords;
        readonly List<IPerson> away = new List<IPerson>();
        /// The street behind the title screen: a slow drift from the level's `menuCam` towards `menuLook` (or the start point).
        void Behind(double dt, double t)
        {
            if (Views.Building)
            {
                Veil();
                built.Reset();
                if (!Views.Built(parts.Wrong)) return;
                // The settings may have changed meanwhile.
                Views.level.SetShadowMapSize(Graphics.ShadowMap);
            }
            if (handing)
            {
                built.Start();
                parts.Screen.Share = veiled ? LoadShare : 8;
            }
            var cam = Views.camera;
            Views.level.Update(t);
            var points = MenuLevel().points;
            Sim.Vec3 from = points["menuCam"], to = points["menuLook"] ?? points["playerStart"];
            double fx = from?.x ?? -1.2, fy = from?.y ?? 1.45, fz = from?.z ?? -7;
            cam.position.Set(fx + Math.Sin(t * 0.07) * 1.5, fy, fz + Math.Sin(t * 0.05) * 1.2);
            cam.LookAt(to?.x ?? 0, to == null || to.y == 0 ? 1 : to.y, to?.z ?? 0);
            Views.FlashUpdate(dt);
            // Nothing is held out in front of the title screen, and the chest light stays off.
            chest.Set(0, 0, 0, 0, 0, false);
            chest.CamOff(0, 0, 0);
            var probing = deps.settings.Quality == "auto" && !probe.Done && !handing;
            // Not while the speed is measured: it takes up a part of the computer.
            if (!probing && !handing) Views.MeetTheTown();
            // A film covers all of this; only the speed check still needs it drawn.
            var covered = Menus.FilmCovers && !probing && !handing;
            parts.Screen.Covered = covered;
            if (covered) return;
            // The last call's people (or nobody's suspect, arms out, waiting for a first one) aren't extras here.
            away.Clear();
            void Hide(IPerson p)
            {
                if (p == null || !p.Bones.root.visible) return;
                p.Bones.root.visible = false;
                away.Add(p);
            }
            Hide(Views.driver);
            foreach (var p in Views.extras) Hide(p);
            foreach (var p in Views.civilians) Hide(p);
            var work = System.Diagnostics.Stopwatch.StartNew();
            Views.BeforeDraw(cam);
            parts.Screen.Render(Views.scene, cam, new PostParams(), dt);
            foreach (var p in away) p.Bones.root.visible = true;
            if (handing && parts.Screen.Settled) Unveil();
            else if (veiled && built.Elapsed.TotalSeconds > LoadMost)
            {
                veiled = false;
                parts.Display?.Invoke(Array.Empty<double>(), "", true);
            }
            if (!probing || !(probe.Feed(work.Elapsed.TotalMilliseconds) is { } ms)) return;
            governor.Reset(PerfProbe.Preset(ms, parts.Gpu));
            Use(Graphics);
        }

        /// For a film or a check: this call by itself, with somebody who walks up to the driver and talks to them.
        /// `quality`: with this graphics setting; null: as the settings say. `rough`: with somebody who shoots, chases and flies instead (Rough.cs).
        public void Alone(string call, double seed, string quality = null, bool rough = false)
        {
            if (quality != null)
            {
                deps.settings.Quality = quality;
                SettingsChanged();
            }
            Doc.ById("menu").Hidden = true;
            Menus.Filmed = true;
            // Nobody presses the start button, and that is what wakes the sound.
            Sounds.MarkCall();
            Sounds.Wake();
            var asked = call;
            // The horde is not a call of its own, but something that happens in the bar.
            var horde = call.StartsWith("horde");
            var scene = call.StartsWith("chaos:") ? call.Substring(6) : null;
            var crash = call.StartsWith("crash:") ? call.Substring(6) : null;
            if (scene != null || crash != null) call = Staged.Call;
            // "Hot Air", the march in inflatable suits.
            var march = call is "hot-air" or "hot-air:clip" or "hot-air:mess" or "hot-air:full" or "hot-air:above" or "hot-air:suit" or "hot-air:thief" or "hot-air:squash" or "hot-air:hydrant" or "hot-air:dance" or "hot-air:loose";
            // "crowd:60": that many people before the bar (Rules/Sim/Mobs.cs).
            var crowd = call.StartsWith("crowd:") ? int.Parse(call.Split(':')[1]) : -1;
            var beside = call.EndsWith(":side");
            if (crowd >= 0) call = "bar-fight";
            // "look:park-streaker": a call from above, with everybody who came to look (Rules/Sim/Gather.cs). "look:street": the town as a shift begins.
            // "pepper:park-streaker": that call, and the officer walks up to whoever is nearest and sprays them (MessFilm.cs).
            var pepper = call.StartsWith("pepper:");
            if (pepper) call = call.Substring(7);
            // "gun:shotgun", "gun:beanbag:far": one weapon and what it does (GunsFilm.cs).
            var gun = call.StartsWith("gun:") ? call.Split(':') : null;
            if (gun != null) call = GunsFilm.Call;
            var above = call.StartsWith("look:");
            if (above) call = call.Substring(5);
            // "look:bank-heist:close": the biggest group of them, from the front.
            var close = above && call.EndsWith(":close");
            if (close) call = call.Substring(0, call.Length - 6);
            if (call is "street" or "street:walk")
            {
                Desk.StartShift(Json.Object(("seed", seed), ("driverMode", "random"), ("twists", "random"), ("ragdoll", deps.settings.Ragdoll), ("time", "day")));
                Desk.Mode = "play";
                untidy = true;
                Sounds.Scene("world");
                if (call == "street") CrowdFilm.Street(Play); else CrowdFilm.Walk(Play);
                return;
            }
            // "shift:bank-heist": that call in the middle of a shift, as it comes to a player, seen through the officer's own camera (CrowdFilm.cs).
            if (call.StartsWith("shift:") && Files.ShiftCalls.Exists(c => c.id == call.Substring(6)))
            {
                Desk.StartShift(Json.Object(("seed", seed), ("driverMode", "random"), ("twists", "random"), ("ragdoll", deps.settings.Ragdoll), ("only", call.Substring(6)),
                    // At an hour when that call comes: the bar fight never does by day.
                    ("early", true), ("time", Files.ShiftCalls.Find(c => c.id == call.Substring(6)).when is { Count: > 0 } when ? when[0] : null)));
                Desk.Mode = "play";
                untidy = true;
                Sounds.Scene("world");
                CrowdFilm.InShift(Play);
                return;
            }
            // A name nobody knows would quietly play the first call there is.
            if (!horde && !march && Files.Book.Incident(call) == null)
                throw new ArgumentException($"No such call or scene: \"{asked}\". Calls: {string.Join(", ", Files.Book.Catalog.incidents.Concat(Files.Book.Real).Select(i => i.id))}. Before a call: look:, pepper:, shift:. By themselves: horde, look:street, look:street:walk, hot-air, hot-air:clip, :mess, :full, :above, :suit, :thief, :squash, :hydrant, :dance, :loose, gun:<beanbag, shotgun, rifle, pistol or spray>, crowd:<number>, chaos:<scene>, crash:<scene>.");
            var what = Json.Object(("mission", horde || march ? "bar-fight" : call), ("seed", seed), ("driverMode", "random"), ("twists", "random"), ("ragdoll", deps.settings.Ragdoll));
            if (horde) (what["horde"], what["driverMode"]) = (true, "comply");
            if (crowd >= 0) what["driverMode"] = "comply";
            if (gun != null) (what["driverMode"], what["twists"]) = (GunsFilm.Mode(gun[1]), "none");
            if (crowd > 0) what["mobs"] = CrowdFilm.Plans(crowd);
            if (march) (what["horde"], what["protest"], what["driverMode"]) = (true, true, "comply");
            Desk.Start(what);
            Desk.Mode = "play";
            untidy = true;
            Sounds.Scene("world");
            if (scene != null || crash != null)
            {
                deps.settings.CamFx = 0;
                if (crash != null) StagedCrashes.Begin(Play, crash); else Staged.Begin(Play, scene);
                return;
            }
            if (call is "hot-air:clip" or "hot-air:mess" or "hot-air:full" or "hot-air:above" or "hot-air:suit" or "hot-air:thief" or "hot-air:squash" or "hot-air:hydrant" or "hot-air:dance" or "hot-air:loose")
            {
                if (call == "hot-air:clip") MarchFilm.Begin(Play);
                else if (call == "hot-air:suit") MarchFilm.Suit(Play);
                else if (call == "hot-air:loose") MarchFilm.Loose(Play);
                else if (call == "hot-air:dance") MarchFilm.Dance(Play);
                else if (call == "hot-air:hydrant") MarchFilm.Hydrant(Play);
                else if (call == "hot-air:squash") MarchFilm.Squash(Play);
                else if (call == "hot-air:thief") MarchFilm.Thief(Play);
                else if (call == "hot-air:mess") MessFilm.Begin(Play);
                else if (call == "hot-air:above") MarchFilm.Above(Play);
                else MarchFilm.Full(Play);
                return;
            }
            if (march)
            {
                Play.TestInput = i =>
                {
                    var b = MarchBot.Input(Play.World);
                    (i.yaw, i.pitch, i.move, i.sprint, i.aim, i.fire, i.weapon, i.interact) = (b.yaw, b.pitch, b.move, b.sprint, b.aim, b.fire, b.weapon, b.interact);
                };
                return;
            }
            if (gun != null)
            {
                GunsFilm.Begin(Play, gun[1], gun.Contains("far"));
                return;
            }
            if (pepper)
            {
                MessFilm.Ordinary(Play);
                return;
            }
            if (above)
            {
                if (close) CrowdFilm.Close(Play); else CrowdFilm.Above(Play);
                return;
            }
            if (crowd >= 0)
            {
                CrowdFilm.Begin(Play, beside);
                return;
            }
            if (horde)
            {
                var high = call == "horde:above";
                if (high) CrowdFilm.Horde(Play);
                // Against a crowd, somebody who runs about and shoots.
                var bot = Sim.Chaos.ChaosBot(seed);
                Play.TestInput = i =>
                {
                    var b = bot(Play.World, 0);
                    if (high) Play.World.officer.hp = 100;
                    (i.yaw, i.pitch, i.move, i.sprint, i.aim, i.fire, i.reload, i.weapon) = (b.yaw, b.pitch, b.move, b.sprint, b.aim, b.fire, b.reload, b.weapon);
                };
                return;
            }
            var todo = new Queue<(double after, Action<Sim.PlayerInput> what)>(new (double, Action<Sim.PlayerInput>)[]
            {
                (0.5, i => i.command = "hands"), (3, i => i.ask = "why"), (6, i => i.command = "license"), (10, i => i.command = "out"),
            });
            if (rough) { Play.TestInput = Rough.Of(Play, seed); return; }
            double there = -1, yaw = double.NaN;
            // To somebody who is not in a car, round walls and through doors.
            var way = new List<Sim.Vec3>();
            double look = -1;
            Play.TestInput = i =>
            {
                var w = Play.World;
                Sim.Vec3 me = w.officer.pos, him = w.driver.pos;
                double To(double x, double z) => Math.Atan2(me.x - x, me.z - z);
                var seated = w.driver.state == "in_car";
                // In his car the way goes round it: out beside it on his side, along it, and then to his window.
                double sin = Math.Sin(w.driver.yaw), cos = Math.Cos(w.driver.yaw), dx = me.x - him.x, dz = me.z - him.z;
                double ahead = dx * sin + dz * cos, left = dx * cos - dz * sin;
                double x = him.x, z = him.z, far = Math.Sqrt(dx * dx + dz * dz);
                var walk = far > 2;
                if (seated)
                {
                    const double Lane = 1.7;
                    double a = 0.15, l = 1.25;
                    if (ahead < -1 || left < 0.9) (a, l) = left < Lane - 0.35 ? (Math.Max(ahead, -4), Lane) : (-0.3, Lane);
                    (x, z) = (him.x + sin * a + cos * l, him.z + cos * a - sin * l);
                    walk = Math.Abs(ahead - 0.15) > 0.25 || Math.Abs(left - 1.25) > 0.25;
                }
                else if (walk)
                {
                    if (w.t >= look) (way, look) = (Sim.Nav.FindPath(w.level, me, him) ?? new List<Sim.Vec3>(), w.t + 1);
                    while (way.Count > 1 && Math.Abs(way[0].x - me.x) + Math.Abs(way[0].z - me.z) < 0.6) way.RemoveAt(0);
                    if (way.Count > 0) (x, z) = (way[0].x, way[0].z);
                }
                if (!walk) (x, z) = (him.x, him.z);
                if (there < 0 && (!walk || !seated)) there = w.t;
                // He turns like somebody, not all at once.
                var want = To(x, z);
                if (double.IsNaN(yaw)) yaw = want;
                var turn = Math.Atan2(Math.Sin(want - yaw), Math.Cos(want - yaw));
                yaw += Math.Max(-0.12, Math.Min(0.12, turn));
                (i.yaw, i.pitch) = (yaw, walk ? -0.05 : Math.Atan2(-0.25, Math.Max(far, 0.5)));
                i.move = new Sim.XZ { x = 0, z = walk && Math.Abs(turn) < 0.6 ? 1 : 0 };
                while (there >= 0 && todo.Count > 0 && w.t - there >= todo.Peek().after) todo.Dequeue().what(i);
            };
        }

        // ---- The graphics ----

        readonly PerfGovernor governor;
        /// Auto's first guess comes from timing a few pictures of the menu; again each time Auto is picked.
        PerfProbe probe = new PerfProbe();
        bool wasAuto = true;
        string used;

        public QualityPreset Graphics
        {
            get
            {
                var s = deps.settings;
                return s.Quality == "custom" ? s.Custom : s.Quality == "auto" ? QualityPreset.Auto(governor.Quality) : QualityPreset.Of(s.Quality);
            }
        }
        void Use(QualityPreset q)
        {
            if (q.Key == used) return;
            used = q.Key;
            BodyShapes.Low = q.Sculpt == "low";
            // Fewer of a crowd move in one picture on a slow computer; what they do stays the same.
            Glances.Most = q.Sculpt == "low" ? 6 : q.ShadowMap < 2048 ? 9 : 12;
            parts.Screen.SetQuality(q);
            Views.level.SetShadowMapSize(q.ShadowMap);
        }
        /// The volumes follow by themselves (LiveSounds.cs).
        public void SettingsChanged()
        {
            if (Menus != null) deps.settings = Menus.Settings;
            var quality = deps.settings.Quality;
            if (quality != "auto" && quality != "custom") governor.Reset(quality);
            if (quality == "auto" && !wasAuto)
            {
                probe = new PerfProbe();
                governor.Reset("medium");
            }
            wasAuto = quality == "auto";
            Use(Graphics);
        }
        public void CosmeticsChanged(Uniform uniform, Livery livery)
        {
            PaintedCars.SetLivery(livery.Id);
            WeaponModels.SetSleeveColor(uniform.Sleeve);
            Views.SetUniform(uniform.Top, uniform.Bottom);
        }
        public void ResetExposure() => parts.Screen.ResetExposure();
        public (double geometries, double textures, double programs) Memory => parts.Screen.Kept;
        /// The computer slept and is awake again (Slept.cs).
        public void Woke()
        {
            governor.Woke();
            crowdRoom.Over();
        }
        public double? Fps => governor.AvgMs > 0 ? 1000 / governor.AvgMs : (double?)null;
        public (double top, double height) Picture => (0, PageWindow.Top.H);

        // ---- The hints ----

        bool IHintStore.Enabled => deps.settings.Hints;
        int IHintStore.Uses(string id) => (int)(Menus?.HintUses(id) ?? 0);
        void IHintStore.Use(string id) => Menus?.HintUsed(id);

        sealed class Remembers : IVideoMemory
        {
            readonly Store store;
            public Remembers(Store store) => this.store = store;
            public string Get(string name) => store.Get(name);
            public void Set(string name, string text) => store.Set(name, text);
        }

        /// The game is being closed.
        public void Closing()
        {
            Menus.Closing();
            Room.Bye();
            lan.Dispose();
        }
    }
}
