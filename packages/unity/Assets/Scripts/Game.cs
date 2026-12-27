using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using UnityEngine;
using UnityEngine.InputSystem;

namespace PaidLeave
{
    /// One traffic stop. Unity draws, plays the sound and listens to the keys; the rules decide everything (Rules.cs).
    public sealed class Game : MonoBehaviour
    {
        const float Tick = 1f / 30;
        const float BodyScale = 1.78f / 1.96f;
        static readonly int[] Drivers = { 7, 8, 11, 12 };
        static readonly string[] Joints = { "hips", "spine", "neck", "shoulderL", "elbowL", "handL", "shoulderR", "elbowR", "handR", "hipL", "kneeL", "hipR", "kneeR" };
        static readonly int TorchAt = Shader.PropertyToID("_TorchAt"), ZapId = Shader.PropertyToID("_Zap");

        [Serializable] public struct Lamp { public Light blue, red; }
        public Camera eye;
        public Transform taser, door;
        public Light torch, spill;
        public Lamp bar;
        public Material wire, lens;

        Rules rules;
        Sound sound;
        Hud hud;
        GameObject body;
        readonly Transform[] parts = new Transform[13];
        readonly Vector3[] wasAt = new Vector3[13], nowAt = new Vector3[13];
        readonly Quaternion[] wasTurn = new Quaternion[13], nowTurn = new Quaternion[13];
        readonly List<(LineRenderer line, float until)> wires = new();
        Vector3 taserHome;

        JObject view;
        Vector3 eyeWas, eyeNow;
        float doorWas, doorNow, doorDrawn, yaw, pitch, raise, stride, left, clock, zap, endedAt = -1;
        int seed, tick, pick, weapon = -1;
        bool begun, fire, reload, flash, crouch;
        string line;

        // Playing by itself, for the film, the speed test and the check against today's game.
        Player actor;
        string proof, speed;
        readonly List<float> frames = new();

        void Start()
        {
            QualitySettings.vSyncCount = 1;
            rules = new Rules();
            var args = Environment.GetCommandLineArgs();
            string Arg(string name) => args.FirstOrDefault(a => a.StartsWith(name + "="))?[(name.Length + 1)..];
            if (args.Contains("--check")) { Check(Arg("--check-out")); return; }
            taserHome = taser.localPosition;
            sound = new GameObject("Sound").AddComponent<Sound>();
            hud = new GameObject("Hud").AddComponent<Hud>();
            seed = int.TryParse(Arg("--seed"), out var s) ? s : Drivers[UnityEngine.Random.Range(0, Drivers.Length)];
            proof = Arg("--proof");
            speed = Arg("--speed");
            if (args.Contains("--film") || Arg("--film") != null || speed != null) actor = new Player();
            if (Arg("--film") is { } folder) gameObject.AddComponent<Film>().Into(folder);
            if (speed != null) { QualitySettings.vSyncCount = 0; Application.targetFrameRate = -1; }
            Begin();
            if (actor == null) hud.Title(true);
            else begun = true;
        }

        /// The fixed script every engine must finish the same way (build/check.mjs), and how long one tick takes.
        void Check(string to)
        {
            var said = "";
            foreach (var one in Drivers)
            {
                rules.Start("traffic-stop", one);
                var watch = System.Diagnostics.Stopwatch.StartNew();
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

        /// A new call: somebody else may be behind the wheel.
        void Begin()
        {
            rules.Start("traffic-stop", seed);
            if (body) Destroy(body);
            body = Instantiate(Resources.Load<GameObject>($"people/person_{seed}"));
            var all = body.GetComponentsInChildren<Transform>(true);
            for (var i = 0; i < Joints.Length; i++)
            {
                parts[i] = all.First(t => t.name == Joints[i]);
                parts[i].SetParent(body.transform, false);
                parts[i].localScale = Vector3.one * BodyScale;
            }
            foreach (var (l, _) in wires) Destroy(l.gameObject);
            wires.Clear();
            (yaw, pitch, raise, left, tick, pick, endedAt, line, weapon) = (Mathf.PI, 0, 0, 0, 0, 0, -1, null, -1);
            sound.Hush();
            hud.Clear();
            Step();
            nowAt.CopyTo(wasAt, 0);
            nowTurn.CopyTo(wasTurn, 0);
            (eyeWas, doorWas) = (eyeNow, doorNow);
        }

        static bool Free { get => Cursor.lockState != CursorLockMode.Locked; set { Cursor.lockState = value ? CursorLockMode.None : CursorLockMode.Locked; Cursor.visible = value; } }

        void Listen()
        {
            var k = Keyboard.current;
            var m = Mouse.current;
            if (k == null || m == null) return;
            if (!begun)
            {
                if (!k.anyKey.wasPressedThisFrame && !m.leftButton.wasPressedThisFrame) return;
                begun = true;
                hud.Title(false);
                Free = false;
                return;
            }
            if (!Free)
            {
                var d = m.delta.ReadValue();
                yaw -= d.x * 0.0022f;
                pitch = Mathf.Clamp(pitch + d.y * 0.0022f, -1.35f, 1.35f);
            }
            if (m.leftButton.wasPressedThisFrame) { if (Free) Free = false; else fire = true; }
            var wheel = m.scroll.ReadValue().y;
            if (wheel < 0) pick++;
            else if (wheel > 0) pick--;
            if (k.tKey.wasPressedThisFrame && view["lines"] is JArray { Count: > 0 } l) line = (string)l[(pick % l.Count + l.Count) % l.Count]["id"];
            if (k.digit2Key.wasPressedThisFrame) weapon = 2;
            if (k.digit3Key.wasPressedThisFrame) weapon = 0;
            if (k.rKey.wasPressedThisFrame) reload = true;
            if (k.lKey.wasPressedThisFrame) flash = true;
            if (k.cKey.wasPressedThisFrame) crouch = true;
            if (k.nKey.wasPressedThisFrame && (endedAt >= 0 || k.shiftKey.isPressed))
            {
                seed = Drivers[(Array.IndexOf(Drivers, seed) + 1) % Drivers.Length];
                Begin();
            }
            if (k.tabKey.wasPressedThisFrame) hud.Help.enabled = !hud.Help.enabled;
            if (k.f11Key.wasPressedThisFrame) Screen.fullScreen = !Screen.fullScreen;
            if (k.escapeKey.wasPressedThisFrame) { if (Free) Application.Quit(); else Free = true; }
        }

        static int Held(Key a, Key b) => (Keyboard.current[a].isPressed ? 1 : 0) - (Keyboard.current[b].isPressed ? 1 : 0);

        /// One thirtieth of a second of the game.
        void Step()
        {
            var p = new JObject();
            if (actor != null) { if (tick > 0) actor.Press(p, view, ref yaw, ref pitch); }
            else if (begun && Keyboard.current != null)
            {
                p["move"] = new JObject { ["x"] = Held(Key.D, Key.A), ["z"] = Held(Key.W, Key.S) };
                if (Keyboard.current.shiftKey.isPressed) p["sprint"] = true;
                if (Keyboard.current.fKey.isPressed) p["interact"] = true;
                if (Mouse.current.rightButton.isPressed) p["aim"] = true;
                if (fire) p["fire"] = true;
                if (reload) p["reload"] = true;
                if (flash) p["flashlightToggle"] = true;
                if (crouch) p["crouchToggle"] = true;
                if (weapon >= 0) p["weapon"] = weapon;
                if (line != null) p["line"] = line;
            }
            p["yaw"] = (double)yaw;
            p["pitch"] = (double)pitch;
            (fire, reload, flash, crouch, line, weapon) = (false, false, false, false, null, -1);
            view = rules.Tick(p.ToString(Formatting.None));
            tick++;

            nowAt.CopyTo(wasAt, 0);
            nowTurn.CopyTo(wasTurn, 0);
            var j = view["joints"];
            for (var i = 0; i < parts.Length; i++)
            {
                nowAt[i] = Flip.Point(j, i * 12);
                nowTurn[i] = Flip.Turn(j, i * 12 + 3);
            }
            (eyeWas, doorWas) = (eyeNow, doorNow);
            eyeNow = Flip.Point(view["eye"]);
            doorNow = (float)view["door"];
            foreach (var s in view["say"])
            {
                var seconds = sound.Say(s, nowAt[2]);
                hud.Caption((string)s["who"], (string)s["text"], Mathf.Max(seconds, (float)s["dur"]) + 0.6f);
            }
            foreach (var e in view["events"]) sound.Happened((string)e, nowAt[2]);
            foreach (var _ in view["taser"]) Wires();
            hud.Show(view, pick);
            if (endedAt < 0 && (bool)view["ended"]) endedAt = clock;
        }

        /// The taser's two wires, for as long as it runs.
        void Wires()
        {
            zap = 1;
            for (var i = 0; i < 2; i++)
            {
                var l = new GameObject("wire").AddComponent<LineRenderer>();
                l.sharedMaterial = wire;
                l.widthMultiplier = 0.0035f;
                l.positionCount = 14;
                l.startColor = l.endColor = i == 0 ? new(0.75f, 0.9f, 1) : new(1, 0.85f, 0.4f);
                l.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                wires.Add((l, clock + 5));
            }
            raise = 1.6f;
        }

        /// The rules let him stand right against his open door, so its panel cut through him.
        /// Drawn only: his body pushes it further open, just enough.
        float PushedDoor(float rule, float dt)
        {
            const float Long = 1.15f, Room = 0.32f, Widest = -1.8f;
            if (rule > -0.3f) return doorDrawn = rule;
            float Clear(float a)
            {
                var hinge = new Vector2(door.position.x, door.position.z);
                var along = new Vector2(Mathf.Sin(a), -Mathf.Cos(a));
                var least = 9f;
                foreach (var part in parts)
                {
                    if (part.position.y > 1.5f) continue;
                    var p = new Vector2(part.position.x, part.position.z) - hinge;
                    least = Mathf.Min(least, Vector2.Distance(p, along * Mathf.Clamp(Vector2.Dot(p, along), 0, Long)));
                }
                return least;
            }
            var (want, best) = (rule, Clear(rule));
            for (var a = rule - 0.1f; best < Room && a >= Widest; a -= 0.1f)
                if (Clear(a) is var c && c > best) (want, best) = (a, c);
            return doorDrawn = Mathf.MoveTowards(doorDrawn, want, 4 * dt);
        }

        void Update()
        {
            if (rules == null || view == null) return;
            var dt = Time.deltaTime;
            clock += dt;
            if (speed != null && tick > 30) frames.Add(Time.unscaledDeltaTime);
            if (actor == null) Listen();
            if (begun)
            {
                left += Mathf.Min(dt, 0.25f);
                while (left >= Tick)
                {
                    left -= Tick;
                    Step();
                }
            }
            var k = left / Tick;
            for (var i = 0; i < parts.Length; i++)
                parts[i].SetPositionAndRotation(Vector3.Lerp(wasAt[i], nowAt[i], k), Quaternion.Slerp(wasTurn[i], nowTurn[i], k));
            door.localRotation = Quaternion.Euler(0, -PushedDoor(Mathf.Lerp(doorWas, doorNow, k), dt) * Mathf.Rad2Deg, 0);
            sound.Head(parts[2].position);

            var walk = (float)view["speed"];
            stride += walk * dt * 4.1f;
            var bob = Mathf.Min(1, walk / 2.5f);
            var look = Flip.Look(yaw, pitch) * Quaternion.Euler(0, 0, Mathf.Sin(stride) * 0.006f * bob * Mathf.Rad2Deg);
            eye.transform.SetPositionAndRotation(
                Vector3.Lerp(eyeWas, eyeNow, k) + look * Vector3.right * (Mathf.Sin(stride) * 0.018f * bob) + Vector3.up * (Mathf.Abs(Mathf.Cos(stride)) * 0.03f * bob + Mathf.Sin(clock * 1.6f) * 0.004f),
                look);
            sound.Walking(walk, stride);

            var armed = (int)view["weapon"] == 2;
            raise = Mathf.Lerp(raise, armed ? 1 : 0, 1 - Mathf.Exp(-10 * dt));
            taser.gameObject.SetActive(raise > 0.03f);
            taser.localPosition = taserHome + new Vector3(Mathf.Sin(stride) * 0.006f * bob, (Mathf.Min(raise, 1) - 1) * 0.45f - Mathf.Abs(Mathf.Cos(stride)) * 0.008f * bob, -Mathf.Max(0, raise - 1) * 0.12f);
            torch.enabled = spill.enabled = (bool)view["light"];
            Shader.SetGlobalVector(TorchAt, torch.transform.position);

            // The light bar: two quick blue, two quick red.
            var beat = clock * 2.2f % 1;
            bool On(float from) => beat >= from && beat < from + 0.1f || beat >= from + 0.17f && beat < from + 0.27f;
            bar.blue.enabled = On(0);
            bar.red.enabled = On(0.5f);

            for (var i = wires.Count - 1; i >= 0; i--)
            {
                var (l, until) = wires[i];
                if (clock > until) { Destroy(l.gameObject); wires.RemoveAt(i); continue; }
                var a = eye.transform.TransformPoint(new(0.18f + (i % 2) * 0.015f, -0.225f, 0.6f));
                var b = parts[1].TransformPoint(new(i % 2 == 0 ? -0.06f : 0.05f, i % 2 == 0 ? 0.28f : 0.12f, 0.1f));
                // Loose wire: it sags, and it shivers while the current runs.
                var sag = 0.02f + Vector3.Distance(a, b) * 0.035f;
                for (var n = 0; n < l.positionCount; n++)
                {
                    var f = n / (l.positionCount - 1f);
                    var belly = 4 * f * (1 - f);
                    l.SetPosition(n, Vector3.Lerp(a, b, f) + Vector3.down * (sag * belly) + eye.transform.right * (Mathf.Sin(clock * 90 + n * 1.9f + i * 2) * 0.006f * belly));
                }
            }
            zap = Mathf.Max(0, zap - dt * 2);
            lens.SetFloat(ZapId, zap);
            hud.Tell(clock, endedAt, actor == null);
            if (actor != null && (actor.Done || endedAt >= 0 && clock > endedAt + 3)) Finish();
        }

        void Finish()
        {
            if (proof != null)
                File.WriteAllText(proof, new JObject { ["seed"] = seed, ["hash"] = rules.Hash(), ["log"] = JArray.Parse(rules.Log()) }.ToString(Formatting.None));
            if (speed != null)
            {
                frames.Sort();
                var n = frames.Count;
                File.WriteAllText(speed, $"{SystemInfo.graphicsDeviceName}, {Screen.width}x{Screen.height}\n{n} frames, average {n / frames.Sum():0} a second, slowest 1% {1 / frames[(int)(n * 0.99f)]:0} a second, longest wait {frames[n - 1] * 1000:0} ms, waits over 50 ms: {frames.Count(f => f > 0.05f)}\n");
            }
            Debug.Log($"played {tick} ticks, hash {rules.Hash()}, state {view["state"]}");
            if (GetComponent<Film>() is { } film) film.Stop();
            actor = null;
            enabled = false;
            Application.Quit();
        }

        void OnDestroy()
        {
            if (lens) lens.SetFloat(ZapId, 0);
            rules?.Dispose();
        }
    }
}
