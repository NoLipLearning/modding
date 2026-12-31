using System;
using System.Collections.Generic;

namespace PaidLeave.GameSound
{
    /// What the lips do on a sound: nothing special, spread (E), rounded (O), shut (M, B, P), lip to teeth (F, V).
    public enum Lip { Plain, Wide, Round, Shut, Teeth }

    /// What a mouth should be doing now: the line's sounds and how far into them it is, or only how loud.
    public struct Speaking { public LipTrack Track; public double At, Rough, Rate; }

    /// The mouths of everybody who is saying something. Today's game: audio/mouthTrack.ts.
    public sealed class Mouths
    {
        /// Officers have no slot of their own: whichever of them spoke last has this mouth.
        public const string Officer = "officer";
        /// How wide and how tall each of `Lip` makes the mouth.
        public static readonly double[] LipW = { 1, 1.14, 0.5, 1, 0.92 }, LipH = { 1, 0.8, 1.35, 1, 0.7 };
        /// `Read` gives an opening and a lip shape in one number.
        public static (int open, Lip lips) Shape(int v) => (v & 3, (Lip)(v >> 2));
        /// A picture takes a moment to reach the screen, so the mouth is drawn for slightly later than now.
        const double Ahead = 0.025;

        /// How far open, 0 to 3, by the loudness of a short window of the voice.
        public static int Step(float[] pcm, double hz, double at)
        {
            var start = (int)Math.Max(0, Math.Floor((at - 0.026) * hz));
            var end = (int)Math.Min(pcm.Length, Math.Ceiling((at + 0.034) * hz));
            double energy = 0;
            var n = 0;
            for (var i = start; i < end; i += 8) { double x = pcm[i]; energy += x * x; n++; }
            var rms = Math.Sqrt(energy / Math.Max(1, n));
            return rms < 0.009 ? 0 : rms < 0.038 ? 1 : rms < 0.095 ? 2 : 3;
        }

        /// The letters of a line as the sounds a mouth shows, so many of each as it takes to say.
        public static List<(Lip lips, int open)> LipsOf(string text)
        {
            var all = new List<(Lip, int)>();
            void Say(Lip lips, int open, int n) { for (var i = 0; i < n; i++) all.Add((lips, open)); }
            var s = text.ToLowerInvariant();
            for (var i = 0; i < s.Length; i++)
            {
                var c = s[i];
                switch (i + 1 < s.Length ? s.Substring(i, 2) : "")
                {
                    case "oo": case "ou": case "ow": case "wh": Say(Lip.Round, 2, 3); i++; continue;
                    case "ee": case "ea": case "ie": case "ey": case "ay": case "ai": Say(Lip.Wide, 2, 3); i++; continue;
                }
                if (c == 'a') Say(Lip.Plain, 3, 2);
                else if (c == 'e' || c == 'i') Say(Lip.Wide, 2, 2);
                else if (c == 'o' || c == 'u' || c == 'w') Say(Lip.Round, 2, 2);
                else if (c == 'm' || c == 'b' || c == 'p') Say(Lip.Shut, 0, 2);
                else if (c == 'f' || c == 'v') Say(Lip.Teeth, 1, 2);
                else if (c >= 'a' && c <= 'z') Say("szty".IndexOf(c) >= 0 ? Lip.Wide : Lip.Plain, 1, 1);
                else if (",.?!".IndexOf(c) >= 0) Say(Lip.Shut, 0, 4);
                else if (c == ' ') Say(Lip.Plain, 0, 1);
                else if (c >= '0' && c <= '9') Say(Lip.Wide, 2, 4);
            }
            return all;
        }

        sealed class Line { public LipTrack Track; public Func<double> At; public Func<int> Now; public double Rate = 1; }
        readonly Dictionary<string, Line> lines = new Dictionary<string, Line>();
        readonly Lips lips;
        public Mouths(Lips lips) => this.lips = lips;

        /// Somebody starts on a recording: the part of `pcm` from `from`, `length` seconds long, `rate` times as fast. `key`: its
        /// name, so its mouth is only worked out once (null: loudness alone). `late`: seconds of the line that are gone already.
        /// `began`: when it starts on `clock`. What comes back shuts the mouth.
        internal Action Start(string slot, Func<double> clock, float[] pcm, double hz, double from, double length, double rate, string text, string key, double late, double began)
        {
            var shape = LipsOf(text);
            var steps = new byte[(int)Math.Ceiling(length * 50) + 1];
            for (var i = 0; i < steps.Length; i++) steps[i] = (byte)Step(pcm, hz, from + i / 50.0);
            var line = new Line { Rate = rate, At = () => late + (clock() - began + Ahead) * rate };
            line.Now = () =>
            {
                var gone = (clock() - began) * rate;
                if (!(gone >= 0 && gone < length)) return 0;
                var i = (int)V3.Round(gone * 50);
                var open = i < steps.Length ? steps[i] : 0;
                var at = (int)Math.Floor(gone / length * shape.Count);
                // The sound says how loud, the words say what shape: lips meet on an M however loud it is.
                if (at >= shape.Count || open == 0) return open;
                return shape[at].lips == Lip.Shut ? 0 : open + (int)shape[at].lips * 4;
            };
            if (key != null)
            {
                // The whole line, even when it is joined part way: the words only fit all of it.
                var a = (int)Math.Min(pcm.Length, Math.Max(0, Math.Floor((from - late) * hz)));
                var b = (int)Math.Min(pcm.Length, Math.Ceiling((from + length) * hz));
                lips.For(key, text, pcm, a, Math.Max(0, b - a), hz, 0, t => line.Track = t);
            }
            return Hold(slot, line);
        }
        /// A line with no recording yet: the mouth goes by its letters.
        internal Action Mime(string slot, string text, double seconds, Func<double> clock)
        {
            var shape = LipsOf(text);
            var began = clock();
            var line = new Line { At = () => clock() - began + Ahead };
            line.Now = () =>
            {
                var at = Math.Floor((clock() - began) / seconds * shape.Count);
                if (!(at >= 0 && at < shape.Count)) return 0;
                var (lip, open) = shape[(int)at];
                return open == 0 ? 0 : open + (int)lip * 4;
            };
            var key = text + "|" + seconds.ToString("F1", System.Globalization.CultureInfo.InvariantCulture);
            lips.For(key, text, null, 0, 0, 0, seconds, t => line.Track = t);
            return Hold(slot, line);
        }
        Action Hold(string slot, Line line)
        {
            lines[slot] = line;
            return () => { if (lines.TryGetValue(slot, out var l) && l == line) lines.Remove(slot); };
        }

        public IEnumerable<string> Slots => lines.Keys;
        /// The line this person is in the middle of; null: none.
        public Speaking? Speaking(string slot) => lines.TryGetValue(slot, out var l)
            ? new Speaking { Track = l.Track, Rate = l.Rate, At = l.At(), Rough = l.Track != null ? 0 : (l.Now() & 3) / 3.0 } : (Speaking?)null;
        public int Read(string slot) => lines.TryGetValue(slot, out var l) ? l.Now() : 0;
        internal void Clear() => lines.Clear();
    }
}
