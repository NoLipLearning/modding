using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.CompilerServices;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using PaidLeave.GameSound;

/// <summary>Holds the Unity game's mouths against the web game's, on the lines tools/unity/audio/lips.mjs wrote.</summary>
static class LipsTest
{
    static readonly string[] Names = { "jaw", "open", "wide", "round", "shut", "bite", "teeth", "tongue", "loud" };
    static float[][] Tracks(LipTrack t) =>
        new[] { t.jaw, t.open, t.wide, t.round, t.shut, t.bite, t.teeth, t.tongue, t.loud };

    static float[] Floats(string file)
    {
        var b = File.ReadAllBytes(file);
        var f = new float[b.Length / 4];
        Buffer.BlockCopy(b, 0, f, 0, b.Length);
        return f;
    }

    static string Here([CallerFilePath] string file = "") => Path.GetDirectoryName(file);

    static int Main(string[] args)
    {
        string dir = args[0], audio = Path.Combine(Here(), "../../../../packages/client/src/audio");
        var clock = Stopwatch.StartNew();
        var lips = new LipSync(File.ReadAllText(Path.Combine(audio, "lipModel.json")),
            File.ReadAllText(Path.Combine(audio, "lipWords.json")));
        Console.WriteLine($"ready in {clock.Elapsed.TotalMilliseconds:F0} ms");
        var cases = JArray.Parse(File.ReadAllText(Path.Combine(dir, "cases.json")));
        var pcm = new float[cases.Count][];
        for (int i = 0; i < cases.Count; i++)
            if (cases[i]["hz"] != null) pcm[i] = Floats(Path.Combine(dir, i + ".pcm"));
        LipTrack Run(int i) => pcm[i] != null
            ? lips.Track(pcm[i], (double)cases[i]["hz"], (string)cases[i]["text"])
            : lips.Mimed((string)cases[i]["text"], (double)cases[i]["seconds"]);

        for (int k = 0; k < 12; k++)
        {
            for (int i = 0; i < cases.Count; i++)
                if (!((string)cases[i]["name"]).StartsWith("mimed ")) Run(i);
            System.Threading.Thread.Sleep(20); // the faster code arrives a moment later
        }
        var worst = new double[Names.Length + 1];
        var off = new int[Names.Length + 1];
        long values = 0;
        double mine = 0, theirs = 0;
        bool bad = false;
        for (int i = 0; i < cases.Count; i++)
        {
            var c = cases[i];
            LipTrack t = null;
            double ms = double.MaxValue;
            for (int k = 0; k < 5; k++)
            {
                clock.Restart();
                t = Run(i);
                ms = Math.Min(ms, clock.Elapsed.TotalMilliseconds);
            }
            mine += ms;
            theirs += (double)c["ms"];
            var said = Floats(Path.Combine(dir, i + ".ref"));
            int n = (int)c["n"], differ = 0;
            double most = 0;
            bool fits = n == t.n && said.Length == n * Names.Length;
            var tracks = Tracks(t);
            for (int k = 0; fits && k < Names.Length; k++)
            {
                if (tracks[k].Length != n) { fits = false; break; }
                for (int f = 0; f < n; f++, values++)
                {
                    float a = tracks[k][f], b = said[k * n + f];
                    if (BitConverter.SingleToInt32Bits(a) == BitConverter.SingleToInt32Bits(b)) continue;
                    double gap = Math.Abs((double)a - b);
                    if (!(gap <= 1e-4)) bad = true;
                    off[k]++;
                    differ++;
                    worst[k] = Math.Max(worst[k], gap);
                    most = Math.Max(most, gap);
                }
            }
            JArray phones = (JArray)c["phones"], beats = (JArray)c["beats"], reads = (JArray)c["reads"];
            fits &= phones.Count == t.phones.Length && beats.Count == t.beats.Length;
            void Same(double a, JToken want)
            {
                double b = (double)want;
                values++;
                if (a == b) return;
                off[Names.Length]++;
                differ++;
                worst[Names.Length] = Math.Max(worst[Names.Length], Math.Abs(a - b));
                if (!(Math.Abs(a - b) <= 1e-4)) bad = true;
            }
            for (int k = 0; fits && k < phones.Count; k++)
            {
                if ((string)phones[k]["p"] != t.phones[k].p) { fits = false; break; }
                Same(t.phones[k].from, phones[k]["from"]);
                Same(t.phones[k].to, phones[k]["to"]);
            }
            for (int k = 0; fits && k < beats.Count; k++)
            {
                Same(t.beats[k].t, beats[k]["t"]);
                Same(t.beats[k].k, beats[k]["k"]);
            }
            foreach (var r in reads) Same(LipSync.Read(t.jaw, (double)r[0]), r[1]);
            if (!fits) bad = true;
            Console.WriteLine($"{(string)c["name"],-70} {t.phones.Length,6} sounds {ms,8:F2} ms, web {(double)c["ms"],8:F2} ms  "
                + (!fits ? "NOT THE SAME SOUNDS OR LENGTH" : differ == 0 ? "exact" : $"{differ} differ, by at most {most:G3}"));
        }
        Console.WriteLine();
        for (int k = 0; k < worst.Length; k++)
            Console.WriteLine($"{(k < Names.Length ? Names[k] : "sounds, beats, Read"),-20} not identical {off[k],6}   largest difference {worst[k]:G4}");

        // Many threads at once must give what one does.
        int torn = 0;
        Parallel.For(0, 200, new ParallelOptions { MaxDegreeOfParallelism = 8 }, k =>
        {
            int i = k % 7;
            var said = Floats(Path.Combine(dir, i + ".ref"));
            var got = Tracks(Run(i));
            int n = got[0].Length;
            for (int a = 0; a < got.Length; a++)
                for (int f = 0; f < n; f++)
                    if (!(Math.Abs(got[a][f] - said[a * n + f]) <= 1e-4)) { System.Threading.Interlocked.Increment(ref torn); return; }
        });
        if (torn > 0) bad = true;
        Console.WriteLine($"from 8 threads at once: {torn} of 200 wrong");
        long before = GC.GetAllocatedBytesForCurrentThread();
        int last = 0;
        var made = Run(last);
        Console.WriteLine($"memory for one line of {made.n / 100.0:F1} s: {(GC.GetAllocatedBytesForCurrentThread() - before) / 1024} KB, "
            + $"{made.n * 9 * 4 / 1024} KB of it the answer");
        Console.WriteLine($"{cases.Count} cases, {values} numbers; C# {mine:F1} ms, web {theirs:F1} ms");
        Console.WriteLine(bad ? "FAILED" : "PASSED");
        return bad ? 1 : 0;
    }
}
