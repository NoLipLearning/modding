using System.Globalization;
using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

/// Hands, wires, mist and people that only write down what they are told, as in replaytools.mjs.
class ToolStage : IChestRig, ITaserWires, ISprayMist, IReplayPeople, IToolSounds
{
    public JArray Log = new();
    int sets, arc, press, landed, lying;
    double yaw;
    readonly Queue<int> due = new();
    List<(int oi, bool hit, bool attached)> pairs = new();

    static JToken One(object? x) => x switch
    {
        null => JValue.CreateNull(),
        V3 v => new JArray(v.x, v.y, v.z),
        double d when double.IsInfinity(d) => d > 0 ? "Infinity" : "-Infinity",
        _ => JToken.FromObject(x),
    };
    void Say(params object?[] a) => Log.Add(new JArray(a.Select(One).ToArray()));

    public void Set(int weapon, double aim, double recoil, double bobX, double bobY, bool flashlight, double reload, double? dt)
    {
        sets++;
        if (arc > 0) arc--;
        while (due.Count > 0 && due.Peek() <= sets) { due.Dequeue(); landed++; }
        Say("set", weapon, aim, recoil, bobX, bobY, flashlight, reload, dt);
    }
    public void PistolState(bool empty) => Say("pistol", empty);
    public void Shot(double groundY) { due.Enqueue(sets + 8); Say("shot", groundY); }
    public void Settle() { due.Clear(); Say("settle"); }
    public void DryFire() => Say("dry");
    public void TaserState(bool armed, bool linked, double left) => Say("taser", armed, linked, left);
    public void TaserFired() { arc = 5; Say("zap"); }
    public void SprayState(int charges) => Say("spray", charges);
    public void SprayPressed() { press++; Say("press"); }
    public void LongGunLook(string id) => Say("long", id);
    public void Moving(double yaw, double pitch, double speed, double wall, double fx) { this.yaw = yaw; Say("moving", yaw, pitch, speed, wall, fx); }
    public V3 MuzzleWorld() => new(sets * 0.01, 1.4, yaw);
    public double SprayGuard => (press * 0.3 + sets * 0.01) % 1;
    public bool TaserArc => arc > 0;
    public int PistolLanded => landed;

    public V3? TeammateTip(int oi) => oi == 1 ? new V3(7, 1.3, sets * 0.001) : null;
    public V3? OfficerTip() => new V3(9, 1.3, sets * 0.001);
    public V3? Spine(int si) => si < 2 ? new V3(3 + si, 1.1, sets * 0.002) : null;
    public V3 Camera => new(1, 2, 3);

    void ITaserWires.Fired(int oi, V3 from, V3 to, bool hit, bool air, double ground)
    {
        Say("wire", oi, from, to, hit, air, ground);
        pairs.RemoveAll(p => p.oi == oi);
        pairs.Add((oi, hit, false));
    }
    void ITaserWires.Update(double dt, Func<int, WireEnds> ends)
    {
        Say("wires", dt);
        pairs = pairs.Where(p =>
        {
            var e = ends(p.oi);
            Say("ends", p.oi, e.muzzle, e.target, e.live, e.ground);
            if (e.muzzle != null || p.hit && e.target != null) return true;
            lying++;
            return false;
        }).Select(p => (p.oi, p.hit, p.hit && Spined(p.oi))).ToList();
    }
    // Whether the last answer for this officer had a suspect in it.
    bool Spined(int oi) => Log.Last(l => (string?)l[0] == "ends" && (int)l[1]! == oi)[3]!.Type != JTokenType.Null;
    public bool Attached(int oi) => pairs.Any(p => p.oi == oi && p.attached);
    public int Lying => lying;
    void ITaserWires.Clear() { pairs.Clear(); lying = 0; Say("noWires"); }

    void ISprayMist.Fired(V3 nozzle, V3 eye, V3 dir, double range, double cone, int? powder, double? thick) => Say("mist", nozzle, eye, dir, range, cone, powder, thick);
    void ISprayMist.Squirt(PaidLeave.Replay.Stream s, double range, double cone) => Say("squirt", s.nozzle, s.eye, s.to, s.hit, range, cone);
    void ISprayMist.Update(double dt, V3 camera) => Say("mists", dt, camera);
    void ISprayMist.Clear() => Say("noMist");

    public void Tool(string name, double volume) => Say("sound", name.Replace(':', '_'), volume);
}

class replaytools : IPart
{
    public object Run(string name, JToken input)
    {
        var rec = Json.Read<Recording>(input["rec"]!.ToString());
        var stage = new ToolStage();
        var rest = (bool)input["rest"]!;
        var tools = new ChestReplay(stage, stage, stage, rest ? stage : null, rest ? stage : null);
        var floors = new Queue<string>(input["floors"]!.Select(f => (string)f!));
        double t = 0;
        int ei = 0, cam = 0;
        void Until(double to, bool live) { while (ei < rec.events.Count && rec.events[ei].t <= to) tools.Event(rec.events[ei++], live, cam); }
        var o = new JArray();
        foreach (var x in input["todo"]!)
        {
            stage.Log = new JArray();
            switch ((string)x[0]!)
            {
                case "level": tools.SetLevel(new VideoCall { surfaceAt = (_, _) => floors.Dequeue() }); break;
                case "cam": cam = (int)x[1]!; break;
                case "seek":
                    tools.Reset();
                    (t, ei) = ((double)x[1]!, 0);
                    Until(t, false);
                    break;
                case "cut": Until(t = (double)x[1]!, false); break;
                default:
                    Until(t = (double)x[1]!, true);
                    var f = Frames.At(rec.frames, t);
                    tools.Pose(cam > 0 ? f.others[cam - 1] : f.officer, cam, t, (double)x[3]!, (double)x[4]!, (double)x[2]!);
                    tools.Update(f, cam, t, (double)x[2]!, (bool)x[5]!);
                    break;
            }
            var k = tools.Look(cam, t);
            o.Add(new JArray(stage.Log, k.ammo, k.reload, k.taserArmed, k.pepper));
        }
        return o;
    }
}
