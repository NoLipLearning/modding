using System;
using static System.Math;

namespace PaidLeave
{
    // JS evaluates expressions in double precision, rounding only on Float32Array writes.
    public sealed class WaterGrid
    {
        public const double Step = 1d / 30;
        public readonly int N;
        public readonly double Cell;
        public readonly float[] Depth, Floor, Rush;
        public readonly bool[] Wall;
        public double X0 { get; private set; }
        public double Z0 { get; private set; }
        public bool Dry { get; private set; } = true;
        readonly float[] fx, fz, share;
        readonly double drain, film;
        double left;

        public WaterGrid(int n = 64, double cell = .3, double drain = .00012, double film = .005)
        {
            N = n;
            Cell = cell;
            this.drain = drain;
            this.film = film;
            int count = n * n;
            Depth = new float[count];
            Floor = new float[count];
            Rush = new float[count];
            Wall = new bool[count];
            fx = new float[count];
            fz = new float[count];
            share = new float[count];
        }

        void ClearFlows()
        {
            Dry = true;
            Array.Clear(fx, 0, fx.Length);
            Array.Clear(fz, 0, fz.Length);
            Array.Clear(Rush, 0, Rush.Length);
        }

        public void Place(double x, double z, Func<double,double,double> floor = null,
                          Func<double,double,bool> wall = null)
        {
            X0 = x - N * Cell / 2;
            Z0 = z - N * Cell / 2;
            left = 0;
            ClearFlows();
            Array.Clear(Depth, 0, Depth.Length);
            for (int j = 0; j < N; j++)
            for (int i = 0; i < N; i++)
            {
                double px = X0 + (i + .5) * Cell, pz = Z0 + (j + .5) * Cell;
                Floor[j*N+i] = (float)(floor?.Invoke(px,pz) ?? 0);
                Wall[j*N+i] = wall?.Invoke(px,pz) ?? false;
            }
        }

        /// Somebody wrote into Depth directly (WaterHost.cs): there may be water now.
        public void Poured() => Dry = false;

        int At(double x, double z)
        {
            int i = (int)Math.Floor((x-X0)/Cell), j = (int)Math.Floor((z-Z0)/Cell);
            return i < 0 || j < 0 || i >= N || j >= N ? -1 : j*N+i;
        }

        public double DepthAt(double x, double z) { int c = At(x,z); return c >= 0 ? Depth[c] : 0; }

        public double Volume()
        {
            double sum = 0;
            foreach (float d in Depth) sum += d;
            return sum * Cell * Cell * 1000;
        }

        void Pour(double x, double z, double height)
        {
            int c = At(x,z);
            if (c < 0 || Wall[c]) return;
            Depth[c] = (float)(Depth[c] + height);
            Dry = false;
        }

        public void Add(double x, double z, double litres, double r = 0)
        {
            double h = litres / 1000 / (Cell * Cell) / (r > 0 ? 5 : 1);
            Pour(x,z,h);
            if (r <= 0) return;
            Pour(x+r,z,h);
            Pour(x-r,z,h);
            Pour(x,z+r,h);
            Pour(x,z-r,h);
        }

        public void Push(double x, double z, double speed)
        {
            int c = At(x,z);
            if (c < N || c >= Depth.Length-N || c%N == 0 || c%N == N-1 || Depth[c] < film) return;
            double f = speed * Depth[c] * Cell;
            fx[c] = (float)(fx[c]+f);
            fx[c-1] = (float)(fx[c-1]-f);
            fz[c] = (float)(fz[c]+f);
            fz[c-N] = (float)(fz[c-N]-f);
        }

        public bool Update(double dt)
        {
            if (Dry) return false;
            left = Min(left+dt, Step*4);
            bool moved = false;
            while (left >= Step)
            {
                left -= Step;
                Advance();
                moved = true;
            }
            return moved;
        }

        float Flow(float[] flow, int c, int d, double height)
        {
            if (Wall[c] || Wall[d]) return 0;
            double f = flow[c]*.965 + Step*9.81*Cell*(height-Floor[d]-Depth[d])*Min(Cell,.25);
            return Depth[f > 0 ? c : d] > film ? (float)f : 0;
        }

        void Advance()
        {
            double area = Cell*Cell;
            for (int c = 0; c < Depth.Length; c++)
            {
                double h = (double)Floor[c]+Depth[c];
                fx[c] = c%N == N-1 ? 0 : Flow(fx,c,c+1,h);
                fz[c] = c+N >= Depth.Length ? 0 : Flow(fz,c,c+N,h);
            }
            // Limit each pipe using its upstream cell's available depth.
            for (int c = 0; c < Depth.Length; c++)
            {
                double outgoing = Max(0d,fx[c])+Max(0d,fz[c])+
                    (c%N > 0 ? Max(0d,-fx[c-1]) : 0)+(c >= N ? Max(0d,-fz[c-N]) : 0);
                double available = Max(0,Depth[c]-film)*area;
                share[c] = outgoing*Step > available ? (float)(available/(outgoing*Step)) : 1;
            }
            for (int c = 0; c < Depth.Length; c++)
            {
                if (fx[c] != 0) fx[c] *= share[fx[c] > 0 ? c : c+1];
                if (fz[c] != 0) fz[c] *= share[fz[c] > 0 ? c : c+N];
            }
            bool any = false;
            for (int c = 0; c < Depth.Length; c++)
            {
                double w = c%N > 0 ? fx[c-1] : 0, u = c >= N ? fz[c-N] : 0;
                double d = Max(0, Depth[c]+(w+u-fx[c]-fz[c])*Step/area-drain*Step);
                Depth[c] = (float)d;
                double v = d > film ? Norm(w+fx[c],u+fz[c])/2/(Cell*d) : 0;
                Rush[c] = (float)(Rush[c]+(Min(3,v)-Rush[c])*.2);
                any |= d > 0;
            }
            if (!any) ClearFlows();
        }

        internal static double Norm(double x, double y, double z = 0)
        {
            double m = Max(Abs(x),Max(Abs(y),Abs(z)));
            if (m == 0) return 0;
            x /= m; y /= m; z /= m;
            double a = x*x, b = y*y, sum = a+b;
            return Sqrt(sum+(z*z-(sum-a-b)))*m;
        }
    }
}
