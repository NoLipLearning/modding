using Newtonsoft.Json.Linq;
using PaidLeave.Talk;

class talkMic : IPart
{
    public object Run(string name, JToken input)
    {
        var f = new TalkFakes((double)input["rate"]!, (bool)input["here"]!);
        bool enabled = true, blocked = false, store = true;
        string key = "KeyN", item = null, sync = null, listener = (string)input["listener"];
        double session = 1;
        HashSet<string> allowed = null;
        var local = new Queue<Action<string>>();
        var cap = new Capture(f.Mic, f.Mic.ToClip);
        var m = new Mic(new MicDeps
        {
            context = s => s == "go on" ? "ask:check:listen" : null,
            session = () => session,
            enabled = () => enabled,
            key = () => key,
            allowed = a => allowed == null || allowed.Contains(a),
            label = a => "say " + a,
            act = (a, clip, heard) => f.Say("act", a, "|", TalkFakes.About(clip), "|", heard),
            blocked = () => blocked,
            listener = listener != null ? () => listener : null,
            offline = new OfflineListener((bool)input["worker"]! ? f.MakeWorker : null),
            recognition = (bool)input["speech"]! ? f.Recognize : null,
            timers = f.Timers,
            getItem = k =>
            {
                if (!store) throw new Exception("private");
                f.Say("get", k);
                return item;
            },
            setItem = (k, v) => { f.Say("set", k, v); item = v; },
        }, cap);
        void Recognize(Clip clip, CancellationToken signal, Action<string> done)
        {
            f.Say("local gets", TalkFakes.About(clip));
            signal.Register(() => f.Say("local aborted"));
            if (sync == "throw") throw new Exception("broken");
            if (sync != null) done(sync);
            else local.Enqueue(done);
        }
        static Clip Some(bool yes) => yes ? new Clip { samples = new float[9600], rate = 16000, seconds = 0.6 } : null;

        var all = new JArray();
        foreach (var s in input["steps"]!)
        {
            JToken a = s.ElementAtOrDefault(1), b = s.ElementAtOrDefault(2), c = s.ElementAtOrDefault(3);
            switch ((string)s[0])
            {
                case "pass": f.Pass((double)a); break;
                case "update": m.Update((double)a); break;
                case "down": m.KeyDown((string)a, (bool)b, (bool)c); break;
                case "up": m.KeyUp((string)a); break;
                case "blur": m.Blur(); break;
                case "scroll": f.Say("scroll", m.Scroll((double)a)); break;
                case "set":
                    switch ((string)a)
                    {
                        case "enabled": enabled = (bool)b; break;
                        case "blocked": blocked = (bool)b; break;
                        case "store": store = (bool)b; break;
                        case "key": key = (string)b; break;
                        case "item": item = (string)b; break;
                        case "sync": sync = (string)b; break;
                        case "listener": listener = (string)b; break;
                        case "session": session = (double)b; break;
                        case "allowed": allowed = b.Type == JTokenType.Null ? null : b.Select(x => (string)x).ToHashSet(); break;
                        default: throw new Exception("set " + a);
                    }
                    break;
                case "broken": f.Broken = (bool)a; break;
                case "answer": f.Mic.Answer((string)a); break;
                case "sound": f.Mic.Sound((double)a, (int)b, (int)c); break;
                case "result": f.Speech[(int)a].Result((int)b, c); break;
                case "end": f.Speech[(int)a].OnEnd?.Invoke(); break;
                case "error": f.Speech[(int)a].OnError?.Invoke((string)b); break;
                case "worker": f.Workers.LastOrDefault()?.Tell(a); break;
                case "workerDies": f.Workers.LastOrDefault()?.OnError?.Invoke(); break;
                case "local": m.SetLocalRecognizer((bool)a ? Recognize : null); break;
                case "localSays": if (local.TryDequeue(out var done)) done((string)a); break;
                case "external": m.SetExternalInput((bool)a); break;
                case "accept": m.AcceptTranscript((string)a, Some((bool)b)); break;
                case "hear": m.Hear((string)a, Some((bool)b)); break;
                case "open": m.Open(ok => f.Say("open", ok)); break;
                case "close": m.Close(); break;
                default: throw new Exception("step " + s);
            }
            all.Add(new JObject
            {
                ["log"] = f.Taken(), ["h"] = Of(m.Hud()), ["route"] = m.Route, ["capture"] = m.CaptureState, ["level"] = m.Level,
                ["menuOpen"] = m.MenuOpen, ["supported"] = m.Supported, ["clip"] = new JArray(f.Mic.Clip.Select(x => x())),
            });
        }
        return all;
    }

    /// As the old one has it: `problem` and `loading` are only there when there is something to say.
    static JObject Of(MicHud h)
    {
        var o = new JObject();
        if (h.problem != null) o["problem"] = h.problem;
        if (h.loading != null) o["loading"] = h.loading;
        o["thinking"] = h.thinking;
        o["holding"] = h.holding;
        o["level"] = h.level;
        o["text"] = h.text;
        o["what"] = h.what;
        o["menu"] = h.labels == null ? null : new JObject { ["labels"] = new JArray(h.labels), ["sel"] = h.sel };
        o["chip"] = h.chip != null ? h.chip : JValue.CreateNull();
        o["quiet"] = h.quiet;
        o["reported"] = h.reported;
        return o;
    }
}
