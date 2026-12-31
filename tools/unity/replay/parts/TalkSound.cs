using Newtonsoft.Json.Linq;
using PaidLeave.Talk;

class talkSound : IPart
{
    public object Run(string name, JToken input) => name.Split(' ')[0] switch
    {
        "sums" => Sums(input), "capture" => Captures(input), "shared" => Shared(input), "store" => Store(input), _ => throw new Exception(name),
    };

    static object Sums(JToken input)
    {
        var chunks = input["chunks"]!.Select(c => c.Select(v => (float)(double)v).ToArray()).ToList();
        return new { down = Capture.Downsample(chunks, (double)input["rate"]!).Select(v => (double)v), rms = chunks.Select(Capture.Rms) };
    }

    static object Captures(JToken input)
    {
        var f = new TalkFakes((double)input["rate"]!, (bool)input["here"]!);
        var cap = new Capture(f.Mic, f.Mic.ToClip);
        return input["steps"]!.Select(s =>
        {
            switch ((string)s[0])
            {
                case "open": cap.Open(ok => f.Say("open", ok)); break;
                case "answer": f.Mic.Answer((string)s[1]); break;
                case "begin": cap.Begin(); break;
                case "end": f.Say(TalkFakes.About(cap.End())); break;
                case "sound": f.Mic.Sound((double)s[1], (int)s[2], (int)s[3]); break;
                case "decay": cap.Decay((double)s[1]); break;
                case "close": cap.Close(); break;
            }
            return new { log = f.Taken(), state = cap.State, level = cap.Level, holding = cap.Holding, clip = f.Mic.Clip.Select(x => x()).ToList() };
        }).ToList();
    }

    sealed class Host : IMicrophone
    {
        readonly TalkFakes f;
        public Host(TalkFakes f) => this.f = f;
        public string State { get; set; } = "asking";
        public int Rate { get; init; }
        public int Left, K;
        public void Open() => f.Say("host opens");
        public void Close() => f.Say("host closes");
        public int Read(float[] to)
        {
            var n = Math.Min(to.Length, Left);
            for (var i = 0; i < n; i++) to[i] = (float)(K++ * 37 % 101 / 50.0 - 1);
            Left -= n;
            return n;
        }
    }

    static object Shared(JToken input)
    {
        var f = new TalkFakes();
        var host = new Host(f) { Rate = (int)input["rate"]! };
        var mic = new MicSound(host, 2048);
        var streams = new List<IMicStream>();
        return input["steps"]!.Select(s =>
        {
            switch ((string)s[0])
            {
                case "ask":
                    mic.Ask(stream =>
                    {
                        var id = streams.Count;
                        streams.Add(stream);
                        f.Say($"{id} on at {stream.Rate}");
                        stream.Heard += pcm => f.Say($"{id} hears {pcm.Length}: {Math.Round(pcm[0] * 50)} {Math.Round(pcm[2047] * 50)}");
                    }, why => f.Say("refused", why));
                    break;
                case "state": host.State = (string)s[1]; break;
                case "sound": host.Left += (int)s[1]; break;
                case "tick": mic.Pump(); break;
                case "stop": if ((int)s[1] < streams.Count) streams[(int)s[1]].Stop(); break;
            }
            return new { log = f.Taken(), live = streams.Select(x => x.Live).ToList() };
        }).ToList();
    }

    static object Store(JToken input)
    {
        var store = new VoiceStore();
        var i = 0;
        return new JArray(input.Select(s =>
        {
            double now = (double)s[0], t = (double)s[1];
            Said back = null;
            switch ((string)s[2])
            {
                case "stage": store.Stage((string)s[3], new Clip { samples = new float[3], rate = 16000, seconds = i }, "said " + i, now); break;
                case "claim": back = store.Claim((string)s[3], t, now); break;
                case "for": back = store.VoiceFor((string)s[3], (double)s[4]); break;
                case "new": store.NewCall(); break;
                case "delete": store.DeleteAll(); break;
                case "mode": store.ReplayVoice = (string)s[3]; break;
            }
            i++;
            var b = back == null ? (JToken)JValue.CreateNull() : new JObject { ["id"] = back.id, ["t"] = back.t, ["heard"] = back.heard, ["seconds"] = back.clip.seconds };
            return new JArray(b, store.SaidCount, store.ReplayVoice);
        }));
    }
}
