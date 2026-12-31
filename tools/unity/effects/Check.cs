// Plays the same scenes twice in the game's own engine, once as the browser works them out and once with the C# of the Unity
// version, and compares every number. Run through check.mjs.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Numerics;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using PaidLeave;

public sealed class Clock
{
    public double Now() => Stopwatch.GetTimestamp() * 1000d / Stopwatch.Frequency;
}

/// The surface of the water, which in the game only WaterUnity.cs reads.
public sealed class Water : WaterHost
{
    public void Look(int pool, object at, object normal)
    {
        var s = pools[pool].surface;
        ((ITypedArray<float>)at).Write(s.Position, 0, (ulong)s.Position.Length, 0);
        ((ITypedArray<float>)normal).Write(s.Normal, 0, (ulong)s.Normal.Length, 0);
    }
}

/// The flames of Billows.cs, one list for each picture, as three.js would have the matrices.
public sealed class Flames
{
    readonly Billows b = new(new Flecks());
    public int Draw(int kind, double t, object bits, object cuts, object into)
    {
        b.Through(((ITypedArray<float>)cuts).ToArray());
        if (kind == 8) b.Trail((float)t, ((ITypedArray<float>)bits).ToArray());
        else b.Licks((float)t, ((ITypedArray<float>)bits).ToArray());
        b.Draw(new Vector3(0, 1.6f, 9));
        var n = b.Many[Billows.Lick];
        var to = new float[n * 15];
        for (var i = 0; i < n; i++)
        {
            var l = b.Lumps[Billows.Lick][i];
            // Unity's mirror undone.
            new[] { l.x.X, -l.y.X, -l.z.X, -l.x.Y, l.y.Y, l.z.Y, -l.x.Z, l.y.Z, l.z.Z, -l.x.W, l.y.W, l.z.W, l.color.X, l.color.Y, l.color.Z }.CopyTo(to, i * 15);
        }
        if (n > 0) ((ITypedArray<float>)into).Write(to, 0, (ulong)to.Length, 0);
        return n;
    }
}

public static class Check
{
    static Dictionary<string, double[]> Play(string script, bool unity, bool quick, Dictionary<string, double> cost)
    {
        using var js = new V8ScriptEngine();
        js.AddHostObject("clock", new Clock());
        js.Execute("globalThis.hosts = {}; globalThis.console = { log() {}, warn() {}, error() {}, info() {} };");
        if (unity)
        {
            var hosts = (ScriptObject)js.Global.GetProperty("hosts");
            hosts.SetProperty("water", new Water());
            hosts.SetProperty("hits", new HitHost());
            hosts.SetProperty("fireFX", new FireHost());
            hosts.SetProperty("flames", new Flames());
        }
        if (quick) ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("quick", new QuickCalls());
        js.Execute("scenes.js", script);
        var told = (ScriptObject)js.Evaluate("scenes.play()");
        var numbers = (ScriptObject)told.GetProperty("numbers");
        var ms = (ScriptObject)told.GetProperty("ms");
        foreach (var name in ms.PropertyNames) cost[name] = Convert.ToDouble(ms.GetProperty(name));
        return numbers.PropertyNames.ToDictionary(n => n, n => ((ITypedArray<double>)numbers.GetProperty(n)).ToArray());
    }

    public static int Main(string[] args)
    {
        var script = File.ReadAllText(args[0]);
        var (then, slow, now) = (new Dictionary<string, double>(), new Dictionary<string, double>(), new Dictionary<string, double>());
        var a = Play(script, false, false, then);
        Play(script, true, false, slow);
        var b = Play(script, true, true, now);
        var bad = 0;
        Console.WriteLine($"{"what",-12}{"numbers",10}{"furthest off",15}{"old ms",10}{"--old-calls",14}{"C# ms",10}");
        foreach (var (name, x) in a)
        {
            var y = b[name];
            var off = x.Length == y.Length ? 0 : double.PositiveInfinity;
            var where = -1;
            for (var i = 0; i < x.Length && i < y.Length; i++)
            {
                var d = x[i].Equals(y[i]) ? 0 : Math.Abs(x[i] - y[i]);
                if (d > off || double.IsNaN(d)) (off, where) = (double.IsNaN(d) ? double.PositiveInfinity : d, i);
            }
            // A tenth of a millimetre: most of it is worked out in half as many digits.
            var fine = off < 1e-4 && x.Length > 0;
            if (!fine) bad++;
            Console.WriteLine($"{name,-12}{x.Length,10}{off,15:0.0e+00}{then[name],10:0.0}{slow[name],14:0.0}{now[name],10:0.0}{(fine ? "" : $"   NOT THE SAME ({x.Length} and {y.Length}, at {where}: {(where < 0 ? "" : x[where] + " and " + y[where])})")}");
        }
        Console.WriteLine(bad == 0 ? "All the same." : $"{bad} NOT the same.");
        return bad == 0 ? 0 : 1;
    }
}
