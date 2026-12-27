using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Nodes;
using Godot;

namespace PaidLeave;

/// One traffic stop. Godot draws, plays the sound and listens to the keys; the rules decide everything (Rules.cs).
public partial class Game : Node3D
{
    const double Tick = 1.0 / 30;
    const float BodyScale = 1.78f / 1.96f;
    static readonly int[] Drivers = { 7, 8, 11, 12 };
    static readonly string[] Joints = { "hips", "spine", "neck", "shoulderL", "elbowL", "handL", "shoulderR", "elbowR", "handR", "hipL", "kneeL", "hipR", "kneeR" };

    Rules rules = null!;
    Sound sound = null!;
    Hud hud = null!;
    Camera3D camera = null!;
    Node3D taser = null!, door = null!;
    SpotLight3D torch = null!, spill = null!;
    ShaderMaterial lens = null!;
    Node3D? body;
    readonly Node3D[] parts = new Node3D[13];
    readonly Transform3D[] was = new Transform3D[13], now = new Transform3D[13];
    readonly OmniLight3D[] bar = new OmniLight3D[2];
    readonly List<(MeshInstance3D wire, double until)> wires = new();

    JsonElement view;
    Vector3 eyeWas, eyeNow;
    float doorWas, doorNow, doorDrawn, yaw, pitch, raise, stride;
    double left, clock, endedAt = -1;
    int seed, tick, pick;
    bool begun;

    // What was pressed since the last tick.
    string? line;
    bool fire, reload, light, crouch;
    int weapon = -1;

    // Playing by itself, for the film and the check against today's game.
    Player? actor;
    string? proof;

    public override void _Ready()
    {
        var args = OS.GetCmdlineUserArgs();
        rules = new Rules();
        AddChild(sound = new Sound());
        BuildPlace();
        AddChild(hud = new Hud());
        hud.Lens.AddChild(new ColorRect { Material = lens = new ShaderMaterial { Shader = GD.Load<Shader>("res://shaders/lens.gdshader") }, AnchorRight = 1, AnchorBottom = 1, MouseFilter = Control.MouseFilterEnum.Ignore });
        seed = Drivers[(int)(GD.Randi() % Drivers.Length)];
        foreach (var a in args)
        {
            if (a.StartsWith("--seed=")) seed = int.Parse(a[7..]);
            if (a == "--film") actor = new Player();
            if (a.StartsWith("--proof=")) proof = a[8..];
        }
        Begin();
        if (actor == null) hud.Title(true);
        else begun = true;
        // A film may start later in the same call, so that long ones can be recorded in parts.
        foreach (var a in args)
            if (a.StartsWith("--from="))
                for (clock = int.Parse(a[7..]) * Tick; tick < clock / Tick;) Step();
    }

    void BuildPlace()
    {
        var lamps = JsonDocument.Parse(Rules.Text("res://generated/lights.json")).RootElement;
        var fog = lamps.GetProperty("fog");
        Look.Fog = Hex(fog.GetProperty("color").GetInt32());
        Look.FogDensity = fog.GetProperty("density").GetSingle();
        foreach (var l in lamps.GetProperty("lamps").EnumerateArray())
        {
            var type = l.GetProperty("type").GetString();
            var at = l.GetProperty("pos").EnumerateArray().Select(x => x.GetSingle()).ToArray();
            var color = Hex(l.GetProperty("color").GetInt32());
            var power = l.GetProperty("intensity").GetSingle();
            if (type == "HemisphereLight")
            {
                Look.Sky = color;
                Look.Ground = Hex(l.GetProperty("ground").GetInt32());
                Look.Hemi = power;
            }
            else if (type == "DirectionalLight")
            {
                var moon = new DirectionalLight3D { LightColor = color, LightEnergy = power };
                AddChild(moon);
                moon.LookAtFromPosition(new(at[0], at[1], at[2]), Vector3.Zero);
            }
            else if (type == "PointLight")
                AddChild(new OmniLight3D { Position = new(at[0], at[1], at[2]), LightColor = color, LightEnergy = power, OmniRange = l.GetProperty("distance").GetSingle(), OmniAttenuation = 2 });
        }
        Model("street");
        var patrol = Model("patrol");
        patrol.Position = new(-4.4f, 0, -3);
        for (var i = 0; i < 2; i++)
            patrol.AddChild(bar[i] = new OmniLight3D { Position = new(i == 0 ? 0.3f : -0.3f, 1.95f, -0.2f), LightColor = i == 0 ? Hex(0x2a50ff) : Hex(0xff2020), OmniRange = 26, OmniAttenuation = 2 });
        var heads = new SpotLight3D { Position = new(0, 0.8f, 2.3f), RotationDegrees = new(-4, 180, 0), LightColor = Hex(0xfff4e0), LightEnergy = 90, SpotRange = 45, SpotAngle = 32, SpotAttenuation = 2 };
        patrol.AddChild(heads);
        var car = Model("car");
        car.Position = new(-4.6f, 0, 7);
        door = (Node3D)car.FindChild("door", true, false);

        var sky = new ShaderMaterial { Shader = GD.Load<Shader>("res://shaders/sky.gdshader") };
        foreach (var (n, c) in new[] { ("uZenith", 0x03050f), ("uHorizon", 0x131a33), ("uGlow", 0x46302f), ("uRidge", 0x080b18), ("uMoon", 0xdfe6ff), ("uCloud", 0xffffff) }) sky.SetShaderParameter(n, Look.Linear(Hex(c)));
        foreach (var (n, v) in new[] { ("uStars", 1f), ("uMoonGain", 1f), ("uSun", 0f), ("uClouds", 0f), ("uLit", 1f), ("uTime", 0f) }) sky.SetShaderParameter(n, v);
        var dir = new Vector3(-30, 40, -20).Normalized();
        dir.Y = Math.Min(dir.Y, 0.42f);
        sky.SetShaderParameter("uMoonDir", dir.Normalized());
        AddChild(new WorldEnvironment
        {
            Environment = new Godot.Environment
            {
                BackgroundMode = Godot.Environment.BGMode.Sky,
                Sky = new Sky { SkyMaterial = sky, ProcessMode = Sky.ProcessModeEnum.Quality, RadianceSize = Sky.RadianceSizeEnum.Size32 },
                AmbientLightSource = Godot.Environment.AmbientSource.Disabled,
                ReflectedLightSource = Godot.Environment.ReflectionSource.Disabled,
                // The lens (lens.gdshader) does the rest, so nothing may burn out before it gets there.
                TonemapMode = Godot.Environment.ToneMapper.Linear,
                TonemapExposure = 1,
            },
        });

        AddChild(camera = new Camera3D { Fov = 74, Near = 0.03f, Far = 400, RotationOrder = EulerOrder.Yxz, KeepAspect = Camera3D.KeepAspectEnum.Height });
        camera.AddChild(torch = new SpotLight3D { Position = new(0.08f, -0.1f, -0.62f), LightColor = Hex(0xf2f4ff), LightEnergy = 2.6f, SpotRange = 30, SpotAngle = 20.6f, SpotAttenuation = 1.25f, SpotAngleAttenuation = 0.6f, ShadowEnabled = true, ShadowBias = 0.03f });
        camera.AddChild(spill = new SpotLight3D { Position = torch.Position, LightColor = Hex(0xe6ebff), LightEnergy = 1.6f, SpotRange = 16, SpotAngle = 45.8f, SpotAttenuation = 1.25f });
        camera.AddChild(taser = Model("taser", false));
        camera.AddChild(new MeshInstance3D { Mesh = new QuadMesh { Size = Vector2.One }, ExtraCullMargin = 16000, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off, MaterialOverride = new ShaderMaterial { Shader = GD.Load<Shader>("res://shaders/ink.gdshader"), RenderPriority = 100 } });
    }

    static Color Hex(int rgb) => Color.Color8((byte)(rgb >> 16), (byte)(rgb >> 8 & 255), (byte)(rgb & 255));

    Node3D Model(string name, bool add = true)
    {
        var n = GD.Load<PackedScene>($"res://generated/{name}.glb").Instantiate<Node3D>();
        Look.Dress(n);
        if (add) AddChild(n);
        return n;
    }

    /// A new call: somebody else may be behind the wheel.
    void Begin()
    {
        rules.Start("traffic-stop", seed);
        body?.QueueFree();
        body = Model($"person_{seed}");
        for (var i = 0; i < Joints.Length; i++)
        {
            parts[i] = (Node3D)body.FindChild(Joints[i], true, false);
            parts[i].TopLevel = true;
        }
        (yaw, pitch, raise, left, tick, pick, endedAt, line, weapon) = (Mathf.Pi, 0, 0, 0, 0, 0, -1, null, -1);
        sound.Hush();
        hud.Clear();
        Step();
        Array.Copy(now, was, now.Length);
        (eyeWas, doorWas) = (eyeNow, doorNow);
    }

    public override void _UnhandledInput(InputEvent e)
    {
        if (actor != null) return;
        if (!begun)
        {
            if (e is InputEventKey { Pressed: true } or InputEventMouseButton { Pressed: true }) Start();
            return;
        }
        switch (e)
        {
            case InputEventMouseMotion m when Input.MouseMode == Input.MouseModeEnum.Captured:
                yaw -= m.Relative.X * 0.0022f;
                pitch = Math.Clamp(pitch - m.Relative.Y * 0.0022f, -1.35f, 1.35f);
                break;
            case InputEventMouseButton { Pressed: true } b:
                if (Input.MouseMode != Input.MouseModeEnum.Captured) Input.MouseMode = Input.MouseModeEnum.Captured;
                else if (b.ButtonIndex == MouseButton.Left) fire = true;
                else if (b.ButtonIndex == MouseButton.WheelDown) pick++;
                else if (b.ButtonIndex == MouseButton.WheelUp) pick--;
                break;
            case InputEventKey { Pressed: true, Echo: false } k:
                switch (k.PhysicalKeycode)
                {
                    case Key.T: Speak(); break;
                    case Key.Key2: weapon = 2; break;
                    case Key.Key3: weapon = 0; break;
                    case Key.R: reload = true; break;
                    case Key.L: light = true; break;
                    case Key.C: crouch = true; break;
                    case Key.N when endedAt >= 0 || k.ShiftPressed:
                        seed = Drivers[(Array.IndexOf(Drivers, seed) + 1) % Drivers.Length];
                        Begin();
                        break;
                    case Key.Tab: hud.Help.Visible = !hud.Help.Visible; break;
                    case Key.F11: DisplayServer.WindowSetMode(DisplayServer.WindowGetMode() == DisplayServer.WindowMode.Fullscreen ? DisplayServer.WindowMode.Windowed : DisplayServer.WindowMode.Fullscreen); break;
                    case Key.Escape:
                        if (Input.MouseMode == Input.MouseModeEnum.Captured) Input.MouseMode = Input.MouseModeEnum.Visible;
                        else GetTree().Quit();
                        break;
                }
                break;
        }
    }

    void Start()
    {
        begun = true;
        hud.Title(false);
        Input.MouseMode = Input.MouseModeEnum.Captured;
    }

    void Speak()
    {
        var lines = view.GetProperty("lines");
        if (lines.GetArrayLength() > 0) line = lines[Mathf.PosMod(pick, lines.GetArrayLength())].GetProperty("id").GetString();
    }

    static float Held(Key a, Key b) => (Input.IsPhysicalKeyPressed(a) ? 1 : 0) - (Input.IsPhysicalKeyPressed(b) ? 1 : 0);

    /// One thirtieth of a second of the game.
    void Step()
    {
        var p = new JsonObject();
        if (actor != null && tick > 0)
        {
            actor.Press(p, view, ref yaw, ref pitch);
            line = null;
        }
        else if (begun)
        {
            p["move"] = new JsonObject { ["x"] = Held(Key.D, Key.A), ["z"] = Held(Key.W, Key.S) };
            if (Input.IsPhysicalKeyPressed(Key.Shift)) p["sprint"] = true;
            if (Input.IsPhysicalKeyPressed(Key.F)) p["interact"] = true;
            if (Input.IsMouseButtonPressed(MouseButton.Right)) p["aim"] = true;
            if (fire) p["fire"] = true;
            if (reload) p["reload"] = true;
            if (light) p["flashlightToggle"] = true;
            if (crouch) p["crouchToggle"] = true;
            if (weapon >= 0) p["weapon"] = weapon;
            if (line != null) p["line"] = line;
        }
        p["yaw"] = (double)yaw;
        p["pitch"] = (double)pitch;
        (fire, reload, light, crouch, line, weapon) = (false, false, false, false, null, -1);
        view = rules.Tick(p.ToJsonString());
        tick++;

        Array.Copy(now, was, now.Length);
        var j = view.GetProperty("joints");
        for (var i = 0; i < now.Length; i++)
        {
            float N(int k) => j[i * 12 + k].GetSingle();
            now[i] = new Transform3D(new Basis(new Vector3(N(3), N(6), N(9)), new Vector3(N(4), N(7), N(10)), new Vector3(N(5), N(8), N(11))), new Vector3(N(0), N(1), N(2)));
        }
        (eyeWas, doorWas) = (eyeNow, doorNow);
        eyeNow = Point(view.GetProperty("eye"), 0);
        doorNow = view.GetProperty("door").GetSingle();
        foreach (var s in view.GetProperty("say").EnumerateArray())
        {
            var seconds = sound.Say(s, Head());
            hud.Caption(s.GetProperty("who").GetString()!, s.GetProperty("text").GetString()!, Math.Max(seconds, s.GetProperty("dur").GetDouble()) + 0.6);
        }
        foreach (var e in view.GetProperty("events").EnumerateArray()) sound.Happened(e.GetString()!, Head(), eyeNow);
        foreach (var t in view.GetProperty("taser").EnumerateArray()) Wires(Point(t, 4));
        hud.Show(view, pick);
        if (endedAt < 0 && view.GetProperty("ended").GetBoolean()) endedAt = clock;
    }

    static Vector3 Point(JsonElement a, int at) => new(a[at].GetSingle(), a[at + 1].GetSingle(), a[at + 2].GetSingle());
    Vector3 Head() => now[2].Origin;

    /// The taser's two wires, for as long as it runs.
    void Wires(Vector3 to)
    {
        lens.SetShaderParameter("zap", 1f);
        for (var i = 0; i < 2; i++)
        {
            var wire = new MeshInstance3D { Mesh = new CylinderMesh { TopRadius = 0.0016f, BottomRadius = 0.0016f, Height = 1, RadialSegments = 5, Rings = 0 }, MaterialOverride = new StandardMaterial3D { ShadingMode = BaseMaterial3D.ShadingModeEnum.Unshaded, AlbedoColor = i == 0 ? new(0.75f, 0.9f, 1) : new(1, 0.85f, 0.4f) }, CastShadow = GeometryInstance3D.ShadowCastingSetting.Off };
            wire.SetMeta("end", to);
            AddChild(wire);
            wires.Add((wire, clock + 5));
        }
        raise = 1.6f;
    }

    /// <summary>The rules let him stand right against his open door, so its panel cut through him. Drawn only: his body pushes it further open, just enough.</summary>
    float PushedDoor(float rule, float dt)
    {
        const float Long = 1.15f, Room = 0.32f, Widest = -1.8f;
        if (rule > -0.3f) return doorDrawn = rule;
        float Clear(float a)
        {
            var hinge = new Vector2(door.GlobalPosition.X, door.GlobalPosition.Z);
            var edge = hinge - new Vector2(MathF.Sin(a), MathF.Cos(a)) * Long;
            var least = 9f;
            foreach (var part in parts)
            {
                var at = part.GlobalPosition;
                if (at.Y > 1.5f) continue;
                var p = new Vector2(at.X, at.Z);
                least = Math.Min(least, p.DistanceTo(Geometry2D.GetClosestPointToSegment(p, hinge, edge)));
            }
            return least;
        }
        var (want, best) = (rule, Clear(rule));
        for (var a = rule - 0.1f; best < Room && a >= Widest; a -= 0.1f)
            if (Clear(a) is var c && c > best) (want, best) = (a, c);
        return doorDrawn = Mathf.MoveToward(doorDrawn, want, 4 * dt);
    }

    public override void _Process(double dt)
    {
        clock += dt;
        if (begun)
        {
            left += Math.Min(dt, 0.25);
            while (left >= Tick)
            {
                left -= Tick;
                Step();
            }
        }
        var k = (float)(left / Tick);
        for (var i = 0; i < parts.Length; i++)
        {
            var t = was[i].InterpolateWith(now[i], k);
            parts[i].GlobalTransform = new Transform3D(t.Basis.Orthonormalized().Scaled(Vector3.One * BodyScale), t.Origin);
        }
        door.Rotation = new(0, PushedDoor(Mathf.Lerp(doorWas, doorNow, k), (float)dt), 0);

        var walk = view.GetProperty("speed").GetSingle();
        stride += walk * (float)dt * 4.1f;
        var bob = Math.Min(1, walk / 2.5f);
        var basis = Basis.FromEuler(new(pitch, yaw, Mathf.Sin(stride) * 0.006f * bob));
        camera.GlobalTransform = new(basis, eyeWas.Lerp(eyeNow, k) + basis.X * Mathf.Sin(stride) * 0.018f * bob + Vector3.Up * (Mathf.Abs(Mathf.Cos(stride)) * 0.03f * bob + Mathf.Sin((float)clock * 1.6f) * 0.004f));
        sound.Walking(walk, stride);

        var armed = view.GetProperty("weapon").GetInt32() == 2;
        raise = Mathf.Lerp(raise, armed ? 1 : 0, 1 - Mathf.Exp(-10 * (float)dt));
        taser.Visible = raise > 0.03f;
        taser.Position = new(Mathf.Sin(stride) * 0.006f * bob, (Math.Min(raise, 1) - 1) * 0.45f - Mathf.Abs(Mathf.Cos(stride)) * 0.008f * bob, Math.Max(0, raise - 1) * 0.12f);
        torch.Visible = spill.Visible = view.GetProperty("light").GetBoolean();
        // Up close the lamp turns itself down, or a face burns out to plain yellow.
        var near = Mathf.Clamp(eyeNow.DistanceTo(Head()) / 4, 0.4f, 1);
        (torch.LightEnergy, spill.LightEnergy) = (2.6f * near, 1.6f * near);

        // The light bar: two quick blue, two quick red.
        var beat = clock * 2.2 % 1;
        bool On(double from) => beat >= from && beat < from + 0.1 || beat >= from + 0.17 && beat < from + 0.27;
        bar[0].LightEnergy = On(0) ? 60 : 0;
        bar[1].LightEnergy = On(0.5) ? 60 : 0;

        for (var i = wires.Count - 1; i >= 0; i--)
        {
            var (wire, until) = wires[i];
            if (clock > until) { wire.QueueFree(); wires.RemoveAt(i); continue; }
            var a = camera.ToGlobal(new(0.12f + (i % 2) * 0.02f, -0.13f, -0.5f));
            var b = parts[1].GlobalTransform * new Vector3(i % 2 == 0 ? 0.06f : -0.05f, i % 2 == 0 ? 0.28f : 0.12f, 0.1f);
            var along = b - a;
            var y = along.Normalized();
            var x = y.Cross(Vector3.Forward).Normalized();
            wire.GlobalTransform = new(new Basis(x, along, x.Cross(y)), (a + b) / 2);
        }
        lens.SetShaderParameter("zap", Mathf.Max(0, (float)lens.GetShaderParameter("zap") - (float)dt * 2));
        hud.Tell(clock, endedAt, actor == null);
        if (actor != null && (actor.Done || endedAt >= 0 && clock > endedAt + 3)) Finish();
    }

    void Finish()
    {
        if (proof != null)
        {
            using var f = FileAccess.Open(proof, FileAccess.ModeFlags.Write);
            f.StoreString(new JsonObject { ["seed"] = seed, ["hash"] = rules.Hash(), ["log"] = JsonNode.Parse(rules.Log()) }.ToJsonString());
        }
        GD.Print($"played {tick} ticks, hash {rules.Hash()}, state {view.GetProperty("state")}");
        actor = null;
        GetTree().Quit();
    }

    public override void _ExitTree() => rules.Dispose();
}
