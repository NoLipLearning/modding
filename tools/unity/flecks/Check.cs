// See check.mjs. Takes the folder with the maps' boxes, prints one line for each map and ends with 1 if anything is wrong.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Numerics;
using PaidLeave;

static class Check
{
    static int wrong;
    static readonly float[] grey = { 0.5f, 0.5f, 0.45f, 0.3f, 0.3f, 0.3f };
    static readonly Vector3 up = Vector3.UnitY;

    sealed class Shot { public Vector3 at, n; public int what; public float[] pane; public uint seed; }

    static void Fire(Flecks f, Shot s, bool fly)
    {
        f.Hit(s.seed, s.at, s.n, s.pane != null ? 22 : 9, 2.6f, 1, fly, s.what, grey, s.pane, null);
        if (!fly) return;
        f.Dust(s.seed + 1, s.at, s.n, 3, new Vector3(0.6f));
        // Somebody hit half a metre in front of it, the blood flying at it.
        f.Blood(s.seed + 2, s.at + s.n * 0.5f, -s.n, 41, 5, new Vector3(0.14f, 0, 0), null);
    }

    static float[] Read(string file) { var b = File.ReadAllBytes(file); var f = new float[b.Length / 4]; Buffer.BlockCopy(b, 0, f, 0, b.Length); return f; }

    /// Places on the sides of what stands there, with nothing else in front.
    static List<Shot> Shots(float[] b, int many)
    {
        var dice = new Random(7);
        var to = new List<Shot>();
        float R(float a, float c) => a + (c - a) * (float)dice.NextDouble();
        for (var tries = 0; to.Count < many && tries < 20000; tries++)
        {
            var i = dice.Next(b.Length / 6) * 6;
            Vector3 mid = new(b[i], b[i + 1], b[i + 2]), half = new(b[i + 3], b[i + 4], b[i + 5]);
            var side = dice.Next(4);
            var n = side switch { 0 => Vector3.UnitX, 1 => -Vector3.UnitX, 2 => Vector3.UnitZ, _ => -Vector3.UnitZ };
            var y = R(Math.Max(0.2f, mid.Y - half.Y), Math.Min(2.2f, mid.Y + half.Y));
            if (y < mid.Y - half.Y || y > mid.Y + half.Y) continue;
            var at = new Vector3(mid.X + (side < 2 ? n.X * half.X : R(-half.X, half.X)), y, mid.Z + (side < 2 ? R(-half.Z, half.Z) : n.Z * half.Z));
            if (Inside(b, at + n * 0.15f, -0.1f) >= 0) continue;
            var s = new Shot { at = at, n = n, what = to.Count % 9, seed = (uint)(to.Count * 7919 + 3) };
            if (s.what == Flecks.Glass && to.Count % 2 == 0)
            {
                var across = Vector3.Cross(up, n) * 0.3f;
                var (p, q, r, u) = (at - across - up * 0.15f, at + across - up * 0.15f, at + across + up * 0.3f, at - across + up * 0.3f);
                s.pane = new[] { p, q, r, p, r, u }.SelectMany(v => new[] { v.X, v.Y, v.Z }).ToArray();
            }
            to.Add(s);
        }
        return to;
    }

    /// The box this place is in, deeper than `deep`; -1 if in none.
    static int Inside(float[] b, Vector3 p, float deep)
    {
        for (var i = 0; i < b.Length; i += 6)
            if (MathF.Abs(p.X - b[i]) < b[i + 3] - deep && MathF.Abs(p.Y - b[i + 1]) < b[i + 4] - deep && MathF.Abs(p.Z - b[i + 2]) < b[i + 5] - deep) return i;
        return -1;
    }

    static void Must(bool good, string what) { if (good) return; wrong++; Console.WriteLine("  WRONG: " + what); }

    static int Main(string[] args)
    {
        foreach (var file in Directory.GetFiles(args[0], "*.boxes").OrderBy(x => x))
        {
            var b = Read(file);
            var shots = Shots(b, 45);
            Must(shots.Count == 45, "too few places to hit");
            // Everybody's own computer: 30, 60 and 144 pictures a second, and one that stutters.
            var marks = new List<List<float[]>>();
            var ends = new List<List<(Vector3 at, bool still, bool stays)>>();
            int most = 0, bad = 0;
            foreach (var fps in new[] { 30, 60, 144, 0, -1 })
            {
                var f = new Flecks();
                f.Place(b);
                var down = new List<float[]>();
                void Down() { var l = f.Landed(); for (var i = 0; i < l.Length; i += 8) down.Add(l[i..(i + 8)]); }
                var dice = new Random(5);
                foreach (var s in shots)
                {
                    Fire(f, s, fps >= 0);
                    if (fps < 0) continue;
                    // The next one a third of a second later, while the first pieces still fly.
                    for (var t = 0f; t < 1 / 3f;) { var dt = fps > 0 ? 1f / fps : 0.004f + (float)dice.NextDouble() * 0.09f; f.Step(dt); Down(); t += dt; }
                    if (fps == 60) bad += f.All().Count(p => p.stays && (p.at.Y < 0 || Inside(b, p.at, 0.012f) >= 0));
                }
                for (var i = 0; i < 1300; i++) { f.Step(1 / 120f); Down(); }
                if (fps >= 0) marks.Add(down.OrderBy(m => m[0]).ThenBy(m => m[1]).ThenBy(m => m[2]).ToList());
                most = Math.Max(most, f.Count);
                ends.Add(f.All().Where(p => p.stays).OrderBy(p => p.at.X).ThenBy(p => p.at.Z).ToList());
                Must(f.Moving == 0 && f.InAir == 0, $"{fps}: {f.Moving} still moving, {f.InAir} in the air");
            }
            // Pieces are kept in order of the throws, and grit takes places too, so only compare while there was room for all.
            for (var i = 1; i < ends.Count; i++)
            {
                Must(ends[i].Count == ends[0].Count, $"{ends[i].Count} pieces instead of {ends[0].Count}");
                var far = ends[0].Zip(ends[i], (x, y) => Vector3.Distance(x.at, y.at)).DefaultIfEmpty().Max();
                Must(far == 0, $"a piece lies {far} m from where it lies on another computer");
            }
            // Drops: the same marks everywhere, and every mark on the floor or on the side of something.
            foreach (var m in marks) Must(m.Count == marks[0].Count && m.Zip(marks[0], (x, y) => x.SequenceEqual(y)).All(x => x), "blood came down elsewhere on another computer");
            var loose = marks[0].Count(m => m[1] > 0.001f && Inside(b, new Vector3(m[0] - m[3] * 0.01f, m[1] - m[4] * 0.01f, m[2] - m[5] * 0.01f), -0.001f) < 0);
            Must(loose == 0, $"{loose} marks of blood hang in the air");
            Must(marks[0].Count > 200 && marks[0].Any(m => m[4] < 0.5f), "hardly any blood came down");
            Must(bad == 0, $"{bad} times a piece was inside something or under the floor");
            var sunk = ends[0].Count(p => p.at.Y < 0 || Inside(b, p.at, 0.004f) >= 0);
            Must(sunk == 0, $"{sunk} pieces lie inside something");
            Console.WriteLine($"{Path.GetFileNameWithoutExtension(file),-22} {b.Length / 6,5} boxes, {shots.Count} hits, {ends[0].Count} pieces and {marks[0].Count} marks of blood, the same every time");
        }

        // What it costs: a shot every tenth of a second for twenty seconds, 60 pictures a second.
        var town = Read(Directory.GetFiles(args[0], "*.boxes").OrderByDescending(x => new FileInfo(x).Length).First());
        var g = new Flecks();
        g.Place(town);
        var all = Shots(town, 60);
        var times = new List<double>();
        for (var i = 0; i < 1200; i++)
        {
            var from = Stopwatch.GetTimestamp();
            if (i % 6 == 0) Fire(g, all[i / 6 % all.Count], true);
            g.Step(1 / 60f);
            if (g.Changed) g.DrawPieces();
            g.DrawAir(Vector3.Zero, Vector3.UnitX, up);
            if (i > 200) times.Add((Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency);
        }
        times.Sort();
        Console.WriteLine($"ten shots a second on the largest map: {times.Average():0.00} ms a picture, 99 of 100 under {times[times.Count * 99 / 100]:0.00}, worst {times[^1]:0.00}; {g.Count} pieces");
        Must(g.Count <= Flecks.Pieces, "too many pieces");
        return wrong > 0 ? 1 : 0;
    }
}
