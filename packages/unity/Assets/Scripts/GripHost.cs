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
        long spent, worst, first, sums;
        int calls;
        /// The first pictures pay for getting the code ready (every program does once), so they are told apart.
        const int Start = 20;

        /// Everything has run once before anybody is grabbed.
        public GripHost()
        {
            f[3] = f[4] = 0.19f;
            f[5] = 0.46f;
            for (var i = 0; i < 8; i++) grip.Hold(0, i * 0.2, i * 0.15f, false, f, o);
            grip.Clear();
        }

        static double Ms(long ticks, int over = 1) => ticks * 1e3 / Stopwatch.Frequency / Math.Max(1, over);
        public string Told => $"GRIP {calls} pictures, {Ms(spent, calls - Start):0.0000} ms a picture (the sums themselves {Ms(sums, calls - Start):0.0000}), worst {Ms(worst):0.00}, first {Start} worst {Ms(first):0.00}";

        public void Clear() => grip.Clear();

        public void Hold(int who, double t, double prog, bool behind, object from, object to)
        {
            var at = Stopwatch.GetTimestamp();
            ((ITypedArray<float>)from).Read(0, Grip.In, f, 0);
            var mid = Stopwatch.GetTimestamp();
            grip.Hold(who, t, (float)prog, behind, f, o);
            mid = Stopwatch.GetTimestamp() - mid;
            ((ITypedArray<float>)to).Write(o, 0, Grip.Out, 0);
            at = Stopwatch.GetTimestamp() - at;
            if (calls++ < Start) { first = Math.Max(first, at); return; }
            spent += at;
            sums += mid;
            worst = Math.Max(worst, at);
        }
    }
}
