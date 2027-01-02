using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using PaidLeave.Core;

namespace PaidLeave.Front
{
    using FilmFile = PaidLeave.Core.FilmFile;
    /// Every screen of the game and what its buttons do: the half of client/src/app.ts that has the save and the settings. The other
    /// half makes the worlds and draws them; Core/Doors.cs is what the two know of each other. It wants the page to be there (`Doc.Open`).
    ///
    /// This file has what every group of screens needs. The groups are the other files of this class, and each plugs in by writing the
    /// `partial void` methods below that carry its name. A group that is not there is simply not called.
    public sealed partial class Menus : IScreens
    {
        // ---- MenusTitle: the career, the Daily, the title's badge and credits, the calls folder, the developer menu, the welcome ----
        /// Before the menu: the Daily's panel and strip, the twists, the career and the locker.
        partial void BindCareer();
        /// After the menu: credits, five clicks on the badge, the horde's button for developers, the calls folder.
        partial void BindTitle();
        partial void BindDev();
        /// The note about the numbers, the stamp of this build and what is new.
        partial void BindWelcome();
        /// The twists of an ordinary shift, as the settings have them now.
        partial void ShowMutators();
        /// What the developer pinned for the traffic stop: personality, reason, record.
        partial void PinStop(ref Json stop);

        // ---- MenusStart: a call or a shift begins; the boards, the scenes, the level editor, the notes in the corner ----
        /// The names of debugApi.ts `StartOpts`: mission, seed, driverMode, twists, shift, daily, rideAlong, horde, stop, rate, ...
        partial void Start(Json o);
        partial void StartShift(Json o);
        /// The Spike Strip and the swarm, before the menu; then the case board and the Real Calls.
        partial void BindStarts();
        partial void BindBoards();
        /// The clock over a scene that is acted out, and the card that sends its film.
        partial void BindScene();
        /// Patrol Shift, free roam and the level editor.
        partial void BindShifts();
        /// The co-op screen's scenes to pick, and who watches for the town's secrets.
        partial void BindActs();
        /// `back`: the level editor takes the player back, so the menu stays away.
        partial void BackToEditor(ref bool back);
        /// The scene is over (or the host stopped it): `act` as in `PlayState`.
        partial void EndScene(Json act);
        /// Another call begins: the card of a scene goes, unless its film waits to be sent.
        partial void HideSceneCard();
        partial void TurnScene(PlayState now);
        /// Only in a call: what was found, duels, Code 4 and the town's secrets.
        partial void TurnToasts(PlayState now);

        // ---- MenusRoom, MenusClips, MenusBugs: co-op, clips to share, the pause and the bug report ----
        partial void BindBugs();
        partial void BindPause();
        partial void BindClips();
        partial void BindRoom();
        /// The last thing of all: the seat kept from before.
        partial void TakeSeatAgain();
        partial void LeaveRoom();
        /// A line on the co-op screen.
        partial void RoomSays(string text);
        /// After a co-op call the button "again" says where it goes.
        partial void LabelAgain();
        /// The clip of the best moment is made while the player reads the review; or no longer.
        partial void SchedulePrep();
        partial void StopPrep();
        /// `marked`: a stretch of the call; null: its best moment.
        partial void ShareClip((double start, double end)? marked);
        partial void ShareReel();
        partial void TurnBugs(PlayState now, double ms);
        partial void TurnPause(PlayState now);
        partial void TurnRoom(PlayState now);
        partial void CoopStarting();
        partial void CoopStarted(bool shift, int me, IReadOnlyList<string> mods);
        partial void RoomChanged();
        partial void RoomClosed();
        partial void RoomEnded();
        partial void RoomStranded(string why);
        partial void RoomWatch(Json state);

        // ---- MenusEnd, MenusScores: the review, the shift report, the video, Rate the calls ----
        partial void BindScores();
        /// R and C on the review.
        partial void BindReview();
        partial void HideScores();
        partial void CallFinished(Json call);
        partial void ShiftFinished(Json shift);
        partial void VideoClosed();
        /// The video of one call of the shift by its number, and of the call just finished.
        partial void WatchShift(double n);
        partial void WatchCall();

        // ---- What they share ----
        const string Community = "community:";
        /// Spike Strip in the co-op room's call list: not a call but a shift with only the chase in it.
        const string SpikeStrip = "spike-strip";
        /// A long shift, in seconds (`LONG_SHIFT_LENGTH`), and how long a film may take on its way out (`FILM_WAIT_MS`).
        const double LongShift = 30 * 60, FilmWaitMs = 5 * 60000;

        readonly MenuDoors d;
        readonly ICalls calls;
        readonly ISounds sounds;
        readonly Contents all;
        readonly MenuUi menu;
        readonly HordeHud hordeHud;
        readonly HotAirHud hotAirHud = new HotAirHud();
        readonly RaccoonHud raccoonHud;
        readonly BackdropUi backdrop;
        readonly Action applyUiScale;
        readonly El career;
        Action saveShown = () => { };
        /// Change it only with `Keep`.
        SaveData save;
        double lastNow;
        string toastMode;

// Some of these are written by one group and read by another, and this file does neither.
#pragma warning disable CS0169, CS0414, CS0649
        /// How the solo call or shift under way was started (seed included), so Restart can run it again. MenusStart writes it.
        Json lastRun = Json.Object();
        /// The Daily Shift being played (solo), if any. MenusStart writes it.
        SaveData.DailyRun dailyRun;
        /// The call just finished, as `IScreens.CallFinished` gave it, and its review; the shift just finished, while its report is up. MenusEnd.
        Json lastCall, lastReview, lastShift;
        /// After a shift: the number of the call whose video is open (the room opens the same one). MenusEnd.
        double? watchN;
        /// What the room last heard of this player's video. A video that opens forgets it (MenusEnd), MenusRoom writes it.
        Json sentWatch;
        /// A guest who closed the host's video stays out of it until the next one. MenusEnd and MenusRoom.
        bool declined;
        /// MenusClips says so while it makes one behind the review.
        bool makingClip;
        /// What the co-op room plays when it is not an ordinary call: a case, a Real Call or the Spike Strip chase.
        string coopPickId;
#pragma warning restore CS0169, CS0414, CS0649

        public Settings Settings { get; }
        /// Following the co-op host's video (it opened because theirs did).
        public bool Following { get; private set; }
        public bool MakingClip => makingClip;
        public bool FilmCovers => backdrop.Covering;
        string Mode { get => calls.Mode; set => calls.Mode = value; }
        PlayState Now => calls.Now;

        public Menus(MenuDoors doors)
        {
            d = doors;
            (calls, sounds, all) = (d.Calls, d.Sounds, d.Contents);
            (NewsUi.CardSlam, NewsUi.CardStamp) = (sounds.CardSlam, sounds.CardStamp);
            Settings = Settings.Load();
            applyUiScale = UiScaleUi.Bind(Settings);
            save = SaveData.Load();
            career = Doc.ById("careerLine");
            Dress();
            BindCareer();
            SaveToolsUi.Bind(() => save, Another);
            ApplySettings();

            BindStarts();
            menu = MenuUi.Bind(Settings, all.Calls, new MenuUi.Hooks
            {
                OnceOver = true,
                OnChange = () =>
                {
                    SettingsChanged();
                    calls.ShowLevel(Settings.Mission, false);
                    ShowCareer();
                },
                OnStart = () => Start(Json.Object()),
                OnQuickStart = id =>
                {
                    var how = Json.Object(("mission", id));
                    if (id == "traffic-stop")
                    {
                        var stop = Json.Object();
                        PinStop(ref stop);
                        how["stop"] = stop;
                    }
                    Start(how);
                },
                // The ride-along tutorial: the sergeant's scripted call, with a compliant driver and no twists.
                OnRideAlong = () => Start(Json.Object(("rideAlong", true))),
                OnShift = () => StartShift(Json.Object()),
                Graphics = () => calls.Graphics, HoverTick = sounds.HoverTick, Click = sounds.Click, Mic = d.MicTest,
                Coop = new MenuUi.CoopCases
                {
                    Cases = all.Cases,
                    Others = new[]
                    {
                        Json.Object(("label", "Real Calls"), ("calls", Json.List(all.Real.Select(c => Json.Object(("id", c["id"]), ("title", Short(c["title"].Text))))))),
                        Json.Object(("label", "Chase"), ("calls", Json.List(new[] { Json.Object(("id", SpikeStrip), ("title", "Spike Strip")) }))),
                    },
                    Get = () => coopPickId, Set = id => coopPickId = id, Open = id => Find(all.Cases, id) is { } c && CasesUi.Open(c["case"], save),
                },
            });
            hordeHud = new HordeHud(() => (calls.Memory.geometries, calls.Memory.textures), AddressUi.Has("hordeStats"));
            raccoonHud = new RaccoonHud();
            BindTitle();
            BindBoards();
            menu.SetRideAlongDone(save.RideAlongDone);
            BindDev();
            Press("shiftOptBtn", () => ShowMutators());
            ShowMutators();
            if (d.Quit != null && Doc.ById("quitBtn") is { } quit)
            {
                quit.Hidden = false;
                quit.On("click", d.Quit);
            }
            if (d.Full != null) FullScreenUi.Bind(d.Full);

            // Sound starts with the first click or key press on the title screen, and the menu music with it.
            Action<Happening> wake = null;
            wake = _ =>
            {
                Doc.Off("pointerdown", wake);
                Doc.Off("keydown", wake);
                sounds.Wake();
            };
            Doc.On("pointerdown", wake);
            Doc.On("keydown", wake);

            Track(Json.Object(("type", "session")));
            Clock.SetInterval(() => d.Reports.Flush(Shares), 30000);
            BrowserSaveUi.Bind(() => save, Another);
            BindWelcome();
            BindScores();
            BindScene();
            BindBugs();
            BindPause();
            BindShifts();
            // Test pages keep the plain 3D menu (a film on top of software drawing starves everything), unless asked.
            backdrop = BackdropUi.Bind(!AddressUi.Has("test") || AddressUi.Has("film"));
            BindClips();
            BindReview();
            BindRoom();
            BindActs();
            toastMode = Mode;
            ShowCareer();
            TakeSeatAgain();
            UiScaleUi.Fit();
        }

        // ---- Small help ----
        static void Press(string id, Action f) => Doc.ById(id)?.On("click", f);
        static string Short(string title) => title.Split(':')[0];
        static Json Texts(IEnumerable<string> of) => Json.List(of.Select(t => (Json)t));
        /// Something that may not be there: then the field is left out.
        static Json Or(string text) => text == null ? null : (Json)text;
        static Json Or(double? n) => n is { } v ? (Json)v : null;
        static Json Find(IReadOnlyList<Json> of, string id) => of.FirstOrDefault(c => c["id"].Text == id);
        /// `incidentById`: the call with this id, or the first of the catalog when nobody knows it (a stale setting).
        string CallId(string id) => all.Catalog.Count == 0 || all.Catalog.Any(c => c.id == id) || Find(all.Real, id) != null ? id : all.Catalog[0].id;
        Json Call(string id) => Find(all.Calls, id) ?? Find(all.Cases, id) ?? Find(all.Real, id);
        /// What a call is called before the colon.
        string TitleOf(string id) => Call(CallId(id)) is { } c ? Short(c["title"].Text) : id;
        string KeyName(string action) => Keys.Label(Keys.Resolve(Settings.Keys)[action]);
        /// The same run with a new seed (a Daily Shift keeps the day's own, and plays as practice).
        static Json FreshSeed(Json how)
        {
            var rest = how.Copy();
            rest.Remove("seed");
            return rest;
        }
        static string HeadlineText(Json review)
        {
            var h = review["headline"];
            return $"{h["headline"].Text}\n{h["sub"].Text}\n— {h["paper"].Text}";
        }
        /// The shift's best moments; asked for by hand on a shift where nothing happened, the last call's talk.
        static IReadOnlyList<Json> BestParts(Json shift) =>
            shift["best"].Each().Count > 0 ? shift["best"].Items : shift["talk"].Yes() ? new[] { shift["talk"] } : Array.Empty<Json>();
        /// `clipFileName`: what a film is called in the downloads, with `what` it is of.
        static string FilmName(string ext, string what = "bug")
        {
            var at = TimeZoneInfo.ConvertTimeFromUtc(new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(Clock.Date()), SaveData.Zone);
            return $"paid-leave-{what}-{at.ToString("yyyy-MM-dd-HHmmss", CultureInfo.InvariantCulture)}.{ext}";
        }
        static string Mb(FilmFile f) => Js.Fixed(f.Bytes / 1e6, 1);
        /// Puts a film with the player's downloads. False: it could not.
        static bool Download(FilmFile f, string name) => Doc.Host != null && Doc.Host.Keep(name, f.Path);

        // ---- The save and the settings ----
        /// The only way another save takes the place of this one: it is on the disk at once.
        void Keep(SaveData s)
        {
            save = s;
            save.Write();
        }
        /// An import, a reset or the browser game's save: already on the disk, the old one put aside.
        void Another(SaveData s)
        {
            save = s;
            ShowCareer();
        }
        void SettingsChanged()
        {
            Settings.Save();
            ApplySettings();
        }
        void ApplySettings()
        {
            applyUiScale();
            calls.SettingsChanged();
        }
        /// Dresses the officer, sleeves and patrol car in what the player picked and has unlocked.
        public void Dress()
        {
            var rank = Rank.Progress(save.Xp).Rank;
            Locker.RankNow = rank;
            var (uniform, livery) = Locker.Wearable(save.Cosmetics, rank);
            calls.CosmeticsChanged(Locker.UniformOf(uniform), Locker.LiveryOf(livery));
        }
        /// For a screen that shows something of the save: `show` runs whenever that changed, and once when everything is there.
        void WhenSaveShows(Action show) => saveShown += show;
        /// Call it after `Keep` when a screen shows what changed.
        void ShowCareer()
        {
            menu.SetFirstShift(save.IsFirstShift);
            Dress();
            saveShown();
            if (career == null) return;
            career.Hidden = save.Count("calls") == 0;
            career.TextContent = save.CareerText(CallId(Settings.Mission));
        }
        /// Done or skipped: the title screen stops pushing the ride-along.
        void MarkRideAlong()
        {
            Keep(save.WithTutorial("rideAlong", true));
            menu.SetRideAlongDone(true);
        }
        public bool RideAlongDone => save.RideAlongDone;
        public double HintUses(string id) => save.HintUses(id);
        public void HintUsed(string id) => Keep(save.WithTutorial("hint." + id, save.HintUses(id) + 1));

        // ---- From one mode to the next ----
        void StopPlay()
        {
            calls.Stop();
            sounds.StopSpeech();
            // At once: the next picture is already the video or a card.
            ToastUi.ClearCall();
        }
        /// A world was made: the player is in it.
        void Playing()
        {
            Mode = "play";
            sounds.Scene("world");
            menu.Hide();
        }
        /// The review or the shift report is about to come up.
        double readingAt;
        void Reading()
        {
            if (Mode != "review") readingAt = Clock.Now;
            Mode = "review";
            sounds.Scene("quiet");
        }
        public void ToMenu()
        {
            ReviewUi.Hide();
            sounds.StopSpeech();
            Mode = "menu";
            DailyUi.HideShiftCard();
            // The title screen's camera is placed for the picked call's own level, not for the map the last call or shift left on
            // show (the same backdrop every time).
            calls.ShowLevel(Settings.Mission, true);
            sounds.Scene("menu");
            var back = false;
            BackToEditor(ref back);
            if (back) return;
            var inRoom = d.Room.Status == "lobby" || d.Room.Status == "playing" || d.Room.Status == "ended";
            // "On the call as ..." is over.
            if (inRoom) RoomSays("");
            menu.Show(inRoom ? "coop" : menu.Screen == "dev" ? "dev" : "home");
        }
        /// To the Co-op screen: the lobby, or the form when the room is gone.
        void ToCoop()
        {
            ToMenu();
            menu.Go("coop");
        }

        // ---- The co-op room's next call ----
        /// Picks it for the co-op room and opens the co-op screen.
        void HostCoop(string id)
        {
            coopPickId = id;
            menu.Go("coop");
        }
        Json CoopPick()
        {
            var call = CallId(Settings.Mission);
            if (coopPickId == SpikeStrip)
                return Json.Object(("incidentId", call), ("driverMode", Settings.Driver), ("ragdoll", Settings.Ragdoll), ("shift", Json.Object(("pursuitRun", true))));
            return Json.Object(("incidentId", coopPickId ?? call), ("driverMode", coopPickId != null ? "random" : Settings.Driver), ("ragdoll", Settings.Ragdoll));
        }
        Json HordePick()
        {
            var pick = CoopPick();
            pick.Remove("shift");
            (pick["horde"], pick["driverMode"]) = (true, "comply");
            return pick;
        }
        Json MarchPick()
        {
            var pick = HordePick();
            pick["protest"] = true;
            return pick;
        }
        /// The host of a co-op room watching their call's video: the room watches along.
        bool HostingWatch => d.Room.IsHost && (d.Room.HasWorld || d.Room.HasShift) && (d.Room.Status == "ended" || d.Room.Status == "lobby");

        // ---- Numbers and reports ----
        /// Anonymous numbers go out: off in test runs unless a test asks (?beta=1), and whenever the player turns them off.
        static bool MayShare => !AddressUi.Has("test") || AddressUi.Has("beta");
        bool Shares => MayShare && Settings.ShareNumbers;
        void Track(Json what) => d.Reports.Count(what, Shares);
        /// What a bug or crash report carries, so the developers can replay it.
        public Json Context()
        {
            var now = Now;
            var world = now.World != 0;
            return Json.Object(
                ("build", d.Reports.Build), ("mode", Mode), ("call", world ? Or(now.Call) : null), ("seed", world ? now.Seed : lastRun["seed"]),
                ("shift", now.Shift != 0 ? $"seed {Js.Str(now.ShiftSeed)}, {Js.Str(Js.Round(now.ShiftT))} s in" : null),
                ("at", world ? $"{Js.Str(Js.Round(now.T))} s into the call" : null),
                ("coop", now.Coop ? $"room {d.Room.Code}, {d.Room.Names.Count} players, {d.Room.Lag()["verdict"].Say()}" : null),
                ("fps", calls.Fps is { } fps ? (Json)Js.Round(fps) : null), ("graphics", Settings.Quality), ("browser", d.Reports.System),
                ("screen", $"{Js.Str(Css.View.W)}x{Js.Str(Css.View.H)}"), ("appLog", d.Reports.LogTail() is { } log ? (Json)log.Substring(Math.Max(0, log.Length - 3000)) : null));
        }
        public void Closing()
        {
            var now = Now;
            var where = Mode == "play" ? now.ShiftTutorial ? "ride" : now.Shift != 0 && !now.ShiftOnCall ? "shift" : "call"
                : Mode == "review" || Mode == "video" ? "review" : Mode == "menu" ? "menu" : "other";
            Track(Json.Object(("type", "quit"), ("where", where)));
            d.Reports.Flush(Shares);
            d.Room.KeepForLater();
        }

        // ---- What the other half tells ----
        void IScreens.CallFinished(Json call) => CallFinished(call);
        void IScreens.ShiftFinished(Json shift) => ShiftFinished(shift);
        void IScreens.VideoClosed() => VideoClosed();
        void IScreens.ShareMarked(double start, double end) => ShareClip((start, end));
        void IScreens.CoopStarting() => CoopStarting();
        void IScreens.CoopStarted(bool shift, int me, IReadOnlyList<string> mods) => CoopStarted(shift, me, mods);
        void IScreens.RoomChanged() => RoomChanged();
        void IScreens.RoomError(string text) => RoomSays(text);
        void IScreens.RoomClosed() => RoomClosed();
        void IScreens.RoomEnded() => RoomEnded();
        void IScreens.RoomStranded(string why) => RoomStranded(why);
        void IScreens.RoomWatch(Json state) => RoomWatch(state);

        /// `frame` of app.ts, but for the play's own step and the drawing.
        public void Turn(PlayState now)
        {
            if (Mode != "review" && Mode != "clip") StopPrep();
            var ms = lastNow != 0 ? now.Now - lastNow : 1000.0 / 60;
            lastNow = now.Now;
            backdrop.Show(Mode == "menu" && menu.Visible);
            var rated = lastRun["rate"].Yes();
            if (d.Films.Recording || rated || now.Act != null) sounds.FilmVoices();
            if (Mode != toastMode)
            {
                if (toastMode == "play") ToastUi.ClearCall();
                toastMode = Mode;
            }
            TurnBugs(now, ms);
            TurnScene(now);
            // Only the host films a scene, and only while everybody in it has said yes.
            if (Mode == "play" && now.Act != null)
            {
                if (now.Me == 0) d.Films.CallTick(ms, !ActSceneUi.Rolling(now.Act));
            }
            else if (rated && Mode == "play" && now.World != 0) d.Films.CallTick(ms, now.Paused);
            else if (Mode == "menu") d.Films.CallStop();
            raccoonHud.Update(Mode == "play" ? now.Raccoons : 0);
            if (Mode == "play")
            {
                var march = HotAirFacts.Read(now.Horde);
                hordeHud.Update(march != null ? null : HordeFacts.Read(now.Horde), now.T, now.Me);
                hotAirHud.Update(march, now.T, now.Me, march == null ? null : KeyName("use"));
                TurnToasts(now);
            }
            TurnPause(now);
            TurnRoom(now);
        }
    }
}
