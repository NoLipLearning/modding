using Newtonsoft.Json.Linq;
using PaidLeave.Replay;

class CamLens : IPart
{
    sealed class Room : ILensRoom
    {
        public float[] Walls { get; set; } = [];
        public JToken ground = new JArray();
        public double HeightAt(double x, double z)
            => x == (double)ground[0]! && z == (double)ground[1]! ? (double)ground[2]! : throw new Exception($"asked for the ground at {x}, {z}, not at {ground}");
    }

    public object Run(string name, JToken input)
    {
        var frames = Json.Read<List<Frame>>(input["frames"]!.ToString());
        var room = new Room { Walls = input["walls"]!.Select(x => (float)x).ToArray() };
        var desk = new DesktopLens();
        return input["steps"]!.Select(s =>
        {
            JToken? Has(string n) => s[n] is { Type: not JTokenType.Null } x ? x : null;
            var cam = (int)s["cam"]!;
            room.ground = s["ground"]!;
            var shot = new ShotInput
            {
                cam = new Lens(), level = room, frames = frames, t = (double)s["t"]!, f = Frames.At(frames, (double)s["t"]!), drone = Has("drone"),
                camOf = g => cam > 0 && cam <= (g.others?.Count ?? 0) ? g.others![cam - 1] : g.officer,
            };
            if (Has("bullet") is { } b) shot.bullet = new BulletPose { look = CamKit.V(b["look"]!), eye = CamKit.V(b["eye"]!), fov = (double)b["fov"]! };
            if (Has("orbit") is { } o) shot.orbit = new ShotInput.Orbit { origin = CamKit.V(o["origin"]!), impact = CamKit.V(o["impact"]!), u = (double)o["u"]! };
            if (Has("screen") is { } c) shot.screen = new FixedShot { pos = CamKit.V(c["pos"]!), look = CamKit.V(c["look"]!) };
            if (Has("dash") is { } d) shot.dash = new ShotInput.Dash { at = CamKit.V(d), yaw = (double)d["yaw"]! };
            if (Has("dog") is { } k) shot.dog = k.ToObject<DogMount>();
            if (Has("camOff") is { } off) shot.camOff = off.ToObject<CamOffLook>();
            // Once all the way through, into the real walls. ReplayCamera.cs has its own tests; here it only has to work.
            var wide = desk.Place(shot);
            if (!(wide > 20 && wide < 120) || double.IsNaN(shot.cam.pos.Length() + shot.cam.turn.w)) throw new Exception($"{wide} degrees, at {shot.cam.pos}");
            desk.Pack(shot);
            var row = desk.Row.Take(desk.Used).Select(x => (double)x).ToArray();
            // The row is what the bridge made; what comes back is written over it here just as there.
            float[] back = [1.1f, 2.2f, 3.3f, 0.4f, 0.5f, 0.6f, 70.7f];
            back.CopyTo(desk.Row, 0);
            var fov = desk.Laid(shot.cam);
            return new { fov, shot.cam.pos, shot.cam.turn, row };
        }).ToList();
    }
}
