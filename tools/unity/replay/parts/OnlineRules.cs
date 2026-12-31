using Newtonsoft.Json.Linq;
using PaidLeave.Online;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

/// The game's content for whoever asks the C# rules.
static class GameFiles
{
    static readonly string content = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../../../content/"));
    static CallBook? book;
    public static CallBook Calls
    {
        get
        {
            if (book != null) return book;
            PaidLeave.Sim.Content.Read = path => File.ReadAllText(content + path);
            IEnumerable<string> All(string folder) => Directory.GetFiles(content + folder, "*.json").OrderBy(x => x, StringComparer.Ordinal).Select(File.ReadAllText);
            return book = CallBook.Read(All("levels"), All("incidents"), All("real"));
        }
    }
}

/// One player's evening on the real C# rules (parts/onlineRules.mjs).
class onlineRules : IPart
{
    static long steps, bytes; static readonly System.Diagnostics.Stopwatch busy = new();
    public double Slack => 0;
    public string Note => $"\n  C#: {steps} ticks, {busy.Elapsed.TotalMilliseconds * 1000 / Math.Max(1, steps):F0} microseconds and {bytes / Math.Max(1, steps)} bytes each";

    public object Run(string name, JToken input)
    {
        var page = new OnlinePage();
        var outs = new JArray();
        string? wrong = null;
        var rules = new SimRules(GameFiles.Calls);
        var coop = new Coop(new CoopHooks { OnError = e => wrong = e }, rules, page.Dial, page.Clock, new SavedSeats(page.Session, page.Local, page.Today, page.Dice), () => "ws://here/ws");
        static JArray At(IOfficer o) => new(o.Pos.x, o.Pos.y, o.Pos.z);
        foreach (var e in input["steps"]!)
        {
            page.Log = new JArray();
            page.Answers = new Queue<JToken>(e["answers"] ?? new JArray());
            var sock = e["n"] is { } n ? page.Sockets[(int)n] : null;
            var what = (string)e["do"]!;
            JToken back = JValue.CreateNull();
            switch (what)
            {
                case "host": coop.Host((string)e["name"]!, OnlinePage.Front(e["pick"])); break;
                case "join": coop.Join((string)e["code"]!, (string)e["name"]!); break;
                case "start": coop.Start(null); break;
                case "input": coop.SendInput(FakeRules.Input(e["input"]!)); break;
                case "pump":
                    var before = GC.GetAllocatedBytesForCurrentThread();
                    busy.Start(); coop.Pump(); busy.Stop();
                    bytes += GC.GetAllocatedBytesForCurrentThread() - before; steps++;
                    break;
                case "predicted": if (coop.Predicted() is { } o) back = At(o); break;
                case "ring": page.Alarms.Ring((double)e["now"]!); break;
                case "opened": sock!.State = 1; sock.OnOpen(); break;
                case "msg": sock!.OnMessage((string)e["data"]!); break;
                case "cut": sock!.State = 3; sock.OnClose((int)e["code"]!); break;
            }
            var row = new JObject { ["sent"] = new JArray(page.Log.Where(x => (string)x[0]! == "send").Select(x => x[2])), ["back"] = back, ["status"] = coop.Status.ToString().ToLowerInvariant() };
            if (coop.World is { } w && what is "pump" or "msg" && coop.World != null)
            {
                w = coop.World;
                row["sum"] = coop.Shift != null ? rules.ShiftHash(coop.Shift) : rules.StateHash(w);
                (row["t"], row["events"], row["me"]) = (w.T, w.EventCount, coop.Me);
                row["at"] = new JArray(w.Officers.Select(At));
                row["seated"] = new JArray(w.Officers.Select(x => x.Seated));
                row["frames"] = ((SimWorld)w).Of.frames.Count;
                if (coop.Shift != null) row["calls"] = new JArray(coop.Shift.Calls.Select(c => new JArray(c.IncidentId, c.OfferedAt, (c.Recording as PaidLeave.Sim.Recording)?.frames.Count)));
            }
            // Coop tells the game and goes on, as the old one does; here it is a difference.
            if (wrong != null) row["wentWrong"] = wrong;
            wrong = null;
            outs.Add(row);
        }
        return outs;
    }
}
