using Newtonsoft.Json.Linq;
using PaidLeave.GameSound;
using PaidLeave.Online;

/// See friendsound.mjs.
class friendsound : IPart
{
    sealed class Host : ISoundHost
    {
        public double Rate => 48000;
        public double Late => 0;
        public void Made(int id, int channel, int whole, double rate, float[] pcm) { }
        public string Text(string path) => null!;
        public void Load(int id, string path) { }
        public float[] Pcm(int id, int channel) => null!;
    }
    sealed class Mic : PaidLeave.Talk.IMicStream
    {
        public double Rate { get; init; }
        public bool Live { get; private set; } = true;
        public event Action<float[]>? Heard;
        public void Stop() => Live = false;
        public void Hear(float[] pcm) => Heard?.Invoke(pcm);
    }
    static readonly HashSet<int> two = new() { 2, 5 };
    /// The orders with their parts numbered in the order they turn up, leaving out what the memory cleaner clears away.
    static List<double> Plain(IEnumerable<double> from)
    {
        var o = from.ToArray();
        var names = new Dictionary<double, double>();
        double N(double id) => names.TryGetValue(id, out var n) ? n : names[id] = names.Count + 1;
        var size = new Dictionary<int, int> { [1] = 3, [2] = 3, [3] = 4, [4] = 2, [5] = 3, [12] = 2, [13] = 2, [10] = 3, [19] = 5, [23] = 6, [30] = 4, [31] = 3 };
        var to = new List<double>();
        for (int i = 0, n; i < o.Length; i += n)
        {
            var k = (int)o[i];
            n = size[k];
            if (k is 12 or 13) continue;
            to.Add(k);
            // `make` says what kind first, then the number.
            for (var j = 1; j < n; j++) to.Add(k == 1 ? (j == 2 ? N(o[i + 2]) : o[i + 1]) : j == 1 || two.Contains(k) ? N(o[i + j]) : o[i + j]);
        }
        return to;
    }
    public object Run(string name, JToken input)
    {
        var all = new Engine(new Host(), new Random(1).NextDouble);
        all.Sfx.Begin(0);
        var wire = new Dictionary<int, List<float>>();
        var sound = new FriendSound(all, (line, pcm) => { if (!wire.TryGetValue(line, out var w)) wire[line] = w = new(); w.AddRange(pcm); });
        if (name.StartsWith("mic")) return Hear(all, sound, wire, input);
        all.Sfx.FriendGraph();
        all.Sfx.Desk.Take();
        var people = new List<IVoiceSpeaker>();
        foreach (var s in input["steps"]!)
        {
            double D(int i) => (double)s[i]!;
            switch ((string)s[0]!)
            {
                case "attach": people.Add(sound.Attach(new LinkVoice { Line = (int)s[1]! }, new VoiceRoute())); break;
                case "mix":
                    var p = people[(int)s[1]!];
                    p.Prox(D(2), 0, 0.05); p.Muffle(D(3), 0, 0.12); p.Radio(D(4), 0, 0.02); p.Place(D(5), D(6), D(7));
                    break;
                default: people[(int)s[1]!].Disconnect(); break;
            }
        }
        var (old, mine) = (Plain(input["orders"]!.ToObject<double[]>()!), Plain(all.Sfx.Desk.Take()));
        var at = Enumerable.Range(0, Math.Max(old.Count, mine.Count)).FirstOrDefault(i => i >= old.Count || i >= mine.Count || old[i] != mine[i], -1);
        if (at < 0 && old.Count > 1000) return new { good = true };
        return new { good = $"{old.Count} and {mine.Count}, first at {at}: {string.Join(" ", old.Skip(at - 9).Take(24))} | {string.Join(" ", mine.Skip(at - 9).Take(24))}" };
    }
    static object Hear(Engine all, FriendSound sound, Dictionary<int, List<float>> wire, JToken input)
    {
        var mic = new Mic { Rate = (double)input["rate"]! };
        sound.AddMicToClip(mic, () => true);
        sound.AddMicToClip(mic, () => true);
        var pcm = input["pcm"]!.ToObject<float[]>()!;
        // Blocks of an odd length, so that they never end where a sample of the mixer lies.
        for (var i = 0; i < pcm.Length; i += 331) mic.Hear(pcm.Skip(i).Take(331).ToArray());
        if (wire.Count != 1 || !wire.TryGetValue(-1, out var got)) return new { good = "lines " + string.Join(",", wire.Keys) };
        // The same tone, as long, at most two samples of the microphone late.
        double worst = 0;
        for (var i = 20; i < got.Count; i++) worst = Math.Max(worst, Math.Abs(got[i] - Math.Sin((i / 48000.0 - (mic.Rate == 48000 ? 0 : 1 / mic.Rate)) * 2 * Math.PI * 440)));
        return Math.Abs(got.Count - 9600) <= 6 && worst < 0.005 ? new { good = (object)true } : new { good = (object)$"{got.Count} samples, {worst} off" };
    }
}
