namespace NativeSim;

public record Place(int Id, string[] Needs, Vec3 Spot, Vec3 Anchor, Vec3 Look, string[] Acts, double[] Dwell, bool Through = false, Vec3? Wall = null, Vec3? WallLook = null);
public record Goal(int Dest, string Need) { public double Left = 420; }
public sealed class Life
{
    static readonly string[] Needs = ["errand", "rest", "social", "hunger", "home"];
    static readonly double[] Rise = [1d / 260, 1d / 300, 1d / 240, 1d / 420, 1d / 700];
    public readonly Dictionary<string, double> Values = [];
    public readonly Rng Random;
    public double Think, T, ChatCool, GoalCool, WaryCool, GossipCool, PairCool, ReportCool, PairLeft, WaitUntil, WaitAgain;
    public int Visits;
    public string Phase = "walk";
    public int? Last, ChatWith, Mate, Follow;
    public string? Act;
    public bool Weak, Nervous, Leans, Wall;
    public Vec3? Gawk, Look, Home;
    public double? Reported;
    public Goal? Goal;
    public Life(uint seed, int wi)
    {
        var rng = new Rng(seed ^ Brain.Hash($"life{wi}") ^ 0x4c1fe5);
        double Roll(double scale) => Js.Round(rng.Next() * scale * 1000) / 1000;
        foreach (string k in Needs) Values[k] = Roll(.8);
        Think = Roll(1);
        // The reference snapshots the stream before both cooldown draws.
        Random = new(rng.State); ChatCool = Roll(20); GoalCool = Roll(10);
    }
    public string? Pose(double yaw, bool unavailable = false)
    {
        if (unavailable) return null;
        if (Phase == "wary" && Act == "greet" && T > .7) return "greet";
        if (Phase == "chat" && (T + (yaw < 0 ? 1.3 : 0)) % 2.6 < 1.1) return "converse";
        if (Phase == "report") return "holdPhone";
        if (Phase != "idle") return null;
        return Act switch { "browse" => "browse", "smoke" when Leans => T % 5.5 < 1.5 ? "leanDrag" : "leanSmoke", "smoke" when !Wall => T % 5.5 < 1.5 ? "drag" : "smoke", "wait" when T % 6 < 1.4 => "checkTime", "sit" => "seated", "phone" => "holdPhone", _ => null };
    }
    public void Leave() { if (Follow == null) return; Follow = null; PairLeft = 0; PairCool = 60; }
    public void End()
    {
        if (Phase == "chat") { ChatWith = null; ChatCool = 40 + Random.Next() * 30; }
        if (Phase == "wary") { Look = null; Weak = false; }
        if (Phase == "tag") Leave();
        Phase = "walk"; T = 0; Act = null;
    }
    public void Disturbed() { Leans = false; if (Phase is "chat" or "wary" or "report" or "tag") End(); Gawk = null; }
    public void PickGoal(Vec3 pos, Place[] places, HashSet<int> taken)
    {
        string? need = null; double top = .65;
        foreach (string name in Needs) { double v = Values[name] + Random.Next() * .05; if (v >= top) { top = v; need = name; } }
        if (need == null) return;
        var options = places.Where(p => p.Needs.Contains(need) && !taken.Contains(p.Id) && p.Id != Last).ToArray();
        if (options.Length == 0) { Values[need] *= .7; GoalCool = 5; return; }
        var weights = options.Select(p => 1 / (12 + p.Spot.Distance2D(pos))).ToArray();
        double sum = 0; foreach (double w in weights) sum += w;
        double r = Random.Next() * sum;
        int k = 0; while (k < weights.Length - 1 && (r -= weights[k]) > 0) k++;
        Goal = new(options[k].Id, need);
    }
    public bool Notice(Brain b, double now, double distance, Action report)
    {
        double bold = b.Traits["bold"];
        if (ReportCool == 0 && bold < .5)
        {
            var shot = b.Events.LastOrDefault(e => e.Kind == "shot" && now - e.T <= 60 && e.T != Reported);
            if (shot != null)
            {
                Reported = shot.T;
                if (Random.Next() < .45) { Phase = Act = "report"; T = 6 + Random.Next() * 5; ReportCool = 120; report(); return true; }
            }
        }
        if (Gawk != null)
        {
            Look = Gawk; Gawk = null; Phase = "wary"; Act = "gawk"; Weak = true; Nervous = bold < .35; T = 3 + Random.Next() * 3; WaryCool = Math.Max(WaryCool, T + 3); return true;
        }
        if (WaryCool > 0) return false;
        bool first = b.Witness(now), helped = b.Helped(now);
        if (first || !helped && b.Rumor(now))
        {
            bool nervous = bold < .5;
            if (distance > (nervous ? 7 : 10) * (first ? 1 : .6)) return false;
            Phase = "wary"; Act = "stare"; Nervous = nervous; if (!first) Weak = true;
            T = first ? (nervous ? 8 + Random.Next() * 5 : 4 + Random.Next() * 4) : 2 + Random.Next() * (nervous ? 3 : 2);
            WaryCool = T + 25; return true;
        }
        if (helped && distance <= 7) { Phase = "wary"; Act = "greet"; Nervous = false; Weak = true; T = 1.5 + Random.Next() * 1.5; WaryCool = T + 45; return true; }
        return false;
    }
    public void Advance(Brain b, bool reacting)
    {
        double dt = Think = .8 + Random.Next() * .4;
        double Cool(double t) => Math.Max(0, t - dt);
        ChatCool = Cool(ChatCool); GoalCool = Cool(GoalCool); WaryCool = Cool(WaryCool);
        GossipCool = Cool(GossipCool); PairCool = Cool(PairCool); ReportCool = Cool(ReportCool);
        if (reacting) Gawk = null;
        if (Phase == "tag" && (PairLeft -= dt) <= 0) End();
        for (int i = 0; i < Needs.Length; i++)
        {
            string n = Needs[i];
            double m = n == "social" ? .6 + .8 * b.Traits["chatty"] : n == "home" ? .7 + .6 * b.Traits["nervous"] : 1;
            Values[n] = Math.Min(1, Values[n] + Rise[i] * m * dt);
        }
        if ((Phase == "walk" || Phase == "tag") && Goal != null && (Goal.Left -= dt) <= 0) { Values[Goal.Need] *= .6; Goal = null; GoalCool = 10; }
    }
}
public sealed class Pedestrian
{
    public readonly Walker W;
    public readonly Life L;
    public readonly Brain B;
    public readonly int Route;
    public readonly double Speed;
    public readonly Place[] Places;
    public bool OffStreet, HasJob;
    public bool Waiting => (W.WaitT ?? 0) != 0;
    public double Chatty => B.Traits["chatty"];
    public Pedestrian(Walker w, Life life, Brain brain, int route, double speed, Place[] places)
    {
        W = w; L = life; B = brain; Route = route; Speed = speed; Places = places; w.Life = life;
    }
}
public sealed class StreetLife(Pedestrian[] people, Walk ground)
{
    public Vec3[] Officers = [];
    public Func<Walker, bool>? CarInWay;
    public Func<Vec3, Vec3, bool>? ClearLine;
    public Action<int, Vec3>? Report;
    public int Tick;
    public double Time;
    const double Dt = Clock.Dt;
    public void NoticeFight(Vec3 pos)
    {
        foreach (var p in people) if (!p.W.Down && p.W.React == null && !p.W.Post && !p.HasJob && p.W.Pos.Distance2D(pos) <= 14) p.L.Gawk = pos;
    }
    void Tell(Pedestrian p) { if (!p.W.Down && !p.B.Witness(Time) && !p.B.Rumor(Time)) p.B.Notice("rumor", Time, "officer"); }
    void Think(int i, double distance)
    {
        var p = people[i]; var l = p.L; var w = p.W; var rng = l.Random;
        l.Advance(p.B, w.React != null);
        if (l.Phase != "chat" && p.B.Witness(Time) && l.GossipCool == 0)
        {
            bool told = false;
            foreach (var o in people)
            {
                if (o == p || o.W.Down || o.W.Pos.Distance2D(w.Pos) > 3 || o.B.Witness(Time) || o.B.Rumor(Time)) continue;
                if (rng.Next() < .65) { Tell(o); told = true; }
            }
            l.GossipCool = told ? 8 : 1;
        }
        if (l.Phase != "walk" && l.Phase != "tag") return;
        if (w.React == null && !p.Waiting && l.Notice(p.B, Time, distance, () => Report?.Invoke(i, w.Pos))) { l.Leave(); return; }
        if (l.Phase != "walk") return;
        if (l.Goal == null && l.GoalCool <= 0) l.PickGoal(w.Pos, p.Places, people.Where(o => o != p && o.L.Goal != null && o.L.Phase != "walk").Select(o => o.L.Goal!.Dest).ToHashSet());
        if (l.ChatCool > 0 || p.Waiting || w.React != null) return;
        for (int j = 0; j < people.Length; j++)
        {
            var o = people[j]; var ol = o.L;
            if (j == i || o.W.Down || o.W.React != null || o.Waiting || o.W.Stop || ol.Phase != "walk" || ol.ChatCool > 0 || l.Mate != null || ol.Mate != null || o.W.Pos.Distance2D(w.Pos) > 2.6) continue;
            double chance = Math.Min(.8, .25 + .35 * ((p.Chatty + o.Chatty) / 2) + .3 * Math.Max(l.Values["social"], ol.Values["social"]));
            if (rng.Next() >= chance) { l.ChatCool = ol.ChatCool = 5; continue; }
            double duration = 4 + rng.Next() * 5;
            foreach (var x in new[] { l, ol }) { x.Phase = x.Act = "chat"; x.T = duration; x.ChatWith = x == l ? j : i; x.Values["social"] *= .2; }
            if (p.B.Witness(Time)) Tell(o);
            if (o.B.Witness(Time)) Tell(p);
            return;
        }
    }
    void Friends(int i, int j)
    {
        var p = people[i]; var o = people[j]; var l = p.L; var ol = o.L;
        if (o.Route != p.Route || o.W.Down || o.W.React != null || o.Waiting || p.Waiting) return;
        if (l.PairCool != 0 || ol.PairCool != 0 || l.Goal != null || ol.Goal != null || l.Mate != null || ol.Mate != null || l.Follow != null || ol.Follow != null) return;
        bool yes = l.Random.Next() < .25 + .4 * ((p.Chatty + o.Chatty) / 2);
        double left = 60 + l.Random.Next() * 90;
        if (!yes) return;
        var lead = people[Math.Min(i, j)].L; var tag = people[Math.Max(i, j)].L;
        lead.Mate = Math.Max(i, j); lead.Phase = "walk"; tag.Phase = "tag"; tag.Follow = Math.Min(i, j);
        tag.PairLeft = left; tag.T = 0; ol.ChatCool = Math.Max(ol.ChatCool, 40);
        lead.Act = tag.Act = null; lead.ChatWith = tag.ChatWith = null;
    }
    void Sidestep(int i, int? skip)
    {
        if ((Tick + i) % 3 != 0 || people.Length > 80) return;
        var w = people[i].W;
        double fx = V8.sin(w.Yaw), fz = V8.cos(w.Yaw), push = 0;
        void Consider(Vec3 pos, double away)
        {
            var (dx, _, dz) = pos - w.Pos;
            double d = V8.Hypot(dx, dz);
            if (d >= 1.2 || dx * fx + dz * fz < -.2) return;
            push += (dx * fz + dz * (-fx) > .02 ? -1 : 1) * away * (1 - d / 1.2 * .5);
        }
        for (int j = 0; j < people.Length; j++) if (j != i && j != skip && !people[j].W.Down && !people[j].OffStreet) Consider(people[j].W.Pos, .1);
        foreach (var pos in Officers) Consider(pos, .14);
        if (push != 0) w.Pos = ground.Resolve(w.Pos + new Vec3(fz, 0, -fx) * Js.Clamp(push, -.16, .16), .3, .3);
    }
    public bool Step(int i)
    {
        var p = people[i]; var w = p.W; var l = p.L;
        Vec3? officer = null; double nearest = double.PositiveInfinity;
        foreach (var pos in Officers) { double d = pos.Distance2D(w.Pos); if (d < nearest) { nearest = d; officer = pos; } }
        if ((l.Think -= Dt) <= 0) Think(i, nearest);
        void Face(Vec3 to, double rate)
        {
            double angle = V8.atan2(to.X - w.Pos.X, to.Z - w.Pos.Z);
            w.Yaw = Js.WrapAngle(w.Yaw + Js.WrapAngle(angle - w.Yaw) * Math.Min(1, rate * Dt));
        }
        double Move(Vec3 to, double speed, bool through = false)
        {
            double d = to.Distance2D(w.Pos); if (d < 1e-6) return 0;
            double k = Math.Min(1, speed * Dt / d);
            w.Pos = new(w.Pos.X + (to.X - w.Pos.X) * k, w.Pos.Y, w.Pos.Z + (to.Z - w.Pos.Z) * k);
            if (!through) w.Pos = ground.Resolve(w.Pos, .3, .3);
            Face(to, 8); w.Phase += Dt * 6; return to.Distance2D(w.Pos);
        }
        bool Abandon() { l.Goal = null; l.Act = null; l.Phase = "walk"; return false; }
        var place = l.Goal == null ? null : p.Places.FirstOrDefault(x => x.Id == l.Goal.Dest);
        switch (l.Phase)
        {
            case "chat":
                {
                    if (l.ChatWith is not int j || j >= people.Length || people[j].W.Down || people[j].W.React != null || people[j].L.ChatWith != i || people[j].L.Phase != "chat") { l.End(); return false; }
                    l.T -= Dt; Face(people[j].W.Pos, 8);
                    if (l.T <= 0) { l.End(); Friends(i, j); return l.Phase == "tag"; }
                    return true;
                }
            case "wary":
                {
                    var target = l.Look ?? officer; l.T -= Dt;
                    if (target == null || l.T <= 0 || l.Look == null && nearest > 16) { l.End(); return false; }
                    Face(target.Value, 7);
                    double d = w.Pos.Distance2D(target.Value);
                    if (l.Nervous && d < 7 * .7 * (l.Weak ? .6 : 1))
                    {
                        var delta = w.Pos - target.Value; double len = d == 0 ? 1 : d;
                        w.Pos = ground.Resolve(new(w.Pos.X + delta.X / len * 1.4 * Dt, w.Pos.Y, w.Pos.Z + delta.Z / len * 1.4 * Dt), .3, .3);
                        w.Phase += Dt * 5;
                    }
                    return true;
                }
            case "report":
                if ((l.T -= Dt) <= 0) { l.End(); return false; }
                if (officer != null && nearest < 25) Face(officer.Value, 3);
                return true;
            case "tag":
                {
                    if (l.Follow is not int j || j >= people.Length) { l.End(); return false; }
                    var leader = people[j]; var lead = leader.W;
                    if (lead.Down || lead.React != null || leader.Route != p.Route || leader.L.Mate != i || lead.Pos.Distance2D(w.Pos) > 14) { l.End(); return false; }
                    double fx = V8.sin(lead.Yaw), fz = V8.cos(lead.Yaw);
                    Vec3 to = new(lead.Pos.X + fz * .9 - fx * .7, 0, lead.Pos.Z - fx * .9 - fz * .7);
                    double d = to.Distance2D(w.Pos);
                    if (d > .3)
                    {
                        l.T = 0; l.Act = null;
                        double speed = Math.Min(leader.Speed * 2.1, leader.Speed * (.9 + d * .5));
                        Move(to, speed == 0 ? 1.2 : speed); Sidestep(i, j); return true;
                    }
                    if (leader.L.Phase == "walk" && !leader.Waiting)
                    {
                        w.Yaw = Js.WrapAngle(w.Yaw + Js.WrapAngle(lead.Yaw - w.Yaw) * Math.Min(1, 6 * Dt));
                        w.Pos = new(w.Pos.X + (to.X - w.Pos.X) * (4 * Dt), w.Pos.Y, w.Pos.Z + (to.Z - w.Pos.Z) * (4 * Dt));
                        w.Phase += Dt * 7; l.T = 0; l.Act = null; return true;
                    }
                    l.T += Dt; Face(lead.Pos, 6); if (l.T > 1.5) l.Act = "chat"; return true;
                }
            case "spur":
                {
                    if (place == null) return Abandon();
                    double left = Move(place.Spot, p.Speed * .8, place.Through);
                    if (CarInWay?.Invoke(w) == true) return Abandon();
                    if (left < .25)
                    {
                        l.Phase = "idle"; l.Act = l.Random.Pick(place.Acts); l.T = l.Random.Range(place.Dwell[0], place.Dwell[1]);
                        l.Leans = false; l.Wall = l.Act == "smoke" && place.Wall.HasValue && l.Home.HasValue && ClearLine?.Invoke(place.Wall.Value, l.Home.Value) == true;
                    }
                    return true;
                }
            case "idle":
                {
                    if (place == null) return Abandon();
                    bool lean = l.Act == "smoke" && l.Wall && place.Wall != null;
                    var spot = lean ? place.Wall!.Value : place.Spot;
                    double off = spot.Distance2D(w.Pos);
                    if (off > (lean ? 3 : 1.2)) { l.Phase = "spur"; return true; }
                    l.T -= Dt;
                    if (lean && off > .06 && l.T > 0) { l.Leans = false; Move(spot, p.Speed * .6); return true; }
                    var look = lean ? place.WallLook ?? place.Look : place.Look; Face(look, 5);
                    if (lean && Math.Abs(Js.WrapAngle(V8.atan2(look.X - w.Pos.X, look.Z - w.Pos.Z) - w.Yaw)) < .3) l.Leans = true;
                    if (l.T <= 0)
                    {
                        l.Values[l.Goal!.Need] = .05; l.Visits++; l.Last = l.Goal.Dest; l.Goal = null; l.Act = null; l.Wall = l.Leans = false; l.Phase = "back"; l.GoalCool = 10 + l.Visits % 3 * 6;
                    }
                    return true;
                }
            case "back":
                if (l.Home == null || Move(l.Home.Value, p.Speed * .8, true) < .3 || CarInWay?.Invoke(w) == true) { l.Phase = "walk"; l.Home = null; return false; }
                return true;
            default:
                if (l.Mate is int mate)
                {
                    var friend = people.ElementAtOrDefault(mate);
                    if (friend == null || friend.W.Down || friend.L.Follow != i || friend.L.Phase != "tag") { l.Mate = null; l.WaitUntil = l.WaitAgain = 0; }
                    else if (friend.W.React == null && w.React == null && !p.Waiting && friend.Route == p.Route)
                    {
                        double gap = friend.W.Pos.Distance2D(w.Pos);
                        if (gap > 3 && gap < 14 && Time >= l.WaitAgain) { l.WaitUntil = Time + 1.15; l.WaitAgain = Time + 9; }
                        if (gap > 1.7 && gap < 14 && Time < l.WaitUntil) { Face(friend.W.Pos, 6); return true; }
                        l.WaitUntil = 0;
                    }
                }
                if (l.Goal == null || p.Waiting) { if (!p.Waiting) Sidestep(i, l.Mate); return false; }
                if (place == null) { l.Goal = null; return false; }
                if (place.Anchor.Distance2D(w.Pos) <= .8)
                {
                    if (people.Any(o => o.L.Goal?.Dest == l.Goal.Dest && o.L.Phase != "walk")) { l.Goal = null; l.GoalCool = 10; return false; }
                    l.Home = place.Anchor; l.Phase = "spur"; return true;
                }
                Sidestep(i, l.Mate); return false;
        }
    }
}
