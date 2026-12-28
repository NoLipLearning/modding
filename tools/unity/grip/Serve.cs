using System;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using PaidLeave;

/// Runs Assets/Scripts/Grip.cs, the very file Unity compiles, without Unity.
///   grip serve <port>    answers a browser one picture at a time (film.mjs, check.mjs)
///   grip check           cuffs people in every way there is, at 24 to 144 pictures a second, and looks for faults
///   grip speed <file>    plays back what a browser asked for and says what it cost
public static class Serve
{
    static readonly CultureInfo C = CultureInfo.InvariantCulture;

    static void Answer(Grip grip, string line, float[] f, float[] o)
    {
        var a = line.Split(' ');
        for (var i = 0; i < Grip.In; i++) f[i] = float.Parse(a[i + 4], C);
        grip.Hold(int.Parse(a[0], C), double.Parse(a[1], C), float.Parse(a[2], C), a[3] == "1", f, o);
    }

    public static int Main(string[] a)
    {
        if (a[0] == "check") return Check();
        if (a[0] == "speed") { Speed(a[1]); return 0; }
        var grip = new Grip();
        float[] f = new float[Grip.In], o = new float[Grip.Out];
        var web = new HttpListener();
        web.Prefixes.Add($"http://127.0.0.1:{a[1]}/");
        web.Start();
        Console.WriteLine("ready");
        while (true)
        {
            var c = web.GetContext();
            var asked = new StreamReader(c.Request.InputStream).ReadToEnd();
            c.Response.AddHeader("Access-Control-Allow-Origin", "*");
            var told = "";
            if (asked == "clear") grip.Clear();
            else if (asked != "")
            {
                Answer(grip, asked, f, o);
                told = string.Join(" ", o.Select(x => x.ToString("R", C)));
            }
            var b = Encoding.UTF8.GetBytes(told);
            c.Response.OutputStream.Write(b, 0, b.Length);
            c.Response.Close();
        }
    }

    static void Speed(string file)
    {
        var lines = File.ReadAllLines(file).Where(l => l != "" && l != "clear").ToArray();
        float[] f = new float[Grip.In], o = new float[Grip.Out];
        var asked = lines.Select(l =>
        {
            Answer(new Grip(), l, f, o);
            var a = l.Split(' ');
            return (who: int.Parse(a[0], C), t: double.Parse(a[1], C), prog: float.Parse(a[2], C), behind: a[3] == "1", f: (float[])f.Clone());
        }).ToArray();
        for (var round = 0; round < 5; round++)
        {
            var from = Stopwatch.GetTimestamp();
            long worst = 0;
            for (var n = 0; n < 40; n++)
            {
                var grip = new Grip();
                foreach (var x in asked)
                {
                    var at = Stopwatch.GetTimestamp();
                    grip.Hold(x.who, x.t, x.prog, x.behind, x.f, o);
                    worst = Math.Max(worst, Stopwatch.GetTimestamp() - at);
                }
            }
            var ms = (Stopwatch.GetTimestamp() - from) * 1e3 / Stopwatch.Frequency;
            Console.WriteLine($"{ms / 40 / asked.Length:0.00000} ms a picture, worst {worst * 1e3 / Stopwatch.Frequency:0.000}");
        }
    }

    /// Elbow and wrist as posed, on his left: hands up, held out, at his sides, already behind him.
    static readonly float[][] Poses =
    {
        new[] { 0.40f, 0.52f, 0.06f, 0.33f, 0.69f, 0.10f }, new[] { 0.25f, 0.293f, 0.126f, 0.234f, 0.271f, 0.314f },
        new[] { 0.30f, 0.25f, 0, 0.31f, 0.06f, 0.02f }, new[] { 0.36f, 0.27f, -0.05f, 0.19f, 0.21f, -0.2f },
    };

    static int Check()
    {
        const float upper = 0.196163267f, fore = 0.189806119f;
        int bad = 0, seen = 0;
        float deepest = 0, off = 0, stretched = 0, chain = 0, apart = 0, jump = 0;
        void Fault(bool on, string what) { if (on && bad++ < 20) Console.WriteLine("FAULT " + what); }
        foreach (var fight in new[] { 0f, 0.5f, 1f })
        foreach (var pose in Enumerable.Range(0, Poses.Length))
        foreach (var ends in new[] { "cuffed", "torn" })
        foreach (var who in new[] { 0, 3, 1004 })
        {
            float[] kept = null;
            foreach (var rate in new[] { 24, 30, 60, 144 })
            {
                var grip = new Grip();
                float[] f = new float[Grip.In], o = new float[Grip.Out], last = null;
                var p = Poses[pose];
                (f[0], f[1], f[3], f[4], f[5]) = (fight, 1, upper, fore, 0.463f);
                for (var i = 0; i < 2; i++)
                {
                    var side = i == 0 ? 1 : -1;
                    (f[6 + i * 3], f[7 + i * 3]) = (0.272f * side, 0.441f);
                    for (var j = 0; j < 6; j++) f[12 + i * 6 + j] = p[j] * (j % 3 == 0 ? side : 1);
                    (f[24 + i * 3], f[25 + i * 3], f[26 + i * 3]) = (-0.27f * -side, 0.45f, -0.6f);
                }
                (f[30], f[31]) = (0.7356f, 0.25f);
                var stop = ends == "torn" ? 0.7f : 1f;
                for (var n = 0; n <= rate * 2; n++)
                {
                    var t = (double)n / rate;
                    var prog = Math.Max(0.001f, (float)(t / 1.6));
                    var over = prog >= stop;
                    if (over) f[2] = ends == "cuffed" ? 1 : 0;
                    grip.Hold(who, 40 + t, over ? 0 : prog, pose == 3, f, o);
                    if (o[27] == 0) continue;
                    seen++;
                    var name = $"{who} fights {fight} pose {pose} {ends} at {t:0.00} s, {rate} a second";
                    Fault(o.Any(x => float.IsNaN(x) || Math.Abs(x) > 3), "not a number: " + name);
                    for (var i = 0; i < 2; i++)
                    {
                        var held = o[21 + i] > 0.99f && !over;
                        float X(int at) => o[i * 6 + at];
                        float Far(float x, float y, float z) => MathF.Sqrt(x * x + y * y + z * z);
                        if (held)
                        {
                            stretched = Math.Max(stretched, Math.Abs(Far(X(0) - f[6 + i * 3], X(1) - f[7 + i * 3], X(2)) - upper));
                            stretched = Math.Max(stretched, Math.Abs(Far(X(3) - X(0), X(4) - X(1), X(5) - X(2)) - fore));
                            float H(int at) => o[15 + i * 3 + at] - (X(3 + at) + (X(at) - X(3 + at)) * 0.32f);
                            off = Math.Max(off, Far(H(0), H(1), H(2)));
                        }
                        // His forearm in his own trunk: how deep, from its skin.
                        for (var k = 0; k <= 4 && held; k++)
                        {
                            float x = X(0) + (X(3) - X(0)) * k / 4, y = X(1) + (X(4) - X(1)) * k / 4, z = X(2) + (X(5) - X(2)) * k / 4;
                            if (y < -0.05f || y > 0.44f) continue;
                            var b = z < 0 ? 0.155f : 0.18f;
                            var d = MathF.Sqrt(x * x / (0.235f * 0.235f) + z * z / (b * b));
                            if (d < 1) deepest = Math.Max(deepest, (1 - d) * b);
                        }
                    }
                    if (o[23] > 0 && o[24] > 0) chain = Math.Max(chain, MathF.Sqrt(MathF.Pow(o[3] - o[9], 2) + MathF.Pow(o[4] - o[10], 2) + MathF.Pow(o[5] - o[11], 2)));
                    if (last != null && rate == 144) for (var i = 0; i < 12; i++) jump = Math.Max(jump, Math.Abs(o[i] - last[i]) * o[25]);
                    last = (float[])o.Clone();
                    // The same moment on a slower and a faster computer.
                    if (Math.Abs(t - 1) < 1e-9)
                    {
                        kept ??= (float[])o.Clone();
                        for (var i = 0; i < 21; i++) apart = Math.Max(apart, Math.Abs(kept[i] - o[i]));
                    }
                }
            }
        }
        Fault(deepest > 0.02f, "a forearm in his own body");
        Fault(off > 0.001f, "a closed hand beside the arm");
        Fault(stretched > 0.03f, "an arm longer than it is");
        Fault(chain > 0.30f, "a chain longer than it is");
        Fault(apart > 0.03f, "another picture on a slower computer");
        Console.WriteLine($"{seen} pictures. A forearm at most {deepest * 100:0.0} cm in his body; a closed hand at most {off * 100:0.0} cm off the arm; an arm at most {stretched * 100:0.0} cm too long; bracelets at most {chain * 100:0.0} cm apart; 24 against 144 pictures a second: {apart * 100:0.0} cm; furthest in a 144th of a second: {jump * 100:0.0} cm");
        Console.WriteLine(bad > 0 ? $"{bad} FAULTS" : "ok");
        return bad > 0 ? 1 : 0;
    }
}
