using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    /// <summary>
    /// mulberry32: small, fast and the same everywhere. Every random choice in the rules goes through this.
    /// </summary>
    public sealed class Rng
    {
        uint s;

        /// <summary>Set by a test to see every number that is drawn.</summary>
        public static Action<double> Drawn;

        public Rng(double seed) => SetState(seed);

        public double Next()
        {
            unchecked
            {
                s += 0x6d2b79f5;
                var t = s;
                t = (t ^ (t >> 15)) * (t | 1);
                t ^= t + (t ^ (t >> 7)) * (t | 61);
                var x = (t ^ (t >> 14)) / 4294967296d;
                Drawn?.Invoke(x);
                return x;
            }
        }

        public double Range(double a, double b) => a + Next() * (b - a);

        public T Pick<T>(List<T> items)
        {
            var i = (int)(Next() * items.Count);
            if (items.Count == 0) throw new Exception("pick from empty list");
            return items[i];
        }

        /// <summary>Where it is in the row of numbers, so a snapshot can go on with exactly the same ones.</summary>
        public double State() => s;

        public void SetState(double to) => s = unchecked((uint)Js.Int32(to));
    }

    public static class RngRules
    {
        public static Rng CreateRng(double seed) => new Rng(seed);
    }
}
