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
///   grip trace <file>    the same, but writes down what Balance.cs answered
/// and the same three for Balance.cs, people with weight
public static class Serve
{
    static readonly CultureInfo C = CultureInfo.InvariantCulture;

    static void Answer(Grip grip, string line, float[] f, float[] o)
    {
        var a = line.Split(' ');
        for (var i = 0; i < Grip.In; i++) f[i] = float.Parse(a[i + 4], C);
        grip.Hold(int.Parse(a[0], C), double.Parse(a[1], C), float.Parse(a[2], C), a[3] == "1", f, o);
    }

    /// What Balance.cs is asked: `b clear`, `b forget WHO`, `b hit WHO t k dx dz up side`, `b startle WHO t k dx dz`, `b step WHO t ...`.
    static bool Weigh(Balance b, string[] a, float[] f, float[] o)
    {
        float F(int i) => float.Parse(a[i], C);
        if (a[1] == "clear") b.Clear();
        else if (a[1] == "forget") b.Forget(int.Parse(a[2], C));
        else if (a[1] == "startle") b.Startle(int.Parse(a[2], C), double.Parse(a[3], C), F(4), F(5), F(6));
        else if (a[1] == "hit") b.Hit(int.Parse(a[2], C), double.Parse(a[3], C), F(4), F(5), F(6), F(7), F(8));
        else
        {
            for (var i = 0; i < Balance.In; i++) f[i] = F(i + 4);
            b.Step(int.Parse(a[2], C), double.Parse(a[3], C), f, o);
            return true;
        }
        return false;
    }

    /// What Tug.cs is asked: `g clear`, `g yank t side`, `g step t phase left bar`.
    static bool Tugs(Tug g, string[] a, float[] o)
    {
        if (a[1] == "clear") g.Clear();
        else if (a[1] == "yank") g.Yanked(double.Parse(a[2], C), float.Parse(a[3], C));
        else { g.Step(double.Parse(a[2], C), int.Parse(a[3], C), float.Parse(a[4], C), float.Parse(a[5], C), o); return true; }
        return false;
    }

    /// What Haul.cs is asked: `h clear`, `h step who t held dist ahead left`.
    static bool Pull(Haul g, string[] a, float[] o)
    {
        if (a[1] == "clear") { g.Clear(); return false; }
        g.Step(int.Parse(a[2], C), double.Parse(a[3], C), a[4] == "1", float.Parse(a[5], C), float.Parse(a[6], C), float.Parse(a[7], C), o);
        return true;
    }

    public static int Main(string[] a)
    {
        if (a[0] == "check") return Check() + Weighed() + Hauled() + Pulled();
        if (a[0] == "trace")
        {
            var b = new Balance();
            float[] x = new float[Balance.In], y = new float[Balance.Out];
            foreach (var l in File.ReadAllLines(a[1]).Where(l => l.StartsWith("b ")))
                Console.WriteLine(Weigh(b, l.Split(' '), x, y) ? $"{string.Join(" ", l.Split(' ').Take(4))} in {string.Join(" ", x.Skip(3).Select(v => v.ToString("0.00", C)))} out {string.Join(" ", y.Select(v => v.ToString("0.00", C)))}" : l);
            return 0;
        }
        if (a[0] == "speed") { Speed(a[1]); return 0; }
        var grip = new Grip();
        var balance = new Balance();
        var tug = new Tug();
        var haul = new Haul();
        var o5 = new float[Haul.Out];
        var o3 = new float[Tug.Out];
        float[] f = new float[Grip.In], o = new float[Grip.Out], o2 = new float[Balance.Out];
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
            else if (asked.StartsWith("b ")) told = Weigh(balance, asked.Split(' '), f, o2) ? string.Join(" ", o2.Select(x => x.ToString("R", C))) : "";
            else if (asked.StartsWith("g ")) told = Tugs(tug, asked.Split(' '), o3) ? string.Join(" ", o3.Select(x => x.ToString("R", C))) : "";
            else if (asked.StartsWith("h ")) told = Pull(haul, asked.Split(' '), o5) ? string.Join(" ", o5.Select(x => x.ToString("R", C))) : "";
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
        var all = File.ReadAllLines(file);
        var hauled = all.Where(l => l.StartsWith("g ")).Select(l => l.Split(' ')).ToArray();
        if (hauled.Length > 0)
        {
            var o4 = new float[Tug.Out];
            for (var round = 0; round < 5; round++)
            {
                var from = Stopwatch.GetTimestamp();
                for (var n = 0; n < 200; n++) { var g = new Tug(); foreach (var a in hauled) Tugs(g, a, o4); }
                Console.WriteLine($"tug {(Stopwatch.GetTimestamp() - from) * 1e3 / Stopwatch.Frequency / 200 / hauled.Length:0.00000} ms a tick");
            }
        }
        var pulled = all.Where(l => l.StartsWith("h ")).Select(l => l.Split(' ')).ToArray();
        if (pulled.Length > 0)
        {
            var o6 = new float[Haul.Out];
            for (var round = 0; round < 5; round++)
            {
                var from = Stopwatch.GetTimestamp();
                for (var n = 0; n < 200; n++) { var g = new Haul(); foreach (var a in pulled) Pull(g, a, o6); }
                Console.WriteLine($"haul {(Stopwatch.GetTimestamp() - from) * 1e3 / Stopwatch.Frequency / 200 / pulled.Length:0.00000} ms a tick");
            }
        }
        Heavy(all.Where(l => l.StartsWith("b ")).Select(l => l.Split(' ')).ToArray());
        var lines = all.Where(l => l != "" && l != "clear" && !l.StartsWith("b ") && !l.StartsWith("g ") && !l.StartsWith("h ")).ToArray();
        if (lines.Length == 0) return;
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

    static void Heavy(string[][] asked)
    {
        if (asked.Length == 0) return;
        float[] f = new float[Balance.In], o = new float[Balance.Out];
        for (var round = 0; round < 5; round++)
        {
            long spent = 0, worst = 0;
            var n = 0;
            for (var k = 0; k < 40; k++)
            {
                var b = new Balance();
                foreach (var a in asked)
                {
                    if (a[1] != "step") { Weigh(b, a, f, o); continue; }
                    for (var i = 0; i < Balance.In; i++) f[i] = float.Parse(a[i + 4], C);
                    var (who, t) = (int.Parse(a[2], C), double.Parse(a[3], C));
                    var at = Stopwatch.GetTimestamp();
                    b.Step(who, t, f, o);
                    at = Stopwatch.GetTimestamp() - at;
                    (spent, worst, n) = (spent + at, Math.Max(worst, at), n + 1);
                }
            }
            Console.WriteLine($"balance {spent * 1e3 / Stopwatch.Frequency / n:0.00000} ms a body, worst {worst * 1e3 / Stopwatch.Frequency:0.000}");
        }
    }

    /// Everybody thrown about in every way there is: a push, blows from all round, stopping dead, limping, getting up.
    static int Weighed()
    {
        int bad = 0, seen = 0;
        float apart = 0, left = 0, most = 0, jump = 0;
        void Fault(bool on, string what) { if (on && bad++ < 20) Console.WriteLine("FAULT " + what); }
        foreach (var what in new[] { "shove", "blow", "shot", "stop", "limp", "rise", "forty", "bang", "bangs", "bend", "back" })
        foreach (var from in Enumerable.Range(0, 8))
        foreach (var yaw in new[] { 0f, 2.4f })
        foreach (var who in new[] { 1, 2 })
        {
            float[] kept = null;
            foreach (var rate in new[] { 30, 60, 120 })
            {
                var b = new Balance();
                float[] f = new float[Balance.In], o = new float[Balance.Out], last = null;
                float dx = MathF.Sin(from * 0.785f), dz = MathF.Cos(from * 0.785f);
                var blows = what == "forty" ? 40 : what is "shove" or "blow" or "shot" ? 1 : 0;
                for (int n = 0, hit = 0; n <= rate * 4; n++)
                {
                    var t = (double)n / rate;
                    (f[2], f[3], f[20]) = (yaw, 1, 1);
                    // The film carries a push out from the tick before t = 1 on, at 7 m/s (sim/src/shown.ts).
                    if (what == "shove") (f[0], f[1]) = (dx * Math.Clamp((float)(t - 29 / 30.0) * 7, 0, 1), dz * Math.Clamp((float)(t - 29 / 30.0) * 7, 0, 1));
                    if (what is "stop" or "limp")
                    {
                        var on = what == "limp" ? (float)t : MathF.Min((float)t, 1);
                        (f[0], f[1], f[4], f[5], f[6], f[8]) = (dx * 3 * on, dz * 3 * on, what == "limp" || t < 1 ? 1 : 0, on * 12, 3, what == "limp" ? 1 : 0);
                    }
                    // At a run round a bend of 2 m, or turning right back on himself, and standing still from the second second on.
                    if (what is "bend" or "back")
                    {
                        var s = 4.5f * MathF.Min((float)t, 2);
                        var round = what == "bend" ? s / 2 : s > 4.5f ? MathF.PI : 0;
                        if (what == "bend") (f[0], f[1]) = (dx * 2 * MathF.Sin(round) + dz * 2 * (1 - MathF.Cos(round)), dz * 2 * MathF.Sin(round) - dx * 2 * (1 - MathF.Cos(round)));
                        else { var on = s > 4.5f ? 9 - s : s; (f[0], f[1]) = (dx * on, dz * on); }
                        (f[2], f[4], f[5], f[6], f[7]) = (from * 0.785f + round, t < 2 ? 1 : 0, s * 4, 4.5f, t < 2 ? 1 : 0);
                    }
                    if (what == "rise") (f[20], f[3]) = (Math.Clamp(0.5f + (float)t * 0.5f, 0, 1), t > 0.6 ? 1 : 0);
                    var next = 1 + hit * 0.05;
                    while (hit < blows && t >= next - 1 / 30.0 - 1e-9)
                    {
                        b.Hit(who, next, what == "shove" ? 0 : what == "shot" ? 1 : 1.3f, dx, dz, what == "shot" ? 1 : 1.5f, 0.1f);
                        next = 1 + ++hit * 0.05;
                    }
                    // One bang, or a magazine full of them.
                    for (; what is "bang" or "bangs" && hit < (what == "bang" ? 1 : 15) && t >= 1 + hit * 0.12 - 1e-9; hit++)
                        b.Startle(who, 1.06 + hit * 0.12, 1, dx, dz);
                    b.Step(who, t, f, o);
                    seen++;
                    if (what == "bang" && Math.Abs(t - 1.3) < 1e-9) Fault(o[6] < 0.2f || o[2] < 0.06f || Math.Min(o[11], o[14]) > -0.9f, "hardly ducks: " + $"{from} {rate}");
                    var name = $"{what} from {from} facing {yaw} at {t:0.00} s, {rate} a second";
                    Fault(o.Any(float.IsNaN), "not a number: " + name);
                    var off = MathF.Sqrt(o[0] * o[0] + o[1] * o[1]);
                    most = Math.Max(most, off);
                    Fault(off > 1.35f, $"{off:0.00} m from where the rules have him: {name}");
                    Fault(Math.Abs(o[3]) > 0.7f || Math.Abs(o[5]) > 0.5f || Math.Abs(o[6]) > 0.7f, "bent further than a body goes: " + name);
                    // All over a while later: he stands where the rules have him.
                    if (t > 3.6 && what is not ("limp" or "forty" or "bangs")) left = Math.Max(left, off + Math.Abs(o[3]) * 0.4f);
                    if (last != null && rate == 120)
                    {
                        // Seen in the world: the rules' own jump and what is taken off it.
                        for (var i = 3; i < 9; i++) jump = Math.Max(jump, Math.Abs(o[i] - last[i]));
                    }
                    last = (float[])o.Clone();
                    if (what == "shove" && Math.Abs(t - 1.2) < 1e-9) Fault(off < 0.45f, $"only {off:0.00} m behind after a shove: {name}");
                    if (Math.Abs(t - 1.5) < 1e-9 && what != "forty")
                    {
                        kept ??= (float[])o.Clone();
                        for (var i = 0; i < 9; i++)
                        {
                            var d = Math.Abs(kept[i] - o[i]);
                            Fault(d > 0.12f, $"number {i} is {d:0.00} off on another computer: {name}");
                            apart = Math.Max(apart, d);
                        }
                    }
                }
            }
        }
        Fault(left > 0.03f, "still not where he belongs");
        Console.WriteLine($"weight: {seen} pictures. At most {most:0.00} m behind the rules, {left * 100:0.0} cm after 2.6 s; once a tick against four times: {apart:0.000}; fastest in a 120th of a second: {jump:0.00}");
        Console.WriteLine(bad > 0 ? $"{bad} FAULTS" : "ok");
        return bad > 0 ? 1 : 0;
    }

    /// The gun hauled to and fro: he yanks, the officer taps, one of them gets it. Once a tick, and with ticks missed.
    /// A man hauled off by the arm from every side: the officer goes with him, stands still, walks round him, or lets him go.
    static int Pulled()
    {
        int bad = 0, seen = 0;
        float lean = 0, drawn = 0, apart = 0, jump = 0;
        void Fault(bool on, string what) { if (on && bad++ < 20) Console.WriteLine("FAULT " + what); }
        foreach (var what in new[] { "goes with him", "stands still", "walks round", "lets go" })
        foreach (var from in Enumerable.Range(0, 8))
        foreach (var who in new[] { 0, 1, 4 })
        {
            float[] kept = null;
            foreach (var skip in new[] { 1, 2, 3 })
            {
                var g = new Haul();
                float[] o = new float[Haul.Out], last = null;
                for (var n = 0; n <= 240; n += skip)
                {
                    var t = 60 + n / 30.0;
                    var way = from * 0.785f + (what == "walks round" ? n * 0.03f : 0);
                    var dist = what == "stands still" ? MathF.Min(2.2f, 0.9f + MathF.Max(0, n - 15) * 0.05f) : 0.9f + 0.25f * MathF.Sin(n * 0.05f);
                    var held = n < (what == "lets go" ? 60 : 180);
                    g.Step(who, t, held, dist, MathF.Cos(way), MathF.Sin(way), o);
                    seen++;
                    Fault(o.Any(float.IsNaN), "not a number");
                    for (var i = 2; i < 8; i++) lean = Math.Max(lean, Math.Abs(o[i]));
                    drawn = Math.Max(drawn, o[8] + o[9]);
                    if (n == 12) Fault(o[0] < 0.95f, "no hand on him after 0.4 s");
                    if (what == "stands still" && n > 60) Fault(o[0] > 0, "a hand on somebody two metres off");
                    if (n == 240) Fault(o[11] > 0, "it never ends");
                    if (last != null && skip == 1)
                    {
                        for (var i = 2; i < 8; i++) jump = Math.Max(jump, Math.Abs(o[i] - last[i]));
                        Fault(o[1] != last[1] && last[0] > 0.05f, "the other arm with a hand still on this one");
                    }
                    last = (float[])o.Clone();
                    if (n == 48)
                    {
                        kept ??= (float[])o.Clone();
                        for (var i = 0; i < 10; i++) apart = Math.Max(apart, Math.Abs(kept[i] - o[i]));
                    }
                }
            }
        }
        Fault(lean > 0.62f, $"a trunk {lean:0.00} rad over");
        Fault(drawn > 0.6f, $"drawn {drawn:0.00} m together");
        Fault(apart > 0.12f, $"another picture with ticks missed: {apart:0.00}");
        Console.WriteLine($"haul: {seen} ticks. A trunk at most {lean:0.00} rad, {jump:0.00} in one tick; drawn together at most {drawn:0.00} m; with ticks missed {apart:0.000} apart");
        Console.WriteLine(bad > 0 ? $"{bad} FAULTS" : "ok");
        return bad > 0 ? 1 : 0;
    }

    static int Hauled()
    {
        int bad = 0, seen = 0;
        float far = 0, lean = 0, apart = 0, left = 0;
        void Fault(bool on, string what) { if (on && bad++ < 20) Console.WriteLine("FAULT " + what); }
        foreach (var taps in new[] { 0f, 0.045f, 0.1f })
        foreach (var every in new[] { 0.6, 0.85, 1.1 })
        {
            float[] kept = null;
            foreach (var skip in new[] { 1, 2, 3 })
            {
                var g = new Tug();
                float[] o = new float[Tug.Out];
                var heard = 0.0;
                for (var n = 0; n <= 240; n += skip)
                {
                    var t = 60 + n / 30.0;
                    var phase = n < 18 ? 1 : n < 150 ? 2 : 0;
                    var bar = Math.Clamp(0.5f + (n - 18) / 6 * taps - (n - 18) * 0.012f, 0.02f, 0.98f);
                    for (var y = 1; y < 9; y++)
                    {
                        var s = 60.6 + y * every;
                        if (s > heard && s <= t + 1e-9 && s < 65) g.Yanked(s, y % 2 == 0 ? 1 : -1);
                    }
                    heard = t;
                    g.Step(t, phase, Math.Max(0, 0.6f - n / 30f), bar, o);
                    seen++;
                    Fault(o.Any(float.IsNaN), "not a number");
                    far = Math.Max(far, MathF.Sqrt(o[0] * o[0] + o[1] * o[1] + o[2] * o[2]));
                    for (var i = 6; i < 12; i++) lean = Math.Max(lean, Math.Abs(o[i]));
                    if (n == 18) Fault(o[12] < 0.75f, "his hands are not there when it starts");
                    if (n == 240) left = Math.Max(left, o[13]);
                    if (n == 120)
                    {
                        kept ??= (float[])o.Clone();
                        for (var i = 0; i < 12; i++) apart = Math.Max(apart, Math.Abs(kept[i] - o[i]));
                    }
                }
            }
        }
        Fault(far > 0.26f, $"the gun goes {far:0.00} m");
        Fault(left > 0, "it never ends");
        Fault(apart > 0.12f, $"another picture with ticks missed: {apart:0.00}");
        Console.WriteLine($"tug: {seen} ticks. The gun at most {far:0.00} m off, a trunk at most {lean:0.00} rad; with ticks missed {apart:0.000} apart");
        Console.WriteLine(bad > 0 ? $"{bad} FAULTS" : "ok");
        return bad > 0 ? 1 : 0;
    }
}
