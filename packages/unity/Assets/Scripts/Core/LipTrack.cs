using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// One sound of a line, and when it is heard.
    public struct Phone { public string p; public double from, to; }

    /// What each sound looks like to `LipSync`, learned from the game's own voices (lipModel.json), and the sounds of each word
    /// (lipWords.json).
    public sealed class LipSounds
    {
        public readonly string[] phones;
        public readonly double[][][] mean, inv;
        public readonly double[][] det;
        public readonly Dictionary<string, string> words = new Dictionary<string, string>(StringComparer.Ordinal);

        public LipSounds(string model, string words)
        {
            var m = (Table<object>)Json.Read(model);
            phones = All(m["phones"], x => (string)x);
            mean = All(m["mean"], x => All(x, Row));
            inv = All(m["inv"], x => All(x, Row));
            det = All(m["det"], Row);
            foreach (var (word, sounds) in ((Table<object>)Json.Read(words)).Entries()) this.words[word] = (string)sounds;
        }
        static T[] All<T>(object list, Func<object, T> to) => ((List<object>)list).Select(to).ToArray();
        static double[] Row(object list) => All(list, x => (double)x);
    }

    /// How the mouth moves through a line, 100 steps a second.
    public sealed class LipTrack
    {
        public int n;
        /// `jaw`: how far it drops, from the vowels and the loudness. `open`: lips apart.
        public float[] jaw, open, wide, round;
        /// `shut`: lips pressed together (M, B, P). `bite`: bottom lip under the top teeth (F, V). `teeth`: together (S, Z, T, SH).
        /// `tongue`: up behind the teeth (L, TH, N).
        public float[] shut, bite, teeth, tongue, loud;
        public List<Phone> phones;
        /// The syllables leaned on: when, and how hard (0 to 1).
        public List<(double t, double k)> beats = new List<(double, double)>();

        /// As the browser game writes it down: JSON, every number in full.
        public string Text()
        {
            var b = new StringBuilder(n * 160);
            void Number(double x) => b.Append(Js.IsFinite(x) ? Js.Str(x) : "null");
            void Row(string name, float[] a)
            {
                b.Append(",\"").Append(name).Append("\":[");
                for (var i = 0; i < a.Length; i++) { if (i > 0) b.Append(','); Number(a[i]); }
                b.Append(']');
            }
            b.Append("{\"n\":").Append(Js.Str((double)n));
            Row("jaw", jaw); Row("open", open); Row("wide", wide); Row("round", round); Row("shut", shut);
            Row("bite", bite); Row("teeth", teeth); Row("tongue", tongue); Row("loud", loud);
            b.Append(",\"phones\":[");
            for (var i = 0; i < phones.Count; i++)
            {
                b.Append(i > 0 ? ",{\"p\":\"" : "{\"p\":\"").Append(phones[i].p).Append("\",\"from\":");
                Number(phones[i].from);
                b.Append(",\"to\":");
                Number(phones[i].to);
                b.Append('}');
            }
            b.Append("],\"beats\":[");
            for (var i = 0; i < beats.Count; i++)
            {
                b.Append(i > 0 ? ",{\"t\":" : "{\"t\":");
                Number(beats[i].t);
                b.Append(",\"k\":");
                Number(beats[i].k);
                b.Append('}');
            }
            return b.Append("]}").ToString();
        }
    }

    /// Lip sync from the recording itself: C#'s own audio/lipSync.ts, with the same numbers.
    /// The words say which sounds are coming, the recording says when. Doubles where JavaScript has its ordinary numbers, floats
    /// where it has a Float32Array: a float is always widened before anything is worked out with it.
    /// Knows nothing about Unity; tools/unity/jobs/check.mjs holds it against the original.
    public static class LipSync
    {
        const int Hz = 16000, Win = 512, Hop = 160, Bands = 24, Ceps = 13;
        const RegexOptions Plain = RegexOptions.CultureInvariant;

        // ---- What the recording sounds like ----

        static double Mel(double f) => 1127 * Log(1 + f / 700);
        static readonly (int i, double w)[][] filters = Filters();
        static (int, double)[][] Filters()
        {
            double lo = Mel(100), hi = Mel(7600);
            double C(int k) => lo + (hi - lo) * k / (Bands + 1);
            var all = new (int, double)[Bands][];
            for (var b = 0; b < Bands; b++)
            {
                var row = new List<(int, double)>();
                for (var i = 1; i < Win / 2; i++)
                {
                    var m = Mel((double)(i * Hz) / Win);
                    var w = Math.Min((m - C(b)) / (C(b + 1) - C(b)), (C(b + 2) - m) / (C(b + 2) - C(b + 1)));
                    if (w > 0) row.Add((i, w));
                }
                all[b] = row.ToArray();
            }
            return all;
        }
        static readonly double[] hann = Enumerable.Range(0, 400).Select(i => 0.54 - 0.46 * V8.Cos(2 * Math.PI * i / 399)).ToArray();
        static readonly double[][] cosines = Enumerable.Range(0, Ceps).Select(k => Enumerable.Range(0, Bands).Select(b => V8.Cos(Math.PI * k * (b + 0.5) / Bands)).ToArray()).ToArray();
        /// The turns of `Fft`, for each length one after another: the browser works them out anew each time.
        static readonly (double c, double s)[] turns = Turns();
        static (double, double)[] Turns()
        {
            var all = new List<(double, double)>();
            for (var len = 2; len <= Win; len <<= 1)
                for (var k = 0; k < len / 2; k++) all.Add((V8.Cos(-2 * Math.PI / len * k), V8.Sin(-2 * Math.PI / len * k)));
            return all.ToArray();
        }

        static void Fft(double[] re, double[] im)
        {
            var n = re.Length;
            for (int i = 1, j = 0; i < n; i++)
            {
                var bit = n >> 1;
                for (; (j & bit) != 0; bit >>= 1) j ^= bit;
                j ^= bit;
                if (i >= j) continue;
                (re[i], re[j]) = (re[j], re[i]);
                (im[i], im[j]) = (im[j], im[i]);
            }
            var at = 0;
            for (var len = 2; len <= n; len <<= 1)
                for (var k = 0; k < len / 2; k++)
                {
                    var (c, s) = turns[at++];
                    for (var i = k; i < n; i += len)
                    {
                        var j = i + len / 2;
                        double x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c;
                        re[j] = re[i] - x;
                        im[j] = im[i] - y;
                        re[i] = re[i] + x;
                        im[i] = im[i] + y;
                    }
                }
        }

        static float[] To16k(float[] pcm, double hz)
        {
            if (hz == Hz) return pcm;
            var r = hz / Hz;
            var to = new float[(int)Math.Floor(pcm.Length / r)];
            for (var i = 0; i < to.Length; i++)
            {
                double a = i * r, b = a + r, s = 0, w = 0;
                for (var j = (int)Math.Floor(a); j < b && j < pcm.Length; j++)
                {
                    var k = Math.Min(j + 1, b) - Math.Max(j, a);
                    s += pcm[j] * k;
                    w += k;
                }
                to[i] = (float)(s / (w == 0 ? 1 : w));
            }
            return to;
        }

        /// What each hundredth of a second sounds like, evened out for the speaker, and how loud it is.
        public static (double[][] rows, float[] loud) Features(float[] pcm, double hz)
        {
            var x = To16k(pcm, hz);
            var n = Math.Max(1, (int)Math.Floor((x.Length - 1) / (double)Hop));
            var cep = new double[n][];
            var loud = new float[n];
            double[] re = new double[Win], im = new double[Win];
            double X(int i) => i >= 0 && i < x.Length ? x[i] : 0;
            double peak = -99;
            for (var f = 0; f < n; f++)
            {
                Array.Clear(re, 0, Win);
                Array.Clear(im, 0, Win);
                double e = 0;
                var at = f * Hop - 200;
                for (var i = 0; i < 400; i++)
                {
                    var v = X(at + i);
                    e += v * v;
                    re[i] = (v - 0.95 * X(at + i - 1)) * hann[i];
                }
                loud[f] = (float)Math.Sqrt(e / 400);
                Fft(re, im);
                var c = cep[f] = new double[Ceps];
                for (var b = 0; b < Bands; b++)
                {
                    var s = 1e-7;
                    foreach (var (i, w) in filters[b]) s += w * (re[i] * re[i] + im[i] * im[i]);
                    var l = Log(s);
                    for (var k = 0; k < Ceps; k++) c[k] += l * cosines[k][b];
                }
                // The first number is plain loudness, kept against the loudest moment of the line.
                c[0] /= Bands;
                peak = Math.Max(peak, c[0]);
            }
            var mean = new double[Ceps];
            var voiced = 0;
            foreach (var c in cep)
            {
                if (!(c[0] > peak - 5)) continue;
                voiced++;
                for (var k = 1; k < Ceps; k++) mean[k] += c[k];
            }
            foreach (var c in cep)
                for (var k = 0; k < Ceps; k++) c[k] = k > 0 ? c[k] - mean[k] / voiced : Math.Max(-9, c[k] - peak);
            var rows = new double[n][];
            for (var f = 0; f < n; f++)
            {
                var r = rows[f] = new double[Ceps * 2];
                Array.Copy(cep[f], r, Ceps);
                double[] a = cep[Math.Max(0, f - 2)], b = cep[Math.Min(n - 1, f + 2)];
                for (var k = 0; k < Ceps; k++) r[Ceps + k] = b[k] - a[k];
            }
            return (rows, loud);
        }

        // ---- What the words sound like ----

        /// How well a scream fits any loud sound: worse than a clear word, better than a wrong one.
        const double Yell = -60;
        static readonly HashSet<string> vowels = Set("AA AE AH AO AW AY EH ER EY IH IY OW OY UH UW");
        static HashSet<string> Set(string s) => new HashSet<string>(s.Split(' '), StringComparer.Ordinal);
        static bool Open(string p) => p.Length > 0 && "AEIOU".IndexOf(p[0]) >= 0;

        static readonly (Regex re, string to)[] rules = new[]
        {
            ("tch", "CH"), ("ch", "CH"), ("sh", "SH"), ("th", "TH"), ("ph", "F"), ("wh", "W"), ("ck", "K"), ("ng", "NG"),
            ("igh", "AY"), ("kn", "N"), ("wr", "R"), ("qu", "K W"), ("oo", "UW"), ("(ee|ea|ie)", "IY"), ("(ay|ai|ey)", "EY"),
            ("(oi|oy)", "OY"), ("(ou|ow)", "AW"), ("oa", "OW"), ("(au|aw)", "AO"), ("(er|ir|ur)", "ER"), ("ar", "AA R"), ("or", "AO R"),
            (@"([bcdfglmnprstz])\1", "="), ("a+(?=h)", "AA"), ("a(?=[^aeiou]e$)", "EY"), ("i(?=[^aeiou]e$)", "AY"),
            ("o(?=[^aeiou]e$)", "OW"), ("u(?=[^aeiou]e$)", "UW"), ("e$", ""), ("y$", "IY"), ("o$", "OW"), ("i$", "AY"),
            ("c(?=[eiy])", "S"), ("a+", "AE"), ("e+", "EH"), ("i", "IH"), ("o+", "AA"), ("u+", "AH"), ("b", "B"), ("c", "K"), ("d", "D"),
            ("f", "F"), ("g", "G"), ("h(?=[aeiou])", "HH"), ("h", ""), ("j", "JH"), ("k", "K"), ("l", "L"), ("m", "M"), ("n", "N"), ("p", "P"),
            ("q", "K"), ("r", "R"), ("s", "S"), ("t", "T"), ("v", "V"), ("w", "W"), ("x", "K S"), ("y", "Y"), ("z", "Z"), (".", ""),
        }.Select(r => (new Regex("^" + r.Item1, Plain), r.Item2)).ToArray();

        /// Spelling to sounds for a word the word list does not have. Rough, but the mouth only needs the shape.
        public static string[] Spell(string s)
        {
            var all = new List<string>();
            while (s != "")
                foreach (var (re, to) in rules)
                {
                    var m = re.Match(s);
                    if (!m.Success) continue;
                    if (to != "=" && to != "") all.AddRange(to.Split(' '));
                    s = s.Substring(to == "=" ? 1 : m.Length);
                    break;
                }
            return all.ToArray();
        }

        static readonly Regex aside = new Regex(@"\*[^*]*\*", Plain), word = new Regex("[a-z']+", Plain), held = new Regex(@"([aeiou])\1+", Plain),
            screamed = new Regex(@"([aeiou])\1\1", Plain), twice = new Regex(@"([a-z])\1+", Plain), gh = new Regex("g+h*$", Plain), onlyA = new Regex("^a+$", Plain),
            breath = new Regex("[,.;:?!]+", Plain);

        public static List<string[]> SoundsOf(string text, Dictionary<string, string> dict)
        {
            var all = new List<string[]>();
            foreach (Match found in word.Matches(aside.Replace(text.ToLowerInvariant().Replace('’', '\''), " ")))
            {
                var w = found.Value.Trim('\'');
                if (w == "") continue;
                // "AAAAGH", "nooooo": a vowel that is screamed, marked "!" because it can last and sound like anything.
                if (screamed.IsMatch(w))
                {
                    var brief = gh.Replace(twice.Replace(w, "$1"), "");
                    var said = onlyA.IsMatch(brief) ? new[] { "AA" } : dict.TryGetValue(brief, out var known) ? known.Split(' ') : Spell(brief);
                    // The longer it is spelled, the longer it is held: at least 0.15 s for each letter.
                    var many = held.Matches(w).Cast<Match>().Max(v => v.Length) * 5;
                    all.Add(said.SelectMany(p => vowels.Contains(p) ? Enumerable.Repeat(p + "!", many) : new[] { p }).ToArray());
                }
                else all.Add(dict.TryGetValue(w, out var sounds) && sounds != "" ? sounds.Split(' ') : Spell(w));
            }
            return all;
        }

        // ---- Which sound is when ----

        static readonly HashSet<string> quiet = Set("P B T D K G CH JH HH F TH"), quick = Set("P B T D K G CH JH");
        static double Top(float[] loud, int of)
        {
            var sorted = (float[])loud.Clone();
            Array.Sort(sorted);
            double top = sorted[sorted.Length - 1 - (int)Math.Floor(of * 0.08)];
            return top == 0 ? 1 : top;
        }

        /// Lays the sounds of the words along the recording: the best path through every hundredth of a second.
        public static List<Phone> Align(double[][] rows, List<string[]> words, LipSounds m, float[] loud)
        {
            var id = new Dictionary<string, int>(StringComparer.Ordinal);
            for (var i = 0; i < m.phones.Length; i++) id[m.phones[i]] = i;
            var sil = id["SIL"];
            // A held scream that does not fit in the clip is not held.
            if (words.Sum(w => w.Length) * 3 > rows.Length * 0.8)
                words = new List<string[]>(words.Select(w => w.Where((p, i) => !p.EndsWith("!", StringComparison.Ordinal) || i == 0 || p != w[i - 1]).ToArray()));
            // Every sound is three states; a pause may sit between words or be skipped.
            List<int> seq = new List<int>(), st = new List<int>();
            var from = new List<int[]>();
            var yell = new List<bool>();
            int Add(int p, int[] enter, bool yelled = false)
            {
                for (var s = 0; s < 3; s++)
                {
                    yell.Add(yelled);
                    from.Add(s > 0 ? new[] { seq.Count - 1 } : enter);
                    seq.Add(p);
                    st.Add(s);
                }
                return seq.Count - 1;
            }
            var ends = new[] { Add(sil, new int[0]) };
            var starts = new List<int> { 0 };
            for (var i = 0; i < words.Count; i++)
            {
                for (var j = 0; j < words[i].Length; j++)
                {
                    var p = words[i][j];
                    if (i == 0 && j == 0) starts.Add(seq.Count);
                    ends = new[] { Add(id.TryGetValue(p.Replace("!", ""), out var known) ? known : sil, ends, p.EndsWith("!", StringComparison.Ordinal)) };
                }
                ends = new[] { ends[0], Add(sil, ends) };
            }
            int S = seq.Count, T = rows.Length;
            var back = new int[S * T];
            var a = new double[S];
            for (var i = 0; i < S; i++) a[i] = -1e30;
            // A word cannot be said in silence, and a pause is not loud: both keep a sentence break in its place.
            var top = Top(loud, loud.Length);
            var hush = seq.Select(p => m.phones[p] == "SIL" ? 0 : quiet.Contains(m.phones[p]) ? 1 : 2).ToArray();
            // Nobody holds a T for half a second: a long scream belongs to its vowel.
            var hold = seq.Select(p => quick.Contains(m.phones[p]) ? 4 : 0.35).ToArray();
            double[][] mu = new double[S][], iv = new double[S][];
            var det = new double[S];
            for (var i = 0; i < S; i++) (mu[i], iv[i], det[i]) = (m.mean[seq[i]][st[i]], m.inv[seq[i]][st[i]], m.det[seq[i]][st[i]]);
            double Score(int s, int t)
            {
                double[] r = rows[t], mean = mu[s], inv = iv[s];
                var d = det[s];
                for (var k = 0; k < r.Length; k++)
                {
                    var z = r[k] - mean[k];
                    d -= z * z * inv[k];
                }
                d = Math.Max(d, yell[s] ? Yell : -140);
                var l = loud[t] / top;
                if (hush[s] == 0) d -= l > 0.2 ? 30 : 0;
                else if (l < 0.03) d -= hush[s] * 14;
                return d;
            }
            foreach (var i in starts) a[i] = Score(i, 0);
            var next = new double[S];
            for (var t = 1; t < T; t++)
            {
                for (var i = 0; i < S; i++)
                {
                    var best = a[i] - hold[i];
                    var w = i;
                    foreach (var f in from[i])
                        if (a[f] - 1.2 > best)
                        {
                            best = a[f] - 1.2;
                            w = f;
                        }
                    next[i] = best < -1e29 ? -1e30 : best + Score(i, t);
                    back[t * S + i] = w;
                }
                (a, next) = (next, a);
            }
            var at = ends[0];
            foreach (var y in ends) if (a[y] > a[at]) at = y;
            var states = new int[T];
            for (var t = T - 1; t >= 0; t--)
            {
                states[t] = at;
                at = back[t * S + at];
            }
            var phones = new List<Phone>();
            for (var t = 0; t < T; t++)
            {
                var same = t > 0 && states[t] / 3 == states[t - 1] / 3;
                var from0 = same ? phones[phones.Count - 1].from : t / 100.0;
                if (same) phones.RemoveAt(phones.Count - 1);
                phones.Add(new Phone { p = m.phones[seq[states[t]]], from = from0, to = (t + 1) / 100.0 });
            }
            return phones;
        }

        // ---- What the mouth does for it ----

        /// The mouth for each sound: jaw, lips apart, wide, round, and how firmly it insists on them.
        static readonly Dictionary<string, double[]> mouths = new Dictionary<string, double[]>(StringComparer.Ordinal)
        {
            ["SIL"] = new[] { 0, 0, 0, 0, 0.5 },
            ["AA"] = new[] { 1.0, 1, 0, 0, 1 },
            ["AE"] = new[] { 0.85, 0.9, 0.55, 0, 1 },
            ["AH"] = new[] { 0.55, 0.62, 0.05, 0, 0.7 },
            ["AO"] = new[] { 0.8, 0.85, 0, 0.6, 1 },
            ["EH"] = new[] { 0.55, 0.65, 0.45, 0, 0.9 },
            ["ER"] = new[] { 0.32, 0.45, 0, 0.5, 0.9 },
            ["IH"] = new[] { 0.3, 0.45, 0.5, 0, 0.7 },
            ["IY"] = new[] { 0.18, 0.42, 1, 0, 1 },
            ["UH"] = new[] { 0.3, 0.42, 0, 0.6, 0.8 },
            ["UW"] = new[] { 0.18, 0.32, 0, 1, 1.1 },
            ["B"] = new[] { 0.1, 0, 0, 0, 1 },
            ["P"] = new[] { 0.1, 0, 0, 0, 1 },
            ["M"] = new[] { 0.1, 0, 0, 0, 1 },
            ["F"] = new[] { 0.12, 0.22, 0.15, 0, 1 },
            ["V"] = new[] { 0.12, 0.22, 0.15, 0, 1 },
            ["W"] = new[] { 0.12, 0.2, 0, 1, 1.2 },
            ["R"] = new[] { 0.2, 0.32, 0, 0.55, 0.7 },
            ["L"] = new[] { 0.35, 0.45, 0.2, 0, 0.45 },
            ["TH"] = new[] { 0.22, 0.35, 0.2, 0, 0.7 },
            ["DH"] = new[] { 0.22, 0.35, 0.15, 0, 0.5 },
            ["S"] = new[] { 0.06, 0.3, 0.55, 0, 0.8 },
            ["Z"] = new[] { 0.06, 0.3, 0.55, 0, 0.8 },
            ["SH"] = new[] { 0.08, 0.36, 0, 0.75, 1 },
            ["ZH"] = new[] { 0.08, 0.36, 0, 0.75, 1 },
            ["CH"] = new[] { 0.08, 0.36, 0, 0.7, 1 },
            ["JH"] = new[] { 0.08, 0.36, 0, 0.6, 1 },
            ["T"] = new[] { 0.14, 0.32, 0.3, 0, 0.4 },
            ["D"] = new[] { 0.16, 0.32, 0.25, 0, 0.4 },
            ["N"] = new[] { 0.18, 0.32, 0.25, 0, 0.4 },
            ["K"] = new[] { 0.25, 0.4, 0.1, 0, 0.25 },
            ["G"] = new[] { 0.25, 0.4, 0.1, 0, 0.25 },
            ["NG"] = new[] { 0.25, 0.38, 0.1, 0, 0.3 },
            ["HH"] = new[] { 0.35, 0.45, 0, 0, 0.12 },
            ["Y"] = new[] { 0.18, 0.36, 0.8, 0, 0.8 },
        };
        /// Vowels that slide from one shape to another.
        static readonly Dictionary<string, (string, string)> glides = new Dictionary<string, (string, string)>(StringComparer.Ordinal)
        {
            ["AY"] = ("AA", "IY"), ["AW"] = ("AA", "UW"), ["OY"] = ("AO", "IY"), ["EY"] = ("EH", "IY"), ["OW"] = ("AO", "UW"),
        };
        static readonly HashSet<string> shuts = Set("M B P"), bites = Set("F V"), hisses = Set("S Z SH ZH CH JH T"), licks = Set("L TH DH N");

        static float[] Blur(float[] a, double sigma)
        {
            var r = (int)Math.Ceiling(sigma * 3);
            var w = new double[2 * r + 1];
            double sum = 0;
            for (var i = 0; i < w.Length; i++)
            {
                var x = (i - r) / sigma;
                sum += w[i] = V8.Exp(-(x * x) / 2);
            }
            var to = new float[a.Length];
            for (var i = 0; i < a.Length; i++)
            {
                double s = 0;
                for (var j = -r; j <= r; j++) s += a[Math.Max(0, Math.Min(a.Length - 1, i + j))] * w[j + r];
                to[i] = (float)(s / sum);
            }
            return to;
        }
        static float[] Each(float[] a, Func<double, double> to) => Array.ConvertAll(a, v => (float)to(v));

        public static LipTrack Shape(List<Phone> phones, float[] loudIn)
        {
            var n = loudIn.Length + 25; // room to close after the last word
            var raw = new float[n];
            loudIn.CopyTo(raw, 0);
            var loud = Blur(raw, 2.5);
            var top = Top(loud, loudIn.Length);
            var num = new[] { new float[n], new float[n], new float[n], new float[n] };
            var den = new float[n];
            for (var i = 0; i < n; i++) den[i] = 0.02f;
            void Lay(double[] s, double a, double b)
            {
                double mid = (a + b) / 2, half = Math.Max(0.025, (b - a) / 2);
                // Lips start for a sound before it is heard and linger less after it.
                for (var f = Math.Max(0, (int)Math.Floor((a - 0.16) * 100)); f < Math.Min(n, (b + 0.13) * 100); f++)
                {
                    var d = f / 100.0 - mid;
                    var over = Math.Max(0, Math.Abs(d) - half * 0.55) / (d < 0 ? 0.052 : 0.04);
                    var w = s[4] * V8.Exp(-over * over);
                    den[f] = (float)(den[f] + w);
                    for (var k = 0; k < 4; k++) num[k][f] = (float)(num[k][f] + w * s[k]);
                }
            }
            foreach (var q in phones)
                if (glides.TryGetValue(q.p, out var g))
                {
                    var cut = q.from + (q.to - q.from) * 0.55;
                    Lay(mouths[g.Item1], q.from, cut);
                    var e = mouths[g.Item2];
                    Lay(new[] { e[0], e[1], e[2] * 0.8, e[3] * 0.8, 0.8 }, cut, q.to);
                }
                else Lay(mouths.TryGetValue(q.p, out var mouth) ? mouth : mouths["AH"], q.from, q.to);
            for (var k = 0; k < 4; k++)
            {
                for (var i = 0; i < n; i++) num[k][i] = (float)((double)num[k][i] / den[i]);
                num[k] = Blur(num[k], k > 0 ? 2.2 : 3);
            }
            float[] Gate(HashSet<string> which, double lead, double lag, double soft)
            {
                var a = new float[n];
                foreach (var q in phones)
                    if (which.Contains(q.p))
                        for (var f = (int)Math.Max(0, Js.Round((q.from - lead) * 100)); f <= Math.Min(n - 1, Js.Round((q.to + lag) * 100)); f++) a[f] = 1;
                return Blur(a, soft);
            }
            var t = new LipTrack
            {
                n = n, wide = num[2], round = num[3], phones = phones,
                shut = Each(Gate(shuts, 0.03, 0.008, 2.5), v => Math.Min(1, v * 1.25)),
                bite = Each(Gate(bites, 0.025, 0.01, 2.4), v => Math.Min(1, v * 1.2)),
                teeth = Gate(hisses, 0, 0, 2),
                tongue = Gate(licks, 0.01, 0.01, 2),
                loud = Each(loud, v => Math.Min(1.25, v / top)),
            };
            float[] jaw = num[0], open = num[1];
            for (var i = 0; i < n; i++)
            {
                var l = Math.Min(1.25, loud[i] / top);
                // Loud vowels swing the jaw; quiet ones barely move it.
                jaw[i] = (float)(jaw[i] * (0.35 + 0.75 * l) * (1 - 0.75 * t.shut[i]));
                open[i] = (float)(open[i] * (0.55 + 0.5 * l) * (1 - (double)t.shut[i]));
            }
            // The jaw is heavy: it is on its way before the sound and never stops dead.
            t.jaw = Blur(jaw, 2.4);
            t.open = Blur(open, 1.3);
            var said = new List<(double t, double k)>();
            foreach (var q in phones)
            {
                if (!vowels.Contains(q.p)) continue;
                double e = 0, takes = q.to - q.from;
                for (var f = (int)Js.Round(q.from * 100); f < q.to * 100; f++) e = Math.Max(e, f < n ? loud[f] : 0);
                said.Add(((q.from + q.to) / 2 - takes * 0.2, Math.Min(1, e / top * (0.55 + Math.Min(0.3, takes) * 2.2))));
            }
            foreach (var v in said)
                if (v.k > 0.55 && said.All(o => !(Math.Abs(o.t - v.t) < 0.42) || o.k <= v.k)) t.beats.Add(v);
            return t;
        }

        // ---- A whole line ----

        public static LipTrack Heard(float[] pcm, double hz, string text, LipSounds m)
        {
            var (rows, loud) = Features(pcm, hz);
            var words = SoundsOf(text, m.words);
            return Shape(words.Count > 0 ? Align(rows, words, m, loud) : new List<Phone>(), loud);
        }

        /// A line nobody has recorded yet (`mimed` in audio/lipWorker.ts): vowels longer than consonants, a breath at each comma.
        public static LipTrack Mimed(string text, double seconds, LipSounds m)
        {
            var seq = new List<(string p, double k)>();
            foreach (var part in breath.Split(text))
            {
                foreach (var w in SoundsOf(part, m.words))
                    foreach (var p in w) seq.Add((p.Replace("!", ""), Open(p) ? 1.7 : 1));
                seq.Add(("SIL", 2));
            }
            double all = 0;
            foreach (var (_, k) in seq) all += k;
            var loud = new float[(int)Math.Max(1, Js.Round(seconds * 100))];
            var phones = new List<Phone>();
            double at = 0;
            foreach (var (p, k) in seq)
            {
                var to = at + k / all * seconds;
                phones.Add(new Phone { p = p, from = at, to = to });
                for (var f = (int)Math.Floor(at * 100); f < Math.Min(loud.Length, Math.Floor(to * 100)); f++) loud[f] = p == "SIL" ? 0 : Open(p) ? 0.12f : 0.06f;
                at = to;
            }
            return Shape(phones, loud);
        }

        // ---- The logarithm ----

        /// The natural logarithm, to the same last digit as the browser's on every computer: Sun's fdlibm, as in Rules/Runtime/V8.cs,
        /// where its notice is and which has none, since the rules never need one. Only for what comes up here: ordinary numbers above zero.
        static double Log(double x)
        {
            const double Ln2Hi = 6.93147180369123816490e-01, Ln2Lo = 1.90821492927058770002e-10;
            const double L1 = 6.666666666666735130e-01, L2 = 3.999999999940941908e-01, L3 = 2.857142874366239149e-01, L4 = 2.222219843214978396e-01,
                L5 = 1.818357216161805012e-01, L6 = 1.531383769920937332e-01, L7 = 1.479819860511658591e-01;
            if (!Js.IsFinite(x)) return x;
            var bits = BitConverter.DoubleToInt64Bits(x);
            var high = (int)(bits >> 32);
            var k = (high >> 20) - 1023;
            high &= 0xfffff;
            var up = (high + 0x95f64) & 0x100000;
            // Between about 0.7 and 1.4, and how many doublings that leaves out.
            x = BitConverter.Int64BitsToDouble((long)(high | (up ^ 0x3ff00000)) << 32 | (bits & 0xffffffffL));
            k += up >> 20;
            var f = x - 1.0;
            if ((0xfffff & (2 + high)) < 3)
            {
                if (f == 0) return k == 0 ? 0 : k * Ln2Hi + k * Ln2Lo;
                var near = f * f * (0.5 - 0.33333333333333333 * f);
                return k == 0 ? f - near : k * Ln2Hi - (near - k * Ln2Lo - f);
            }
            var s = f / (2.0 + f);
            double z = s * s, w = z * z;
            var r = z * (L1 + w * (L3 + w * (L5 + w * L7))) + w * (L2 + w * (L4 + w * L6));
            if (((high - 0x6147a) | (0x6b851 - high)) > 0)
            {
                var h = 0.5 * f * f;
                return k == 0 ? f - (h - s * (h + r)) : k * Ln2Hi - (h - (s * (h + r) + k * Ln2Lo) - f);
            }
            return k == 0 ? f - s * (f - r) : k * Ln2Hi - (s * (f - r) - k * Ln2Lo - f);
        }
    }
}
