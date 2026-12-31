using System;
using System.Diagnostics;
using System.IO;
using System.Text.RegularExpressions;
using Microsoft.ClearScript.V8;

namespace PaidLeave
{
    // One sample spans two successive returns from Stage.Draw. Keep disk I/O outside the timed interval.
    internal sealed class BusyProfile
    {
        const string Name = "m1-busy";
        readonly V8ScriptEngine engine;
        readonly string folder;
        readonly bool heap;
        readonly Row[] rows;
        int count, lastTick;
        long previous;
        double draw;
        bool active;

        struct Row
        {
            public int tick;
            public double interval, drawMs;
            public ulong v8;
            public long managed, unity;
        }

        public BusyProfile(V8ScriptEngine engine, string root, bool heap, int frames = 600)
        {
            this.engine = engine;
            this.heap = heap;
            rows = new Row[frames];
            folder = Path.Combine(root, "M1-" + Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(folder);
        }

        public bool Frame(int tick, double cumulativeDrawMs, Func<long> allocated)
        {
            if (!active)
            {
                if (tick < 0) return false;
                if (!engine.BeginCpuProfile(Name, V8CpuProfileFlags.EnableSampleCollection))
                    throw new InvalidOperationException("V8 could not start M1");
                active = true;
            }
            else if (tick < lastTick) return true;
            else
            {
                long now = Stopwatch.GetTimestamp();
                ref var row = ref rows[count];
                row.tick = tick;
                row.interval = (now - previous) * 1000d / Stopwatch.Frequency;
                row.drawMs = cumulativeDrawMs - draw;
                if (count % 30 == 0 || count == rows.Length - 1)
                {
                    row.v8 = engine.GetRuntimeHeapInfo().UsedHeapSize;
                    row.managed = GC.GetTotalMemory(false);
                    row.unity = allocated();
                }
                count++;
                previous = now;
            }
            lastTick = tick;
            draw = cumulativeDrawMs;
            if (count == 0) previous = Stopwatch.GetTimestamp();
            return count == rows.Length;
        }

        public void Cancel()
        {
            if (!active) return;
            active = false;
            engine.EndCpuProfile(Name);
        }

        public string Save(Func<string> source)
        {
            if (!active) return null;
            active = false;
            var cpu = engine.EndCpuProfile(Name);
            if (count == 0) return null;
            using (var file = File.CreateText(Path.Combine(folder, "busy.cpuprofile"))) cpu.WriteJson(file);
            using (var file = File.CreateText(Path.Combine(folder, "frames.csv")))
            {
                file.WriteLine("frame,tick,interval_ms,draw_ms,v8_used_bytes,managed_bytes,unity_allocated_bytes");
                for (int i = 0; i < count; i++)
                {
                    var r = rows[i];
                    file.Write(FormattableString.Invariant($"{i + 1},{r.tick},{r.interval:F5},{r.drawMs:F5},"));
                    file.WriteLine(i % 30 == 0 || i == rows.Length - 1
                        ? FormattableString.Invariant($"{r.v8},{r.managed},{r.unity}") : ",,");
                }
            }
            // esbuild emits a module banner before each file. Keep dependency boundaries too.
            using (var file = File.CreateText(Path.Combine(folder, "modules.tsv")))
            using (var reader = new StringReader(source()))
            {
                var marker = new Regex(@"^\s*// (\S+\.[cm]?[jt]sx?)\s*$");
                int line = 0;
                while (reader.ReadLine() is string s)
                {
                    var match = marker.Match(s);
                    if (match.Success) file.WriteLine(line + "\t" + match.Groups[1].Value);
                    line++;
                }
            }
            if (heap && count == rows.Length)
            {
                using var stream = File.Create(Path.Combine(folder, "end.heapsnapshot"));
                engine.WriteRuntimeHeapSnapshot(stream);
            }
            return folder;
        }
    }
}
