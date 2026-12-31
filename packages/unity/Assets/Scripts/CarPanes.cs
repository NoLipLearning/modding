using System;
using System.Collections.Generic;

namespace PaidLeave
{
    public sealed class CarPanes
    {
        public enum Pane { Front, Back, Driver, Passenger, RearLeft, RearRight }
        readonly List<(Pane pane,float[] mesh,int offset,float[] whole)> faces = new();
        int shown;
        public bool Glint => (shown & 1) == 0;

        public static ShotPoint SideCentre(double[][] corners, double[] sill, double[] eave, int side)
        {
            double x=0, y=0, z=0;
            foreach(var c in corners)
            {
                x+=side*(sill[1]+(c[1]-sill[0])/(eave[0]-sill[0])*(eave[1]-sill[1]));
                y+=c[1];
                z+=c[0];
            }
            return new ShotPoint(x,y,z).Scale(1d/corners.Length);
        }

        public static ShotPoint EndCentre(double[] lo, double[] hi) =>
            new ShotPoint(0,(lo[1]+hi[1])/2,(lo[0]+hi[0])/2);

        // Bind once while shut, before a window winds down or a door swings.
        public void Bind(Pane pane, ShotPoint centre, ShotPoint quadCentre, float[] positions, int offset)
        {
            if(centre.Plus(quadCentre.Scale(-1)).Length > .09) return;
            var whole=new float[18];
            Array.Copy(positions,offset,whole,0,18);
            faces.Add((pane,positions,offset,whole));
        }

        public void Set(int broken)
        {
            if(shown==broken) return;
            foreach(var f in faces)
            {
                int bit=1<<(int)f.pane;
                if(((shown^broken)&bit)==0) continue;
                for(int i=0;i<6;i++)
                    Array.Copy(f.whole,(broken&bit)==0 ? i*3 : 0,f.mesh,f.offset+i*3,3);
            }
            shown=broken;
        }
    }
}
