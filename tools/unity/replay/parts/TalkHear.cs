using Newtonsoft.Json.Linq;
using PaidLeave.Talk;

class talkHear : IPart
{
    /// Called as JavaScript's is, because the worker tells the name of what went wrong.
    sealed class Error : Exception { public Error(string why) : base(why) { } }

    public object Run(string name, JToken input) => name.Split(' ')[0] switch
    {
        "listener" => Listener(input), "worker" => Worker(input), "voice" => Voice(input), "instead" => Instead(input), _ => throw new Exception(name),
    };

    static object Listener(JToken input)
    {
        var f = new TalkFakes();
        var l = new OfflineListener((string)input["make"] switch { "none" => null, "throws" => () => throw new Exception("no"), _ => f.MakeWorker });
        var asked = 0;
        return input["steps"]!.Select(s =>
        {
            switch ((string)s[0])
            {
                case "warm": l.Warm(); break;
                case "hear":
                    var n = ++asked;
                    l.Hear(new Clip { samples = new float[(int)s[1]], rate = 16000, seconds = (int)s[1] / 16000.0 }, t => f.Say($"answer {n}: {t ?? "null"}"));
                    break;
                case "news": f.Workers.FirstOrDefault()?.Tell(s[1]); break;
                case "dies": f.Workers.FirstOrDefault()?.OnError?.Invoke(); break;
            }
            return new { log = f.Taken(), state = l.State, progress = l.Progress };
        }).ToList();
    }

    sealed class Model : IAsr
    {
        readonly JToken says;
        readonly ManualResetEventSlim gate;
        public bool Gone;
        public Model(JToken says, ManualResetEventSlim gate) => (this.says, this.gate) = (says, gate);
        public string Hear(float[] pcm)
        {
            gate.Wait();
            if (Gone) throw new Exception("used after it was put away");
            var said = says[(int)pcm[0]];
            return said["fails"] != null ? throw new Error((string)said["fails"]) : (string)said["text"];
        }
        public void Dispose() => Gone = true;
    }

    static object Worker(JToken input)
    {
        // Shut while a batch is sent, so everything in it is there before the thread starts on it.
        using var gate = new ManualResetEventSlim();
        var plan = new Queue<JToken>(input["plan"]!);
        var made = new List<Model>();
        var news = new JArray();
        using var worker = new ListenWorker(progress =>
        {
            gate.Wait();
            var m = plan.Dequeue();
            foreach (var p in m["progress"]!) if ((string)p["status"] == "progress") progress((string)p["file"], (double)p["progress"]);
            if (m["fails"]!.Type != JTokenType.Null) throw new Error((string)m["fails"]);
            made.Add(new Model(m["says"], gate));
            return made[^1];
        });
        var answers = 0;
        worker.OnMessage = n =>
        {
            if (Environment.CurrentManagedThreadId != home) throw new Exception("told on another thread");
            var o = new JObject { ["type"] = n.type };
            if (n.id != null) o["id"] = n.id;
            if (n.text != null) o["text"] = n.text;
            if (n.pct != null) o["pct"] = n.pct;
            if (n.why != null) o["why"] = n.why;
            news.Add(o);
            if (n.type != "progress") answers++;
        };
        home = Environment.CurrentManagedThreadId;
        var all = new JArray();
        foreach (var batch in input["batches"]!)
        {
            gate.Reset();
            answers = 0;
            foreach (var m in batch) if ((int)m["id"] < 0) worker.Load(); else worker.Hear((int)m["id"], new[] { (float)m["first"], 0 });
            gate.Set();
            var since = System.Diagnostics.Stopwatch.StartNew();
            while (answers < batch.Count())
            {
                worker.Pump();
                if (since.Elapsed.TotalSeconds > 5) throw new Exception("no answer");
                Thread.Yield();
            }
            all.Add(news);
            news = new JArray();
        }
        worker.Dispose();
        if (made.Exists(m => !m.Gone)) throw new Exception("a model was not put away");
        return all;
    }
    static int home;

    static VoiceCommands Commands(TalkFakes f, Func<IRecognition> make) =>
        new(h => f.Say($"heard at {h.at}: {h.text} = {h.action ?? "null"}"), make, f.Timers);

    static object Voice(JToken input)
    {
        var f = new TalkFakes();
        var v = Commands(f, (bool)input["has"]! ? f.Recognize : null);
        return new JArray(input["steps"]!.Select(s =>
        {
            string thrown = null;
            try
            {
                switch ((string)s[0])
                {
                    case "want": v.Want((bool)s[1]); break;
                    case "pass": f.Pass((double)s[1]); break;
                    case "broken": f.Broken = (bool)s[1]; break;
                    case "result": f.Speech[(int)s[1]].Result((int)s[2], s[3]); break;
                    case "end": f.Speech[(int)s[1]].OnEnd(); break;
                    case "error": f.Speech[(int)s[1]].OnError((string)s[2]); break;
                }
            }
            catch (Exception e) { thrown = e.Message; }
            return new JObject { ["log"] = f.Taken(), ["listening"] = v.Listening, ["blocked"] = v.Blocked, ["thrown"] = thrown != null ? thrown : JValue.CreateNull() };
        }));
    }

    /// Answers with the text of each sentence in turn, a moment later.
    sealed class Ear : IListener
    {
        public readonly Queue<string> Texts = new();
        public readonly Queue<Action> Later = new();
        public string State { get; set; } = "loading";
        public double Progress => 0;
        public void Warm() { }
        public void Hear(Clip clip, Action<string> done)
        {
            if (State != "ready") throw new Exception("asked too early");
            var t = Texts.Dequeue();
            Later.Enqueue(() => done(t));
        }
    }

    static object Instead(JToken input)
    {
        var rate = (double)input["rate"]!;
        var f = new TalkFakes(rate);
        var ear = new Ear();
        var v = Commands(f, () => new OfflineRecognition(f.Mic, ear));
        v.Want(true);
        f.Mic.Answer("yes");
        // Said before the listener is ready: nobody hears it.
        void Sound(double amp, double seconds) => f.Mic.Sound(amp, 128, (int)(seconds * rate / 128));
        Sound(0.4, 1);
        Sound(0, 1);
        ear.State = "ready";
        foreach (var p in input["parts"]!)
        {
            if ((double)p["seconds"] > 0.1) ear.Texts.Enqueue((string)p["text"]);
            Sound((double)p["amp"], (double)p["seconds"]);
            Sound(0.002, (double)p["quiet"]);
            while (ear.Later.TryDequeue(out var say)) say();
        }
        if (!v.Listening || ear.Texts.Count > 0) throw new Exception("not everything was heard");
        var heard = f.Taken().Where(l => ((string)l).StartsWith("heard")).ToList();
        // Switched off in the middle of a word: that is still heard, the microphone goes off, and a refusal stops it for good.
        ear.Texts.Enqueue("stop");
        Sound(0.4, 0.5);
        v.Want(false);
        var after = f.Taken().Select(x => (string)x).ToList();
        while (ear.Later.TryDequeue(out var say)) say();
        after.AddRange(f.Taken().Select(x => (string)x));
        if (!after.SequenceEqual(new[] { "microphone 0 off", "heard at 1000: stop = stop" })) throw new Exception(string.Join(" / ", after));
        v.Want(true);
        f.Mic.Answer("NotAllowedError");
        f.Pass(1000);
        if (!v.Blocked || v.Listening || f.Mic.Asked.Count > 0) throw new Exception("asks again after a no");
        return heard;
    }
}
