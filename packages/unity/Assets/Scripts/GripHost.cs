using System;
using System.Diagnostics;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// What bridge/grip.ts talks to (`hosts.grip`).
    public sealed class GripHost
    {
        readonly Grip grip = new();
        readonly float[] f = new float[Grip.In], o = new float[Grip.Out];
        long spent, worst;
        int calls;
        public string Told => $"GRIP {calls} pictures, {(calls > 0 ? spent * 1e3 / calls / Stopwatch.Frequency : 0):0.0000} ms a picture, worst {worst * 1e3 / Stopwatch.Frequency:0.00}";

        public void Clear() => grip.Clear();

        public void Hold(int who, double t, double prog, bool behind, object from, object to)
        {
            var at = Stopwatch.GetTimestamp();
            ((ITypedArray<float>)from).Read(0, Grip.In, f, 0);
            grip.Hold(who, t, (float)prog, behind, f, o);
            ((ITypedArray<float>)to).Write(o, 0, Grip.Out, 0);
            at = Stopwatch.GetTimestamp() - at;
            spent += at;
            worst = Math.Max(worst, at);
            calls++;
        }
    }
}
