using Microsoft.ClearScript.JavaScript;
using System;
namespace PaidLeave
{
    // Reuse the same scratch buffer across calls. Only rendering reads the answers.
    public abstract class ViewPass
    {
        double[] scratch = Array.Empty<double>();
        public void Run(int op, object values, int input, int output)
        {
            int size = Math.Max(input, output);
            if (scratch.Length < size) scratch = new double[size * 2];
            var buffer = (ITypedArray<double>)values;
            buffer.Read(0, (ulong)input, scratch, 0);
            Compute(op, scratch);
            buffer.Write(scratch, 0, (ulong)output, 0);
        }
        public abstract void Compute(int op, double[] data);
    }
}
