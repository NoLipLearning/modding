// Compile alongside Assets/Scripts/ReplayCamera.cs. No Unity or ClearScript required.
using System;
using PaidLeave;

class ReplayCameraTest
{
    static void Check(bool ok) { if (!ok) throw new Exception("camera check failed"); }
    static float[] Orbit(float u)
    {
        var p = new float[32];
        p[0]=1; p[3]=1.35f; p[6]=1.55f; p[7]=7; p[8]=u;
        ReplayCamera.Place(p,32,new float[0]);
        return p;
    }
    static void Main()
    {
        // The room beyond a wall is empty, but the camera must stay on the street side.
        var wall = new float[]{2.5f,3,3.5f, .15f,3,20};
        float[] last=null;
        for(int i=0;i<=120;i++)
        {
            var shot=new float[32];
            shot[0]=1; shot[3]=1.35f; shot[6]=1.55f; shot[7]=7; shot[8]=i/120f;
            ReplayCamera.Place(shot,32,wall);
            if (shot[0]>=2.23f) throw new Exception("orbit crossed into room");
            if (last!=null) Check(Math.Abs(last[0]-shot[0])<.4 && Math.Abs(last[2]-shot[2])<.4);
            last=shot;
        }
        var middle=Orbit(.5f);
        for (int i=0; i<240; i++) Orbit(i/240f);
        Orbit(.05f);
        var seek=Orbit(.5f);
        for (int i=0;i<7;i++) Check(middle[i]==seek[i]);
        Check(Math.Abs(Orbit(.001f)[0]-Orbit(0)[0])<.001);
        Check(Math.Abs(Orbit(.999f)[2]-Orbit(1)[2])<.001);
        Check(middle[6]>=46 && middle[6]<=85);
        var p = new float[38];
        p[0]=2; p[3]=1; p[7]=4;
        p[33]=1; p[35]=p[37]=.35f; p[36]=1;
        ReplayCamera.Place(p,38,new float[]{0,1,0, .05f,2,4});
        Check(Math.Abs(p[0])>.16 && Math.Max(Math.Abs(p[0]),Math.Abs(p[2]))>.46);
        var overlap=new float[38];
        overlap[0]=2; overlap[3]=1; overlap[7]=4;
        overlap[32]=.45f; overlap[33]=1; overlap[35]=overlap[37]=.36f; overlap[36]=1;
        ReplayCamera.Place(overlap,38,new float[]{0,1,0,.05f,2,4});
        Check(Math.Abs(overlap[0])>.16 && Math.Abs(overlap[0]-.45)>.47);
        var bullet=new float[32];
        bullet[0]=9; bullet[3]=bullet[6]=1; bullet[5]=2; bullet[8]=31;
        var unobstructed=(float[])bullet.Clone();
        ReplayCamera.Place(unobstructed,32,new float[0]);
        Check(unobstructed[0]==2 && unobstructed[6]==31);
        ReplayCamera.Place(bullet,32,new float[]{1,1,0,.05f,2,4});
        Check(bullet[0]>.6 && bullet[0]<.8 && bullet[6]==31);
        var chest=new float[32];
        chest[1]=1; chest[11]=.15f; chest[23]=1.35f; chest[27]=1;
        var again=(float[])chest.Clone();
        ReplayCamera.Place(chest,32,new float[0]);
        Orbit(.95f);
        ReplayCamera.Place(again,32,new float[0]);
        Check(chest[5]==.15f);
        for(int i=0;i<7;i++) Check(chest[i]==again[i]);
        for (int k=0;k<=8;k++)
        {
            var d=new float[32]; d[0]=k; d[23]=1.35f;
            ReplayCamera.Place(d,32,new float[0]);
            for(int j=0;j<7;j++) Check(!float.IsNaN(d[j]) && !float.IsInfinity(d[j]));
            Check(d[1]>=.159 && d[6]>0);
        }
        Console.WriteLine("Replay checks passed");
    }
}
