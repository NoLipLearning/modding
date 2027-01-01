using System;
using System.Collections.Generic;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// The water on the ground (WaterGrid.cs, WaterSurface.cs), as render/water/waterGrid.ts and waterSurface.ts call it:
    /// `hosts.water`, left out with --old-water. The game's own code goes on saying where water comes in and asking how deep it is; for
    /// that both sides keep one list of depths. How it runs, and its whole surface, is worked out here. WaterUnity.cs draws it.
    public class WaterHost
    {
        public sealed class Pool
        {
            public WaterGrid grid;
            public WaterSurface surface;
            public ITypedArray<float> depth;
            /// The surface is not what Unity has.
            public bool fresh;
            /// In this picture, and where: sixteen numbers, a column at a time, as three.js keeps them.
            public bool seen;
            public readonly double[] at = new double[16];
            public float[] color = new float[3];
        }
        protected readonly List<Pool> pools = new();

        /// `depth`: the script's own list, one number a cell, kept for good.
        public int Make(int n, double cell, double drain, double film, object depth)
        {
            pools.Add(new Pool { grid = new WaterGrid(n, cell, drain, film), depth = (ITypedArray<float>)depth });
            return pools.Count - 1;
        }

        /// A pool the C# side keeps itself (Flecks/AirUnity.cs). `r`, `g`, `b`: in light and not as on the screen.
        public Pool Hang(WaterGrid grid, double lift, float r, float g, float b)
        {
            var p = new Pool { grid = grid, surface = new WaterSurface(grid, lift), color = new[] { r, g, b } };
            pools.Add(p);
            return p;
        }

        /// Dry, and laid out again round (x, z). `floor`, `wall`: the height of every cell, and whether water can't go there.
        public void Place(int pool, double x, double z, object floor, object wall)
        {
            var (f, w) = (((ITypedArray<float>)floor).ToArray(), ((ITypedArray<byte>)wall).ToArray());
            var (i, k) = (0, 0);
            pools[pool].grid.Place(x, z, (_, _) => f[i++], (_, _) => w[k++] != 0);
            pools[pool].fresh = true;
        }

        /// The script poured some into the list.
        void Read(Pool p)
        {
            p.depth.Read(0, (ulong)p.grid.Depth.Length, p.grid.Depth, 0);
            p.grid.Poured();
        }
        public void Push(int pool, bool poured, double x, double z, double speed)
        {
            if (poured) Read(pools[pool]);
            pools[pool].grid.Push(x, z, speed);
        }
        /// 1: something moved. 2: there is still water. Both added up.
        public int Step(int pool, bool poured, double dt)
        {
            var p = pools[pool];
            if (poured) Read(p);
            var moved = p.grid.Update(dt);
            if (moved) p.depth.Write(p.grid.Depth, 0, (ulong)p.grid.Depth.Length, 0);
            return (moved ? 1 : 0) + (p.grid.Dry ? 0 : 2);
        }

        /// What it looks like, once for each change. `color`: red, green and blue, in light and not as on the screen.
        public void Surface(int pool, double lift, double r, double g, double b)
        {
            pools[pool].surface = new WaterSurface(pools[pool].grid, lift);
            pools[pool].color = new[] { (float)r, (float)g, (float)b };
        }
        public void Draw(int pool)
        {
            pools[pool].surface.Draw();
            pools[pool].fresh = true;
        }
        /// In this picture.
        public void Seen(int pool, object matrix)
        {
            pools[pool].seen = true;
            ((ITypedArray<double>)matrix).Read(0, 16, pools[pool].at, 0);
        }
    }
}
