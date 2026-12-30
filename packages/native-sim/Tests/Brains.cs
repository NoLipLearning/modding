using System.Text.Json;
using System.Diagnostics;
using NativeSim;
using static Spatial;

static class Brains
{
    static void Targets(JsonElement row, Vec3 officer, string path)
    {
        var group = new Suspects(Read<Suspect[]>(row, "people"));
        double yaw = Read<double>(row, "yaw");
        Require(row.GetProperty("target"), group.Select(officer, yaw), path + ".target");
        Require(row.GetProperty("nearest"), group.Select(officer, yaw, true), path + ".nearest");
    }
    static void People(JsonElement root)
    {
        var defs = Read<Definition[]>(root, "definitions");
        var hooks = Read<string[]>(root, "hooks");
        foreach (var c in root.GetProperty("cases").EnumerateArray())
        {
            uint seed = Read<uint>(c, "seed");
            string id = Read<string>(c, "id"), intent = Read<string>(c, "intent");
            var persona = Personality.Roll(seed, intent, "clean", defs, hooks);
            void Test(string key, object? value) => Require(c.GetProperty(key), value, $"seed {seed}.{key}");
            Test("personality", persona);
            var b = new Brain(seed, id, Read<string>(c, "temper"), persona.Id);
            Test("traits", b.Traits); Test("rng", b.State);
            Test("civilian", new Brain(seed, id, behavior: Read<string>(c, "behavior")).Traits);
            Targets(c, default, $"seed {seed}");
            var t = Temperament.Roll(seed, 0, intent);
            var mood = new Dictionary<string, double> { { "fear", 40 }, { "anger", 15 }, { "panic", 12 } };
            t.Offset(mood);
            string? why = t.Update(10, 0, seed % 91, seed % 73, false, seed % 2 == 0, 10);
            Test("start", t.Start); Test("state", t.State); Test("mood", mood); Test("kind", t.Kind); Test("why", why);
        }
        foreach (var row in root.GetProperty("helpers").EnumerateArray())
        {
            var people = row.GetProperty("civilians").EnumerateArray().Select(c => new Civilian(Read<string>(c, "id"), "calm", Read<Vec3>(c, "pos")) { State = Read<string>(c, "state"), T = 3 }).ToArray();
            var pair = Civilian.ChooseHelper(people, false, null, true, (_, _) => true);
            Require(row.GetProperty("helper"), pair?.Helper.Id, "helper");
            Require(row.GetProperty("patient"), pair?.Patient.Id, "patient");
        }
        var orders = root.GetProperty("orders");
        var nav = new Navigation(Read<Bounds>(orders[0], "bounds"), Read<Bounds[]>(orders[0], "solids"));
        int orderCount = 0;
        foreach (var sample in orders.EnumerateArray())
        {
            var c = new Civilian("clerk", Read<string>(sample, "behavior"), Read<Vec3>(sample, "pos"));
            string order = Read<string>(sample, "order");
            foreach (var row in sample.GetProperty("rows").EnumerateArray())
            {
                c.Order(order, Read<Vec3>(sample, "officer"), Read<Vec3>(sample, "exit"), nav);
                Require(row, new { c.State, c.PhoneOut, c.Goal, c.Path }, $"{c.Behavior} {order} {c.Told[order]}");
                orderCount++;
            }
        }
        var memory = new Brain(7, "tester");
        for (int i = 0; i < 20; i++) memory.Notice("test", i, "officer");
        Require(root.GetProperty("events"), memory.Events, "memory");
        int live = 0, multi = 0;
        foreach (var f in root.GetProperty("live").EnumerateArray())
        {
            Targets(f, Read<Vec3>(f, "officer"), $"{f.GetProperty("call")} {f.GetProperty("seed")} tick {f.GetProperty("tick")}");
            live++; if (f.GetProperty("people").GetArrayLength() > 1) multi++;
        }
        Console.WriteLine($"1000 personality/temper/target cases, 100 helper cases, {orderCount} orders, {live} targeting ticks ({multi} multi)");
    }
    public static void Check(string file, bool bench)
    {
        using var doc = JsonDocument.Parse(File.ReadAllBytes(file)); var root = doc.RootElement;
        var ground = new Walk(Read<Bounds>(root, "bounds"), Read<Bounds[]>(root, "solids"));
        var places = Read<Place[]>(root, "dest");
        Places? map = null;
        if (!bench)
        {
            map = new Places(new Navigation(Read<Bounds>(root, "bounds"), Read<Bounds[]>(root, "solids")), Read<Bounds[]>(root, "solids"));
            var byWalk = map.Build(Read<Building[]>(root, "buildings"), Read<Prop[]>(root, "props"), Read<Route[]>(root, "routes"));
            foreach (var route in root.GetProperty("options").EnumerateArray())
            {
                string key = Read<string>(route, "id");
                Require(route.GetProperty("list"), byWalk[key].Select(p => new { p.Id, p.Anchor }).ToArray(), key);
            }
            Console.WriteLine($"{byWalk.Count} routes, {byWalk.Values.Sum(a => a.Length)} reachable destination links");
            places = byWalk["main-east"];
        }
        double Run(uint seed, JsonElement frames, double check = 0)
        {
            var people = Enumerable.Range(0, 5).Select(i => new Pedestrian(new Walker { Pos = new(2 + i * 1.5, 0, 1) }, new Life(seed, i), new Brain(seed, $"walker:{i}"), 0, 1.25, places)).ToArray();
            if (seed == 23) for (int i = 0; i < 5; i++) { people[i].W.Pos = places[i].Anchor; people[i].L.Goal = new(places[i].Id, places[i].Needs[0]); }
            var life = new StreetLife(people, ground) { Officers = [default] };
            if (map != null) life.ClearLine = (a, b) => map.Clear(a, b);
            var feed = new BrainFeed(); var events = new List<Stimulus>();

            for (int tick = 0; tick < 600; tick++)
            {
                life.Tick++; life.Time += Clock.Dt;
                if (!bench)
                {
                    if (tick == 30) events.Add(new("shot", life.Time, new Vec3(), "officer"));
                    if (tick == 400) events.Add(new("aid", life.Time));
                    feed.Feed([.. events], new(null, default), [], [], people.Select(p => new Listener(p.B, p.W.Pos)).ToArray(), [new(null, default)], null, true, life.NoticeFight);
                }
                else if (tick == 30) foreach (var p in people) p.B.Notice("shot", life.Time, "officer");
                for (int i = 0; i < 5; i++)
                {
                    var p = people[i]; var w = p.W; var l = p.L; bool active = life.Step(i);
                    if (bench) { if (active) check++; check += w.Yaw + w.Pos.X + w.Pos.Z + l.T; continue; }
                    Require(frames[tick][i], new { active, w.Pos, w.Yaw, w.Phase, rng = l.Random.State, needs = l.Values, state = l.Phase, l.T, l.Think, pose = l.Pose(w.Yaw), l.Act, goal = l.Goal?.Dest, events = p.B.Events.Count }, $"seed {seed} tick {tick} person {i}");
                }
            }
            return check;
        }
        if (!bench)
        {
            People(root);
            foreach (var run in root.GetProperty("runs").EnumerateArray()) Run(Read<uint>(run, "seed"), run.GetProperty("frames"));
            Console.WriteLine("2400 life ticks"); return;
        }
        double[] times = new double[7]; double sum = 0;
        for (int pass = -1; pass < 7; pass++)
        {
            long start = Stopwatch.GetTimestamp(); sum = 0;
            for (uint seed = 1; seed <= 20; seed++) sum = Run(seed, default, sum);
            if (pass >= 0) times[pass] = Stopwatch.GetElapsedTime(start).TotalMilliseconds;
        }
        Array.Sort(times);
        Console.WriteLine($"NET {Environment.Version} check {sum:R} medianMs {times[3]} maxRSSKiB {Process.GetCurrentProcess().PeakWorkingSet64 / 1024}");
    }
}
