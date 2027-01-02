using System;
using System.Diagnostics;
using UnityEngine;
using UnityEngine.Scripting;

namespace PaidLeave.Core
{
    /// Sweeps the memory a little in every picture, and never while somebody asks for some (Sweeping.cs). `--old-sweep`: as Unity does it.
    /// In the editor Unity doesn't allow it.
    public sealed class SweepUnity
    {
        readonly Sweeping when = new Sweeping(SystemInfo.systemMemorySize);
        readonly bool on;
        double took, longest;
        long most;

        public SweepUnity(bool old)
        {
            on = !old && !Application.isEditor && GarbageCollector.isIncremental;
            if (on) GarbageCollector.GCMode = GarbageCollector.Mode.Manual;
        }

        /// At the end of a picture.
        public void Turn()
        {
            var used = GC.GetTotalMemory(false);
            most = Math.Max(most, used);
            if (!on) return;
            var share = when.Share(used);
            if (share == 0) return;
            using var timed = Timed.Of("memory: sweeping");
            var from = Stopwatch.GetTimestamp();
            var more = false;
            if (share < 0) GC.Collect(); else more = GarbageCollector.CollectIncremental((ulong)(share * 1e6));
            var ms = (Stopwatch.GetTimestamp() - from) * 1000d / Stopwatch.Frequency;
            (took, longest) = (took + ms, Math.Max(longest, ms));
            if (!more) when.Done(GC.GetTotalMemory(false));
        }

        /// The speed test counts from here.
        public void Begin() => (took, longest, most) = (0, 0, 0);
        public string Said => on
            ? FormattableString.Invariant($"sweeping by ourselves: {took:0} ms in all, longest {longest:0.0}, {when.Rounds} rounds and {when.Stops} stops since the start, most memory {most >> 20} MB")
            : $"sweeping as Unity does it, most memory {most >> 20} MB";

        public void Dispose() { if (on) GarbageCollector.GCMode = GarbageCollector.Mode.Enabled; }
    }
}
