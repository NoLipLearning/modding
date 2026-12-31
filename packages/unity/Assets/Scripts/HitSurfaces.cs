using System;
using static System.Math;

namespace PaidLeave
{
    public sealed class ClothHoles
    {
        public readonly double[] Slots = new double[32];
        int next;
        public int Count => Min(8,next);
        public ClothHoles() => Mend();
        public void Mend()
        {
            next=0;
            Array.Clear(Slots,0,Slots.Length);
            for (int i=3; i<Slots.Length; i+=4) Slots[i]=1;
        }
        public void CopyFrom(ClothHoles old)
        {
            Array.Copy(old.Slots, Slots, Slots.Length);
            next=old.next;
        }

        // Ordered double-sided intersections in scaled local rest coordinates.
        public void Pierce(double[] distances, ShotPoint[] points, double entry, double exit)
        {
            double last=-1;
            for(int i=0; i<distances.Length; i++)
            {
                if(distances[i]-last < .03) continue;
                last=distances[i];
                int offset=(next++%8)*4;
                Slots[offset]=points[i].X;
                Slots[offset+1]=points[i].Y;
                Slots[offset+2]=points[i].Z;
                Slots[offset+3]=(i==0 ? entry : exit)/(1.78/1.96);
            }
        }
    }

    public static class PanelDents
    {
        // Ordinary car vertices in car space. Larger vehicles still use Crumple.
        public static ShotPoint Bend(ShotPoint v, (double x,double z,double deep)[] dents)
        {
            double x=v.X, y=v.Y, z=v.Z;
            double crease=.72+.28*Sin(y*23+x*9)*Sin(x*17+z*21+1.3);
            foreach(var d in dents)
            {
                int end=Abs(d.z)>2.4-.5 ? Sign(d.z) : 0;
                if(end!=0)
                {
                    double k=Max(0,Min(1,(z*end-(2.4-1.15))/1.1));
                    double mid=1-.45*Min(1,Abs(x-d.x)/1.1);
                    z-=end*k*k*.52*d.deep*mid*crease;
                    y+=k*(1-k)*(v.Y>.75 ? .75 : -.08)*d.deep*mid;
                }
                else
                {
                    double r=WaterGrid.Norm(x-d.x,(y-.75)*.9,z-d.z)/.75;
                    if(r<1) x-=Sign(d.x)*(1-r*r)*.2*d.deep*crease;
                }
            }
            return new ShotPoint(x,y,z);
        }
    }
}
