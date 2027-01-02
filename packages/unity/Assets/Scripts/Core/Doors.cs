using System;
using System.Collections.Generic;
using PaidLeave.Front;

namespace PaidLeave.Core
{
    // client/src/app.ts in two halves. Front/App/Menus.cs has the save, the settings and every screen. The other half makes the
    // renderer, the views, the play, the sound and the connection, and runs the pictures. This is all they know of each other. No Unity
    // types: worlds, shifts, reviews and recordings go through as `Json`, or as a number that stands for them.

    /// How the play stands. The other half keeps one of these up to date, also between pictures: a button asks it too.
    public sealed class PlayState
    {
        /// Seconds since the last picture, and the page's clock in thousandths (`performance.now()`, `Clock.Now`).
        public double Dt, Now;
        /// `play.input.paused`.
        public bool Paused;
        /// `play.world`, `play.shift` and `play.coop` are there. `World` and `Shift` are 0 without one, and another number for each new one.
        public int World, Shift;
        public bool Coop;
        /// Which officer this player is (`play.coop?.me ?? 0`).
        public int Me;
        /// Of the world: its incident's id, whether that is the tutorial, the seed, and the seconds on its clock.
        public string Call;
        public bool Tutorial;
        public double Seed, T;
        /// Of the shift: seed, seconds, whether it is the ride-along or a Daily, and whether a call is under way in it.
        public double ShiftSeed, ShiftT;
        public bool ShiftTutorial, ShiftDaily, ShiftOnCall;
        /// The shift has ended; or, on a single call, `isFinished(world)`.
        public bool Over;
        /// Two players act out a scene: bridge/front/actScene.ts. Null: nobody does.
        public Json Act;
        /// The horde (bridge/front/hordeHud.ts), or null; and how many raccoons to count (bridge/front/raccoonHud.ts).
        public Json Horde;
        public double Raccoons;
        /// The world is the patrol map; then where the camera is and which way it looks.
        public bool OnPatrolMap;
        public double X, Z, Dx, Dz;
        /// What happened in this world since it was last here, as the rules say it; in a new one, all there is. Only `search`, `found`,
        /// `duel` and `secret` are read.
        public IReadOnlyList<Json> Events = Array.Empty<Json>();
        /// The world's officers by name; null for one without.
        public IReadOnlyList<string> Officers = Array.Empty<string>();
        /// How many calls of the shift are done with a result, and the last of those results (`outcome`, `ia`).
        public int CallsDone;
        public Json LastResult;
    }

    /// The menus ask the play. Nothing here comes back into the menus before it returns, but for what it says.
    public interface ICalls
    {
        PlayState Now { get; }
        /// menu, play, review, video or clip. The other half keeps it, and only the menus change it.
        string Mode { get; set; }
        /// Makes the world of one call and puts the player in it. Everything is decided: mission, seed, driverMode, twists, ragdoll (the
        /// setting's name), and where given levelId, suspectAt, site, car, traffic, civilians, horde, bigJump, k9, boom, temper, personality,
        /// reason, record, officers, time.
        void Start(Json options);
        /// Makes a Patrol Shift and starts it: seed, driverMode, twists, ragdoll, and where given tutorial (the ride-along's id), length,
        /// spike, pursuitRun, freeRoam, firstShift, early, mods, daily, time. Gives its time of day: day, dusk or night.
        string StartShift(Json options);
        /// `play.stop()`: from here on `Now` has no world, no shift and nobody else.
        void Stop();
        void Pause();
        void Resume();
        /// The settings changed (and are saved): graphics, bodies and volumes follow.
        void SettingsChanged();
        /// The officer, the sleeves and the patrol cars wear this from now on.
        void CosmeticsChanged(Uniform uniform, Livery livery);
        /// The picked call's own level stands behind the menu. `plain`: with its own sky again.
        void ShowLevel(string mission, bool plain);
        /// A level from the editor is played in place of its file; null: the files again.
        void SetTryOut(Json level);
        /// The graphics in force: a preset, the one Auto chose, or the player's own mix.
        QualityPreset Graphics { get; }
        /// How many shapes, pictures and shaders the graphics card holds.
        (double geometries, double textures, double programs) Memory { get; }
        /// Null before the first pictures.
        double? Fps { get; }
        /// Where the picture is on the page: its top and its height, as `getBoundingClientRect` tells it.
        (double top, double height) Picture { get; }
    }

    public interface ISounds
    {
        /// The first click or key: from here on there is sound (`initAudio`). Asked again it does nothing.
        void Wake();
        /// world, menu or quiet.
        void Scene(string name);
        /// rankUp, disaster or clean.
        void Sting(string name);
        void StopSpeech();
        /// A new call: the count of voices starts anew. And that count in words, for the developer menu.
        void MarkCall();
        string VoicesLine();
        void HoverTick();
        void Click();
        void CardSlam();
        void CardStamp();
        /// The friends' voices go into a film that is being made (`updateClipMics`), asked every picture while one is.
        void FilmVoices();
        /// The computer's own voice for lines without a recording.
        bool BrowserVoice { get; set; }
    }

    /// The co-op room (net/coop.ts), beyond what the menus' own parts read of it. `pick` is a `MissionPick`.
    public interface ICoopRoom : ICoop
    {
        /// Which officer this player is in the room's call; -1 without one.
        int Me { get; }
        /// `coop.world` and `coop.shift`: the last call or shift of the room, also after it ended.
        bool HasWorld { get; }
        bool HasShift { get; }
        Json Mission { get; }
        bool Rejoining { get; }
        void Host(string name, Json pick);
        void Join(string code, string name);
        void Start(Json pick);
        void Stop();
        void StepOut();
        void StepIn();
        void Leave();
        /// The host's video, for the others: `WatchState`.
        void Watch(Json state);
        /// `lag.summary()`, and the text for "Copy lag report".
        Json Lag();
        string LagReport();
        /// The seat kept from before (its room's code, or null), taking it again (false: not possible), and keeping it when the game closes.
        string SavedSeat { get; }
        bool ComeBack();
        void KeepForLater();
    }
    /// The voices of the room (net/voice.ts).
    public interface IRoomVoice : IVoiceControls, IVoiceState
    {
        void Start();
        void Stop();
        /// Who is in the room changed.
        void Sync();
        /// Every picture of a co-op call.
        void Update();
    }

    /// A film as it lies on this computer.
    public sealed class FilmFile
    {
        public string Path, Ext;
        public double Seconds, Bytes;
    }
    /// A clip being made. Whoever makes it calls `Progress` (0 to 1) and in the end `Then` once.
    public sealed class ClipJob
    {
        public Action<double> Progress = _ => { };
        /// The film; or null and why not; or null twice when it was called off.
        public Action<FilmFile, string> Then = (f, why) => { };
        public bool Cancelled { get; private set; }
        public void Cancel() => Cancelled = true;
    }
    /// The incident video (video/player.ts). `rec` and `review` are what came with a finished call. A part of a reel: `{ rec, review, start,
    /// end, label, ... }`, as it came with a finished shift.
    public interface IVideos
    {
        /// `quiet`: only for a clip, with nothing of it on the screen.
        void Start(Json rec, Json review, int me, bool quiet = false);
        void PlayBest(IReadOnlyList<Json> parts, int me, Action done);
        /// Closes it; the other half says `IScreens.VideoClosed` before this returns, as when the player closes it.
        void Exit();
        /// The shift's best moments are on.
        bool ShowsBest { get; }
        /// Where the video is (`watchState()`), and following somebody else's.
        Json WatchState();
        void Follow(Json state);
        /// The player's buttons under the video.
        void Buttons(bool on);
        /// Why this computer cannot make a clip, or null.
        string CannotClip();
        /// Of the video that was started last. `background`: the player reads the review meanwhile.
        void MakeClip(double start, double end, string format, bool background, ClipJob job);
        /// `card`: title, awards, lines, faceBlur.
        void MakeReel(IReadOnlyList<Json> parts, Json card, string format, int me, ClipJob job);
        void MakeStill(double at, string format, Action<FilmFile, string> then);
        /// The computer's own way to share a file, or null where there is none.
        Action ShareSheet(FilmFile film, string name, string title);
    }
    /// What films the play itself (bugClip.ts): the last seconds for a bug report, and whole calls and scenes.
    public interface IFilms
    {
        bool Supported { get; }
        bool Recording { get; }
        void Tick(double ms, bool playing, bool paused);
        /// Ends it now; the film comes later (null: there is none).
        void Take(Action<FilmFile> then);
        void CallTick(double ms, bool paused);
        void CallTake(Action<IReadOnlyList<FilmFile>> then);
        void CallStop();
    }

    /// Reports and numbers on their way out (Net/Desk.cs).
    public interface IReports
    {
        /// The commit and date of this build, and which computer it runs on.
        string Build { get; }
        string System { get; }
        /// Whether this build can send films at all.
        bool Sends { get; }
        /// The last lines of the game's own log, or null.
        string LogTail();
        /// `kind`: bug, rating or scene. The answer is `Desk.Told`: `{ ok: true, issue }` or `{ ok: false, reason }`.
        void Send(string kind, string text, Json context, Action<Json> then);
        /// Gives the number the film got, or null. `replay`: this recording goes with it, packed, as `replayName`; or null.
        void SendFilm(string text, FilmFile film, string name, Json about, Json replay, string replayName, double waitMs, Action<string> then);
        /// One anonymous number. `allowed`: the player shares them. `Flush` sends what waits.
        void Count(Json what, bool allowed);
        void Flush(bool allowed);
    }

    /// What the game has to play and to find, as JSON (client/src/content.ts). In the demo the lists are the demo's.
    public sealed class Contents
    {
        /// Every ordinary call; the story calls in the order of the board; the Real Calls.
        public IReadOnlyList<Json> Calls = Array.Empty<Json>(), Cases = Array.Empty<Json>(), Real = Array.Empty<Json>();
        public string RideAlong = "ride-along";
        /// Every call of the catalog in its order, with the level it plays on; and every level file as written, by id. For the editor.
        public IReadOnlyList<(string id, string level)> Catalog = Array.Empty<(string, string)>();
        public Json Levels = Json.Object();
        /// How many calls and cases the full game has.
        public int FullCalls, FullCases;
        /// `TOWN_SECRETS` and `PERSONALITIES` of the rules.
        public IReadOnlyList<Json> Secrets = Array.Empty<Json>(), Personalities = Array.Empty<Json>();
        /// The calls folder, checked (`checkCallFiles`); null: this computer has no such folder.
        public IReadOnlyList<Json> Community;
    }

    /// Everything the menus are given.
    public sealed class MenuDoors
    {
        public ICalls Calls;
        public ISounds Sounds;
        public ICoopRoom Room;
        public IRoomVoice Voice;
        public IVideos Videos;
        public IFilms Films;
        public IReports Reports;
        public Contents Contents;
        /// The lobby's microphone test, and the one in the settings.
        public IMicInput Mic;
        public MicUi.Hooks MicTest;
        /// The co-op server on this very computer; null: it cannot.
        public ILanServer Lan;
        public Action<Art, Livery> DrawLivery;
        public Action OpenCallsFolder;
        /// Lets go of the mouse if a call still holds it, for the level editor.
        public Action FreeMouse;
        /// Ends the game; null: the menu has no such button.
        public Action Quit;
        /// The whole screen (true) or a window; null: there is no choice.
        public Action<bool> Full;
    }

    /// The other half tells the menus. `Menus` is this.
    public interface IScreens
    {
        /// Once a picture, before the play's own step.
        void Turn(PlayState now);
        /// A single call is over, or the ride-along's. Not stopped yet: the menus do that. All of it is worked out: id, title, seed, t,
        /// `tutorial`, `caseTitle` (a story call's), `endings` (its named endings), `ending` (the one it earned: id, name, text; or none), `review`
        /// (bridge/front/review.ts `reviewFacts`, with `you` in co-op), `recording`, `moments` (`pickMoments`) and `best` (`pickBestMoment`).
        /// Of a scene or a horde run: `act` or `horde`, as in `PlayState`, and nothing else. `recording` is whatever finds the footage again; the
        /// menus read its incidentId, seed and duration.
        void CallFinished(Json call);
        /// `shiftReportFacts` of bridge/front/review.ts, and: `tutorial` with `lastCall` (what `CallFinished` gets) if there was one; of each
        /// call incidentId, offeredAt, acceptedAt, endedAt, and with footage `review`, `recording` and `ending`; `best`: the parts of
        /// `planBest`; `talk`: the part to show when there are none (the last call's best moment, at most 8 seconds), or null.
        void ShiftFinished(Json shift);
        /// The video went away: the player closed it, it was over, or `IVideos.Exit`.
        void VideoClosed();
        /// "Share" in the video, with the stretch the player marked.
        void ShareMarked(double start, double end);

        /// A co-op call or shift is about to be put on the screen, and then: it is there. `mods`: the shift's; `shift` false: a single call.
        void CoopStarting();
        void CoopStarted(bool shift, int me, IReadOnlyList<string> mods);
        void RoomChanged();
        void RoomError(string text);
        void RoomClosed();
        /// The host ended the call.
        void RoomEnded();
        /// back, over, reopened or gone.
        void RoomStranded(string why);
        /// The host's video moved on: a `WatchState`.
        void RoomWatch(Json state);
        /// This player watches the host's video.
        bool Following { get; }

        Settings Settings { get; }
        bool RideAlongDone { get; }
        /// The hints on the display: how often each was used.
        double HintUses(string id);
        void HintUsed(string id);
        /// Puts the player's own uniform back on, after a scene.
        void Dress();
        /// A clip is being made behind the review: the picture belongs to that.
        bool MakingClip { get; }
        /// A film covers the title screen: nothing behind it has to be drawn.
        bool FilmCovers { get; }
        /// What a report carries of this moment, also for a crash.
        Json Context();
        /// The game closes.
        void Closing();
    }
}
