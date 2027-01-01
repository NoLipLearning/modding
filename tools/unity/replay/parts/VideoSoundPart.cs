using System.Reflection;
using Newtonsoft.Json.Linq;
using PaidLeave.GameSound;
using PaidLeave.Replay;
using PaidLeave.Talk;
using Json = PaidLeave.Replay.Json;
using V3 = PaidLeave.Replay.V3;

/// The same pictures twice: the old player's list through `Calls`, and the C# player's words through `VideoSound`. See videosound.mjs.
class videosound : IPart
{
    long orders, sounds; double most;
    public string Note => $"; {orders} orders for the mixer, {sounds} calls, loaded picture at most {most:0.0} ms";

    /// A sound card that has every recording, a picture after it was asked for, and only writes down what it is given.
    sealed class Card : ISoundCard
    {
        readonly string lists;
        public double now;
        public readonly List<double> said = new();
        readonly List<(int, int, int)> come = new();
        public Card(string lists) => this.lists = lists;
        public double Now => now;
        public double Rate => 48000;
        public double Late => 0;
        static readonly Dictionary<int, int> size = new() { [1] = 3, [2] = 3, [3] = 4, [4] = 2, [5] = 3, [6] = 3, [7] = 5, [8] = 3, [9] = 5, [10] = 3, [12] = 2, [13] = 2, [19] = 5, [20] = 5, [21] = 5, [22] = 5, [23] = 6, [25] = 4, [30] = 4, [31] = 3 };
        /// Every order but those that clear away what nobody holds any more: when that happens is up to the memory cleaner.
        public void Post(double[] o)
        {
            for (int i = 0, n; i < o.Length; i += n)
            {
                var k = (int)o[i];
                n = k == 11 ? 3 + (int)o[i + 2] : k == 24 ? 7 + (int)o[i + 6] : size[k];
                if (k != 12 && k != 13) said.AddRange(o.Skip(i).Take(n));
            }
        }
        public void TapeOn(int reel) => said.Add(-1);
        public void TapePost(int reel, double[] o, double until) { said.Add(-2); said.Add(until); Post(o); }
        public IEnumerable<(int id, int length, int channels)> Arrived() { var c = come.ToArray(); come.Clear(); return c; }
        public IEnumerable<int> Ended() => Array.Empty<int>();
        public void Made(int id, int channel, int whole, double rate, float[] pcm) => said.Add(pcm.Length + pcm.Sum(x => (double)x));
        public string Text(string path) { var f = Path.Combine(lists, path.StartsWith("voice/") ? path.Substring(6) : path); return File.Exists(f) ? File.ReadAllText(f) : null!; }
        public void Load(int id, string path) => come.Add((id, 24000 + path.Length * 1000, 1));
        public float[] Pcm(int id, int channel) => Enumerable.Range(0, 24000).Select(i => (float)Math.Sin(i * 0.05) * 0.3f).ToArray();
    }
    sealed class Side
    {
        public readonly Card card;
        public readonly Engine all;
        public readonly Calls calls;
        public readonly List<string> wrong = new();
        public Side(string lists)
        {
            card = new Card(lists);
            var dice = new Random(5);
            all = new Engine(card, dice.NextDouble) { Wrong = null! };
            all.Wrong = e => wrong.Add(e.ToString());
            calls = new Calls(all, card, (ear, at) => new[] { 0.8, 2000, at.x, at.y, at.z }, (x, z) => 0);
        }
    }

    static object? Turn(JToken t, Type to, Frame f, Recording rec, VideoCall call, object mine)
    {
        if (t.Type == JTokenType.Null) return null;
        if (t.Type == JTokenType.String && (string)t! == "said" && to == typeof(Action<double?>)) return (Action<double?>)(_ => { });
        if (to == typeof(Frame)) return f;
        if (to == typeof(VideoCall)) return call;
        if (to == typeof(VideoCall.Prop)) return call.props.Find(p => p.model == "speaker");
        if (to == typeof(Ev)) return rec.events[(int)t["e"]!];
        if (to == typeof(object)) return mine;
        if (to == typeof(V3) || to == typeof(V3?)) return new V3((double)t[0]!, (double)t[1]!, (double)t[2]!);
        return t.ToObject(Nullable.GetUnderlyingType(to) ?? to);
    }

    public object Run(string name, JToken input)
    {
        var lists = (string)input["lists"]!;
        var rec = Json.Read<Recording>(input["rec"]!.ToString());
        var call = Json.Read<VideoCall>(input["call"]!.ToString());
        Side a = new(lists), b = new(lists);
        var ground = new Ground(input["ground"]!["blocks"]!.ToObject<List<Ground.Block>>(), input["ground"]!["edges"]!.ToObject<List<Ground.Edge>>());
        var video = new VideoSound(b.all, b.calls.Turns, new VoiceStore(), () => ground, () => 0);
        object mine = new Said { clip = new PaidLeave.Talk.Clip { samples = Enumerable.Range(0, 800).Select(i => (float)Math.Sin(i / 9.0)).ToArray(), rate = 16000 } };
        var how = typeof(VideoSound).GetInterfaces().SelectMany(i => i.GetMethods()).GroupBy(m => m.Name).ToDictionary(g => g.Key, g => g.First());
        IClipTape? tape = null;
        var n = -1;
        foreach (var picture in input["pictures"]!)
        {
            var ms = ++n * 1000 / 30.0;
            var f = rec.frames[Math.Max(0, n - 1)];
            a.card.now = b.card.now = ms / 1000;
            var first = true;
            var list = new JArray();
            foreach (var x in picture["js"]!)
                if (x is JObject said) a.calls.Say((int)said["said"]!, said["pcm"]!.ToObject<float[]>()!);
                else list.Add(x);
            a.calls.Do(first, ms, double.NaN, list.ToString(Newtonsoft.Json.Formatting.None), true);

            void One(JArray c)
            {
                sounds++;
                var what = (string)c[0]!;
                switch (what)
                {
                    case "*init": b.all.Sfx.Begin(b.card.Now); return;
                    case "*volumes": { var v = b.all.Sfx.Volumes; b.all.Sfx.SetVolumes(new Volumes { master = 0.8, sfx = v.sfx, radio = v.radio, voice = v.voice, music = v.music }); return; }
                    case "*scene": b.all.Sfx.SetScene(Scene.World); return;
                    case "Tape": tape = video.Tape((double)c[1]!); return;
                    case "tape.Footage": tape!.Footage((bool)c[1]!); return;
                    case "tape.To": tape!.To((double)c[1]!).Wait(); return;
                    case "tape.Run": tape!.Run(() => { foreach (var x in c[1]!) One((JArray)x); }); return;
                    case "tape.Finish": tape!.Finish().Wait(); return;
                }
                var m = how[what];
                var given = m.GetParameters().Select((p, i) => Turn(c[i + 1]!, p.ParameterType, f, rec, call, mine)).ToArray();
                object? back;
                try { back = m.Invoke(video, given); }
                catch (TargetInvocationException e) { b.wrong.Add(e.InnerException!.ToString()); return; }
                if (what == "Play" && back is IReplayClip clip) { clip.Level(0.3); if ((bool)c.Last!) clip.Stop(); }
            }
            var clock = System.Diagnostics.Stopwatch.StartNew();
            b.calls.Begin(ms);
            foreach (var c in picture["cs"]!) One((JArray)c);
            b.calls.End();
            if (n > 5) most = Math.Max(most, clock.Elapsed.TotalMilliseconds);
            if (a.wrong.Count + b.wrong.Count > 0) return $"picture {n}: old {a.wrong.FirstOrDefault()}, C# {b.wrong.FirstOrDefault()}";
            var (x1, y1) = (a.card.said, b.card.said);
            for (var i = 0; i < Math.Max(x1.Count, y1.Count); i++)
                if (i >= x1.Count || i >= y1.Count || !x1[i].Equals(y1[i]))
                    return $"picture {n}, order number {i} of {x1.Count} and {y1.Count}: {string.Join(" ", x1.Skip(i - 6).Take(12))} | {string.Join(" ", y1.Skip(i - 6).Take(12))} in {picture["cs"]!.ToString(Newtonsoft.Json.Formatting.None)[..Math.Min(900, picture["cs"]!.ToString(Newtonsoft.Json.Formatting.None).Length)]}";
            orders += x1.Count;
            x1.Clear();
            y1.Clear();
        }
        return "same";
    }
}
