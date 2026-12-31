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
        readonly PaidLeave.Tug tug = new();
        readonly float[] g = new float[PaidLeave.Tug.Out];
        readonly PaidLeave.Haul haul = new();
        readonly float[] l = new float[PaidLeave.Haul.Out];
        long hauled, haulWorst;
        int hauls;
        long spent, worst, first, sums, tugged, tugWorst;
        int tugs;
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
            for (var i = 0; i < 40; i++)
            {
                if (i == 20) tug.Yanked(i / 30.0, 1);
                tug.Step(i / 30.0, i < 10 ? 1 : i < 30 ? 2 : 0, 0.1f, 0.5f + i % 7 * 0.05f, g);
            }
            tug.Clear();
            for (var i = 0; i < 40; i++) haul.Step(0, i / 30.0, i < 30, 0.6f + i * 0.03f, -0.5f, 0.8f, l);
            haul.Clear();
        }

        static double Ms(long ticks, int over = 1) => ticks * 1e3 / Stopwatch.Frequency / Math.Max(1, over);
        public string Told => $"GRIP {calls} pictures, {Ms(spent, calls - Start):0.0000} ms a picture (the sums themselves {Ms(sums, calls - Start):0.0000}), worst {Ms(worst):0.00}, first {Start} worst {Ms(first):0.00}; TUG {tugs} ticks, {Ms(tugged, tugs):0.0000} ms each, worst {Ms(tugWorst):0.00}; HAUL {hauls} ticks, {Ms(hauled, hauls):0.0000} ms each, worst {Ms(haulWorst):0.00}";

        public void Clear() => grip.Clear();

        public void TugClear() => tug.Clear();
        public void Yanked(double t, double side) => tug.Yanked(t, (float)side);
        public void Tug(double t, int phase, double left, double bar, object to)
        {
            var at = Stopwatch.GetTimestamp();
            tug.Step(t, phase, (float)left, (float)bar, g);
            ((ITypedArray<float>)to).Write(g, 0, PaidLeave.Tug.Out, 0);
            at = Stopwatch.GetTimestamp() - at;
            tugs++;
            tugged += at;
            tugWorst = Math.Max(tugWorst, at);
        }

        /// Real hands in the brawl pull: with --new-pull, until Eric has approved it.
        public bool Pulls;
        public void HaulClear() => haul.Clear();
        public void Haul(int who, double t, bool held, double dist, double ahead, double left, object to)
        {
            var at = Stopwatch.GetTimestamp();
            haul.Step(who, t, held, (float)dist, (float)ahead, (float)left, l);
            ((ITypedArray<float>)to).Write(l, 0, PaidLeave.Haul.Out, 0);
            at = Stopwatch.GetTimestamp() - at;
            hauls++;
            hauled += at;
            haulWorst = Math.Max(haulWorst, at);
        }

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
