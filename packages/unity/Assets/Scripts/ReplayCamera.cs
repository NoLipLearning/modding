using System;
using static System.Math;

namespace PaidLeave
{
    /// One recording sample in, one lens pose out. No previous frame, Unity objects or wall clock.
    public static class ReplayCamera
    {
        const double Pad = .115;
        static double Unit(double x) => Min(1, Max(0, x));
        static double Smooth(double x) => x*x*(3-2*x);
        static double Wrap(double a) => Atan2(Sin(a), Cos(a));

        // Clip a segment from the action to the lens against padded walls.
        // A lens in the empty room behind a wall passes a point-only test.
        static bool Slab(double offset, double step, double half, ref double enter, ref double exit)
        {
            if (Abs(step)<1e-8) return Abs(offset)<=half;
            double a=(-half-offset)/step, b=(half-offset)/step;
            enter=Max(enter,Min(a,b));
            exit=Min(exit,Max(a,b));
            return enter<=exit;
        }

        static double Clear(float[] walls, double x, double y, double z,
                            double dx, double dy, double dz)
        {
            double nearest=1;
            for (int i=0;i<walls.Length;i+=6)
            {
                double enter=0, exit=nearest;
                if (Slab(x-walls[i],dx,walls[i+3]+.24,ref enter,ref exit) &&
                    Slab(z-walls[i+2],dz,walls[i+5]+.24,ref enter,ref exit) &&
                    Slab(y-walls[i+1],dy,walls[i+4]+.24,ref enter,ref exit) && enter>0)
                    nearest=enter;
            }
            return nearest;
        }

        // Pick a single side and radius for the whole shot. The same inputs
        // give the same path on a seek, with no side switches as the lens moves.
        static double Arc(float[] walls, double x, double y, double z, double heading,
                          double radius, double sweep)
        {
            double clear=1;
            for (int i=0;i<=16;i++)
            {
                double k=i/16.0, angle=heading-(26+111*k)*sweep;
                clear=Min(clear,Clear(walls,x,y,z,Sin(angle)*radius,.85+.9*k,Cos(angle)*radius));
            }
            return clear;
        }

        // Row layout in bridge/replayCamera.ts. 0 = mount, 1 = recording time, 2..4 = anchor.
        // Then mount-specific cues. 29 = floor. 32 onwards = people's boxes (centre and half size).
        public static void Place(float[] a, int n, float[] walls)
        {
            int kind = (int)a[0];
            double t=a[1], x=a[2], y=a[3], z=a[4], pitch=0, yaw=0, roll=0, fov=74;
            double tx=x, ty=y, tz=z, span=0;
            bool aim = false;
            switch (kind)
            {
                case 0: // Chest. A short, time-local lag follows a turn across the angle seam.
                    double gap = Max(.001, a[18]-a[12]);
                    double phase = Unit((t-a[18])/Max(.001,a[26]-a[18]));
                    double vx=a[21]+(a[24]-a[21])*phase, vz=a[22]+(a[25]-a[22])*phase;
                    double walk = a[27] > 0 ? 0 : Unit(Sqrt(vx*vx+vz*vz)/3.5);
                    double lag = Min(.06,gap);
                    double turn=Wrap(a[19]-a[13])/gap, nod=(a[20]-a[14])/gap;
                    if (phase > .0001)
                    {
                        turn += (Wrap(a[5]-a[19])/Max(.001,t-a[18])-turn)*phase;
                        nod += ((a[6]-a[20])/Max(.001,t-a[18])-nod)*phase;
                    }
                    yaw = a[5]-Max(-.16,Min(.16,turn*lag));
                    pitch = a[6]-Max(-.11,Min(.11,nod*lag))+a[7]*.02+a[10];
                    double side=a[8]*a[9]+.017*walk*Sin(t*8);
                    x += -Sin(yaw)*.18 + Cos(yaw)*side;
                    z += -Cos(yaw)*.18 - Sin(yaw)*side;
                    y += a[23]+(a[28]-a[23])*Smooth(phase) + .004*Sin(t*1.7) - .012*walk*Cos(t*16) - .06*Abs(a[8]);
                    roll = a[11] + (a[27] > 0 ? 0 : .012*walk*Sin(t*8)-.2*a[8]);
                    fov += 2*walk*walk;
                    break;
                case 9: // Bullet close-up. Keep the lens on the visible side of a wall.
                    double sx=a[5]-x, sy=a[6]-y, sz=a[7]-z;
                    double visible=Clear(walls,x,y,z,sx,sy,sz);
                    x+=sx*visible; y+=sy*visible; z+=sz*visible;
                    fov=a[8]; aim=true;
                    break;
                case 1: // Follow the start of a long trajectory from the shooter's side.
                    double u=Unit(a[8]), k=u*u*u*(10+u*(-15+6*u));
                    double dx=x-a[5], dz=z-a[7], length=Sqrt(dx*dx+dz*dz);
                    span=Min(length,8);
                    double focus=length>8 ? 4/length : .5;
                    tx=x-dx*focus; tz=z-dz*focus;
                    ty=Max(a[29]+.95,y+(a[6]-y)*focus-.18);
                    double heading=Atan2(dx,dz), radius=Max(3.75,span*.87+1.55);
                    double sweep=PI/180;
                    double left=Arc(walls,tx,ty,tz,heading,radius,sweep);
                    double right=Arc(walls,tx,ty,tz,heading,radius,-sweep);
                    if (right>left) sweep=-sweep;
                    double angle=heading-(26+111*k)*sweep;
                    radius-=.42*Pow(Sin(PI*u),2);
                    double ox=Sin(angle)*radius, oz=Cos(angle)*radius, oy=.85+.9*k;
                    double scale=Min(Max(left,right),Clear(walls,tx,ty,tz,ox,oy,oz));
                    x=tx+ox*scale; z=tz+oz*scale; y=ty+oy*scale;
                    aim=true;
                    break;
                case 2: // Fixed shop mount
                    tx=a[5]; ty=a[6]; tz=a[7]; fov=88; aim=true;
                    break;
                case 3: // Windshield
                    yaw=a[5]+PI; pitch=-.03; fov=100;
                    x-=Sin(yaw)*.95; y+=1.28; z-=Cos(yaw)*.95;
                    break;
                case 4: // Recorded, time-filtered K9 harness
                    double stride=t*2.6*2*PI, run=a[7], ahead=.09+.21*run;
                    yaw=a[6]+PI;
                    x-=Sin(yaw)*ahead; z-=Cos(yaw)*ahead;
                    y=a[29]+.45+.043*run*Sin(stride);
                    pitch=a[5]+.035*run*Cos(stride); roll=.024*run*Sin(stride/2); fov=99;
                    break;
                case 5: // FPV
                    double buzz=.0012+a[8]*.0022+a[9]*.012;
                    pitch=a[5]+Sin(t*97)*buzz; yaw=a[6]+Sin(t*83+1)*buzz; roll=a[7]+Sin(t*71+2)*buzz;
                    y+=.05; fov=88+Min(12,a[10]*.6);
                    break;
                case 6: // Opening shot of the pilots
                    double rise=Smooth(Unit((a[6]-8.8)/1.6)), slide=Smooth(Unit(a[6]/12));
                    ty+=1.1+.3*rise; tz-=.02;
                    x+=2.6+a[5]*1.05-.35*slide; y+=1.3-.12*rise; z+=-.62+.1*slide;
                    aim=true; fov=52;
                    break;
                case 7: // Fallen without a recorded skeleton
                    yaw=a[5]; pitch=.05; roll=PI/2-.12;
                    x-=Sin(yaw)*.3; y=a[29]+.22; z-=Cos(yaw)*.3;
                    break;
                case 8: // Lens on the recorded chest, including a tumbling officer
                    x+=a[6]*.1+a[7]*.2; y+=a[9]*.1+a[10]*.2; z+=a[12]*.1+a[13]*.2;
                    pitch=Asin(Max(-1,Min(1,a[10]))); yaw=Atan2(-a[7],-a[13]); roll=Atan2(-a[8],a[9]);
                    break;
            }
            y=Max(a[29]+.16,y);
            // Resolve the union of overlapping boxes. A series of shortest pushes can bounce
            // forever between a wall and a spectator. Instead find the shortest clear axis.
            if (Inside(walls,0,walls.Length,x,y,z) || Inside(a,32,n,x,y,z))
            {
                double best=double.PositiveInfinity, bx=x, by=y, bz=z;
                for (int direction=0;direction<6;direction++)
                {
                    int axis=direction/2;
                    double sign=direction%2==0 ? 1 : -1;
                    double cx=x, cy=y, cz=z, distance=0;
                    while (distance < best)
                    {
                        double d=Exit(walls,0,walls.Length,cx,cy,cz,axis,sign);
                        if (d==0) d=Exit(a,32,n,cx,cy,cz,axis,sign);
                        if (d==0) { best=distance; bx=cx; by=cy; bz=cz; break; }
                        distance+=d;
                        if (axis==0) cx+=sign*d;
                        else if (axis==1) cy+=sign*d;
                        else cz+=sign*d;
                        if (cy<a[29]+.16) break;
                    }
                }
                x=bx; y=by; z=bz;
            }
            if (aim)
            {
                double h=Sqrt((x-tx)*(x-tx)+(z-tz)*(z-tz));
                yaw=Atan2(x-tx,z-tz); pitch=Atan2(ty-y,h);
                if (kind==1) fov=Max(46,Min(85,360/PI*Atan2(1.45+.31*span,h)));
            }
            a[0]=(float)x; a[1]=(float)y; a[2]=(float)z;
            a[3]=(float)pitch; a[4]=(float)yaw; a[5]=(float)roll; a[6]=(float)fov;
        }

        static bool Inside(float[] boxes,int first,int n,double x,double y,double z)
            => Exit(boxes,first,n,x,y,z,0,1)>0;

        static double Exit(float[] boxes,int first,int n,double x,double y,double z,int axis,double sign)
        {
            for (int i=first;i<n;i+=6)
            {
                if (Abs(x-boxes[i])>=boxes[i+3]+Pad || Abs(y-boxes[i+1])>=boxes[i+4]+Pad ||
                    Abs(z-boxes[i+2])>=boxes[i+5]+Pad) continue;
                double coordinate=axis==0 ? x : axis==1 ? y : z;
                return boxes[i+3+axis]+Pad+.001+sign*(boxes[i+axis]-coordinate);
            }
            return 0;
        }
    }
}
