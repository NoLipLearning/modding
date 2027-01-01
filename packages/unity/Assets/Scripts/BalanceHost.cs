using System;
using System.Diagnostics;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// What bridge/balance.ts talks to (`hosts.balance`).
    public sealed class BalanceHost
    {
        readonly Balance balance = new();
        readonly float[] f = new float[Balance.In], o = new float[Balance.Out];
        long spent, worst, first;
        int calls;
        const int Start = 20;
        public readonly bool Running;

        /// Everything has run once before anybody is shoved, so that the first shove of a call doesn't have to wait for it.
        public BalanceHost(bool running = true)
        {
            balance.running = Running = running;
            (f[3], f[20]) = (1, 1);
            for (var i = 1; i < 60; i++)
            {
                (f[0], f[4], f[8], f[20]) = (i > 20 ? 1 : 0, i % 2, 1, i is > 40 and < 45 ? 0.5f : 1);
                if (i % 20 == 0) balance.Hit(0, i / 30.0, i == 20 ? 0 : 1.3f, 1, 0, 1.5f, 0.1f);
                if (i == 30) balance.Startle(0, 1, 1, 1, 0);
                balance.Step(0, i / 30.0, f, o);
            }
            balance.Clear();
        }

        public string Told => $"BALANCE {calls} bodies worked out, {Ms(spent, calls - Start):0.0000} ms each, worst {Ms(worst):0.00}, first {Start} worst {Ms(first):0.00}";
        static double Ms(long ticks, int over = 1) => ticks * 1e3 / Stopwatch.Frequency / Math.Max(1, over);

        public void Clear() => balance.Clear();
        public void Forget(int who) => balance.Forget(who);
        public void Hit(int who, double t, double k, double dx, double dz, double up, double side) =>
            balance.Hit(who, t, (float)k, (float)dx, (float)dz, (float)up, (float)side);
        public void Startle(int who, double t, double k, double dx, double dz) =>
            balance.Startle(who, t, (float)k, (float)dx, (float)dz);

        public void Step(int who, double t, object from, object to)
        {
            var at = Stopwatch.GetTimestamp();
            ((ITypedArray<float>)from).Read(0, Balance.In, f, 0);
            balance.Step(who, t, f, o);
            ((ITypedArray<float>)to).Write(o, 0, Balance.Out, 0);
            at = Stopwatch.GetTimestamp() - at;
            if (calls++ < Start) { first = Math.Max(first, at); return; }
            spent += at;
            worst = Math.Max(worst, at);
        }
    }
}
