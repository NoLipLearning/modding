using System;
using static System.Math;

namespace PaidLeave
{
    // Right-handed scene coordinates, before the Unity presentation transform.
    public readonly struct ShotPoint
    {
        public readonly double X, Y, Z;
        public ShotPoint(double x, double y, double z) { X=x; Y=y; Z=z; }
        public double Length => Sqrt(X*X + Y*Y + Z*Z);
        public ShotPoint Scale(double s) => new ShotPoint(X*s,Y*s,Z*s);
        public ShotPoint Plus(ShotPoint v) => new ShotPoint(X+v.X,Y+v.Y,Z+v.Z);
        public ShotPoint Unit() { double d=Length; return d==0 ? this : Scale(1/d); }
    }

    public readonly struct Pellet
    {
        public readonly ShotPoint Direction;
        public readonly ShotPoint? Point;
        public readonly int? Suspect;
        public Pellet(ShotPoint direction, ShotPoint? point, bool driver, int suspect)
        {
            Direction = direction;
            Point = point;
            // The original drops index zero and never inherits the main pellet's index.
            Suspect = driver && suspect != 0 ? suspect : (int?)null;
        }
    }

    public sealed class PelletTrails
    {
        struct Streak
        {
            public ShotPoint Start, Dir;
            public double End, At;
            public bool On;
        }

        const int Capacity = 32;
        readonly Streak[] pool = new Streak[Capacity];
        public readonly float[] Matrices = new float[Capacity*16];
        int next;
        public PelletTrails() => Reset();
        /// Streaks in the air.
        public int InAir { get { var n = 0; foreach (var k in pool) if (k.On) n++; return n; } }

        public void Reset()
        {
            // Rewinding clears the pool without resetting the write cursor.
            for (int i=0; i<Capacity; ++i) { pool[i].On=false; Draw(i); }
        }

        public void Shot(ShotPoint from, Pellet main, Pellet[] others)
        {
            if (others == null || others.Length == 0) return;
            double flat = WaterGrid.Norm(main.Direction.X, main.Direction.Z);
            if (flat == 0) flat=1;
            var start = new ShotPoint(from.X-main.Direction.Z/flat*.16,from.Y-.2,from.Z+main.Direction.X/flat*.16);
            for (int i=-1; i<others.Length; i++)
            {
                var p = i < 0 ? main : others[i];
                var end = p.Point ?? from.Plus(p.Direction.Unit().Scale(48));
                var delta = end.Plus(start.Scale(-1));
                pool[next] = new Streak { Start=start, Dir=delta.Unit(), End=delta.Length, At=6, On=true };
                Draw(next);
                next = (next+1)%Capacity;
            }
        }

        public void Update(double dt)
        {
            for (int i=0; i<Capacity; i++)
            {
                ref var k = ref pool[i];
                if (!k.On) continue;
                k.At += 130*dt;
                if (k.At-5 >= k.End) k.On=false;
                Draw(i);
            }
        }

        void Draw(int index)
        {
            ref var k = ref pool[index];
            int i = index*16;
            double head = Min(k.End,k.At), tail = Max(1,k.At-5);
            if (!k.On || head <= tail)
            {
                Array.Clear(Matrices,i,16);
                Matrices[i+15]=1;
                return;
            }
            double mid = (head+tail)/2, width = .014+mid*.0075, length = head-tail;
            var p = k.Start.Plus(k.Dir.Scale(mid));
            // Quaternion rotating +Z onto the corrected line from the muzzle.
            double x = -k.Dir.Y, y = k.Dir.X, w = k.Dir.Z+1;
            if (w < 2.220446049250313e-16) { x=0; y=-1; w=0; }
            double inv = 1/Sqrt(x*x+y*y+w*w);
            x*=inv; y*=inv; w*=inv;
            Matrices[i]=(float)((1-2*y*y)*width);
            Matrices[i+1]=(float)(2*x*y*width);
            Matrices[i+2]=(float)(-2*w*y*width);
            Matrices[i+4]=(float)(2*x*y*width);
            Matrices[i+5]=(float)((1-2*x*x)*width);
            Matrices[i+6]=(float)(2*w*x*width);
            Matrices[i+8]=(float)(2*w*y*length);
            Matrices[i+9]=(float)(-2*w*x*length);
            Matrices[i+10]=(float)((1-(2*x*x+2*y*y))*length);
            Matrices[i+12]=(float)p.X;
            Matrices[i+13]=(float)p.Y;
            Matrices[i+14]=(float)p.Z;
            Matrices[i+15]=1;
        }
    }
}
