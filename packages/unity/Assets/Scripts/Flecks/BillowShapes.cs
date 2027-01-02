using System;
using System.Collections.Generic;
using System.Numerics;

namespace PaidLeave
{
    /// The shapes of Billows.cs, the same as the browser's (smokePuffs.ts `cloud`, flames.ts `lump`), already swapped left and right.
    public static class BillowShapes
    {
        public sealed class Shape { public Vector3[] at, n; public float[] ball; public int[] ix; }

        /// In the order of Billows.Cloud, Lick, Ball, Torn and InAir.
        public static Shape[] All()
        {
            // A handful of balls run together, like a cloud in a comic.
            var balls = new Vector4[] { new(0, 0, 0, 0.66f), new(0.52f, -0.08f, 0.12f, 0.44f), new(-0.5f, -0.02f, 0.2f, 0.46f), new(0.08f, -0.12f, -0.52f, 0.46f), new(-0.12f, 0.42f, -0.08f, 0.46f), new(0.26f, 0.24f, 0.42f, 0.4f), new(-0.16f, -0.3f, 0.44f, 0.4f) };
            var cloud = Join(Array.ConvertAll(balls, b => Round(2, p => new Vector3(b.X, b.Y, b.Z) + p * b.W)));
            // The light falls on it as on one soft thing, not on seven balls: each corner looks half its own way and half away from the middle.
            // (Not made one long, so it runs evenly from corner to corner, also where a ball reaches the middle.)
            for (var i = 0; i < cloud.n.Length; i++) cloud.n[i] = cloud.n[i] * 0.45f + cloud.at[i] * 0.6f;
            // A ball of fire: lumpy, and drawn up to a lick at the top.
            var lick = Round(3, p =>
            {
                p *= 0.5f;
                var (k, up) = (1 + 0.16f * MathF.Sin(p.X * 11 + p.Z * 5) * MathF.Cos(p.Y * 9 + p.X * 4), MathF.Max(0, p.Y) * 2);
                return new(p.X * k * (1 - 0.45f * up) + 0.1f * up * up, p.Y * k * (1 + 0.75f * up), p.Z * k * (1 - 0.45f * up));
            });
            return new[] { cloud, lick, Round(2, p => p), Gob(), Round(2, p => p) };
        }

        /// A torn lump (lumps.ts): twelve flat sides of five corners, 2 cm from the middle to a corner.
        static Shape Gob()
        {
            var g = (1 + MathF.Sqrt(5)) / 2;
            var corners = new List<Vector3>();
            foreach (var x in new[] { -1, 1 })
                foreach (var y in new[] { -1, 1 })
                {
                    foreach (var z in new[] { -1, 1 }) corners.Add(new(x, y, z));
                    corners.Add(new(0, x / g, y * g)); corners.Add(new(x / g, y * g, 0)); corners.Add(new(x * g, 0, y / g));
                }
            var (at, n, ix) = (new List<Vector3>(), new List<Vector3>(), new List<int>());
            foreach (var a in new[] { -1, 1 })
                foreach (var b in new[] { -1, 1 })
                    foreach (var side in new Vector3[] { new(0, a * g, b), new(a * g, b, 0), new(a, 0, b * g) })
                    {
                        var up = Vector3.Normalize(side);
                        var five = corners.FindAll(c => Vector3.Dot(c, up) > 1.3f);
                        var (u, first) = (Vector3.Normalize(five[0] - up * Vector3.Dot(five[0], up)), at.Count);
                        var v = Vector3.Cross(up, u);
                        five.Sort((p, q) => MathF.Atan2(Vector3.Dot(p, v), Vector3.Dot(p, u)).CompareTo(MathF.Atan2(Vector3.Dot(q, v), Vector3.Dot(q, u))));
                        foreach (var c in five) { at.Add(Vector3.Normalize(c) * 0.02f); n.Add(up); }
                        for (var i = 1; i < 4; i++) ix.AddRange(new[] { first, first + i, first + i + 1 });
                    }
            return new Shape { at = at.ToArray(), n = n.ToArray(), ball = new float[at.Count], ix = ix.ToArray() };
        }

        /// A ball of twenty triangles, each cut into `cuts` a side.
        static Shape Round(int cuts, Func<Vector3, Vector3> bend)
        {
            var g = (1 + MathF.Sqrt(5)) / 2;
            var c = new Vector3[] { new(-1, g, 0), new(1, g, 0), new(-1, -g, 0), new(1, -g, 0), new(0, -1, g), new(0, 1, g), new(0, -1, -g), new(0, 1, -g), new(g, 0, -1), new(g, 0, 1), new(-g, 0, -1), new(-g, 0, 1) };
            var f = new[] { 0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1 };
            var (at, n, ix, known) = (new List<Vector3>(), new List<Vector3>(), new List<int>(), new Dictionary<(int, int, int), int>());
            int Corner(Vector3 a, Vector3 b, Vector3 d, int i, int j)
            {
                var p = Vector3.Normalize(a + (b - a) * ((float)i / cuts) + (d - a) * ((float)j / cuts));
                var key = ((int)MathF.Round(p.X * 1000), (int)MathF.Round(p.Y * 1000), (int)MathF.Round(p.Z * 1000));
                if (known.TryGetValue(key, out var has)) return has;
                var q = bend(p);
                at.Add(new(-q.X, q.Y, q.Z));
                n.Add(new(-p.X, p.Y, p.Z));
                return known[key] = at.Count - 1;
            }
            for (var t = 0; t < f.Length; t += 3)
            {
                var (a, b, d) = (c[f[t]], c[f[t + 1]], c[f[t + 2]]);
                for (var i = 0; i < cuts; i++)
                    for (var j = 0; j < cuts - i; j++)
                    {
                        // The other way round than three.js, because left and right are swapped (as Stage.cs does with every mesh).
                        // Wrong, and Unity shows the far inside of every ball instead of its front.
                        ix.AddRange(new[] { Corner(a, b, d, i, j), Corner(a, b, d, i, j + 1), Corner(a, b, d, i + 1, j) });
                        if (j < cuts - i - 1) ix.AddRange(new[] { Corner(a, b, d, i + 1, j), Corner(a, b, d, i, j + 1), Corner(a, b, d, i + 1, j + 1) });
                    }
            }
            return new Shape { at = at.ToArray(), n = n.ToArray(), ball = new float[at.Count], ix = ix.ToArray() };
        }

        static Shape Join(Shape[] all)
        {
            var (at, n, ball, ix) = (new List<Vector3>(), new List<Vector3>(), new List<float>(), new List<int>());
            for (var k = 0; k < all.Length; k++)
            {
                foreach (var i in all[k].ix) ix.Add(i + at.Count);
                at.AddRange(all[k].at);
                n.AddRange(all[k].n);
                foreach (var _ in all[k].at) ball.Add(k);
            }
            return new Shape { at = at.ToArray(), n = n.ToArray(), ball = ball.ToArray(), ix = ix.ToArray() };
        }
    }
}
