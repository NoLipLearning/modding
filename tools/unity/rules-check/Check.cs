// The C# half of the comparison with the old game: plays the same calls as old.ts and writes the same lines.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.CompilerServices;
using System.Text;
using PaidLeave.Sim;

public sealed class Job
{
    public string kind, id, time, @out;
    public double seed, ticks;
    public double? dump, deep, officers;
    public bool fast, lines;
}

public static class Check
{
    static string Leaf(object v) => v switch
    {
        null => "null",
        string s => Json.Write(s),
        bool b => b ? "true" : "false",
        _ => Js.Str(Convert.ToDouble(v)),
    };

    static string Dump(object x, params string[] skip)
    {
        var o = new StringBuilder();
        var on = new HashSet<object>(ReferenceEqualityComparer.Instance);
        void Line(string at, string v) => o.Append(at).Append(" = ").Append(v).Append('\n');
        void List(IEnumerable all, string at)
        {
            var l = all.Cast<object>().ToList();
            Line(at + ".#", l.Count.ToString());
            for (var i = 0; i < l.Count; i++) Go(l[i], $"{at}.{i}");
        }
        void Go(object v, string at)
        {
            if (v is Delegate || v is Rng) return;
            if (v == null || v is string || v is ValueType && !(v is ITuple)) { Line(at, Leaf(v)); return; }
            if (!(v is ValueType) && !on.Add(v)) { Line(at, "^"); return; }
            if (v is ITuple t) List(Enumerable.Range(0, t.Length).Select(i => t[i]), at);
            else if (v is ITable || v is ICopy)
            {
                var rows = v is ITable q ? q.Keys().Select(k => (k, q.Read(k))) : Json.FieldsOf(v);
                foreach (var (k, y) in rows.OrderBy(r => r.Item1, StringComparer.Ordinal))
                    if (y != null && !k.EndsWith("Known") && !(at == "" && skip.Contains(k))) Go(y, at == "" ? k : $"{at}.{k}");
            }
            else if (v.GetType().IsGenericType && v.GetType().GetGenericTypeDefinition() == typeof(JsMap<,>))
            {
                var l = ((IEnumerable)v).Cast<ITuple>().ToList();
                Line(at + ".#", l.Count.ToString());
                for (var i = 0; i < l.Count; i++) { Go(l[i][0], $"{at}.{i}.k"); Go(l[i][1], $"{at}.{i}.v"); }
            }
            else if (v is IEnumerable e) List(e, at);
            else if (v.GetType() != typeof(object)) Line(at, "?" + v.GetType());
            on.Remove(v);
        }
        Go(x, "");
        return o.ToString();
    }

    static string Fnv(string s)
    {
        var h = 2166136261u;
        foreach (var c in s) h = (h ^ c) * 16777619u;
        return h.ToString("x");
    }

    static List<object> Folder(string root, string name) =>
        Directory.GetFiles($"{root}/{name}", "*.json").OrderBy(f => f, StringComparer.Ordinal)
            .Select(f => Json.Read(File.ReadAllText(f))).ToList();

    public static int Main(string[] args)
    {
        var root = Environment.GetEnvironmentVariable("CONTENT");
        Content.Read = p => File.ReadAllText($"{root}/{p}");
        var all = Stopwatch.StartNew();
        var catalog = SharedCatalog.BuildCatalog(Folder(root, "levels"), Folder(root, "incidents"));
        Console.WriteLine($"catalog {all.ElapsedMilliseconds} ms");
        foreach (var j in Json.Read<List<Job>>(File.ReadAllText(args[0])))
        {
            var clock = Stopwatch.StartNew();
            if (j.kind == "list") continue;
            if (j.kind == "catalog")
            {
                Directory.CreateDirectory(j.@out);
                foreach (var (k, l) in catalog.levels.Entries()) File.WriteAllText($"{j.@out}/level.{k}", Dump(l));
                foreach (var i in catalog.incidents) File.WriteAllText($"{j.@out}/call.{i.id}", Dump(i));
                continue;
            }
            var lines = new StringBuilder();
            try
            {
                var bots = Enumerable.Range(0, (int)(j.officers ?? 1)).Select(i => Chaos.ChaosBot(j.seed + i * 7919)).ToList();
                Func<World> world;
                Action next;
                Func<bool> done;
                if (j.kind != "shift")
                {
                    var horde = j.kind == "horde";
                    var inc = catalog.incidents.Find(i => i.id == j.id);
                    if (horde) inc = Horde.HordeIncident(inc);
                    var w = WorldRules.CreateWorld(catalog.levels[inc.level], inc, new WorldOpts { seed = j.seed, time = j.time, driverMode = horde ? "comply" : "random", twists = horde ? null : "random", horde = horde ? true : (bool?)null });
                    for (var i = 1; i < bots.Count; i++) WorldRules.AddOfficer(w);
                    world = () => w;
                    next = () => WorldRules.StepAll(w, bots.Select((b, i) => b(w, i)).ToList());
                    done = () => WorldRules.IsFinished(w);
                }
                else
                {
                    var sh = ShiftRules.CreateShift(catalog.levels[j.id], new ShiftOpts
                    {
                        seed = j.seed, time = j.time, incidents = catalog.incidents.FindAll(i => !Js.Truthy(i.tutorial) && !Js.Truthy(i.@case)),
                        names = bots.Select((_, i) => $"Officer {i}").ToList(), length = 600, driverMode = "random", twists = "random",
                    });
                    world = () => ShiftRules.ShiftWorld(sh);
                    next = () => ShiftRules.StepShift(sh, bots.Select((b, i) => b(ShiftRules.ShiftWorld(sh), i)).ToList());
                    done = () => sh.ended;
                }
                // The lines whose recordings are read in ahead (Core/NextLines.cs).
                var ahead = new StringBuilder();
                var nextLines = new PaidLeave.Core.NextLines((text, voice, slot, take) => ahead.Append($"{text}|{voice}|{slot}|{take ?? 1}\n"));
                void Put(int n)
                {
                    var w = world();
                    if (j.dump == n) File.WriteAllText($"{j.@out}.dump", Dump(w, "level", "incident", "opts"));
                    lines.Append($"{n} {WorldRules.StateHash(w)} {Js.Str(w.rng.State())} {w.events.Count} {(n % 30 == 0 || n >= j.deep ? Fnv(Dump(w, "level", "incident", "opts", "frames")) : "-")}{Ahead(w)}\n");
                }
                string Ahead(World w)
                {
                    if (!j.lines) return "";
                    ahead.Clear();
                    nextLines.Update(w);
                    return $" {ahead.ToString().Count(c => c == '\n')} {Fnv(ahead.ToString())}";
                }
                if (j.fast)
                {
                    var each = new List<double>();
                    var had = GC.GetAllocatedBytesForCurrentThread();
                    while (each.Count < j.ticks && !done())
                    {
                        var a = Stopwatch.GetTimestamp();
                        next();
                        each.Add(Stopwatch.GetElapsedTime(a).TotalMilliseconds);
                    }
                    var made = GC.GetAllocatedBytesForCurrentThread() - had;
                    var sorted = each.OrderBy(x => x).ToList();
                    File.WriteAllText(j.@out, $"{{\"ticks\":{each.Count},\"mean\":{each.Average()},\"p99\":{sorted[(int)(each.Count * 0.99)]},\"most\":{sorted[^1]},\"kb\":{made / 1024.0 / each.Count}}}");
                    continue;
                }
                Put(0);
                for (var n = 1; n <= j.ticks && !done(); n++) { next(); Put(n); }
                var last = world();
                var rec = Recorder.ToRecording(last);
                var end = new Table<object> { ["world"] = Without(last), ["review"] = ReviewRules.ComputeReview(rec) };
                if (j.kind == "call" && last.mission.ended) end["plan"] = DirectorPlan.BuildPlan(rec, ReviewRules.ComputeReview(rec), "Intro.");
                File.WriteAllText($"{j.@out}.end", Dump(end));
            }
            catch (Exception e)
            {
                lines.Append($"crash {e}\n");
            }
            File.WriteAllText(j.@out, lines.ToString());
            File.WriteAllText($"{j.@out}.ms", clock.Elapsed.TotalMilliseconds.ToString());
        }
        return 0;
    }

    static Table<object> Without(World w)
    {
        var t = new Table<object>();
        foreach (var (k, v) in Json.FieldsOf(w)) if (v != null) t[k] = k == "level" || k == "incident" || k == "opts" ? 0.0 : v;
        return t;
    }
}
