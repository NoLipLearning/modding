using System;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// Draws a `WaterGrid` the way every liquid is drawn: one solid glossy sheet (render/water/waterSurface.ts). The round
    /// lumpy edge is the painter's: it reads `Depths` (also `userData["waterDepths"]`) through the corners' `cellAt`, smooths
    /// them over 4 x 4 cells and leaves out what is thinner than `Edge` times its lobes.
    public sealed class WaterSurface : IWaterSheet
    {
        /// Deeper than it is, so a hand's depth of water can be seen from standing height.
        const double TALLER = 1.6;
        /// Thinner than this is a damp patch and is not drawn.
        public const double Edge = 0.0042;

        readonly WaterGrid grid;
        readonly double lift;
        readonly Mesh mesh;
        readonly BufferAttribute position, normal;
        /// The height of the water in every cell, as half floats.
        public readonly ushort[] Depths;

        public Object3D Mesh => mesh;

        public WaterSurface(WaterGrid grid, double lift = 0.022, Color color = null)
        {
            this.grid = grid;
            this.lift = lift;
            int n = grid.N;
            var cell = grid.Cell;
            var geo = new BufferGeometry();
            var pos = new float[n * n * 3];
            var nor = new float[n * n * 3];
            var at = new float[n * n * 2];
            var index = new int[(n - 1) * (n - 1) * 6];
            var l = 0;
            for (var j = 0; j < n; j++)
                for (var i = 0; i < n; i++)
                {
                    var c = j * n + i;
                    pos[c * 3] = (float)((i + 0.5) * cell);
                    pos[c * 3 + 2] = (float)((j + 0.5) * cell);
                    nor[c * 3 + 1] = 1;
                    at[c * 2] = i + 0.5f;
                    at[c * 2 + 1] = j + 0.5f;
                    if (i < n - 1 && j < n - 1)
                    {
                        index[l++] = c; index[l++] = c + n; index[l++] = c + 1;
                        index[l++] = c + 1; index[l++] = c + n; index[l++] = c + n + 1;
                    }
                }
            geo.SetIndex(new PaidLeave.Three.Index(index));
            geo.SetAttribute("cellAt", new BufferAttribute(at, 2));
            geo.SetAttribute("position", position = new BufferAttribute(pos, 3));
            geo.SetAttribute("normal", normal = new BufferAttribute(nor, 3));
            Depths = new ushort[n * n];
            var mat = Liquid.LiquidMaterial(color ?? new Color(Liquid.LIQUID.water.pool), true);
            mesh = new Mesh(geo, mat);
            mesh.name = "water";
            mesh.frustumCulled = false;
            mesh.castShadow = false;
            mesh.receiveShadow = true;
            mesh.visible = false;
            mesh.userData["waterDepths"] = Depths;
        }

        /// A wall has no water in it: the water next to it is drawn running on into it, not down to nothing.
        double Sample(int c, int from) => grid.Depth[grid.Wall[c] ? from : c];

        public void Draw()
        {
            mesh.visible = !grid.Dry;
            if (!mesh.visible) return;
            mesh.position.Set(grid.X0, lift, grid.Z0);
            int n = grid.N;
            var cell = grid.Cell;
            float[] depth = grid.Depth, floor = grid.Floor, pos = position.array, nor = normal.array;
            var wall = grid.Wall;
            for (var j = 0; j < n; j++)
                for (var i = 0; i < n; i++)
                {
                    var c = j * n + i;
                    var e = Sample(i < n - 1 ? c + 1 : c, c);
                    var w = Sample(i != 0 ? c - 1 : c, c);
                    var s = Sample(j < n - 1 ? c + n : c, c);
                    var o = Sample(j != 0 ? c - n : c, c);
                    var h = wall[c] ? Math.Max(Math.Max(e, w), Math.Max(s, o)) : depth[c] * 0.36 + (e + w + s + o) * 0.16;
                    pos[c * 3 + 1] = (float)(floor[c] + h * TALLER);
                    // Steeper than it is, so the gloss breaks up where it is moving and lies flat where it is not.
                    var nx = ((w - e) * 5) / cell;
                    var nz = ((o - s) * 5) / cell;
                    var l = 1 / Js.Hypot(nx, 1, nz);
                    nor[c * 3] = (float)(nx * l);
                    nor[c * 3 + 1] = (float)l;
                    nor[c * 3 + 2] = (float)(nz * l);
                    Depths[c] = Half(h);
                }
            position.needsUpdate = true;
            normal.needsUpdate = true;
        }

        /// The browser drops the last bits of a half float instead of rounding to the nearest.
        static ushort Half(double h)
        {
            int bits = BitConverter.SingleToInt32Bits((float)Math.Min(65504, h));
            int e = (bits >> 23) - 127;
            if (e < -27) return 0;
            if (e < -14) return (ushort)((1024 >> (-e - 14)) + ((bits & 0x7fffff) >> (-e - 1)));
            return (ushort)(((e + 15) << 10) + ((bits & 0x7fffff) >> 13));
        }
    }
}
