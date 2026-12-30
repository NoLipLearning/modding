namespace NativeSim;

public sealed class Walker
{
    public Vec3 Pos { get; set; }
    public double Yaw { get; set; }
    public double Phase { get; set; }
    public bool Down, Post, Stop;
    public int? Mate, Follow;
    public Life? Life;
    public bool Tag;
    public string? Pose;
    public double? WaitT;
    public Reaction? React { get; set; }
    public string? CrowdPose() => Down || React == null || React.Delay > 0 ? null : React.Mode switch
    {
        "duck" => "kneel",
        "freeze" => "handsUp",
        "film" => "holdPhone",
        _ => null
    };
}
public sealed class Reaction
{
    public string Mode { get; set; } = "";
    public double Delay { get; set; }
    public double T { get; set; }
    public double Then { get; set; }
    public double Speed { get; set; }
    public Vec3 From { get; set; }
    public string? Why { get; set; }
    public Vec3? Home { get; set; }
    public double? Bend { get; set; }
    public int? Stuck { get; set; }
    public bool Indirect, FollowFriend;
}
public sealed class Crowd(Walker[] walkers, Bounds[] solids, Walk walk, uint seed)
{
    public readonly Rng Random = new(seed ^ 0xc20d1d);
    public int Cursor;
    public Action<Vec3, string>? PostsHear;
    public void NoteNoise(IReadOnlyList<(string Kind, Vec3? Source, int CarDraws)> events)
    {
        for (; Cursor < events.Count; Cursor++)
        {
            var (kind, at, draws) = events[Cursor];
            if (at is Vec3 p && kind is "shot" or "taser" or "fight") Hear(p, kind, kind == "shot" ? 30 : 14, draws);
        }
    }
    // Source and car draw count are recorded inputs. Never drive the vehicles here.
    public void Hear(Vec3 at, string kind, double range, int carDraws = 0)
    {
        bool loud = kind == "shot";
        PostsHear?.Invoke(at, kind);
        var near = walkers.Where(w => !w.Down && !w.Post && !w.Stop).Select(w => (w, d: w.Pos.Distance2D(at))).Where(p => p.d <= range).OrderBy(p => p.d).ToArray();
        int busy = walkers.Count(w => !w.Post && !w.Down && w.React is { Mode: not "return" });
        foreach (var (w, d) in near)
        {
            var r = w.React;
            if (r != null && r.Mode != "return")
            {
                r.From = at;
                if (loud && (r.Mode == "film" || r.Mode == "freeze"))
                {
                    r.Mode = "flee"; r.T = 4 + Random.Next() * 3; r.Delay = Math.Max(r.Delay, 0);
                }
                else if (r.Mode == "flee") r.T = Math.Max(r.T, 3);
                continue;
            }
            if (busy >= 12) break;
            busy++;
            double roll = Random.Next(), pause = Random.Next() * .5, dur = Random.Next(), flee = 4 + Random.Next() * 3, speed = 3.4 + Random.Next();
            string mode;
            if (kind == "fight") mode = d < 4 || roll < .25 ? "flee" : roll < .45 ? "freeze" : d > 8 ? "film" : "flee";
            else if (d < 6) mode = roll < .4 ? "duck" : "flee";
            else if (!loud) mode = roll < .5 ? "freeze" : roll < .75 || d <= 8 ? "flee" : "film";
            else mode = roll < .3 ? "duck" : roll < .6 ? "flee" : roll < .78 ? "freeze" : d > 8 ? "film" : "flee";
            double t = mode switch { "duck" => 1.2 + dur, "freeze" => 2.5 + dur * 2.5, "film" => 6 + dur * 4, _ => flee };
            w.React = new() { Mode = mode, Delay = d / 60 + pause, T = t, Then = flee, Speed = speed, From = at, Why = kind, Home = r?.Home };
            w.WaitT = null; w.Pose = null;
        }
        if (!loud) return;
        foreach (var (w, _) in near)
        {
            if ((w.Life == null ? w.Mate : w.Life.Mate) is not int index || index < 0 || index >= walkers.Length) continue;
            var f = walkers[index];
            if (f.Down || (f.Life == null ? f.Follow : f.Life.Follow) is not int leader || leader < 0 || leader >= walkers.Length || walkers[leader] != w || (f.Life == null ? !f.Tag : f.Life.Phase != "tag") || w.Pos.Distance2D(f.Pos) > 3.5) continue;
            var a = w.React; var b = f.React;
            if (a == null || b == null || a.Delay <= 0 || b.Delay <= 0 || a.From.Distance2D(at) != 0 || b.From.Distance2D(at) != 0) continue;
            var (runner, friend, helper, other) = a.Mode == "flee" ? (a, b, w, f) : (b, a, f, w);
            if (runner.Mode != "flee" || friend.Mode != "freeze") continue;
            friend.FollowFriend = true; friend.T = Math.Min(friend.T, .55);
            runner.Delay = Math.Max(runner.Delay, friend.Delay + .3); friend.Speed = runner.Speed; friend.Then = runner.T;
            helper.Yaw = V8.atan2(other.Pos.X - helper.Pos.X, other.Pos.Z - helper.Pos.Z);
        }
        int remaining = Math.Min(2, 12 - busy);
        foreach (var (w, d) in near)
        {
            if (remaining <= 0) break;
            if (d < range - 2.6 || w.React is not { Mode: "flee", Indirect: false } r) continue;
            foreach (var other in walkers)
            {
                if (other.Down || other.React != null || other.Post || other.Stop) continue;
                var a = w.Pos; var b = other.Pos;
                if (a.Distance2D(b) > 2.6 || b.Distance2D(at) <= range) continue;
                if (solids.Any(s => Math.Max(a.X, b.X) >= s.MinX && Math.Min(a.X, b.X) <= s.MaxX && Math.Max(a.Z, b.Z) >= s.MinZ && Math.Min(a.Z, b.Z) <= s.MaxZ)) continue;
                other.React = new() { Mode = "flee", Indirect = true, From = at, Delay = Math.Max(0, r.Delay) + .35, Speed = r.Speed, T = 3, Then = 3 };
                other.WaitT = null; other.Pose = null;
                if (--remaining == 0) break;
            }
        }
        for (int i = 0; i < carDraws; i++) Random.Next();
    }
    public bool Step(Walker w)
    {
        var r = w.React;
        const double dt = Clock.Dt;
        if (r == null || w.Down) { w.React = null; return false; }
        if (r.Delay > 0) { r.Delay -= dt; return false; }
        var home = r.Home ??= w.Pos;
        r.T -= dt;
        if (r.T <= 0)
        {
            if (r.Mode == "duck" || r.Mode == "freeze" && r.FollowFriend) { r.FollowFriend = false; r.Mode = "flee"; r.T = r.Then; }
            else if (r.Mode != "return" && home.Distance2D(w.Pos) > 1) { r.Mode = "return"; r.T = 14; r.Bend = null; r.Stuck = null; }
            else { w.React = null; return false; }
        }
        if (r.Mode == "flee" || r.Mode == "return")
        {
            bool back = r.Mode == "return";
            var old = w.Pos;
            var (dx, _, dz) = back ? home - old : old - r.From;
            double d = V8.Hypot(dx, dz), speed = r.Speed;
            if (back && d < .6) { w.React = null; return false; }
            if (d < .01) { dx = V8.sin(w.Yaw); dz = V8.cos(w.Yaw); } else { dx /= d; dz /= d; }
            if (back) speed = Math.Min(3, Math.Max(.8, d * 1.5));
            if (r.Bend is double bend && bend != 0)
            {
                double c = V8.cos(bend), s = V8.sin(bend);
                (dx, dz) = (dx * c - dz * s, dx * s + dz * c);
            }
            w.Pos = walk.Resolve(new(old.X + dx * speed * dt, old.Y, old.Z + dz * speed * dt), .35, .3);
            if (w.Pos.Distance2D(old) < speed * dt * .5)
            {
                r.Stuck = (r.Stuck ?? 0) + 1;
                if (r.Stuck >= 6)
                {
                    r.Stuck = 0;
                    r.Bend = (r.Bend ?? 0) != 0 ? -r.Bend : ((int)Math.Floor(w.Pos.X * 7 + w.Pos.Z * 13) & 1) != 0 ? 1.3 : -1.3;
                }
            }
            else r.Stuck = 0;
            w.Yaw = Js.WrapAngle(w.Yaw + Js.WrapAngle(V8.atan2(dx, dz) - w.Yaw) * Math.Min(1, 10 * dt));
            w.Phase += dt * (back ? 7 : 11);
        }
        else if (r.Mode == "film")
        {
            double to = V8.atan2(r.From.X - w.Pos.X, r.From.Z - w.Pos.Z);
            w.Yaw = Js.WrapAngle(w.Yaw + Js.WrapAngle(to - w.Yaw) * Math.Min(1, 6 * dt));
        }
        return true;
    }
}
