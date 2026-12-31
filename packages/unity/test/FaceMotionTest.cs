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
