using Newtonsoft.Json.Linq;
using PaidLeave.Replay;
using Json = PaidLeave.Replay.Json;

class clipFiles : IPart
{
    static List<string> log = new();
    static string[] Done() { var l = log.ToArray(); log.Clear(); return l; }

    sealed class Memory : IVideoMemory
    {
        public readonly Dictionary<string, string> kept = new();
        public string blocked = "";
        public string Get(string name) => blocked.Contains("get") ? throw new Exception("blocked") : kept.GetValueOrDefault(name)!;
        public void Set(string name, string text)
        {
            if (blocked.Contains("set")) throw new Exception("full");
            kept[name] = text;
            log.Add($"kept {name} {text}");
        }
    }

    public object Run(string name, JToken input)
    {
        log.Clear();
        List<Plan> Plans() => Json.Read<List<Plan>>(input["plans"]!.ToString());
        switch ((string)input["kind"]!)
        {
            case "plans": return Plans().Select(HeardLines.PlanLines).ToList();
            case "shape": return Shape(input);
            case "heard": return Heard(input, Plans());
            default: return Recorder(input);
        }
    }

    static object Shape(JToken input)
    {
        var memory = new Memory();
        var shape = new ClipFormat(memory);
        return input["steps"]!.Select(s =>
        {
            memory.blocked = (string)s["blocked"]!;
            if (s["set"] != null) shape.Set((string)s["set"]!);
            if (s["found"] != null) memory.kept["ci.clipFormat"] = (string)s["found"]!;
            return new { now = shape.Get(), label = ClipFormat.FormatLabel(shape.Get()), log = Done() };
        }).ToList();
    }

    static object Heard(JToken input, List<Plan> plans)
    {
        var memory = new Memory();
        if ((string?)input["start"] is { } start) memory.kept["ci.heardLines"] = start;
        var heard = new HeardLines(memory);
        return input["steps"]!.Select(s =>
        {
            memory.blocked = (string)s["blocked"]!;
            heard.RememberHeard((string)s["id"]!, plans[(int)s["plan"]!]);
            List<string> lines;
            try { lines = heard.HeardFor((string)s["id"]!); } catch (InvalidOperationException) { lines = new() { "it throws" }; }
            return new { heard = lines, log = Done() };
        }).ToList();
    }

    // ---- The recorder: the same paper browser as in clipFiles.mjs ----

    sealed class Films : IScreenFilms<int>
    {
        public JToken how = null!;
        public readonly List<Film> made = new();
        public bool Broken(string at) => (string)how["broken"]! == at;
        public bool Can => (bool)how["can"]!;
        public bool Embedded => how["embedded"]!.Type == JTokenType.String ? throw new Exception("not yours") : (bool)how["embedded"]!;
        public bool IsTypeSupported(string type) => how["types"]!.Any(t => (string)t! == type);
        public IScreenFilm<int> Make(string type, int fps, object sound)
        {
            log.Add($"make {type} picture{fps}{(sound != null ? "+" + sound : "")}");
            if (Broken("make")) throw new Exception("no");
            made.Add(new Film { of = this, n = made.Count });
            return made[^1];
        }
        public int SizeOf(int piece) => piece;
        public void Save(IReadOnlyList<int> pieces, string type, string name) => log.Add($"save {name} {type} [{string.Join(",", pieces)}]");
    }
    sealed class Film : IScreenFilm<int>
    {
        public Films of = null!;
        public int n;
        public Action<int> DataAvailable { get; set; } = null!;
        public Action Stopped { get; set; } = null!;
        public void Start() { log.Add($"start {n}"); if (of.Broken("start")) throw new Exception("no"); }
        public void Stop() { log.Add($"stop {n}"); if (of.Broken("stop")) throw new Exception("no"); }
    }

    static object Recorder(JToken input)
    {
        var films = new Films();
        var sound = (string?)input["sound"];
        var exporter = new Exporter<int>(films, sound == null ? null : () => sound == "none" ? null! : "sound");
        var i = 0;
        return input["steps"]!.Select(s =>
        {
            films.how = s["how"]!;
            var (who, size) = ((int)s["who"]!, (int)s["size"]!);
            var film = who < films.made.Count ? films.made[films.made.Count - 1 - who] : null;
            bool? saved = null;
            switch ((string)s["do"]!)
            {
                case "start": exporter.Start(); break;
                case "stop": exporter.Stop(); break;
                case "data": film?.DataAvailable?.Invoke(size); break;
                case "stopped": film?.Stopped?.Invoke(); break;
                case "download": saved = exporter.DownloadBlob(size, "image/png", $"still-{i}.png"); break;
            }
            i++;
            return new JObject { ["can"] = exporter.CanExport, ["active"] = exporter.Active, ["saved"] = saved == null ? JValue.CreateNull() : saved.Value, ["log"] = JArray.FromObject(Done()) };
        }).ToList();
    }
}
