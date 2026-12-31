using System;
using static System.Math;

namespace PaidLeave
{
    public sealed class WaterSurface
    {
        public readonly float[] Position, Normal, CellAt;
        public readonly ushort[] Depths;
        public readonly int[] Indices;
        public readonly WaterGrid Grid;
        public readonly double Lift;
        public bool Visible { get; private set; }

        public WaterSurface(WaterGrid grid, double lift = .022)
        {
            Grid = grid;
            Lift = lift;
            int n = grid.N, size = n*n;
            Position = new float[size*3];
            Normal = new float[size*3];
            CellAt = new float[size*2];
            Depths = new ushort[size];
            Indices = new int[(n-1)*(n-1)*6];
            int k = 0;
            for (int c = 0; c < size; c++)
            {
                int i = c%n, j = c/n;
                Position[3*c] = (float)((i+.5)*grid.Cell);
                Position[3*c+2] = (float)((j+.5)*grid.Cell);
                Normal[3*c+1] = 1;
                CellAt[2*c] = i+.5f;
                CellAt[2*c+1] = j+.5f;
                if (i+1 == n || j+1 == n) continue;
                Indices[k++] = c;
                Indices[k++] = c+n;
                Indices[k++] = c+1;
                Indices[k++] = c+1;
                Indices[k++] = c+n;
                Indices[k++] = c+n+1;
            }
        }

        // The reference truncates the half mantissa instead of rounding to nearest.
        static ushort HalfDepth(double h)
        {
            int bits = BitConverter.SingleToInt32Bits((float)Min(65504,h));
            int e = (bits >> 23)-127;
            if (e < -27) return 0;
            if (e < -14) return (ushort)((1024 >> (-e-14))+((bits & 0x7fffff) >> (-e-1)));
            return (ushort)(((e+15)<<10)+((bits & 0x7fffff)>>13));
        }

        double Sample(int cell, int from) => Grid.Depth[Grid.Wall[cell] ? from : cell];

        public void Draw()
        {
            Visible = !Grid.Dry;
            if (!Visible) return;
            int n = Grid.N;
            for (int c = 0; c < n*n; c++)
            {
                double e = Sample(c%n == n-1 ? c : c+1,c), w = Sample(c%n == 0 ? c : c-1,c);
                double s = Sample(c+n >= n*n ? c : c+n,c), o = Sample(c < n ? c : c-n,c);
                double h = Grid.Wall[c] ? Max(Max(e,w),Max(s,o)) : Grid.Depth[c]*.36+(e+w+s+o)*.16;
                Position[3*c+1] = (float)(Grid.Floor[c]+h*1.6);
                double x = (w-e)*5/Grid.Cell, z = (o-s)*5/Grid.Cell;
                double inv = 1/WaterGrid.Norm(x,1,z);
                Normal[3*c] = (float)(x*inv);
                Normal[3*c+1] = (float)inv;
                Normal[3*c+2] = (float)(z*inv);
                Depths[c] = HalfDepth(h);
            }
        }
    }
}
