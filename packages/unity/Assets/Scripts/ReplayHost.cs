using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    public sealed class ReplayHost
    {
        float[] walls = new float[0], data = new float[0];
        public void Room(object boxes) { walls = ((ITypedArray<float>)boxes).ToArray(); }
        public void Place(object buffer, int n)
        {
            if (data.Length < n) data = new float[2*n];
            var a = (ITypedArray<float>)buffer;
            a.Read(0, (ulong)n, data, 0);
            ReplayCamera.Place(data, n, walls);
            a.Write(data, 0, 7, 0);
        }
    }
}
