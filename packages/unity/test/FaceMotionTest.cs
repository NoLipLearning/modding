// Compile with Assets/Scripts/FaceMotion.cs alone.
using System;
using PaidLeave;
class FaceMotionTest
{
    static float[] Sample(FaceMotion motion, int t, int seed = 71, bool shut = false)
    {
        var row = new float[FaceMotion.Stride * 2];
        for (int b = 0; b < row.Length; b += FaceMotion.Stride)
        {
            row[b+4] = row[b+5] = row[b+53] = row[b+54] = 1;
            row[b+50] = b / FaceMotion.Stride;
            row[b+41] = row[b+60] = 1;
            row[b+45] = shut ? 1 : 0;
        }
        motion.Move(seed, t, 2, row);
        return row;
    }
    static void Check(bool ok) { if (!ok) throw new Exception("face check failed"); }
    static void Main()
    {
        var emphasis = new FaceMotion();
        Sample(emphasis, 0);
        var vowel = new float[FaceMotion.Stride];
        vowel[4]=vowel[5]=.8f;
        vowel[41]=vowel[42]=vowel[44]=vowel[49]=vowel[60]=1;
        emphasis.Move(71,1,1,vowel);
        if (vowel[11]<=0 || vowel[12]<=0 || vowel[19]<=0)
            throw new Exception("rounded vowel has no cheek or lip response");
        var closed = Sample(emphasis,2,71,true);
        Check(closed[41]<=.081 && closed[42]<=.081);
        // Changing targets sampled once vs four times per tick.
        var once = new FaceMotion();
        var four = new FaceMotion();
        for (int i=0;i<600;i++)
        {
            var input = new float[FaceMotion.Stride];
            input[4]=input[5]=.85f; input[53]=input[54]=1;
            input[51]=(float)Math.Sin(i*.11); input[41]=input[49]=(float)(.5+.5*Math.Sin(i*.4));
            input[60]=i%50<25?1:0; input[59]=i>=400 && i<430?1:0;
            var expected=(float[])input.Clone();
            once.Move(71,i,1,expected);
            if(input[59]>0) Check(expected[41]==0);
            for (int frame=0;frame<4;frame++)
            {
                var actual=(float[])input.Clone();
                four.Move(71,i,1,actual);
                for (int j=0;j<55;j++) Check(expected[j]==actual[j] && !float.IsInfinity(actual[j]));
            }
        }
        var a = new FaceMotion();
        var b = new FaceMotion();
        bool blink = false;
        for (int i = 0; i <= 300; i++)
        {
            var f = Sample(a,i);
            blink |= f[4] == 0;
            Check(f[6] != f[FaceMotion.Stride+6]);
            Check(Sample(a,i,71,true)[41] == f[41]);
            if (i%3 == 0)
            {
                var other = Sample(b,i);
                for (int j = 0; j < f.Length; j++) Check(f[j] == other[j]);
            }
        }
        Check(blink && Sample(a,301,71,true)[41] < .1);
        Check(Sample(a,0)[6] == Sample(new FaceMotion(),0)[6]);
        Check(Sample(a,0,72)[6] != Sample(b,0)[6]);
        Console.WriteLine("Face checks passed");
    }
}
