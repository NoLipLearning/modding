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

    /// Smoke and water beside the walls of this map: the same at any number of pictures a second, never through anything.
    static void Billow(string map, float[] b, List<Shot> shots)
    {
        var place = new Flecks();
        place.Place(b);
        var ends = new List<(List<Vector4> puffs, List<float> down)>();
        int through = 0, deep = 0, born = 0;
        foreach (var fps in new[] { 30, 60, 144, 0 })
        {
            var f = new Billows(place);
            var (smoke, water) = (f.Smoke(300), f.Water(600));
            var dice = new Random(3);
            var (puffs, drops) = (new List<float>(), new List<float>());
            born = 0;
            foreach (var s in shots)
            {
                // Half a metre from the wall and blown at it, and water thrown at it.
                var at = s.at + s.n * 0.5f;
                if (Inside(b, at, -0.02f) >= 0 || Sees(place, s.at + s.n * 0.02f, at)) continue;
                born++;
                float R() => (float)dice.NextDouble();
                for (var i = 0; i < 4; i++) puffs.AddRange(new[] { at.X, at.Y, at.Z, -s.n.X * 3, 1.5f + R(), -s.n.Z * 3, 0.3f, 0.7f + R() * 0.5f, 5, 0.1f, 0.1f, 0.1f });
                for (var i = 0; i < 8; i++) drops.AddRange(new[] { at.X, at.Y, at.Z, -s.n.X * 4 + R() - 0.5f, 1 + R(), -s.n.Z * 4 + R() - 0.5f, 0.04f, 9, i % 2 });
            }
            var down = new List<float>();
            var (t, first) = (0f, true);
            var was = new List<Vector4>();
            while (t < 3 - 1e-4f)
            {
                var dt = MathF.Min(3 - t, fps > 0 ? 1f / fps : 0.004f + (float)dice.NextDouble() * 0.09f);
                f.StepSmoke(smoke, dt, first ? puffs.ToArray() : null, null);
                f.StepWater(water, dt, first ? drops.ToArray() : null, down);
                (t, first) = (t + dt, false);
                if (fps != 60) continue;
                var now = f.All(smoke);
                through += now.Zip(was, (x, y) => Sees(place, N(y), N(x)) ? 1 : 0).Sum();
                deep += now.Count(p => Inside(b, N(p), 0.01f) >= 0);
                was = now;
            }
            ends.Add((f.All(smoke), Sorted(down)));
            if (fps != 60) continue;
            var over = f.All(smoke)[0];
            // It lights up, and everything the picture gets is a number.
            var fire = f.Seats(new[] { 0f, 0, 0, 1, 0.5f, 0, 0, 0.8f });
            f.Seen(smoke);
            f.Burn(fire, 7.3f, 1, new[] { 0f, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, over.X, over.Y - 1.5f, over.Z, 1 });
            f.Draw(new Vector3(0, 90, 0));
            Must(f.Many[Billows.Cloud] == f.Count(smoke) && f.Many[Billows.Lick] > 10 && f.Many[Billows.Ball] > 5, "smoke or fire is not in the picture");
            Must(Enumerable.Range(0, 3).All(s => f.Lumps[s].Take(f.Many[s]).All(l => float.IsFinite(Vector4.Dot(l.x + l.y + l.z, Vector4.One)))), "a lump lies nowhere");
            Must(f.Lumps[0].Take(f.Many[0]).Any(l => l.more.Z > 0.3f), "the fire does not light the smoke");
            f.Draw(Vector3.Zero);
            Must(f.Many.Sum() == 0, "drawn though nobody saw it");
        }
        // The flame out of a gun held close to a wall: in one picture at least, however slow the computer, never through the wall, then gone.
        foreach (var s in shots)
            for (var gun = 0; gun < 3; gun++)
            {
                var at = s.at + s.n * 0.2f;
                if (Sees(place, s.at + s.n * 0.02f, at)) continue;
                var f = new Billows(place);
                f.Shot(at, -s.n, gun, 1.3f);
                Must(f.StepShots(0.2f) == 1, "a flame was gone before anybody saw it");
                f.SeenMuzzles();
                f.Draw(Vector3.Zero);
                Must(f.Many[Billows.Lick] == (gun == 1 ? 6 : gun == 0 ? 7 : 8), "a flame has too few tongues");
                // How far its longest one reaches, from the middle of the lump along its own length.
                var l = f.Lumps[Billows.Lick][0];
                var (mid, tip) = (new Vector3(-l.x.W, l.y.W, l.z.W), new Vector3(-l.x.Y, l.y.Y, l.z.Y) * 0.875f);
                Must(!Sees(place, at, mid + tip), "a flame went through the wall");
                Must(f.StepShots(0.01f) == 0, "a flame stays");
            }
        static Vector3 N(Vector4 v) => new(v.X, v.Y, v.Z);
        static bool Sees(Flecks f, Vector3 a, Vector3 b) => f.Stopped(a, b, out _, out _);
        static List<float> Sorted(List<float> l) => Enumerable.Range(0, l.Count / 4).Select(i => l.GetRange(i * 4, 4)).OrderBy(x => x[0]).ThenBy(x => x[2]).ThenBy(x => x[1]).SelectMany(x => x).ToList();
        foreach (var (puffs, down) in ends)
        {
            Must(puffs.Count == ends[0].puffs.Count && puffs.Zip(ends[0].puffs, (x, y) => (x - y).Length()).All(d => d == 0), "smoke went elsewhere on another computer");
            Must(down.SequenceEqual(ends[0].down), $"water came down elsewhere on another computer ({down.Count} and {ends[0].down.Count})");
        }
        Must(born > 10 && ends[0].puffs.Count == born * 4 && ends[0].down.Count == born * 16, "smoke or water got lost");
        Must(through == 0, $"smoke went through a wall {through} times");
        Must(deep == 0, $"smoke was inside something {deep} times");
        Console.WriteLine($"{map,-22} smoke and water at {born} walls: the same every time, never through them");
    }

    /// Unity shows the side from which a triangle's cross product points at you: every ball and flame has to show its outside.
    static int InsideOut()
    {
        var bad = 0;
        foreach (var s in BillowShapes.All())
            for (var i = 0; i < s.ix.Length; i += 3)
            {
                var (a, b, c) = (s.ix[i], s.ix[i + 1], s.ix[i + 2]);
                var middle = Vector3.Zero;
                var many = 0;
                for (var k = 0; k < s.at.Length; k++) if (s.ball[k] == s.ball[a]) { middle += s.at[k]; many++; }
                if (Vector3.Dot(Vector3.Cross(s.at[b] - s.at[a], s.at[c] - s.at[a]), s.at[a] - middle / many) <= 0) bad++;
            }
        return bad;
    }

    static int Main(string[] args)
    {
        if (InsideOut() is var turned and > 0) { Console.WriteLine($"{turned} triangles of smoke and fire show their inside"); return 1; }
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
            Billow(Path.GetFileNameWithoutExtension(file), b, shots);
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

        // A big fire on the same map: 300 puffs, 520 drops and four fires.
        var h = new Billows(g);
        var (sm, wa) = (h.Smoke(300), h.Water(520));
        var seats = h.Seats(Enumerable.Range(0, 88).Select(i => i % 4 == 3 ? 1f : i % 4 == 1 ? 0 : MathF.Sin(i)).ToArray());
        times.Clear();
        for (var i = 0; i < 900; i++)
        {
            var s = all[i % all.Count];
            var o = s.at + s.n * 0.4f;
            var from = Stopwatch.GetTimestamp();
            h.StepSmoke(sm, 1 / 60f, new[] { o.X, o.Y, o.Z, 0, 2.3f, 0, 0.4f, 1.6f, 5, 0.1f, 0.1f, 0.1f }, null);
            h.StepWater(wa, 1 / 60f, Enumerable.Range(0, 8).SelectMany(k => new[] { o.X, o.Y + 1, o.Z, s.n.X * 5, 3 + k * 0.2f, s.n.Z * 5, 0.04f, 9, 0 }).ToArray(), new List<float>());
            h.Seen(sm); h.Seen(wa);
            for (var k = 0; k < 4; k++) h.Burn(seats, i / 60f + k, 1, new[] { 1f, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, o.X, 0, o.Z, 1 });
            h.Draw(Vector3.Zero);
            if (i > 300) times.Add((Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency);
        }
        times.Sort();
        Console.WriteLine($"a big fire on the largest map: {times.Average():0.00} ms a picture, 99 of 100 under {times[times.Count * 99 / 100]:0.00}, worst {times[^1]:0.00}; {h.Count(sm)} puffs, {h.Count(wa)} drops");
        return wrong > 0 ? 1 : 0;
    }
}
