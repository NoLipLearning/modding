using System;
using System.Collections.Generic;
using Newtonsoft.Json.Linq;

namespace PaidLeave.GameSound
{
    /// <summary>One sound of a line and when it is heard, in seconds.</summary>
    public sealed class Phone
    {
        public string p;
        public double from, to;
    }

    /// <summary>A syllable leaned on: when, and how hard (0 to 1).</summary>
    public sealed class Beat
    {
        public double t, k;
    }

    /// <summary>How the mouth moves through a line, 100 steps a second. Never changed once handed out.</summary>
    public sealed class LipTrack
    {
        public int n;
        /// <summary>Jaw drop from the vowels and the loudness.</summary>
        public float[] jaw;
        /// <summary>Lips apart.</summary>
        public float[] open;
        public float[] wide;
        public float[] round;
        /// <summary>Lips pressed together (M, B, P).</summary>
        public float[] shut;
        /// <summary>Bottom lip under the top teeth (F, V).</summary>
        public float[] bite;
        /// <summary>Teeth together (S, Z, T, SH).</summary>
        public float[] teeth;
        /// <summary>Tongue up behind the teeth (L, TH, N).</summary>
        public float[] tongue;
        public float[] loud;
        public Phone[] phones;
        public Beat[] beats;
    }

    /// <summary>
    /// Lip sync from the recording itself: the words say which sounds are coming, the recording says when.
    /// A copy of packages/client/src/audio/lipSync.ts (and `mimed` in lipWorker.ts) that gives the same
    /// numbers; tools/unity/audio/lips.mjs and lips/ compare the two. Any thread may call it. Calls on one
    /// LipSync take turns, because they share its working memory.
    /// </summary>
    public sealed class LipSync
    {
        const int Hz = 16000, Win = 512, Hop = 160, Frame = 400, Bands = 24, Ceps = 13, Row = Ceps * 2;

        // ---- The sounds ----

        /// <summary>The mouth for a sound: jaw, lips apart, wide, round, and how firmly it insists on them.</summary>
        readonly struct Shape
        {
            public readonly double Jaw, Open, Wide, Round, Firm;
            public Shape(double jaw, double open, double wide, double round, double firm)
            {
                Jaw = jaw; Open = open; Wide = wide; Round = round; Firm = firm;
            }
        }

        static readonly Dictionary<string, Shape> Shapes = new Dictionary<string, Shape>(StringComparer.Ordinal)
        {
            { "SIL", new Shape(0, 0, 0, 0, 0.5) },
            { "AA", new Shape(1, 1, 0, 0, 1) },
            { "AE", new Shape(0.85, 0.9, 0.55, 0, 1) },
            { "AH", new Shape(0.55, 0.62, 0.05, 0, 0.7) },
            { "AO", new Shape(0.8, 0.85, 0, 0.6, 1) },
            { "EH", new Shape(0.55, 0.65, 0.45, 0, 0.9) },
            { "ER", new Shape(0.32, 0.45, 0, 0.5, 0.9) },
            { "IH", new Shape(0.3, 0.45, 0.5, 0, 0.7) },
            { "IY", new Shape(0.18, 0.42, 1, 0, 1) },
            { "UH", new Shape(0.3, 0.42, 0, 0.6, 0.8) },
            { "UW", new Shape(0.18, 0.32, 0, 1, 1.1) },
            { "B", new Shape(0.1, 0, 0, 0, 1) },
            { "P", new Shape(0.1, 0, 0, 0, 1) },
            { "M", new Shape(0.1, 0, 0, 0, 1) },
            { "F", new Shape(0.12, 0.22, 0.15, 0, 1) },
            { "V", new Shape(0.12, 0.22, 0.15, 0, 1) },
            { "W", new Shape(0.12, 0.2, 0, 1, 1.2) },
            { "R", new Shape(0.2, 0.32, 0, 0.55, 0.7) },
            { "L", new Shape(0.35, 0.45, 0.2, 0, 0.45) },
            { "TH", new Shape(0.22, 0.35, 0.2, 0, 0.7) },
            { "DH", new Shape(0.22, 0.35, 0.15, 0, 0.5) },
            { "S", new Shape(0.06, 0.3, 0.55, 0, 0.8) },
            { "Z", new Shape(0.06, 0.3, 0.55, 0, 0.8) },
            { "SH", new Shape(0.08, 0.36, 0, 0.75, 1) },
            { "ZH", new Shape(0.08, 0.36, 0, 0.75, 1) },
            { "CH", new Shape(0.08, 0.36, 0, 0.7, 1) },
            { "JH", new Shape(0.08, 0.36, 0, 0.6, 1) },
            { "T", new Shape(0.14, 0.32, 0.3, 0, 0.4) },
            { "D", new Shape(0.16, 0.32, 0.25, 0, 0.4) },
            { "N", new Shape(0.18, 0.32, 0.25, 0, 0.4) },
            { "K", new Shape(0.25, 0.4, 0.1, 0, 0.25) },
            { "G", new Shape(0.25, 0.4, 0.1, 0, 0.25) },
            { "NG", new Shape(0.25, 0.38, 0.1, 0, 0.3) },
            { "HH", new Shape(0.35, 0.45, 0, 0, 0.12) },
            { "Y", new Shape(0.18, 0.36, 0.8, 0, 0.8) },
        };

        /// <summary>Vowels that slide from one shape to another.</summary>
        static bool Glide(string p, out string a, out string b)
        {
            switch (p)
            {
                case "AY": a = "AA"; b = "IY"; return true;
                case "AW": a = "AA"; b = "UW"; return true;
                case "OY": a = "AO"; b = "IY"; return true;
                case "EY": a = "EH"; b = "IY"; return true;
                case "OW": a = "AO"; b = "UW"; return true;
                default: a = b = null; return false;
            }
        }

        static bool Vowel(string p)
        {
            switch (p)
            {
                case "AA": case "AE": case "AH": case "AO": case "AW": case "AY": case "EH": case "ER":
                case "EY": case "IH": case "IY": case "OW": case "OY": case "UH": case "UW":
                    return true;
                default: return false;
            }
        }

        static bool StartsVowel(string p) => p.Length > 0 && "AEIOU".IndexOf(p[0]) >= 0;
        static bool Shuts(string p) => p == "M" || p == "B" || p == "P";
        static bool Bites(string p) => p == "F" || p == "V";
        static bool Toothy(string p) =>
            p == "S" || p == "Z" || p == "SH" || p == "ZH" || p == "CH" || p == "JH" || p == "T";
        static bool Tongued(string p) => p == "L" || p == "TH" || p == "DH" || p == "N";
        /// <summary>Sounds that cannot be held.</summary>
        static bool Stops(string p) =>
            p == "P" || p == "B" || p == "T" || p == "D" || p == "K" || p == "G" || p == "CH" || p == "JH";

        // ---- Tables ----

        static readonly double[] Hann = new double[Frame];
        static readonly double[] Cosines = new double[Bands * Ceps]; // by band, then number
        static readonly int[] BandFrom = new int[Bands + 1];
        static readonly int[] BandBin;
        static readonly double[] BandWeight;
        /// <summary>Turns for each stage of the transform, one stage after another (1, 2, 4 ... 256 of them).</summary>
        static readonly double[] TurnCos = new double[Win], TurnSin = new double[Win];
        static readonly int[] Swap = new int[Win];

        static double Mel(double f) => 1127 * Math.Log(1 + f / 700);

        static LipSync()
        {
            double lo = Mel(100), hi = Mel(7600);
            var bins = new List<int>();
            var weights = new List<double>();
            for (int b = 0; b < Bands; b++)
            {
                double c0 = lo + (hi - lo) * b / (Bands + 1), c1 = lo + (hi - lo) * (b + 1) / (Bands + 1),
                    c2 = lo + (hi - lo) * (b + 2) / (Bands + 1);
                BandFrom[b] = bins.Count;
                for (int i = 1; i < Win / 2; i++)
                {
                    double m = Mel((double)(i * Hz) / Win);
                    double w = Math.Min((m - c0) / (c1 - c0), (c2 - m) / (c2 - c1));
                    if (w > 0) { bins.Add(i); weights.Add(w); }
                }
            }
            BandFrom[Bands] = bins.Count;
            BandBin = bins.ToArray();
            BandWeight = weights.ToArray();
            for (int i = 0; i < Frame; i++) Hann[i] = 0.54 - 0.46 * Math.Cos(2 * Math.PI * i / 399);
            for (int b = 0; b < Bands; b++)
                for (int k = 0; k < Ceps; k++) Cosines[b * Ceps + k] = Math.Cos(Math.PI * k * (b + 0.5) / Bands);
            for (int len = 2, at = 0; len <= Win; len <<= 1)
            {
                double a = -2 * Math.PI / len;
                for (int k = 0; k < len / 2; k++, at++) { TurnCos[at] = Math.Cos(a * k); TurnSin[at] = Math.Sin(a * k); }
            }
            for (int i = 1, j = 0; i < Win; i++)
            {
                int bit = Win >> 1;
                for (; (j & bit) != 0; bit >>= 1) j ^= bit;
                j ^= bit;
                Swap[i] = j;
            }
        }

        // ---- The model ----

        readonly string[] names;
        readonly Dictionary<string, int> ids = new Dictionary<string, int>(StringComparer.Ordinal);
        readonly Dictionary<string, string> dict = new Dictionary<string, string>(StringComparer.Ordinal);
        /// <summary>Mean and inverse spread in turn, 26 pairs for each third of each sound.</summary>
        readonly double[] fit;
        readonly double[] det;
        /// <summary>0 for silence, 1 for a sound that is quiet by nature, 2 for the rest.</summary>
        readonly int[] hush;
        readonly double[] holds;
        readonly int sil;

        /// <param name="modelJson">The text of lipModel.json.</param>
        /// <param name="wordsJson">The text of lipWords.json.</param>
        public LipSync(string modelJson, string wordsJson)
        {
            var m = JObject.Parse(modelJson);
            JArray ps = (JArray)m["phones"], mean = (JArray)m["mean"], inv = (JArray)m["inv"], dets = (JArray)m["det"];
            int count = ps.Count;
            names = new string[count];
            hush = new int[count];
            holds = new double[count];
            fit = new double[count * 3 * Row * 2];
            det = new double[count * 3];
            for (int i = 0; i < count; i++)
            {
                string p = names[i] = (string)ps[i];
                ids[p] = i;
                hush[i] = p == "SIL" ? 0 : Stops(p) || p == "HH" || p == "F" || p == "TH" ? 1 : 2;
                holds[i] = Stops(p) ? 4 : 0.35;
                for (int s = 0; s < 3; s++)
                {
                    det[i * 3 + s] = (double)dets[i][s];
                    JArray mu = (JArray)mean[i][s], iv = (JArray)inv[i][s];
                    if (mu.Count != Row || iv.Count != Row) throw new FormatException("lipModel.json: expected 26 numbers");
                    int at = (i * 3 + s) * Row * 2;
                    for (int k = 0; k < Row; k++)
                    {
                        fit[at + k * 2] = (double)mu[k];
                        fit[at + k * 2 + 1] = (double)iv[k];
                    }
                }
            }
            sil = ids["SIL"];
            foreach (var w in JObject.Parse(wordsJson)) dict[w.Key] = (string)w.Value;
            seen = new int[count * 6];
            scores = new double[count * 6];
        }

        // ---- Working memory, used again for every line ----

        readonly object turn = new object();
        readonly double[] re = new double[Win], im = new double[Win], power = new double[Win / 2];
        float[] heard = new float[0], sorted = new float[0], raw = new float[0], den = new float[0], gate = new float[0];
        readonly float[][] num = { new float[0], new float[0], new float[0], new float[0] };
        double[] cep = new double[0], rows = new double[0], now = new double[0], next = new double[0];
        /// <summary>Which way each state was reached: 0 it was held, 1 or 2 from its first or second way in.</summary>
        byte[] back = new byte[0];
        int[] states = new int[0];
        readonly int[] seen;
        readonly double[] scores;
        readonly List<Said> said = new List<Said>();
        /// <summary>Where each word of `said` stops.</summary>
        readonly List<int> stops = new List<int>();
        readonly List<State> seq = new List<State>();
        State[] chain = new State[0];
        readonly List<Phone> phones = new List<Phone>();
        readonly List<Beat> vowels = new List<Beat>(), beats = new List<Beat>();

        static void Room<T>(ref T[] a, int n)
        {
            if (a.Length < n) a = new T[Math.Max(n, a.Length * 2)];
        }

        // ---- Listening ----

        /// <summary>One frame through the transform, in place.</summary>
        static void Fft(double[] re, double[] im)
        {
            for (int i = 1; i < Win; i++)
            {
                int j = Swap[i];
                if (i >= j) continue;
                double r = re[i]; re[i] = re[j]; re[j] = r;
                double m = im[i]; im[i] = im[j]; im[j] = m;
            }
            for (int half = 1, first = 0; half < Win; first += half, half <<= 1)
                for (int start = 0; start < Win; start += half * 2)
                    for (int k = 0; k < half; k++)
                    {
                        int i = start + k, j = i + half;
                        double c = TurnCos[first + k], s = TurnSin[first + k], a = re[j], b = im[j], u = re[i], v = im[i];
                        double x = a * c - b * s, y = a * s + b * c;
                        re[j] = u - x;
                        im[j] = v - y;
                        re[i] = u + x;
                        im[i] = v + y;
                    }
        }

        /// <summary>The recording at 16000 a second, and how many of them there are.</summary>
        float[] To16K(float[] pcm, double hz, out int length)
        {
            length = pcm.Length;
            if (hz == Hz) return pcm;
            double r = hz / Hz;
            length = (int)Math.Floor(pcm.Length / r);
            Room(ref heard, length);
            for (int i = 0; i < length; i++)
            {
                double a = i * r, b = a + r, s = 0, w = 0;
                for (int j = (int)a; j < b && j < pcm.Length; j++)
                {
                    double end = j + 1, k = (end < b ? end : b) - (j > a ? j : a);
                    s += pcm[j] * k;
                    w += k;
                }
                heard[i] = (float)(s / (w == 0 ? 1 : w));
            }
            return heard;
        }

        /// <summary>
        /// What each hundredth of a second sounds like (into `rows`), evened out for the speaker, and how loud it is.
        /// </summary>
        float[] Features(float[] pcm, double hz)
        {
            var x = To16K(pcm, hz, out int length);
            int n = Math.Max(1, (int)Math.Floor((length - 1) / (double)Hop));
            var loud = new float[n];
            Room(ref cep, n * Ceps);
            Room(ref rows, n * Row);
            var c = cep;
            Array.Clear(c, 0, n * Ceps);
            double peak = -99;
            for (int f = 0; f < n; f++)
            {
                Array.Clear(re, 0, Win);
                Array.Clear(im, 0, Win);
                double e = 0;
                int at = f * Hop - 200;
                double before = at > 0 && at - 1 < length ? x[at - 1] : 0;
                for (int i = 0; i < Frame; i++)
                {
                    int q = at + i;
                    double v = q >= 0 && q < length ? x[q] : 0;
                    e += v * v;
                    re[i] = (v - 0.95 * before) * Hann[i];
                    before = v;
                }
                loud[f] = (float)Math.Sqrt(e / Frame);
                Fft(re, im);
                for (int i = 0; i < Win / 2; i++) power[i] = re[i] * re[i] + im[i] * im[i];
                int o = f * Ceps;
                for (int b = 0; b < Bands; b++)
                {
                    double s = 1e-7;
                    for (int i = BandFrom[b]; i < BandFrom[b + 1]; i++) s += BandWeight[i] * power[BandBin[i]];
                    double l = Math.Log(s);
                    for (int k = 0; k < Ceps; k++) c[o + k] += l * Cosines[b * Ceps + k];
                }
                // The first number is plain loudness, kept against the loudest moment of the line.
                c[o] /= Bands;
                peak = Math.Max(peak, c[o]);
            }
            var mean = new double[Ceps];
            int voiced = 0;
            for (int f = 0; f < n; f++)
                if (c[f * Ceps] > peak - 5)
                {
                    voiced++;
                    for (int k = 1; k < Ceps; k++) mean[k] += c[f * Ceps + k];
                }
            for (int k = 1; k < Ceps; k++) mean[k] /= voiced;
            for (int f = 0; f < n; f++)
            {
                int o = f * Ceps;
                c[o] = Math.Max(-9, c[o] - peak);
                for (int k = 1; k < Ceps; k++) c[o + k] -= mean[k];
            }
            for (int f = 0; f < n; f++)
            {
                int a = Math.Max(0, f - 2) * Ceps, b = Math.Min(n - 1, f + 2) * Ceps;
                for (int k = 0; k < Ceps; k++)
                {
                    rows[f * Row + k] = c[f * Ceps + k];
                    rows[f * Row + Ceps + k] = c[b + k] - c[a + k];
                }
            }
            return loud;
        }

        // ---- The words ----

        /// <summary>A sound to be said. Held: part of a scream, which can last and sound like anything.</summary>
        readonly struct Said
        {
            public readonly string P;
            public readonly bool Held;
            public Said(string p, bool held) { P = p; Held = held; }
        }

        static bool AEIOU(char c) => c == 'a' || c == 'e' || c == 'i' || c == 'o' || c == 'u';
        static bool Letter(char c) => c >= 'a' && c <= 'z';

        /// <summary>
        /// Adds the sounds of a stretch of text to `said`, a word at a time. Only a to z and ' are read:
        /// anything else, digits too, splits words. *Things between stars* are not spoken.
        /// </summary>
        void SoundsOf(string text, int from, int to)
        {
            var word = new System.Text.StringBuilder();
            for (int i = from; i < to; i++)
            {
                char c = text[i];
                if (c == '*')
                {
                    int close = text.IndexOf('*', i + 1, to - i - 1);
                    if (close >= 0) i = close;
                    Word(word);
                    continue;
                }
                if (c >= 'A' && c <= 'Z') c = (char)(c + 32);
                else if (c == '\u2019') c = '\'';
                else if (c == '\u212A') c = 'k'; // the Kelvin sign: small letters turn it into a plain k
                else if (c == '\u0130')
                {
                    // Turkish capital I with a dot: small letters make it an i and a loose dot, which ends the word.
                    word.Append('i');
                    c = ' ';
                }
                if (Letter(c) || c == '\'') word.Append(c);
                else Word(word);
            }
            Word(word);
        }

        void Word(System.Text.StringBuilder word)
        {
            if (word.Length == 0) return;
            string w = word.ToString().Trim('\'');
            word.Clear();
            if (w.Length == 0) return;
            // "AAAAGH", "nooooo": a vowel that is screamed.
            int longest = 0;
            for (int i = 0; i < w.Length;)
            {
                int j = i + 1;
                while (j < w.Length && w[j] == w[i]) j++;
                if (AEIOU(w[i])) longest = Math.Max(longest, j - i);
                i = j;
            }
            if (longest >= 3)
            {
                for (int i = 0; i < w.Length; i++)
                    if (i == 0 || w[i] != w[i - 1] || !Letter(w[i])) word.Append(w[i]);
                int end = word.Length;
                while (end > 0 && word[end - 1] == 'h') end--;
                if (end > 0 && word[end - 1] == 'g')
                {
                    while (end > 0 && word[end - 1] == 'g') end--;
                    word.Length = end;
                }
                string brief = word.ToString();
                word.Clear();
                int first = said.Count;
                if (brief == "a") Say("AA");
                else if (dict.TryGetValue(brief, out string known)) SayAll(known);
                else Spell(brief);
                // The longer it is spelled, the longer it is held: at least 0.15 s for each letter.
                var once = said.GetRange(first, said.Count - first);
                said.RemoveRange(first, said.Count - first);
                foreach (var s in once)
                    if (!Vowel(s.P)) said.Add(s);
                    else for (int i = 0; i < longest * 5; i++) said.Add(new Said(s.P, true));
            }
            else if (dict.TryGetValue(w, out string known) && known.Length > 0) SayAll(known);
            else Spell(w);
            stops.Add(said.Count);
        }

        void Say(string p) => said.Add(new Said(p, false));

        void SayAll(string ps)
        {
            for (int i = 0; ;)
            {
                int j = ps.IndexOf(' ', i);
                Say(j < 0 ? ps.Substring(i) : ps.Substring(i, j - i));
                if (j < 0) return;
                i = j + 1;
            }
        }

        /// <summary>
        /// Spelling to sounds for a word the word list does not have. Rough, but the mouth only needs the shape.
        /// </summary>
        void Spell(string w)
        {
            for (int i = 0; i < w.Length;) i += Spelled(w, i);
        }

        /// <summary>Says the sound at i and returns how many letters it took. The order of the rules matters.</summary>
        int Spelled(string w, int i)
        {
            int left = w.Length - i;
            char a = w[i], b = left > 1 ? w[i + 1] : '\0', c = left > 2 ? w[i + 2] : '\0';
            if (a == 't' && b == 'c' && c == 'h') { Say("CH"); return 3; }
            if (b == 'h')
                switch (a)
                {
                    case 'c': Say("CH"); return 2;
                    case 's': Say("SH"); return 2;
                    case 't': Say("TH"); return 2;
                    case 'p': Say("F"); return 2;
                    case 'w': Say("W"); return 2;
                }
            if (a == 'c' && b == 'k') { Say("K"); return 2; }
            if (a == 'n' && b == 'g') { Say("NG"); return 2; }
            if (a == 'i' && b == 'g' && c == 'h') { Say("AY"); return 3; }
            if (a == 'k' && b == 'n') { Say("N"); return 2; }
            if (a == 'w' && b == 'r') { Say("R"); return 2; }
            if (a == 'q' && b == 'u') { Say("K"); Say("W"); return 2; }
            if (a == 'o' && b == 'o') { Say("UW"); return 2; }
            if (a == 'e' && (b == 'e' || b == 'a') || a == 'i' && b == 'e') { Say("IY"); return 2; }
            if (a == 'a' && (b == 'y' || b == 'i') || a == 'e' && b == 'y') { Say("EY"); return 2; }
            if (a == 'o' && (b == 'i' || b == 'y')) { Say("OY"); return 2; }
            if (a == 'o' && (b == 'u' || b == 'w')) { Say("AW"); return 2; }
            if (a == 'o' && b == 'a') { Say("OW"); return 2; }
            if (a == 'a' && (b == 'u' || b == 'w')) { Say("AO"); return 2; }
            if (b == 'r')
                switch (a)
                {
                    case 'e': case 'i': case 'u': Say("ER"); return 2;
                    case 'a': Say("AA"); Say("R"); return 2;
                    case 'o': Say("AO"); Say("R"); return 2;
                }
            if (a == b && "bcdfglmnprstz".IndexOf(a) >= 0) return 1;
            int run = 1;
            while (i + run < w.Length && w[i + run] == a) run++;
            if (a == 'a' && i + run < w.Length && w[i + run] == 'h') { Say("AA"); return run; }
            if (left == 3 && c == 'e' && !AEIOU(b))
                switch (a)
                {
                    case 'a': Say("EY"); return 1;
                    case 'i': Say("AY"); return 1;
                    case 'o': Say("OW"); return 1;
                    case 'u': Say("UW"); return 1;
                }
            if (left == 1)
                switch (a)
                {
                    case 'e': return 1;
                    case 'y': Say("IY"); return 1;
                    case 'o': Say("OW"); return 1;
                    case 'i': Say("AY"); return 1;
                }
            switch (a)
            {
                case 'a': Say("AE"); return run;
                case 'e': Say("EH"); return run;
                case 'i': Say("IH"); return 1;
                case 'o': Say("AA"); return run;
                case 'u': Say("AH"); return run;
                case 'b': Say("B"); return 1;
                case 'c': Say(b == 'e' || b == 'i' || b == 'y' ? "S" : "K"); return 1;
                case 'd': Say("D"); return 1;
                case 'f': Say("F"); return 1;
                case 'g': Say("G"); return 1;
                case 'h': if (AEIOU(b)) Say("HH"); return 1;
                case 'j': Say("JH"); return 1;
                case 'k': Say("K"); return 1;
                case 'l': Say("L"); return 1;
                case 'm': Say("M"); return 1;
                case 'n': Say("N"); return 1;
                case 'p': Say("P"); return 1;
                case 'q': Say("K"); return 1;
                case 'r': Say("R"); return 1;
                case 's': Say("S"); return 1;
                case 't': Say("T"); return 1;
                case 'v': Say("V"); return 1;
                case 'w': Say("W"); return 1;
                case 'x': Say("K"); Say("S"); return 1;
                case 'y': Say("Y"); return 1;
                case 'z': Say("Z"); return 1;
                default: return 1;
            }
        }

        // ---- Laying the words along the recording ----

        /// <summary>A third of a sound, and the one or two states it can be entered from (-1: none).</summary>
        struct State
        {
            public int Sound, Cell, From1, From2;
            public double Hold;
        }

        int Add(int sound, int from1, int from2, bool yell)
        {
            for (int s = 0; s < 3; s++)
                seq.Add(new State
                {
                    Sound = sound,
                    Cell = (sound * 3 + s) * 2 + (yell ? 1 : 0),
                    From1 = s > 0 ? seq.Count - 1 : from1,
                    From2 = s > 0 ? -1 : from2,
                    Hold = holds[sound],
                });
            return seq.Count - 1;
        }

        /// <summary>
        /// How well one hundredth of a second fits a state. A scream fits any loud sound: worse than a clear word,
        /// better than a wrong one. `less` is what the loudness takes off, by kind of sound.
        /// </summary>
        double Score(in State s, int t, double[] less)
        {
            // The same third of the same sound comes up many times in a line: work it out once.
            if (seen[s.Cell] == t) return scores[s.Cell];
            int third = s.Cell >> 1, f = third * Row * 2, r = t * Row;
            double d = det[third], floor = (s.Cell & 1) != 0 ? -60 : -140;
            // It only ever goes down, so below the floor it may stop.
            for (int k = 0; k < Row && !(d < floor); k++, f += 2)
            {
                double z = rows[r + k] - fit[f];
                d -= z * z * fit[f + 1];
            }
            d = Math.Max(d, floor) - less[hush[s.Sound]];
            seen[s.Cell] = t;
            scores[s.Cell] = d;
            return d;
        }

        /// <summary>The best path through every hundredth of a second, into `phones`.</summary>
        void Align(float[] loud)
        {
            int T = loud.Length;
            // A held scream that does not fit in the clip is not held.
            bool cut = said.Count * 3 > T * 0.8;
            // Every sound is three states; a pause may sit between words or be skipped.
            seq.Clear();
            int end1 = Add(sil, -1, -1, false), end2 = -1, start = 0;
            for (int w = 0, i = 0; w < stops.Count; w++)
            {
                for (int first = i; i < stops[w]; i++)
                {
                    var s = said[i];
                    if (cut && s.Held && i > first && said[i - 1].Held && said[i - 1].P == s.P) continue;
                    if (w == 0 && i == first) start = seq.Count;
                    end1 = Add(ids.TryGetValue(s.P, out int id) ? id : sil, end1, end2, s.Held);
                    end2 = -1;
                }
                end2 = Add(sil, end1, end2, false);
            }
            int S = seq.Count;
            Room(ref chain, S);
            seq.CopyTo(chain);
            Room(ref now, S);
            Room(ref next, S);
            Room(ref back, S * T);
            Room(ref states, T);
            for (int s = 0; s < S; s++) now[s] = -1e30;
            for (int i = 0; i < seen.Length; i++) seen[i] = -1;
            // A word cannot be said in silence, and a pause is not loud: both keep a sentence break in its place.
            double top = Top(loud, T, T);
            var less = new double[3];
            Quiet(loud[0] / top, less);
            now[0] = Score(chain[0], 0, less);
            if (start > 0) now[start] = Score(chain[start], 0, less);
            for (int t = 1; t < T; t++)
            {
                Quiet(loud[t] / top, less);
                double[] a = now, b = next;
                int o = t * S;
                for (int s = 0; s < S; s++)
                {
                    ref State at = ref chain[s];
                    double best = a[s] - at.Hold;
                    byte way = 0;
                    if (at.From1 >= 0 && a[at.From1] - 1.2 > best) { best = a[at.From1] - 1.2; way = 1; }
                    if (at.From2 >= 0 && a[at.From2] - 1.2 > best) { best = a[at.From2] - 1.2; way = 2; }
                    b[s] = best < -1e29 ? -1e30 : best + Score(at, t, less);
                    back[o + s] = way;
                }
                now = b;
                next = a;
            }
            int on = end2 >= 0 && now[end2] > now[end1] ? end2 : end1;
            for (int t = T - 1; t >= 0; t--)
            {
                states[t] = on;
                if (t == 0) break;
                byte way = back[t * S + on];
                if (way != 0) on = way == 1 ? chain[on].From1 : chain[on].From2;
            }
            int last = -1;
            Phone phone = null;
            for (int t = 0; t < T; t++)
            {
                int u = states[t] / 3;
                if (u != last) phones.Add(phone = new Phone { p = names[chain[states[t]].Sound], from = t / 100.0 });
                phone.to = (t + 1) / 100.0;
                last = u;
            }
        }

        static void Quiet(double l, double[] less)
        {
            less[0] = l > 0.2 ? 30 : 0;
            less[1] = l < 0.03 ? 14 : 0;
            less[2] = l < 0.03 ? 28 : 0;
        }

        /// <summary>How loud the loud parts are: the value 8% of `of` down from the loudest of the first n.</summary>
        double Top(float[] a, int n, int of)
        {
            Room(ref sorted, n);
            Array.Copy(a, sorted, n);
            Array.Sort(sorted, 0, n);
            double top = sorted[n - 1 - (int)Math.Floor(of * 0.08)];
            return top == 0 || double.IsNaN(top) ? 1 : top;
        }

        // ---- The mouth ----

        /// <summary>A bell to smooth by. Made once for each width.</summary>
        sealed class Bell
        {
            public readonly int R;
            public readonly double[] W;
            public readonly double Sum;
            public Bell(double sigma)
            {
                R = (int)Math.Ceiling(sigma * 3);
                W = new double[2 * R + 1];
                for (int i = 0; i < W.Length; i++)
                {
                    double x = (i - R) / sigma;
                    W[i] = Math.Exp(-(x * x) / 2);
                    Sum += W[i];
                }
            }

            public float[] Over(float[] a, int n)
            {
                var to = new float[n];
                for (int i = 0; i < n; i++)
                {
                    double s = 0;
                    if (i >= R && i + R < n)
                        for (int j = 0, k = i - R; j < W.Length; j++, k++) s += a[k] * W[j];
                    else
                        for (int j = 0; j < W.Length; j++) s += a[Math.Max(0, Math.Min(n - 1, i + j - R))] * W[j];
                    to[i] = (float)(s / Sum);
                }
                return to;
            }
        }

        static readonly Bell Bell13 = new Bell(1.3), Bell20 = new Bell(2), Bell22 = new Bell(2.2),
            Bell24 = new Bell(2.4), Bell25 = new Bell(2.5), Bell30 = new Bell(3);

        /// <summary>The nearest whole number the way JavaScript has it: halves go up.</summary>
        static double Round(double x)
        {
            double r = Math.Floor(x);
            return x - r >= 0.5 ? r + 1 : r;
        }

        void Lay(in Shape s, double a, double b, int n)
        {
            double mid = (a + b) / 2, half = Math.Max(0.025, (b - a) / 2), stop = Math.Min(n, (b + 0.13) * 100);
            float[] n0 = num[0], n1 = num[1], n2 = num[2], n3 = num[3];
            // Lips start for a sound before it is heard and linger less after it.
            for (int f = (int)Math.Max(0, Math.Floor((a - 0.16) * 100)); f < stop; f++)
            {
                double d = f / 100.0 - mid;
                double over = Math.Max(0, Math.Abs(d) - half * 0.55) / (d < 0 ? 0.052 : 0.04);
                double w = s.Firm * Math.Exp(-over * over);
                den[f] = (float)(den[f] + w);
                n0[f] = (float)(n0[f] + w * s.Jaw);
                n1[f] = (float)(n1[f] + w * s.Open);
                n2[f] = (float)(n2[f] + w * s.Wide);
                n3[f] = (float)(n3[f] + w * s.Round);
            }
        }

        float[] Gate(Func<string, bool> test, double lead, double lag, Bell soft, int n)
        {
            Array.Clear(gate, 0, n);
            foreach (var ph in phones)
                if (test(ph.p))
                {
                    double stop = Math.Min(n - 1, Round((ph.to + lag) * 100));
                    for (int f = (int)Math.Max(0, Round((ph.from - lead) * 100)); f <= stop; f++) gate[f] = 1;
                }
            return soft.Over(gate, n);
        }

        /// <summary>The mouth through `phones`, for a line this loud.</summary>
        LipTrack Shaped(float[] loudIn)
        {
            int n = loudIn.Length + 25; // room to close after the last word
            Room(ref raw, n);
            Room(ref den, n);
            Room(ref gate, n);
            Array.Clear(raw, 0, n);
            Array.Copy(loudIn, raw, loudIn.Length);
            var loud = Bell25.Over(raw, n);
            double top = Top(loud, n, loudIn.Length);
            for (int i = 0; i < n; i++) den[i] = (float)0.02;
            for (int k = 0; k < 4; k++)
            {
                Room(ref num[k], n);
                Array.Clear(num[k], 0, n);
            }
            foreach (var ph in phones)
                if (Glide(ph.p, out string g0, out string g1))
                {
                    double cut = ph.from + (ph.to - ph.from) * 0.55;
                    Lay(Shapes[g0], ph.from, cut, n);
                    var e = Shapes[g1];
                    Lay(new Shape(e.Jaw, e.Open, e.Wide * 0.8, e.Round * 0.8, 0.8), cut, ph.to, n);
                }
                else Lay(Shapes.TryGetValue(ph.p, out var s) ? s : Shapes["AH"], ph.from, ph.to, n);
            foreach (var a in num)
                for (int i = 0; i < n; i++) a[i] = (float)((double)a[i] / den[i]);
            float[] jaw = Bell30.Over(num[0], n), open = Bell22.Over(num[1], n), wide = Bell22.Over(num[2], n),
                round = Bell22.Over(num[3], n);
            float[] shut = Gate(Shuts, 0.03, 0.008, Bell25, n), bite = Gate(Bites, 0.025, 0.01, Bell24, n),
                teeth = Gate(Toothy, 0, 0, Bell20, n), tongue = Gate(Tongued, 0.01, 0.01, Bell20, n);
            for (int i = 0; i < n; i++)
            {
                shut[i] = (float)Math.Min(1, shut[i] * 1.25);
                bite[i] = (float)Math.Min(1, bite[i] * 1.2);
                double l = Math.Min(1.25, loud[i] / top);
                // Loud vowels swing the jaw; quiet ones barely move it.
                jaw[i] = (float)(jaw[i] * (0.35 + 0.75 * l) * (1 - 0.75 * shut[i]));
                open[i] = (float)(open[i] * (0.55 + 0.5 * l) * (1.0 - shut[i]));
            }
            // The jaw is heavy: it is on its way before the sound and never stops dead.
            jaw = Bell24.Over(jaw, n);
            open = Bell13.Over(open, n);
            vowels.Clear();
            beats.Clear();
            foreach (var ph in phones)
            {
                if (!Vowel(ph.p)) continue;
                double e = 0, stop = Math.Min(n, ph.to * 100), length = ph.to - ph.from;
                for (int f = (int)Round(ph.from * 100); f < stop; f++) e = Math.Max(e, loud[f]);
                vowels.Add(new Beat
                {
                    t = (ph.from + ph.to) / 2 - length * 0.2,
                    k = Math.Min(1, e / top * (0.55 + Math.Min(0.3, length) * 2.2)),
                });
            }
            foreach (var v in vowels)
            {
                if (!(v.k > 0.55)) continue;
                bool most = true;
                foreach (var o in vowels)
                    if (Math.Abs(o.t - v.t) < 0.42 && !(o.k <= v.k)) { most = false; break; }
                if (most) beats.Add(v);
            }
            for (int i = 0; i < n; i++) loud[i] = (float)Math.Min(1.25, loud[i] / top);
            return new LipTrack
            {
                n = n, jaw = jaw, open = open, wide = wide, round = round, shut = shut, bite = bite, teeth = teeth,
                tongue = tongue, loud = loud, phones = phones.ToArray(), beats = beats.ToArray(),
            };
        }

        // ---- What the game calls ----

        /// <summary>The mouth for a recording of `text`. The recording is only read.</summary>
        public LipTrack Track(float[] pcm, double hz, string text)
        {
            lock (turn)
            {
                Clear();
                var loud = Features(pcm, hz);
                SoundsOf(text, 0, text.Length);
                if (stops.Count > 0) Align(loud);
                return Shaped(loud);
            }
        }

        /// <summary>A line nobody has recorded yet: vowels longer than consonants, a breath at each comma.</summary>
        public LipTrack Mimed(string text, double seconds)
        {
            lock (turn)
            {
                Clear();
                for (int i = 0; ;)
                {
                    int j = text.IndexOfAny(Breaths, i);
                    SoundsOf(text, i, j < 0 ? text.Length : j);
                    Say("SIL");
                    if (j < 0) break;
                    for (i = j + 1; i < text.Length && Array.IndexOf(Breaths, text[i]) >= 0;) i++;
                }
                double all = 0;
                foreach (var s in said) all += Length(s.P);
                var loud = new float[(int)Math.Max(1, Round(seconds * 100))];
                double at = 0;
                foreach (var s in said)
                {
                    double to = at + Length(s.P) / all * seconds;
                    phones.Add(new Phone { p = s.P, from = at, to = to });
                    float how = s.P == "SIL" ? 0f : StartsVowel(s.P) ? 0.12f : 0.06f;
                    double stop = Math.Min(loud.Length, Math.Floor(to * 100));
                    for (int f = (int)Math.Max(0, Math.Floor(at * 100)); f < stop; f++) loud[f] = how;
                    at = to;
                }
                return Shaped(loud);
            }
        }

        static readonly char[] Breaths = { ',', '.', ';', ':', '?', '!' };
        static double Length(string p) => p == "SIL" ? 2 : StartsVowel(p) ? 1.7 : 1;

        void Clear()
        {
            said.Clear();
            stops.Clear();
            phones.Clear();
        }

        /// <summary>
        /// One control at a moment, in seconds, slid between the steps so 144 pictures a second are as smooth as 60.
        /// </summary>
        public static double Read(float[] a, double at)
        {
            double x = at * 100, i = Math.Floor(x);
            if (x < 0 || i >= a.Length - 1) return 0;
            if (double.IsNaN(x)) return x;
            int k = (int)i;
            return a[k] + ((double)a[k + 1] - a[k]) * (x - i);
        }
    }
}
