using System;
using System.IO;
using System.Linq;
using PaidLeave.Front;
using PaidLeave.Online;
using PaidLeave.People;
using PaidLeave.Talk;
using UnityEngine;
using Clock = PaidLeave.Front.Clock;

namespace PaidLeave.Core
{
    /// `--csharp`: the whole game without the script engine, which is never made. Gives App.cs what Unity has: the screen, the speakers, the
    /// microphone, the page with the mouse and keys, the saves and the lines to the server. Game.cs makes one and calls `Picture`.
    ///
    /// For a look without hands: `--csharp --film=<folder> [--call=traffic-stop] [--seed=12] [--seconds=30]` starts that call by itself,
    /// walks up to the driver, talks, and quits. `--speed=<file>` in place of `--film` does the same in the window, as fast as it can, and
    /// writes down how fast that was. `--quality=low|medium|high|ultra` picks the graphics, High without it: Auto takes the steady 33 ms of a film for a slow computer and steps down.
    /// `--card` with `--speed`: begins behind the loading card as a player's call does, and counts from the moment the card is gone. Without it the first
    /// second is full of stops that nobody who plays ever sees.
    /// `--bot`: somebody who shoots, chases and throws nets instead of talking (Rough.cs).
    public sealed class AppUnity : IDisposable
    {
        readonly Store store;
        readonly Stage stage;
        readonly FlecksUnity flecks;
        readonly WaterUnity water;
        readonly EffectsLentUnity effects;
        readonly ScreenUnity screen;
        readonly SoundUnity sound;
        readonly PageUnity page;
        readonly HudUnity hud;
        readonly DisplayUnder under;
        readonly Camera eye;
        readonly LimpPhysics limp;
        readonly Measured measured;
        readonly Sunk sunk;
        readonly string sunkTo;
        readonly System.Text.StringBuilder deep = new System.Text.StringBuilder();
        int looked;
        readonly App app;
        readonly Film film;
        readonly WindowUnity window;
        readonly ReadyUnity states;
        /// Nobody plays: a film or a speed test.
        readonly bool alone;
        /// Whether the last picture was behind the loading card, and when that went (`--card`).
        bool behindCard;
        double lifted;
        readonly string speed;
        readonly System.Collections.Generic.List<float> waits = new(), works = new();
        readonly System.Collections.Generic.List<(double ms, string what)> slow = new();
        /// Only the 60 longest pictures are written down: makes room for one of `ms`, if it is one of them.
        bool Longest(double ms)
        {
            if (slow.Count < 60) return true;
            var least = 0;
            for (var i = 1; i < slow.Count; i++) if (slow[i].ms < slow[least].ms) least = i;
            if (slow[least].ms >= ms) return false;
            slow.RemoveAt(least);
            return true;
        }
        (double at, float work, bool swept, string parts, string ran, double steps) before;
        readonly bool unswept = Environment.GetCommandLineArgs().Contains("--unswept");
        double ready, first = -1;
        int swept;
        /// Steps of the rules up to the last picture.
        double steps;
        readonly TalkUnity talk;
        RoomUnity room;
        ReportsUnity reports;
        double clock, until = -1;
        readonly Slept slept = new Slept();
        readonly Spent spent = new Spent();
        /// 0 to 1; below 0: there is none. Asked for every few seconds.
        float battery = -1, asked = -10;
        bool weak;

        /// For a bug report (ReportDoor.cs): what tells a slow game from a slow computer.
        Json Computer() => Json.Object(
            ("drawn", app.Graphics.Key), ("picture", spent.Say), ("battery", battery < 0 ? null : FormattableString.Invariant($"{battery * 100:0} %, {SystemInfo.batteryStatus}")),
            ("display", FormattableString.Invariant($"{Screen.width}x{Screen.height}, {Screen.currentResolution.refreshRateRatio.value:0} Hz, {(Screen.fullScreen ? "full screen" : "window")}")),
            ("woke", slept.Last is var (at, long_) ? FormattableString.Invariant($"{(DateTime.UtcNow - at).TotalSeconds:0} s before, after {long_:0} s of sleep") : null),
            ("speakers", sound.Stood > 0 ? FormattableString.Invariant($"stood still {sound.Stood} times") : null));

        void Look()
        {
            if (slept.Look(DateTime.UtcNow, ran.Elapsed))
            {
                Debug.Log(FormattableString.Invariant($"WOKE after {slept.Last.Value.slept:0} s of sleep"));
                app.Woke();
            }
            if (Time.realtimeSinceStartup < asked + 5) return;
            asked = Time.realtimeSinceStartup;
            battery = SystemInfo.batteryLevel;
            weak = battery >= 0 && battery <= 0.1f && SystemInfo.batteryStatus == BatteryStatus.Discharging;
        }
        readonly System.Diagnostics.Stopwatch ran = System.Diagnostics.Stopwatch.StartNew();
        int faults, pictures;
        bool gone;

        /// Makes the game. Unity fills a class's fixed tables as soon as it meets a method that uses them, which is before that method's first
        /// line: so how the lines are read is said here, before anything that knows a rule is even looked at. Null: it did not start.
        public static AppUnity Start(Game game)
        {
            Sim.Content.Read = path => File.ReadAllText(Path.Combine(Rules.Files, "content", path));
            try { return Make(game); }
            catch (Exception e)
            {
                Debug.LogException(e);
                Debug.LogError("The game did not start.");
                // Nobody is there to close a film.
                if (Environment.GetCommandLineArgs().Any(a => a.StartsWith("--film=") || a.StartsWith("--speed="))) Application.Quit(1);
                return null;
            }
        }
        [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
        static AppUnity Make(Game game) => new AppUnity(game);

        AppUnity(Game game)
        {
            var from = System.Diagnostics.Stopwatch.StartNew();
            var args = Environment.GetCommandLineArgs();
            string Arg(string name) => args.FirstOrDefault(a => a.StartsWith(name + "="))?.Substring(name.Length + 1);
            eye = game.eye;
            var folder = Arg("--film");
            // A film starts from an empty save, reaches nobody and is not heard.
            speed = folder == null ? Arg("--speed") : null;
            alone = folder != null || speed != null;
            string Temp(string name) => Path.Combine(Application.temporaryCachePath, name);

            store = new Store(alone ? Temp("film " + Guid.NewGuid()) : Path.Combine(Application.persistentDataPath, "saves"));
            if (store.Trouble != null) Debug.LogWarning("Saves: " + store.Trouble);
            Kept.Use(store);
            stage = new Stage(null, game.paint) { moon = game.moon };
            page = new PageUnity(alone ? Temp("downloads") : null) { Now = () => clock };
            hud = new HudUnity();
            // Until something is on the menus' sheet it is clear, or Unity lays a grey haze over every picture.
            var clear = new Texture2D(1, 1, TextureFormat.RGBA32, false, true);
            clear.SetPixel(0, 0, Color.clear);
            clear.Apply();
            Shader.SetGlobalTexture("_HudSheet", clear);
            states = new ReadyUnity(Arg("--trace-states"), args.Contains("--cold"), args.Contains("--ready-at-once"));
            under = hud.UnderPage();
            page.Below = under.Below;
            flecks = new FlecksUnity(game.paint);
            water = new WaterUnity();
            effects = new EffectsLentUnity(flecks, water);
            screen = new ScreenUnity(stage, eye) { Filming = folder != null, AsSet = Arg("--quality") != null };
            sound = SoundUnity.On(eye.gameObject, folder != null);
            if (alone) AudioListener.volume = 0;
            var tapes = Eye.Tapes = new Tapes(sound.Mixer, Temp("films"));
            // Wilder falls and crashes (Rules/Sim/Mayhem.cs); --old-falls: as they were. Before anything of a level is made. --call=chaos:skittles and others: Staged.cs.
            Sim.Mayhem.On = !args.Contains("--old-falls");
            // Somebody may fight the handcuffs (Rules/Sim/Scuffle.cs); --old-cuffs: nobody does. To film it: --call=chaos:cuffs.
            Sim.Scuffle.On = !args.Contains("--old-cuffs");
            // Not good enough yet, so only when asked for: hands on the wheel, the leg that kicks a door, two bank robbers as a team.
            DrivingHands.On = args.Contains("--new-wheel");
            DoorKickView.On = args.Contains("--new-kick");
            Sim.BankCrew.On = args.Contains("--new-bank");
            // Getting dressed for the riot seen from outside (Core/SuitUp.cs); off until Eric has seen a clip.
            Sim.Protest.SuitUp = args.Contains("--suit-up");
            // Harder car crashes (Rules/Sim/Smash.cs); --old-crashes: as they were. --call=crash:wall and others: StagedCrashes.cs.
            Sim.Smash.On = !args.Contains("--old-crashes");
            // More people in the streets and round the calls (Rules/Sim/Gather.cs). The native build has them: at half, most seconds of the gas
            // pump and the crossing hold 60 pictures on Eric's PC (Jan 2). The ordinary build is too slow for them, there only with --crowds or
            // --crowd-room. --small-crowds: as before, in any build.
            // A film has all of them, a game as many as the computer can hold (CrowdRoom.cs). --crowd-room=0.5: always half.
#if ENABLE_IL2CPP
            const bool many = true;
#else
            const bool many = false;
#endif
            Sim.Gather.On = !args.Contains("--small-crowds") && (many || args.Contains("--crowds") || Arg("--crowd-room") != null);
            // --old-bodies: falls as the rules' own physics has them.
            if (!args.Contains("--old-bodies")) limp = new LimpPhysics(new Limp { wild = Sim.Mayhem.On });
            // A film of a staged scene says how deep anybody is in anything (Sunk.cs): in the log, and in sunk.txt beside the pictures.
            if (limp != null && folder != null && Arg("--call")?.StartsWith("chaos:") == true)
            {
                sunk = new Sunk(measured = new Measured(limp));
                Sunk.List = "all";
                sunkTo = Path.Combine(folder, "sunk.txt");
                Sunk.Say = s => deep.AppendLine(s);
            }

            talk = new TalkUnity(alone ? new MicHum(440) : (IMic)new MicUnity(), Path.Combine(Rules.Files, "listener"), store, (mic, live) => room?.ToClip(mic, live));
            // The player's own calls lie beside the saves. A film plays without them.
            var calls = alone ? null : Path.Combine(Application.persistentDataPath, "calls");
            if (calls != null)
                try { Directory.CreateDirectory(calls); }
                catch (Exception e) when (e is IOException || e is UnauthorizedAccessException) { Debug.LogWarning("The calls folder: " + e.Message); }
            Doc.Browse = Application.OpenURL;
            window = alone ? null : WindowUnity.Begin();
            app = new App(new AppParts
            {
                Weak = () => weak, Aside = !alone || speed != null && args.Contains("--card"), CrowdRoom = double.TryParse(Arg("--crowd-room"), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var part) ? part : alone ? 1 : (double?)null, Content = Path.Combine(Rules.Files, "content"), Calls = calls, OpenCalls = calls == null ? (Action)null : () => Application.OpenURL(new Uri(calls).AbsoluteUri), Effects = effects.Effects, Screen = screen, Sound = sound.Card, Store = store,
                Tapes = tapes, VideoTapes = new TapesUnity(tapes), Limp = measured ?? (People.ILimpPhysics)limp, Haul = !args.Contains("--old-pull"), Display = under.Take, Keep = (path, name) => page.Page.Keep(name, path),
                Model = name => Path.Combine(Rules.Files, "models", Path.GetFileName(name)) is var p && File.Exists(p) ? File.ReadAllBytes(p) : null,
                Aspect = () => (double)Game.Size.x / Game.Size.y, Gpu = SystemInfo.graphicsDeviceName, Quit = Application.Quit, Full = window == null ? (Action<bool>)null : window.Go, Wrong = Debug.LogException, Say = Debug.Log,
                Talk = talk,
                Room = a => room = new RoomUnity(() => a.Menus, a.Desk, WorldOf(a), a.Files.Book, store, a.Files.Number, a.Sounds.Engine, sound.Mixer, a.Talk.Sound, eye.transform, alone),
                Reports = footage => (reports = new ReportsUnity(alone, store, footage)).Door,
            });
            Beforehand.Begin();
            room.Room.Fps = () => app.Desk.Fps;
            Application.focusChanged += talk.Focus;
            if (!alone)
            {
                reports.Door.Computer = Computer;
                reports.Door.Resend();
            }
            ready = from.Elapsed.TotalSeconds;
            Debug.Log($"READY in {ready:0.0} s, all in C#");

            if (!alone) return;
            if (speed != null) (QualitySettings.vSyncCount, Application.targetFrameRate) = (0, -1);
            else
            {
                film = game.gameObject.AddComponent<Film>();
                film.Into(folder, eye, sound);
            }
            var call = Arg("--call") ?? "traffic-stop";
            app.Alone(call, int.TryParse(Arg("--seed"), out var s) ? s : 12, Arg("--quality") ?? "high", args.Contains("--bot"));
            until = double.TryParse(Arg("--seconds"), out var n) ? n : 30;
        }

        /// The world on the screen under the name the voices know it by; the same one for as long as it is the same.
        static Func<IWorld> WorldOf(App app)
        {
            SimWorld last = null;
            return () =>
            {
                var w = app.Play.World;
                return w == null ? last = null : last?.Of == w ? last : last = new SimWorld(w);
            };
        }

        /// One picture, from `Game.Update`.
        public void Picture(float dt)
        {
            if (gone) return;
            if (first < 0) first = Time.realtimeSinceStartupAsDouble;
            clock += dt;
            window?.Turn();
            if (!alone) Look();
            if (!alone) page.Input();
            else
            {
                page.Fit();
                Clock.Ring(clock * 1000);
            }
            var from = System.Diagnostics.Stopwatch.GetTimestamp();
            var around = speed == null ? default : Around.Now();
            // (Counted for this very picture. It used to stand beside the picture before.)
            var sweeps = GC.CollectionCount(0);
            try
            {
                using (Timed.Of("the rest of a picture")) app.Frame(dt, clock * 1000);
                if (sunk != null && app.Play?.World is { } seen && seen.frames.Count > looked)
                {
                    looked = seen.frames.Count;
                    sunk.Look(seen, effects.Effects.Lent.falls);
                }
            }
            catch (Exception e)
            {
                // One bad picture is told and passed over. Not hundreds of them.
                if (faults++ < 20) Debug.LogException(e);
            }
            using (Timed.Of("smoke, blood, water")) effects.Draw(eye);
            states.Turn();
            // Only a film waits until its words are painted, and the first picture of another place. A speed test must not, or it measures the painting, which a game never waits for.
            var wait = film != null || app.Play?.Cut == true;
            // (Once: the play may be over, and the pictures of a menu would all wait.)
            if (app.Play != null) app.Play.Cut = false;
            using (Timed.Of("page")) page.Show(wait);
            if (!page.Open)
            {
                using var timed = Timed.Of("display: to the graphics card");
                under.Show();
                hud.Show(wait);
            }
            if (!alone && !app.Waiting && app.Desk.Mode == "play" && app.Play?.Input.Paused == false)
                spent.Picture(Time.unscaledDeltaTime * 1000, (System.Diagnostics.Stopwatch.GetTimestamp() - from) * 1000.0 / System.Diagnostics.Stopwatch.Frequency);
            // The card has just gone: what counts begins here.
            if (speed != null && behindCard && !app.Waiting)
            {
                until += clock;
                (pictures, before) = (0, default);
                slow.Clear();
                lifted = clock;
            }
            behindCard = app.Waiting;
            // --speed with --unswept: no memory is swept while the play is timed, to see which stops come from sweeping. For measuring only: it
            // grows by some 50 MB a second, so from 4 GB on it is swept again, and the report says so.
            if (speed != null && unswept)
            {
                var rest = !behindCard && GC.GetTotalMemory(false) < 4L << 30;
                var mode = rest ? UnityEngine.Scripting.GarbageCollector.Mode.Disabled : UnityEngine.Scripting.GarbageCollector.Mode.Enabled;
                if (UnityEngine.Scripting.GarbageCollector.GCMode != mode) UnityEngine.Scripting.GarbageCollector.GCMode = mode;
            }
            // The first pictures make the town and everybody in it.
            if (speed != null && !behindCard)
            {
                var work = (System.Diagnostics.Stopwatch.GetTimestamp() - from) * 1000f / System.Diagnostics.Stopwatch.Frequency;
                if (++pictures is 1 or 61) { swept = GC.CollectionCount(0); steps = app.Play.World?.tick ?? 0; Timed.Begin(); Timed.Last = ""; }
                else Timed.Next();
                if (pictures > 60)
                {
                    waits.Add(Time.unscaledDeltaTime * 1000);
                    works.Add(work);
                }
                // Unity says how long a picture took once the next one begins, so what it was made of is kept until then.
                var all = Time.unscaledDeltaTime * 1000;
                if (pictures > 1 && all > 33 && Longest(all))
                    slow.Add((all, FormattableString.Invariant($"  {before.at - lifted:0.0} s, picture {pictures - 1}: {all:0.0} ms, our C# {before.work:0.0}{before.ran}, {(before.swept ? "memory swept" : "no sweep")}, {before.steps:0} steps of the rules; {before.parts}")));
                var tick = app.Play.World?.tick ?? 0;
                before = (clock, work, GC.CollectionCount(0) > sweeps, Timed.Last, work < 25 ? "" : Around.Since(around), tick - steps);
                steps = tick;
            }
            if (until >= 0 && !behindCard && clock > until)
            {
                var w = app.Play.World;
                Debug.Log($"played {w?.tick} ticks of {w?.incident.id}, {stage.drawn} things on screen, {faults} bad pictures, mode {app.Desk.Mode}");
                Debug.Log($"SOUND speakers asked {sound.asked} times, loudest {sound.loudest:0.00}");
                if (limp != null) Debug.Log(limp.Told);
                if (sunk != null)
                {
                    deep.AppendLine(sunk.Said());
                    File.WriteAllText(sunkTo, deep.ToString());
                    Debug.Log("SUNK " + sunk.Said());
                }
                if (film != null) film.Stop();
                if (speed != null) File.WriteAllText(speed, Speed());
                until = -1;
                Application.Quit();
            }
        }

        /// What the speed test found, in thousandths of a second. "Our C#" is the game's own part of a picture, without Unity's and the graphics card's.
        string Speed()
        {
            static string Of(System.Collections.Generic.List<float> all)
            {
                var s = all.OrderBy(x => x).ToArray();
                float At(double part) => s[(int)((s.Length - 1) * part)];
                return $"average {s.Average():0.00}, median {At(0.5):0.00}, slowest 1% from {At(0.99):0.00}, longest {s[^1]:0.0}, over 50: {s.Count(x => x > 50)}";
            }
#if ENABLE_IL2CPP
            const string made = "native (IL2CPP)";
#else
            const string made = "Mono";
#endif
            if (waits.Count == 0) return "no pictures were timed: give it more --seconds\n";
            // The worst moment of the run, which an average hides.
            var seconds = new System.Collections.Generic.List<int>();
            double into = 0;
            foreach (var x in waits) { var k = (int)(into / 1000); while (seconds.Count <= k) seconds.Add(0); seconds[k]++; into += x; }
            if (seconds.Count > 1) seconds.RemoveAt(seconds.Count - 1);
            return $"{made}, {SystemInfo.graphicsDeviceName}, {SystemInfo.graphicsDeviceType}, {Screen.width}x{Screen.height}, {app.Graphics.Key}, {SystemInfo.processorType}, {SystemInfo.processorCount} threads\n"
                + $"{waits.Count} pictures, {1000 / waits.Average():0} a second, {faults} bad\n"
                + $"a whole picture: {Of(waits)}\nour C#: {Of(works)}\n"
                + $"the slowest second: {seconds.Min()} pictures, {seconds.IndexOf(seconds.Min())} s after the first one counted; seconds under 60 pictures: {seconds.Count(x => x < 60)} of {seconds.Count}\n"
                + $"start: {ready:0.0} s to make the game, {first:0.0} s from the double click to the first picture\n"
                + $"made ready beside it: {Beforehand.Made} pieces in {Beforehand.Took:0.0} s{(Beforehand.Done ? "" : ", not done yet")}\n"
                + $"memory: C# {GC.GetTotalMemory(false) / 1048576} MB, Unity {UnityEngine.Profiling.Profiler.GetTotalReservedMemoryLong() / 1048576} MB, swept {GC.CollectionCount(0) - swept} times{(unswept ? " (--unswept: not meant to be)" : "")}\n"
                + $"what our C# is made of, in an average picture:\n{Timed.Say()}"
                + $"{states.Said}\npictures over 33 ms, from the very first on, the {slow.Count} longest (what is not our C# is Unity and the graphics card):\n{string.Join("\n", slow.Select(x => x.what))}\n";
        }

        /// From `OnApplicationQuit`: the seat in a co-op game is kept, and the last numbers go out.
        public void Quit()
        {
            if (gone) return;
            gone = true;
            try { app.Closing(); } catch (Exception e) { Debug.LogException(e); }
            room.Dispose();
        }

        public void Dispose()
        {
            Quit();
            Application.focusChanged -= talk.Focus;
            Eye.Shut();
            states.Dispose();
            reports.Dispose();
            talk.Dispose();
            limp?.Dispose();
            flecks.Dispose();
            water.Dispose();
            page.Dispose();
            hud.Dispose();
            store.Dispose();
            stage.Dispose();
        }
    }
}
