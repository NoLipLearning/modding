using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    public sealed class FaceHost
    {
        readonly FaceMotion motion = new FaceMotion();
        float[] rows = new float[0];

        public void Move(int seed, int tick, int count, object data)
        {
            var buffer = (ITypedArray<float>)data;
            int n = count * FaceMotion.Stride;
            if (rows.Length < n) rows = new float[2 * n];
            buffer.Read(0, (ulong)n, rows, 0);
            motion.Move(seed, tick, count, rows);
            buffer.Write(rows, 0, (ulong)n, 0);
        }
    }
}
