using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using Microsoft.ClearScript.V8.FastProxy;

namespace PaidLeave
{
    /// The short way from the script into every `ViewPass`: `hosts.quick`, left out with --old-calls. The ordinary way looks up the method,
    /// wraps the list anew and reads and writes it through the engine, about 20 microseconds each time, whatever is worked out; some pictures
    /// ask hundreds of times. This one keeps hold of each list from the start and copies straight out of it and back: about 1.3.
    public sealed class QuickCalls
    {
        sealed class Line
        {
            public ViewPass pass;
            public ITypedArray<double> list;
            public int room, op, input, output;
            public double[] scratch;
            public Action<IntPtr> go;
        }
        readonly List<Line> lines = new();

        /// `values`: the script's own list, the same one for good. Back: its number for the function below, or -1 when the part isn't a
        /// `ViewPass` and is called the ordinary way.
        public int Open(object pass, object values)
        {
            if (!(pass is ViewPass part)) return -1;
            var l = new Line { pass = part, list = (ITypedArray<double>)values };
            l.room = (int)l.list.Length;
            l.scratch = new double[l.room];
            l.go = at =>
            {
                Marshal.Copy(at, l.scratch, 0, l.input);
                l.pass.Compute(l.op, l.scratch);
                Marshal.Copy(l.scratch, 0, at, l.output);
            };
            lines.Add(l);
            return lines.Count - 1;
        }

        /// (line, what to do, how many numbers go in, how many come back).
        public readonly V8FastHostFunction Run;
        public QuickCalls() => Run = new V8FastHostFunction("quick", 4, (bool made, in V8FastArgs a, in V8FastResult r) =>
        {
            var l = lines[a.GetInt32(0)];
            (l.op, l.input, l.output) = (a.GetInt32(1), a.GetInt32(2), a.GetInt32(3));
            // Past the end of the list would be somebody else's memory.
            if (l.input < 0 || l.output < 0 || l.input > l.room || l.output > l.room) throw new ArgumentOutOfRangeException($"{l.pass.GetType().Name} {l.op}: {l.input} in, {l.output} out, room for {l.room}");
            l.list.InvokeWithDirectAccess(l.go);
            r.SetUndefined();
        });
    }
}
