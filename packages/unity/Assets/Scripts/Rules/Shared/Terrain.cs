// From packages/shared/src/terrain.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Seas
    {
        public List<IAabb> water;
        public List<IAabb> piers;
    }

    public sealed partial class CarOnGroundResult
    {
        public double y;
        public double nose;
        public double left;
    }

    public sealed partial class Level
    {
        /// Where its hills lie, put together at the first question about the ground. Never saved, never copied.
        internal Humps humps;
    }

    /// <summary>
    /// The hills of a level by the square they lie in: a falling crowd asks for the ground thousands of times a picture, and nearly
    /// all of it is flat. In each square the hills stand in the level's own order, so the sums come out the same to the last digit.
    /// </summary>
    internal sealed class Humps
    {
        const double SIDE = 8;
        internal readonly List<LevelHills> Of;
        internal readonly int Count;
        readonly double x0, z0;
        readonly int wide, deep;
        readonly LevelHills[][] squares;

        internal Humps(List<LevelHills> all)
        {
            (Of, Count) = (all, all.Count);
            double x1 = double.NegativeInfinity, z1 = double.NegativeInfinity;
            (x0, z0) = (double.PositiveInfinity, double.PositiveInfinity);
            foreach (var k in all)
            {
                (x0, x1) = (Math.Min(x0, k.x - k.rx), Math.Max(x1, k.x + k.rx));
                (z0, z1) = (Math.Min(z0, k.z - k.rz), Math.Max(z1, k.z + k.rz));
            }
            // A little room, so that no rounding puts the foot of a hill outside.
            (x0, z0) = (x0 - 1, z0 - 1);
            (wide, deep) = ((int)((x1 + 1 - x0) / SIDE) + 1, (int)((z1 + 1 - z0) / SIDE) + 1);
            var to = new List<LevelHills>[wide * deep];
            foreach (var k in all)
                for (var j = (int)((k.z - k.rz - 0.5 - z0) / SIDE); j <= (int)((k.z + k.rz + 0.5 - z0) / SIDE); j++)
                    for (var i = (int)((k.x - k.rx - 0.5 - x0) / SIDE); i <= (int)((k.x + k.rx + 0.5 - x0) / SIDE); i++)
                        (to[j * wide + i] ??= new List<LevelHills>()).Add(k);
            squares = new LevelHills[to.Length][];
            for (var i = 0; i < to.Length; i++) squares[i] = to[i]?.ToArray();
        }

        internal double At(double x, double z)
        {
            double a = (x - x0) / SIDE, b = (z - z0) / SIDE;
            if (!(a >= 0 && b >= 0 && a < wide && b < deep)) return 0;
            var here = squares[(int)b * wide + (int)a];
            if (here == null) return 0;
            double y = 0;
            foreach (var k in here)
            {
                var u = (x - k.x) / k.rx;
                var v = (z - k.z) / k.rz;
                var d = 1 - u * u - v * v;
                if (d > 0) y += k.h * d * d;
            }
            return y;
        }
    }

    public static class SharedTerrain
    {
        /// <summary>The ground of this level is not flat everywhere.</summary>
        public static bool Hilly(Level level) => level.terrain != null || Js.Truthy(level.hills?.Count);

        /// <summary>How far below the streets the sea lies (m).</summary>
        public const double SEA = -1.1;

        internal static readonly WeakMap<Level, Seas> seas = new WeakMap<Level, Seas>();

        /// <summary>Open water at a point: not the shore, and not the pier over it.</summary>
        public static bool OverWater(Level level, double x, double z)
        {
            if (level.edges == null) return false;
            var s = seas.Get(level) ?? SeasOf(level);
            return On(s.water, x, z) && !On(s.piers, x, z);
        }
        static Seas SeasOf(Level level)
        {
            List<IAabb> Of(string kind) =>
                level.edges.FlatMap(
                    e => e.kind == kind && e.area != null ? new List<IAabb> { e.area } : new List<IAabb>()
                );
            var s = new Seas { water = Of("water"), piers = Of("pier") };
            seas.Set(level, s);
            return s;
        }
        // Asked hundreds of times in a picture (every foot and hand near the ground): nothing may be made here.
        static bool On(List<IAabb> all, double x, double z)
        {
            for (var i = 0; i < all.Count; i++) if (all[i] is var a && x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ) return true;
            return false;
        }

        /// <summary>
        /// How far below the streets the ground is where there is a drop: the sea, or everything past the edge of the
        /// `roof` a call is played on. 0 anywhere else.
        /// </summary>
        public static double DropAt(Level level, double x, double z)
        {
            var r = level.roof;
            if (r != null)
            {
                var a = r.area;
                return x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ ? 0 : -r.drop;
            }
            return OverWater(level, x, z) ? SEA : 0;
        }

        /// <summary>The little hills of a level (`hills`), each a smooth hump that meets the flat ground without an edge.</summary>
        internal static double HumpsAt(Level level, double x, double z)
        {
            var all = level.hills;
            if (all == null || all.Count == 0) return 0;
            var near = level.humps;
            if (near == null || near.Of != all || near.Count != all.Count) level.humps = near = new Humps(all);
            return near.At(x, z);
        }

        /// <summary>
        /// Height of the ground at a point (m). A level is flat unless it has `hills` or `terrain`: a grid of heights,
        /// smoothed between its points. Off the grid the ground is flat at 0, so end a hill at 0 or behind something solid.
        /// </summary>
        public static double HeightAt(Level level, double x, double z)
        {
            var drop = DropAt(level, x, z);
            if (Js.Truthy(drop)) return drop;
            var y = level.hills != null ? HumpsAt(level, x, z) : 0;
            var t = level.terrain;
            return t != null ? y + GridAt(t, x, z) : y;
        }

        internal static double GridAt(LevelTerrain t, double x, double z)
        {
            double rows = t.heights.Count;
            double cols = t.heights[0].Count;
            var u = (x - t.at.x) / t.cell;
            var v = (z - t.at.z) / t.cell;
            if (!(u >= 0 && v >= 0 && u <= cols - 1 && v <= rows - 1)) return 0;
            var i = Math.Min(cols - 2, Math.Floor(u));
            var j = Math.Min(rows - 2, Math.Floor(v));
            var a = u - i;
            var b = v - j;
            var near = t.heights[(int)j];
            var far = t.heights[(int)(j + 1)];
            return (near[(int)i] * (1 - a) + near[(int)(i + 1)] * a) * (1 - b) + (far[(int)i] * (1 - a) + far[(int)(i + 1)] * a) * b;
        }

        /// <summary>The most a hilltop may come up between a car's wheels before it lifts the car (the body starts at 0.36).</summary>
        internal const double CLEARANCE = 0.33;

        /// <summary>
        /// How a car sits on the ground: the height of its middle, how far its nose is up and its left side is
        /// up (radians). It rests on its four wheels, so going over the top the hill passes under its belly.
        /// </summary>
        public static CarOnGroundResult CarOnGround(Level level, XZ p, double yaw, XZ half = null)
        {
            half ??= new XZ { x = 0.8, z = 1.45 };
            if (!Hilly(level)) return new CarOnGroundResult { y = 0, nose = 0, left = 0 };
            var s = V8.Sin(yaw);
            var c = V8.Cos(yaw);
            double H(double lx, double lz) => HeightAt(level, p.x + lx * c + lz * s, p.z - lx * s + lz * c);
            var fl = H(half.x, half.z);
            var fr = H(-half.x, half.z);
            var bl = H(half.x, -half.z);
            var br = H(-half.x, -half.z);
            return new CarOnGroundResult {
                y = Math.Max((fl + fr + bl + br) / 4, H(0, 0) - CLEARANCE),
                nose = V8.Atan2(fl + fr - bl - br, 4 * half.z),
                left = V8.Atan2(fl + bl - fr - br, 4 * half.x),
            };
        }
    }
}
