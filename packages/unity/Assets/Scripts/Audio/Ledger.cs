using System;
using System.Collections.Generic;

namespace PaidLeave.GameSound
{
    /// One line for every sound the game plays: what it was, how loud and from which side. So a check can tell which lines had
    /// a real voice and which fell back to the murmur, without hearing anything. Today's game: audio/ledger.ts.
    public sealed class Ledger
    {
        public sealed class Entry
        {
            /// Seconds of game time when it started (none outside a call), and on the picture's clock.
            public double? game;
            public double wall;
            /// clip, mumble, sample, sting or event.
            public string kind, speaker, text, key, slot, actor, bus;
            public double? gain, seconds;
            public V3? at;
            /// Degrees clockwise from straight ahead: 90 is right.
            public double? bearing, distance;
            public string side;
            public bool? muffled;
        }
        const int Max = 2000;
        readonly Engine all;
        readonly List<Entry> ring = new List<Entry>();
        V3 ear = new V3(0, 1.6, 0), fwd = new V3(0, 0, -1);
        double callStart = double.NegativeInfinity;
        /// The world's clock.
        public Func<double?> Clock = () => null;

        public Ledger(Engine all) => this.all = all;
        public void Listener(V3 pos, V3 forward) => (ear, fwd) = (pos, forward);

        public (double bearing, string side, double distance) Bearing(V3 at)
        {
            double dx = at.x - ear.x, dz = at.z - ear.z;
            var a = Math.Atan2(dx, -dz) - Math.Atan2(fwd.x, -fwd.z);
            var deg = V3.Round((a * 180 / Math.PI + 720) % 360);
            if (deg == 360) deg = 0;
            var side = deg <= 45 || deg >= 315 ? "ahead" : deg < 135 ? "right" : deg <= 225 ? "behind" : "left";
            return (deg, side, V3.Round(V3.Hypot(dx, dz) * 10) / 10);
        }
        static double Cents(double n) => V3.Round(n * 100) / 100;

        internal void Note(Entry e)
        {
            var t = Clock();
            e.game = t == null ? null : (double?)Cents(t.Value);
            e.wall = all.Wall;
            if (e.at is { } at)
            {
                e.at = at = new V3(Cents(at.x), Cents(at.y), Cents(at.z));
                (e.bearing, e.side, e.distance) = Bearing(at);
            }
            if (e.gain != null) e.gain = V3.Round(e.gain.Value * 1000) / 1000;
            ring.Add(e);
            if (ring.Count > Max) ring.RemoveRange(0, ring.Count - Max);
        }

        /// The short form (`clip:officer/key`, `mumble:driver`, `shot`).
        public static string Short(Entry e) =>
            e.kind == "clip" ? $"clip:{e.speaker}/{e.key}" : e.kind == "mumble" || e.kind == "sting" ? $"{e.kind}:{e.speaker}" : e.speaker;

        /// The start of a call: `Sum` counts from here.
        public void MarkCall() => callStart = all.Wall;
        public IReadOnlyList<Entry> Entries => ring;
        public void Clear() => ring.Clear();

        public sealed class Summary
        {
            public sealed class Count { public int real, fallback; }
            public sealed class Missing { public string speaker, text, kind; }
            public readonly Dictionary<string, Count> speakers = new Dictionary<string, Count>();
            public int real, fallback;
            public readonly List<Missing> fallbacks = new List<Missing>();
        }
        /// Lines with a real voice against lines that fell back, for each speaker, since this call began.
        public Summary Sum(double? since = null)
        {
            var from = since ?? callStart;
            var sum = new Summary();
            foreach (var e in ring)
            {
                if (e.wall < from || e.kind != "clip" && e.kind != "mumble") continue;
                if (!sum.speakers.TryGetValue(e.speaker, out var s)) sum.speakers[e.speaker] = s = new Summary.Count();
                if (e.kind == "clip") { s.real++; sum.real++; continue; }
                s.fallback++;
                sum.fallback++;
                sum.fallbacks.Add(new Summary.Missing { speaker = e.speaker, text = e.text ?? "", kind = e.kind });
            }
            return sum;
        }
        /// The developer menu's line.
        public string VoicesLine()
        {
            var s = Sum();
            if (s.real == 0 && s.fallback == 0) return "Voices this call: nothing said yet.";
            var head = $"Voices this call: {s.real} real, {s.fallback} murmur.";
            if (s.fallback == 0) return head;
            var last = s.fallbacks.GetRange(Math.Max(0, s.fallbacks.Count - 8), Math.Min(8, s.fallbacks.Count));
            var list = string.Join("; ", last.ConvertAll(f => $"{f.speaker}: \"{f.text}\""));
            return $"{head} No clip for: {list}{(s.fallbacks.Count > 8 ? " (and more)" : "")}. Tell Claude.";
        }
    }
}
