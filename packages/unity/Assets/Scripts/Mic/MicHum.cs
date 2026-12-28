using System;
using System.Diagnostics;

namespace PaidLeave
{
    /// A microphone that hears a hum, half a second on and half a second off: for checks, which never open the real one.
    public sealed class MicHum : IMic
    {
        readonly double pitch;
        readonly Stopwatch since = new();
        long at;
        public MicHum(double pitch) => this.pitch = pitch;
        public string State => since.IsRunning ? "on" : "denied";
        public int Rate => 48000;
        public void Open() { since.Restart(); at = 0; }
        public void Close() => since.Reset();
        public int Read(float[] to)
        {
            var n = (int)Math.Min(to.Length, (long)(since.Elapsed.TotalSeconds * Rate) - at);
            for (var i = 0; i < n; i++, at++) to[i] = at / (Rate / 2) % 2 == 0 ? 0.25f * (float)Math.Sin(at * 2 * Math.PI * pitch / Rate) : 0;
            return Math.Max(n, 0);
        }
    }
}
