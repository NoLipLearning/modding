namespace NativeSim;

public record MemoryEvent(string Kind, double T, string? Who);
public sealed class Brain
{
    public readonly Dictionary<string, double> Traits = [];
    public readonly uint State;
    public readonly List<MemoryEvent> Events = [];
    public static uint Hash(string id)
    {
        uint h = 0x811c9dc5;
        foreach (char c in id) h = unchecked((h ^ c) * 0x01000193);
        return h;
    }
    public Brain(uint seed, string id, string? temper = null, string? persona = null, string? behavior = null)
    {
        var r = new Rng(seed ^ Hash(id) ^ 0x6b7a1e3d);
        var hints = new Dictionary<string, double>();
        void Set(string key, double value) => hints[key] = value;
        switch (temper)
        {
            case "calm": Set("nervous", .2); Set("rude", .25); Set("bold", .45); break;
            case "nervous": Set("nervous", .85); Set("bold", .2); break;
            case "drunk": Set("chatty", .8); Set("rude", .6); Set("dumb", .7); Set("bold", .6); break;
            case "hostile": Set("rude", .85); Set("bold", .85); Set("nervous", .2); break;
        }
        switch (persona)
        {
            case "nervous": Set("nervous", .85); Set("bold", .2); break;
            case "chief": Set("bold", .8); Set("rude", .7); break;
            case "traveler": Set("chatty", .7); Set("dumb", .55); break;
            case "stoner": Set("dumb", .7); Set("weird", .7); Set("nervous", .2); break;
            case "streamer": Set("chatty", .85); Set("weird", .6); Set("bold", .6); break;
            case "hurry": Set("rude", .65); Set("chatty", .3); break;
            case "over": Set("chatty", .85); Set("nervous", .6); break;
            case "bored": Set("chatty", .15); Set("rude", .4); break;
            case "theater": Set("weird", .75); Set("chatty", .7); break;
        }
        switch (behavior)
        {
            case "calm": Set("nervous", .25); break;
            case "panic": Set("nervous", .85); Set("bold", .15); break;
            case "freeze": Set("nervous", .75); Set("bold", .2); break;
            case "film": Set("chatty", .6); Set("weird", .55); Set("bold", .55); break;
            case "refuse": Set("rude", .75); Set("bold", .6); break;
            case "backup": Set("bold", .65); Set("chatty", .6); Set("nervous", .3); Set("rude", .3); break;
            case "k9": Set("bold", .7); Set("dumb", .6); Set("chatty", .1); Set("rude", .1); break;
        }
        foreach (string k in new[] { "bold", "rude", "chatty", "nervous", "dumb", "weird" })
        {
            double v = r.Next();
            Traits[k] = Js.Round(1000 * (hints.TryGetValue(k, out double center) ? Js.Clamp(center + (v - .5) * 2 * .15, 0, 1) : v)) / 1000;
        }
        State = r.State;
    }
    public void Notice(string kind, double t, string? who = null)
    {
        Events.Add(new(kind, t, who)); if (Events.Count > 12) Events.RemoveRange(0, Events.Count - 12);
    }
    public bool Remembers(string kind, double duration, double now) => Events.Any(e => e.Kind == kind && now - e.T <= duration);
    public bool Witness(double now) => Events.Any(e => e.Who == "officer" && now - e.T <= 120 && e.Kind is "shot" or "taser" or "punch" or "spray");
    public bool Rumor(double now) => Events.Any(e => e.Who == "officer" && now - e.T <= 75 && e.Kind == "rumor");
    public bool Helped(double now) => Events.Any(e => e.Who == "officer" && now - e.T <= 240 && e.Kind == "aid");
}
public record Listener(Brain? Brain, Vec3 Pos, string? Id = null, bool Gone = false, bool Ai = false);
public record Stimulus(string Type, double T, Vec3? From = null, string? By = null, string? Phase = null, int Oi = 0, string? Source = null, string? Outcome = null);
public sealed class BrainFeed
{
    public int Cursor;
    public void Feed(Stimulus[] events, Listener driver, Listener[] extras, Listener[] civilians, Listener[] walkers, Listener[] officers, Listener? dog, bool patrol, Action<Vec3> noticeFight)
    {
        if (Cursor >= events.Length) return;
        var people = new List<Listener>();
        if (!patrol) people.Add(driver);
        people.AddRange(extras); people.AddRange(civilians.Where(c => !c.Gone)); people.AddRange(walkers);
        people.AddRange(officers.Where(o => o.Ai)); if (dog != null) people.Add(dog);
        int start = Cursor; Cursor = events.Length;
        foreach (var e in events.AsSpan(start))
        {
            var at = officers.FirstOrDefault()?.Pos; string kind = e.Type; string? who = "officer"; double range;
            switch (kind)
            {
                case "shot": range = 45; at = e.From; who = e.By; break;
                case "taser": range = 18; at = e.From; break;
                case "spray": range = 12; at = e.From; break;
                case "cmd": range = 8; kind = "ordered"; break;
                case "punch" when e.Phase == "land" && e.By == "officer": range = 14; at = officers.ElementAtOrDefault(e.Oi)?.Pos; break;
                case "aid": case "revived": case "emsTreat" when e.Outcome != "dead": range = 10; kind = "aid"; break;
                case "punch" when e.Phase == "land":
                case "brawlHit":
                    var id = kind == "brawlHit" ? e.By : e.Source;
                    var source = civilians.FirstOrDefault(c => c.Id == id)?.Pos;
                    if (source == null && kind == "punch" && string.IsNullOrEmpty(id)) source = driver.Pos;
                    if (source.HasValue) noticeFight(source.Value);
                    continue;
                case "tased": driver.Brain?.Notice("tased", e.T, "officer"); continue;
                default: continue;
            }
            if (at.HasValue) foreach (var p in people) if (p.Pos.Distance2D(at.Value) <= range) p.Brain?.Notice(kind, e.T, who);
        }
    }
}
