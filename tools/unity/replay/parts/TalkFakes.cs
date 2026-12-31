using Newtonsoft.Json.Linq;
using PaidLeave.Talk;

/// The same browser as talk/fakes.mjs, for the C#: what is asked of it goes into `Log`.
sealed class TalkFakes
{
    public readonly List<string> Log = new();
    public double Now = 1000;
    public readonly Timers Timers;
    public readonly Source Mic;
    public readonly List<Recognizer> Speech = new();
    public readonly List<Worker> Workers = new();
    public bool Broken;

    public TalkFakes(double rate = 48000, bool here = true)
    {
        Timers = new Timers(() => Now, () => 1_700_000_000_000 + Now);
        Mic = new Source(this) { Rate = rate, Here = here };
    }
    public void Say(params object[] a) => Log.Add(string.Join(" ", a.Select(x => x is bool b ? b ? "true" : "false" : FormattableString.Invariant($"{x}"))));
    public JArray Taken()
    {
        var l = new JArray(Log);
        Log.Clear();
        return l;
    }
    public void Pass(double ms)
    {
        Now += ms;
        Timers.Run();
    }

    public static float[] Piece(double amp, int n, int k) => Enumerable.Range(0, n).Select(i => (float)(amp * ((i + k * n) * 37 % 101 / 50.0 - 1))).ToArray();
    static double Round(double v) => Math.Floor(v * 1e6 + 0.5) / 1e6;
    static string Text(double v) => PaidLeave.Front.Js.Str(v);
    public static string About(Clip c) => c == null ? "no clip"
        : $"{c.samples.Length} at {Text(c.rate)}, {Text(Round(c.seconds))} s, {Text(Round(c.samples.Aggregate(0.0, (a, b) => a + Math.Abs((double)b)) / 100))}";

    public sealed class Source : IMicSource
    {
        readonly TalkFakes all;
        public Source(TalkFakes all) => this.all = all;
        public double Rate;
        public bool Here { get; set; }
        public readonly Queue<(Action<IMicStream> yes, Action<string> no)> Asked = new();
        public readonly List<Stream> Streams = new();
        public readonly List<Func<bool>> Clip = new();
        public void Ask(Action<IMicStream> yes, Action<string> no)
        {
            all.Say("ask for the microphone");
            Asked.Enqueue((yes, no));
        }
        public void ToClip(IMicStream s, Func<bool> live)
        {
            all.Say("microphone", Streams.IndexOf((Stream)s), "into the clip");
            Clip.Add(live);
        }
        public void Answer(string what)
        {
            if (!Asked.TryDequeue(out var q)) return;
            if (what != "yes") { q.no(what); return; }
            var s = new Stream(all, Streams.Count) { Rate = Rate };
            Streams.Add(s);
            q.yes(s);
        }
        public void Sound(double amp, int n, int times)
        {
            for (var k = 0; k < times; k++) foreach (var s in Streams.ToList()) s.Hear(Piece(amp, n, k));
        }
    }
    public sealed class Stream : IMicStream
    {
        readonly TalkFakes all;
        readonly int id;
        public Stream(TalkFakes all, int id) => (this.all, this.id) = (all, id);
        public double Rate { get; init; }
        public bool Live { get; private set; } = true;
        public event Action<float[]> Heard;
        public void Hear(float[] pcm) { if (Live) Heard?.Invoke(pcm); }
        public void Stop()
        {
            if (Live) all.Say("microphone", id, "off");
            Live = false;
        }
    }

    public Recognizer Recognize() => new(this);
    public sealed class Recognizer : IRecognition
    {
        readonly TalkFakes all;
        readonly int id;
        public Recognizer(TalkFakes all) { this.all = all; id = all.Speech.Count; all.Speech.Add(this); }
        public string Lang { get; set; } = "";
        public bool Continuous { get; set; }
        public bool InterimResults { get; set; }
        public int MaxAlternatives { get; set; }
        public Action<int, IReadOnlyList<RecognitionResult>> OnResult { get; set; }
        public Action OnEnd { get; set; }
        public Action<string> OnError { get; set; }
        public void Start()
        {
            all.Say($"recognizer {id} starts:", Lang, Continuous, InterimResults, MaxAlternatives);
            if (all.Broken) throw new Exception("busy");
        }
        public void Stop()
        {
            all.Say($"recognizer {id} stops");
            if (all.Broken) throw new Exception("busy");
        }
        public void Abort() => all.Say($"recognizer {id} aborts");
        public void Result(int from, JToken results) =>
            OnResult?.Invoke(from, results.Select(r => new RecognitionResult { isFinal = (bool)r[0]!, transcripts = r.Skip(1).Select(t => (string)t!).ToList() }).ToList());
    }

    public Worker MakeWorker() => new(this);
    public sealed class Worker : IListenWorker
    {
        readonly TalkFakes all;
        public Worker(TalkFakes all) { this.all = all; all.Workers.Add(this); all.Say("worker made"); }
        public Action<WorkerNews> OnMessage { get; set; }
        public Action OnError { get; set; }
        public void Load() => all.Say("worker loads");
        public void Hear(int id, float[] samples) => all.Say($"worker hears {id}: {samples.Length}");
        public void Tell(JToken m) => OnMessage?.Invoke(new WorkerNews { type = (string)m["type"], text = (string)m["text"], id = (int?)m["id"], pct = (double?)m["pct"], why = (string)m["why"] });
    }
}
