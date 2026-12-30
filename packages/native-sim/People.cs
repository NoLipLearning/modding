namespace NativeSim;
public record Weight(double? Base, Dictionary<string, double>? Intent, Dictionary<string, double>? Record);
public record Definition(string Id, Weight Weight, Dictionary<string, double>? Mood);
public record Personality(string Id, uint Rng, string? Hook)
{
    public static Personality Roll(uint seed, string intent, string record, Definition[] definitions, string[] hooks, string? pinned = null, bool classic = false)
    {
        var rng = new Rng(seed ^ 0x7e4501a1);
        var pool = classic ? definitions.Where(p => p.Id is not ("over" or "bored" or "theater")).ToArray() : definitions;
        var weights = pool.Select(p => (p.Weight.Base ?? 1) * (p.Weight.Intent?.GetValueOrDefault(intent, 1) ?? 1) * (p.Weight.Record?.GetValueOrDefault(record, 1) ?? 1)).ToArray();
        double total = 0; foreach (double w in weights) total += w;
        double x = rng.Next() * total; var pick = pool[^1];
        for (int i = 0; i < pool.Length; i++) if ((x -= weights[i]) < 0) { pick = pool[i]; break; }
        pick = definitions.FirstOrDefault(p => p.Id == pinned) ?? pick;
        // Snapshot before optional hook draws, matching driver/personality.ts.
        return new(pick.Id, rng.State, rng.Next() < .7 && hooks.Length > 0 ? rng.Pick(hooks) : null);
    }
    public static void ApplyMood(Dictionary<string, double> mood, Definition def)
    {
        foreach (string k in new[] { "fear", "anger", "panic", "deception" }) mood[k] = Js.Clamp(mood[k] + (def.Mood?.GetValueOrDefault(k) ?? 0), 0, 100);
    }
}
public sealed class Temperament(string start, uint rng)
{
    public string Kind = start;
    public readonly string Start = start;
    public readonly uint State = rng;
    public double FlipAt = -99;
    public bool Seen;
    public double Listen => Kind switch { "calm" => 1.1, "nervous" => .95, "drunk" => .7, _ => .75 };
    public static Temperament Roll(uint seed, uint key, string intent, string? pinned = null, string? slump = null, string? story = null, bool bar = false)
    {
        var r = new Rng(seed ^ 0x51a7c3d9 ^ unchecked((key + 1) * 0x9e3779b1));
        if (!string.IsNullOrEmpty(pinned)) return new(pinned, r.State);
        if (!string.IsNullOrEmpty(slump)) return new(slump == "drunk" ? "drunk" : "nervous", r.State);
        double[] w = intent switch { "comply" => [.45, .35, .08, .12], "flee" => [.05, .65, .15, .15], _ => [.05, .15, .2, .6] };
        if (!string.IsNullOrEmpty(story)) w[2] = story == "yes" ? 1e6 : 0; else if (bar) w[2] *= 4;
        double x = r.Next() * (w[0] + w[1] + w[2] + w[3]); string[] names = ["calm", "nervous", "drunk", "hostile"];
        for (int i = 0; i < 4; i++) if ((x -= w[i]) < 0) return new(names[i], r.State);
        return new("calm", r.State);
    }
    public void Offset(Dictionary<string, double> m)
    {
        var (f, a, p) = Kind switch { "calm" => (0, -3, -3), "nervous" => (10, 0, 18), "drunk" => (-8, 4, 0), _ => (0, 32, 0) };
        m["fear"] = Js.Clamp(m["fear"] + f, 0, 100); m["anger"] = Js.Clamp(m["anger"] + a, 0, 100); m["panic"] = Js.Clamp(m["panic"] + p, 0, 100);
    }
    public string? Update(double time, double distance, double anger, double panic, bool unavailable, bool aimed, double sinceOrder)
    {
        if (distance < 9) Seen = true;
        if (time - FlipAt < 5 || unavailable) return null;
        var next = Kind switch
        {
            "hostile" when anger < 32 && panic < 50 => Start == "drunk" ? "drunk" : "calm",
            "nervous" when anger > 60 && anger > panic => "hostile",
            "nervous" when panic < 16 && anger < 40 => "calm",
            "calm" when anger > 62 => "hostile",
            "calm" when panic > 42 => "nervous",
            "drunk" when anger > 68 => "hostile",
            _ => null
        };
        if (next == null) return null;
        Kind = next; FlipAt = time;
        return next is "calm" or "drunk" ? (sinceOrder < 12 ? "talk" : "time") : next == "nervous" && aimed ? "gun" : "rough";
    }
}
public record Suspect(Vec3 Pos, string State, bool Escaped = false, bool Hidden = false, bool Aided = false, bool BledOut = false)
{
    public bool Unresolved => State != "cuffed" && State != "down" && !Escaped && !Aided && !BledOut;
}
public record PersonEvent(string Type, string? Who = null, int? Si = null);
public sealed class Suspects(Suspect[] people)
{
    public int Current { get; private set; }
    public Suspect Driver => people[Current];
    public Suspect Main => people[0];
    public Suspect? At(int i) => people.ElementAtOrDefault(i);
    public readonly List<PersonEvent> Events = [];
    static readonly HashSet<string> About = ["exit", "shooter", "reach", "reveal", "beatSkipped", "tased", "getUp", "dropItem", "drop", "kneel", "fall", "down", "settled", "bledOut", "flee", "hide", "escaped", "takedown", "cuffed", "secured", "search", "aid", "stab"];
    public T As<T>(int i, Func<T> action)
    {
        if (i <= 0 || i >= people.Length || Current != 0) return action();
        int start = Events.Count; Current = i;
        try { return action(); }
        finally
        {
            Current = 0;
            for (int k = start; k < Events.Count; k++)
            {
                var e = Events[k]; if (e.Si == null && (About.Contains(e.Type) || e.Type == "speak" && e.Who == "driver")) Events[k] = e with { Si = i };
            }
        }
    }
    public int Select(Vec3 officer, double yaw, bool nearest = false)
    {
        if (people.Length <= 1) return 0;
        double fx = -V8.sin(yaw), fz = -V8.cos(yaw), best = double.PositiveInfinity;
        int target = 0;
        for (int i = 0; i < people.Length; i++)
        {
            var p = people[i]; var delta = p.Pos - officer;
            double d = V8.Hypot(delta.X, delta.Z), score = d;
            if (!nearest)
            {
                if (p.Escaped || p.Hidden || d > 25) continue;
                double cos = d > .01 ? (delta.X * fx + delta.Z * fz) / d : 1;
                score = V8.acos(Js.Clamp(cos, -1, 1)) + d * .02 + (p.Unresolved ? 0 : .6);
            }
            if (score < best) { best = score; target = i; }
        }
        return target;
    }
}
public sealed class Civilian(string id, string behavior, Vec3 pos)
{
    public readonly string Id = id;
    public string Behavior = behavior;
    public Vec3 Pos = pos;
    public string State = "idle";
    public double T, Yaw, Hp = 100, Stagger;
    public bool PhoneOut, Scared, Fighter, React;
    public double? Left;
    public string? Goal;
    public List<Vec3> Path = [];
    public Dictionary<string, int> Told = [];
    public bool Active => State != "gone" && State != "down";
    public static string Roll(Rng rng, Dictionary<string, double> odds, string fallback, bool asHappened)
    {
        if (asHappened) return fallback;
        double r = rng.Next();
        foreach (string b in new[] { "calm", "panic", "freeze", "film", "refuse" }) { double p = odds.GetValueOrDefault(b); if (r < p) return b; r -= p; }
        return fallback;
    }
    void Set(string state) { if (State != state) { State = state; T = 0; } }
    bool Go(Navigation nav, Vec3 to, string goal)
    {
        var path = nav.FindPath(Pos, to); if (path == null) return false;
        Path = path; Goal = goal; Set("walk"); PhoneOut = false; return true;
    }
    public bool Order(string order, Vec3 officer, Vec3 exit, Navigation nav)
    {
        if (!Active) return false;
        int count = Told[order] = Told.GetValueOrDefault(order) + 1;
        bool ok = count >= (Behavior == "refuse" ? 3 : Behavior == "film" ? 2 : 1) || Scared && Behavior != "refuse";
        var delta = Pos - officer; double len = Pos.Distance2D(officer); if (len == 0) len = 1;
        Vec3 Offset(Vec3 p, double r) => new(p.X + delta.X / len * r, 0, p.Z + delta.Z / len * r);
        switch (order)
        {
            case "leave": return ok && !(Left != null && State == "walk") && Go(nav, exit, "leave");
            case "comeHere": return ok && Go(nav, Offset(officer, 1.2), "come");
            case "getBack": return (ok || Behavior != "refuse") && Go(nav, Offset(Pos, 2.5), "back");
            case "hands":
            case "stop":
            case "ground":
            case "knees":
                Path.Clear(); Goal = null; PhoneOut = false; Set(order is "hands" or "stop" ? "handsUp" : "kneel"); return true;
            default: return false;
        }
    }
    public void Scare(Navigation nav, Vec3 exit)
    {
        Scared = true; if (State == "walk" && Goal == "leave") return;
        if (Behavior == "panic" && Go(nav, exit, "flee")) return;
        if (Behavior != "film") Set(Behavior == "refuse" ? "handsUp" : "cower");
    }
    public void Settle() { Scared = false; if (Behavior is "panic" or "freeze") Behavior = "calm"; if (State == "cower") Set("idle"); }
    public void Film() { if (State is "idle" or "argue" or "cower") { Set("film"); PhoneOut = true; } }
    public void Step(Vec3 officer, bool alive, bool unavailable, bool blind, double? stagedYaw, double? talkYaw, double? specialYaw, Func<Civilian, double> advance)
    {
        T += Clock.Dt; if (State == "gone" || Fighter || unavailable) return;
        double angle = V8.atan2(officer.X - Pos.X, officer.Z - Pos.Z), target = Yaw;
        bool near = alive && Pos.Distance2D(officer) < 9;
        if (specialYaw != null) target = specialYaw.Value;
        else if (!blind) switch (State)
            {
                case "idle":
                    target = talkYaw ?? stagedYaw ?? (near ? angle : Yaw);
                    if (near && !Scared && stagedYaw == null) { if (Behavior == "film") Film(); else if (Behavior == "refuse") Set("argue"); }
                    break;
                case "argue": target = talkYaw ?? angle; break;
                case "film": case "handsUp": case "kneel": case "cower": target = angle; break;
                case "walk": target = advance(this); break;
            }
        Stagger = Math.Max(0, Stagger - Clock.Dt);
        Yaw = Js.WrapAngle(Yaw + Js.WrapAngle(target - Yaw) * (1 - V8.exp(-6 * Clock.Dt)));
    }
    public static (Civilian Helper, Civilian Patient)? ChooseHelper(Civilian[] people, bool horde, string? ems, bool safe, Func<Civilian, Civilian, bool> visible)
    {
        if (horde || !safe) return null;
        double best = 1.65; (Civilian, Civilian)? pair = null;
        foreach (var p in people)
        {
            if (p.State != "down" || p.Hp <= 0 || p.T < 2 || p.Fighter || p.Id == ems) continue;
            foreach (var h in people)
            {
                if (h.State is not ("idle" or "cower") || h.Fighter || h.Hp <= 0 || h.Stagger > 0 || h.PhoneOut || h.React || h.Told.Count != 0) continue;
                double d = p.Pos.Distance2D(h.Pos);
                if (d < .55 || d > best || !visible(h, p)) continue;
                best = d; pair = (h, p);
            }
        }
        return pair;
    }
}
