// Reads what page.ts wrote down with WorldCopy.cs and compares it with the world it came from. See check.mjs.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using PaidLeave.Core;
using PaidLeave.Sim;

static class Program
{
    static bool Nothing(JsonElement e) => e.ValueKind == JsonValueKind.Null;

    /// Where two texts say something different, or null. Something that is null and something that is not there are the same, and the
    /// order of the fields does not count.
    static string Differ(JsonElement want, JsonElement got, string at)
    {
        if (want.ValueKind != got.ValueKind) return $"{at}: {Short(want)} was wanted, {Short(got)} came";
        switch (want.ValueKind)
        {
            case JsonValueKind.Object:
                foreach (var f in want.EnumerateObject())
                {
                    if (Nothing(f.Value)) continue;
                    if (!got.TryGetProperty(f.Name, out var g)) return $"{at}.{f.Name}: {Short(f.Value)} was wanted, nothing came";
                    if (Differ(f.Value, g, $"{at}.{f.Name}") is { } d) return d;
                }
                foreach (var f in got.EnumerateObject())
                    if (!Nothing(f.Value) && (!want.TryGetProperty(f.Name, out var w) || Nothing(w))) return $"{at}.{f.Name}: nothing was wanted, {Short(f.Value)} came";
                return null;
            case JsonValueKind.Array:
                if (want.GetArrayLength() != got.GetArrayLength()) return $"{at}: {want.GetArrayLength()} were wanted, {got.GetArrayLength()} came";
                for (var i = 0; i < want.GetArrayLength(); i++) if (Differ(want[i], got[i], $"{at}[{i}]") is { } d) return d;
                return null;
            case JsonValueKind.Number: return want.GetDouble() == got.GetDouble() ? null : $"{at}: {want} was wanted, {got} came";
            case JsonValueKind.String: return want.GetString() == got.GetString() ? null : $"{at}: {Short(want)} was wanted, {Short(got)} came";
            default: return null;
        }
    }
    static string Short(JsonElement e) { var s = e.GetRawText(); return s.Length < 160 ? s : s[..160] + "…"; }

    static string Differ(JsonElement want, object got, string at)
    {
        using var doc = JsonDocument.Parse(Json.Write(got));
        return Differ(want, doc.RootElement, at);
    }

    /// All its fields but these, as a table to write.
    static Table<object> But(object x, params string[] not)
    {
        var t = new Table<object>();
        foreach (var (name, v) in Json.FieldsOf(x)) if (!not.Contains(name) && v != null) t[name] = v;
        return t;
    }

    static string Same(WorldCopy copy, JsonElement e, List<SimEvent> news)
    {
        var w = copy.Now;
        if (e.TryGetProperty("place", out var place))
        {
            if (Differ(place.GetProperty("level"), w.level, "level") is { } l) return l;
            if (!Nothing(place.GetProperty("site")) && Differ(place.GetProperty("site"), w.site, "site") is { } s) return s;
            if (Differ(place.GetProperty("incident"), w.incident, "incident") is { } i) return i;
        }
        if (Differ(e.GetProperty("world"), But(w, "level", "site", "incident", "rng", "rngFx", "officer", "frames"), "world") is { } d) return d;
        if (Differ(e.GetProperty("frames"), w.frames, "frames") is { } f) return f;
        if (w.officer != w.officers[0]) return "the officer is not the first of them";
        if (w.rng.State() != e.GetProperty("rng")[0].GetDouble() || w.rngFx.State() != e.GetProperty("rng")[1].GetDouble()) return "the dice";
        var n = e.GetProperty("news").GetInt32();
        if (news.Count != n || !news.SequenceEqual(w.events.Skip(w.events.Count - n))) return $"{news.Count} events are new, not {n}";
        if (!e.TryGetProperty("shift", out var shift)) return copy.Shift == null ? null : "there is no shift";
        if (Differ(shift, But(copy.Shift, "level", "rng", "patrol", "call"), "shift") is { } h) return h;
        if (copy.Shift.rng.State() != e.GetProperty("dealt").GetDouble()) return "the shift's dice";
        return ShiftRules.ShiftWorld(copy.Shift) == w && copy.Shift.call != null == e.GetProperty("onCall").GetBoolean() ? null : "the shift is in another world";
    }

    /// Everybody and everything with a name, to see that they stay the same objects.
    static Dictionary<string, object> Who(World w)
    {
        var all = new Dictionary<string, object> { ["driver"] = w.driver, ["floor"] = w.floor, ["people"] = w.civilians, ["cars"] = w.cars };
        for (var i = 0; i < w.officers.Count; i++) all["officer " + i] = w.officers[i];
        for (var i = 0; i < w.extras.Count; i++) all["extra " + i] = w.extras[i];
        for (var i = 0; i < w.walkers.Count; i++) all["walker " + i] = w.walkers[i];
        foreach (var c in w.civilians) all["civilian " + c.id] = c;
        foreach (var c in w.cars) all["car " + c.id] = c;
        return all;
    }

    static int Main(string[] args)
    {
        var content = "content";
        while (!Directory.Exists(content + "/levels")) content = "../" + content;
        Content.Read = path => File.ReadAllText($"{content}/{path}");
        Catalog catalog = null;
        var bad = 0;
        foreach (var call in args[1..])
        {
            var copy = new WorldCopy();
            if (call != "traffic-stop")
            {
                List<object> All(string dir) => new List<object>(Directory.GetFiles($"{content}/{dir}", "*.json").OrderBy(f => f, StringComparer.Ordinal).Select(f => Content.Raw($"{dir}/{Path.GetFileName(f)}")));
                // Only the levels: reading the calls stops at one without `extras` (IncidentRoles in Shared.Schemas.cs), so those come over whole.
                copy.content = catalog ??= SharedCatalog.BuildCatalog(All("levels"), new List<object>());
            }
            var (took, thrown, sizes, starts) = (new List<double>(), new List<double>(), new List<double>(), new List<double>());
            var (n, pictures, fault) = (0, 0, 0);
            World of = null;
            Dictionary<string, object> who = null;
            var wrongs = new HashSet<string>();
            foreach (var line in File.ReadLines($"{args[0]}/{call}.json"))
            {
                pictures++;
                using var doc = JsonDocument.Parse(line);
                var e = doc.RootElement;
                string wrong = null;
                if (!e.TryGetProperty("copy", out var c))
                {
                    copy.Blend = e.GetProperty("blend").GetDouble();
                    if (copy.Take().Count > 0) wrong = "events in a picture without a tick";
                }
                else
                {
                    n++;
                    var text = c.GetString();
                    var anew = e.GetProperty("anew").GetBoolean();
                    var (bytes, from) = (GC.GetAllocatedBytesForCurrentThread(), Stopwatch.GetTimestamp());
                    if (anew) copy.Start(text); else copy.Tick(text);
                    var ms = (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
                    if (anew) starts.Add(ms);
                    else { took.Add(ms); thrown.Add(GC.GetAllocatedBytesForCurrentThread() - bytes); sizes.Add(text.Length); }
                    wrong = Same(copy, e, copy.Take());
                    if (anew == (copy.Now == of)) wrong ??= "another world, or not another one";
                    var now = Who(copy.Now);
                    if (!anew) foreach (var (k, x) in who) if (now.TryGetValue(k, out var y) && !ReferenceEquals(x, y)) wrong ??= $"{k} became another object";
                    (of, who) = (copy.Now, now);
                }
                if (e.TryGetProperty("between", out var k01) && Math.Abs(copy.Blend - k01.GetDouble()) > 1e-6) wrong ??= $"the blend is {copy.Blend}, not {k01}";
                if (wrong == null) continue;
                fault++;
                // Every kind of fault once.
                if (wrongs.Add(wrong.Split(':')[0]) && wrongs.Count <= 8) Console.WriteLine($"{call}, picture {pictures}, tick {copy.Now?.tick}: {wrong}");
            }
            bad += fault;
            double Mid(List<double> l) { l.Sort(); return l.Count == 0 ? 0 : l[l.Count / 2]; }
            double Mean(List<double> l) => l.Count == 0 ? 0 : l.Average();
            Console.WriteLine($"{call}: {(fault == 0 ? "the same" : fault + " DIFFERENT")}, {n} ticks in {pictures} pictures, a text of {Mean(sizes) / 1000:0.0} KB, {Mid(took):0.000} ms in C# (one in a hundred {took[took.Count * 99 / 100]:0.000}), {Mean(thrown) / 1000:0.0} KB thrown away; {starts.Count} starts, {string.Join(" ", starts.Select(x => x.ToString("0")))} ms");
        }
        return bad > 0 ? 1 : 0;
    }
}
