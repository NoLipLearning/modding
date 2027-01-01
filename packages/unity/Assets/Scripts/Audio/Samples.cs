using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace PaidLeave.GameSound
{
    /// Recorded sound effects. `sfx/index.json` maps each name to one or more takes. Each has a made-up stand-in in Sfx.cs, for as
    /// long as its recording is not in or when there is none. Today's game: audio/samples.ts.
    public sealed class Samples
    {
        readonly Engine all;
        readonly Dictionary<string, List<Clip>> clips = new Dictionary<string, List<Clip>>();
        readonly Dictionary<string, List<Action<Clip>>> waiting = new Dictionary<string, List<Action<Clip>>>();
        readonly Dictionary<string, int> lastTake = new Dictionary<string, int>();
        readonly List<string> played = new List<string>();
        int listed;
        public Samples(Engine all) => this.all = all;

        public (int listed, int ready, string[] played) Stats => (listed, clips.Count, played.ToArray());

        /// Reads the list, then every sound, four at a time.
        internal void Begin()
        {
            var text = all.Host.Text("sfx/index.json");
            if (text == null) return;
            var sounds = JObject.Parse(text)["sounds"].ToObject<Dictionary<string, string[]>>();
            listed = sounds.Count;
            // The stings are tiny and play the moment a shift starts, so they come first.
            var jobs = new Queue<(string name, string file)>(sounds.SelectMany(s => s.Value.Select(f => (s.Key, f))).OrderBy(j => j.Key.StartsWith("sting_", StringComparison.Ordinal) ? 0 : 1));
            void Work()
            {
                if (jobs.Count == 0) return;
                var (name, file) = jobs.Dequeue();
                all.Load("sfx/" + file, c =>
                {
                    // A broken file keeps the made-up sound.
                    if (c != null) Add(name, c);
                    Work();
                });
            }
            for (var i = 0; i < 4; i++) Work();
        }
        void Add(string name, Clip c)
        {
            if (!clips.TryGetValue(name, out var list)) clips[name] = list = new List<Clip>();
            list.Add(c);
            if (list.Count > 1 || !waiting.TryGetValue(name, out var hopes)) return;
            waiting.Remove(name);
            foreach (var h in hopes) h(c);
        }

        internal bool Has(string name) => clips.ContainsKey(name);
        /// Once the recording is in (never, if there is none).
        internal void When(string name, Action<Clip> then)
        {
            if (clips.TryGetValue(name, out var list)) then(list[0]);
            else if (waiting.TryGetValue(name, out var hopes)) hopes.Add(then);
            else waiting[name] = new List<Action<Clip>> { then };
        }

        /// Which of `n` takes comes next: any but the one just heard.
        internal int NextTake(string name, int n)
        {
            var again = lastTake.TryGetValue(name, out var last) && last < n && n > 1;
            var take = (int)Math.Floor(all.Random() * (again ? n - 1 : n));
            if (again && take >= last) take++;
            return lastTake[name] = take;
        }

        /// Plays one take into `to`. False: the recording isn't there, and the caller makes the sound up.
        /// `pick`: which take, always the same one for one person so their voice never changes.
        internal bool Play(string name, Node to, double loud = 1, double delay = 0, double speed = 1, long? pick = null)
        {
            var desk = all.Sfx.W.Desk;
            if (desk == null || to == null || !clips.TryGetValue(name, out var list)) return false;
            var s = desk.Source();
            s.Clip = list[pick == null ? NextTake(name, list.Count) : (int)(pick.Value % list.Count)];
            s.Speed.Value = speed * (0.96 + all.Random() * 0.08);
            var g = desk.Gain(loud);
            s.To(g).To(to);
            s.Start(desk.Now + delay);
            played.Add(name);
            if (played.Count > 30) played.RemoveAt(0);
            return true;
        }

        /// A recording going round for ever, silent to begin with.
        internal Looped Loop(Clip c, Node to)
        {
            var desk = all.Sfx.W.Desk;
            if (desk == null) return null;
            var s = desk.Source();
            s.Clip = c;
            s.Loop = true;
            var g = desk.Gain(0);
            s.To(g).To(to);
            s.Start();
            return new Looped { Source = s, Gain = g };
        }
    }
    internal sealed class Looped { public Source Source; public Gain Gain; public Panner Place; }
}
