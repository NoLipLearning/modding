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

    /// Something blows up beside the walls of this map: its smoke and its scrap stay on that side of them, whatever moment is asked for.
    static void Boom(string map, float[] b, List<Shot> shots)
    {
        var place = new Flecks();
        place.Place(b);
        var f = new Billows(place);
        var dice = new Random(11);
        float R(float a, float c) => a + (c - a) * (float)dice.NextDouble();
        int through = 0, deep = 0, inside = 0, under = 0, went = 0, booms = 0;
        var times = new List<double>();
        var wide = 1 + Flecks.FlightTicks * 3;
        foreach (var s in shots)
        {
            var from = s.at + s.n * 0.8f;
            if (Inside(b, from, -0.02f) >= 0 || place.StoppedFar(s.at + s.n * 0.02f, from, out _, out _)) continue;
            booms++;
            var said = new List<float[]>();
            for (var i = 0; i < 45; i++)
            {
                var to = from + new Vector3(R(-5, 5), R(-0.5f, 12), R(-5, 5));
                said.Add(new[] { from.X, from.Y, from.Z, to.X, to.Y, to.Z, R(0.4f, 2.4f), 0.1f, 0.1f, 0.1f, i % 3 == 0 ? 1 : 0, i * 1.7f, 1 });
            }
            var clock = Stopwatch.GetTimestamp();
            foreach (var l in said) f.Lie(l);
            times.Add((Stopwatch.GetTimestamp() - clock) * 1000d / Stopwatch.Frequency);
            var lie = f.Lying();
            went += lie.Where((l, i) => Vector3.Distance(new(l.X, l.Y, l.Z), new(said[i][3], said[i][4], said[i][5])) > 0.5f).Count();
            deep += lie.Count(l => Inside(b, new(l.X, l.Y, l.Z), 0.001f) >= 0);
            // Reached without a wall between: along at most a few straight ways, each looked at by itself above, so the least to ask
            // is that nothing behind the wall it stands at was reached straight through it.
            through += lie.Count(l => Behind(b, s, new(l.X, l.Y, l.Z)));
            f.Draw(new Vector3(0, 90, 0));
            Must(f.Many[Billows.Cloud] == 45, "a cloud is not in the picture");
            var thrown = Enumerable.Range(0, 57).SelectMany(_ => new[] { from.X, from.Y, from.Z, R(-11, 11), R(3, 10), R(-11, 11), 0.03f }).ToArray();
            var ways = new float[57 * wide];
            place.Flights(thrown, null, ways);
            for (var i = 0; i < 57; i++)
                for (var k = 0; k < Flecks.FlightTicks; k++)
                {
                    var o = i * wide + 1 + k * 3;
                    var at = new Vector3(ways[o], ways[o + 1], ways[o + 2]);
                    if (Inside(b, at, 0.005f) >= 0) inside++;
                    if (at.Y < 0) under++;
                }
        }
        // Nothing in its way, or no wall at all: as it was asked for.
        var free = new Billows(new Flecks());
        free.Lie(new[] { 0f, 1, 0, 3, 9, 2, 1, 0, 0, 0, 0, 0, 0 });
        Must(free.Lying()[0] == new Vector4(3, 9, 2, 1), "a cloud in the open is not where it belongs");
        Must(booms > 10 && went > 0, "nothing blew up near a wall");
        Must(deep == 0, $"smoke of an explosion was inside something {deep} times");
        Must(through == 0, $"smoke of an explosion was behind the wall {through} times");
        Must(inside == 0 && under == 0, $"scrap was inside something {inside} times and under the ground {under} times");
        Console.WriteLine($"{map,-22} {booms} explosions beside walls: smoke and scrap stay out of them; {times.Average():0.00} ms a picture, worst {times.Max():0.00}");
    }
    static readonly float[] speeds = { 1 / 30f, 1 / 60f, 1 / 144f, 0 };
    /// Pepper spray, torn lumps and rain beside the walls of this map: the same on every computer, and on the right side of everything.
    static void Wet(string map, float[] b, List<Shot> shots)
    {
        var place = new Flecks();
        place.Place(b);
        var open = shots.Where(s => Inside(b, s.at + s.n * 1.2f, -0.05f) < 0 && !place.StoppedFar(s.at + s.n * 0.02f, s.at + s.n * 1.2f, out _, out _)).ToList();
        Must(open.Count > 10, "no walls to spray at");
        int deep = 0, out_ = 0, near = 0, stuck = 0, sunk = 0;
        foreach (var s in open)
        {
            // From just over a metre away, at the wall: the cone would reach two metres behind it.
            var (eye, way) = (s.at + s.n * 1.2f, -s.n);
            List<Vector4> first = null;
            foreach (var dt in speeds)
            {
                place.ClearSpray();
                place.Spray(s.seed, eye - up * 0.25f + s.n * -0.2f, eye, way, 3.4f, 0.32f, new Vector3(0.3f, 0.1f, 0.02f), 0.3f, false);
                var dice = new Random(4);
                for (var t = 0f; t < 1 - 1e-4f;) { var d = MathF.Min(1 - t, dt > 0 ? dt : 0.004f + (float)dice.NextDouble() * 0.09f); place.StepSpray(d); t += d; }
                var now = place.Hanging();
                first ??= now;
                Must(now.Count == Flecks.PerBurst && now.Zip(first, (x, y) => (x - y).Length()).All(d => d < 1e-3f), "a cloud of spray looks different on another computer");
            }
            deep += first.Count(p => Inside(b, new(p.X, p.Y, p.Z), 0.002f) >= 0);
            near += first.Count(p => Vector3.Dot(new Vector3(p.X, p.Y, p.Z) - s.at, s.n) < 0.2f);
            place.ClearSpray();
        }
        Must(near > 0 && deep == 0, $"spray was inside something {deep} times ({near} close to the wall)");
        // Where nothing is in the way it fills the rules' own cone and no more.
        var air = new Flecks();
        air.Spray(9, new(0.2f, 4.8f, 0), new(0, 5, 0), Vector3.UnitZ, 3.4f, 0.32f, Vector3.One, 0.3f, false);
        for (var i = 0; i < 32; i++) air.StepSpray(0.01f);
        var reach = 0f;
        foreach (var p in air.Hanging())
        {
            var o = new Vector3(p.X, p.Y - 5, p.Z);
            reach = MathF.Max(reach, o.Length());
            if (o.Length() > 3.4f || MathF.Acos(o.Z / o.Length()) > 0.33f) out_++;
        }
        Must(out_ == 0 && reach > 3, $"{out_} puffs are outside the cone, the farthest at {reach:0.0} m");

        // Lumps: thrown at the wall, half of them would stick. Watched at four speeds, and not at all.
        List<Vector3> rest = null;
        foreach (var dt in speeds.Append(-1))
        {
            var g = new Gobs(place);
            g.Room(400);
            var asks = new float[4096];
            var (dice, many) = (new Random(8), 0);
            void Go(float d, int one)
            {
                for (var again = 0; again < 20; again++)
                {
                    g.Step(again == 0 ? d : 0, asks, one);
                    var asked = false;
                    for (var k = 0; k < (int)asks[0]; k++)
                    {
                        var o = asks.AsSpan(1 + k * Gobs.Asks, Gobs.Asks);
                        if (o[1] != Gobs.Wall) continue;
                        asked = true;
                        if (dt == 0) stuck++;
                        g.Answer((int)o[0], (int)o[0] % 2 == 0, o[2], o[4]);
                    }
                    if (!asked) break;
                }
            }
            foreach (var s in open)
                for (var i = 0; i < 8 && many < 400; i++, many++)
                {
                    float R() => (float)dice.NextDouble() - 0.5f;
                    var (at, v) = (s.at + s.n * 0.7f, -s.n * 3 + new Vector3(R(), 1 + R(), R()) * 1.6f);
                    g.Throw(new[] { many, at.X, at.Y, at.Z, v.X, v.Y, v.Z, 0, 0, 0, 5, 4, 3, 1, 0.7f, 1, 0.5f, 0, 0, i % 3 == 0 ? 1 : 0 }, null);
                    if (dt < 0) Go(1, many);
                }
            var wait = new Random(6);
            if (dt >= 0) for (var t = 0f; t < 8;) { var d = dt > 0 ? dt : 0.004f + (float)wait.NextDouble() * 0.09f; Go(d, -1); t += d; }
            var now = Enumerable.Range(0, many).Select(i => g.Where(i)).ToList();
            Must(now.All(w => !w.moving), "a lump never comes to rest");
            rest ??= now.Select(w => w.at).ToList();
            Must(now.Zip(rest, (x, y) => (x.at - y).Length()).Max() == 0, "a lump lies elsewhere on another computer");
            if (dt == 0) sunk = now.Count(w => w.at.Y < 0 || Inside(b, w.at, 0.004f) >= 0);
        }
        Must(sunk == 0, $"{sunk} lumps lie inside something");
        Must(stuck > 10, "no lump ever came to a wall");

        // Rain: over a roof, beside it and in the room under it no drop is drawn below what is over it.
        int drops = 0, under = 0, splashes = 0;
        foreach (var s in open)
            for (var t = 0f; t < 1; t += 0.3f)
            {
                var eye = new Vector3(-(s.at.X + s.n.X), 1.5f, s.at.Z + s.n.Z);
                place.Rain(t + 100);
                var n = place.DrawAir(eye, Vector3.UnitX, up) / 4;
                for (var i = 0; i < n; i++)
                {
                    var o = i * 4 * Flecks.AirNumbers;
                    var (m, k) = (place.AirMesh, 2 * Flecks.AirNumbers);
                    Vector3 a = new(-(m[o] + m[o + 12]) / 2, (m[o + 1] + m[o + 13]) / 2, (m[o + 2] + m[o + 14]) / 2), c = new(0, m[o + k + 1], 0);
                    if (c.Y - a.Y > 0.3f) { drops++; if (a.Y < place.Top(a.X, a.Z, 0) - 0.01f) under++; }
                    else splashes++;
                }
                Must(place.DrawAir(eye, Vector3.UnitX, up) == 0, "it goes on raining when it has stopped");
            }
        Must(drops > 1000 && splashes > 20 && under == 0, $"{under} of {drops} drops of rain fall under a roof ({splashes} splashes)");
        Console.WriteLine($"{map,-22} spray at {open.Count} walls, {rest.Count} torn lumps and {drops} drops of rain: the same every time, none where it cannot be");
    }

    /// Just behind the very spot of the wall that was in front: only through the wall could it be there. (Farther off it may have come round.)
    static bool Behind(float[] b, Shot s, Vector3 p)
    {
        var i = Inside(b, s.at - s.n * 0.01f, 0);
        if (i < 0) return false;
        var into = Vector3.Dot(s.at - p, s.n);
        var thick = 2 * MathF.Abs(s.n.X * b[i + 3] + s.n.Z * b[i + 5]);
        var side = s.n.X != 0 ? MathF.Abs(p.Z - b[i + 2]) - b[i + 5] : MathF.Abs(p.X - b[i]) - b[i + 3];
        return into > thick && into < thick + 0.5f && side < -1.5f && p.Y < b[i + 1] + b[i + 4] - 1.5f;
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
            Boom(Path.GetFileNameWithoutExtension(file), b, shots);
            Wet(Path.GetFileNameWithoutExtension(file), b, shots);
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

        // A shootout in the rain: nine lumps every tenth of a second, and an extinguisher going.
        var gobs = new Gobs(g);
        gobs.Room(400);
        var back = new float[4096];
        times.Clear();
        for (var i = 0; i < 1200; i++)
        {
            var s = all[i / 6 % all.Count];
            var from = Stopwatch.GetTimestamp();
            for (var k = 0; k < 9 && i % 6 == 0; k++) gobs.Throw(new[] { (i / 6 * 9 + k) % 400, s.at.X + s.n.X, s.at.Y, s.at.Z + s.n.Z, k - 4, 2, -2, 0, 0, 0, 1, 2, 3, 1, 1, 1, 1, 0, 0, 0f }, null);
            gobs.Step(1 / 60f, back);
            if (i % 9 == 0) g.Spray((uint)i, s.at + s.n, s.at + s.n, -s.n, 3.4f, 0.3f, Vector3.One, 0.2f, true);
            g.StepSpray(1 / 60f);
            g.Rain(i / 60f);
            g.DrawAir(new(-s.at.X, 1.5f, s.at.Z), Vector3.UnitX, up);
            if (i > 300) times.Add((Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency);
        }
        times.Sort();
        Console.WriteLine($"a shootout in the rain on the largest map: {times.Average():0.00} ms a picture, 99 of 100 under {times[times.Count * 99 / 100]:0.00}, worst {times[^1]:0.00}; {gobs.Moving} lumps in the air, {g.Misty} puffs");
        return wrong > 0 ? 1 : 0;
    }
}
