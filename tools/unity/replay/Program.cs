// One part at a time: parts/<name>.mjs runs the old code and writes what went in and what came out; the class of the
// same name in parts/<Name>.cs runs the C# on the same input. See README.md.
using System.Diagnostics;
using System.Reflection;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

/// A part: gets one case (its name and what went in) and gives back what the C# makes of it, to be laid beside the old answer.
public interface IPart { object Run(string name, JToken input); double Slack => 1e-9;
    /// Said after the result, such as what one picture takes.
    string Note => ""; }

static class Program
{
    static int Main(string[] args)
    {
        var (part, file) = (args[0], args[1]);
        var type = Assembly.GetExecutingAssembly().GetTypes().FirstOrDefault(t => typeof(IPart).IsAssignableFrom(t) && !t.IsInterface && t.Name.Equals(part, StringComparison.OrdinalIgnoreCase));
        if (type == null) { Console.Error.WriteLine($"No C# part called {part}"); return 2; }
        var one = (IPart)Activator.CreateInstance(type)!;
        int cases = 0, wrong = 0; long values = 0; var clock = new Stopwatch();
        foreach (var line in File.ReadLines(file))
        {
            var row = JsonConvert.DeserializeObject<JObject>(line, PaidLeave.Replay.Json.How)!;
            var name = (string)row["name"]!;
            cases++;
            string? fault;
            try
            {
                clock.Start();
                var got = one.Run(name, row["in"]!);
                clock.Stop();
                fault = Same(row["out"]!, got as JToken ?? JToken.FromObject(got, JsonSerializer.Create(PaidLeave.Replay.Json.How)), one.Slack, "", ref values);
            }
            catch (Exception e) { clock.Stop(); fault = e.ToString(); }
            if (fault != null && wrong++ < 12) Console.WriteLine($"DIFFERENT {name}: {fault}");
        }
        Console.WriteLine($"{part}: {cases - wrong} of {cases} cases the same, {values} values compared, C# {clock.ElapsedMilliseconds} ms (with reading its input){one.Note}");
        return wrong == 0 && cases > 0 ? 0 : 1;
    }

    static bool Number(JToken t) => t.Type is JTokenType.Integer or JTokenType.Float;
    /// The first difference, or null. A field that is null on one side and missing on the other is a difference.
    static string? Same(JToken want, JToken got, double slack, string at, ref long values)
    {
        if (Number(want) && Number(got))
        {
            values++;
            var (a, b) = ((double)want, (double)got);
            return a.Equals(b) || Math.Abs(a - b) <= slack * Math.Max(1, Math.Abs(a)) ? null : $"{at}: old {a:R}, C# {b:R}";
        }
        if (want.Type != got.Type) return $"{at}: old {Short(want)}, C# {Short(got)}";
        if (want is JArray x && got is JArray y)
        {
            if (x.Count != y.Count) return $"{at}: old has {x.Count}, C# {y.Count}";
            for (var i = 0; i < x.Count; i++) if (Same(x[i], y[i], slack, $"{at}/{i}", ref values) is { } f) return f;
            return null;
        }
        if (want is JObject p && got is JObject q)
        {
            foreach (var k in p.Properties()) if (!q.ContainsKey(k.Name)) return $"{at}/{k.Name}: only in the old one, {Short(k.Value)}";
            foreach (var k in q.Properties()) if (!p.ContainsKey(k.Name)) return $"{at}/{k.Name}: only in C#, {Short(k.Value)}";
            foreach (var k in p.Properties()) if (Same(k.Value, q[k.Name]!, slack, $"{at}/{k.Name}", ref values) is { } f) return f;
            return null;
        }
        values++;
        return JToken.DeepEquals(want, got) ? null : $"{at}: old {Short(want)}, C# {Short(got)}";
    }
    static string Short(JToken t) { var s = t.ToString(Formatting.None); return s.Length > 90 && Environment.GetEnvironmentVariable("LONG") == null ? s[..90] + "…" : s; }
}
