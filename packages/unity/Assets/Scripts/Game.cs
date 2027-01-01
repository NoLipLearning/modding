using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using UnityEngine;
using Debug = UnityEngine.Debug;

namespace PaidLeave
{
    /// The browser game itself (bridge/game.ts) inside Unity. It decides everything; Unity draws, plays the sound and
    /// listens to the mouse and keys.
    public sealed partial class Game : MonoBehaviour
    {
        static partial void AttachViewmodel(ref ViewPass pass);
        static partial void AttachDrones(ref ViewPass pass);
        static partial void AttachDoors(ref ViewPass pass);
        /// How large the picture is; a film without a window has no screen to ask.
        public static Vector2Int Size => filming ? new(1280, 720) : new(Screen.width, Screen.height);
        static bool filming;

        public Camera eye;
        public Light moon;
        public Shader paint;

        /// --csharp: the whole game without the script engine. Then nothing else here is made.
        Core.AppUnity whole;
        V8ScriptEngine js;
        Stage stage;
        StoreUnity store;
        NetUnity net;
        VoiceUnity friends;
        MenusUnity menus;
        /// --native-menus: the page and the menus in C#, in place of `menus`.
        PageUnity page;
        ScriptDoors doors;
        DisplayUnder under;
        /// --menu-walk: somebody goes through the menus alone, to check them.
        MenuWalkUnity walk;
        HudUnity hud;
        Side side;
        Limp limp;
        Cars cars;
        Crumple crumple;
        TownHost town;
        GripHost grip;
        FlecksUnity flecks;
        WaterUnity water;
        BalanceHost balance;
        Listener ear;
        double clock;

        // Playing by itself, for the film, the speed test and the check against today's game.
        Player actor;
        Film film;
        // Capture game ticks independently of the rendered frame number.
        HashSet<int> compareTicks;
        string comparePrefix;
        JObject view;
        /// A call the browser's game was filmed in: the same presses, and a picture at the same moments.
        JObject replay;
        string proof, speed, profile, visualAudit;
        /// A check that plays by a script of its own (tools/unity/stories): called once for every picture. It answers "" to go on,
        /// "take <name>" for a picture, or "done".
        bool story;
        /// --bare: a film of the scene alone, without the words over it.
        bool bare;
        SoundUnity sound;
        int seed, tick = -1, pictures, menuFor;
        double endedAt = -1;
        float yaw = Mathf.PI, pitch;
        readonly List<float> frames = new(), draws = new();

        ScriptObject Door => (ScriptObject)js.Global.GetProperty("game");

        void Start()
        {
            QualitySettings.vSyncCount = 1;
            var args = Environment.GetCommandLineArgs();
            if (Application.platform == RuntimePlatform.WindowsPlayer && Core.Prepared.Clear(Application.temporaryCachePath, Application.buildGUID) is { } cleared) Debug.Log(cleared);
            string Arg(string name) => args.FirstOrDefault(a => a.StartsWith(name + "="))?[(name.Length + 1)..];
            if (args.Contains("--check")) { Check(Arg("--check-out")); return; }
            if (Arg("--hear") is { } spoken) { Hear(spoken); return; }
            if (args.Contains("--csharp"))
            {
                filming = Arg("--film") != null;
                whole = Core.AppUnity.Start(this);
                return;
            }
            (proof, speed, profile) = (Arg("--proof"), Arg("--speed"), Arg("--profile"));
            // Optional test report. CreateNew prevents overwriting another run.
            visualAudit = Arg("--visual-audit");
            if (!string.IsNullOrWhiteSpace(visualAudit))
            {
                using var empty = new FileStream(visualAudit, FileMode.CreateNew, FileAccess.Write);
            }
            else visualAudit = null;
            var folder = Arg("--film");
            filming = folder != null;
            bare = args.Contains("--bare");
            var alone = filming || speed != null;

            var from = Stopwatch.StartNew();
            js = Rules.Engine();
            stage = new Stage(js, paint) { moon = moon };
            // A film starts from an empty save, and leaves the player's own alone.
            // So does somebody who walks through the menus alone; that one has played before.
            var walking = alone ? null : Arg("--menu-walk");
            string saves = null;
            store = new StoreUnity(js, alone ? Path.Combine(Application.temporaryCachePath, "film " + Guid.NewGuid()) : walking != null ? saves = Arg("--walk-again") ?? MenuWalkUnity.Saves() : null);
            net = new NetUnity(js, alone);
            // Off until Eric has seen it: the menus in C#. Never in a film or a speed test; the old switch always wins.
            var native = args.Contains("--native-menus") && !args.Contains("--old-menus") && !alone;
            if (!native) menus = new MenusUnity(js, alone ? Path.Combine(Application.temporaryCachePath, "downloads") : null);
            hud = new HudUnity(js);
            if (native) NativeMenus(args.Contains("--native-hud") && !args.Contains("--old-hud"));
            side = new Side(Rules.Text("side.js"));
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("side", side);
            // --old-sculpt: people's shapes, clothes and wounds made by the TypeScript, to compare.
            if (!args.Contains("--old-sculpt")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("sculpt", new SculptHost(side));
            if (!args.Contains("--old-tasers")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("tasers", new Tasers());
            // --old-bodies: as the rules' own physics has them, to compare.
            if (!args.Contains("--old-bodies")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("limp", limp = new Limp());
            // --old-shocks: a tased body is the rules' own all the way down, to compare. Else it is Unity's once it tips over, stiff and shaking.
            if (!args.Contains("--old-shocks")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("shocks", true);
            if (!args.Contains("--old-falls")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("falls", new Falls());
            // --old-cars: they lean and bounce as in the browser, and nothing comes off, to compare.
            if (!args.Contains("--old-cars"))
            {
                ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("cars", cars = new Cars());
                ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("crumple", crumple = new Crumple());
            }
            // --old-vehicles: the shapes of cars, ambulance, fire engine and stretcher as the browser makes them, to compare.
            if (!args.Contains("--old-vehicles")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("vehicles", new VehicleHost());
            if (!args.Contains("--old-ground")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("ground", new GroundEffects());
            // --old-hands: the cuffing as the browser draws it, to compare.
            if (!args.Contains("--old-hands")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("grip", grip = new GripHost { Pulls = !args.Contains("--old-pull") });
            if (!args.Contains("--old-stride")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("stride", new Stride());
            // --old-walk: people shoved, hit and limping as the browser draws them, to compare; --old-run: only their running.
            if (!args.Contains("--old-walk")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("balance", balance = new BalanceHost(!args.Contains("--old-run")));
            if (!args.Contains("--old-animals")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("animals", new AnimalMotion());
            // --old-flecks: chips and dust as the browser game draws them, to compare; --old-billows: only smoke, fire, water and the flame out of a gun; --old-flash: only that flame.
            if (!args.Contains("--old-flecks")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("flecks", flecks = new FlecksUnity(paint, !args.Contains("--old-billows"), !args.Contains("--old-flash")));
            // --old-calls: the long way into every ViewPass, to compare the speed.
            if (!args.Contains("--old-calls")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("quick", new QuickCalls());
            // --old-water: water on the ground; --old-hits: blood on the lens, a shotgun's streaks, holes in clothes, dents; --old-fireFX: foam, dye, running fire. As the browser game works them out, to compare.
            if (!args.Contains("--old-water")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("water", water = new WaterUnity());
            if (!args.Contains("--old-hits")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("hits", new HitHost());
            if (!args.Contains("--old-fireFX")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("fireFX", new FireHost());
            if (!args.Contains("--old-breakables")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("breakables", new Breakables());
            // Opt in per system until its Unity review. The old switch always wins.
            ViewPass viewmodelPass = null;
            if (args.Contains("--native-viewmodel") && !args.Contains("--old-viewmodel")) AttachViewmodel(ref viewmodelPass);
            if (viewmodelPass != null) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("viewmodel", viewmodelPass);
            ViewPass dronesPass = null;
            if (args.Contains("--native-drones") && !args.Contains("--old-drones")) AttachDrones(ref dronesPass);
            if (dronesPass != null) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("drones", dronesPass);
            ViewPass doorsPass = null;
            if (args.Contains("--native-doors") && !args.Contains("--old-doors")) AttachDoors(ref doorsPass);
            if (doorsPass != null) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("doors", doorsPass);
            // Off until it does all that faceActing.ts does: glances with the whites showing, wind-ups and nods are missing.
            if (args.Contains("--native-faces")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("faceMotion", new FaceHost());
            if (!native && args.Contains("--native-hud") && !args.Contains("--old-hud")) hud.Native(js, menus.Page);
            if (args.Contains("--native-town") && !args.Contains("--old-town")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("town", town = new TownHost(stage));
            ear = new Listener(alone ? new MicHum(double.Parse(Arg("--hum") ?? "440")) : new MicUnity(), Path.Combine(Rules.Files, "listener"));
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("mic", ear);
            if (!args.Contains("--old-microFX")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("microFX", new SmallEffects());
            if (!args.Contains("--old-cameras")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("replayCamera", new ReplayHost());
            sound = SoundUnity.On(eye.gameObject, filming);
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("sound", sound.Card);
            // The sounds in C#: all of them, or only the town's own noises. The old switch always wins.
            var everySound = args.Contains("--native-sound") && !args.Contains("--old-sound");
            NativeSound nativeSound = null;
            if (everySound || args.Contains("--native-town-sound") && !args.Contains("--old-town-sound"))
            {
                nativeSound = new NativeSound(sound.Card, everySound);
                nativeSound.Engine.Wrong = e => Debug.LogException(e);
                ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("audio", nativeSound);
            }
            // Nobody listens to a check, and it may run at night.
            if (alone || walking != null) AudioListener.volume = 0;
            var tapes = Eye.Tapes = new Tapes(sound.Mixer, Path.Combine(Application.temporaryCachePath, "films"));
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("tapes", tapes);
            // --old-reports: bug reports, their film and the numbers as the browser's own code has them, to compare.
            if (!args.Contains("--old-reports")) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("desk", net.Desk(store.Store));
            stage.Late = () => tapes.Clipping;
            sound.Card.Side = () => tapes.Side;
            if (nativeSound != null) (nativeSound.TapeLoud, nativeSound.TapeMix) = (tapes.Loud, tapes.Mix);
            friends = new VoiceUnity(js, sound.Mixer, eye.transform, alone);
            js.Execute("game.js", Rules.Text("game.js"));
            stage.Begin();
            Door.InvokeMethod("begin");
            doors?.Open(Application.Quit);
            if (walking != null)
            {
                walk = new MenuWalkUnity(js, native, walking, saves, Arg("--walk-career"));
                StartCoroutine(walk.Go());
            }
            Debug.Log($"READY in {from.Elapsed.TotalSeconds:0.0} s");

            if (filming)
            {
                film = gameObject.AddComponent<Film>();
                if (Arg("--only") is { } o) film.only = Array.ConvertAll(o.Split(','), int.Parse);
                film.Into(folder, eye, sound);
                // Two games that play together keep the clock on the wall, not a film's own.
                if (args.Contains("--live")) (Time.captureFramerate, QualitySettings.vSyncCount, Application.targetFrameRate) = (0, 0, 60);
            }
            if (speed != null) { QualitySettings.vSyncCount = 0; Application.targetFrameRate = -1; }
            if (!alone) return;
            // Only the menu, for so many pictures.
            if (int.TryParse(Arg("--menu"), out menuFor)) return;
            if (Arg("--story") is { } tale)
            {
                story = true;
                if (film) film.asked = Arg("--moving") == null;
                js.Execute(tale, File.ReadAllText(tale));
                return;
            }
            seed = int.TryParse(Arg("--seed"), out var s) ? s : 12;
            actor = new Player { gun = args.Contains("--gun") };
            if (Arg("--compare-ticks") is { } ticks)
            {
                if (!film || Arg("--only") != null || Arg("--replay") != null || Arg("--call") != null)
                    throw new ArgumentException("Use --compare-ticks with --film and the default traffic stop.");
                compareTicks = new HashSet<int>(ticks.Split(',').Select(x => int.Parse(x)));
                if (compareTicks.Any(x => x <= 0)) throw new ArgumentOutOfRangeException(nameof(ticks));
                comparePrefix = $"seed{seed}" + (actor.gun ? "-gun" : "") + (bare ? "-clean" : "");
                film.asked = true;
            }
            from.Restart();
            if (Arg("--replay") is { } tape)
            {
                replay = JObject.Parse(File.ReadAllText(tape));
                seed = (int)replay["seed"];
                if (film) film.asked = Arg("--moving") == null;
                Door.InvokeMethod("film", (string)replay["call"], seed, true);
                Door.InvokeMethod("press", (string)replay["press"][0]);
            }
            else Door.InvokeMethod("film", Arg("--call") ?? "traffic-stop", seed);
            Debug.Log($"OPENED in {from.Elapsed.TotalSeconds:0.0} s");
        }

        /// Before game.js: the page, the same saves as ever for the menus (now only they write them), and their doors to the script.
        void NativeMenus(bool display)
        {
            Front.Kept.Use(store.Store);
            page = new PageUnity { Now = () => clock };
            under = hud.UnderPage(js, display);
            page.Below = under.Below;
            doors = new ScriptDoors(text => (string)Door.InvokeMethod("menus", text), (what, a, b, c) => (bool)Door.InvokeMethod("hand", what, a, b, c));
            var hosts = (ScriptObject)js.Global.GetProperty("hosts");
            hosts.SetProperty("menu", new MenuHelp(page.Page));
            hosts.SetProperty("menus", doors);
        }

        BusyProfile busy;
        static readonly Func<long> ReadUnityBytes = UnityEngine.Profiling.Profiler.GetTotalAllocatedMemoryLong;

        [ContextMenu("M1/Capture 600 frames")]
        void CaptureCpu() => StartCapture(false);

        [ContextMenu("M1/Capture 600 frames and local heap snapshot")]
        void CaptureHeap() => StartCapture(true);

        void StartCapture(bool heap)
        {
            if (!Application.isPlaying || stage == null || busy != null || profile != null || speed != null)
            {
                Debug.LogWarning("M1 needs Play Mode with no other capture running.");
                return;
            }
            try
            {
                busy = new BusyProfile(js, Application.persistentDataPath, heap);
                Debug.Log("M1 armed for the next 600 in-call frames.");
            }
            catch (Exception e) { Debug.LogException(e); }
        }

        void SampleBusy(bool finish)
        {
            var run = busy;
            try
            {
                if (!finish && !run.Frame((int)Door.InvokeMethod("tick"), stage.made, ReadUnityBytes)) return;
                busy = null;
                var path = run.Save(() => Rules.Text("game.js"));
                Debug.Log(path == null ? "M1 stopped before any frames." : "M1 capture saved in " + path);
            }
            catch (Exception e)
            {
                busy = null;
                Debug.LogException(e);
                try { run.Cancel(); }
                catch (Exception failure) { Debug.LogException(failure); }
            }
        }

        void Update()
        {
            whole?.Picture(Time.deltaTime);
            if (stage == null) return;
            var dt = Time.deltaTime;
            clock += dt;
            pictures++;
            var all = walk != null ? Stopwatch.StartNew() : null;
            if (story) Tell();
            if (actor != null) Act();
            else if (page != null) page.Input();
            else if (!filming) menus.Input();
            else menus.Fit();
            var from = Stopwatch.StartNew();
            stage.Draw(clock, dt, eye, filming);
            if (busy != null) SampleBusy(false);
            if (visualAudit != null && pictures % 2 == 0)
            {
                var sample = (string)Door.InvokeMethod("visualAudit");
                if (!string.IsNullOrEmpty(sample)) File.AppendAllText(visualAudit, sample + Environment.NewLine);
            }
            flecks?.Draw(eye);
            water?.Draw();
            // --profile=<file>: where the game's own code spends its time, for Chrome's or VS Code's profile viewer.
            if (profile != null && pictures == 60) js.BeginCpuProfile("play", V8CpuProfileFlags.EnableSampleCollection);
            if (speed != null && pictures > 60) { draws.Add((float)from.Elapsed.TotalMilliseconds); frames.Add(Time.unscaledDeltaTime); }
            if (page != null)
            {
                page.Show();
                if (!page.Open) under.Show();
            }
            else menus.Show(filming);
            if (bare) Shader.SetGlobalTexture("_HudSheet", Texture2D.blackTexture);
            else if (!(page != null ? page.Open : menus.Open)) hud.Show(filming);
            if (all != null) walk.Picture(all.Elapsed.TotalMilliseconds);
            // Now it is drawn as it is after this tick; one picture later the next shot may be going off.
            if (compareTicks != null)
            {
                // Film consumes take after Update. Wait for the last write.
                if (film.take != null) return;
                if (compareTicks.Count == 0) { Finish(); return; }
                var at = (int)Door.InvokeMethod("tick");
                if (compareTicks.Remove(at))
                {
                    var state = (string)Door.InvokeMethod("hash");
                    film.take = $"{comparePrefix}-{at:0000}-{state}";
                    return;
                }
            }
            if (replay != null && film && Door.InvokeMethod("tick") is int t && t != tick && replay["moments"].Any(m => (int)m["tick"] == t)) film.take = $"{t:00000}";
            if (actor != null && (actor.Done || endedAt >= 0 && clock > endedAt + 3) || menuFor > 0 && pictures > menuFor) Finish();
        }

        void Tell()
        {
            var say = (string)js.Invoke("story", clock);
            if (say == "done") { Finish(); story = false; }
            else if (say.StartsWith("take ") && film) film.take = say[5..];
            else if (say != "") Debug.Log("STORY " + say);
        }

        /// The player who plays by itself presses once for every tick of the rules.
        void Act()
        {
            if ((int)Door.InvokeMethod("tick") is var now && now == tick) return;
            if (replay != null) { Again(now); return; }
            tick = now;
            // Before its first tick a call has nothing to look at yet.
            if (now < 1) return;
            view = JObject.Parse((string)Door.InvokeMethod("view"));
            if (endedAt < 0 && (bool)view["ended"]) endedAt = clock;
            var p = new JObject();
            actor.Press(p, view, ref yaw, ref pitch);
            (p["yaw"], p["pitch"]) = ((double)yaw, (double)pitch);
            Door.InvokeMethod("press", p.ToString(Formatting.None));
        }

        void Again(int now)
        {
            if (now > tick + 1 && now > 1) Debug.LogWarning($"replay: tick {tick} to {now} in one picture");
            if (tick < 1 && now > 0) Door.InvokeMethod("keysAway");
            tick = now;
            foreach (var m in replay["moments"])
                if ((int)m["tick"] == now)
                {
                    var hash = (string)Door.InvokeMethod("hash");
                    Debug.Log($"MOMENT {replay["call"]} {now} {m["what"]}: {(hash == (string)m["hash"] ? "SAME" : $"DIFFERENT {hash} for {m["hash"]}")}");
                    if (Array.IndexOf(Environment.GetCommandLineArgs(), "--shining") >= 0) Debug.Log("SHINING " + now + "\n" + (string)Door.InvokeMethod("shining"));
                }
            // The browser's pictures were taken with the sensor only just woken up; so are these.
            if (!film || film.asked) LensFeature.Fresh = true;
            var all = (JArray)replay["press"];
            if (now < all.Count) { if (now > 0) Door.InvokeMethod("press", (string)all[now]); }
            else if (endedAt < 0) endedAt = clock - 2.9;
        }

        void Finish()
        {
            if (busy != null) SampleBusy(true);
            var hash = (string)Door.InvokeMethod("hash");
            if (proof != null)
                File.WriteAllText(proof, new JObject { ["seed"] = seed, ["hash"] = hash, ["log"] = JArray.Parse((string)Door.InvokeMethod("log")) }.ToString(Formatting.None));
            if (profile != null) using (var w = File.CreateText(profile)) js.EndCpuProfile("play").WriteJson(w);
            if (speed != null)
            {
                frames.Sort();
                draws.Sort();
                Debug.Log($"DRAW middle {draws[draws.Count / 2]:0.0} ms, slowest 1% {draws[(int)(draws.Count * 0.99f)]:0.0}, worst {draws[^1]:0}, over 16 ms: {draws.Count(d => d > 16)} of {draws.Count}, of which the game's own code {stage.made / pictures:0.0}");
                var n = frames.Count;
                File.WriteAllText(speed, $"{SystemInfo.graphicsDeviceName}, {Screen.width}x{Screen.height}\n{n} frames, average {n / frames.Sum():0} a second, slowest 1% {1 / frames[(int)(n * 0.99f)]:0} a second, longest wait {frames[n - 1] * 1000:0} ms, waits over 50 ms: {frames.Count(f => f > 0.05f)}\n");
            }
            Debug.Log($"played {tick} ticks, hash {hash}, state {view?["state"]}, {stage.drawn} things on screen, styles missing {(string)Door.InvokeMethod("missing")}");
            Debug.Log($"SOUND speakers asked {sound.asked} times, loudest {sound.loudest:0.00}; {(string)Door.InvokeMethod("voices")}");
            if (limp != null) Debug.Log(limp.Told);
            if (cars != null) Debug.Log(cars.Told + "; " + crumple.Told);
            if (grip != null) Debug.Log(grip.Told);
            if (flecks != null) Debug.Log(flecks.Told);
            if (water != null) Debug.Log(water.Told);
            if (balance != null) Debug.Log(balance.Told);
            if (town != null) Debug.Log(town.Told);
            if (side.Fault != "") Debug.LogWarning("side: " + side.Fault);
            if (film) film.Stop();
            (actor, menuFor, enabled) = (null, 0, false);
            Application.Quit();
        }

        /// The fixed script every engine must finish the same way (build/check.mjs), and how long one tick takes.
        /// What the listener makes of recordings (16,000 samples a second, bare floats), without a microphone.
        void Hear(string files)
        {
            var from = Stopwatch.StartNew();
            using (var ear = new Moonshine(Path.Combine(Rules.Files, "listener")))
                foreach (var f in files.Split(','))
                {
                    var raw = File.ReadAllBytes(f);
                    var pcm = new float[raw.Length / 4];
                    Buffer.BlockCopy(raw, 0, pcm, 0, pcm.Length * 4);
                    Debug.Log($"HEARD {Path.GetFileName(f)}: {ear.Hear(pcm)} ({from.ElapsedMilliseconds} ms)");
                    from.Restart();
                }
            Application.Quit();
        }

        void Check(string to)
        {
            using var rules = new Rules();
            var said = "";
            foreach (var one in new[] { 7, 8, 11, 12 })
            {
                rules.Start("traffic-stop", one);
                var watch = Stopwatch.StartNew();
                double worst = 0;
                for (var t = 0; t < 1800; t++)
                {
                    var p = new JObject { ["yaw"] = 3.0, ["pitch"] = 0 };
                    if (t > 60 && t < 180) p["move"] = new JObject { ["x"] = 0, ["z"] = 1 };
                    if (t == 300) p["line"] = "out";
                    if (t == 600) p["line"] = "hands";
                    if (t == 700) p["weapon"] = 2;
                    if (t > 750 && t % 150 == 0) p["fire"] = true;
                    var from = watch.Elapsed.TotalMilliseconds;
                    rules.Tick(p.ToString(Formatting.None));
                    worst = Math.Max(worst, watch.Elapsed.TotalMilliseconds - from);
                }
                said += $"{one} {rules.Hash()}  {watch.Elapsed.TotalMilliseconds / 1800:0.00} ms a tick, worst {worst:0.0}\n";
            }
            Debug.Log("CHECK\n" + said);
            if (to != null) File.WriteAllText(to, said);
            Application.Quit();
        }

        // Unity's WebRTC package takes itself down between this and OnDestroy.
        void OnApplicationQuit()
        {
            whole?.Quit();
            friends?.Dispose();
            if (stage == null) return;
            // What a browser does when its page closes: the seat in a co-op game is kept, and the last numbers go out.
            try { Door.InvokeMethod("leave"); } catch (Exception e) { Debug.LogException(e); }
        }

        void OnDestroy()
        {
            whole?.Dispose();
            if (busy != null) SampleBusy(true);
            Eye.Shut();
            ear?.Dispose();
            side?.Dispose();
            limp?.Dispose();
            flecks?.Dispose();
            water?.Dispose();
            menus?.Dispose();
            page?.Dispose();
            hud?.Dispose();
            friends?.Dispose();
            net?.Dispose();
            store?.Dispose();
            // Only now the save is on the disk and free for the next one.
            walk?.StartAgain();
            stage?.Dispose();
            js?.Dispose();
        }
    }
}
