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
        long spent, worst;
        int calls;
        public string Told => $"BALANCE {calls} bodies drawn, {(calls > 0 ? spent * 1e3 / calls / Stopwatch.Frequency : 0):0.0000} ms each, worst {worst * 1e3 / Stopwatch.Frequency:0.00}";

        public void Clear() => balance.Clear();
        public void Forget(int who) => balance.Forget(who);
        public void Hit(int who, double t, double k, double dx, double dz, double up, double side) =>
            balance.Hit(who, t, (float)k, (float)dx, (float)dz, (float)up, (float)side);

        public void Step(int who, double t, object from, object to)
        {
            var at = Stopwatch.GetTimestamp();
            ((ITypedArray<float>)from).Read(0, Balance.In, f, 0);
            balance.Step(who, t, f, o);
            ((ITypedArray<float>)to).Write(o, 0, Balance.Out, 0);
            at = Stopwatch.GetTimestamp() - at;
            spent += at;
            worst = Math.Max(worst, at);
            calls++;
        }
    }
}
